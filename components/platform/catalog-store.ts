"use client";

import { emptyCatalog, type Catalog } from "@/lib/catalog";

type Snapshot = { catalog: Catalog; ready: boolean; error: string };
const initial: Snapshot = { catalog: emptyCatalog, ready: false, error: "" };
const invalidationKey = "jobhub-catalog-changed";

function createCatalogStore(viewerId: string | null) {
  let state = initial;
  let pending: Promise<void> | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const listeners = new Set<() => void>();
  const publish = (value: Snapshot) => { state = value; listeners.forEach(listener => listener()); };
  async function refresh() {
    if (pending) return pending;
    pending = (async () => {
      try {
        const response = await fetch("/api/catalog", { cache: "no-store", credentials: "same-origin" });
        const value = await response.json();
        if (!response.ok) throw new Error(value.error || "Не удалось загрузить компании и вакансии.");
        if (value.viewerId !== viewerId) {
          publish({ catalog: emptyCatalog, ready: true, error: "Аккаунт изменился. Обновите страницу или войдите снова." });
          return;
        }
        publish({ catalog: value as Catalog, ready: true, error: "" });
      } catch (error) {
        publish({ ...state, ready: true, error: error instanceof Error ? error.message : "Нет связи с сервером. Попробуйте ещё раз." });
      }
    })().finally(() => { pending = undefined; });
    return pending;
  }
  const onFocus = () => { void refresh(); };
  const onStorage = (event: StorageEvent) => { if (event.key === invalidationKey) void refresh(); };
  return {
    getSnapshot: () => state,
    getServerSnapshot: () => initial,
    refresh,
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1) {
        window.addEventListener("focus", onFocus);
        window.addEventListener("storage", onStorage);
        timer = setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 15_000);
        queueMicrotask(() => { void refresh(); });
      }
      return () => {
        listeners.delete(listener);
        if (!listeners.size) {
          window.removeEventListener("focus", onFocus);
          window.removeEventListener("storage", onStorage);
          clearInterval(timer);
        }
      };
    },
    async mutate<T = { id?: string }>(path: string, method: "POST" | "PATCH", body: unknown): Promise<T> {
      let response: Response;
      try {
        response = await fetch(path, { method, credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      } catch { throw new Error("Нет связи с сервером. Проверьте соединение и повторите сохранение."); }
      const value = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(value.error || "Не удалось сохранить изменения.");
      // A refresh already in flight may have read the state before this write.
      await pending;
      await refresh();
      try { localStorage.setItem(invalidationKey, crypto.randomUUID()); } catch { /* Server data is already saved. */ }
      return value as T;
    },
  };
}

const catalogs = new Map<string, ReturnType<typeof createCatalogStore>>();
export function getCatalogStore(viewerId: string | null, role = "guest") {
  const key = `${viewerId || "guest"}:${role}`;
  if (!catalogs.has(key)) catalogs.set(key, createCatalogStore(viewerId));
  return catalogs.get(key)!;
}

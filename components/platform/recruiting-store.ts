"use client";
import { useSyncExternalStore } from "react";
import { useDemoSession } from "@/components/auth/demo-session";
import { emptyRecruiting, type Recruiting } from "@/lib/recruiting";

type Snapshot = { data: Recruiting; ready: boolean; error: string };
const noSubscription = () => () => {};
const changeKey = "jobhub-recruiting-changed";
function createStore(userId: string | null) {
  const initial: Snapshot = { data: emptyRecruiting, ready: !userId, error: "" };
  let state = initial, pending: Promise<void> | undefined, timer: ReturnType<typeof setInterval> | undefined;
  const listeners = new Set<() => void>();
  const publish = (value: Snapshot) => { state = value; listeners.forEach(listener => listener()); };
  async function refresh() {
    if (!userId) return;
    if (pending) return pending;
    pending = (async () => {
      try {
        const response = await fetch("/api/workspace", { cache: "no-store", credentials: "same-origin" });
        if ([401, 403].includes(response.status)) { publish({ data: emptyRecruiting, ready: true, error: "Войдите в аккаунт заново." }); return; }
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Не удалось загрузить резюме и отклики.");
        if (data.viewerId !== userId) { publish({ data: emptyRecruiting, ready: true, error: "Аккаунт изменился. Обновите страницу." }); return; }
        publish({ data, ready: true, error: "" });
      } catch { publish({ ...state, ready: true, error: "Не удалось загрузить резюме и отклики. Проверьте соединение и повторите попытку." }); }
    })().finally(() => { pending = undefined; });
    return pending;
  }
  const onFocus = () => { void refresh(); };
  const onStorage = (event: StorageEvent) => { if (event.key === changeKey) void refresh(); };
  return {
    getSnapshot: () => state, getServerSnapshot: () => initial, refresh,
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1 && userId) {
        window.addEventListener("focus", onFocus); window.addEventListener("storage", onStorage);
        timer = setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 15000);
        queueMicrotask(onFocus);
      }
      return () => { listeners.delete(listener); if (!listeners.size) { clearInterval(timer); window.removeEventListener("focus", onFocus); window.removeEventListener("storage", onStorage); } };
    },
    async mutate<T = { id?: string }>(path: string, method: "POST" | "PATCH" | "DELETE", body: unknown): Promise<T> {
      if (!userId) throw new Error("Войдите в аккаунт.");
      let response: Response;
      try { response = await fetch(path, { method, credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
      catch { throw new Error("Нет связи с сервером. Введённые данные остаются в форме — повторите сохранение."); }
      const value = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(value.error || "Не удалось сохранить изменения.");
      await pending; await refresh();
      try { localStorage.setItem(changeKey, crypto.randomUUID()); } catch { /* The server already saved the change. */ }
      return value as T;
    },
  };
}
const stores = new Map<string, ReturnType<typeof createStore>>();
export function getRecruitingStore(userId: string | null, role = "guest") {
  const key = `${userId || "guest"}:${role}`;
  if (!stores.has(key)) stores.set(key, createStore(userId));
  return stores.get(key)!;
}
export function useRecruiting() {
  const { user, ready } = useDemoSession();
  const store = getRecruitingStore(user?.id || null, user?.role);
  const state = useSyncExternalStore(ready ? store.subscribe : noSubscription, store.getSnapshot, store.getServerSnapshot);
  return { ...state, ready: ready && state.ready, mutate: store.mutate, refresh: store.refresh };
}

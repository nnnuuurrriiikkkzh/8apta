"use client";
import { useSyncExternalStore } from "react";
import { useDemoSession } from "@/components/auth/demo-session";
import type { NotificationsPage } from "@/lib/communication";

type Payload = { viewerId: string };
type Snapshot = { data?: Payload; ready: boolean; error: string };
const marker = "jobhub-communication-changed";
const stores = new Map<string, ReturnType<typeof createStore>>();
function createStore(userId: string | undefined, url: string) {
  const initial: Snapshot = { ready: !userId || !url, error: "" };
  let state = initial, controller: AbortController | undefined, pending: Promise<void> | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const listeners = new Set<() => void>();
  const publish = (value: Snapshot) => { state = value; listeners.forEach(fn => fn()); };
  async function refresh() {
    if (!userId || !url || !listeners.size) return;
    if (pending) return pending;
    const requestController = controller = new AbortController();
    pending = (async () => {
      try {
        const response = await fetch(url, { cache: "no-store", signal: requestController.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Не удалось загрузить данные.");
        if (body.viewerId !== userId) throw new Error("Аккаунт изменился. Обновите страницу.");
        if (!requestController.signal.aborted) publish({ data: body, ready: true, error: "" });
      } catch (error) {
        // Clear private data on every failed access check instead of leaving a revoked conversation visible.
        if (!requestController.signal.aborted) publish({ ready: true, error: error instanceof Error ? error.message : "Проверьте соединение с сервером." });
      }
    })().finally(() => { if (controller === requestController) pending = undefined; });
    return pending;
  }
  const onVisible = () => { if (!document.hidden) void refresh(); };
  const onStorage = (event: StorageEvent) => { if (event.key === marker) onVisible(); };
  return { userId, getSnapshot: () => state, getServerSnapshot: () => initial, refresh,
    async invalidate() { await pending; await refresh(); },
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1 && userId && url) {
        window.addEventListener("focus", onVisible); window.addEventListener("storage", onStorage); document.addEventListener("visibilitychange", onVisible);
        timer = setInterval(onVisible, url.startsWith("/api/conversations") ? 5000 : 15000);
        queueMicrotask(onVisible);
      }
      return () => { listeners.delete(listener); if (!listeners.size) {
        controller?.abort(); pending = undefined; state = initial; clearInterval(timer);
        window.removeEventListener("focus", onVisible); window.removeEventListener("storage", onStorage); document.removeEventListener("visibilitychange", onVisible);
      } };
    },
  };
}
export function useCommunication<T extends Payload>(url: string) {
  const { user, ready } = useDemoSession();
  const id = ready ? user?.id : undefined, key = `${id || "guest"}:${user?.role || "guest"}:${url}`;
  if (!stores.has(key)) stores.set(key, createStore(id, url));
  const store = stores.get(key)!;
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  return { ...state, data: state.data as T | undefined, ready: ready && state.ready, refresh: store.refresh };
}
export async function changeCommunication(path: string, method: "POST" | "PATCH", body: unknown) {
  let response: Response;
  try { response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
  catch { throw new Error("Нет связи с сервером. Сообщение осталось в форме — повторите отправку."); }
  const value = await response.json().catch(() => ({}));
  if (!response.ok) {
    if ([401, 403, 404].includes(response.status)) void Promise.all([...stores.values()].map(store => store.invalidate()));
    throw new Error(value.error || "Не удалось сохранить изменения.");
  }
  void Promise.all([...stores.values()].map(store => store.invalidate()));
  try { localStorage.setItem(marker, crypto.randomUUID()); } catch { /* No messages or personal data are stored here. */ }
  return value;
}
export function useNotificationCount() {
  return useCommunication<NotificationsPage>("/api/notifications").data?.unread || 0;
}

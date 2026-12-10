"use client";
import { createContext, useContext, useCallback, useMemo, useSyncExternalStore } from "react";
import { Icon } from "./icon";
import { createCachedBrowserStore } from "@/lib/cached-browser-store";
import { useRequireSignIn } from "./auth/require-sign-in";
import { useDemoSession } from "./auth/demo-session";
const emptyIds: string[] = [];
const Context = createContext<{ ids: string[]; toggle: (id: string) => void }>({ ids: [], toggle: () => {} });
function createStore(userId: string) {
  const key = `jobhub-favorites-v2:${userId}`;
  let memory: string | null = null;
  const store = createCachedBrowserStore({
    keys: [key], initial: emptyIds,
    read: () => { if (memory !== null) return memory; try { return localStorage.getItem(key) || "[]"; } catch { return "[]"; } },
    parse(raw): string[] { try { const ids = JSON.parse(raw); return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : []; } catch { return []; } },
  });
  return { ...store, toggle(id: string) {
    const ids = store.getFreshSnapshot();
    const value = JSON.stringify(ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]);
    try { localStorage.setItem(key, value); memory = null; } catch { memory = value; }
    store.refresh();
  } };
}
const stores = new Map<string, ReturnType<typeof createStore>>();
export function FavoritesProvider({ children }: { children: React.ReactNode }) {
  const { userId, signedIn } = useDemoSession();
  const key = userId || "guest";
  if (!stores.has(key)) stores.set(key, createStore(key));
  const store = stores.get(key)!;
  const storedIds = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const requireSignIn = useRequireSignIn();
  const ids = signedIn ? storedIds : emptyIds;
  const toggle = useCallback((id: string) => { if (requireSignIn()) store.toggle(id); }, [requireSignIn, store]);
  const value = useMemo(() => ({ ids, toggle }), [ids, toggle]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useFavorites = () => useContext(Context);
export function SaveButton({ id, label = false }: { id: string; label?: boolean }) {
  const { ids, toggle } = useFavorites(); const saved = ids.includes(id);
  return <button onClick={() => toggle(id)} aria-pressed={saved} aria-label={saved ? "Убрать из избранного" : "Сохранить вакансию"} title={saved ? "Убрать из избранного" : "Сохранить вакансию"} className={`flex items-center justify-center gap-2 rounded-lg border p-2.5 transition-colors ${saved ? "border-ink/20 bg-lime/50 text-ink" : "border-line bg-white text-muted hover:border-ink/40"} ${label ? "w-full py-3 text-sm font-medium" : ""}`}><Icon name="bookmark" className={saved ? "fill-current" : ""} />{label && (saved ? "В избранном" : "Сохранить вакансию")}</button>;
}

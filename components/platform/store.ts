"use client";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { Platform, Role } from "@/lib/platform";
import type { Catalog } from "@/lib/catalog";
import { createCachedBrowserStore } from "@/lib/cached-browser-store";
import { accountPlatform, type AccountIdentity } from "@/lib/account-data";
import { CompanyRegistrationError } from "@/lib/employer-company";
import { useDemoSession } from "@/components/auth/demo-session";
import { ModeratorApplicationError } from "@/lib/moderator-applications";
import { getCatalogStore } from "./catalog-store";
import { getRecruitingStore, useRecruiting } from "./recruiting-store";
import type { Recruiting } from "@/lib/recruiting";

const noSubscription = () => () => {};

function localOnly(data: Platform): Platform {
  return { ...data, jobs: [], companies: [], applications: [], companyMembers: [], teamRequests: [], employerCompanyId: null, activeCompanyIds: {} };
}
function merge(local: Platform, remote: Catalog, recruiting: Recruiting, user: AccountIdentity | null): Platform {
  return { ...local, jobs: remote.jobs, companies: remote.companies, companyMembers: remote.companyMembers, teamRequests: remote.teamRequests, applications: recruiting.applications,
    categories: [...new Set([...local.categories, ...remote.jobs.map(job => job.category)])],
    employerCompanyId: remote.activeCompanyId,
    activeCompanyIds: user && remote.activeCompanyId ? { [user.id]: remote.activeCompanyId } : {},
    history: [...remote.history, ...local.history],
    users: user ? [...local.users.filter(item => item.id !== user.id), { ...user, blocked: false }] : [],
  };
}
function createStore(user: AccountIdentity | null) {
  // Keep v2 untouched until the employer explicitly imports their old companies.
  const key = `jobhub-local-v4:${user?.id || "guest"}`;
  const oldKey = `jobhub-local-v3:${user?.id || "guest"}`;
  const legacyKey = `jobhub-platform-v2:${user?.id || "guest"}`;
  const initial = localOnly(accountPlatform(user)), seed = JSON.stringify(initial);
  const remote = getCatalogStore(user?.id || null, user?.role);
  const store = createCachedBrowserStore({
    keys: [key, oldKey, legacyKey], initial,
    read: () => { try { return localStorage.getItem(key) || localStorage.getItem(oldKey) || localStorage.getItem(legacyKey) || seed; } catch { return seed; } },
    parse(raw): Platform {
      try {
        const value = JSON.parse(raw);
        if (value?.version !== 1 || !["jobs", "companies", "applications", "messages", "notifications", "reports", "history", "users", "categories"].every(k => Array.isArray(value[k])) || !value.preferences || !value.settings) return initial;
        return localOnly({ ...initial, ...value, seekerDemoVersion: 1 });
      } catch { return initial; }
    },
  });
  return { ...store, update(change: (draft: Platform) => void): string | null {
    if (!user) return "Войдите в аккаунт.";
    try {
      const catalog = remote.getSnapshot().catalog;
      const draft = structuredClone(merge(store.getFreshSnapshot(), catalog, getRecruitingStore(user.id, user.role).getSnapshot().data, user));
      const before = JSON.stringify([draft.companyMembers, draft.teamRequests, draft.jobs, draft.companies, draft.applications, draft.activeCompanyIds, draft.employerCompanyId]);
      change(draft);
      if (before !== JSON.stringify([draft.companyMembers, draft.teamRequests, draft.jobs, draft.companies, draft.applications, draft.activeCompanyIds, draft.employerCompanyId])) return "Компании, вакансии и отклики сохраняются через сервер. Обновите страницу.";
      const eventIds = new Set(catalog.history.map(event => event.id));
      draft.history = draft.history.filter(event => !eventIds.has(event.id));
      localStorage.setItem(key, JSON.stringify(localOnly(draft)));
      store.refresh();
      return null;
    } catch (error) {
      return error instanceof CompanyRegistrationError || error instanceof ModeratorApplicationError ? error.message : "Не удалось сохранить изменения в браузере.";
    }
  } };
}
const stores = new Map<string, ReturnType<typeof createStore>>();
function getStore(user: AccountIdentity | null) {
  const key = `${user?.id || "guest"}:${user?.role || "guest"}`;
  if (!stores.has(key)) stores.set(key, createStore(user));
  return stores.get(key)!;
}
export function usePlatform() {
  const { user, ready: sessionReady } = useDemoSession();
  const store = getStore(user);
  const remote = getCatalogStore(user?.id || null, user?.role);
  const recruiting = useRecruiting();
  const stored = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const catalog = useSyncExternalStore(sessionReady ? remote.subscribe : noSubscription, remote.getSnapshot, remote.getServerSnapshot);
  const hydrated = useSyncExternalStore(store.subscribe, () => true, () => false);
  const data = useMemo(() => merge(stored, catalog.catalog, recruiting.data, user), [stored, catalog.catalog, recruiting.data, user]);
  const refreshRecruiting = recruiting.refresh;
  const refresh = useCallback(async () => { await Promise.all([remote.refresh(), refreshRecruiting()]); }, [remote, refreshRecruiting]);
  return { data, ready: sessionReady && hydrated && catalog.ready && recruiting.ready, error: sessionReady ? catalog.error || recruiting.error : "", refresh,
    mutate: remote.mutate, update: store.update, actorId: user?.id || "guest" };
}

export function useUnreadNotifications(role: Role) {
  const { data, actorId } = usePlatform();
  return data.notifications.filter(n => n.role === role && (!n.recipientId || n.recipientId === actorId) && !n.read).length;
}

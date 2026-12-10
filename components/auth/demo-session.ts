"use client";

import { useSyncExternalStore } from "react";
import { type Role } from "@/lib/platform";
import { demoSessionHome, parseDemoSession, type DemoIdentity } from "@/lib/demo-auth";

// Только состояние интерфейса. Этот флаг не является серверной авторизацией.
const key = "jobhub-demo-session";
const accountRoleKey = "jobhub-demo-account-role";
const listeners = new Set<() => void>();
let fallback: string | null = null;

function snapshot() {
  if (fallback !== null) return fallback;
  try { return localStorage.getItem(key) || ""; } catch { return ""; }
}

export function isDemoSignedIn() {
  return parseDemoSession(snapshot()) !== null;
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  function onStorage(event: StorageEvent) {
    if (event.key === key || event.key === null) { fallback = null; callback(); }
  }
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(callback); window.removeEventListener("storage", onStorage); };
}

function setSignedIn(active: boolean, role: Role = "seeker", identity: DemoIdentity = {}) {
  const value = identity.userId ? JSON.stringify({ role, ...identity }) : role;
  try {
    if (active) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
    fallback = null;
  } catch {
    // При недоступном хранилище вход работает до перезагрузки страницы.
    fallback = active ? value : "";
  }
  listeners.forEach(callback => callback());
}

export function useDemoSession() {
  const value = useSyncExternalStore(subscribe, snapshot, () => "");
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const session = parseDemoSession(value);
  const role: Role = session?.role || "seeker";
  function signIn(selectedRole?: Role, identity: DemoIdentity = {}) {
    let next = selectedRole;
    if (!next) { try { next = localStorage.getItem(accountRoleKey) === "employer" ? "employer" : "seeker"; } catch { next = "seeker"; } }
    setSignedIn(true, next, identity);
  }
  function registerRole(next: "seeker" | "employer") {
    try { localStorage.setItem(accountRoleKey, next); } catch { /* UI role still works for this visit. */ }
    setSignedIn(true, next);
  }
  return { signedIn: session !== null, ready, role, userId: session?.userId, moderatorApplicant: session?.moderatorApplicant === true, home: demoSessionHome(session || { role }), signIn, registerRole, signOut: () => setSignedIn(false) };
}

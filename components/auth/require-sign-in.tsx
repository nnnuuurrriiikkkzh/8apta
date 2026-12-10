"use client";

import { useCallback, useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useDemoSession } from "./demo-session";

// UI guard only. Protected pages and API handlers also validate the server session.
export function useRequireSignIn() {
  const router = useRouter();
  const { signedIn, ready } = useDemoSession();
  return useCallback(() => {
    if (ready && signedIn) return true;
    if (!ready) return false;
    router.push("/login");
    return false;
  }, [router, ready, signedIn]);
}

export function RequireSignIn({ children }: { children: ReactNode }) {
  const { ready, signedIn } = useDemoSession();
  const router = useRouter();
  useEffect(() => {
    if (ready && !signedIn) router.replace("/login");
  }, [ready, signedIn, router]);
  if (!ready || !signedIn) return <main id="main" className="shell py-12" role="status">{ready ? "Переходим на страницу входа…" : "Проверяем вход…"}</main>;
  return children;
}

import { Suspense, type ReactNode } from "react";
import { requireSession } from "@/lib/server/session";
import type { Role } from "@/lib/platform";

async function AccessCheck({ children, role }: { children: ReactNode; role?: Role }) {
  await requireSession(role);
  return children;
}

export function ProtectedWorkspace({ children, role }: { children: ReactNode; role?: Role }) {
  return <Suspense fallback={<main id="main" className="shell py-12" role="status">Проверяем вход…</main>}>
    <AccessCheck role={role}>{children}</AccessCheck>
  </Suspense>;
}

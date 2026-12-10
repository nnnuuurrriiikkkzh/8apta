import { ProtectedWorkspace } from "@/components/auth/protected-workspace";
import { RequireSignIn } from "@/components/auth/require-sign-in";
import { SeekerShell } from "@/components/seeker/shell";

export default function SeekerLayout({ children }: { children: React.ReactNode }) {
  return <ProtectedWorkspace role="seeker"><RequireSignIn><SeekerShell>{children}</SeekerShell></RequireSignIn></ProtectedWorkspace>;
}

export const instant = false;

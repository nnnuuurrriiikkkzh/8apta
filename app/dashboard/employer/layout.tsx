import { ProtectedWorkspace } from "@/components/auth/protected-workspace";
import { RequireSignIn } from "@/components/auth/require-sign-in";
import { WorkspaceShell } from "@/components/platform/shell";
export default function Layout({ children }: { children: React.ReactNode }) { return <ProtectedWorkspace role="employer"><RequireSignIn><WorkspaceShell area="employer">{children}</WorkspaceShell></RequireSignIn></ProtectedWorkspace>; }

export const instant = false;

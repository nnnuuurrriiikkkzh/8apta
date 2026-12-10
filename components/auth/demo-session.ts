"use client";
import { authClient } from "@/lib/auth-client";
import { roleHomes, type Role } from "@/lib/platform";

// Compatibility name for existing UI modules. Session authority is now the server.
export function useDemoSession() {
  const { data, isPending } = authClient.useSession();
  const user = data?.user && !data.user.blocked ? data.user : null;
  const role: Role = user?.role ?? "seeker";
  return {
    user, userId: user?.id, signedIn: Boolean(user), ready: !isPending,
    role, home: roleHomes[role],
    async signOut() {
      const result = await authClient.signOut();
      if (result.error) return false;
      return true;
    },
  };
}

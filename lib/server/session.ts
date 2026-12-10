import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { companyAccess } from "./company-access";
import { auth } from "./auth";
import { roleHomes, type Role } from "@/lib/platform";

export async function getCurrentSession(requestHeaders?: Headers) {
  const session = await auth.api.getSession({ headers: requestHeaders ?? await headers() });
  return session && !session.user.blocked ? session : null;
}

export async function requireSession(role?: Role) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (role && session.user.role !== role && !(role === "employer" && session.user.role === "seeker" && await db.company.count({ where: companyAccess(session.user) }))) redirect(roleHomes[session.user.role as Role] || "/");
  return session;
}

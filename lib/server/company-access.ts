import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { ApiError, type Actor } from "./api";
export type Permission = "view" | "profile" | "jobs" | "applications" | "team";
export function companyAccess(actor: Actor, permission: Permission = "view"): Prisma.CompanyWhereInput {
  if (!["seeker", "employer"].includes(actor.role)) return { id: { in: [] } };
  const roles = permission === "profile" || permission === "team" ? ["admin"] : permission === "applications" ? ["admin", "recruiter"] : ["admin", "moderator", "recruiter"];
  return { blocked: false, owner: { blocked: false, role: "employer" }, OR: [{ ownerId: actor.id }, { members: { some: { userId: actor.id, role: { in: roles }, user: { blocked: false } } } }] };
}
export async function lockCompanyAccess(tx: Prisma.TransactionClient, actor: Actor, id: string, permission: Permission) {
  await tx.$queryRaw`SELECT id FROM companies WHERE id = ${id} FOR UPDATE`;
  // Owners can correct the profile of a hidden company for another review.
  if (permission === "profile" && actor.role === "employer") {
    const own = await tx.company.findFirst({ where: { id, ownerId: actor.id }, include: { branches: true } });
    if (own) return own;
  }
  const company = await tx.company.findFirst({ where: { id, ...companyAccess(actor, permission) }, include: { branches: true } });
  if (!company) {
    const known = await tx.company.count({ where: { id, OR: [{ ownerId: actor.id }, { members: { some: { userId: actor.id } } }] } });
    throw new ApiError(known ? 403 : 404, "Нет доступа к этому действию в компании.");
  }
  return company;
}

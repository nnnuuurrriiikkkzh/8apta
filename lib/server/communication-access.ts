import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { Actor } from "./api";
import { companyAccess } from "./company-access";

export function conversationAccess(actor: Actor): Prisma.JobApplicationWhereInput {
  if (!["seeker", "employer"].includes(actor.role)) return { id: { in: [] } };
  return { OR: [
    ...(actor.role === "seeker" ? [{ applicantId: actor.id }] : []),
    { applicantId: { not: actor.id }, status: { not: "Withdrawn" }, job: { company: companyAccess(actor, "applications") } },
  ] };
}

export async function companyRecipients(tx: Prisma.TransactionClient, companyId: string, team = false) {
  const company = await tx.company.findFirst({ where: { id: companyId, blocked: false, owner: { blocked: false, role: "employer" } }, select: {
    ownerId: true, members: { where: { role: { in: team ? ["admin"] : ["admin", "recruiter"] }, user: { blocked: false, role: { in: ["seeker", "employer"] } } }, select: { userId: true } },
  } });
  return company ? [...new Set([company.ownerId!, ...company.members.map(member => member.userId)])] : [];
}

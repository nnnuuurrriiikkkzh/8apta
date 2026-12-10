import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { ApiError, type Actor } from "./api";
import { z } from "zod";

export const caseQuery = z.object({ scope: z.enum(["mine", "queue"]).default("mine"), q: z.string().trim().max(100).default(""), status: z.string().max(30).default(""), page: z.coerce.number().int().min(1).max(100000).default(1) });
export function query(url: string, actor: Actor, roles: string[]) {
  const result = caseQuery.safeParse(Object.fromEntries(new URL(url).searchParams));
  if (!result.success) throw new ApiError(400, "Проверьте фильтры списка.");
  if (result.data.scope === "queue" && !roles.includes(actor.role)) throw new ApiError(403, "Недостаточно прав для просмотра очереди.");
  return result.data;
}
export async function currentActor(tx: Prisma.TransactionClient, actor: Actor) {
  const user = await tx.user.findUnique({ where: { id: actor.id }, select: { role: true, blocked: true } });
  if (!user || user.blocked || user.role !== actor.role) throw new ApiError(403, "Права изменились. Войдите заново.");
}
export async function staffRecipients(tx: Prisma.TransactionClient, roles: string[], except?: string) {
  return tx.user.findMany({ where: { role: { in: roles }, blocked: false, ...(except ? { id: { not: except } } : {}) }, select: { id: true, role: true } });
}
export function version(actual: number, expected: number) {
  if (actual !== expected) throw new ApiError(409, "Данные изменились. Закройте окно, обновите список и повторите действие.");
}

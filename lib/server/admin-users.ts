import "server-only";
import { z } from "zod";
import { db } from "./db";
import { ApiError, type Actor } from "./api";
import type { Prisma } from "@/generated/prisma/client";

const roles = z.enum(["seeker", "employer", "moderator", "admin"]);
export const accessInput = z.object({
  accessVersion: z.number().int().positive(), role: roles, blocked: z.boolean(),
  reason: z.string().trim().min(5, "Укажите причину: минимум 5 символов.").max(1000),
}).strict();
const select = { id: true, name: true, email: true, emailVerified: true, role: true, blocked: true, accessVersion: true, createdAt: true } as const;
const queryInput = z.object({
  q: z.string().trim().max(100).default(""), role: z.union([roles, z.literal("")]).default(""),
  status: z.enum(["all", "active", "blocked"]).default("all"),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
export async function listUsers(url: string) {
  const parsed = queryInput.safeParse(Object.fromEntries(new URL(url).searchParams));
  if (!parsed.success) throw new ApiError(400, "Проверьте параметры поиска.");
  const { q, role, status, page: requested } = parsed.data;
  const where: Prisma.UserWhereInput = {
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {}),
    ...(role ? { role } : {}), ...(status !== "all" ? { blocked: status === "blocked" } : {}),
  };
  return db.$transaction(async tx => {
    const total = await tx.user.count({ where });
    const pages = Math.max(1, Math.ceil(total / 20)), page = Math.min(requested, pages);
    const users = await tx.user.findMany({ where, select, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * 20, take: 20 });
    const [all, blocked, employers, admins] = await Promise.all([
      tx.user.count(), tx.user.count({ where: { blocked: true } }),
      tx.user.count({ where: { role: "employer" } }), tx.user.count({ where: { role: "admin", blocked: false } }),
    ]);
    return { users, total, page, pages, stats: { all, blocked, employers, admins } };
  }, { isolationLevel: "RepeatableRead" });
}

export async function changeAccess(actor: Actor, targetId: string, input: z.infer<typeof accessInput>) {
  return db.$transaction(async tx => {
    // Shared with scripts/set-role.mjs. Serialize all access changes, including two admins removing each other.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(82471, 1)`;
    const currentActor = await tx.user.findUnique({ where: { id: actor.id } });
    if (!currentActor || currentActor.blocked || currentActor.role !== "admin") throw new ApiError(403, "Права администратора изменились. Войдите заново.");
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${targetId} FOR UPDATE`;
    const target = await tx.user.findUnique({ where: { id: targetId }, select });
    if (!target) throw new ApiError(404, "Пользователь не найден.");
    if (target.accessVersion !== input.accessVersion) throw new ApiError(409, "Доступ уже изменён другим администратором. Закройте окно, обновите список и повторите изменение.");
    if (target.role === input.role && target.blocked === input.blocked) return { user: target, reauthenticate: false };
    if (target.role === "admin" && !target.blocked && (input.role !== "admin" || input.blocked) && await tx.user.count({ where: { role: "admin", blocked: false } }) <= 1) {
      throw new ApiError(409, "Нельзя убрать доступ у последнего активного администратора.");
    }
    const user = await tx.user.update({ where: { id: targetId }, data: {
      role: input.role, blocked: input.blocked, accessVersion: { increment: 1 },
    }, select });
    await tx.session.deleteMany({ where: { userId: targetId } });
    await tx.userAccessEvent.create({ data: {
      actorId: actor.id, targetId, oldRole: target.role, newRole: input.role,
      oldBlocked: target.blocked, newBlocked: input.blocked, reason: input.reason,
    } });
    return { user, reauthenticate: actor.id === targetId };
  });
}

export async function accessEvents(url: string) {
  const params = new URL(url).searchParams;
  const parsed = z.coerce.number().int().min(1).max(100000).safeParse(params.get("page") ?? 1);
  if (!parsed.success) throw new ApiError(400, "Неверная страница журнала.");
  return db.$transaction(async tx => {
    const total = await tx.userAccessEvent.count(), pages = Math.max(1, Math.ceil(total / 20)), page = Math.min(parsed.data, pages);
    const events = await tx.userAccessEvent.findMany({
      take: 20, skip: (page - 1) * 20, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, createdAt: true, oldRole: true, newRole: true, oldBlocked: true, newBlocked: true, reason: true,
        actor: { select: { name: true, email: true } }, target: { select: { name: true, email: true } } },
    });
    return { events, page, pages, total };
  }, { isolationLevel: "RepeatableRead" });
}

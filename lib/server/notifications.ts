import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { ApiError, type Actor } from "./api";
import { conversationAccess } from "./communication-access";
import { companyAccess } from "./company-access";

type Event = { eventKey: string; kind: "message" | "application" | "team" | "support" | "report" | "search"; title: string; text: string; href: string; jobId?: string; applicationId?: string; companyId?: string; teamScope?: boolean; staffScope?: "support" | "reports" };
export async function notifyUsers(tx: Prisma.TransactionClient, recipients: string[], event: Event) {
  if (!recipients.length) return;
  const users = await tx.user.findMany({ where: { id: { in: [...new Set(recipients)] }, blocked: false,
    ...(event.kind === "message" ? { notificationMessages: true } : event.kind === "application" ? { notificationApplications: true } : {}),
  }, select: { id: true } });
  await tx.notification.createMany({ data: users.map(user => ({ ...event, recipientId: user.id })), skipDuplicates: true });
}
async function visible(actor: Actor): Promise<Prisma.NotificationWhereInput> {
  const teams = await db.company.findMany({ where: companyAccess(actor, "team"), select: { id: true } });
  return { recipientId: actor.id, AND: [
    { OR: [{ applicationId: null }, { application: conversationAccess(actor) }] },
    { OR: [{ teamScope: false }, { companyId: { in: teams.map(c => c.id) } }] },
    { OR: [{ jobId: null }, { job: { status: "Published", company: { blocked: false, OR: [{ ownerId: null }, { owner: { blocked: false } }] } } }] },
    { OR: [{ staffScope: null }, ...(actor.role === "admin" ? [{ staffScope: { in: ["support", "reports"] } }] : actor.role === "moderator" ? [{ staffScope: "reports" }] : [])] },
  ] };
}
export const notificationReadInput = z.union([
  z.object({ id: z.string().uuid() }).strict(),
  z.object({ through: z.number().int().positive() }).strict(),
]);
export const preferenceInput = z.object({ messages: z.boolean(), applications: z.boolean() }).strict();
export async function notificationsFor(actor: Actor, url: string) {
  const params = new URL(url).searchParams;
  const parsed = z.object({ page: z.coerce.number().int().min(1).max(100000).default(1), unread: z.enum(["true", "false"]).default("false") }).safeParse(Object.fromEntries(params));
  if (!parsed.success) throw new ApiError(400, "Проверьте параметры списка уведомлений.");
  const access = await visible(actor);
  const where = { ...access, ...(parsed.data.unread === "true" ? { read: false } : {}) };
  const total = await db.notification.count({ where }), pages = Math.max(1, Math.ceil(total / 20)), page = Math.min(parsed.data.page, pages);
  const [items, unread, preferences, last] = await Promise.all([
    db.notification.findMany({ where, orderBy: { sequence: "desc" }, take: 20, skip: (page - 1) * 20,
      select: { id: true, sequence: true, kind: true, title: true, text: true, href: true, companyId: true, read: true, createdAt: true } }),
    db.notification.count({ where: { ...access, read: false } }),
    db.user.findUniqueOrThrow({ where: { id: actor.id }, select: { notificationMessages: true, notificationApplications: true } }),
    db.notification.findFirst({ where: access, orderBy: { sequence: "desc" }, select: { sequence: true } }),
  ]);
  return { viewerId: actor.id, items, unread, page, pages, total, through: last?.sequence || 0,
    preferences: { messages: preferences.notificationMessages, applications: preferences.notificationApplications } };
}
export async function readNotifications(actor: Actor, input: z.infer<typeof notificationReadInput>) {
  const access = await visible(actor);
  if ("id" in input) {
    if (!await db.notification.count({ where: { ...access, id: input.id } })) throw new ApiError(404, "Уведомление не найдено.");
    await db.notification.updateMany({ where: { ...access, id: input.id }, data: { read: true } });
  } else {
    if (!await db.notification.count({ where: { ...access, sequence: input.through } })) throw new ApiError(400, "Обновите список уведомлений.");
    await db.notification.updateMany({ where: { ...access, sequence: { lte: input.through }, read: false }, data: { read: true } });
  }
}
export async function savePreferences(actor: Actor, input: z.infer<typeof preferenceInput>) {
  await db.user.update({ where: { id: actor.id }, data: { notificationMessages: input.messages, notificationApplications: input.applications } });
}

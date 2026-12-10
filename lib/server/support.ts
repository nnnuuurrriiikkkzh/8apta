import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { ApiError, type Actor } from "./api";
import { currentActor, query, staffRecipients, version } from "./case-access";
import { notifyUsers } from "./notifications";
import { supportCategories, supportStatuses } from "@/lib/support";

export const ticketInput = z.object({ clientId: z.string().uuid(), subject: z.string().trim().min(3).max(120), category: z.enum(supportCategories), text: z.string().trim().min(10).max(4000) }).strict();
export const ticketReplyInput = z.object({ clientId: z.string().uuid(), text: z.string().trim().min(1).max(4000) }).strict();
export const ticketStatusInput = z.object({ version: z.number().int().positive(), status: z.enum(["Open", "InProgress", "Waiting", "Resolved"]) }).strict();
const select = { id: true, ownerId: true, subject: true, category: true, status: true, version: true, createdAt: true, updatedAt: true, owner: { select: { name: true, email: true } } } satisfies Prisma.SupportTicketSelect;
function access(actor: Actor): Prisma.SupportTicketWhereInput { return actor.role === "admin" ? {} : { ownerId: actor.id }; }
async function getTicket(actor: Actor, id: string, tx = db as unknown as Prisma.TransactionClient) {
  const row = await tx.supportTicket.findFirst({ where: { id, ...access(actor) }, select });
  if (!row) throw new ApiError(404, "Обращение не найдено или недоступно.");
  return row;
}
async function notifySupport(tx: Prisma.TransactionClient, actor: Actor, ticket: { id: string; ownerId: string }, event: string, title: string) {
  if (actor.id !== ticket.ownerId) {
    await notifyUsers(tx, [ticket.ownerId], { kind: "support", eventKey: event, title, text: "Откройте обращение, чтобы прочитать обновление.", href: `/support?ticket=${ticket.id}` });
  } else {
    const recipients = await staffRecipients(tx, ["admin"], actor.id);
    await notifyUsers(tx, recipients.map(u => u.id), { kind: "support", eventKey: event, title, text: "В очереди поддержки появилось обновление.", href: `/admin/support?ticket=${ticket.id}`, staffScope: "support" });
  }
}
export async function listTickets(actor: Actor, url: string) {
  const { scope, status, q, page: requested } = query(url, actor, ["admin"]);
  if (status && !(status in supportStatuses)) throw new ApiError(400, "Неизвестный статус обращения.");
  const base = scope === "queue" ? {} : { ownerId: actor.id };
  const where: Prisma.SupportTicketWhereInput = { ...base, ...(status ? { status } : {}), ...(q ? { OR: [
    { subject: { contains: q, mode: "insensitive" } }, { category: { contains: q, mode: "insensitive" } },
    ...(scope === "queue" ? [{ owner: { name: { contains: q, mode: "insensitive" as const } } }, { owner: { email: { contains: q, mode: "insensitive" as const } } }] : []),
  ] } : {}) };
  const total = await db.supportTicket.count({ where }), pages = Math.max(1, Math.ceil(total / 20)), page = Math.min(requested, pages);
  const [items, open] = await Promise.all([
    db.supportTicket.findMany({ where, select, orderBy: [{ updatedAt: "desc" }, { id: "asc" }], take: 20, skip: (page - 1) * 20 }),
    db.supportTicket.count({ where: { ...base, status: { not: "Resolved" } } }),
  ]);
  return { viewerId: actor.id, items, total, pages, page, open };
}
export async function ticketDetail(actor: Actor, id: string, url: string) {
  const ticket = await getTicket(actor, id);
  const before = new URL(url).searchParams.get("before");
  const cursor = before === null ? undefined : Number(before);
  if (cursor !== undefined && (!Number.isSafeInteger(cursor) || cursor <= 0)) throw new ApiError(400, "Неверная страница переписки.");
  const messages = await db.supportMessage.findMany({ where: { ticketId: id, ...(cursor ? { sequence: { lt: cursor } } : {}) }, take: 51, orderBy: { sequence: "desc" },
    select: { id: true, sequence: true, side: true, kind: true, text: true, createdAt: true, sender: { select: { name: true } } } });
  return { viewerId: actor.id, item: ticket, messages: messages.slice(0, 50).reverse(), hasOlder: messages.length > 50, canManage: actor.role === "admin" };
}
export async function createTicket(actor: Actor, input: z.infer<typeof ticketInput>) {
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${actor.id} FOR UPDATE`;
    await currentActor(tx, actor);
    const previous = await tx.supportTicket.findUnique({ where: { ownerId_clientId: { ownerId: actor.id, clientId: input.clientId } }, include: { messages: { orderBy: { sequence: "asc" }, take: 1 } } });
    if (previous) {
      if (previous.subject !== input.subject || previous.category !== input.category || previous.messages[0]?.text !== input.text) throw new ApiError(409, "Этот идентификатор уже использован для другого обращения.");
      return { id: previous.id };
    }
    if (await tx.supportTicket.count({ where: { ownerId: actor.id, createdAt: { gt: new Date(Date.now() - 3600000) } } }) >= 5) throw new ApiError(429, "Можно создать не больше 5 обращений в час. Дополните существующее обращение.");
    const ticket = await tx.supportTicket.create({ data: { ownerId: actor.id, clientId: input.clientId, subject: input.subject, category: input.category } });
    await tx.supportMessage.create({ data: { ticketId: ticket.id, senderId: actor.id, clientId: input.clientId, side: "user", text: input.text } });
    await notifySupport(tx, actor, ticket, `support:${ticket.id}:created`, "Новое обращение в поддержку");
    return { id: ticket.id };
  }, { timeout: 15000 });
}
export async function replyTicket(actor: Actor, id: string, input: z.infer<typeof ticketReplyInput>) {
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM support_tickets WHERE id = ${id} FOR UPDATE`;
    await currentActor(tx, actor);
    const ticket = await getTicket(actor, id, tx);
    const previous = await tx.supportMessage.findUnique({ where: { senderId_clientId: { senderId: actor.id, clientId: input.clientId } } });
    if (previous) {
      if (previous.ticketId !== id || previous.text !== input.text || previous.kind !== "message") throw new ApiError(409, "Этот идентификатор отправки уже использован.");
      return { id: previous.id };
    }
    if (ticket.status === "Resolved") throw new ApiError(409, "Обращение решено. Сначала откройте его снова.");
    if (await tx.supportMessage.count({ where: { senderId: actor.id, createdAt: { gt: new Date(Date.now() - 60000) } } }) >= 30) throw new ApiError(429, "Слишком много сообщений. Подождите минуту.");
    const side = ticket.ownerId === actor.id ? "user" : "support";
    const message = await tx.supportMessage.create({ data: { ...input, ticketId: id, senderId: actor.id, side } });
    await tx.supportTicket.update({ where: { id }, data: { status: side === "support" ? "Waiting" : "InProgress", version: { increment: 1 } } });
    await notifySupport(tx, actor, ticket, `support:message:${message.id}`, side === "support" ? "Ответ службы поддержки" : "Новое сообщение в обращении");
    return { id: message.id };
  }, { timeout: 15000 });
}
export async function changeTicketStatus(actor: Actor, id: string, input: z.infer<typeof ticketStatusInput>) {
  await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM support_tickets WHERE id = ${id} FOR UPDATE`;
    await currentActor(tx, actor);
    const ticket = await getTicket(actor, id, tx);
    version(ticket.version, input.version);
    if (actor.role !== "admin" && !(ticket.status === "Resolved" && input.status === "Open")) throw new ApiError(403, "Автор может только повторно открыть решённое обращение.");
    if (ticket.status === input.status) return;
    await tx.supportTicket.update({ where: { id }, data: { status: input.status, version: { increment: 1 } } });
    await tx.supportMessage.create({ data: { ticketId: id, senderId: actor.id, clientId: randomUUID(), side: ticket.ownerId === actor.id ? "user" : "support", kind: "status", oldStatus: ticket.status, newStatus: input.status, text: `Статус обращения: ${supportStatuses[input.status]}.` } });
    await notifySupport(tx, actor, ticket, `support:${id}:status:${input.version + 1}`, "Статус обращения изменён");
  }, { timeout: 15000 });
}

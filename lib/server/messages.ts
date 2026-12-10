import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { ApiError, type Actor } from "./api";
import { companyRecipients, conversationAccess } from "./communication-access";
import { notifyUsers } from "./notifications";

export const messageInput = z.object({ clientId: z.string().uuid(), text: z.string().trim().min(1, "Введите сообщение.").max(3000, "Максимум 3000 символов.") }).strict();
export const readInput = z.object({ through: z.number().int().positive() }).strict();
const threadSelect = { id: true, applicantId: true, jobTitle: true, status: true,
  applicant: { select: { name: true, blocked: true, role: true } },
  job: { select: { companyId: true, company: { select: { name: true, blocked: true, owner: { select: { blocked: true, role: true } } } } } },
} satisfies Prisma.JobApplicationSelect;
type Thread = Prisma.JobApplicationGetPayload<{ select: typeof threadSelect }>;
function threadDto(row: Thread, actor: Actor) {
  const company = row.job.company;
  return { id: row.id, jobTitle: row.jobTitle, companyId: row.job.companyId, companyName: company.name, candidateName: row.applicant.name,
    side: row.applicantId === actor.id ? "seeker" : "employer", status: row.status,
    canSend: row.status !== "Withdrawn" && !company.blocked && company.owner?.role === "employer" && !company.owner.blocked && !row.applicant.blocked && row.applicant.role === "seeker" };
}
async function thread(actor: Actor, id: string, tx = db as unknown as Prisma.TransactionClient) {
  const row = await tx.jobApplication.findFirst({ where: { id, ...conversationAccess(actor) }, select: threadSelect });
  if (!row) throw new ApiError(404, "Переписка недоступна. Возможно, отклик отозван или ваши права изменились.");
  return row;
}
export async function conversations(actor: Actor, url: string) {
  const parsed = z.object({ q: z.string().trim().max(100).default(""), page: z.coerce.number().int().min(1).max(100000).default(1),
    view: z.enum(["seeker", "employer"]).default(actor.role === "employer" ? "employer" : "seeker"), companyId: z.string().max(100).optional(),
  }).safeParse(Object.fromEntries(new URL(url).searchParams));
  if (!parsed.success) throw new ApiError(400, "Проверьте параметры поиска переписки.");
  const { q, view, companyId } = parsed.data;
  const where: Prisma.JobApplicationWhereInput = { AND: [conversationAccess(actor),
    view === "seeker" ? { applicantId: actor.id } : { applicantId: { not: actor.id }, ...(companyId ? { job: { companyId } } : {}) },
    ...(q ? [{ OR: [{ jobTitle: { contains: q, mode: "insensitive" as const } }, { applicant: { name: { contains: q, mode: "insensitive" as const } } }, { job: { company: { name: { contains: q, mode: "insensitive" as const } } } }] }] : []),
  ] };
  const total = await db.jobApplication.count({ where }), pages = Math.max(1, Math.ceil(total / 20)), page = Math.min(parsed.data.page, pages);
  const rows = await db.jobApplication.findMany({ where, orderBy: [{ updatedAt: "desc" }, { id: "asc" }], take: 20, skip: (page - 1) * 20,
    select: { ...threadSelect, reads: { where: { userId: actor.id }, select: { through: true } } } });
  const items = await Promise.all(rows.map(async row => ({ ...threadDto(row, actor), unread: await db.chatMessage.count({ where: { applicationId: row.id, senderId: { not: actor.id }, sequence: { gt: row.reads[0]?.through || 0 } } }) })));
  return { viewerId: actor.id, items, total, page, pages };
}
export async function messagesFor(actor: Actor, id: string, url: string) {
  const row = await thread(actor, id);
  const before = new URL(url).searchParams.get("before");
  const value = before === null ? undefined : Number(before);
  if (value !== undefined && (!Number.isSafeInteger(value) || value <= 0)) throw new ApiError(400, "Неверная страница сообщений.");
  const [messages, reads] = await Promise.all([
    db.chatMessage.findMany({ where: { applicationId: id, ...(value ? { sequence: { lt: value } } : {}) }, take: 51, orderBy: { sequence: "desc" },
      select: { id: true, sequence: true, senderId: true, side: true, text: true, createdAt: true, sender: { select: { name: true } } } }),
    db.chatRead.findMany({ where: { applicationId: id }, select: { userId: true, side: true, through: true } }),
  ]);
  const page = messages.slice(0, 50).reverse();
  return { viewerId: actor.id, thread: threadDto(row, actor), hasOlder: messages.length > 50,
    myRead: reads.find(r => r.userId === actor.id)?.through || 0,
    items: page.map(message => ({ id: message.id, sequence: message.sequence, mine: message.senderId === actor.id, side: message.side,
      senderName: message.sender.name, text: message.text, createdAt: message.createdAt,
      read: reads.some(read => read.side !== message.side && read.through >= message.sequence) })),
  };
}
async function lockedThread(tx: Prisma.TransactionClient, actor: Actor, id: string) {
  const location = await tx.jobApplication.findUnique({ where: { id }, select: { job: { select: { companyId: true } } } });
  if (!location) throw new ApiError(404, "Переписка не найдена.");
  // Same order as team changes and application submissions. Recheck access after waiting.
  await tx.$queryRaw`SELECT id FROM companies WHERE id = ${location.job.companyId} FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM job_applications WHERE id = ${id} FOR UPDATE`;
  const user = await tx.user.findUnique({ where: { id: actor.id }, select: { blocked: true, role: true } });
  if (!user || user.blocked || user.role !== actor.role) throw new ApiError(403, "Доступ изменился. Войдите заново.");
  return thread(actor, id, tx);
}
export async function sendMessage(actor: Actor, id: string, input: z.infer<typeof messageInput>) {
  return db.$transaction(async tx => {
    const row = await lockedThread(tx, actor, id), dto = threadDto(row, actor);
    if (!dto.canSend) throw new ApiError(409, "Нельзя отправить сообщение: отклик отозван или участник недоступен.");
    const previous = await tx.chatMessage.findUnique({ where: { senderId_clientId: { senderId: actor.id, clientId: input.clientId } }, select: { id: true, applicationId: true, text: true } });
    if (previous) {
      if (previous.applicationId !== id || previous.text !== input.text) throw new ApiError(409, "Идентификатор отправки уже использован. Обновите форму.");
      return { id: previous.id };
    }
    if (await tx.chatMessage.count({ where: { senderId: actor.id, createdAt: { gt: new Date(Date.now() - 60000) } } }) >= 30) throw new ApiError(429, "Слишком много сообщений. Подождите минуту.");
    const message = await tx.chatMessage.create({ data: { ...input, applicationId: id, senderId: actor.id, side: dto.side } });
    await tx.jobApplication.update({ where: { id }, data: { updatedAt: new Date() } });
    const recipients = dto.side === "seeker" ? await companyRecipients(tx, dto.companyId) : [row.applicantId];
    await notifyUsers(tx, recipients.filter(userId => userId !== actor.id), {
      eventKey: `message:${message.id}`, kind: "message", title: "Новое сообщение", text: `Переписка по вакансии «${row.jobTitle}».`, applicationId: id,
      ...(dto.side === "seeker" ? { companyId: dto.companyId } : {}),
      href: `${dto.side === "seeker" ? "/dashboard/employer/messages" : "/messages"}?application=${id}`,
    });
    return { id: message.id };
  }, { timeout: 15000 });
}
export async function readConversation(actor: Actor, id: string, through: number) {
  await db.$transaction(async tx => {
    const row = await lockedThread(tx, actor, id), side = row.applicantId === actor.id ? "seeker" : "employer";
    if (!await tx.chatMessage.count({ where: { applicationId: id, sequence: through } })) throw new ApiError(400, "Сообщение не найдено в этой переписке.");
    const prior = await tx.chatRead.findUnique({ where: { applicationId_userId: { applicationId: id, userId: actor.id } } });
    await tx.chatRead.upsert({ where: { applicationId_userId: { applicationId: id, userId: actor.id } },
      create: { applicationId: id, userId: actor.id, side, through }, update: { through: Math.max(prior?.through || 0, through), side } });
    await tx.$executeRaw`UPDATE notifications n SET read = true
      WHERE n."recipientId" = ${actor.id} AND n."applicationId" = ${id} AND n.kind = 'message' AND n.read = false
      AND EXISTS (SELECT 1 FROM chat_messages m WHERE m."applicationId" = ${id} AND m.sequence <= ${through} AND n."eventKey" = 'message:' || m.id)`;
  }, { timeout: 15000 });
}

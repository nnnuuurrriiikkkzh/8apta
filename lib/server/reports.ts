import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { ApiError, type Actor } from "./api";
import { currentActor, query, staffRecipients, version } from "./case-access";
import { notifyUsers } from "./notifications";

export const reasons = ["Подозрение на мошенничество", "Недостоверная информация", "Дискриминация", "Спам", "Другое"] as const;
export const reportInput = z.object({ clientId: z.string().uuid(), type: z.enum(["job", "company"]), targetId: z.string().min(1).max(100), reason: z.enum(reasons), description: z.string().trim().min(10).max(2000) }).strict();
export const decisionInput = z.object({ version: z.number().int().positive(), targetVersion: z.number().int().positive().optional(), status: z.enum(["InReview", "Resolved", "Rejected"]), decision: z.string().trim().min(5).max(2000), hide: z.boolean(), warn: z.boolean(), escalate: z.boolean() }).strict();
const staff = (actor: Actor) => ["admin", "moderator"].includes(actor.role);
const select = { id: true, reporterId: true, type: true, targetId: true, target: true, companyId: true, jobId: true, reason: true, description: true, status: true, decision: true, escalated: true, version: true, createdAt: true, updatedAt: true } satisfies Prisma.ReportSelect;
async function notifyReviewers(tx: Prisma.TransactionClient, id: string, title: string, onlyAdmins = false, except?: string) {
  for (const role of onlyAdmins ? ["admin"] : ["admin", "moderator"]) {
    const users = await staffRecipients(tx, [role], except);
    await notifyUsers(tx, users.map(u => u.id), { eventKey: `report:${id}:${title}`, kind: "report", title, text: "Откройте жалобу в очереди для рассмотрения.", href: `/${role}/reports?report=${id}`, staffScope: "reports" });
  }
}
export async function listReports(actor: Actor, url: string) {
  const { scope, status, q, page: requested } = query(url, actor, ["admin", "moderator"]);
  if (status && !["Open", "InReview", "Resolved", "Rejected"].includes(status)) throw new ApiError(400, "Неизвестный статус жалобы.");
  const base = scope === "queue" ? {} : { reporterId: actor.id };
  const where: Prisma.ReportWhereInput = { ...base, ...(status ? { status } : {}), ...(q ? { OR: [{ target: { contains: q, mode: "insensitive" } }, { reason: { contains: q, mode: "insensitive" } }] } : {}) };
  const total = await db.report.count({ where }), pages = Math.max(1, Math.ceil(total / 20)), page = Math.min(requested, pages);
  const [items, open, escalated] = await Promise.all([
    db.report.findMany({ where, select, orderBy: [{ updatedAt: "desc" }, { id: "asc" }], take: 20, skip: (page - 1) * 20 }),
    db.report.count({ where: { ...base, status: { in: ["Open", "InReview"] } } }),
    db.report.count({ where: { ...base, status: { in: ["Open", "InReview"] }, escalated: true } }),
  ]);
  return { viewerId: actor.id, items, total, page, pages, open, escalated };
}
export async function reportDetail(actor: Actor, id: string) {
  const row = await db.report.findFirst({ where: { id, ...(staff(actor) ? {} : { reporterId: actor.id }) }, select: {
    ...select, reporter: { select: { name: true, email: true } }, company: { select: { version: true } }, job: { select: { version: true } },
    events: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100, select: { id: true, oldStatus: true, newStatus: true, decision: true, hidden: true, warned: true, escalated: true, createdAt: true, actor: { select: { name: true } } } },
  } });
  if (!row) throw new ApiError(404, "Жалоба не найдена или недоступна.");
  const { reporter, company, job, ...item } = row;
  return { viewerId: actor.id, item: { ...item, ...(staff(actor) ? { reporter } : {}), targetVersion: job?.version || company.version },
    canReview: staff(actor) && (!row.escalated || actor.role === "admin") && ["Open", "InReview"].includes(row.status) };
}
export async function createReport(actor: Actor, input: z.infer<typeof reportInput>) {
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${actor.id} FOR UPDATE`;
    await currentActor(tx, actor);
    const previous = await tx.report.findUnique({ where: { reporterId_clientId: { reporterId: actor.id, clientId: input.clientId } } });
    if (previous) {
      if (previous.type !== input.type || previous.targetId !== input.targetId || previous.reason !== input.reason || previous.description !== input.description) throw new ApiError(409, "Этот идентификатор уже использован для другой жалобы.");
      return { id: previous.id };
    }
    const publicCompany: Prisma.CompanyWhereInput = { blocked: false, OR: [{ ownerId: null }, { owner: { blocked: false } }] };
    const job = input.type === "job" ? await tx.vacancy.findFirst({ where: { id: input.targetId, status: "Published", company: publicCompany }, select: { id: true, companyId: true, title: true } }) : null;
    const company = input.type === "company" ? await tx.company.findFirst({ where: { id: input.targetId, ...publicCompany }, select: { id: true, name: true } }) : null;
    if (!job && !company) throw new ApiError(404, "Публичный материал не найден. Обновите страницу.");
    if (await tx.report.count({ where: { reporterId: actor.id, type: input.type, targetId: input.targetId, status: { in: ["Open", "InReview"] } } })) throw new ApiError(409, "Ваша жалоба на этот материал уже рассматривается. Решение появится в разделе «Мои жалобы».");
    if (await tx.report.count({ where: { reporterId: actor.id, createdAt: { gt: new Date(Date.now() - 3600000) } } }) >= 10) throw new ApiError(429, "Слишком много жалоб. Подождите перед новой отправкой.");
    const row = await tx.report.create({ data: { ...input, reporterId: actor.id, companyId: job?.companyId || company!.id, jobId: job?.id, target: job?.title || company!.name } });
    await notifyReviewers(tx, row.id, "Новая жалоба", false, actor.id);
    return { id: row.id };
  }, { timeout: 15000 });
}
export async function decideReport(actor: Actor, id: string, input: z.infer<typeof decisionInput>) {
  if (!staff(actor)) throw new ApiError(403, "Недостаточно прав для рассмотрения жалоб.");
  if (input.escalate && (actor.role !== "moderator" || input.status !== "InReview" || input.hide || input.warn)) throw new ApiError(400, "Передайте жалобу администратору в статусе «В работе», без скрытия и предупреждения.");
  if ((input.hide || input.warn) && input.status !== "Resolved") throw new ApiError(400, "Скрытие и предупреждение доступны при решении жалобы.");
  await db.$transaction(async tx => {
    const location = await tx.report.findUnique({ where: { id }, select: { companyId: true } });
    if (!location) throw new ApiError(404, "Жалоба не найдена.");
    await tx.$queryRaw`SELECT id FROM companies WHERE id = ${location.companyId} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM reports WHERE id = ${id} FOR UPDATE`;
    await currentActor(tx, actor);
    const row = await tx.report.findUniqueOrThrow({ where: { id }, include: { company: true, job: true } });
    version(row.version, input.version);
    if (!["Open", "InReview"].includes(row.status)) throw new ApiError(409, "По жалобе уже принято окончательное решение.");
    if (row.escalated && actor.role !== "admin") throw new ApiError(403, "Эта жалоба передана администратору.");
    if (input.hide) {
      version(row.job?.version || row.company.version, input.targetVersion || 0);
      if (row.type === "job") await tx.vacancy.update({ where: { id: row.jobId! }, data: { status: "Closed", moderationLocked: true, reason: input.decision, version: { increment: 1 } } });
      else await tx.company.update({ where: { id: row.companyId }, data: { blocked: true, verified: false, moderationReason: input.decision, version: { increment: 1 } } });
      await tx.catalogEvent.create({ data: { actorId: actor.id, companyId: row.companyId, action: `По результату рассмотрения жалобы скрыт материал: ${row.target}.` } });
    }
    await tx.report.update({ where: { id }, data: { status: input.status, decision: input.decision, escalated: row.escalated || input.escalate, version: { increment: 1 } } });
    await tx.reportEvent.create({ data: { reportId: id, actorId: actor.id, oldStatus: row.status, newStatus: input.status, decision: input.decision, hidden: input.hide, warned: input.warn, escalated: input.escalate } });
    await notifyUsers(tx, [row.reporterId], { kind: "report", eventKey: `report:${id}:decision:${input.version + 1}`, title: input.status === "InReview" ? "Жалоба рассматривается" : "Жалоба рассмотрена", text: "Статус и решение доступны в разделе «Мои жалобы».", href: `/support?tab=reports&report=${id}` });
    if (input.warn && row.company.ownerId) await notifyUsers(tx, [row.company.ownerId], { kind: "report", eventKey: `report:${id}:warning:${input.version + 1}`, title: "Предупреждение модератора", text: input.decision.slice(0, 500), href: row.type === "job" ? "/dashboard/employer/jobs" : "/dashboard/employer/company" });
    if (input.escalate) await notifyReviewers(tx, id, "Жалоба требует внимания администратора", true, actor.id);
  }, { timeout: 15000 });
}

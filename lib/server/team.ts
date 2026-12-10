import "server-only";
import { companyRecipients } from "./communication-access";
import { notifyUsers } from "./notifications";
import { db } from "./db";
import { ApiError, type Actor } from "./api";
import { companyAccess, lockCompanyAccess } from "./company-access";
import type { CompanyMember, CompanyRole, TeamRequest } from "@/lib/company-team";
import type { Role } from "@/lib/platform";
const userSelect = { name: true, email: true, role: true } as const;
export async function teamFor(actor: Actor | null): Promise<{ companyMembers: CompanyMember[]; teamRequests: TeamRequest[] }> {
  if (!actor || !["seeker", "employer"].includes(actor.role)) return { companyMembers: [], teamRequests: [] };
  const [members, requests] = await Promise.all([
    db.companyMember.findMany({ where: { OR: [{ userId: actor.id }, { company: companyAccess(actor, "team") }] }, include: { user: { select: userSelect } }, orderBy: { joinedAt: "asc" } }),
    db.teamRequest.findMany({ where: { OR: [{ userId: actor.id }, { company: companyAccess(actor, "team") }] }, include: { user: { select: userSelect } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }),
  ]);
  return {
    companyMembers: members.map(row => ({ id: row.id, companyId: row.companyId, userId: row.userId, name: row.user.name, email: row.user.email, accountRole: row.user.role as Role, role: row.role as CompanyRole, joinedAt: row.joinedAt.toISOString(), version: row.version })),
    teamRequests: requests.map(row => ({ id: row.id, companyId: row.companyId, userId: row.userId, name: row.user.name, email: row.user.email, accountRole: row.user.role as Role, role: row.role as CompanyRole, message: row.message, decision: row.decision, status: row.status as TeamRequest["status"], date: row.createdAt.toISOString(), version: row.version })),
  };
}
export async function joinTeam(actor: Actor, input: { companyId: string; role: string; message: string }) {
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM companies WHERE id = ${input.companyId} FOR UPDATE`;
    const company = await tx.company.findFirst({ where: { id: input.companyId, blocked: false, isDemo: false, owner: { blocked: false, role: "employer" } } });
    if (!company) throw new ApiError(404, "Компания не принимает заявки.");
    if (company.ownerId === actor.id || await tx.companyMember.findUnique({ where: { companyId_userId: { companyId: company.id, userId: actor.id } } })) throw new ApiError(409, "Вы уже в команде.");
    if (await tx.teamRequest.findFirst({ where: { companyId: company.id, userId: actor.id, status: "Pending" } })) throw new ApiError(409, "Заявка уже ожидает решения.");
    const request = await tx.teamRequest.create({ data: { ...input, userId: actor.id } });
    await notifyUsers(tx, await companyRecipients(tx, company.id, true), {
      eventKey: `team:${request.id}`, kind: "team", title: "Заявка в команду", text: `В команду компании «${company.name}» поступила заявка.`,
      href: "/dashboard/employer/team", companyId: company.id, teamScope: true,
    });
    return request;
  });
}
export async function decideRequest(actor: Actor, id: string, input: { version: number; status: "Accepted" | "Rejected" | "Withdrawn"; role?: string; reason: string }) {
  return db.$transaction(async tx => {
    const target = await tx.teamRequest.findUnique({ where: { id }, select: { companyId: true } });
    if (!target) throw new ApiError(404, "Заявка не найдена.");
    await tx.$queryRaw`SELECT id FROM companies WHERE id = ${target.companyId} FOR UPDATE`;
    const row = await tx.teamRequest.findUniqueOrThrow({ where: { id }, include: { user: true } });
    if (input.status === "Withdrawn") { if (row.userId !== actor.id) throw new ApiError(403, "Нельзя отозвать чужую заявку."); }
    else await lockCompanyAccess(tx, actor, row.companyId, "team");
    if (row.version !== input.version || row.status !== "Pending") throw new ApiError(409, "Заявка уже изменена. Обновите список.");
    if (input.status === "Rejected" && input.reason.length < 3) throw new ApiError(400, "Укажите причину отказа.");
    if (input.status === "Accepted") {
      if (row.user.blocked || !["seeker", "employer"].includes(row.user.role)) throw new ApiError(403, "Аккаунт сотрудника недоступен.");
      if (await tx.companyMember.findUnique({ where: { companyId_userId: { companyId: row.companyId, userId: row.userId } } })) throw new ApiError(409, "Сотрудник уже принят.");
      await tx.companyMember.create({ data: { companyId: row.companyId, userId: row.userId, role: input.role || row.role } });
    }
    await tx.teamRequest.update({ where: { id }, data: { status: input.status, role: input.role || row.role, decision: input.reason, version: { increment: 1 } } });
    await tx.catalogEvent.create({ data: { actorId: actor.id, companyId: row.companyId, action: `Заявка ${row.user.name}: ${input.status}` } });
    if (input.status !== "Withdrawn") await notifyUsers(tx, [row.userId], {
      eventKey: `team:${id}:decision`, kind: "team", title: input.status === "Accepted" ? "Вы приняты в команду" : "Решение по заявке в команду",
      text: input.status === "Accepted" ? "Компания приняла вашу заявку. Откройте раздел «Мои команды»." : "Компания отклонила заявку. Подробности доступны в разделе «Мои команды».",
      href: row.user.role === "employer" ? "/dashboard/employer/memberships" : "/dashboard/seeker/team",
    });
  });
}
export async function changeMember(actor: Actor, id: string, input: { version: number; role: string | null }) {
  return db.$transaction(async tx => {
    const target = await tx.companyMember.findUnique({ where: { id } });
    if (!target) throw new ApiError(404, "Сотрудник не найден.");
    await lockCompanyAccess(tx, actor, target.companyId, "team");
    const row = await tx.companyMember.findUnique({ where: { id } });
    if (!row || row.version !== input.version) throw new ApiError(409, "Состав команды изменён. Обновите список.");
    if (row.userId === actor.id) throw new ApiError(403, "Нельзя менять собственные полномочия.");
    if (input.role) await tx.companyMember.update({ where: { id }, data: { role: input.role, version: { increment: 1 } } });
    else {
      await tx.companyMember.delete({ where: { id } });
      await tx.user.updateMany({ where: { id: row.userId, activeCompanyId: row.companyId }, data: { activeCompanyId: null } });
    }
    await tx.catalogEvent.create({ data: { actorId: actor.id, companyId: row.companyId, action: input.role ? `Роль сотрудника изменена: ${input.role}` : "Сотрудник удалён из команды" } });
  });
}

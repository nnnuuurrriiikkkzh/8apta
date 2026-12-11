import "server-only";
import { publicConfiguration } from "./site-config";
import { validateCategories } from "./platform-config";
import { notifySavedSearches } from "./search-alerts";
import { Prisma } from "@/generated/prisma/client";
import { companyAccess, lockCompanyAccess, type Permission } from "./company-access";
import { teamFor } from "./team";
import { db } from "./db";
import { ApiError, type Actor } from "./api";
import type { CompanyInput, VacancyInput } from "@/lib/catalog-validation";
import { jobStatuses, type Company, type Vacancy, type JobStatus } from "@/lib/platform";
import type { Catalog } from "@/lib/catalog";

const branchSelect = { id: true, name: true, city: true, address: true } as const;
const companySelect = {
  id: true, ownerId: true, owner: { select: { name: true, blocked: true } }, members: { select: { userId: true } }, name: true, city: true, industry: true, size: true, email: true,
  website: true, description: true, logoMime: true, verified: true, blocked: true,
  moderationReason: true, isDemo: true, legacyId: true, version: true, updatedAt: true,
  branches: { select: branchSelect, orderBy: { position: "asc" as const } },
} satisfies Prisma.CompanySelect;
const jobInclude = { company: { select: companySelect }, branch: { select: branchSelect } } satisfies Prisma.VacancyInclude;
type CompanyRow = Prisma.CompanyGetPayload<{ select: typeof companySelect }>;
type JobRow = Prisma.VacancyGetPayload<{ include: typeof jobInclude }>;
type Transaction = Prisma.TransactionClient;
export const isStaff = (actor: Actor | null) => actor?.role === "admin" || actor?.role === "moderator";
const publicCompany: Prisma.CompanyWhereInput = { blocked: false, OR: [{ ownerId: null }, { owner: { blocked: false } }] };

function companyDto(row: CompanyRow, actor: Actor | null): Company {
  const own = row.ownerId === actor?.id, privateAccess = own || isStaff(actor) || row.members.some(member => member.userId === actor?.id);
  return {
    id: row.id, name: row.name, acceptsTeamRequests: Boolean(row.ownerId && !row.isDemo && !row.blocked && !row.owner?.blocked), city: row.city, industry: row.industry, size: row.size,
    email: row.email, website: row.website, description: row.description,
    logo: row.logoMime ? `/api/companies/${row.id}/logo?v=${row.updatedAt.getTime()}` : "",
    verified: row.verified, blocked: row.blocked, branches: row.branches, version: row.version, isDemo: row.isDemo,
    ...(privateAccess ? { ownerId: row.ownerId || undefined, ownerName: row.owner?.name, moderationReason: row.moderationReason } : {}),
    ...(own && row.legacyId ? { legacyId: row.legacyId } : {}),
  };
}
function jobDto(row: JobRow, actor: Actor | null): Vacancy {
  const date = row.publishedAt || row.createdAt;
  return {
    id: row.id, companyId: row.companyId, company: row.company.name, letter: row.company.name[0],
    color: row.color, title: row.title, category: row.category, city: row.branch?.city || row.company.city,
    format: row.format, employment: row.employment, experience: row.experience,
    min: row.min, max: row.max, tags: row.tags, description: row.description, tasks: row.tasks,
    requirements: row.requirements, conditions: row.conditions, status: row.status,
    reason: row.company.ownerId === actor?.id || row.company.members.some(member => member.userId === actor?.id) || isStaff(actor) ? row.reason : "",
    publishedAt: date.toISOString(), date: date.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Almaty" }),
    featured: row.featured, version: row.version, moderationLocked: row.moderationLocked, isDemo: row.company.isDemo,
    locationType: row.branch ? "branch" : "headquarters", branchId: row.branch?.id,
    branchName: row.branch?.name, branchAddress: row.branch?.address,
  };
}
function companyVisibility(actor: Actor | null): Prisma.CompanyWhereInput {
  if (isStaff(actor)) return {};
  return actor ? { OR: [publicCompany, { ownerId: actor.id }, companyAccess(actor)] } : publicCompany;
}
function jobVisibility(actor: Actor | null): Prisma.VacancyWhereInput {
  if (isStaff(actor)) return {};
  const publicJob: Prisma.VacancyWhereInput = { status: "Published", company: publicCompany };
  return actor ? { OR: [publicJob, { company: { ownerId: actor.id } }, { company: companyAccess(actor) }] } : publicJob;
}
export async function catalogFor(actor: Actor | null): Promise<Catalog> {
  const [companies, jobs, account, history, team, configuration] = await Promise.all([
    db.company.findMany({ where: companyVisibility(actor), select: companySelect, orderBy: { createdAt: "asc" } }),
    db.vacancy.findMany({ where: jobVisibility(actor), include: jobInclude, orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }, { id: "asc" }] }),
    actor ? db.user.findUnique({ where: { id: actor.id }, select: { activeCompanyId: true } }) : null,
    actor ? db.catalogEvent.findMany({ where: isStaff(actor) ? {} : { company: companyAccess(actor) }, include: { actor: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 200 }) : [],
    teamFor(actor), publicConfiguration(),
  ]);
  return { ...team, ...configuration, companies: companies.map(row => companyDto(row, actor)), jobs: jobs.map(row => jobDto(row, actor)),
    viewerId: actor?.id || null, activeCompanyId: account?.activeCompanyId || null,
    history: history.map(event => ({ id: event.id, companyId: event.companyId, action: event.action, actor: event.actor.name, date: event.createdAt.toISOString() })),
  };
}
export async function findCompany(id: string, actor: Actor | null) {
  const company = await db.company.findFirst({ where: { id, ...companyVisibility(actor) }, select: companySelect });
  if (!company) throw new ApiError(404, "Компания не найдена.");
  return companyDto(company, actor);
}
export async function findVacancy(id: string, actor: Actor | null) {
  const job = await db.vacancy.findFirst({ where: { id, ...jobVisibility(actor) }, include: jobInclude });
  if (!job) throw new ApiError(404, "Вакансия не найдена.");
  return jobDto(job, actor);
}
export async function companyLogo(id: string, actor: Actor | null) {
  const row = await db.company.findFirst({ where: { id, ...companyVisibility(actor) }, select: { logoData: true, logoMime: true } });
  if (!row?.logoData || !row.logoMime) throw new ApiError(404, "Логотип не найден.");
  return new Response(new Uint8Array(row.logoData), { headers: { "Content-Type": row.logoMime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
function logoInput(value: string | undefined) {
  if (value === undefined) return {};
  if (!value) return { logoData: null, logoMime: null };
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw new ApiError(400, "Логотип должен быть PNG, JPEG или WebP.");
  const bytes = Buffer.from(match[2], "base64"), mime = match[1];
  const valid = mime === "image/png" ? bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    : mime === "image/jpeg" ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      : bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP";
  if (!valid || bytes.length < 16 || bytes.length > 512 * 1024) throw new ApiError(400, "Повреждённый логотип или размер больше 512 КБ.");
  return { logoData: new Uint8Array(bytes), logoMime: mime };
}
function companyFields(input: CompanyInput) {
  const { name, city, industry, size, email, website, description, logo } = input;
  return { name, city, industry, size, email, website, description, nameKey: name.toLocaleLowerCase("ru"), ...logoInput(logo) };
}
async function record(tx: Transaction, actor: Actor, companyId: string, action: string) {
  await tx.catalogEvent.create({ data: { actorId: actor.id, companyId, action } });
}
async function lockCompany(tx: Transaction, id: string, actor: Actor, staff = false, permission: Permission = "profile") {
  if (!staff) return lockCompanyAccess(tx, actor, id, permission);
  await tx.$queryRaw`SELECT id FROM companies WHERE id = ${id} FOR UPDATE`;
  const company = await tx.company.findUnique({ where: { id }, include: { branches: true } });
  if (!company || (!staff && (company.ownerId !== actor.id || actor.role !== "employer"))) throw new ApiError(404, "Компания не найдена или нет доступа.");
  if (staff && !isStaff(actor)) throw new ApiError(403, "Недостаточно прав.");
  return company;
}
function checkVersion(actual: number, expected: number) {
  if (actual !== expected) throw new ApiError(409, "Данные уже изменены в другой вкладке. Обновите страницу перед сохранением.");
}
export async function createCompany(tx: Transaction, actor: Actor, input: CompanyInput, legacyId?: string) {
  const company = await tx.company.create({ data: { ...companyFields(input), ...(legacyId ? { id: legacyId, legacyId } : {}), ownerId: actor.id,
    branches: { create: input.branches.map((branch, position) => ({ ...branch, position })) },
  } });
  await tx.user.update({ where: { id: actor.id }, data: { activeCompanyId: company.id } });
  await record(tx, actor, company.id, `Зарегистрирована компания: ${company.name}`);
  return company;
}
export async function saveCompany(actor: Actor, id: string | null, input: CompanyInput, version?: number) {
  return db.$transaction(async tx => {
    if (!id) return createCompany(tx, actor, input);
    const current = await lockCompany(tx, id, actor); checkVersion(current.version, version!);
    const ids = input.branches.map(branch => branch.id);
    const removed = current.branches.filter(branch => !ids.includes(branch.id)).map(branch => branch.id);
    if (removed.length && await tx.vacancy.count({ where: { companyId: id, branchId: { in: removed } } })) throw new ApiError(409, "Филиал используется в вакансиях. Сначала перенесите их в другой офис.");
    if (ids.length && await tx.companyBranch.count({ where: { id: { in: ids }, companyId: { not: id } } })) throw new ApiError(400, "Филиал относится к другой компании.");
    await tx.companyBranch.deleteMany({ where: { companyId: id, id: { in: removed } } });
    for (const [position, branch] of input.branches.entries()) {
      await tx.companyBranch.upsert({ where: { id: branch.id }, create: { ...branch, companyId: id, position }, update: { name: branch.name, city: branch.city, address: branch.address, position } });
    }
    const company = await tx.company.update({ where: { id }, data: { ...companyFields(input), verified: false, version: { increment: 1 } } });
    await record(tx, actor, id, `Обновлён профиль компании: ${company.name}`);
    return company;
  });
}
export async function selectCompany(actor: Actor, companyId: string) {
  return db.$transaction(async tx => {
    await lockCompany(tx, companyId, actor, false, "view");
    await tx.user.update({ where: { id: actor.id }, data: { activeCompanyId: companyId } });
  });
}
export async function moderateCompany(actor: Actor, id: string, input: { version: number; action: "verify" | "revise" | "block"; reason: string }) {
  return db.$transaction(async tx => {
    const company = await lockCompany(tx, id, actor, true); checkVersion(company.version, input.version);
    await tx.company.update({ where: { id }, data: { blocked: input.action === "block", verified: input.action === "verify", moderationReason: input.reason, version: { increment: 1 } } });
    await record(tx, actor, id, `Компания ${company.name}: ${input.action === "block" ? "скрыта" : input.action === "verify" ? "подтверждена" : "возвращена на доработку"}. ${input.reason}`);
  });
}
export async function createVacancy(tx: Transaction, actor: Actor, input: VacancyInput, legacyId?: string, announce = true) {
  const company = await lockCompany(tx, input.companyId, actor, false, "jobs");
  if (company.blocked) throw new ApiError(403, "Компания скрыта. Публикация вакансий недоступна.");
  await validateCategories(tx, [input.category]);
  const { location, companyId, ...fields } = input;
  if (location !== "headquarters" && !company.branches.some(branch => branch.id === location)) throw new ApiError(400, "Выберите филиал этой компании.");
  const job = await tx.vacancy.create({ data: { ...fields, companyId, ...(legacyId ? { id: legacyId, legacyId } : {}), branchId: location === "headquarters" ? null : location, publishedAt: fields.status === "Published" ? new Date() : null } });
  await record(tx, actor, companyId, `${job.status === "Published" ? "Опубликована вакансия" : "Сохранён черновик"}: ${job.title}`);
  if (announce && job.status === "Published") await notifySavedSearches(tx, job.id);
  return job;
}
export async function saveVacancy(actor: Actor, id: string | null, input: VacancyInput, version?: number) {
  return db.$transaction(async tx => {
    if (!id) return createVacancy(tx, actor, input);
    const company = await lockCompany(tx, input.companyId, actor, false, "jobs");
    const previous = await tx.vacancy.findFirst({ where: { id, companyId: company.id } });
    if (!previous) throw new ApiError(404, "Вакансия не найдена.");
    checkVersion(previous.version, version!);
    if (company.blocked || (previous.moderationLocked && input.status === "Published")) throw new ApiError(403, "Публикация ограничена модератором.");
    await validateCategories(tx, [input.category]);
  const { location, companyId, ...fields } = input;
    if (location !== "headquarters" && !company.branches.some(branch => branch.id === location)) throw new ApiError(400, "Выберите филиал этой компании.");
    const job = await tx.vacancy.update({ where: { id }, data: { ...fields, companyId, branchId: location === "headquarters" ? null : location,
      publishedAt: input.status === "Published" && previous.status !== "Published" ? new Date() : previous.publishedAt,
      version: { increment: 1 },
    } });
    await record(tx, actor, company.id, `Сохранена вакансия: ${job.title}`);
    if (job.status === "Published" && previous.status !== "Published") await notifySavedSearches(tx, job.id);
    return job;
  }, { timeout: 30000 });
}
export async function changeVacancyStatus(actor: Actor, id: string, input: { status: JobStatus; version: number; reason: string }) {
  return db.$transaction(async tx => {
    const target = await tx.vacancy.findUnique({ where: { id }, select: { companyId: true } });
    if (!target) throw new ApiError(404, "Вакансия не найдена.");
    const staff = isStaff(actor), company = await lockCompany(tx, target.companyId, actor, staff, "jobs");
    const job = await tx.vacancy.findUniqueOrThrow({ where: { id } }); checkVersion(job.version, input.version);
    if (!staff && (input.status === "Rejected" || (input.status === "Published" && (company.blocked || job.moderationLocked)))) throw new ApiError(403, "Это действие недоступно. Публикация может быть ограничена модератором.");
    if (staff && input.reason.length < 5) throw new ApiError(400, "Укажите причину решения от 5 символов.");
    if (input.status === "Published" && company.blocked) throw new ApiError(403, "Сначала снимите блокировку компании.");
    await tx.vacancy.update({ where: { id }, data: { status: input.status,
      ...(staff ? { moderationLocked: input.status !== "Published", reason: input.reason } : {}),
      publishedAt: input.status === "Published" && job.status !== "Published" ? new Date() : job.publishedAt, version: { increment: 1 },
    } });
    await record(tx, actor, company.id, `Вакансия ${job.title}: ${jobStatuses[input.status]}.${staff ? ` ${input.reason}` : ""}`);
    if (input.status === "Published" && job.status !== "Published") await notifySavedSearches(tx, id);
  }, { timeout: 30000 });
}

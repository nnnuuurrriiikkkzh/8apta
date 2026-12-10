import "server-only";
import { companyRecipients } from "./communication-access";
import { notifyUsers } from "./notifications";
import { applicationStatuses } from "@/lib/applications";
import { Prisma } from "@/generated/prisma/client";
import { companyAccess, lockCompanyAccess } from "./company-access";
import { db } from "./db";
import { ApiError, type Actor } from "./api";
import type { ApplyInput, ProfileInput, ResumeInput } from "@/lib/recruiting-validation";
import type { Resume, SeekerData } from "@/lib/seeker";
import type { Response as Application } from "@/lib/platform";
import type { ApplicationStatus } from "@/lib/applications";
import type { Recruiting } from "@/lib/recruiting";

type Transaction = Prisma.TransactionClient;
const resumeSelect = {
  id: true, title: true, name: true, email: true, phone: true, city: true, summary: true,
  skills: true, experience: true, education: true, languages: true, portfolio: true,
  visibility: true, fileName: true, version: true, updatedAt: true, legacyId: true,
} satisfies Prisma.ResumeSelect;
const profileSelect = { title: true, phone: true, city: true, bio: true, avatarMime: true, version: true, updatedAt: true } satisfies Prisma.SeekerProfileSelect;
const applicationSelect = {
  id: true, applicantId: true, jobId: true, resumeSnapshot: true, jobTitle: true, companyName: true,
  jobCity: true, coverLetter: true, status: true, version: true, createdAt: true, updatedAt: true,
  job: { select: { companyId: true, company: { select: { name: true, ownerId: true, blocked: true } } } },
} satisfies Prisma.JobApplicationSelect;

function resumeDto(row: Prisma.ResumeGetPayload<{ select: typeof resumeSelect }>): Resume {
  const { id, title, name, email, phone, city, summary, skills, experience, education, languages, portfolio, visibility, fileName, version } = row;
  return { id, title, name, email, phone, city, summary, skills, experience, education, languages, portfolio, visibility, fileName, version, legacyId: row.legacyId || undefined, updatedAt: row.updatedAt.toISOString(), fileData: "",
    fileUrl: row.fileName ? `/api/resumes/${row.id}/file?v=${row.version}` : undefined };
}
function applicationAccess(actor: Actor): Prisma.JobApplicationWhereInput {
  if (["seeker", "employer"].includes(actor.role)) return { OR: [...(actor.role === "seeker" ? [{ applicantId: actor.id }] : []), { job: { company: { OR: [{ ownerId: actor.id }, companyAccess(actor, "applications")] } } }] };
  return { id: { in: [] } };
}
function applicationDto(row: Prisma.JobApplicationGetPayload<{ select: typeof applicationSelect }>, actor: Actor): Application {
  const snapshot = row.resumeSnapshot as unknown as Resume;
  const mine = row.applicantId === actor.id;
  const available = mine || row.status !== "Withdrawn";
  return { id: row.id, jobId: row.jobId, mine, name: snapshot.name, city: available ? snapshot.city : "",
    experience: available ? snapshot.experience : "", summary: available ? snapshot.summary : "",
    education: available ? snapshot.education : "", skills: available ? snapshot.skills.split(",").map(s => s.trim()).filter(Boolean) : [],
    coverLetter: available ? row.coverLetter : "", date: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
    status: row.status, version: row.version, companyId: row.job.companyId, companyName: row.job.company.name,
    jobTitle: row.jobTitle, jobCity: row.jobCity,
    ...(available ? { resume: { ...snapshot, fileData: "", fileUrl: snapshot.fileName ? `/api/applications/${row.id}/file` : undefined } } : {}),
  };
}
export async function recruitingFor(actor: Actor): Promise<Recruiting> {
  const [user, applications] = await Promise.all([
    actor.role === "seeker" ? db.user.findUniqueOrThrow({ where: { id: actor.id }, select: {
      name: true, email: true, seekerProfile: { select: profileSelect },
      resumes: { select: resumeSelect, orderBy: [{ updatedAt: "desc" }, { id: "asc" }] },
    } }) : null,
    db.jobApplication.findMany({ where: applicationAccess(actor), select: applicationSelect, orderBy: [{ createdAt: "desc" }, { id: "asc" }] }),
  ]);
  let seeker: SeekerData | null = null;
  if (user) {
    const profile = user.seekerProfile;
    seeker = { version: 1, profileVersion: profile?.version || 0, resumes: user.resumes.map(resumeDto), profile: {
      name: user.name, email: user.email, title: profile?.title || "", phone: profile?.phone || "",
      city: profile?.city || "", bio: profile?.bio || "",
      avatar: profile?.avatarMime ? `/api/seeker/profile/avatar?v=${profile.updatedAt.getTime()}` : "",
    } };
  }
  return { viewerId: actor.id, seeker, applications: applications.map(row => applicationDto(row, actor)) };
}
function checkVersion(actual: number, expected: number) {
  if (actual !== expected) throw new ApiError(409, "Данные изменены в другой вкладке. Обновите страницу перед сохранением.");
}
async function lockUser(tx: Transaction, actor: Actor) {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${actor.id} FOR UPDATE`;
}
function avatarInput(value: string | undefined) {
  if (value === undefined) return {};
  if (!value) return { avatarData: null, avatarMime: null };
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw new ApiError(400, "Фото должно быть PNG, JPEG или WebP.");
  const bytes = Buffer.from(match[2], "base64"), mime = match[1];
  const valid = mime === "image/png" ? bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    : mime === "image/jpeg" ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      : bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP";
  if (!valid || bytes.length < 16 || bytes.length > 512 * 1024) throw new ApiError(400, "Повреждённое фото или размер больше 512 КБ.");
  return { avatarData: new Uint8Array(bytes), avatarMime: mime };
}
async function writeProfile(tx: Transaction, actor: Actor, input: ProfileInput, version: number) {
  const current = await tx.seekerProfile.findUnique({ where: { userId: actor.id } });
  checkVersion(current?.version || 0, version);
  const { name, avatar, ...fields } = input;
  await tx.user.update({ where: { id: actor.id }, data: { name } });
  return tx.seekerProfile.upsert({ where: { userId: actor.id },
    create: { userId: actor.id, ...fields, ...avatarInput(avatar) },
    update: { ...fields, ...avatarInput(avatar), version: { increment: 1 } }, select: { version: true } });
}
export async function saveProfile(actor: Actor, input: ProfileInput, version: number) {
  return db.$transaction(async tx => { await lockUser(tx, actor); return writeProfile(tx, actor, input, version); });
}
function pdfInput(input: ResumeInput) {
  if (input.fileData === undefined) return {};
  if (!input.fileData) return { fileData: null, fileName: "" };
  const match = /^data:application\/pdf;base64,([A-Za-z0-9+/]+={0,2})$/.exec(input.fileData);
  if (!match) throw new ApiError(400, "Прикрепите PDF-файл.");
  const bytes = Buffer.from(match[1], "base64");
  if (bytes.length > 1024 * 1024 || bytes.subarray(0, 5).toString() !== "%PDF-" || !bytes.subarray(-1024).includes(Buffer.from("%%EOF"))) throw new ApiError(400, "Повреждённый PDF или размер больше 1 МБ.");
  if (!input.fileName) throw new ApiError(400, "Укажите имя PDF-файла.");
  return { fileData: new Uint8Array(bytes), fileName: input.fileName };
}
async function writeResume(tx: Transaction, actor: Actor, input: ResumeInput, id?: string, version?: number, legacyId?: string) {
  const { fileData, fileName, ...fields } = input;
  const file = pdfInput({ ...fields, fileData, fileName });
  if (id) {
    const current = await tx.resume.findFirst({ where: { id, ownerId: actor.id }, select: { version: true } });
    if (!current) throw new ApiError(404, "Резюме не найдено.");
    checkVersion(current.version, version!);
    return tx.resume.update({ where: { id }, data: { ...fields, ...file, version: { increment: 1 } }, select: resumeSelect });
  }
  if (await tx.resume.count({ where: { ownerId: actor.id } }) >= 50) throw new ApiError(400, "Можно сохранить до 50 резюме. Удалите ненужные перед добавлением новых.");
  return tx.resume.create({ data: { ...fields, ...file, ownerId: actor.id, ...(legacyId ? { id: legacyId, legacyId } : {}) }, select: resumeSelect });
}
export async function saveResume(actor: Actor, input: ResumeInput, id?: string, version?: number) {
  return db.$transaction(async tx => { await lockUser(tx, actor); return resumeDto(await writeResume(tx, actor, input, id, version)); });
}
export async function removeResume(actor: Actor, id: string, version: number) {
  return db.$transaction(async tx => {
    await lockUser(tx, actor);
    const current = await tx.resume.findFirst({ where: { id, ownerId: actor.id }, select: { version: true } });
    if (!current) throw new ApiError(404, "Резюме не найдено.");
    checkVersion(current.version, version);
    await tx.resume.delete({ where: { id } });
  });
}
export async function importSeeker(actor: Actor, input: { profile?: ProfileInput; resumes: { legacyId: string; resume: ResumeInput }[] }) {
  return db.$transaction(async tx => {
    await lockUser(tx, actor);
    if (input.profile && !await tx.seekerProfile.findUnique({ where: { userId: actor.id } })) await writeProfile(tx, actor, input.profile, 0);
    const ids: string[] = [];
    for (const item of input.resumes) {
      const existing = await tx.resume.findUnique({ where: { id: item.legacyId }, select: { ownerId: true, legacyId: true } });
      if (existing) {
        if (existing.ownerId !== actor.id || existing.legacyId !== item.legacyId) throw new ApiError(409, "Перенос не изменяет существующие или чужие резюме.");
      } else await writeResume(tx, actor, item.resume, undefined, undefined, item.legacyId);
      ids.push(item.legacyId);
    }
    return { ids };
  }, { timeout: 30000 });
}
export async function submitApplication(actor: Actor, input: ApplyInput) {
  try {
    return await db.$transaction(async tx => {
      const location = await tx.vacancy.findUnique({ where: { id: input.jobId }, select: { companyId: true } });
      if (!location) throw new ApiError(404, "Вакансия недоступна.");
      // Match the catalog's lock order, so closure or moderation cannot race a submission.
      await tx.$queryRaw`SELECT id FROM companies WHERE id = ${location.companyId} FOR SHARE`;
      await tx.$queryRaw`SELECT id FROM vacancies WHERE id = ${input.jobId} FOR SHARE`;
      const job = await tx.vacancy.findFirst({ where: { id: input.jobId, status: "Published", company: { blocked: false, ownerId: { not: null }, owner: { blocked: false, role: "employer" } } }, include: { company: true, branch: true } });
      if (!job) throw new ApiError(409, "Вакансия закрыта, скрыта или является учебным примером. Выберите вакансию действующего работодателя.");
      await tx.$queryRaw`SELECT id FROM resumes WHERE id = ${input.resumeId} AND "ownerId" = ${actor.id} FOR SHARE`;
      const resume = await tx.resume.findFirst({ where: { id: input.resumeId, ownerId: actor.id } });
      if (!resume) throw new ApiError(404, "Резюме не найдено.");
      checkVersion(resume.version, input.resumeVersion);
      if (resume.visibility !== "application") throw new ApiError(400, "Разрешите использование резюме при отклике в его настройках видимости.");
      const snapshot = resumeDto(resume);
      delete snapshot.fileUrl; delete snapshot.legacyId;
      const application = await tx.jobApplication.create({ data: {
        applicantId: actor.id, jobId: job.id, resumeId: resume.id,
        resumeSnapshot: snapshot as unknown as Prisma.InputJsonObject, fileData: resume.fileData,
        jobTitle: job.title, companyName: job.company.name, jobCity: job.branch?.city || job.company.city,
        coverLetter: input.coverLetter,
      }, select: applicationSelect });
      await notifyUsers(tx, (await companyRecipients(tx, job.companyId)).filter(id => id !== actor.id), {
        eventKey: `application:${application.id}`, kind: "application", title: "Новый отклик",
        text: `Получен отклик на вакансию «${job.title}».`, href: `/dashboard/employer/applications?application=${application.id}`,
        companyId: job.companyId, applicationId: application.id,
      });
      return applicationDto(application, actor);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ApiError(409, "Вы уже откликнулись на эту вакансию. Предыдущий отклик можно отозвать в кабинете.");
    throw error;
  }
}
export async function getApplication(actor: Actor, id: string) {
  const row = await db.jobApplication.findFirst({ where: { id, ...applicationAccess(actor) }, select: applicationSelect });
  if (!row) throw new ApiError(404, "Отклик не найден.");
  return applicationDto(row, actor);
}
export async function changeApplicationStatus(actor: Actor, id: string, version: number, status: ApplicationStatus) {

  return db.$transaction(async tx => {
    const current = await tx.jobApplication.findFirst({ where: { id, ...applicationAccess(actor) }, select: applicationSelect });
    if (!current) throw new ApiError(404, "Отклик не найден.");
    if (status === "Withdrawn") {
      if (current.applicantId !== actor.id) throw new ApiError(403, "Нельзя отозвать чужой отклик.");
    } else {
      if (current.applicantId === actor.id) throw new ApiError(403, "Нельзя рассматривать собственный отклик.");
      await lockCompanyAccess(tx, actor, current.job.companyId, "applications");
    }
    if (current.status === "Withdrawn") throw new ApiError(409, "Отклик уже отозван. Его статус нельзя изменить.");
    const changed = await tx.jobApplication.updateMany({ where: { id, version, status: { not: "Withdrawn" }, ...applicationAccess(actor) }, data: { status, version: { increment: 1 } } });
    if (!changed.count) throw new ApiError(409, "Статус уже изменён. Обновите список откликов.");
    if (status !== "Withdrawn") await notifyUsers(tx, [current.applicantId], {
      eventKey: `application:${id}:status:${version + 1}`, kind: "application", title: "Статус отклика изменён",
      text: `«${current.jobTitle}»: ${applicationStatuses[status]}.`, href: "/dashboard/seeker/applications", applicationId: id,
    });
    return applicationDto(await tx.jobApplication.findUniqueOrThrow({ where: { id }, select: applicationSelect }), actor);
  });
}
function privateFile(bytes: Uint8Array, type: string, filename?: string) {
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'",
    ...(filename ? { "Content-Disposition": `attachment; filename="resume.pdf"; filename*=UTF-8''${encodeURIComponent(filename).replaceAll("'", "%27")}` } : {}),
  } });
}
export async function profileAvatar(actor: Actor) {
  const row = await db.seekerProfile.findUnique({ where: { userId: actor.id }, select: { avatarData: true, avatarMime: true } });
  if (!row?.avatarData || !row.avatarMime) throw new ApiError(404, "Фото не найдено.");
  return privateFile(row.avatarData, row.avatarMime);
}
export async function resumeFile(actor: Actor, id: string) {
  const row = await db.resume.findFirst({ where: { id, ownerId: actor.id }, select: { fileData: true, fileName: true } });
  if (!row?.fileData) throw new ApiError(404, "PDF не найден.");
  return privateFile(row.fileData, "application/pdf", row.fileName);
}
export async function applicationFile(actor: Actor, id: string) {
  const row = await db.jobApplication.findFirst({ where: { id, ...applicationAccess(actor) }, select: { fileData: true, resumeSnapshot: true, applicantId: true, status: true } });
  if (!row?.fileData || (row.applicantId !== actor.id && row.status === "Withdrawn")) throw new ApiError(404, "PDF недоступен.");
  return privateFile(row.fileData, "application/pdf", (row.resumeSnapshot as unknown as Resume).fileName);
}

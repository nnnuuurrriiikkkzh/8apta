import { z } from "zod";
import { cities } from "./cities";

const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const city = text(2, 80).refine(value => cities.includes(value), "Выберите город Казахстана из списка.");
export const revisionSchema = z.number().int().positive();
export const branchSchema = z.object({ id: z.uuid(), name: text(2, 100), city, address: text(3, 250) }).strict();
export const companyInputSchema = z.object({
  name: text(2, 120).transform(value => value.replace(/\s+/g, " ")),
  city, industry: text(2, 120), size: text(1, 80), email: z.email().max(254),
  website: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(500)]),
  description: text(30, 5000),
  branches: z.array(branchSchema).max(50),
  logo: z.string().max(710000).optional(),
}).strict().superRefine((value, ctx) => {
  const ids = new Set<string>(), locations = new Set<string>();
  value.branches.forEach((branch, i) => {
    const location = `${branch.name}|${branch.city}|${branch.address}`.toLocaleLowerCase("ru");
    if (ids.has(branch.id) || locations.has(location)) ctx.addIssue({ code: "custom", path: ["branches", i], message: "Филиал уже добавлен." });
    ids.add(branch.id); locations.add(location);
  });
});
export const companyUpdateSchema = z.object({ version: revisionSchema, company: companyInputSchema }).strict();
const lines = z.array(text(1, 1500)).min(1).max(50).refine(value => value.join("\n").length <= 6000, "Список слишком длинный.");
export const vacancyInputSchema = z.object({
  companyId: text(1, 100), title: text(3, 120), category: text(2, 120),
  location: z.union([z.literal("headquarters"), z.uuid()]),
  format: z.enum(["В офисе", "Удалённо", "Гибрид"]),
  employment: z.enum(["Полная занятость", "Частичная занятость", "Стажировка"]),
  experience: z.enum(["Без опыта", "1–3 года", "3–6 лет", "Более 6 лет"]),
  min: z.number().int().min(0).max(100000000), max: z.number().int().min(0).max(100000000),
  tags: z.array(text(1, 80)).max(30), description: text(20, 6000),
  tasks: lines, requirements: lines, conditions: text(1, 6000),
  status: z.enum(["Draft", "Published"]),
}).strict().refine(value => value.max >= value.min, { path: ["max"], message: "Верхняя граница зарплаты меньше нижней." });
export const vacancyUpdateSchema = z.object({ version: revisionSchema, job: vacancyInputSchema }).strict();
export const vacancyStatusSchema = z.object({
  version: revisionSchema, status: z.enum(["Published", "Closed", "Archived", "Rejected"]), reason: text(0, 1000).default(""),
}).strict();
export const companyModerationSchema = z.object({ version: revisionSchema, action: z.enum(["verify", "revise", "block"]), reason: text(5, 1000) }).strict();
export const activeCompanySchema = z.object({ companyId: text(1, 100) }).strict();
export const catalogImportSchema = z.object({
  companies: z.array(z.object({
    legacyId: z.uuid(), company: companyInputSchema,
    jobs: z.array(z.object({ legacyId: z.uuid(), job: vacancyInputSchema, archivedStatus: z.enum(["Closed", "Archived"]).optional() }).strict()).max(100),
  }).strict()).min(1).max(20),
}).strict();
export type CompanyInput = z.infer<typeof companyInputSchema>;
export type VacancyInput = z.infer<typeof vacancyInputSchema>;

import { z } from "zod";
import { cities } from "./cities";

const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const city = text(2, 80).refine(value => cities.includes(value), "Выберите город Казахстана из списка.");
export const versionSchema = z.object({ version: z.number().int().positive() }).strict();
export const profileInputSchema = z.object({
  name: text(2, 100), title: text(0, 120), phone: text(0, 40),
  city: z.union([z.literal(""), city]), bio: text(0, 1500), avatar: z.string().max(710000).optional(),
}).strict();
export const profileUpdateSchema = z.object({ version: z.number().int().nonnegative(), profile: profileInputSchema }).strict();
export const resumeInputSchema = z.object({
  title: text(2, 120), name: text(2, 100), email: z.email().max(254), phone: text(0, 40), city,
  summary: text(0, 3000), skills: text(0, 3000), experience: text(0, 3000), education: text(0, 3000), languages: text(0, 3000),
  portfolio: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(500)]),
  visibility: z.enum(["private", "application"]),
  fileName: text(0, 180).refine(value => !/[\x00-\x1f\x7f/\\]/.test(value), "Проверьте имя PDF-файла.").optional(),
  fileData: z.string().max(1400000).optional(),
}).strict();
export const resumeUpdateSchema = z.object({ version: z.number().int().positive(), resume: resumeInputSchema }).strict();
export const applySchema = z.object({
  jobId: text(1, 100), resumeId: z.uuid(), resumeVersion: z.number().int().positive(),
  coverLetter: text(0, 3000), consent: z.literal(true, { error: "Подтвердите передачу копии резюме работодателю." }),
}).strict();
export const applicationStatusSchema = z.object({
  version: z.number().int().positive(), status: z.enum(["Submitted", "Viewed", "Interview", "Accepted", "Rejected", "Withdrawn"]),
}).strict();
export const seekerImportSchema = z.object({
  profile: profileInputSchema.optional(),
  resumes: z.array(z.object({ legacyId: z.uuid(), resume: resumeInputSchema }).strict()).max(20),
}).strict().refine(value => value.profile || value.resumes.length, "Нет данных для переноса.");
export type ProfileInput = z.infer<typeof profileInputSchema>;
export type ResumeInput = z.infer<typeof resumeInputSchema>;
export type ApplyInput = z.infer<typeof applySchema>;

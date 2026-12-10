import { z } from "zod";
const role = z.enum(["admin", "moderator", "recruiter"]);
const version = z.number().int().positive();
export const teamJoinSchema = z.object({ companyId: z.string().min(1).max(100), role, message: z.string().trim().min(10).max(2000) }).strict();
export const teamDecisionSchema = z.object({ version, status: z.enum(["Accepted", "Rejected", "Withdrawn"]), role: role.optional(), reason: z.string().trim().max(1000).default("") }).strict();
export const memberChangeSchema = z.object({ version, role: role.nullable() }).strict();

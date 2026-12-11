import "server-only";
import { betterAuth } from "better-auth/minimal";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { z } from "zod";
import { db } from "./db";
import { siteSettings } from "./site-config";
import { sendAccountMail } from "./mail";
import { accountMail } from "@/lib/account-mail";

const nameSchema = z.string().trim().min(2).max(100).transform(value => value.replace(/\s+/g, " "));
const publicRoles = ["seeker", "employer"] as const;
const secret = process.env.BETTER_AUTH_SECRET;
if (!secret || secret.length < 32 || secret.startsWith("REPLACE_")) {
  throw new Error("Укажите случайный BETTER_AUTH_SECRET: выполните npm run backend:setup или настройте окружение сервера.");
}

export const auth = betterAuth({
  appName: "JobHub",
  baseURL: process.env.BETTER_AUTH_URL,
  secret,
  database: prismaAdapter(db, { provider: "postgresql", transaction: true }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 100,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 1800,
    sendResetPassword: async ({ user, url }) => {
      const mail = accountMail("reset", url);
      await sendAccountMail(user.email, mail.subject, mail.text, mail.html);
    },
  },
  emailVerification: {
    expiresIn: 3600,
    sendVerificationEmail: async ({ user, url }) => {
      const mail = accountMail("verify", url);
      await sendAccountMail(user.email, mail.subject, mail.text, mail.html);
    },
  },
  user: {
    additionalFields: {
      role: { type: ["seeker", "employer", "moderator", "admin"], defaultValue: "seeker", input: false },
      accountType: { type: [...publicRoles], required: true, defaultValue: "seeker" },
      blocked: { type: "boolean", defaultValue: false, input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    // Always read the database, so revocation and role changes take effect immediately.
    cookieCache: { enabled: false },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 60, max: 5 },
      "/send-verification-email": { window: 60, max: 3 },
      "/request-password-reset": { window: 60, max: 3 },
    },
  },
  hooks: {
    before: createAuthMiddleware(async ctx => {
      if (ctx.path === "/sign-up/email" && !(await siteSettings()).registration) throw new APIError("FORBIDDEN", { message: "Регистрация временно закрыта. Вход в существующие аккаунты доступен." });
      if (ctx.path === "/sign-up/email" || ctx.path === "/update-user") {
        if (["role", "blocked", "emailVerified"].some(key => key in (ctx.body || {})) ||
          (ctx.path === "/update-user" && "accountType" in (ctx.body || {}))) {
          throw new APIError("FORBIDDEN", { message: "Недостаточно прав для изменения роли аккаунта." });
        }
        if (ctx.path === "/sign-up/email" || ctx.body?.name !== undefined) {
          const parsed = nameSchema.safeParse(ctx.body?.name);
          if (!parsed.success) throw new APIError("BAD_REQUEST", { message: "Имя должно содержать от 2 до 100 символов." });
          ctx.body.name = parsed.data;
        }
      }
      if (ctx.path === "/sign-up/email" && !publicRoles.includes(ctx.body?.accountType ?? "seeker")) {
        throw new APIError("BAD_REQUEST", { message: "Выберите роль соискателя или работодателя." });
      }
    }),
  },
  databaseHooks: {
    user: { create: { before: async user => ({ data: {
      ...user, role: user.accountType === "employer" ? "employer" : "seeker", blocked: false,
    } }) } },
    session: { create: { before: async (session, context) => {
      // Signup creates the user and session in one transaction. Read through
      // the auth adapter so the new, not-yet-committed user is visible here.
      const user = context
        ? await context.context.internalAdapter.findUserById(session.userId)
        : await db.user.findUnique({ where: { id: session.userId } });
      if (!user || ("blocked" in user && user.blocked)) throw new APIError("FORBIDDEN", { message: "Вход в этот аккаунт ограничен." });
    } } },
  },
});

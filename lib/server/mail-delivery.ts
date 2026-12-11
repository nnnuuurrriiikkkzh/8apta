// Server/CLI implementation; never import into client components.
import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import nodemailer from "nodemailer";
import { z } from "zod";

type Environment = Record<string, string | undefined>;
export class MailConfigurationError extends Error {}

export function mailConfiguration(env: Environment) {
  const mode = env.MAIL_TRANSPORT || "smtp";
  if (mode === "file") {
    if (env.NODE_ENV === "production") throw new MailConfigurationError("MAIL_TRANSPORT=file разрешён только для разработки. Настройте SMTP.");
    return { mode: "file" as const };
  }
  if (mode !== "smtp") throw new MailConfigurationError("MAIL_TRANSPORT должен быть smtp или file.");
  const host = env.SMTP_HOST?.trim(), from = env.MAIL_FROM?.trim();
  if (!host || !/^[a-zA-Z0-9.:-]+$/.test(host)) throw new MailConfigurationError("Укажите SMTP_HOST без протокола и пути.");
  if (!from || /[\r\n]/.test(from) || !z.email().safeParse(from.match(/^[^<>]*<([^<>]+)>$/)?.[1] || from).success) throw new MailConfigurationError("Укажите MAIL_FROM: email или JobHub <email>.");
  const port = Number(env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new MailConfigurationError("SMTP_PORT должен быть числом от 1 до 65535.");
  if (env.SMTP_SECURE && !["true", "false"].includes(env.SMTP_SECURE)) throw new MailConfigurationError("SMTP_SECURE должен быть true или false.");
  const secure = env.SMTP_SECURE ? env.SMTP_SECURE === "true" : port === 465;
  if (port === 465 && !secure) throw new MailConfigurationError("Для порта 465 установите SMTP_SECURE=true.");
  if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD)) throw new MailConfigurationError("SMTP_USER и SMTP_PASSWORD заполняются вместе.");
  const local = ["localhost", "127.0.0.1", "::1"].includes(host);
  const insecureLocal = env.SMTP_ALLOW_INSECURE_LOCAL === "true";
  if (insecureLocal && !local) throw new MailConfigurationError("Незашифрованный SMTP разрешён только на loopback для тестирования.");
  return { mode: "smtp" as const, from, options: {
    host, port, secure, requireTLS: !secure && !insecureLocal,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD! } : undefined,
    tls: { minVersion: "TLSv1.2" as const, rejectUnauthorized: true },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
    disableFileAccess: true, disableUrlAccess: true, logger: false, debug: false,
  } };
}

// SMTP responses can contain credentials and recipient addresses. Never expose them.
export function mailFailure(error: unknown) {
  if (error instanceof MailConfigurationError) return error.message;
  const code = (error as { code?: string })?.code;
  if (code === "EAUTH") return "Почтовый сервер отклонил авторизацию. Проверьте SMTP_USER и SMTP_PASSWORD.";
  if (["ETIMEDOUT", "ECONNECTION", "ESOCKET", "EDNS"].includes(code || "")) return "Не удалось подключиться к почтовому серверу. Проверьте адрес, порт и доступ к сети.";
  if (["ETLS", "EREQUIRETLS"].includes(code || "")) return "Не удалось установить защищённое соединение с почтовым сервером.";
  if (code === "EENVELOPE") return "Почтовый сервер отклонил отправителя или получателя. Проверьте разрешённый адрес отправителя.";
  return "Почтовый сервер не принял письмо. Проверьте настройки сервиса и повторите попытку.";
}

export function createAccountMailer(env: Environment = process.env, directory = path.join(process.cwd(), ".local", "mail")) {
  const config = mailConfiguration(env);
  const transport = config.mode === "smtp" ? nodemailer.createTransport(config.options) : null;
  return {
    mode: config.mode,
    async verify() { if (transport) await transport.verify(); },
    async send(to: string, subject: string, text: string, html?: string) {
      if (!z.email().safeParse(to).success || /[\r\n]/.test(subject)) throw new MailConfigurationError("Некорректный адрес получателя или тема письма.");
      if (config.mode === "file") {
        await mkdir(directory, { recursive: true });
        await writeFile(path.join(directory, `${Date.now()}-${randomUUID()}.json`), JSON.stringify({ to, subject, text, html, createdAt: new Date().toISOString() }, null, 2), { mode: 0o600, flag: "wx" });
        return;
      }
      const result = await transport!.sendMail({ from: config.from, to, subject, text, html });
      if (!result.accepted?.length || result.rejected?.length) throw new Error("Mail rejected");
    },
    close() { transport?.close(); },
  };
}

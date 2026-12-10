import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import nodemailer from "nodemailer";

export async function sendAccountMail(to: string, subject: string, text: string) {
  if (process.env.MAIL_TRANSPORT === "file" && process.env.NODE_ENV !== "production") {
    // Development mailbox is outside public/. Never expose reset links through an API.
    const directory = path.join(process.cwd(), ".local", "mail");
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, `${Date.now()}-${randomUUID()}.json`),
      JSON.stringify({ to, subject, text, createdAt: new Date().toISOString() }, null, 2), { mode: 0o600 });
    return;
  }
  if (!process.env.SMTP_HOST || !process.env.MAIL_FROM) {
    throw new Error("Настройте SMTP_HOST и MAIL_FROM для отправки писем.");
  }
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
  });
  await transport.sendMail({ from: process.env.MAIL_FROM, to, subject, text });
}

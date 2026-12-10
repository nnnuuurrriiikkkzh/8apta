import "server-only";
import { connection } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "./session";
import { Prisma } from "@/generated/prisma/client";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export type Actor = NonNullable<Awaited<ReturnType<typeof getCurrentSession>>>["user"];
export async function requireActor(request: Request, roles?: string[]) {
  const session = await getCurrentSession(request.headers);
  if (!session) throw new ApiError(401, "Войдите в аккаунт.");
  if (roles && !roles.includes(session.user.role)) throw new ApiError(403, "Недостаточно прав для этого действия.");
  return session.user;
}
export async function readBody<T>(request: Request, schema: z.ZodType<T>, limit = 800000): Promise<T> {
  const expected = new URL(process.env.BETTER_AUTH_URL!).origin;
  if (request.headers.get("origin") !== expected || request.headers.get("sec-fetch-site") === "cross-site") throw new ApiError(403, "Запрос с другого сайта запрещён.");
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new ApiError(415, "Ожидаются данные JSON.");
  if (Number(request.headers.get("content-length")) > limit) throw new ApiError(413, "Слишком большой запрос.");
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "Не переданы данные.");
  const chunks: Uint8Array[] = []; let size = 0;
  for (;;) {
    const { value, done } = await reader.read(); if (done) break;
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); throw new ApiError(413, "Слишком большой запрос."); }
    chunks.push(value);
  }
  let value: unknown;
  try { value = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw new ApiError(400, "Не удалось прочитать данные формы."); }
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new ApiError(400, /[А-Яа-яЁё]/.test(issue.message) ? issue.message : `Проверьте поле «${issue.path.join(".") || "форма"}».`);
  }
  return result.data;
}
export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}
export async function api(action: () => Promise<Response>): Promise<Response> {
  // A live catalog must never be read or turned into an error response at build time.
  await connection();
  try { return await action(); }
  catch (error) {
    if (error instanceof ApiError) return json({ error: error.message }, error.status);
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") return json({ error: "Такое название компании или идентификатор уже используется." }, 409);
      if (["P2003", "P2025", "P2034"].includes(error.code)) return json({ error: "Данные изменились. Обновите страницу и повторите действие." }, 409);
    }
    console.error("Catalog API failed", error instanceof Error ? error.name : "Unknown error");
    return json({ error: "Сервер временно недоступен. Попробуйте ещё раз." }, 503);
  }
}

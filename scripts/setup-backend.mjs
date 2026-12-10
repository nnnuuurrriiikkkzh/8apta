import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import dotenv from "dotenv";
import { root, startLocalDatabase, runPrisma, run } from "./local-database.mjs";

const envPath = path.join(root, ".env");
if (!existsSync(envPath)) {
  const password = randomBytes(24).toString("hex");
  const secret = randomBytes(48).toString("base64url");
  await writeFile(envPath, `DATABASE_URL=postgresql://jobhub:${password}@127.0.0.1:54329/jobhub\nBETTER_AUTH_URL=http://localhost:3000\nBETTER_AUTH_SECRET=${secret}\nLOCAL_DATABASE=true\nMAIL_TRANSPORT=file\n`, { flag: "wx", mode: 0o600 });
  console.log("Создан .env с отдельными случайными ключами. Не публикуйте этот файл.");
}
dotenv.config({ path: envPath, quiet: true });
if (!process.env.BETTER_AUTH_SECRET || process.env.BETTER_AUTH_SECRET.length < 32) {
  throw new Error("Укажите BETTER_AUTH_SECRET длиной не меньше 32 случайных символов.");
}
await runPrisma(["generate"]);
const stop = await startLocalDatabase();
try {
  await runPrisma(["migrate", "deploy"]);
  if (process.env.LOCAL_DATABASE === "true") await run(process.execPath, ["--import", "tsx", path.join(root, "scripts", "seed-catalog.ts")]);
  console.log("База, аккаунты, компании и вакансии готовы. Запуск сайта: npm run dev");
} finally { await stop(); }

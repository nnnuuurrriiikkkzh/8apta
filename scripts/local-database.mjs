import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import pg from "pg";
import dotenv from "dotenv";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(root, ".env"), quiet: true });

export function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, stdio: "inherit", windowsHide: true, ...options });
    child.once("error", reject);
    child.once("exit", code => code === 0 ? resolve() : reject(new Error(`Команда завершилась с кодом ${code}.`)));
  });
}

export function runPrisma(args) {
  return run(process.execPath, [path.join(root, "node_modules/prisma/build/index.js"), ...args]);
}

export async function startLocalDatabase() {
  if (!process.env.DATABASE_URL) throw new Error("Сначала выполните npm run backend:setup.");
  if (process.env.LOCAL_DATABASE !== "true") return async () => {};
  if (process.env.NODE_ENV === "production") throw new Error("Для production используйте внешнюю PostgreSQL и LOCAL_DATABASE=false.");
  const url = new URL(process.env.DATABASE_URL);
  const port = Number(url.port);
  if (!["127.0.0.1", "localhost"].includes(url.hostname) || port < 1024 || port > 65535) {
    throw new Error("Локальная база должна слушать loopback-адрес и отдельный порт выше 1023.");
  }
  const databaseName = decodeURIComponent(url.pathname.slice(1));
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(databaseName)) throw new Error("Недопустимое имя базы данных.");
  const adminUrl = new URL(url); adminUrl.pathname = "/postgres";
  const connect = async () => {
    const client = new pg.Client({ connectionString: adminUrl.toString(), connectionTimeoutMillis: 3000 });
    try { await client.connect(); return client; }
    catch (error) { await client.end().catch(() => {}); throw error; }
  };
  let client, stop = async () => {};
  try { client = await connect(); }
  catch (error) {
    if (error.code !== "ECONNREFUSED" && !error.errors?.every(item => item.code === "ECONNREFUSED")) throw error;
    const dataDir = path.join(root, ".local", "postgres");
    await mkdir(path.dirname(dataDir), { recursive: true });
    const platform = process.platform === "win32" ? "windows" : process.platform;
    const { pg_ctl } = await import(`@embedded-postgres/${platform}-${process.arch}`);
    if (!existsSync(path.join(dataDir, "PG_VERSION"))) {
      const { default: EmbeddedPostgres } = await import("embedded-postgres");
      const database = new EmbeddedPostgres({
        databaseDir: dataDir, port, user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
        persistent: true, authMethod: "scram-sha-256", initdbFlags: ["--encoding=UTF8", "--locale=C"],
        onLog: () => {}, onError: error => console.error(error),
      });
      console.log("Создаём локальную PostgreSQL…");
      await database.initialise();
    }
    await run(pg_ctl, ["-D", dataDir, "-l", path.join(root, ".local", "postgres.log"), "-w", "-t", "30", "-o", `-h 127.0.0.1 -p ${port}`, "start"]);
    let stopped = false;
    stop = async () => {
      if (stopped) return;
      stopped = true;
      // Graceful checkpoint, only for the cluster started by this process. Data stays intact.
      await run(pg_ctl, ["-D", dataDir, "-m", "fast", "-w", "-t", "30", "stop"]);
    };
    try { client = await connect(); } catch (error) { await stop(); throw error; }
  }
  try {
    const existing = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [databaseName]);
    if (!existing.rowCount) await client.query(`CREATE DATABASE ${client.escapeIdentifier(databaseName)}`);
  } catch (error) { await stop(); throw error; }
  finally { await client.end(); }
  return stop;
}

import { spawn } from "node:child_process";
import path from "node:path";
import { root, run, startLocalDatabase } from "./local-database.mjs";

const stopDatabase = await startLocalDatabase();
const args = process.argv.slice(2);
const authUrl = new URL(process.env.BETTER_AUTH_URL || "http://localhost:3000");
const portIndex = args.findIndex(arg => arg === "--port" || arg === "-p");
const inlinePort = args.find(arg => arg.startsWith("--port="))?.split("=")[1];
const port = inlinePort || (portIndex >= 0 ? args[portIndex + 1] : authUrl.port || "3000");
if (!port || !/^\d+$/.test(port) || Number(port) < 1024 || Number(port) > 65535) {
  await stopDatabase(); throw new Error("Укажите корректный порт сайта от 1024 до 65535.");
}
authUrl.port = port;
if (portIndex < 0 && !inlinePort) args.push("--port", port);
const child = spawn(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), "dev", "--webpack", ...args],
  { cwd: root, stdio: "inherit", windowsHide: true, env: { ...process.env, BETTER_AUTH_URL: authUrl.origin } });
let stopping = false;
async function finish(code = 0) {
  if (stopping) return;
  stopping = true;
  if (child.exitCode === null && child.pid) {
    if (process.platform === "win32") await run("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" }).catch(() => {});
    else child.kill("SIGTERM");
  }
  await stopDatabase();
  process.exitCode = code;
}
child.once("error", async error => { console.error(error.message); await finish(1); });
child.once("exit", code => { void finish(code || 0); });
process.once("SIGINT", () => { void finish(); });
process.once("SIGTERM", () => { void finish(); });

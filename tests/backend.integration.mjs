import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { smtpFixture } from "./smtp-fixture.mjs";
import { testAccountMail, testAccountMailUI } from "./account-mail.integration.mjs";
import { testPlatformConfig } from "./platform-config.integration.mjs";
import { testPlatformConfigUI } from "./platform-config-ui.integration.mjs";
import { testSaved } from "./saved.integration.mjs";
import { testSavedUI } from "./saved-ui.integration.mjs";
import { testCases } from "./cases.integration.mjs";
import { testCasesUI } from "./cases-ui.integration.mjs";
import { testCommunication } from "./communication.integration.mjs";
import { testCommunicationUI } from "./communication-ui.integration.mjs";
import { testAdminUsers } from "./admin-users.integration.mjs";
import { testAdminUsersUI } from "./admin-users-ui.integration.mjs";
import { testTeamUI } from "./team-ui.integration.mjs";
import { testTeam } from "./team.integration.mjs";
import { testCatalog } from "./catalog.integration.mjs";
import { testCatalogUI } from "./catalog-ui.integration.mjs";
import { testRecruiting } from "./recruiting.integration.mjs";
import { testRecruitingUI } from "./recruiting-ui.integration.mjs";
import { root, run, runPrisma, startLocalDatabase } from "../scripts/local-database.mjs";

// A new database per run: never migrate, reset, or delete the developer's jobhub database.
const originalUrl = new URL(process.env.DATABASE_URL);
assert.equal(process.env.LOCAL_DATABASE, "true", "Integration tests require the managed local PostgreSQL.");
assert.ok(["127.0.0.1", "localhost"].includes(originalUrl.hostname));
const databaseName = `jobhub_test_${randomUUID().replaceAll("-", "")}`;
const testUrl = new URL(originalUrl); testUrl.pathname = `/${databaseName}`;
process.env.DATABASE_URL = testUrl.toString();
// Never let a configured cloud migration URL escape the isolated test database.
process.env.DIRECT_URL = testUrl.toString();
const stopDatabase = await startLocalDatabase();
const client = new pg.Client({ connectionString: testUrl.toString() });
let server, log, browser, smtp, completed = 0;
const mailDir = path.join(root, ".local", "mail");
const runId = randomUUID();
const aliceEmail = `alice-${runId}@jobhub.test`, bobEmail = `bob-${runId}@jobhub.test`;
const password = `Test-${randomUUID()}!`, newPassword = `New-${randomUUID()}!`;
const port = await new Promise((resolve, reject) => {
  const socket = createServer(); socket.once("error", reject);
  socket.listen(0, "127.0.0.1", () => { const port = socket.address().port; socket.close(() => resolve(port)); });
});
const origin = `http://127.0.0.1:${port}`;
const ok = title => { completed++; console.log(`PASS ${completed}: ${title}`); };
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function actor() {
  const cookies = new Map();
  return { cookies, async request(url, body, extra = {}, method) {
    const response = await fetch(`${origin}${url}`, {
      method: method || (body === undefined ? "GET" : "POST"), redirect: "manual",
      headers: { Origin: origin, "Content-Type": "application/json", Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "), ...extra },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";", 1)[0], index = pair.indexOf("=");
      cookies.set(pair.slice(0, index), pair.slice(index + 1));
    }
    const text = await response.text();
    let json; try { json = JSON.parse(text); } catch { json = null; }
    return { status: response.status, headers: response.headers, json, text };
  } };
}

async function startServer(production = false) {
  log = createWriteStream(path.join(root, ".local", "backend-test.log"), { flags: "a" });
  server = spawn(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), ...(production ? ["start"] : ["dev", "--webpack"]), "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, NODE_ENV: production ? "production" : "development", JOBHUB_BACKEND_TEST: production ? "false" : "true", BETTER_AUTH_URL: origin, MAIL_TRANSPORT: "file", ...(smtp?.env || {}) },
  });
  server.stdout.pipe(log, { end: false }); server.stderr.pipe(log, { end: false });
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error("Test server stopped; see .local/backend-test.log");
    try {
      const response = await fetch(`${origin}/api/account`, { signal: AbortSignal.timeout(2000) });
      if (response.status === 401) return;
    } catch { /* Waiting for compilation. */ }
    await delay(300);
  }
  throw new Error("Test server timeout; see .local/backend-test.log");
}

async function stopServer() {
  if (server && server.exitCode === null) {
    const exited = new Promise(resolve => server.once("exit", resolve));
    if (process.platform === "win32") await run("taskkill", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore" }).catch(() => {});
    else server.kill("SIGTERM");
    await exited;
  }
  log?.end();
}

async function latestMail(email, subject) {
  for (const file of (await readdir(mailDir)).sort().reverse()) {
    if (!file.endsWith(".json")) continue;
    const mail = JSON.parse(await readFile(path.join(mailDir, file), "utf8"));
    if (mail.to === email && mail.subject === subject) return mail;
  }
  throw new Error("Expected local email was not created.");
}

try {
  await runPrisma(["migrate", "deploy"]);
  await client.connect();
  await mkdir(mailDir, { recursive: true });
  if (process.argv.includes("--mail-only")) smtp = await smtpFixture();
  await startServer(Boolean(smtp) && process.argv.includes("--production-ui"));
  if (smtp) {
    const fixture = await testAccountMail({ actor, origin, smtp, client, password, ok });
    if (process.argv.includes("--ui")) {
      await stopServer(); await startServer(process.argv.includes("--production-ui"));
      const { chromium } = await import("@playwright/test");
      browser = await chromium.launch({ channel: "chrome", headless: true });
      await testAccountMailUI({ browser, origin, root, fixture, smtp, ok });
    }
  } else if (process.argv.includes("--communication-only") || process.argv.includes("--support-only") || process.argv.includes("--saved-only") || process.argv.includes("--platform-only")) {
    const admin = actor(), guest = actor();
    assert.equal((await admin.request("/api/auth/sign-up/email", { name: "Администратор Проверки", email: bobEmail, password, accountType: "seeker" })).status, 200);
    await run(process.execPath, [path.join(root, "scripts/set-role.mjs"), bobEmail, "admin"]);
    assert.equal((await admin.request("/api/auth/sign-in/email", { email: bobEmail, password })).status, 200);
    const fixture = await (process.argv.includes("--platform-only") ? testPlatformConfig : process.argv.includes("--saved-only") ? testSaved : process.argv.includes("--support-only") ? testCases : testCommunication)({ actor, guest, admin, client, password, ok, restart: async () => { await stopServer(); await startServer(); } });
    if (process.argv.includes("--ui")) {
      if (process.argv.includes("--production-ui")) { await stopServer(); await startServer(true); }
      const { chromium } = await import("@playwright/test");
      browser = await chromium.launch({ channel: "chrome", headless: true });
      await (process.argv.includes("--platform-only") ? testPlatformConfigUI : process.argv.includes("--saved-only") ? testSavedUI : process.argv.includes("--support-only") ? testCasesUI : testCommunicationUI)({ browser, origin, root, fixture, ok });
    }
  } else {
  const guest = actor(), alice = actor(), bob = actor();
  assert.equal((await guest.request("/api/account")).status, 401);
  ok("гость не получает данные аккаунта");
  const first = await alice.request("/api/auth/sign-up/email", { name: "Алия Тест", email: aliceEmail, password, accountType: "seeker" });
  assert.equal(first.status, 200, JSON.stringify(first.json));
  assert.equal(first.json.user.role, "seeker");
  assert.ok(first.headers.getSetCookie().some(cookie => /httponly/i.test(cookie) && /samesite=lax/i.test(cookie)));
  const second = await bob.request("/api/auth/sign-up/email", { name: "Бекзат Тест", email: bobEmail, password, accountType: "employer" });
  assert.equal(second.status, 200, JSON.stringify(second.json));
  assert.equal(second.json.user.role, "employer");
  const aliceId = first.json.user.id, bobId = second.json.user.id;
  assert.notEqual(aliceId, bobId);
  ok("регистрация двух ролей, отдельные аккаунты, HttpOnly cookie");
  assert.equal((await alice.request(`/api/account?userId=${bobId}`)).json.user.id, aliceId);
  assert.equal((await bob.request(`/api/account?userId=${aliceId}`)).json.user.id, bobId);
  const hashes = await client.query("SELECT password FROM accounts");
  assert.equal(hashes.rowCount, 2);
  assert.ok(hashes.rows.every(row => row.password && row.password !== password && row.password.length > 80));
  assert.notEqual(hashes.rows[0].password, hashes.rows[1].password);
  ok("данные аккаунтов разделены; пароли хранятся с индивидуальной солью и хешем");
  assert.equal((await guest.request("/api/auth/sign-in/email", { email: aliceEmail, password: "incorrect-password" })).status, 401);
  const duplicate = await guest.request("/api/auth/sign-up/email", { name: "Дубликат", email: aliceEmail.toUpperCase(), password, accountType: "employer" });
  assert.ok(duplicate.status >= 400 && duplicate.status < 500);
  assert.equal((await client.query("SELECT COUNT(*)::int AS count FROM users")).rows[0].count, 2);
  ok("неверный пароль и повторный email отклоняются");
  assert.equal((await guest.request("/api/auth/sign-up/email", { name: "Подмена роли", email: `forged-${runId}@jobhub.test`, password, accountType: "seeker", role: "admin" })).status, 403);
  assert.equal((await guest.request("/api/auth/sign-up/email", { name: "Подмена роли", email: `forged2-${runId}@jobhub.test`, password, accountType: "moderator" })).status, 400);
  assert.equal((await alice.request("/api/auth/update-user", { role: "admin" })).status, 403);
  assert.equal((await alice.request("/api/auth/update-user", { accountType: "employer" })).status, 403);
  const csrf = await alice.request("/api/auth/update-user", { name: "Подмена имени" }, { Origin: "https://untrusted.example" });
  assert.equal(csrf.status, 403);
  ok("подмена роли и запрос изменения с чужого сайта запрещены");
  assert.equal((await alice.request("/api/auth/update-user", { name: "Алия Обновлённая", userId: bobId })).status, 200);
  assert.equal((await alice.request("/api/account")).json.user.name, "Алия Обновлённая");
  assert.equal((await bob.request("/api/account")).json.user.name, "Бекзат Тест");
  ok("изменение имени сохраняется только в собственном аккаунте");
  const otherSession = actor();
  assert.equal((await otherSession.request("/api/auth/sign-in/email", { email: aliceEmail, password })).status, 200);
  assert.equal((await alice.request("/api/auth/change-password", { currentPassword: "wrong-password", newPassword, revokeOtherSessions: true })).status, 400);
  assert.equal((await alice.request("/api/auth/change-password", { currentPassword: password, newPassword, revokeOtherSessions: true })).status, 200);
  assert.equal((await otherSession.request("/api/account")).status, 401);
  assert.equal((await alice.request("/api/account")).status, 200);
  ok("смена пароля проверяет старый пароль и отзывает другие сеансы");
  const forgotten = await guest.request("/api/auth/request-password-reset", { email: aliceEmail, redirectTo: `${origin}/reset-password` });
  const unknown = await guest.request("/api/auth/request-password-reset", { email: `unknown-${runId}@jobhub.test`, redirectTo: `${origin}/reset-password` });
  assert.equal(forgotten.status, 200); assert.deepEqual(unknown.json, forgotten.json);
  const mail = await latestMail(aliceEmail, "Восстановление доступа к JobHub");
  const recovery = await fetch(mail.text.match(/https?:\/\/\S+/)[0], { redirect: "manual" });
  const token = new URL(recovery.headers.get("location"), origin).searchParams.get("token");
  assert.ok(token);
  const resetPassword = `Reset-${randomUUID()}!`;
  assert.equal((await guest.request("/api/auth/reset-password", { token, newPassword: resetPassword })).status, 200);
  assert.ok((await guest.request("/api/auth/reset-password", { token, newPassword })).status >= 400);
  assert.equal((await alice.request("/api/account")).status, 401);
  assert.equal((await alice.request("/api/auth/sign-in/email", { email: aliceEmail, password: newPassword })).status, 401);
  assert.equal((await alice.request("/api/auth/sign-in/email", { email: aliceEmail, password: resetPassword })).status, 200);
  ok("восстановление по одноразовой ссылке, отзыв сеансов и одинаковый ответ для неизвестного email");
  assert.equal((await guest.request("/api/auth/request-password-reset", { email: bobEmail, redirectTo: `${origin}/reset-password` })).status, 200);
  const expiredMail = await latestMail(bobEmail, "Восстановление доступа к JobHub");
  const expiredLink = expiredMail.text.match(/https?:\/\/\S+/)[0];
  const expiredRows = await client.query('UPDATE verifications SET "expiresAt" = $1 RETURNING "expiresAt"', [new Date(0)]);
  assert.ok(expiredRows.rowCount > 0);
  const expired = await fetch(expiredLink, { redirect: "manual" });
  assert.equal(expired.status, 302);
  assert.ok(new URL(expired.headers.get("location"), origin).searchParams.has("error"), "Expired reset must redirect with an error");
  assert.equal((await guest.request("/api/auth/request-password-reset", { email: bobEmail, redirectTo: `${origin}/reset-password` })).status, 429);
  ok("просроченная ссылка отклоняется, частые запросы восстановления ограничены");
  assert.equal((await alice.request("/api/auth/send-verification-email", { email: aliceEmail, callbackURL: `${origin}/verify-email` })).status, 200);
  const verificationMail = await latestMail(aliceEmail, "Подтвердите email в JobHub");
  const verified = await fetch(verificationMail.text.match(/https?:\/\/\S+/)[0], { redirect: "manual" });
  assert.equal(verified.status, 302);
  assert.equal((await alice.request("/api/account")).json.user.emailVerified, true);
  ok("email подтверждается настоящей подписанной ссылкой");
  const savedCookies = new Map(alice.cookies);
  assert.equal((await alice.request("/api/auth/sign-out", {})).status, 200);
  alice.cookies.clear(); for (const [key, value] of savedCookies) alice.cookies.set(key, value);
  assert.equal((await alice.request("/api/account")).status, 401);
  ok("выход отзывает сеанс в базе даже при повторном использовании старой cookie");
  await client.query('UPDATE users SET blocked = true WHERE id = $1', [bobId]);
  assert.equal((await bob.request("/api/account")).status, 401);
  assert.equal((await guest.request("/api/auth/sign-in/email", { email: bobEmail, password })).status, 403);
  await client.query('UPDATE users SET blocked = false WHERE id = $1', [bobId]);
  ok("заблокированный аккаунт не получает доступ");
  await run(process.execPath, [path.join(root, "scripts", "set-role.mjs"), bobEmail, "admin"]);
  assert.equal((await bob.request("/api/account")).status, 401);
  assert.equal((await bob.request("/api/auth/sign-in/email", { email: bobEmail, password })).status, 200);
  assert.equal((await bob.request("/api/account")).json.user.role, "admin");
  ok("назначение роли через локальную команду отзывает предыдущие сеансы");
  await stopServer(); await startServer();
  assert.equal((await alice.request("/api/auth/sign-in/email", { email: aliceEmail, password: resetPassword })).status, 200);
  assert.equal((await alice.request("/api/account")).json.user.name, "Алия Обновлённая");
  ok("аккаунт и новый пароль сохраняются после перезапуска сервера");

  await testCatalog({ actor, guest, seeker: alice, admin: bob, client, ok, run, root, password, restart: async () => { await stopServer(); await startServer(); } });

  const recruitingFixture = await testRecruiting({ actor, guest, admin: bob, client, password, ok, restart: async () => { await stopServer(); await startServer(); } });

  const teamFixture = await testTeam({ actor, guest, admin: bob, client, password, ok, restart: async () => { await stopServer(); await startServer(); } });

  const adminFixture = await testAdminUsers({ actor, guest, admin: bob, seeker: alice, client, password, ok, run, root, adminEmail: bobEmail });

  const platformFixture = await testPlatformConfig({ actor, guest, admin: bob, client, password, ok, restart: async () => { await stopServer(); await startServer(); } });
  const savedFixture = await testSaved({ actor, guest, client, password, ok, restart: async () => { await stopServer(); await startServer(); } });
  const casesFixture = await testCases({ actor, guest, admin: bob, client, password, ok });
  const communicationFixture = await testCommunication({ actor, guest, admin: bob, client, password, ok, restart: async () => { await stopServer(); await startServer(); } });

  const webRole = `jobhub_web_${randomUUID().replaceAll("-", "")}`;
  const protectedTables = ["users", "sessions", "accounts", "verifications", "companies", "company_branches", "vacancies", "catalog_events", "seeker_profiles", "resumes", "job_applications", "company_members", "team_requests", "user_access_events", "site_settings", "job_categories", "platform_events", "favorites", "saved_searches", "support_tickets", "support_messages", "reports", "report_events", "chat_messages", "chat_reads", "notifications", "_prisma_migrations"];
  const relationList = protectedTables.map(name => `public.${client.escapeIdentifier(name)}`).join(", ");
  await client.query(`CREATE ROLE ${client.escapeIdentifier(webRole)} NOLOGIN`);
  try {
    await client.query(`GRANT USAGE ON SCHEMA public TO ${client.escapeIdentifier(webRole)}`);
    await client.query(`GRANT SELECT, INSERT ON ${relationList} TO ${client.escapeIdentifier(webRole)}`);
    await client.query(`SET ROLE ${client.escapeIdentifier(webRole)}`);
    for (const table of protectedTables) assert.equal((await client.query(`SELECT count(*)::int AS count FROM public.${client.escapeIdentifier(table)}`)).rows[0].count, 0);
    await assert.rejects(client.query('INSERT INTO companies (id, name, "nameKey", city, industry, size, email, description, "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())', [randomUUID(), "forbidden", "forbidden", "Алматы", "test", "test", "test@example.com", "test"]), error => error.code === "42501");
  } finally {
    await client.query("RESET ROLE");
    await client.query(`REVOKE ALL ON ${relationList} FROM ${client.escapeIdentifier(webRole)}`);
    await client.query(`REVOKE USAGE ON SCHEMA public FROM ${client.escapeIdentifier(webRole)}`);
    await client.query(`DROP ROLE ${client.escapeIdentifier(webRole)}`);
  }
  ok("защита Supabase Data API: обычная роль не читает и не изменяет таблицы даже с выданными SQL-разрешениями");

  if (process.argv.includes("--ui")) {
    if (process.argv.includes("--production-ui")) { await stopServer(); await startServer(true); }
    const { chromium } = await import("@playwright/test");
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const context = await browser.newContext({ viewport: { width: 1365, height: 950 } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));
    await page.goto(`${origin}/register`);
    await page.getByLabel("Найти сотрудника").check();
    await page.getByLabel("Имя", { exact: true }).fill("Компания Тестовый Владелец");
    const uiEmail = `ui-${runId}@jobhub.test`;
    await page.getByLabel("Email", { exact: true }).fill(uiEmail);
    await page.getByLabel("Пароль", { exact: true }).fill(password);
    await page.getByLabel("Повтори пароль", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Создать аккаунт", exact: true }).click();
    await page.waitForURL("**/dashboard/employer/company", { timeout: 60000 });
    await page.getByRole("link", { name: /Компания Тестовый Владелец/ }).waitFor();
    await page.screenshot({ path: path.join(root, ".local", "backend-employer.png"), fullPage: true });
    await testCatalogUI({ page, browser, origin, root, ok });
    await page.goto(`${origin}/admin`);
    await page.waitForURL("**/dashboard/employer");
    await page.getByRole("button", { name: "Выйти", exact: true }).click();
    await page.waitForURL(`${origin}/`);
    await page.goto(`${origin}/dashboard/seeker`);
    await page.waitForURL("**/login");
    await page.evaluate(() => localStorage.setItem("jobhub-demo-session", "admin"));
    await page.goto(`${origin}/admin`);
    await page.waitForURL("**/login");
    await page.getByLabel("Email", { exact: true }).fill(aliceEmail);
    await page.getByLabel("Пароль", { exact: true }).fill(resetPassword);
    await page.getByRole("button", { name: "Войти", exact: true }).click();
    await page.waitForURL(`${origin}/`);
    await page.getByRole("link", { name: /Кабинет/ }).first().click();
    await page.waitForURL("**/dashboard/seeker");
    await page.getByText("Алия Обновлённая", { exact: true }).first().waitFor();
    assert.equal(await page.getByText("Компания Тестовый Владелец", { exact: true }).count(), 0);
    await page.goto(`${origin}/dashboard/seeker/resumes`);
    assert.equal(await page.getByText("Александр Ким", { exact: true }).count(), 0);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${origin}/settings`);
    await page.getByRole("heading", { name: "Смена пароля" }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await page.screenshot({ path: path.join(root, ".local", "backend-mobile.png"), fullPage: true });
    assert.deepEqual(pageErrors, []);
    ok("браузер: регистрация, имена, вход/выход, роли, поддельная демосессия и мобильные настройки");
    await testRecruitingUI({ browser, origin, root, fixture: recruitingFixture, ok });
    await testTeamUI({ browser, origin, root, fixture: teamFixture, ok });
    await testAdminUsersUI({ browser, origin, root, fixture: adminFixture, ok });
    await testCommunicationUI({ browser, origin, root, fixture: communicationFixture, ok });
    await testCasesUI({ browser, origin, root, fixture: casesFixture, ok });
    await testSavedUI({ browser, origin, root, fixture: savedFixture, ok });
    await testPlatformConfigUI({ browser, origin, root, fixture: platformFixture, ok });
  }
  }
  console.log(`Backend integration: ${completed} checks passed.`);
} finally {
  await browser?.close();
  await stopServer();
  await smtp?.close();
  await client.end().catch(() => {});
  const adminUrl = new URL(originalUrl); adminUrl.pathname = "/postgres";
  const admin = new pg.Client({ connectionString: adminUrl.toString() });
  try {
    await admin.connect();
    assert.ok(/^jobhub_test_[a-f0-9]{32}$/.test(databaseName));
    await admin.query(`DROP DATABASE ${admin.escapeIdentifier(databaseName)} WITH (FORCE)`);
  } finally { await admin.end(); await stopDatabase(); }
}

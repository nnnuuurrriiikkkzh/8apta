import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import path from "node:path";

export async function testAdminUsers({ actor, guest, admin, seeker, client, password, ok, run, root, adminEmail }) {
  const expect = (response, status) => { assert.equal(response.status, status, JSON.stringify(response.json)); return response.json; };
  const patch = (who, id, body, headers = {}) => who.request(`/api/admin/users/${id}`, body, headers, "PATCH");
  const current = async id => (await client.query('SELECT id, role, blocked, "accessVersion" FROM users WHERE id=$1', [id])).rows[0];
  const adminId = expect(await admin.request("/api/account"), 200).user.id;
  const target = actor(), targetEmail = `access-${randomUUID()}@jobhub.test`;
  const user = expect(await target.request("/api/auth/sign-up/email", { name: "Проверка Доступа", email: targetEmail, password, accountType: "seeker" }), 200).user;
  const input = { accessVersion: 1, role: "moderator", blocked: false, reason: "Назначение модератором для проверки" };
  for (const who of [guest, seeker]) {
    const status = who === guest ? 401 : 403;
    expect(await who.request("/api/admin/users"), status);
    expect(await who.request("/api/admin/user-events"), status);
    expect(await patch(who, user.id, input), status);
  }
  expect(await patch(admin, user.id, input, { Origin: "https://untrusted.example" }), 403);
  expect(await patch(admin, user.id, { ...input, email: "spoof@jobhub.test" }), 400);
  expect(await patch(admin, user.id, { ...input, reason: " " }), 400);
  expect(await patch(admin, "missing", input), 404);
  expect(await admin.request("/api/admin/users?page=-1"), 400);
  ok("админка: сервер запрещает чужие роли, CSRF, неизвестные поля и неверные запросы");

  const list = expect(await admin.request(`/api/admin/users?q=${targetEmail.toUpperCase()}`), 200);
  assert.equal(list.total, 1); assert.equal(list.users[0].id, user.id);
  assert.deepEqual(Object.keys(list.users[0]).sort(), ["id", "name", "email", "emailVerified", "role", "blocked", "accessVersion", "createdAt"].sort());
  const seedIds = Array.from({ length: 23 }, () => randomUUID());
  for (const [index, id] of seedIds.entries()) await client.query('INSERT INTO users (id,name,email,"updatedAt") VALUES ($1,$2,$3,NOW())', [id, "Paging Fixture", `page-${index}-${id}@jobhub.test`]);
  const first = expect(await admin.request("/api/admin/users?q=Paging%20Fixture"), 200);
  const second = expect(await admin.request("/api/admin/users?q=Paging%20Fixture&page=2"), 200);
  assert.equal(first.users.length, 20); assert.equal(second.users.length, 3);
  assert.equal(new Set([...first.users, ...second.users].map(u => u.id)).size, 23);
  assert.equal(expect(await admin.request("/api/admin/users?q=Paging%20Fixture&page=999"), 200).page, 2);
  await client.query("DELETE FROM users WHERE id=ANY($1::text[])", [seedIds]);
  ok("админка: поиск без учёта регистра, безопасный состав данных и страницы без пропусков");

  const otherSession = actor(); expect(await otherSession.request("/api/auth/sign-in/email", { email: targetEmail, password }), 200);
  const changed = expect(await patch(admin, user.id, input), 200);
  assert.equal(changed.user.accessVersion, 2);
  for (const session of [target, otherSession]) expect(await session.request("/api/account"), 401);
  expect(await target.request("/api/auth/sign-in/email", { email: targetEmail, password }), 200);
  assert.equal(expect(await target.request("/api/account"), 200).user.role, "moderator");
  expect(await target.request("/api/admin/users"), 403);
  expect(await target.request("/moderator"), 200);
  expect(await patch(admin, user.id, { ...input, blocked: true }), 409);
  ok("админка: новая роль действует на сервере, все старые сеансы отозваны, устаревшая версия отклонена");

  expect(await patch(admin, user.id, { ...input, accessVersion: 2, blocked: true }), 200);
  expect(await target.request("/api/account"), 401);
  expect(await target.request("/api/auth/sign-in/email", { email: targetEmail, password }), 403);
  const blocked = expect(await admin.request(`/api/admin/users?q=${targetEmail}&status=blocked&role=moderator`), 200);
  assert.equal(blocked.total, 1);
  expect(await patch(admin, user.id, { ...input, accessVersion: 3, blocked: false }), 200);
  expect(await target.request("/api/auth/sign-in/email", { email: targetEmail, password }), 200);
  assert.equal((await client.query('SELECT count(*)::int AS n FROM accounts WHERE "userId"=$1', [user.id])).rows[0].n, 1);
  const events = expect(await admin.request("/api/admin/user-events"), 200).events.filter(e => e.target.email === targetEmail);
  assert.equal(events.length, 3); assert.ok(events.every(e => e.actor.email === adminEmail && e.reason === input.reason));
  for (const event of expect(await admin.request("/api/admin/user-events"), 200).events) {
    const instant = Date.parse(event.createdAt);
    assert.ok(instant <= Date.now() + 5000, "SQL and Prisma audit timestamps must not appear in the future");
    const stored = (await client.query('SELECT "createdAt" FROM user_access_events WHERE id=$1', [event.id])).rows[0].createdAt;
    assert.equal(instant, stored.getTime(), "API must preserve the timestamp stored by both SQL and Prisma");
  }
  ok("админка: блокировка запрещает вход, разблокировка сохраняет аккаунт, журнал содержит автора и причину");

  assert.equal((await client.query("SELECT count(*)::int AS n FROM users WHERE role='admin' AND NOT blocked")).rows[0].n, 1);
  expect(await patch(admin, adminId, { ...input, accessVersion: (await current(adminId)).accessVersion, role: "seeker" }), 409);
  expect(await patch(admin, adminId, { ...input, accessVersion: (await current(adminId)).accessVersion, role: "admin", blocked: true }), 409);
  await assert.rejects(run(process.execPath, [path.join(root, "scripts/set-role.mjs"), adminEmail, "seeker"], { stdio: "ignore" }));
  ok("админка: последний администратор защищён от блокировки и понижения, включая команду account:role");

  expect(await patch(admin, user.id, { ...input, accessVersion: 4, role: "admin" }), 200);
  expect(await target.request("/api/auth/sign-in/email", { email: targetEmail, password }), 200);
  const race = await Promise.all([
    patch(admin, user.id, { ...input, accessVersion: 5, role: "seeker" }),
    patch(target, adminId, { ...input, accessVersion: (await current(adminId)).accessVersion, role: "seeker" }),
  ]);
  assert.equal(race.filter(r => r.status === 200).length, 1);
  assert.ok(race.some(r => [401, 403].includes(r.status)));
  assert.equal((await client.query("SELECT count(*)::int AS n FROM users WHERE role='admin' AND NOT blocked")).rows[0].n, 1);
  // Restore the shared test fixture through the same supported role command.
  await run(process.execPath, [path.join(root, "scripts/set-role.mjs"), adminEmail, "admin"]);
  expect(await admin.request("/api/auth/sign-in/email", { email: adminEmail, password }), 200);
  if ((await current(user.id)).role === "admin") {
    const self = expect(await patch(target, user.id, { ...input, accessVersion: (await current(user.id)).accessVersion, role: "seeker" }), 200);
    assert.equal(self.reauthenticate, true); expect(await target.request("/api/account"), 401);
  }
  ok("админка: параллельные изменения повторно проверяют права и сохраняют активного администратора");
  return { adminEmail, targetEmail, targetId: user.id, password };
}

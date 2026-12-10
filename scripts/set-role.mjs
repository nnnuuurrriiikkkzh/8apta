import pg from "pg";
import { randomUUID } from "node:crypto";
import { startLocalDatabase } from "./local-database.mjs";

const [email, role] = process.argv.slice(2);
if (!email || !["seeker", "employer", "moderator", "admin"].includes(role)) {
  throw new Error("Использование: npm run account:role -- email@example.com moderator|admin|seeker|employer");
}
const stop = await startLocalDatabase();
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await client.connect();
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(82471, 1)");
  const result = await client.query('SELECT id, role, blocked FROM users WHERE email = $1 FOR UPDATE', [email.trim().toLowerCase()]);
  if (!result.rowCount) throw new Error("Сначала зарегистрируйте этот аккаунт на сайте.");
  const target = result.rows[0];
  if (target.role === "admin" && !target.blocked && role !== "admin") {
    const active = await client.query("SELECT count(*)::int AS count FROM users WHERE role = 'admin' AND blocked = false");
    if (active.rows[0].count <= 1) throw new Error("Нельзя убрать доступ у последнего активного администратора.");
  }
  if (target.role !== role) {
    await client.query('UPDATE users SET role = $1, "accessVersion" = "accessVersion" + 1, "updatedAt" = NOW() WHERE id = $2', [role, target.id]);
    await client.query('INSERT INTO user_access_events (id, "targetId", "oldRole", "newRole", "oldBlocked", "newBlocked", reason) VALUES ($1,$2,$3,$4,$5,$5,$6)', [randomUUID(), target.id, target.role, role, target.blocked, "Назначение роли через серверную команду account:role"]);
  }
  await client.query('DELETE FROM sessions WHERE "userId" = $1', [result.rows[0].id]);
  await client.query("COMMIT");
  console.log(`Роль изменена на ${role}. Для применения войдите в аккаунт заново.`);
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  throw error;
} finally { await client.end(); await stop(); }

import pg from "pg";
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
  const result = await client.query('UPDATE users SET role = $1, "updatedAt" = NOW() WHERE email = $2 RETURNING id', [role, email.trim().toLowerCase()]);
  if (!result.rowCount) throw new Error("Сначала зарегистрируйте этот аккаунт на сайте.");
  await client.query('DELETE FROM sessions WHERE "userId" = $1', [result.rows[0].id]);
  await client.query("COMMIT");
  console.log(`Роль изменена на ${role}. Для применения войдите в аккаунт заново.`);
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  throw error;
} finally { await client.end(); await stop(); }

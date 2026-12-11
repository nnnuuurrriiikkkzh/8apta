import dotenv from "dotenv";
import pg from "pg";
import { databasePoolConfig, databaseUrl } from "../lib/database-config";

dotenv.config({ quiet: true });
const tables = ["users", "sessions", "accounts", "verifications", "companies", "company_branches", "vacancies", "catalog_events", "seeker_profiles", "resumes", "job_applications", "_prisma_migrations", "company_members", "team_requests", "user_access_events", "site_settings", "job_categories", "platform_events", "favorites", "saved_searches", "support_tickets", "support_messages", "reports", "report_events", "chat_messages", "chat_reads", "notifications"];
async function main() {
  const migration = process.argv.includes("--migration");
  const client = new pg.Client({ ...databasePoolConfig(process.env), connectionString: databaseUrl(process.env, migration) });
  try {
    await client.connect();
    await client.query("BEGIN READ ONLY");
    const result = await client.query("SELECT relname, relrowsecurity FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relname = ANY($1::text[])", [tables]);
    const missing = tables.filter(table => !result.rows.some(row => row.relname === table));
    if (missing.length) throw new Error("Не все таблицы созданы. Выполните npm run db:migrate.");
    if (result.rows.some(row => !row.relrowsecurity)) throw new Error("Защита таблиц не применена. Выполните npm run db:migrate.");
    // Confirms that the backend's connection can read every protected table.
    for (const table of tables) await client.query(`SELECT 1 FROM public.${client.escapeIdentifier(table)} LIMIT 0`);
    const privilege = await client.query("SELECT bool_or(rolbypassrls OR oid = (SELECT relowner FROM pg_class WHERE oid = 'public.users'::regclass)) AS allowed FROM pg_roles WHERE rolname = current_user");
    if (!privilege.rows[0].allowed) throw new Error("Для серверного подключения нужен владелец таблиц или роль BYPASSRLS.");
    await client.query("COMMIT");
    console.log(`Подключение ${migration ? "для миграций" : "сайта"} работает. Таблицы и защита доступа проверены. Данные не изменялись.`);
  } finally { await client.end(); }
}
main().catch(error => {
  // Connection errors can contain a connection string. Do not print raw messages from pg.
  const message = error instanceof Error && /[А-Яа-яЁё]/.test(error.message) ? error.message : "Не удалось подключиться. Проверьте адрес, пароль, сертификат и доступность базы.";
  console.error(message); process.exitCode = 1;
});

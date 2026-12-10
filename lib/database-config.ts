// Shared by the server, Prisma CLI and maintenance scripts. Never import into UI.
type Environment = Record<string, string | undefined>;

export function databaseUrl(environment: Environment, migration = false): string {
  const value = migration ? environment.DIRECT_URL?.trim() || environment.DATABASE_URL : environment.DATABASE_URL;
  if (!value) throw new Error("Не задан DATABASE_URL. Выполните npm run backend:setup или настройте подключение Supabase.");
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("Проверьте формат DATABASE_URL / DIRECT_URL."); }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname || !url.pathname.slice(1)) throw new Error("Нужен адрес PostgreSQL с названием базы данных.");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (environment.LOCAL_DATABASE === "true" && !local) throw new Error("Для облачной базы установите LOCAL_DATABASE=false.");
  if (migration && url.port === "6543" && /(?:\.supabase\.com|\.supabase\.co)$/.test(url.hostname)) {
    throw new Error("Для миграций Supabase задайте DIRECT_URL: Session pooler или Direct connection, порт 5432.");
  }
  if (!local) {
    // Verify the database identity; never silently disable certificate validation.
    const ssl = url.searchParams.get("sslmode");
    if (ssl && ssl !== "verify-full") throw new Error("Для облачной базы используйте sslmode=verify-full. При необходимости добавьте сертификат Supabase через sslrootcert.");
    if (url.searchParams.get("uselibpqcompat") === "true" || url.searchParams.get("ssl") === "false") throw new Error("Проверка TLS облачной базы должна оставаться включённой.");
    url.searchParams.set("sslmode", "verify-full");
  }
  return url.toString();
}

export function databasePoolConfig(environment: Environment) {
  const max = Number(environment.DATABASE_POOL_MAX || 5);
  if (!Number.isInteger(max) || max < 1 || max > 50) throw new Error("DATABASE_POOL_MAX должен быть целым числом от 1 до 50.");
  // Prisma's pg adapter serializes timestamps as UTC without an offset and reads them as UTC.
  // Keep SQL defaults and application writes on the same clock even when local PostgreSQL uses another zone.
  return { connectionString: databaseUrl(environment), options: "-c timezone=UTC", max, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 30_000 };
}

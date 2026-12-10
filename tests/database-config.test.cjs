const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const api = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, "../lib/database-config.ts"), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, { exports: api, URL });
const local = "postgresql://test:private@127.0.0.1:54329/jobhub_test";
const pooled = "postgresql://prisma.example:private@aws-0-example.pooler.supabase.com:6543/postgres";
const direct = pooled.replace(":6543/", ":5432/");

test("Runtime uses pooled URL; migrations use the separate session connection", () => {
  const env = { DATABASE_URL: pooled, DIRECT_URL: direct, LOCAL_DATABASE: "false" };
  assert.equal(new URL(api.databaseUrl(env)).port, "6543");
  assert.equal(new URL(api.databaseUrl(env, true)).port, "5432");
  assert.equal(new URL(api.databaseUrl(env)).searchParams.get("sslmode"), "verify-full");
  assert.equal(api.databaseUrl({ DATABASE_URL: local, DIRECT_URL: "" }, true), local);
});
test("Invalid cloud settings fail without leaking the connection password", () => {
  for (const env of [
    { DATABASE_URL: pooled, LOCAL_DATABASE: "true" },
    { DATABASE_URL: direct + "?sslmode=no-verify" },
    { DATABASE_URL: direct + "?ssl=false" },
  ]) assert.throws(() => api.databaseUrl(env), error => !error.message.includes("private"));
  assert.throws(() => api.databaseUrl({ DATABASE_URL: pooled }, true), /DIRECT_URL/);
});
test("Pool is bounded and local tests can use a fully separate database", () => {
  assert.equal(api.databasePoolConfig({ DATABASE_URL: local }).max, 5);
  assert.equal(api.databasePoolConfig({ DATABASE_URL: local, DATABASE_POOL_MAX: "2" }).max, 2);
  assert.throws(() => api.databasePoolConfig({ DATABASE_URL: local, DATABASE_POOL_MAX: "0" }), /DATABASE_POOL_MAX/);
});

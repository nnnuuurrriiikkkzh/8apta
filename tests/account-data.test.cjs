const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const cache = new Map();
function load(filename) {
  filename = path.resolve(__dirname, "..", filename);
  if (cache.has(filename)) return cache.get(filename);
  const api = {}; cache.set(filename, api);
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, {
    exports: api, require: request => load(path.resolve(path.dirname(filename), `${request}.ts`)),
    URL, URLSearchParams, Date, structuredClone, crypto: require("node:crypto").webcrypto,
  });
  return api;
}
const { accountPlatform, accountSeeker } = load("lib/account-data.ts");
const { initialPlatform } = load("lib/platform.ts");
const alice = { id: "alice-real-id", name: "Алия", email: "alice@jobhub.test", role: "seeker" };
const bob = { id: "bob-real-id", name: "Бекзат", email: "bob@jobhub.test", role: "employer" };

test("New and guest workspaces never inherit demo users, resumes, applications or messages", () => {
  for (const user of [null, alice, bob]) {
    const data = accountPlatform(user), seeker = accountSeeker(user);
    for (const key of ["applications", "messages", "notifications", "reports", "history", "searches", "supportTickets", "companyMembers", "teamRequests", "moderatorApplications"]) assert.equal(data[key].length, 0, key);
    assert.equal(data.users.length, user ? 1 : 0);
    assert.equal(data.employerCompanyId, null);
    assert.equal(seeker.resumes.length, 0);
    assert.equal(seeker.profile.name, user?.name || "");
    assert.equal(seeker.profile.email, user?.email || "");
    if (user) assert.equal(data.users[0].id, user.id);
  }
});

test("Local workspaces are independent copies and cannot mutate another account or public seed", () => {
  const first = accountPlatform(alice), second = accountPlatform(bob);
  const originalTitle = initialPlatform.jobs[0].title;
  first.jobs[0].title = "Private edit";
  first.preferences.email = false;
  first.users[0].name = "Private name";
  assert.equal(second.jobs[0].title, originalTitle);
  assert.equal(initialPlatform.jobs[0].title, originalTitle);
  assert.equal(second.users[0].name, bob.name);
  assert.equal(second.preferences.email, true);
  const profile = accountSeeker(alice);
  profile.profile.phone = "12345";
  assert.equal(accountSeeker(bob).profile.phone, "");
});

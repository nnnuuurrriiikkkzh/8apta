import assert from "node:assert/strict";
import path from "node:path";

export async function testAdminUsersUI({ browser, origin, root, fixture, ok }) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await context.newPage(), errors = [];
  page.on("pageerror", error => errors.push(error.message));
  try {
    assert.equal((await context.request.post(`${origin}/api/auth/sign-in/email`, { headers: { Origin: origin }, data: { email: fixture.adminEmail, password: fixture.password } })).status(), 200);
    await page.goto(`${origin}/admin/users`);
    await page.getByLabel("Поиск пользователя").fill(fixture.targetEmail);
    await page.getByRole("button", { name: "Найти", exact: true }).click();
    await page.getByText("Найдено: 1", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Управлять доступом", exact: true }).click();
    await page.getByLabel("Назначить роль").selectOption("employer");
    await page.getByLabel("Основание изменения").fill("Проверка сохранения формы после ошибки сервера");
    const fail = route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Проверка ошибки сохранения" }) });
    await page.route(`**/api/admin/users/${fixture.targetId}`, fail);
    await page.getByRole("button", { name: "Подтвердить изменение", exact: true }).click();
    await page.getByText("Проверка ошибки сохранения", { exact: true }).waitFor();
    assert.equal(await page.getByLabel("Назначить роль").inputValue(), "employer");
    assert.ok((await page.getByLabel("Основание изменения").inputValue()).includes("сохранения формы"));
    await page.unroute(`**/api/admin/users/${fixture.targetId}`, fail);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await page.screenshot({ path: path.join(root, ".local", "admin-user-access-mobile.png"), fullPage: true });
    await page.getByRole("button", { name: "Подтвердить изменение", exact: true }).click();
    await page.getByText("Доступ изменён. Пользователю нужно войти заново.", { exact: true }).waitFor();
    await page.reload();
    await page.getByLabel("Поиск пользователя").fill(fixture.targetEmail);
    await page.getByRole("button", { name: "Найти", exact: true }).click();
    await page.getByText("Найдено: 1", { exact: true }).waitFor();
    await page.getByLabel("Роль", { exact: true }).selectOption("employer");
    await page.getByRole("button", { name: "Управлять доступом", exact: true }).waitFor();
    await page.screenshot({ path: path.join(root, ".local", "admin-users-mobile.png"), fullPage: true });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await page.goto(`${origin}/admin/history`);
    await page.getByText("Причина: Проверка сохранения формы после ошибки сервера", { exact: true }).waitFor();
    await page.setViewportSize({ width: 1440, height: 950 });
    await page.screenshot({ path: path.join(root, ".local", "admin-access-history.png"), fullPage: true });
    assert.deepEqual(errors, []);
    const localData = await page.evaluate(() => JSON.stringify(Object.values(localStorage)));
    assert.ok(!localData.includes(fixture.targetEmail), "Private user list must not persist in localStorage");
    ok("браузер: поиск пользователей, серверная смена роли, сохранение формы при ошибке и журнал без локального хранения аккаунтов");
  } finally { await context.close(); }
}

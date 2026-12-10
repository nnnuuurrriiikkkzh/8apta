import assert from "node:assert/strict";
import path from "node:path";
export async function testTeamUI({ browser, origin, root, fixture, ok }) {
  const employerContext = await browser.newContext({ viewport: { width: 1365, height: 950 } });
  const memberContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const owner = await employerContext.newPage(), member = await memberContext.newPage();
  const errors = [];
  owner.on("pageerror", e => errors.push(e.message)); member.on("pageerror", e => errors.push(e.message));
  try {
    for (const [context, email] of [[employerContext, fixture.ownerEmail], [memberContext, fixture.memberEmail]]) {
      const response = await context.request.post(`${origin}/api/auth/sign-in/email`, { headers: { Origin: origin }, data: { email, password: fixture.password } });
      assert.equal(response.status(), 200);
    }
    await member.goto(`${origin}/companies/${fixture.companyId}`);
    await member.getByRole("button", { name: "Подать заявку в команду", exact: true }).click();
    await member.getByLabel("Желаемая роль").selectOption("moderator");
    await member.getByLabel("О себе и опыте").fill("Помогу публиковать вакансии и подбирать сотрудников компании.");
    const fail = route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Временная ошибка заявки" }) });
    await member.route("**/api/team/requests", fail);
    await member.getByRole("button", { name: "Отправить заявку", exact: true }).click();
    await member.getByText("Временная ошибка заявки", { exact: true }).waitFor();
    assert.ok((await member.getByLabel("О себе и опыте").inputValue()).includes("Помогу"));
    await member.unroute("**/api/team/requests", fail);
    await member.getByRole("button", { name: "Отправить заявку", exact: true }).click();
    await member.getByText("Заявка отправлена. Решение появится в разделе «Мои команды».", { exact: true }).waitFor();
    await owner.goto(`${origin}/dashboard/employer/team`);
    await owner.getByRole("button", { name: "Рассмотреть заявку", exact: true }).click();
    await owner.getByLabel("Назначить роль").selectOption("recruiter");
    await owner.getByRole("button", { name: "Сохранить решение", exact: true }).click();
    await owner.getByText("Решение сохранено.", { exact: true }).waitFor();
    await member.goto(`${origin}/dashboard/seeker/team`);
    await member.getByRole("button", { name: "Открыть рабочий кабинет", exact: true }).click();
    await member.waitForURL(`${origin}/dashboard/employer`);
    await member.getByRole("link", { name: "Отклики кандидатов", exact: true }).waitFor();
    await member.goto(`${origin}/dashboard/employer/jobs`);
    await member.getByRole("heading", { name: "Мои вакансии", exact: true }).waitFor();
    assert.ok(await member.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await owner.screenshot({ path: path.join(root, ".local", "team-owner.png"), fullPage: true });
    await member.screenshot({ path: path.join(root, ".local", "team-member-mobile.png"), fullPage: true });
    ok("браузер: заявка с мобильного, сохранение формы при ошибке, принятие другим аккаунтом и рабочий кабинет сотрудника");
    await owner.getByRole("button", { name: "Удалить из команды", exact: true }).click();
    await owner.getByRole("button", { name: "Удалить сотрудника", exact: true }).click();
    await owner.getByText("Сотрудник удалён из команды.", { exact: true }).waitFor();
    await member.reload();
    await member.waitForURL(`${origin}/dashboard/seeker`);
    assert.deepEqual(errors, []);
    ok("браузер: удалённый сотрудник больше не открывает кабинет работодателя");
  } catch(error) {
    await owner.screenshot({ path: path.join(root, ".local", "team-owner-failure.png"), fullPage: true }).catch(() => {});
    await member.screenshot({ path: path.join(root, ".local", "team-member-failure.png"), fullPage: true }).catch(() => {});
    throw error;
  } finally { await employerContext.close(); await memberContext.close(); }
}

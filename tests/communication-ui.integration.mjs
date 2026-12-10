import assert from "node:assert/strict";
import path from "node:path";
export async function testCommunicationUI({ browser, origin, root, fixture, ok }) {
  const ownerContext = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const seekerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const owner = await ownerContext.newPage(), seeker = await seekerContext.newPage(), errors = [];
  owner.on("pageerror", e => errors.push(e.message)); seeker.on("pageerror", e => errors.push(e.message));
  try {
    for (const [context, email] of [[ownerContext, fixture.ownerEmail], [seekerContext, fixture.candidateEmail]]) {
      assert.equal((await context.request.post(`${origin}/api/auth/sign-in/email`, { headers: { Origin: origin }, data: { email, password: fixture.password } })).status(), 200);
    }
    await owner.goto(`${origin}/dashboard/employer/messages?application=${fixture.applicationId}`);
    await seeker.goto(`${origin}/messages?application=${fixture.applicationId}`);
    await seeker.getByLabel("Сообщение", { exact: true }).fill("Здравствуйте, можно обсудить условия работы?");
    const fail = route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Временная ошибка отправки" }) });
    await seeker.route(`**/api/conversations/${fixture.applicationId}/messages`, fail);
    await seeker.getByRole("button", { name: "Отправить", exact: true }).click();
    await seeker.getByText("Временная ошибка отправки", { exact: true }).waitFor();
    assert.equal(await seeker.getByLabel("Сообщение", { exact: true }).inputValue(), "Здравствуйте, можно обсудить условия работы?");
    await seeker.unroute(`**/api/conversations/${fixture.applicationId}/messages`, fail);
    await seeker.getByRole("button", { name: "Отправить", exact: true }).click();
    await owner.getByText("Здравствуйте, можно обсудить условия работы?", { exact: true }).waitFor({ timeout: 20000 });
    await owner.getByLabel("Сообщение", { exact: true }).fill("Да, приглашаем вас на собеседование завтра.");
    await owner.getByRole("button", { name: "Отправить", exact: true }).click();
    await seeker.getByText("Да, приглашаем вас на собеседование завтра.", { exact: true }).waitFor({ timeout: 20000 });
    await owner.getByText(/· Прочитано/).first().waitFor({ timeout: 20000 });
    assert.ok(await seeker.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    const local = await seeker.evaluate(() => JSON.stringify(Object.values(localStorage)));
    assert.ok(!local.includes("Да, приглашаем вас на собеседование завтра."));
    await seeker.screenshot({ path: path.join(root, ".local", "messages-mobile.png"), fullPage: true });
    await owner.screenshot({ path: path.join(root, ".local", "messages-company.png"), fullPage: true });
    await seeker.reload();
    await seeker.getByText("Да, приглашаем вас на собеседование завтра.", { exact: true }).waitFor();
    ok("браузер: два аккаунта обмениваются сообщениями без перезагрузки; ошибки сохраняют текст, прочтение и история видны на телефоне");
    await seeker.goto(`${origin}/notifications`);
    await seeker.getByRole("navigation", { name: "Страницы", exact: true }).waitFor();
    if (await seeker.getByRole("button", { name: "Прочитать все", exact: true }).isEnabled()) {
      await seeker.getByRole("button", { name: "Прочитать все", exact: true }).click();
    }
    await seeker.getByLabel("Только непрочитанные").check();
    await seeker.getByRole("heading", { name: "Новых событий нет", exact: true }).waitFor();
    await owner.getByLabel("Сообщение", { exact: true }).fill("Подтвердите, пожалуйста, время встречи.");
    await owner.getByRole("button", { name: "Отправить", exact: true }).click();
    await seeker.getByRole("heading", { name: "Новое сообщение", exact: true }).first().waitFor({ timeout: 25000 });
    await seeker.getByRole("button", { name: "Прочитать все", exact: true }).click();
    await seeker.getByRole("heading", { name: "Новых событий нет", exact: true }).waitFor();
    await seeker.goto(`${origin}/settings`);
    await seeker.getByLabel("Уведомления о новых сообщениях").uncheck();
    await seeker.getByRole("button", { name: "Сохранить настройки", exact: true }).click();
    await seeker.getByText("Настройки сохранены в аккаунте.", { exact: true }).waitFor();
    await seeker.reload();
    await seeker.getByLabel("Уведомления о новых сообщениях").waitFor();
    assert.equal(await seeker.getByLabel("Уведомления о новых сообщениях").isChecked(), false);
    assert.deepEqual(errors, []);
    ok("браузер: серверные уведомления, прочитать все и сохранение настроек между перезагрузками");
  } catch (error) {
    await seeker.screenshot({ path: path.join(root, ".local", "messages-failure.png"), fullPage: true }).catch(() => {});
    throw error;
  } finally { await ownerContext.close(); await seekerContext.close(); }
}

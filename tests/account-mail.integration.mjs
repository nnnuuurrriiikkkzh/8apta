import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { mailLink } from "./smtp-fixture.mjs";

export async function testAccountMail({actor, origin, smtp, client, password, ok}) {
  const user = actor(), guest = actor(), email = `mail-${randomUUID()}@jobhub.test`;
  assert.equal((await user.request("/api/auth/sign-up/email", { name: "Проверка почты", email, password, accountType: "seeker" })).status, 200);
  assert.equal((await user.request("/api/account")).json.user.emailVerified, false);
  assert.equal((await user.request("/api/auth/send-verification-email", { email, callbackURL: "/verify-email" })).status, 200);
  assert.equal(smtp.messages.length, 1); assert.deepEqual(smtp.messages[0].recipients, [email]);
  const verification = mailLink(smtp.messages[0]);
  assert.equal(new URL(verification).origin, origin);
  const verified = await fetch(verification, { redirect: "manual" });
  assert.equal(verified.status, 302);
  assert.equal((await user.request("/api/account")).json.user.emailVerified, true);
  ok("SMTP: письмо подтверждения содержит рабочую ссылку, emailVerified сохраняется в базе");

  const requested = await guest.request("/api/auth/request-password-reset", { email, redirectTo: "/reset-password" });
  const unknown = await guest.request("/api/auth/request-password-reset", { email: `unknown-${randomUUID()}@jobhub.test`, redirectTo: "/reset-password" });
  assert.equal(requested.status, 200); assert.equal(unknown.status, 200); assert.deepEqual(unknown.json, requested.json);
  assert.equal(smtp.messages.length, 2);
  const response = await fetch(mailLink(smtp.messages[1]), { redirect: "manual" });
  const token = new URL(response.headers.get("location"), origin).searchParams.get("token"); assert.ok(token);
  const nextPassword = `Reset-${randomUUID()}!`;
  assert.equal((await guest.request("/api/auth/reset-password", { token, newPassword: nextPassword })).status, 200);
  assert.ok((await guest.request("/api/auth/reset-password", { token, newPassword: password })).status >= 400);
  assert.equal((await user.request("/api/account")).status, 401);
  assert.equal((await guest.request("/api/auth/sign-in/email", { email, password })).status, 401);
  assert.equal((await user.request("/api/auth/sign-in/email", { email, password: nextPassword })).status, 200);
  ok("SMTP: восстановление меняет пароль, ссылка одноразовая, прежние сеансы отзываются, неизвестный email не раскрывается");

  const uiEmail = `mail-ui-${randomUUID()}@jobhub.test`, ui = actor();
  const signed = await ui.request("/api/auth/sign-up/email", { name: "Почта на телефоне", email: uiEmail, password, accountType: "seeker" }); assert.equal(signed.status, 200);
  assert.ok((await ui.request("/api/auth/send-verification-email", { email: uiEmail, callbackURL: "https://attacker.example" })).status >= 400);
  const count = smtp.messages.length;
  smtp.state.reject = true;
  const failed = await ui.request("/api/auth/send-verification-email", { email: uiEmail, callbackURL: "/verify-email" });
  assert.ok(failed.status >= 400); assert.equal(smtp.messages.length, count);
  assert.ok(!failed.text.includes("fixture") && !failed.text.includes("token="));
  smtp.state.reject = false;
  // Avoid sharing rate-limit windows between separate API and browser scenarios.
  // The test user remains unverified; no real accounts or email services are involved.
  assert.equal((await client.query('SELECT "emailVerified" FROM users WHERE id=$1', [signed.json.user.id])).rows[0].emailVerified, false);
  ok("SMTP: запрещены чужие адреса возврата; отказ доставки не подтверждает аккаунт и не раскрывает секреты");
  return { email: uiEmail, password };
}

export async function testAccountMailUI({ browser, origin, root, fixture, smtp, ok }) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage(), errors = []; page.on("pageerror", e => errors.push(e.message));
  try {
    assert.equal((await context.request.post(`${origin}/api/auth/sign-in/email`, { headers: { Origin: origin }, data: fixture })).status(), 200);
    await page.goto(`${origin}/verify-email`);
    const fail = route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ message: "Не удалось отправить письмо. Попробуйте позже." }) });
    await page.route("**/api/auth/send-verification-email", fail);
    await page.getByRole("button", { name: "Отправить ссылку", exact: true }).click();
    await page.getByText("Не удалось отправить письмо. Попробуйте позже.", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Отправить ссылку", exact: true }).isEnabled(), true);
    await page.unroute("**/api/auth/send-verification-email");
    // Earlier API checks used this IP's verification quota. Wait only when necessary.
    await page.getByRole("button", { name: "Отправить ссылку", exact: true }).click();
    if (await page.getByText(/Слишком много попыток/).isVisible()) {
      await page.getByRole("button", { name: "Отправить ссылку", exact: true }).waitFor({ timeout: 65000 });
      await page.getByRole("button", { name: "Отправить ссылку", exact: true }).click();
    }
    await page.getByText(/Письмо принято к отправке/).waitFor();
    assert.equal(await page.getByRole("button", { name: /Повторить через/ }).isDisabled(), true);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: path.join(root, ".local/mail-verification-mobile.png"), fullPage: true });
    const message = smtp.messages.filter(m => m.recipients.includes(fixture.email)).at(-1); assert.ok(message);
    await page.goto(mailLink(message)); await page.getByText("Email подтверждён.", { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    ok("браузер: ошибка позволяет повторить отправку; письмо, таймер и подтверждение работают на телефоне");
  } finally { await context.close(); }
}

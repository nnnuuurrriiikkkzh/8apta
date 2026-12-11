import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import path from "node:path";

export async function testCatalogUI({ page, browser, origin, root, ok }) {
  // Dev cold compilation can reload an already open tab once via Fast Refresh.
  async function navigate(target, url) {
    try { await target.goto(url); }
    catch(error) { if (!error.message.includes("ERR_ABORTED")) throw error; await target.goto(url); }
  }
  const companyName = `Компания браузер ${randomUUID().slice(0, 8)}`;
  async function city(label, value) {
    await page.getByRole("combobox", { name: label, exact: true }).click();
    await page.getByRole("dialog", { name: "Выбор города", exact: true }).getByRole("radio", { name: value, exact: true }).check();
  }
  async function fillCompany(name) {
    await page.getByLabel("Название компании", { exact: true }).fill(name);
    await city("Основной город компании", "Алматы");
    await page.getByLabel("Сфера деятельности").fill("Разработка сервисов");
    await page.getByLabel("Размер команды").fill("11–50 сотрудников");
    await page.getByLabel("О компании и её деятельности").fill("Команда разрабатывает сервисы для поиска работы и удобного общения с работодателями.");
  }
  await fillCompany(companyName);
  await page.getByRole("checkbox", { name: "У компании есть филиалы" }).check();
  await page.getByLabel("Название филиала 1").fill("Астанинский офис");
  await city("Город филиала 1", "Астана");
  await page.getByLabel("Адрес филиала 1").fill("Проспект Примеров, дом 15");
  await page.getByLabel("Логотип компании (необязательно)").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJZwAAAAASUVORK5CYII=", "base64") });
  await page.getByRole("button", { name: "Зарегистрировать компанию", exact: true }).click();
  await page.getByRole("heading", { name: companyName, exact: true }).waitFor();
  assert.equal(await page.getByLabel("Название компании", { exact: true }).count(), 0);
  const companyId = await page.getByRole("combobox", { name: "Текущая компания", exact: true }).inputValue();
  await page.reload();
  await page.getByRole("heading", { name: companyName, exact: true }).waitFor();
  const logo = page.getByRole("img", { name: `Логотип ${companyName}`, exact: true });
  await logo.waitFor(); assert.ok((await logo.getAttribute("src")).startsWith("/api/companies/"));

  await page.getByRole("button", { name: "Редактировать", exact: true }).click();
  const failedSave = async route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Тестовая ошибка сохранения" }) });
  await page.route(`**/api/companies/${companyId}`, failedSave);
  await page.getByLabel("Сфера деятельности").fill("Обновлённое направление");
  await page.getByRole("button", { name: "Сохранить профиль", exact: true }).click();
  await page.getByText("Тестовая ошибка сохранения", { exact: true }).waitFor();
  assert.equal(await page.getByLabel("Сфера деятельности").inputValue(), "Обновлённое направление");
  await page.unroute(`**/api/companies/${companyId}`, failedSave);
  await page.getByRole("button", { name: "Сохранить профиль", exact: true }).click();
  await page.getByRole("heading", { name: companyName, exact: true }).waitFor();
  ok("браузер: компания с филиалом и логотипом сохраняется, после ошибки форма сохраняет введённые данные");

  const jobTitle = `Frontend UI ${randomUUID().slice(0, 8)}`;
  async function fillJob(title) {
    await page.getByLabel("Название должности").fill(title);
    const branch = await page.getByLabel("Офис или филиал").locator("option").filter({ hasText: "Астанинский офис" }).getAttribute("value");
    await page.getByLabel("Офис или филиал").selectOption(branch);
    await page.getByLabel("Зарплата от, ₸").fill("400000");
    await page.getByLabel("Зарплата до, ₸").fill("650000");
    await page.getByLabel("Описание роли").fill("Создавать интерфейсы продукта, проводить ревью и помогать команде развиваться.");
    await page.getByLabel("Обязанности (по одной на строку)").fill("Разработка интерфейсов\nРабота с API");
    await page.getByLabel("Требования (по одному на строку)").fill("TypeScript и React");
    await page.getByLabel("Условия работы").fill("Гибкий график и обучение.");
    await page.getByLabel("Навыки через запятую").fill("React, TypeScript");
  }
  await navigate(page, `${origin}/dashboard/employer/jobs/new`);
  await fillJob(jobTitle);
  await page.getByRole("button", { name: "Опубликовать вакансию", exact: true }).click();
  await page.waitForURL("**/dashboard/employer/jobs");
  await page.getByRole("heading", { name: jobTitle, exact: true }).waitFor();
  const jobId = (await page.getByRole("link", { name: "На сайте ↗", exact: true }).getAttribute("href")).split("/").pop();
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const publicPage = await guestContext.newPage();
  try {
    await navigate(publicPage, `${origin}/jobs/${jobId}`);
    await publicPage.getByRole("heading", { level: 1, name: jobTitle }).waitFor();
    await publicPage.getByText("Астанинский офис · Проспект Примеров, дом 15").waitFor();
    assert.equal(await publicPage.getByText("Учебная вакансия: компания и условия вымышлены.").count(), 0);
    assert.ok(await publicPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await publicPage.screenshot({ path: path.join(root, ".local", "catalog-mobile.png"), fullPage: true });
    await navigate(publicPage, `${origin}/companies/${companyId}`);
    await publicPage.getByRole("heading", { level: 1, name: companyName }).waitFor();
    await publicPage.getByRole("link", { name: jobTitle, exact: true }).waitFor();
    await navigate(page, `${origin}/dashboard/employer/jobs/new`);
    await fillJob("Приватный черновик UI");
    await page.getByRole("button", { name: "Сохранить черновик", exact: true }).click();
    await page.waitForURL("**/dashboard/employer/jobs");
    await page.getByRole("heading", { name: "Приватный черновик UI", exact: true }).waitFor();
    await publicPage.reload();
    await publicPage.getByRole("heading", { level: 1, name: companyName }).waitFor();
    assert.equal(await publicPage.getByText("Приватный черновик UI", { exact: true }).count(), 0);
    await page.getByRole("link", { name: "+ Добавить компанию", exact: true }).click();
    await fillCompany(`${companyName} Вторая`);
    await page.getByRole("button", { name: "Зарегистрировать компанию", exact: true }).click();
    await page.getByRole("heading", { name: `${companyName} Вторая`, exact: true }).waitFor();
    await navigate(page, `${origin}/dashboard/employer/jobs`);
    await page.getByRole("heading", { name: "Вакансий с такими условиями нет", exact: true }).waitFor();
    await page.getByRole("combobox", { name: "Текущая компания", exact: true }).selectOption(companyId);
    await page.waitForURL("**/dashboard/employer");
    await navigate(page, `${origin}/dashboard/employer/jobs`);
    await page.getByRole("heading", { name: jobTitle, exact: true }).waitFor();
    await page.reload();
    await page.getByRole("heading", { name: jobTitle, exact: true }).waitFor();
    assert.equal(await page.getByRole("combobox", { name: "Текущая компания", exact: true }).inputValue(), companyId);
    await page.getByRole("button", { name: "Закрыть вакансию", exact: true }).click();
    await page.getByRole("button", { name: "Подтвердить", exact: true }).click();
    await page.getByText("Закрыта", { exact: true }).locator("visible=true").waitFor();
    await navigate(publicPage, `${origin}/jobs/${jobId}`);
    await publicPage.getByRole("heading", { name: "Вакансия недоступна", exact: true }).waitFor();
    await page.screenshot({ path: path.join(root, ".local", "catalog-employer.png"), fullPage: true });
    ok("браузер: публикация видна другому посетителю, черновик скрыт, компании переключаются, закрытие убирает вакансию");
  } finally { await guestContext.close(); }

  const userId = await page.evaluate(async () => (await (await fetch("/api/account")).json()).user.id);
  const legacyId = randomUUID(), legacyJob = randomUUID(), legacyTitle = "Вакансия из старого браузера";
  await page.evaluate(({ userId, legacyId, legacyJob, legacyTitle }) => {
    localStorage.setItem(`jobhub-platform-v2:${userId}`, JSON.stringify({ companies: [{ id: legacyId, ownerId: userId, name: "Компания из браузера", city: "Алматы", industry: "Образование", size: "11–50", email: "info@example.com", website: "", description: "Помогаем людям учиться новому и находить работу в интересной команде.", logo: "", branches: [] }], jobs: [{ id: legacyJob, companyId: legacyId, title: legacyTitle, category: "Разработка", city: "Алматы", format: "Удалённо", employment: "Полная занятость", experience: "1–3 года", min: 100000, max: 200000, tags: ["React"], description: "Разработка приложений для обучения и совместной работы.", tasks: ["Создавать приложения"], requirements: ["Знание React"], conditions: "Удалённая работа", status: "Published" }] }));
  }, { userId, legacyId, legacyJob, legacyTitle });
  await page.reload();
  const importResponse = page.waitForResponse(r => r.url().endsWith("/api/catalog/import") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Перенести в базу", exact: true }).click();
  assert.equal((await importResponse).status(), 200);
  await page.getByRole("combobox", { name: "Текущая компания", exact: true }).locator(`option[value="${legacyId}"]`).waitFor({ state: "attached" });
  await page.waitForFunction(id => [...document.querySelectorAll("select")].some(select => select.value === id), legacyId);
  await navigate(page, `${origin}/dashboard/employer/jobs`);
  await page.getByRole("heading", { name: legacyTitle, exact: true }).waitFor();
  const localRaw = await page.evaluate(userId => localStorage.getItem(`jobhub-platform-v2:${userId}`), userId);
  assert.ok(localRaw.includes(legacyId));
  await page.setViewportSize({ width: 390, height: 844 });
  await navigate(page, `${origin}/dashboard/employer/company`);
  await page.getByRole("heading", { name: "Компания из браузера", exact: true }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.setViewportSize({ width: 1365, height: 950 });
  ok("браузер: старые компании и вакансии переносятся кнопкой; исходные данные браузера сохраняются");
}

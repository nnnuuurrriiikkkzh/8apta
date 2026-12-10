import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { resumeBody } from "./recruiting.integration.mjs";

export async function testCommunication({ actor, guest, admin, client, password, ok, restart }) {
  const expect = (r, status) => { assert.equal(r.status, status, JSON.stringify(r.json)); return r.json; };
  const candidate = actor(), owner = actor(), member = actor(), outsider = actor();
  const signup = async (who, name, accountType) => {
    const email = `chat-${randomUUID()}@jobhub.test`;
    return expect(await who.request("/api/auth/sign-up/email", { email, name, accountType, password }), 200).user;
  };
  const candidateUser = await signup(candidate, "Кандидат Переписки", "seeker"), ownerUser = await signup(owner, "Владелец Переписки", "employer");
  const memberUser = await signup(member, "Рекрутер Переписки", "seeker"); await signup(outsider, "Посторонний", "seeker");
  const company = expect(await owner.request("/api/companies", { name: `Переписка ${randomUUID()}`, city: "Алматы", industry: "Разработка", size: "11–50", email: "chat@example.com", website: "", description: "Компания для проверки защищённой переписки между участниками подбора.", branches: [] }), 201);
  const job = expect(await owner.request("/api/jobs", { companyId: company.id, title: "Разработчик переписки", category: "Разработка", location: "headquarters", format: "Гибрид", employment: "Полная занятость", experience: "1–3 года", min: 400000, max: 600000, tags: ["React"], description: "Разработка защищённого сервиса переписки для кандидатов и компании.", tasks: ["Разработка"], requirements: ["React"], conditions: "Гибкий график", status: "Published" }), 201);
  const resume = expect(await candidate.request("/api/resumes", resumeBody("Кандидат Переписки")), 201);
  const apply = async () => expect(await candidate.request("/api/applications", { jobId: job.id, resumeId: resume.id, resumeVersion: 1, coverLetter: "Хочу обсудить вакансию", consent: true }), 201);
  const application = await apply(), base = `/api/conversations/${application.id}`;
  const list = async who => expect(await who.request("/api/notifications"), 200);
  const send = (who, text, clientId = randomUUID()) => who.request(`${base}/messages`, { text, clientId });
  const read = (who, through) => who.request(`${base}/read`, { through });
  const history = async who => expect(await who.request(base), 200);
  assert.ok((await list(owner)).items.some(n => n.title === "Новый отклик"));
  expect(await guest.request("/api/notifications"), 401);
  expect(await guest.request(base), 401);
  for (const who of [outsider, admin]) {
    expect(await who.request(base), 404); expect(await send(who, "Чужое сообщение"), 404);
    assert.equal(expect(await who.request("/api/conversations"), 200).total, 0);
  }
  expect(await candidate.request(`${base}/messages`, { clientId: randomUUID(), text: "Подмена", senderId: ownerUser.id }), 400);
  expect(await candidate.request(`${base}/messages`, { clientId: randomUUID(), text: "Подмена" }, { Origin: "https://other.example" }), 403);
  expect(await send(candidate, "   "), 400); expect(await send(candidate, "a".repeat(3001)), 400);
  ok("переписка: участники определяются сервером; чужие аккаунты, админ сайта, подмена автора и CSRF отклоняются");

  const key = randomUUID(), text = "Здравствуйте! Уточните, пожалуйста, график работы.";
  const results = await Promise.all([send(candidate, text, key), send(candidate, text, key)]);
  assert.ok(results.every(r => r.status === 201)); assert.equal(results[0].json.id, results[1].json.id);
  let received = await history(owner); assert.equal(received.items.length, 1); assert.equal(received.items[0].text, text);
  const sequence = received.items[0].sequence;
  assert.equal((await list(owner)).items.filter(n => n.title === "Новое сообщение").length, 1);
  expect(await send(candidate, "Другой текст", key), 409);
  assert.equal(expect(await owner.request(`/api/conversations?view=employer&companyId=${company.id}`), 200).items[0].unread, 1);
  expect(await read(owner, sequence), 200);
  assert.equal((await history(candidate)).items[0].read, true);
  assert.equal((await list(owner)).items.find(n => n.title === "Новое сообщение").read, true);
  const reply = expect(await send(owner, "График гибкий. Можем созвониться завтра."), 201);
  received = await history(candidate);
  assert.ok(received.items.some(m => m.id === reply.id && m.senderName === ownerUser.name && m.side === "employer"));
  expect(await read(candidate, received.items.at(-1).sequence), 200);
  expect(await read(candidate, sequence), 200);
  assert.equal((await history(candidate)).myRead, received.items.at(-1).sequence);
  expect(await read(outsider, sequence), 404);
  expect(await read(candidate, 2147483647), 400);
  ok("переписка: конкурентный повтор не создаёт дубли; ответы, счётчики и отметки прочтения общие для аккаунтов");

  const old = await list(candidate);
  const ownNotification = old.items[0];
  expect(await outsider.request("/api/notifications", { id: ownNotification.id }, {}, "PATCH"), 404);
  expect(await candidate.request("/api/notifications/preferences", { messages: false, applications: true }, {}, "PATCH"), 200);
  const beforeCount = (await list(candidate)).total;
  expect(await send(owner, "Сообщение без отдельного уведомления"), 201);
  assert.equal((await list(candidate)).total, beforeCount);
  assert.ok((await history(candidate)).items.some(m => m.text === "Сообщение без отдельного уведомления"));
  expect(await owner.request(`/api/applications/${application.id}`, { version: 1, status: "Interview" }, {}, "PATCH"), 200);
  assert.ok((await list(candidate)).items.some(n => n.title === "Статус отклика изменён" && !n.read));
  expect(await candidate.request("/api/notifications", { through: old.through }, {}, "PATCH"), 200);
  assert.ok((await list(candidate)).items.some(n => n.title === "Статус отклика изменён" && !n.read));
  expect(await candidate.request("/api/notifications/preferences", { messages: true, applications: true }, {}, "PATCH"), 200);
  const current = await list(candidate);
  expect(await candidate.request("/api/notifications", { through: current.through }, {}, "PATCH"), 200);
  assert.equal((await list(candidate)).unread, 0);
  ok("уведомления: чужие записи защищены, настройки действуют на сервере, «прочитать все» не захватывает новые события");

  const request = expect(await member.request("/api/team/requests", { companyId: company.id, role: "recruiter", message: "Помогу вести переписку с кандидатами." }), 201);
  assert.ok((await list(owner)).items.some(n => n.title === "Заявка в команду"));
  expect(await owner.request(`/api/team/requests/${request.id}`, { version: 1, status: "Accepted", role: "recruiter" }, {}, "PATCH"), 200);
  assert.ok((await list(member)).items.some(n => n.title === "Вы приняты в команду"));
  const membership = expect(await owner.request("/api/catalog"), 200).companyMembers.find(m => m.userId === memberUser.id);
  expect(await send(candidate, "Вопрос для всей команды подбора"), 201);
  assert.ok((await list(member)).items.some(n => n.title === "Новое сообщение"));
  expect(await send(member, "Отвечаю как рекрутер компании"), 201);
  assert.ok((await history(candidate)).items.some(m => m.senderName === memberUser.name && m.side === "employer"));
  expect(await owner.request(`/api/team/members/${membership.id}`, { version: 1, role: "moderator" }, {}, "PATCH"), 200);
  expect(await member.request(base), 404); expect(await send(member, "Нет прав"), 404);
  assert.ok(!(await list(member)).items.some(n => n.title === "Новое сообщение"));
  expect(await owner.request(`/api/team/members/${membership.id}`, { version: 2, role: "admin" }, {}, "PATCH"), 200);
  expect(await member.request(base), 200);
  expect(await owner.request(`/api/team/members/${membership.id}`, { version: 3, role: null }, {}, "PATCH"), 200);
  expect(await member.request(base), 404); expect(await read(member, sequence), 404);
  ok("переписка команды: рекрутер и администратор отвечают, модератор и удалённый сотрудник теряют доступ вместе с уведомлениями");

  await client.query("UPDATE companies SET blocked=true WHERE id=$1", [company.id]);
  assert.equal((await history(candidate)).thread.canSend, false); expect(await send(candidate, "Заблокированная компания"), 409);
  expect(await owner.request(base), 404);
  await client.query("UPDATE companies SET blocked=false WHERE id=$1", [company.id]);
  expect(await candidate.request(`/api/applications/${application.id}`, { version: 2, status: "Withdrawn" }, {}, "PATCH"), 200);
  assert.equal((await history(candidate)).thread.canSend, false); expect(await send(candidate, "После отзыва"), 409);
  expect(await owner.request(base), 404); assert.ok(!(await list(owner)).items.some(n => n.title === "Новое сообщение"));
  const active = await apply();
  assert.notEqual(active.id, application.id); assert.equal(expect(await candidate.request(`/api/conversations/${active.id}`), 200).items.length, 0);
  ok("переписка: блокировка компании и отзыв отклика закрывают отправку; повторный отклик получает отдельную историю");

  const now = new Date(Date.now() - 120000);
  for (let i = 0; i < 55; i++) await client.query('INSERT INTO chat_messages (id,"applicationId","senderId",side,"clientId",text,"createdAt") VALUES ($1,$2,$3,$4,$5,$6,$7)', [randomUUID(), active.id, candidateUser.id, "seeker", randomUUID(), `История ${i}`, now]);
  const lastPage = expect(await owner.request(`/api/conversations/${active.id}`), 200);
  assert.equal(lastPage.items.length, 50); assert.equal(lastPage.hasOlder, true);
  const older = expect(await owner.request(`/api/conversations/${active.id}?before=${lastPage.items[0].sequence}`), 200);
  assert.equal(older.items.length, 5); assert.equal(new Set([...lastPage.items, ...older.items].map(m => m.id)).size, 55);
  assert.ok(lastPage.items.every((m, i) => !i || m.sequence > lastPage.items[i - 1].sequence));
  await restart();
  assert.equal(expect(await candidate.request(`/api/conversations/${active.id}`), 200).items.length, 50);
  assert.equal((await list(candidate)).preferences.messages, true);
  assert.equal((await history(candidate)).items.find(m => m.id === reply.id).read, true);
  ok("переписка: страницы истории без пропусков, сообщения, прочтение и настройки сохраняются после перезапуска");
  return { ownerEmail: ownerUser.email, candidateEmail: candidateUser.email, password, applicationId: active.id, companyId: company.id, jobId: job.id };
}

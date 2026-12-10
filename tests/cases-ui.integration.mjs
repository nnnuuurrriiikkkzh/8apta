import assert from "node:assert/strict";
import path from "node:path";
export async function testCasesUI({browser,origin,root,fixture,ok}) {
 const userContext=await browser.newContext({viewport:{width:390,height:844}}),adminContext=await browser.newContext({viewport:{width:1440,height:950}});
 const user=await userContext.newPage(),admin=await adminContext.newPage(),errors=[];
 user.on("pageerror",e=>errors.push(e.message));admin.on("pageerror",e=>errors.push(e.message));
 try {
  for(const [context,email] of [[userContext,fixture.candidateEmail],[adminContext,fixture.adminEmail]]) assert.equal((await context.request.post(`${origin}/api/auth/sign-in/email`,{headers:{Origin:origin},data:{email,password:fixture.password}})).status(),200);
  await user.goto(`${origin}/support`);await user.getByRole("button",{name:"+ Новое обращение",exact:true}).click();
  await user.getByLabel("Тема",{exact:true}).fill("Проверка поддержки в браузере");await user.getByLabel("Описание проблемы",{exact:true}).fill("Помогите настроить профиль и прикрепить резюме.");
  const fail=route=>route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({error:"Временная ошибка отправки"})});
  await user.route("**/api/support",fail);await user.getByRole("button",{name:"Отправить обращение",exact:true}).click();
  await user.getByText("Временная ошибка отправки",{exact:true}).waitFor();assert.equal(await user.getByLabel("Тема",{exact:true}).inputValue(),"Проверка поддержки в браузере");
  await user.unroute("**/api/support",fail);await user.getByRole("button",{name:"Отправить обращение",exact:true}).click();
  await user.getByRole("log",{name:"Переписка с поддержкой"}).waitFor();
  const ticketId=new URL(user.url()).searchParams.get("ticket");assert.ok(ticketId);
  await admin.goto(`${origin}/admin/support?ticket=${ticketId}`);
  await admin.getByLabel("Ответ пользователю",{exact:true}).fill("Откройте раздел резюме и загрузите PDF до одного мегабайта.");await admin.getByRole("button",{name:"Отправить ответ",exact:true}).click();
  await user.getByText("Откройте раздел резюме и загрузите PDF до одного мегабайта.",{exact:true}).waitFor({timeout:25000});
  await admin.getByLabel("Изменить статус",{exact:true}).selectOption("Resolved");await user.getByRole("button",{name:"Открыть снова",exact:true}).waitFor({timeout:25000});
  await user.getByRole("button",{name:"Открыть снова",exact:true}).click();await user.getByLabel("Сообщение поддержке",{exact:true}).waitFor();
  await user.reload();await user.getByText("Откройте раздел резюме и загрузите PDF до одного мегабайта.",{exact:true}).waitFor();
  assert.ok(await user.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.ok(!(await user.evaluate(()=>JSON.stringify(Object.values(localStorage)))).includes("Помогите настроить профиль и прикрепить резюме."));
  await user.screenshot({path:path.join(root,".local/support-mobile.png"),fullPage:true});
  await admin.screenshot({path:path.join(root,".local/support-admin.png"),fullPage:true});
  ok("браузер: поддержка между аккаунтами, ошибка сохраняет форму, закрытие и повторное открытие на телефоне");
  await user.goto(`${origin}/companies/${fixture.companyId}`);await user.getByRole("button",{name:"Пожаловаться",exact:true}).click();
  await user.getByLabel("Описание проблемы",{exact:true}).fill("Данные компании требуют повторной проверки администратора.");await user.getByRole("button",{name:"Отправить жалобу",exact:true}).click();
  await user.getByRole("link",{name:"Мои жалобы",exact:true}).click();
  await user.getByRole("button",{name:"Открыть жалобу",exact:true}).first().click();
  await user.getByText("Данные компании требуют повторной проверки администратора.",{exact:true}).waitFor();
  const reportId=new URL(user.url()).searchParams.get("report");assert.ok(reportId);
  await admin.goto(`${origin}/admin/reports?report=${reportId}`);
  await admin.getByLabel("Комментарий к решению",{exact:true}).fill("Проверили сведения компании, нарушения не подтвердились.");
  // A concurrent reviewer changes the case after the form opened: keep the draft and reject stale save.
  const current=await (await adminContext.request.get(`${origin}/api/reports/${reportId}`)).json();
  assert.equal((await adminContext.request.patch(`${origin}/api/reports/${reportId}`,{headers:{Origin:origin},data:{version:current.item.version,status:"InReview",decision:"Проверяю сведения компании",hide:false,warn:false,escalate:false}})).status(),200);
  await admin.getByRole("button",{name:"Сохранить решение",exact:true}).click();await admin.getByText(/Данные изменились/).waitFor();
  assert.equal(await admin.getByLabel("Комментарий к решению",{exact:true}).inputValue(),"Проверили сведения компании, нарушения не подтвердились.");
  await admin.reload();await admin.getByLabel("Решение",{exact:true}).selectOption("Rejected");await admin.getByLabel("Комментарий к решению",{exact:true}).fill("Проверили сведения компании, нарушения не подтвердились.");await admin.getByRole("button",{name:"Сохранить решение",exact:true}).click();
  await user.getByText("Проверили сведения компании, нарушения не подтвердились.",{exact:true}).first().waitFor({timeout:25000});
  await user.screenshot({path:path.join(root,".local/report-mobile.png"),fullPage:true});
  assert.deepEqual(errors,[]);
  ok("браузер: отправка жалобы, защита открытой формы от чужих изменений и получение решения автором");
 } finally {await userContext.close();await adminContext.close();}
}

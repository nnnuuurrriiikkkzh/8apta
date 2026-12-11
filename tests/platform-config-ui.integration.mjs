import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import path from "node:path";
export async function testPlatformConfigUI({browser,origin,root,fixture,ok}){
 const adminContext=await browser.newContext({viewport:{width:1440,height:950}}),guestContext=await browser.newContext({viewport:{width:390,height:844}}),ownerContext=await browser.newContext();
 const page=await adminContext.newPage(),guest=await guestContext.newPage(),owner=await ownerContext.newPage(),errors=[];for(const p of [page,guest,owner])p.on('pageerror',e=>errors.push(e.message));
 async function login(ctx,email){for(let attempt=0;attempt<3;attempt++){const r=await ctx.request.post(`${origin}/api/auth/sign-in/email`,{headers:{Origin:origin},data:{email,password:fixture.password}});if(r.status()!==429){assert.equal(r.status(),200);return;}await new Promise(resolve=>setTimeout(resolve,61000));}throw new Error('Login still rate limited');}
 try{
 await login(adminContext,fixture.adminEmail);await login(ownerContext,fixture.ownerEmail);
 const initial=(await (await adminContext.request.get(`${origin}/api/admin/platform`)).json()).settings;
 await page.goto(`${origin}/admin/settings`);await guest.goto(`${origin}/register`);await guest.getByRole('button',{name:'Создать аккаунт',exact:true}).waitFor();
 await page.getByLabel('Название платформы',{exact:true}).fill('Работа рядом');await page.getByLabel('Email поддержки',{exact:true}).fill('help@jobhub.test');await page.getByLabel('Открытая регистрация',{exact:true}).uncheck();
 const fail=route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Ошибка сохранения параметров'})});await page.route('**/api/admin/platform',route=>route.request().method()==='PATCH'?fail(route):route.continue());
 await page.getByRole('button',{name:'Сохранить параметры',exact:true}).click();await page.getByText('Ошибка сохранения параметров',{exact:true}).waitFor();assert.equal(await page.getByLabel('Название платформы',{exact:true}).inputValue(),'Работа рядом');await page.unroute('**/api/admin/platform');
 await page.getByRole('button',{name:'Сохранить параметры',exact:true}).click();await page.getByText('Настройки сохранены и применены к сайту.',{exact:true}).waitFor();await guest.getByRole('heading',{name:'Регистрация временно закрыта',exact:true}).waitFor({timeout:25000});
 await guest.goto(`${origin}/contact`);await guest.getByRole('link',{name:'help@jobhub.test',exact:true}).waitFor();await guest.locator('header').getByRole('link',{name:'Работа рядом — главная',exact:true}).waitFor();assert.ok(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 // Open form keeps its draft when another administrator changes the stored version.
 const current=(await (await adminContext.request.get(`${origin}/api/admin/platform`)).json()).settings;
 assert.equal((await adminContext.request.patch(`${origin}/api/admin/platform`,{headers:{Origin:origin},data:{...current,name:'Другое окно'}})).status(),200);
 await page.getByLabel('Название платформы',{exact:true}).fill('Мой незавершённый текст');await page.getByRole('button',{name:'Сохранить параметры',exact:true}).click();await page.getByText(/Данные изменились/).waitFor();assert.equal(await page.getByLabel('Название платформы',{exact:true}).inputValue(),'Мой незавершённый текст');
 await page.getByRole('button',{name:'Загрузить актуальные значения',exact:true}).click();await page.getByLabel('Название платформы',{exact:true}).fill(initial.name);await page.getByLabel('Email поддержки',{exact:true}).fill(initial.support);await page.getByLabel('Открытая регистрация',{exact:true}).check();await page.getByRole('button',{name:'Сохранить параметры',exact:true}).click();await page.getByText('Настройки сохранены и применены к сайту.',{exact:true}).waitFor();
 await guest.goto(`${origin}/register`);await guest.getByRole('button',{name:'Создать аккаунт',exact:true}).waitFor();await page.screenshot({path:path.join(root,'.local/platform-settings.png'),fullPage:true});
 ok('браузер: настройки применяются другому посетителю, регистрация закрывается и открывается; ошибки и конфликт версий сохраняют форму');
 await page.goto(`${origin}/admin/categories`);const name=`Направление UI ${randomUUID().slice(0,8)}`;
 await page.getByLabel('Новая категория',{exact:true}).fill(name);await page.getByRole('button',{name:'Добавить категорию',exact:true}).click();await page.getByRole('heading',{name,exact:true}).waitFor();
 await owner.goto(`${origin}/dashboard/employer/jobs/new`);await owner.getByLabel('Направление',{exact:true}).selectOption(name);assert.equal(await owner.getByLabel('Направление',{exact:true}).inputValue(),name);
 const renamed=name+' новое';await page.getByRole('button',{name:`Переименовать категорию ${name}`,exact:true}).click();await page.getByLabel('Новое название категории',{exact:true}).fill(renamed);await page.getByRole('button',{name:'Сохранить категорию',exact:true}).click();await page.getByRole('heading',{name:renamed,exact:true}).waitFor();
 await guest.goto(`${origin}/jobs`);await guest.getByRole('combobox',{name:'Направления',exact:true}).click();await guest.getByText(renamed,{exact:true}).waitFor();
 await page.getByRole('button',{name:`Удалить категорию ${renamed}`,exact:true}).click();await page.getByRole('button',{name:'Подтвердить удаление',exact:true}).click();await page.getByRole('heading',{name:renamed,exact:true}).waitFor({state:'detached'});
 assert.equal(await page.getByRole('button',{name:`Удалить категорию ${fixture.categoryName}`,exact:true}).isDisabled(),true);
 await page.goto(`${origin}/admin/history`);await page.getByRole('heading',{name:'Категория удалена',exact:true}).first().waitFor();await page.getByText(`Было: Название: ${renamed}`,{exact:true}).waitFor();await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(root,'.local/platform-history-mobile.png'),fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);
 ok('браузер: категории общие для админки, фильтров и формы вакансии; используемая категория защищена, журнал виден на телефоне');
 }finally{await adminContext.close();await guestContext.close();await ownerContext.close();}
}

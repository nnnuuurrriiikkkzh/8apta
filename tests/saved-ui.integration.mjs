import assert from "node:assert/strict";
import path from "node:path";
export async function testSavedUI({browser,origin,root,fixture,ok}){
 const context=await browser.newContext({viewport:{width:390,height:844}}),device=await browser.newContext({viewport:{width:1280,height:900}}),other=await browser.newContext();
 const page=await context.newPage(),second=await device.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));second.on('pageerror',e=>errors.push(e.message));
 try{
 async function signIn(ctx,email){
 for(let attempt=0;attempt<3;attempt++){
  const response=await ctx.request.post(`${origin}/api/auth/sign-in/email`,{headers:{Origin:origin},data:{email,password:fixture.password}});
  if(response.status()!==429){assert.equal(response.status(),200);return;}
  const seconds=Number(response.headers()["retry-after"]||response.headers()["x-retry-after"]||60);
  await new Promise(resolve=>setTimeout(resolve,Math.max(1,Math.min(60,seconds))*1000+1000));
 }
 throw new Error("Login rate limit did not clear for the UI test.");
}
 for(const [ctx,email] of [[context,fixture.email],[device,fixture.email],[other,fixture.otherEmail]])await signIn(ctx,email);
 await page.goto(`${origin}/jobs/${fixture.jobId}`);await second.goto(`${origin}/dashboard/seeker/favorites`);
 const remove=page.getByRole('button',{name:'Убрать из избранного',exact:true});await remove.first().waitFor();
 const fail=route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Не удалось сохранить закладку'})});
 await page.route('**/api/favorites',fail);await remove.first().click();await page.getByText('Не удалось сохранить закладку',{exact:true}).waitFor();assert.equal(await remove.first().getAttribute('aria-pressed'),'true');
 await page.unroute('**/api/favorites',fail);await remove.first().click();await page.getByRole('button',{name:'Сохранить вакансию',exact:true}).first().waitFor();
 await second.getByRole('link',{name:'React разработчик',exact:true}).waitFor({state:'detached',timeout:25000});
 await page.getByRole('button',{name:'Сохранить вакансию',exact:true}).first().click();await second.getByRole('link',{name:'React разработчик',exact:true}).waitFor({timeout:25000});
 assert.deepEqual((await (await other.request.get(`${origin}/api/saved`)).json()).ids,[]);
 await page.goto(`${origin}/jobs?city=Алматы&city=Астана&format=Гибрид&q=UI-поиск`);await page.getByRole('button',{name:'Сохранить поиск',exact:true}).click();await page.getByLabel('Название поиска',{exact:true}).fill('Мой поиск с телефона');
 const failSearch=route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Ошибка сохранения поиска'})});await page.route('**/api/saved-searches',failSearch);await page.getByRole('button',{name:'Сохранить',exact:true}).click();await page.getByText('Ошибка сохранения поиска',{exact:true}).waitFor();assert.equal(await page.getByLabel('Название поиска',{exact:true}).inputValue(),'Мой поиск с телефона');
 await page.unroute('**/api/saved-searches',failSearch);await page.getByRole('button',{name:'Сохранить',exact:true}).click();await page.getByRole('link',{name:'Мой поиск с телефона',exact:true}).waitFor();
 await second.goto(`${origin}/jobs`);const searchLink=second.getByRole('link',{name:'Мой поиск с телефона',exact:true});await searchLink.waitFor();const href=await searchLink.getAttribute('href');assert.deepEqual(new URL(href,origin).searchParams.getAll('city'),['Алматы','Астана']);
 await second.getByRole('button',{name:'Настроить поиск Мой поиск с телефона',exact:true}).click();await second.getByLabel('Уведомлять о новых подходящих вакансиях').uncheck();await second.getByLabel('Название поиска',{exact:true}).fill('Поиск на паузе');await second.getByRole('button',{name:'Сохранить',exact:true}).click();await page.getByRole('link',{name:'Поиск на паузе',exact:true}).waitFor({timeout:25000});
 await page.reload();await page.getByRole('link',{name:'Поиск на паузе',exact:true}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(root,'.local/saved-searches-mobile.png'),fullPage:true});
 ok('браузер: избранное и поиски синхронизируются между устройствами; ошибки сохраняют закладку и заполненную форму');
 const account=(await (await context.request.get(`${origin}/api/account`)).json()).user;
 const legacy={name:'Старый поиск браузера',query:'q=legacy-import'};
 await page.evaluate(({id,job,search})=>{localStorage.setItem(`jobhub-favorites-v2:${id}`,JSON.stringify([job]));localStorage.setItem(`jobhub-local-v4:${id}`,JSON.stringify({version:1,searches:[search]}));},{id:account.id,job:fixture.importJobId,search:legacy});
 await page.goto(`${origin}/dashboard/seeker/favorites`);await page.getByText('Сохранения из прежней версии сайта',{exact:true}).click();await page.getByRole('button',{name:'Перенести сохранения',exact:true}).click();await page.getByText('Сохранения перенесены в аккаунт.',{exact:true}).waitFor();
 await page.getByRole('link',{name:'TypeScript перенос UI',exact:true}).waitFor();assert.ok(await page.evaluate(id=>localStorage.getItem(`jobhub-favorites-v2:${id}`),account.id));
 await second.goto(`${origin}/jobs`);await second.getByRole('link',{name:'Старый поиск браузера',exact:true}).waitFor();await second.getByRole('button',{name:'Удалить поиск Старый поиск браузера',exact:true}).click();await second.getByRole('link',{name:'Старый поиск браузера',exact:true}).waitFor({state:'detached'});
 await page.screenshot({path:path.join(root,'.local/favorites-mobile.png'),fullPage:true});
 await other.request.post(`${origin}/api/auth/sign-out`,{headers:{Origin:origin},data:{}});await signIn(other,fixture.ownerEmail);
 const employerPage=await other.newPage();await employerPage.goto(`${origin}/`);await employerPage.locator('header').getByRole('link',{name:'Кабинет',exact:true}).waitFor();await employerPage.getByRole('link',{name:'Избранное: 0',exact:true}).waitFor();
 assert.equal(await employerPage.getByRole('link',{name:'Избранное: 0',exact:true}).getAttribute('href'),'/jobs?saved=true');await employerPage.getByRole('link',{name:'Избранное: 0',exact:true}).click();await employerPage.getByRole('heading',{name:'Твоё избранное.',exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 ok('браузер: старые сохранения переносятся в аккаунт с сохранением исходника; удаление поиска работает на другом устройстве');
 }finally{await context.close();await device.close();await other.close();}
}

import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const { loadEnvConfig } = createRequire(import.meta.url)("@next/env");
import pg from "pg";
import { databaseUrl } from "../lib/database-config.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
loadEnvConfig(root, true);
const statePath = path.join(root, ".local/demo-data.json");
const guidePath = path.join(root, ".local/demo-accounts.md");
const database = new URL(databaseUrl(process.env));
const target = createHash("sha256").update(`${database.hostname}|${database.pathname}|${database.username}`).digest("hex");
const db = new pg.Client({ connectionString: database.toString(), connectionTimeoutMillis: 15000, query_timeout: 20000 });
const people = [
  { key: "employer1", name: "Данияр Садыков · демо", email: "daniyar@demo.jobhub.test", accountType: "employer" },
  { key: "employer2", name: "Алия Нурланова · демо", email: "aliya@demo.jobhub.test", accountType: "employer" },
  { key: "seeker1", name: "Арман Исаев · демо", email: "arman@demo.jobhub.test", accountType: "seeker", city: "Алматы", title: "Frontend-разработчик", skills: "React, TypeScript, Next.js, Tailwind CSS", experience: "Два года разработки интерфейсов. Создавал личные кабинеты и каталоги товаров." },
  { key: "seeker2", name: "Аружан Ким · демо", email: "aruzhan@demo.jobhub.test", accountType: "seeker", city: "Астана", title: "UX/UI-дизайнер", skills: "Figma, прототипирование, интервью, дизайн-системы", experience: "Три года проектирования мобильных приложений и веб-сервисов." },
  { key: "seeker3", name: "Мирас Омаров · демо", email: "miras@demo.jobhub.test", accountType: "seeker", city: "Шымкент", title: "Маркетолог", skills: "Контент-план, аналитика, SMM, рекламные кампании", experience: "Один год работы с социальными сетями и продвижением локального бизнеса." },
];
const companies = [
  { key: "tech", owner: "employer1", name: "Samal Tech · демо", city: "Алматы", industry: "Разработка", size: "11–50", description: "Демонстрационная компания для проверки JobHub. Разрабатываем веб-сервисы для бизнеса: личные кабинеты, аналитические панели и приложения. Команда работает в Алматы и филиале в Астане.", branch: { name: "Офис разработки в Астане", city: "Астана", address: "Учебный адрес: офис 2, проспект Демо" } },
  { key: "design", owner: "employer1", name: "Qadam Studio · демо", city: "Астана", industry: "Дизайн", size: "1–10", description: "Демонстрационная дизайн-студия для проверки переключения компаний. Проектируем понятные интерфейсы, исследуем потребности пользователей и создаём дизайн-системы для цифровых продуктов." },
  { key: "market", owner: "employer2", name: "Ornek Market · демо", city: "Шымкент", industry: "Маркетинг", size: "11–50", description: "Демонстрационная компания для проверки вакансий и откликов. Развиваем интернет-магазин, работаем с контентом, продвижением и аналитикой продаж. Ищем коллег для команды в Шымкенте." },
];
const jobs = [
  { key: "frontend", company: "tech", title: "Frontend-разработчик React", category: "Разработка", format: "Гибрид", experience: "1–3 года", min: 450000, max: 750000, tags: ["React", "TypeScript", "Next.js"], tasks: ["Разрабатывать интерфейсы личного кабинета", "Работать с API и улучшать доступность страниц"], requirements: ["Опыт с React и TypeScript", "Понимание HTTP и Git"] },
  { key: "backend", company: "tech", branch: true, title: "Backend-разработчик Node.js", category: "Разработка", format: "В офисе", experience: "1–3 года", min: 500000, max: 850000, tags: ["Node.js", "PostgreSQL"], tasks: ["Разрабатывать API", "Проектировать запросы к PostgreSQL"], requirements: ["Знание JavaScript или TypeScript", "Опыт работы с базами данных"] },
  { key: "designer", company: "design", title: "UX/UI-дизайнер", category: "Дизайн", format: "Удалённо", experience: "1–3 года", min: 350000, max: 600000, tags: ["Figma", "UX", "UI"], tasks: ["Создавать прототипы и макеты", "Поддерживать дизайн-систему"], requirements: ["Портфолио интерфейсов", "Уверенная работа в Figma"] },
  { key: "draft", company: "design", title: "Стажёр-дизайнер — черновик", category: "Дизайн", format: "Гибрид", experience: "Без опыта", employment: "Стажировка", min: 120000, max: 180000, tags: ["Figma", "Стажировка"], tasks: ["Подготавливать макеты с наставником"], requirements: ["Базовые знания Figma", "Готовность учиться"], status: "Draft" },
  { key: "marketing", company: "market", title: "Маркетолог / SMM-специалист", category: "Маркетинг", format: "Гибрид", experience: "1–3 года", min: 250000, max: 400000, tags: ["SMM", "Контент", "Аналитика"], tasks: ["Составлять контент-план", "Анализировать результаты рекламных кампаний"], requirements: ["Грамотный русский и казахский язык", "Опыт ведения социальных сетей"] },
  { key: "analyst", company: "market", title: "Младший аналитик продаж", category: "Аналитика", format: "В офисе", experience: "Без опыта", min: 220000, max: 350000, tags: ["Excel", "SQL"], tasks: ["Готовить отчёты по продажам", "Проверять качество данных"], requirements: ["Уверенное владение таблицами", "Внимательность и базовый SQL"] },
];
let state, server, origin;
const actors = new Map();
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function save() {
  const temp = `${statePath}.tmp`;
  await fs.writeFile(temp, JSON.stringify(state, null, 2), { mode: 0o600 });
  await fs.rename(temp, statePath);
}
function actor() {
  const cookies = new Map();
  return { async request(route, body, method) {
    const response = await fetch(`${origin}${route}`, { method: method || (body === undefined ? "GET" : "POST"), redirect: "manual", signal: AbortSignal.timeout(45000), headers: { Origin: origin, "Content-Type": "application/json", Cookie: [...cookies].map(([k,v]) => `${k}=${v}`).join("; ") }, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const cookie of response.headers.getSetCookie()) { const pair = cookie.split(";",1)[0], i = pair.indexOf("="); cookies.set(pair.slice(0,i), pair.slice(i+1)); }
    const result = await response.json();
    if (!response.ok) throw new Error(`Операция ${route.split("?")[0]} завершилась с HTTP ${response.status}. Данные сохранены для продолжения.`);
    return result;
  } };
}
async function start() {
  await fs.access(path.join(root, ".next/BUILD_ID"));
  const port = await new Promise((resolve,reject) => { const socket=createServer(); socket.once("error",reject); socket.listen(0,"127.0.0.1",()=>{const port=socket.address().port;socket.close(()=>resolve(port));}); });
  origin = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath,[path.join(root,"node_modules/next/dist/bin/next"),"start","--hostname","127.0.0.1","--port",String(port)],{cwd:root,windowsHide:true,stdio:"ignore",env:{...process.env,NODE_ENV:"production",JOBHUB_BACKEND_TEST:"false",BETTER_AUTH_URL:origin,MAIL_TRANSPORT:"file"}});
  const deadline=Date.now()+60000;
  while(Date.now()<deadline){ if(server.exitCode!==null)throw new Error("Не удалось запустить сайт для заполнения.");try{if((await fetch(`${origin}/api/account`,{signal:AbortSignal.timeout(1500)})).status===401)return;}catch{}await delay(400); }
  throw new Error("Сайт не ответил вовремя.");
}
async function stop() {
  if(!server||server.exitCode!==null)return;
  const exited=new Promise(resolve=>server.once("exit",resolve));
  if(process.platform==="win32")await new Promise((resolve,reject)=>{const child=spawn("taskkill",["/PID",String(server.pid),"/T","/F"],{windowsHide:true,stdio:"ignore"});child.once("error",reject);child.once("exit",code=>code===0?resolve():reject(new Error("Не удалось остановить служебный сервер.")));});else server.kill("SIGTERM");
  await exited;
}
async function main() {
  await fs.mkdir(path.dirname(statePath),{recursive:true});
  try {state=JSON.parse(await fs.readFile(statePath,"utf8"));}catch(error){if(error.code!=="ENOENT")throw error;state={target,accounts:{},companies:{},jobs:{},resumes:{},applications:{},branches:{}};}
  assert.equal(state.target,target,"Файл демоданных принадлежит другой базе. Не переносите его между проектами.");
  await db.connect();
  // Hold a session advisory lock so two runs cannot create duplicate fixtures.
  assert.equal((await db.query("SELECT pg_try_advisory_lock(867231109) AS locked")).rows[0].locked,true,"Заполнение уже выполняется.");
  const known=(await db.query('SELECT id,email FROM users WHERE email=ANY($1::text[])',[people.map(p=>p.email)])).rows;
  for(const p of people){if(!state.accounts[p.key]){assert.ok(!known.some(u=>u.email===p.email),"Такой демонстрационный email уже занят. Существующие аккаунты не изменены.");state.accounts[p.key]={email:p.email,password:`Demo-${randomBytes(12).toString("base64url")}!`};}}
  await save(); await start();
  const guest=actor(), catalog=await guest.request("/api/catalog");
  for(const category of new Set(jobs.map(j=>j.category)))assert.ok(catalog.categories.includes(category),`Для примеров нужна категория ${category}.`);
  for(const p of people){const entry=state.accounts[p.key],a=actor();actors.set(p.key,a);
    const exists=known.find(u=>u.email===p.email);
    const result=exists?await a.request("/api/auth/sign-in/email",{email:p.email,password:entry.password}):await a.request("/api/auth/sign-up/email",{name:p.name,email:p.email,password:entry.password,accountType:p.accountType});
    assert.equal(result.user.role,p.accountType); if(entry.id)assert.equal(entry.id,result.user.id); entry.id=result.user.id; await save();
  }
  console.log("Аккаунты: 2 работодателя и 3 соискателя; вход проверен.");
  for(const c of companies){const a=actors.get(c.owner), list=(await a.request("/api/catalog")).companies;
    let row=state.companies[c.key]?list.find(v=>v.id===state.companies[c.key]):list.find(v=>v.name===c.name);
    if(state.companies[c.key])assert.ok(row,"Ранее созданная компания удалена или недоступна; не восстанавливаю автоматически.");
    if(row)assert.equal(row.ownerId,state.accounts[c.owner].id);
    if(!row){if(c.branch&&!state.branches[c.key]){state.branches[c.key]=randomUUID();await save();}
      row=await a.request("/api/companies",{name:c.name,city:c.city,industry:c.industry,size:c.size,email:state.accounts[c.owner].email,website:"",description:c.description,branches:c.branch?[{id:state.branches[c.key],...c.branch}]:[]});}
    state.companies[c.key]=row.id; await save();
  }
  for(const j of jobs){const c=companies.find(c=>c.key===j.company),a=actors.get(c.owner), companyId=state.companies[c.key];
    const list=(await a.request("/api/catalog")).jobs;
    let row=state.jobs[j.key]?list.find(v=>v.id===state.jobs[j.key]):list.find(v=>v.companyId===companyId&&v.title===j.title);
    if(state.jobs[j.key])assert.ok(row,"Ранее созданная вакансия удалена; не восстанавливаю автоматически.");
    if(!row){const {key,company,branch,...fields}=j;void key;void company;void branch;
      row=await a.request("/api/jobs",{companyId,location:j.branch?state.branches[c.key]:"headquarters",employment:"Полная занятость",status:"Published",description:`Демонстрационная вакансия компании ${c.name}. Нужен специалист для работы над учебными проектами команды. Все данные вымышлены и предназначены для проверки сайта.`,conditions:"Пятидневная рабочая неделя, поддержка наставника, обучение и прозрачные задачи. Демонстрационное предложение.",...fields});}
    state.jobs[j.key]=row.id;await save();
  }
  console.log("Компании и вакансии добавлены; данные прежних запусков сохранены.");
  for(const p of people.filter(p=>p.accountType==="seeker")){const a=actors.get(p.key);
    if(!(await db.query('SELECT 1 FROM seeker_profiles WHERE "userId"=$1',[state.accounts[p.key].id])).rowCount)await a.request("/api/seeker/profile",{version:0,profile:{name:p.name,title:p.title,phone:"",city:p.city,bio:`Демонстрационный профиль. ${p.experience}`,avatar:""}},"PATCH");
    const list=await a.request("/api/resumes");let row=state.resumes[p.key]?list.find(r=>r.id===state.resumes[p.key]):list.find(r=>r.title===p.title);
    if(state.resumes[p.key])assert.ok(row,"Ранее созданное резюме удалено; не восстанавливаю автоматически.");
    if(!row)row=await a.request("/api/resumes",{title:p.title,name:p.name,email:p.email,phone:"",city:p.city,summary:"Демонстрационное резюме для проверки откликов. Готов обсудить задачи и формат работы.",skills:p.skills,experience:p.experience,education:"Учебный университет, бакалавриат",languages:"Казахский, русский, английский B1",portfolio:"",visibility:"application"});
    state.resumes[p.key]=row.id;await save();
  }
  for(const item of [{person:"seeker1",job:"frontend",status:"Viewed"},{person:"seeker2",job:"designer",status:"Interview"},{person:"seeker3",job:"marketing",status:"Submitted"}]){
    const a=actors.get(item.person),jobId=state.jobs[item.job],list=await a.request("/api/applications");
    let application=list.find(v=>v.jobId===jobId);
    if(!application){const resume=(await a.request("/api/resumes")).find(v=>v.id===state.resumes[item.person]);
      application=await a.request("/api/applications",{jobId,resumeId:resume.id,resumeVersion:resume.version,coverLetter:"Здравствуйте! Это демонстрационный отклик. Мой опыт подходит для задач вакансии, готов обсудить сотрудничество.",consent:true});
      const company=companies.find(c=>c.key===jobs.find(j=>j.key===item.job).company);
      if(item.status!=="Submitted")await actors.get(company.owner).request(`/api/applications/${application.id}`,{version:application.version,status:item.status},"PATCH");
    }
    state.applications[item.person]=application.id;await save();
  }
  // Verify database persistence and the actual public/private API views.
  assert.equal((await db.query('SELECT count(*)::int AS n FROM users WHERE id=ANY($1::text[])',[Object.values(state.accounts).map(a=>a.id)])).rows[0].n,5);
  const publicCatalog=await guest.request("/api/catalog");
  for(const id of Object.values(state.companies))assert.ok(publicCatalog.companies.some(c=>c.id===id));
  const published=jobs.filter(j=>j.status!=="Draft");
  for(const j of published)assert.ok(publicCatalog.jobs.some(v=>v.id===state.jobs[j.key]));
  assert.ok(!publicCatalog.jobs.some(v=>v.id===state.jobs.draft));
  for(const owner of ["employer1","employer2"]){const applications=await actors.get(owner).request("/api/applications");for(const key of owner==="employer1"?["seeker1","seeker2"]:["seeker3"])assert.ok(applications.some(a=>a.id===state.applications[key]));}
  const rows=people.map(p=>`| ${p.name} | ${p.accountType==="employer"?"Работодатель":"Соискатель"} | ${p.email} | ${state.accounts[p.key].password} |`).join("\n");
  const links=companies.map(c=>`- ${c.name}: /companies/${state.companies[c.key]}`).join("\n");
  await fs.writeFile(guidePath,`# Демонстрационные аккаунты JobHub\n\nДанные находятся в подключённой базе. Все имена и компании вымышлены. Адреса *.test не принимают почту. Пароли уникальны; не публикуйте этот файл.\n\n| Имя | Роль | Email | Пароль |\n|---|---|---|---|\n${rows}\n\n## Что проверить\n\n1. Войдите как Данияр: у него Samal Tech и Qadam Studio. Переключите компанию в кабинете.\n2. В Samal Tech проверьте филиал в Астане, две опубликованные вакансии и отклик Армана.\n3. В Qadam Studio есть опубликованная вакансия дизайнера, отклик Аружан со статусом собеседования и черновик стажировки.\n4. Войдите как Алия: Ornek Market, две вакансии и новый отклик Мираса.\n5. Войдите как соискатель: проверьте профиль, резюме и отклики; подайте новый отклик на другую вакансию.\n6. Используйте отдельный профиль браузера или инкогнито для второго аккаунта.\n\n## Компании\n\n${links}\n\nПароли сохранены также в .local/demo-data.json для повторного запуска. Эти файлы исключены из Git. Не удаляйте их, если нужен повторный запуск без дубликатов. Скрипт не сбрасывает пароли и не перезаписывает изменённые данные.\n`,{mode:0o600});
  console.log("Готово: 5 пользователей, 3 компании, 1 филиал, 6 вакансий (5 опубликованы), 3 резюме и 3 отклика. Проверены база, каталог и кабинеты работодателей.");
  console.log("Логины и пароли: .local/demo-accounts.md");
}
try { await main(); } catch(error) { console.error(error instanceof Error&&/[А-Яа-яЁё]/.test(error.message)?error.message:"Заполнение не завершено. Проверьте подключение и настройки. Существующие данные не удалены; повторите запуск после исправления.");process.exitCode=1; }
finally {await stop();await db.end().catch(()=>{});}

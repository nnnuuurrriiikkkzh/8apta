const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const ts=require('typescript');
const cache=new Map();
function load(relative){const file=path.resolve(__dirname,'..',relative);if(cache.has(file))return cache.get(file);const api={};cache.set(file,api);vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports:api,require:request=>load(path.relative(path.resolve(__dirname,'..'),path.resolve(path.dirname(file),request+'.ts'))),URL,URLSearchParams,Date,crypto:require('node:crypto').webcrypto});return api;}
const {cities,majorCities,cityRegions,selectedCities}=load('lib/cities.ts');
const {initialPlatform,matchesSearch,publishVacancy}=load('lib/platform.ts');
const {saveCompanyBranches,resolveJobLocation}=load('lib/company-branches.ts');
function fixture(){const data=structuredClone(initialPlatform);const company=data.companies[0];const branch={id:'branch-a',name:'Офис на Абая',city:'Шымкент',address:'Абая, 10, офис 2'};return {data,company,branch};}

test('Priority cities lead; geographic groups cover all 90 cities once',()=>{
 assert.equal(majorCities.join('|'),'Шымкент|Астана|Алматы');const all=[...majorCities,...cityRegions.flatMap(group=>group.cities)];
 assert.equal(all.length,90);assert.equal(new Set(all).size,90);assert.deepEqual([...all].sort(),[...cities].sort());
});
test('City URL filters accept single and repeated values, ignore empties and match any selected city',()=>{
 const data=structuredClone(initialPlatform);const first=data.jobs[0];const second=data.jobs[1];
 assert.equal(selectedCities(new URLSearchParams('city=&city=Алматы&city=Астана&city=Алматы')).join('|'),'Алматы|Астана');
 assert.equal(matchesSearch(first,'city=Астана&city=Алматы'),true);assert.equal(matchesSearch(second,'city=Астана&city=Алматы'),true);
 assert.equal(matchesSearch(first,'city=Астана'),false);assert.equal(matchesSearch(first,'city=Алматы&city=Астана&category=Нет'),false);
 assert.equal(matchesSearch(first,''),true);
});

test('Multiple directions and work preferences accept alternatives while requiring every selected filter group',()=>{
 const job=structuredClone(initialPlatform.jobs[0]);
 const query=new URLSearchParams('city=Астана&city=Алматы&category=Разработка&category=Дизайн&format=Гибрид&format=Удалённо&experience=Без+опыта&experience=3–6+лет&employment=Частичная+занятость&employment=Полная+занятость');
 assert.equal(matchesSearch(job,query),true);
 for(const key of ['city','category','format','experience','employment']){
  const unrelated=new URLSearchParams(query);unrelated.delete(key);unrelated.append(key,'Другой вариант');
  assert.equal(matchesSearch(job,unrelated),false,`Filter ${key} must still be required`);
 }
 assert.equal(matchesSearch(job,'category=&category=Дизайн&category=Дизайн&employment=&employment=Полная+занятость'),true);
 assert.equal(matchesSearch(job,'category=Дизайн&employment=Полная+занятость'),true);
 assert.equal(matchesSearch(job,new URLSearchParams(query.toString()+'&salary=10000000')),false);
 assert.equal(matchesSearch(job,new URLSearchParams(query.toString()+'&q=несуществующий+навык')),false);
 assert.equal(matchesSearch(job,new URLSearchParams(query.toString()+'&days=1'),Date.parse(job.publishedAt)+2*86400000),false);
});

test('Saved searches notify for a second direction and employment choice, without matching unrelated preferences',()=>{
 const data=structuredClone(initialPlatform);const job={...data.jobs[0],status:'Draft'};
 data.searches=[
  {id:'alternatives',name:'Несколько направлений',query:'category=Разработка&category=Дизайн&employment=Частичная+занятость&employment=Полная+занятость'},
  {id:'unrelated',name:'Только стажировка',query:'category=Разработка&category=Дизайн&employment=Стажировка'},
 ];
 const count=data.notifications.length;publishVacancy(data,job);
 assert.equal(data.notifications.length,count+1);assert.equal(data.notifications[0].text,`Несколько направлений: ${job.title}`);
 publishVacancy(data,job);assert.equal(data.notifications.length,count+1);
});
test('Two branches may share a city but retain distinct addresses and stable IDs',()=>{
 const {data,company,branch}=fixture();saveCompanyBranches(data,company,[branch,{...branch,id:'branch-b',name:'Офис на Тауке хана',address:'Тауке хана, 20'}]);
 assert.equal(company.branches.length,2);const result=resolveJobLocation(company,'branch-b');assert.equal(result.city,'Шымкент');assert.equal(result.branchAddress,'Тауке хана, 20');
 assert.equal(resolveJobLocation(company,'headquarters').city,company.city);assert.throws(()=>resolveJobLocation(data.companies[1],'branch-b'));
});
test('Invalid branch profiles and duplicate locations are rejected before changing company data',()=>{
 const {data,company,branch}=fixture();const before=JSON.stringify(company);
 for(const values of [[{...branch,city:'Несуществующий город'}],[{...branch,address:''}],[{...branch,name:'x'}],[branch,{...branch,id:'branch-b'}],[branch,{...branch,name:'Другой'}]])assert.throws(()=>saveCompanyBranches(data,company,values));
 assert.equal(JSON.stringify(company),before);
});
test('Branch edits update linked vacancies without changing publication dates; an in-use branch cannot be removed',()=>{
 const {data,company,branch}=fixture();saveCompanyBranches(data,company,[branch]);const job=data.jobs[0];Object.assign(job,{companyId:company.id,...resolveJobLocation(company,branch.id)});const date=job.publishedAt;
 saveCompanyBranches(data,company,[{...branch,name:'Новый офис',city:'Астана',address:'Сыганак, 7'}]);assert.equal(job.city,'Астана');assert.equal(job.branchName,'Новый офис');assert.equal(job.publishedAt,date);assert.equal(job.status,'Published');
 assert.throws(()=>saveCompanyBranches(data,company,[]));Object.assign(job,resolveJobLocation(company,'headquarters'));saveCompanyBranches(data,company,[]);assert.equal(company.branches.length,0);assert.equal(job.branchId,undefined);
});
test('Legacy vacancy cities survive edits; new vacancies cannot invent a legacy or foreign location',()=>{
 const {data,company}=fixture();const job=data.jobs[0];job.city='Аральск';assert.equal(resolveJobLocation(company,'legacy',job).city,'Аральск');
 assert.throws(()=>resolveJobLocation(company,'legacy'));assert.throws(()=>resolveJobLocation(data.companies[1],'legacy',job));
 Object.assign(job,resolveJobLocation(company,'headquarters'));company.city='Шымкент';saveCompanyBranches(data,company,[]);assert.equal(job.city,'Шымкент');
});
test('Publishing a branch vacancy alerts a saved search matching the second selected city',()=>{
 const {data,company,branch}=fixture();saveCompanyBranches(data,company,[branch]);const job=data.jobs[0];Object.assign(job,resolveJobLocation(company,branch.id),{status:'Draft'});
 data.searches=[{id:'search',name:'Два города',query:'city=Астана&city=Шымкент'}];const before=data.notifications.length;publishVacancy(data,job);
 assert.equal(data.notifications.length,before+1);assert.equal(data.notifications[0].href,'/jobs/'+job.id);
});

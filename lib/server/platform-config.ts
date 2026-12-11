import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { platformSettingsInput,categoryInput,categoryChange } from "@/lib/platform-config";
import { db } from "./db";
import { ApiError,type Actor } from "./api";
import { currentActor,version } from "./case-access";
import { siteSettings } from "./site-config";
function admin(actor:Actor){if(actor.role!=="admin")throw new ApiError(403,"Настройки доступны только администратору сайта.");}
async function lock(tx:Prisma.TransactionClient,actor:Actor){admin(actor);await tx.$queryRaw`SELECT id FROM site_settings WHERE id=1 FOR UPDATE`;await currentActor(tx,actor);}
async function hasSearches(tx:Prisma.TransactionClient,name:string){const token="&"+new URLSearchParams({category:name}).toString()+"&";const rows=await tx.$queryRaw<{used:number}[]>`SELECT 1 AS used FROM saved_searches WHERE strpos('&' || query || '&', ${token}) > 0 LIMIT 1`;return rows.length>0;}
export async function validateCategories(tx:Prisma.TransactionClient,names:string[]){
 for(const name of [...new Set(names)].sort()){
 const rows=await tx.$queryRaw<{name:string}[]>`SELECT name FROM job_categories WHERE name=${name} FOR KEY SHARE`;
 if(!rows.length)throw new ApiError(400,`Категория «${name}» недоступна. Обновите список направлений.`);
 }
}
export async function platformConfiguration(actor:Actor){admin(actor);const [settings,rows]=await Promise.all([siteSettings(),db.jobCategory.findMany({orderBy:{name:"asc"},include:{_count:{select:{jobs:true}}}})]);
 const searches=await db.savedSearch.findMany({select:{query:true}}),counts=new Map<string,number>();
 for(const s of searches)for(const name of new Set(new URLSearchParams(s.query).getAll("category")))counts.set(name,(counts.get(name)||0)+1);
 return {viewerId:actor.id,settings,categories:rows.map(c=>({id:c.id,name:c.name,version:c.version,jobs:c._count.jobs,searches:counts.get(c.name)||0}))};
}
export async function savePlatformSettings(actor:Actor,input:z.infer<typeof platformSettingsInput>){return db.$transaction(async tx=>{
 await lock(tx,actor);const previous=await tx.siteSettings.findUniqueOrThrow({where:{id:1},select:{name:true,support:true,registration:true,version:true}});version(previous.version,input.version);
 const {version:_,...fields}=input;void _;
 if(previous.name===fields.name&&previous.support===fields.support&&previous.registration===fields.registration)return previous;
 const next=await tx.siteSettings.update({where:{id:1},data:{...fields,version:{increment:1}},select:{name:true,support:true,registration:true,version:true}});
 await tx.platformEvent.create({data:{actorId:actor.id,action:"settings.update",before:previous,after:next}});return next;
 },{timeout:15000});}
export async function createCategory(actor:Actor,input:z.infer<typeof categoryInput>){return db.$transaction(async tx=>{
 await lock(tx,actor);const nameKey=input.name.toLocaleLowerCase("ru");if(await tx.jobCategory.count({where:{nameKey}}))throw new ApiError(409,"Категория с таким названием уже существует.");
 if(await tx.jobCategory.count()>=200)throw new ApiError(409,"Достигнут лимит: 200 направлений.");
 const row=await tx.jobCategory.create({data:{name:input.name,nameKey},select:{id:true,name:true,version:true}});
 await tx.platformEvent.create({data:{actorId:actor.id,action:"category.create",before:{},after:row}});return row;
 },{timeout:15000});}
export async function changeCategory(actor:Actor,id:string,input:z.infer<typeof categoryChange>){await db.$transaction(async tx=>{
 await lock(tx,actor);await tx.$queryRaw`SELECT id FROM job_categories WHERE id=${id} FOR UPDATE`;
 const previous=await tx.jobCategory.findUnique({where:{id},select:{id:true,name:true,version:true}});if(!previous)throw new ApiError(404,"Категория не найдена.");version(previous.version,input.version);
 if(input.action==="rename"&&input.name===previous.name)return;
 if(await tx.vacancy.count({where:{category:previous.name}})||await hasSearches(tx,previous.name))throw new ApiError(409,"Категория используется в вакансиях или сохранённых поисках.");
 let next:typeof previous|Record<string,never>={};
 if(input.action==="delete"){
  if(await tx.jobCategory.count()<=1)throw new ApiError(409,"Нельзя удалить последнее направление.");await tx.jobCategory.delete({where:{id}});
 }else{const nameKey=input.name.toLocaleLowerCase("ru");if(await tx.jobCategory.count({where:{nameKey,id:{not:id}}}))throw new ApiError(409,"Категория с таким названием уже существует.");next=await tx.jobCategory.update({where:{id},data:{name:input.name,nameKey,version:{increment:1}},select:{id:true,name:true,version:true}});}
 await tx.platformEvent.create({data:{actorId:actor.id,action:`category.${input.action}`,before:previous,after:next}});
 },{timeout:15000});}
export async function platformEvents(actor:Actor,url:string){admin(actor);const parsed=z.object({page:z.coerce.number().int().min(1).max(100000).default(1)}).safeParse(Object.fromEntries(new URL(url).searchParams));if(!parsed.success)throw new ApiError(400,"Неверная страница журнала.");
 const total=await db.platformEvent.count(),pages=Math.max(1,Math.ceil(total/20)),page=Math.min(parsed.data.page,pages);
 const items=await db.platformEvent.findMany({orderBy:[{createdAt:"desc"},{id:"desc"}],take:20,skip:(page-1)*20,select:{id:true,action:true,before:true,after:true,createdAt:true,actor:{select:{name:true,email:true}}}});
 return {viewerId:actor.id,items,page,pages,total};
}

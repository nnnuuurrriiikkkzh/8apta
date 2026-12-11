import "server-only";
import { validateCategories } from "./platform-config";
import { createHash } from "node:crypto";
import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { ApiError, type Actor } from "./api";
import { currentActor, version } from "./case-access";
import type { favoriteInput, savedSearchInput, savedSearchChange, savedImportInput } from "@/lib/saved";
export const publicSavedJob:Prisma.VacancyWhereInput={status:"Published",company:{blocked:false,OR:[{ownerId:null},{owner:{blocked:false}}]}};
const searchSelect={id:true,name:true,query:true,alerts:true,version:true} as const;
async function lock(tx:Prisma.TransactionClient,actor:Actor){await tx.$queryRaw`SELECT id FROM users WHERE id = ${actor.id} FOR UPDATE`;await currentActor(tx,actor);}
export async function savedFor(actor:Actor){
 const [favorites,available,searches]=await Promise.all([
  db.favorite.findMany({where:{userId:actor.id},select:{jobId:true},orderBy:[{createdAt:"desc"},{jobId:"asc"}]}),
  db.favorite.findMany({where:{userId:actor.id,job:publicSavedJob},select:{jobId:true}}),
  db.savedSearch.findMany({where:{userId:actor.id},select:searchSelect,orderBy:[{createdAt:"desc"},{id:"asc"}]}),
 ]);return {viewerId:actor.id,ids:favorites.map(f=>f.jobId),availableIds:available.map(f=>f.jobId),searches};
}
export async function saveFavorite(actor:Actor,input:z.infer<typeof favoriteInput>){
 await db.$transaction(async tx=>{await lock(tx,actor);
  if(!input.saved){await tx.favorite.deleteMany({where:{userId:actor.id,jobId:input.jobId}});return;}
  if(!await tx.vacancy.count({where:{id:input.jobId,...publicSavedJob}}))throw new ApiError(404,"Вакансия больше недоступна для сохранения.");
  if(await tx.favorite.count({where:{userId:actor.id,jobId:input.jobId}}))return;
  if(await tx.favorite.count({where:{userId:actor.id}})>=500)throw new ApiError(409,"Можно сохранить до 500 вакансий. Удалите ненужные закладки.");
  await tx.favorite.create({data:{userId:actor.id,jobId:input.jobId}});
 },{timeout:15000});
}
async function addSearch(tx:Prisma.TransactionClient,actor:Actor,input:z.infer<typeof savedSearchInput>){
 await validateCategories(tx,new URLSearchParams(input.query).getAll("category"));
 const queryKey=createHash("sha256").update(input.query).digest("hex");
 const previous=await tx.savedSearch.findUnique({where:{userId_queryKey:{userId:actor.id,queryKey}},select:searchSelect});if(previous)return previous;
 if(await tx.savedSearch.count({where:{userId:actor.id}})>=50)throw new ApiError(409,"Можно сохранить до 50 поисков. Удалите ненужные.");
 return tx.savedSearch.create({data:{...input,userId:actor.id,queryKey},select:searchSelect});
}
export async function createSearch(actor:Actor,input:z.infer<typeof savedSearchInput>){return db.$transaction(async tx=>{await lock(tx,actor);return addSearch(tx,actor,input);},{timeout:15000});}
export async function changeSearch(actor:Actor,id:string,input:z.infer<typeof savedSearchChange>){
 await db.$transaction(async tx=>{await lock(tx,actor);const previous=await tx.savedSearch.findFirst({where:{id,userId:actor.id}});if(!previous)throw new ApiError(404,"Сохранённый поиск не найден.");version(previous.version,input.version);
  if(input.action==="delete")await tx.savedSearch.delete({where:{id}});
  else await tx.savedSearch.update({where:{id},data:{name:input.name,alerts:input.alerts,version:{increment:1}}});
 },{timeout:15000});
}
export async function importSaved(actor:Actor,input:z.infer<typeof savedImportInput>){return db.$transaction(async tx=>{
 await lock(tx,actor);
 const ids=[...new Set(input.favorites)],valid=await tx.vacancy.findMany({where:{id:{in:ids},...publicSavedJob},select:{id:true}}),existing=await tx.favorite.findMany({where:{userId:actor.id},select:{jobId:true}});
 if(new Set([...existing.map(x=>x.jobId),...valid.map(x=>x.id)]).size>500)throw new ApiError(409,"После переноса получится больше 500 вакансий. Сначала удалите лишние закладки.");
 await tx.favorite.createMany({data:valid.map(job=>({userId:actor.id,jobId:job.id})),skipDuplicates:true});
 for(const search of input.searches)await addSearch(tx,actor,search);
 return {skipped:ids.length-valid.length};
},{timeout:30000});}

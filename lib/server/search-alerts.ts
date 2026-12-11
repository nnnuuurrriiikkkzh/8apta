import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { matchesSearch, type Vacancy } from "@/lib/platform";
import { notifyUsers } from "./notifications";
export async function notifySavedSearches(tx:Prisma.TransactionClient,jobId:string){
 const job=await tx.vacancy.findUniqueOrThrow({where:{id:jobId},include:{company:{select:{name:true,city:true,blocked:true,owner:{select:{blocked:true}}}},branch:{select:{city:true}}}});
 if(job.status!=="Published"||job.company.blocked||job.company.owner?.blocked||!job.publishedAt)return;
 const candidate={...job,company:job.company.name,city:job.branch?.city||job.company.city,publishedAt:job.publishedAt.toISOString()} as unknown as Vacancy;
 let cursor:string|undefined;
 for(;;){
  const searches=await tx.savedSearch.findMany({where:{alerts:true,user:{blocked:false},createdAt:{lte:job.publishedAt}},orderBy:{id:"asc"},take:200,...(cursor?{cursor:{id:cursor},skip:1}:{}),select:{id:true,userId:true,query:true}});
  if(!searches.length)break;
  const recipients=searches.filter(s=>matchesSearch(candidate,s.query)).map(s=>s.userId);
  await notifyUsers(tx,recipients,{kind:"search",eventKey:`search-job:${jobId}`,title:"Вакансия по сохранённому поиску",text:`${job.title} · ${job.company.name}`,href:`/jobs/${jobId}`,jobId});
  cursor=searches.at(-1)!.id;
 }
}

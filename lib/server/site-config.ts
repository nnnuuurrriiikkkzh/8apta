import "server-only";
import { db } from "./db";
export function siteSettings(){return db.siteSettings.findUniqueOrThrow({where:{id:1},select:{name:true,support:true,registration:true,version:true}});}
export async function publicConfiguration(){const [settings,categories]=await Promise.all([siteSettings(),db.jobCategory.findMany({select:{name:true},orderBy:{name:"asc"}})]);return {settings,categories:categories.map(c=>c.name)};}

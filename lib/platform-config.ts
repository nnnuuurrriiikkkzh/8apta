import { z } from "zod";
export const platformSettingsInput=z.object({version:z.number().int().positive(),name:z.string().trim().min(2).max(50).transform(s=>s.replace(/\s+/g," ")),support:z.email().trim().max(254),registration:z.boolean()}).strict();
export const categoryInput=z.object({name:z.string().trim().min(2).max(120).transform(s=>s.replace(/\s+/g," "))}).strict();
export const categoryChange=z.discriminatedUnion("action",[
 z.object({action:z.literal("rename"),version:z.number().int().positive(),name:categoryInput.shape.name}).strict(),
 z.object({action:z.literal("delete"),version:z.number().int().positive()}).strict(),
]);
export type SiteSettingsValue={name:string;support:string;registration:boolean;version:number};
export const defaultSiteSettings:SiteSettingsValue={name:"JobHub",support:"support@example.com",registration:true,version:1};
export type ManagedCategory={id:string;name:string;version:number;jobs:number;searches:number};
export type PlatformConfiguration={viewerId:string;settings:SiteSettingsValue;categories:ManagedCategory[]};
export type PlatformEvents={viewerId:string;page:number;pages:number;total:number;items:{id:string;action:string;before:Record<string,unknown>;after:Record<string,unknown>;createdAt:string;actor:{name:string;email:string}|null}[]};

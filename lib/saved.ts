import { z } from "zod";
import { multiValueJobFilters, selectedFilterValues } from "./job-filters";
export function normalizeSearch(raw: string) {
 const source=new URLSearchParams(raw), result=new URLSearchParams();
 const q=(source.get("q")||"").trim();if(q.length>120)throw new Error("Поисковый запрос слишком длинный.");if(q)result.set("q",q);
 for(const key of multiValueJobFilters){const values=selectedFilterValues(source,key).sort();if(values.length>100||values.some(v=>v.length>120))throw new Error("Слишком много значений фильтра.");for(const value of values)result.append(key,value);}
 const salary=source.get("salary");if(salary&&salary!=="0"){if(!/^\d+$/.test(salary)||Number(salary)>100000000)throw new Error("Проверьте минимальную зарплату.");result.set("salary",String(Number(salary)));}
 const days=source.get("days");if(days){if(!["1","7","30"].includes(days))throw new Error("Проверьте период публикации.");result.set("days",days);}
 const normalized=result.toString();if(normalized.length>16000)throw new Error("Слишком много фильтров.");return normalized;
}
const query=z.string().max(16000).transform((raw,ctx)=>{try{return normalizeSearch(raw);}catch(error){ctx.addIssue({code:"custom",message:(error as Error).message});return z.NEVER;}});
export const savedSearchInput=z.object({name:z.string().trim().min(2).max(80),query,alerts:z.boolean()}).strict();
export const favoriteInput=z.object({jobId:z.string().min(1).max(100),saved:z.boolean()}).strict();
export const savedSearchChange=z.discriminatedUnion("action",[
 z.object({action:z.literal("update"),version:z.number().int().positive(),name:z.string().trim().min(2).max(80),alerts:z.boolean()}).strict(),
 z.object({action:z.literal("delete"),version:z.number().int().positive()}).strict(),
]);
export const savedImportInput=z.object({favorites:z.array(z.string().min(1).max(100)).max(500),searches:z.array(savedSearchInput).max(50)}).strict();
export type SavedSearchItem={id:string;name:string;query:string;alerts:boolean;version:number};
export type SavedItems={viewerId:string;ids:string[];availableIds:string[];searches:SavedSearchItem[]};

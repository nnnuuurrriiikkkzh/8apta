import { api,json,readBody,requireActor } from "@/lib/server/api";
import { savedSearchChange } from "@/lib/saved";
import { changeSearch } from "@/lib/server/saved";
export function PATCH(request:Request,context:{params:Promise<{id:string}>}){return api(async()=>{await changeSearch(await requireActor(request),(await context.params).id,await readBody(request,savedSearchChange,2000));return json({ok:true});});}

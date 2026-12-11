import { api,json,readBody,requireActor } from "@/lib/server/api";
import { changeCategory } from "@/lib/server/platform-config";
import { categoryChange } from "@/lib/platform-config";
export function PATCH(request:Request,context:{params:Promise<{id:string}>}){return api(async()=>{await changeCategory(await requireActor(request,["admin"]),(await context.params).id,await readBody(request,categoryChange,2000));return json({ok:true});});}

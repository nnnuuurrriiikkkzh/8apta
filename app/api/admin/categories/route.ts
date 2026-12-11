import { api,json,readBody,requireActor } from "@/lib/server/api";
import { createCategory } from "@/lib/server/platform-config";
import { categoryInput } from "@/lib/platform-config";
export function POST(request:Request){return api(async()=>json(await createCategory(await requireActor(request,["admin"]),await readBody(request,categoryInput,2000)),201));}

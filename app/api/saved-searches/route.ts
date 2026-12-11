import { api,json,readBody,requireActor } from "@/lib/server/api";
import { savedSearchInput } from "@/lib/saved";
import { createSearch } from "@/lib/server/saved";
export function POST(request:Request){return api(async()=>json(await createSearch(await requireActor(request),await readBody(request,savedSearchInput,25000)),201));}

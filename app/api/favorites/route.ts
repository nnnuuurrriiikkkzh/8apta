import { api,json,readBody,requireActor } from "@/lib/server/api";
import { favoriteInput } from "@/lib/saved";
import { saveFavorite } from "@/lib/server/saved";
export function POST(request:Request){return api(async()=>{await saveFavorite(await requireActor(request),await readBody(request,favoriteInput,2000));return json({ok:true});});}

import { api,json,requireActor } from "@/lib/server/api";
import { savedFor } from "@/lib/server/saved";
export function GET(request:Request){return api(async()=>json(await savedFor(await requireActor(request))));}

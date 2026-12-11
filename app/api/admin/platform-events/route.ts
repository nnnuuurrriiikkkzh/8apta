import { api,json,requireActor } from "@/lib/server/api";
import { platformEvents } from "@/lib/server/platform-config";
export function GET(request:Request){return api(async()=>json(await platformEvents(await requireActor(request,["admin"]),request.url)));}

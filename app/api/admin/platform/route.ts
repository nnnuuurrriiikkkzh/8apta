import { api,json,readBody,requireActor } from "@/lib/server/api";
import { platformConfiguration,savePlatformSettings } from "@/lib/server/platform-config";
import { platformSettingsInput } from "@/lib/platform-config";
export function GET(request:Request){return api(async()=>json(await platformConfiguration(await requireActor(request,["admin"]))));}
export function PATCH(request:Request){return api(async()=>{return json({settings:await savePlatformSettings(await requireActor(request,["admin"]),await readBody(request,platformSettingsInput,3000))});});}

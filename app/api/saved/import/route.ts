import { api,json,readBody,requireActor } from "@/lib/server/api";
import { savedImportInput } from "@/lib/saved";
import { importSaved } from "@/lib/server/saved";
export function POST(request:Request){return api(async()=>json(await importSaved(await requireActor(request),await readBody(request,savedImportInput,900000))));}

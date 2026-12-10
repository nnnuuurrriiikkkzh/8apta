import { api, requireActor } from "@/lib/server/api";
import { resumeFile } from "@/lib/server/recruiting";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) { return api(async () => resumeFile(await requireActor(request, ["seeker"]), (await context.params).id)); }

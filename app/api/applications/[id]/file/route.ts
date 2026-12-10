import { api, requireActor } from "@/lib/server/api";
import { applicationFile } from "@/lib/server/recruiting";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) { return api(async () => applicationFile(await requireActor(request, ["seeker", "employer"]), (await context.params).id)); }

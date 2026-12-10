import { api, json, readBody, requireActor } from "@/lib/server/api";
import { decideRequest } from "@/lib/server/team";
import { teamDecisionSchema } from "@/lib/team-validation";
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) { return api(async () => {
 await decideRequest(await requireActor(request, ["seeker", "employer"]), (await context.params).id, await readBody(request, teamDecisionSchema));
 return json({ ok: true });
}); }

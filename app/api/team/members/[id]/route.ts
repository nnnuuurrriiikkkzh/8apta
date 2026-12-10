import { api, json, readBody, requireActor } from "@/lib/server/api";
import { changeMember } from "@/lib/server/team";
import { memberChangeSchema } from "@/lib/team-validation";
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) { return api(async () => {
 await changeMember(await requireActor(request, ["seeker", "employer"]), (await context.params).id, await readBody(request, memberChangeSchema));
 return json({ ok: true });
}); }

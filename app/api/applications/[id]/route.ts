import { api, json, readBody, requireActor } from "@/lib/server/api";
import { changeApplicationStatus, getApplication } from "@/lib/server/recruiting";
import { applicationStatusSchema } from "@/lib/recruiting-validation";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) { return api(async () => json(await getApplication(await requireActor(request, ["seeker", "employer"]), (await context.params).id))); }
export async function PATCH(request: Request, context: Context) { return api(async () => {
  const actor = await requireActor(request, ["seeker", "employer"]), { id } = await context.params;
  const input = await readBody(request, applicationStatusSchema);
  return json(await changeApplicationStatus(actor, id, input.version, input.status));
}); }

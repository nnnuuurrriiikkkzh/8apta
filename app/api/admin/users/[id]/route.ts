import { api, json, readBody, requireActor } from "@/lib/server/api";
import { accessInput, changeAccess } from "@/lib/server/admin-users";

export function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return api(async () => {
    const actor = await requireActor(request, ["admin"]);
    const input = await readBody(request, accessInput, 8000);
    return json(await changeAccess(actor, (await context.params).id, input));
  });
}

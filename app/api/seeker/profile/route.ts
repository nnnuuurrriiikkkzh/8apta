import { api, json, readBody, requireActor } from "@/lib/server/api";
import { recruitingFor, saveProfile } from "@/lib/server/recruiting";
import { profileUpdateSchema } from "@/lib/recruiting-validation";
export async function PATCH(request: Request) { return api(async () => {
  const actor = await requireActor(request, ["seeker"]), input = await readBody(request, profileUpdateSchema);
  const saved = await saveProfile(actor, input.profile, input.version);
  return json({ ...saved, profile: (await recruitingFor(actor)).seeker!.profile });
}); }

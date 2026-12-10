import { api, json, readBody, requireActor } from "@/lib/server/api";
import { importSeeker } from "@/lib/server/recruiting";
import { seekerImportSchema } from "@/lib/recruiting-validation";
export async function POST(request: Request) { return api(async () => {
  const actor = await requireActor(request, ["seeker"]), input = await readBody(request, seekerImportSchema, 32000000);
  return json(await importSeeker(actor, input));
}); }

import { api, json, readBody, requireActor } from "@/lib/server/api";
import { recruitingFor, submitApplication } from "@/lib/server/recruiting";
import { applySchema } from "@/lib/recruiting-validation";
export async function GET(request: Request) { return api(async () => json((await recruitingFor(await requireActor(request, ["seeker", "employer"]))).applications)); }
export async function POST(request: Request) { return api(async () => {
  const actor = await requireActor(request, ["seeker"]), input = await readBody(request, applySchema);
  return json(await submitApplication(actor, input), 201);
}); }

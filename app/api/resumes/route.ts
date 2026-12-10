import { api, json, readBody, requireActor } from "@/lib/server/api";
import { recruitingFor, saveResume } from "@/lib/server/recruiting";
import { resumeInputSchema } from "@/lib/recruiting-validation";
export async function GET(request: Request) { return api(async () => json((await recruitingFor(await requireActor(request, ["seeker"]))).seeker!.resumes)); }
export async function POST(request: Request) { return api(async () => {
  const actor = await requireActor(request, ["seeker"]), input = await readBody(request, resumeInputSchema, 1500000);
  return json(await saveResume(actor, input), 201);
}); }

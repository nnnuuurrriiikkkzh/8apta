import { api, ApiError, json, readBody, requireActor } from "@/lib/server/api";
import { recruitingFor, saveResume, removeResume } from "@/lib/server/recruiting";
import { resumeUpdateSchema, versionSchema } from "@/lib/recruiting-validation";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) { return api(async () => {
  const actor = await requireActor(request, ["seeker"]), { id } = await context.params;
  const resume = (await recruitingFor(actor)).seeker!.resumes.find(item => item.id === id);
  if (!resume) throw new ApiError(404, "Резюме не найдено.");
  return json(resume);
}); }
export async function PATCH(request: Request, context: Context) { return api(async () => {
  const actor = await requireActor(request, ["seeker"]), { id } = await context.params;
  const input = await readBody(request, resumeUpdateSchema, 1500000);
  return json(await saveResume(actor, input.resume, id, input.version));
}); }
export async function DELETE(request: Request, context: Context) { return api(async () => {
  const actor = await requireActor(request, ["seeker"]), { id } = await context.params;
  const input = await readBody(request, versionSchema);
  await removeResume(actor, id, input.version);
  return json({ ok: true });
}); }

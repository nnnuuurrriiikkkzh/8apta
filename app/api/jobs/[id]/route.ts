import { api, json, readBody, requireActor } from "@/lib/server/api";
import { getCurrentSession } from "@/lib/server/session";
import { findVacancy, saveVacancy } from "@/lib/server/catalog";
import { vacancyUpdateSchema } from "@/lib/catalog-validation";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) { return api(async () => json({ job: await findVacancy((await context.params).id, (await getCurrentSession(request.headers))?.user || null) })); }
export async function PATCH(request: Request, context: Context) { return api(async () => {
  const actor = await requireActor(request, ["seeker", "employer"]), input = await readBody(request, vacancyUpdateSchema);
  const job = await saveVacancy(actor, (await context.params).id, input.job, input.version);
  return json({ id: job.id });
}); }

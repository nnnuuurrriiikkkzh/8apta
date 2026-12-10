import { api, json, readBody, requireActor } from "@/lib/server/api";
import { changeVacancyStatus } from "@/lib/server/catalog";
import { vacancyStatusSchema } from "@/lib/catalog-validation";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) { return api(async () => {
  const actor = await requireActor(request, ["seeker", "employer", "moderator", "admin"]);
  await changeVacancyStatus(actor, (await context.params).id, await readBody(request, vacancyStatusSchema));
  return json({ ok: true });
}); }

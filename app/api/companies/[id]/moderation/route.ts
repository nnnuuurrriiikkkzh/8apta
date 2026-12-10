import { api, json, readBody, requireActor } from "@/lib/server/api";
import { moderateCompany } from "@/lib/server/catalog";
import { companyModerationSchema } from "@/lib/catalog-validation";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) { return api(async () => {
  const actor = await requireActor(request, ["moderator", "admin"]);
  await moderateCompany(actor, (await context.params).id, await readBody(request, companyModerationSchema));
  return json({ ok: true });
}); }

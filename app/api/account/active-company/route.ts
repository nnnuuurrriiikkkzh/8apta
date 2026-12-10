import { api, json, readBody, requireActor } from "@/lib/server/api";
import { selectCompany } from "@/lib/server/catalog";
import { activeCompanySchema } from "@/lib/catalog-validation";
export async function POST(request: Request) { return api(async () => {
  const actor = await requireActor(request, ["seeker", "employer"]), input = await readBody(request, activeCompanySchema);
  await selectCompany(actor, input.companyId); return json({ ok: true });
}); }

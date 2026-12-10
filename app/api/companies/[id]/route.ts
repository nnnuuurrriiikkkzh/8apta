import { api, json, readBody, requireActor } from "@/lib/server/api";
import { getCurrentSession } from "@/lib/server/session";
import { findCompany, saveCompany } from "@/lib/server/catalog";
import { companyUpdateSchema } from "@/lib/catalog-validation";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) { return api(async () => json({ company: await findCompany((await context.params).id, (await getCurrentSession(request.headers))?.user || null) })); }
export async function PATCH(request: Request, context: Context) { return api(async () => {
  const actor = await requireActor(request, ["seeker", "employer"]), input = await readBody(request, companyUpdateSchema);
  const company = await saveCompany(actor, (await context.params).id, input.company, input.version);
  return json({ id: company.id });
}); }

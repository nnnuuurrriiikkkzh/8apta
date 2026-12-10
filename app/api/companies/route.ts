import { api, json, readBody, requireActor } from "@/lib/server/api";
import { catalogFor, saveCompany } from "@/lib/server/catalog";
import { companyInputSchema } from "@/lib/catalog-validation";
export async function GET() { return api(async () => json({ companies: (await catalogFor(null)).companies })); }
export async function POST(request: Request) { return api(async () => {
  const actor = await requireActor(request, ["employer"]);
  const company = await saveCompany(actor, null, await readBody(request, companyInputSchema));
  return json({ id: company.id }, 201);
}); }

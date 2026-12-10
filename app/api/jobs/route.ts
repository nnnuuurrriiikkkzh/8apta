import { api, json, readBody, requireActor } from "@/lib/server/api";
import { catalogFor, saveVacancy } from "@/lib/server/catalog";
import { vacancyInputSchema } from "@/lib/catalog-validation";
import { matchesSearch } from "@/lib/platform";
export async function GET(request: Request) { return api(async () => {
  const params = new URL(request.url).searchParams;
  return json({ jobs: (await catalogFor(null)).jobs.filter(job => matchesSearch(job, params)) });
}); }
export async function POST(request: Request) { return api(async () => {
  const actor = await requireActor(request, ["seeker", "employer"]);
  const job = await saveVacancy(actor, null, await readBody(request, vacancyInputSchema));
  return json({ id: job.id }, 201);
}); }

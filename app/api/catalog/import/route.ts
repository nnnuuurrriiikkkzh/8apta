import { api, ApiError, json, readBody, requireActor } from "@/lib/server/api";
import { createCompany, createVacancy } from "@/lib/server/catalog";
import { catalogImportSchema } from "@/lib/catalog-validation";
import { db } from "@/lib/server/db";
export async function POST(request: Request) { return api(async () => {
  const actor = await requireActor(request, ["employer"]);
  const input = await readBody(request, catalogImportSchema, 8000000);
  const result = await db.$transaction(async tx => {
    const ids: string[] = [];
    for (const item of input.companies) {
      const existing = await tx.company.findUnique({ where: { id: item.legacyId } });
      if (existing) {
        if (existing.ownerId !== actor.id || existing.legacyId !== item.legacyId) throw new ApiError(409, "Компания уже существует. Перенос не изменяет чужие записи.");
        ids.push(existing.id); continue;
      }
      const company = await createCompany(tx, actor, item.company, item.legacyId);
      for (const entry of item.jobs) {
        if (entry.job.companyId !== item.legacyId) throw new ApiError(400, "Вакансия относится к другой компании.");
        const job = await createVacancy(tx, actor, { ...entry.job, companyId: company.id }, entry.legacyId, !entry.archivedStatus);
        if (entry.archivedStatus) await tx.vacancy.update({ where: { id: job.id }, data: { status: entry.archivedStatus } });
      }
      ids.push(company.id);
    }
    return ids;
  }, { timeout: 30000 });
  return json({ ids: result });
}); }

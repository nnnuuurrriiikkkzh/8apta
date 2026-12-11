import { createHash } from "node:crypto";
import pg from "pg";
import dotenv from "dotenv";
import { initialPlatform } from "../lib/platform";

dotenv.config({ quiet: true });

function branchId(companyId: string, city: string) {
  const hash = createHash("sha256").update(`jobhub-example:${companyId}:${city}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

async function main() {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query("BEGIN");
    for (const company of initialPlatform.companies) {
      await client.query(`INSERT INTO companies (id, name, "nameKey", city, industry, size, email, website, description, verified, "isDemo", "updatedAt")
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true,true,CURRENT_TIMESTAMP) ON CONFLICT DO NOTHING`,
      [company.id, company.name, company.name.toLocaleLowerCase("ru"), company.city, company.industry, company.size, company.email, company.website, company.description]);
      const saved = await client.query('SELECT id FROM companies WHERE id = $1 AND "isDemo" = true', [company.id]);
      if (!saved.rowCount) continue;
      for (const job of initialPlatform.jobs.filter(job => job.company === company.name)) {
        if (!(await client.query('SELECT 1 FROM job_categories WHERE name=$1', [job.category])).rowCount) continue;
        const branch = job.city === company.city ? null : branchId(company.id, job.city);
        if (branch) await client.query(`INSERT INTO company_branches (id, "companyId", name, city, address)
          VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`, [branch, company.id, `Офис · ${job.city}`, job.city, "Учебный адрес"]);
        await client.query(`INSERT INTO vacancies (id, "companyId", "branchId", title, category, format, employment, experience, min, max, tags, description, tasks, requirements, conditions, status, color, featured, "publishedAt", "updatedAt")
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'Published',$16,$17,$18,CURRENT_TIMESTAMP) ON CONFLICT DO NOTHING`,
        [job.id, company.id, branch, job.title, job.category, job.format, job.employment, job.experience, job.min, job.max, job.tags, job.description, job.tasks, job.requirements, job.conditions, job.color, Boolean(job.featured), new Date(job.publishedAt)]);
      }
    }
    await client.query("COMMIT");
    console.log("Учебный каталог добавлен в базу. Существующие компании и вакансии не изменены.");
  } catch (error) {
    await client.query("ROLLBACK"); throw error;
  } finally { await client.end(); }
}
main().catch(() => { console.error("Не удалось добавить учебный каталог. Проверьте подключение к базе и миграции."); process.exitCode = 1; });

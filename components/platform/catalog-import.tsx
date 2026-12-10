"use client";
import { useMemo, useState, useSyncExternalStore } from "react";
import { createCachedBrowserStore } from "@/lib/cached-browser-store";
import { normalizeCompanyDetails } from "@/lib/employer-company";
import type { Company, Vacancy } from "@/lib/platform";
import { useDemoSession } from "@/components/auth/demo-session";
import { usePlatform } from "./store";
import { Notice } from "./ui";

export function CatalogImport() {
  const { role } = useDemoSession();
  const { data, ready, actorId, mutate } = usePlatform();
  const [saving, setSaving] = useState(false), [error, setError] = useState("");
  const storage = useMemo(() => {
    const key = `jobhub-platform-v2:${actorId}`;
    return createCachedBrowserStore({ keys: [key], initial: "", parse: (raw: string) => raw,
      read: () => { try { return localStorage.getItem(key) || ""; } catch { return ""; } } });
  }, [actorId]);
  const raw = useSyncExternalStore(storage.subscribe, storage.getSnapshot, storage.getServerSnapshot);
  const pending = useMemo(() => {
    try {
      const old = JSON.parse(raw);
      if (!Array.isArray(old.companies) || !Array.isArray(old.jobs)) return [];
      return (old.companies as Company[]).filter(company => company.ownerId === actorId && !data.companies.some(saved => saved.id === company.id || saved.legacyId === company.id)).map(company => {
        const branches = [...(company.branches || [])];
        const jobs = (old.jobs as Vacancy[]).filter(job => job.companyId === company.id).map(job => {
          let location = job.branchId || "headquarters";
          if (!job.branchId && job.city !== company.city) {
            let branch = branches.find(item => item.city === job.city);
            if (!branch) { branch = { id: crypto.randomUUID(), name: `Офис в городе ${job.city}`, city: job.city, address: job.branchAddress || "Адрес уточняется" }; branches.push(branch); }
            location = branch.id;
          }
          return { legacyId: job.id, ...(job.status === "Closed" || job.status === "Archived" ? { archivedStatus: job.status } : {}),
            job: { companyId: company.id, title: job.title, category: job.category, location, format: job.format,
              employment: job.employment, experience: job.experience, min: job.min, max: job.max, tags: job.tags,
              description: job.description, tasks: job.tasks, requirements: job.requirements, conditions: job.conditions || "Условия уточняются на собеседовании.",
              status: job.status === "Draft" || job.status === "Rejected" ? "Draft" : "Published" } };
        });
        return { legacyId: company.id, company: { ...normalizeCompanyDetails(company), branches,
          ...(company.logo?.startsWith("data:image/") ? { logo: company.logo } : {}) }, jobs };
      });
    } catch { return []; }
  }, [raw, actorId, data.companies]);
  if (!ready || role !== "employer" || !pending.length) return null;
  return <div className="mb-6 rounded-2xl border border-line bg-[#edf3e3] p-5"><h2 className="font-semibold">Есть компании, сохранённые в этом браузере</h2><p className="mt-2 text-sm leading-6">Компаний: {pending.length}. Вакансий: {pending.reduce((count, company) => count + company.jobs.length, 0)}. Перенеси их в аккаунт, чтобы открывать с других устройств. Опубликованные вакансии появятся в общем каталоге.</p><Notice error>{error}</Notice><button type="button" disabled={saving} className="btn btn-primary mt-4" onClick={async () => {
    if (saving) return; setSaving(true); setError("");
    try { await mutate("/api/catalog/import", "POST", { companies: pending }); }
    catch (error) { setError((error as Error).message); } finally { setSaving(false); }
  }}>{saving ? "Переносим…" : "Перенести в базу"}</button></div>;
}

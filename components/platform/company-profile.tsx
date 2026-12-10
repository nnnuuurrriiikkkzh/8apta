"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useDemoSession } from "@/components/auth/demo-session";
import { useRequireSignIn } from "@/components/auth/require-sign-in";
import { CompanyMark } from "@/components/company-mark";
import { CompanyText } from "@/components/company-link";
import { readAttachment } from "@/components/seeker/store";
import { companyHref } from "@/lib/company-links";
import { canManageCompany, companyErrors, emptyCompanyDetails, employerCompany, normalizeCompanyDetails, type CompanyErrors } from "@/lib/employer-company";
import { type Company } from "@/lib/platform";
import { CompanyFields } from "./company-fields";
import { CompanyBranches } from "./company-branches";
import { companyJob } from "@/lib/company-branches";
import { usePlatform } from "./store";
import { Empty, Field, Heading, Notice, Panel } from "./ui";

export function CompanyProfile({ createNew = false }: { createNew?: boolean }) {
  const { data, ready, actorId }=usePlatform();
  const { role } = useDemoSession();
  const company = createNew ? undefined : employerCompany(data,actorId);
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(false);
  if (!ready) return <Panel>Загружаем компанию…</Panel>;
  if ((!company && role !== "employer") || (company && company.ownerId !== actorId && !canManageCompany(data,"profile",actorId))) return <Empty title="Недостаточно прав" text="Создать компанию может работодатель, а изменить её профиль — владелец или администратор компании." href="/dashboard/employer" label="В кабинет" />;
  return <>
    <Heading
      title={company ? editing ? "Редактирование компании" : "Компания" : createNew ? "Добавить компанию" : "Регистрация компании"}
      text={company ? editing ? "Измени сведения, контакты и филиалы компании. Сохрани изменения, когда всё будет готово." : "Описание и сведения о твоей компании." : "Опиши, чем занимается ваша команда. Эти сведения будут доступны кандидатам."}
      action={company && !editing && <div className="flex flex-wrap gap-3"><Link href={companyHref(company.id)} className="btn btn-light">Открыть страницу ↗</Link><button type="button" className="btn btn-primary" onClick={() => { setNotice(""); setEditing(true); }}>Редактировать</button></div>}
    />
    <Notice>{notice}</Notice>
    {!company && !createNew && <p className="mb-6 rounded-xl bg-[#edf3e3] p-4 text-sm leading-6"><span className="mb-2 block font-semibold">Шаг 2 из 2 · Регистрация компании</span>Аккаунт работодателя уже создан. Теперь расскажи о компании — после сохранения профиля можно будет создавать вакансии. Если заполнишь позже, вернись в раздел «Компания».</p>}
    {company && !editing ? <CompanyDescription company={company} /> : <CompanyProfileForm
      key={company?.id || data.users.find(user => user.id === actorId)?.email || "new"}
      company={company}
      onSaved={message => { setNotice(message); if (message) { setEditing(false); if (createNew) router.replace("/dashboard/employer/company"); } }}
      onCancel={company ? () => { setEditing(false); setNotice(""); } : undefined}
    />}
    {company && !editing && !company.blocked && <Link href="/dashboard/employer/jobs/new" className="btn btn-primary mt-6">Создать вакансию →</Link>}
  </>;
}

function CompanyDescription({ company }: { company: Company }) {
  return <Panel>
    <div className="flex items-start gap-4 border-b border-line pb-6">
      <CompanyMark company={company} />
      <div className="min-w-0"><h2 className="break-words text-2xl font-semibold [overflow-wrap:anywhere]">{company.name}</h2><p className="mt-2 break-words text-sm text-muted">{company.industry} · {company.city}</p></div>
    </div>
    <section className="py-6" aria-labelledby="company-description-title"><h3 id="company-description-title" className="text-lg font-semibold">О компании</h3><p className="mt-4 whitespace-pre-line break-words text-sm leading-7 text-muted [overflow-wrap:anywhere]"><CompanyText text={company.description} /></p></section>
    <dl className="grid gap-5 border-t border-line pt-6 text-sm sm:grid-cols-2">
      <div><dt className="text-xs text-muted">Размер команды</dt><dd className="mt-2 break-words">{company.size}</dd></div>
      <div><dt className="text-xs text-muted">Email компании</dt><dd className="mt-2"><a href={`mailto:${company.email}`} className="break-all underline underline-offset-4">{company.email}</a></dd></div>
      {/^https?:\/\//i.test(company.website) && <div><dt className="text-xs text-muted">Сайт компании</dt><dd className="mt-2"><a href={company.website} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-4">{company.website.replace(/^https?:\/\//i, "")} ↗</a></dd></div>}
      {Boolean(company.branches?.length) && <div><dt className="text-xs text-muted">Филиалы</dt><dd className="mt-2 break-words">{company.branches?.length} · {[...new Set(company.branches?.map(branch => branch.city))].join(", ")}</dd></div>}
    </dl>
    {company.blocked && <Notice error>Компания скрыта модератором. Публикация вакансий недоступна.</Notice>}
  </Panel>;
}

function CompanyProfileForm({ company, onSaved, onCancel }: { company?: Company; onSaved: (message: string) => void; onCancel?: () => void }) {
  const { data, mutate, actorId }=usePlatform();
  const requireSignIn = useRequireSignIn();
  const initial = company || emptyCompanyDetails(data.users.find(user => user.id === actorId)?.email);
  const [details, setDetails] = useState(initial);
  const [logo, setLogo] = useState(company?.logo || "");
  const [branches, setBranches] = useState(company?.branches || []);
  const [hasBranches, setHasBranches] = useState(Boolean(company?.branches?.length));
  const usedBranches = company ? data.jobs.filter(job => companyJob(company, job)).flatMap(job => job.branchId ? [job.branchId] : []) : [];
  const [errors, setErrors] = useState<CompanyErrors>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  return <Panel><form noValidate className="space-y-6" onSubmit={async event => {
    event.preventDefault(); if (!requireSignIn()) return;
    const issues = companyErrors(details, data.companies, company?.id); setErrors(issues); setError("");
    const field = Object.keys(issues)[0];
    if (field) { (event.currentTarget.querySelector(`#company-${field}`) as HTMLElement | null)?.focus(); return; }
    if (saving) return;
    if (hasBranches && !branches.length) { setError("Добавь хотя бы один филиал или сними отметку о филиалах."); return; }
    setSaving(true);
    try {
      const value = { ...normalizeCompanyDetails(details), branches: hasBranches ? branches : [],
        ...(logo !== company?.logo ? { logo } : {}) };
      await mutate(company ? `/api/companies/${company.id}` : "/api/companies", company ? "PATCH" : "POST",
        company ? { version: company.version, company: value } : value);
      onSaved(company ? "Профиль сохранён. Изменения доступны на странице компании." : "Компания зарегистрирована. Теперь можно создать первую вакансию.");
    } catch (error) { setError((error as Error).message); }
    finally { setSaving(false); }
  }}><fieldset disabled={saving} className="space-y-6 disabled:opacity-70">
    <CompanyFields value={details} onChange={(key, value) => { setDetails(current => ({ ...current, [key]: value })); setErrors(current => ({ ...current, [key]: undefined })); onSaved(""); }} errors={errors} />
    <CompanyBranches city={details.city} branches={branches} enabled={hasBranches} usedIds={usedBranches} onEnabledChange={value => { setHasBranches(value); onSaved(""); }} onChange={value => { setBranches(value); onSaved(""); setError(""); }} />
    <div className="flex flex-wrap items-center gap-5"><CompanyMark company={{ ...details, id: company?.id || "new", logo, verified: false, blocked: false }} /><div className="min-w-0"><Field label="Логотип компании (необязательно)"><input className="field" type="file" accept="image/png,image/jpeg,image/webp" onChange={async event => { const file = event.target.files?.[0]; if (!file) return; try { setLogo(await readAttachment(file, "avatar")); setError(""); onSaved(""); } catch (error) { setError((error as Error).message); } event.target.value = ""; }} /></Field><p className="mt-2 text-xs text-muted">PNG, JPEG, WebP · до 512 КБ</p>{logo && <button type="button" className="mt-2 text-sm underline" onClick={() => setLogo("")}>Удалить логотип</button>}</div></div>
    {company?.blocked && <Notice error>Компания скрыта модератором. Изменение профиля не снимает ограничение на публикацию вакансий.</Notice>}
    <Notice error>{error}</Notice><div className="flex flex-wrap gap-3"><button className="btn btn-primary">{saving ? "Сохраняем…" : company ? "Сохранить профиль" : "Зарегистрировать компанию"}</button><button type="button" className="btn btn-light" onClick={() => { if (onCancel) { onCancel(); return; } setDetails(initial); setLogo(company?.logo || ""); setBranches(company?.branches || []); setHasBranches(Boolean(company?.branches?.length)); setErrors({}); setError(""); onSaved(""); }}>{company ? "Отмена" : "Отменить изменения"}</button></div>
  </fieldset></form></Panel>;
}

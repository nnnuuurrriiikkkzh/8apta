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
import { canManageCompany, requireCompanyPermission, companyErrors, CompanyRegistrationError, createEmployerCompany, emptyCompanyDetails, employerCompany, employerId, normalizeCompanyDetails, type CompanyErrors } from "@/lib/employer-company";
import { audit, notify, type Company } from "@/lib/platform";
import { CompanyFields } from "./company-fields";
import { CompanyBranches } from "./company-branches";
import { companyJob, saveCompanyBranches } from "@/lib/company-branches";
import { usePlatform } from "./store";
import { Empty, Field, Heading, Notice, Panel } from "./ui";

export function CompanyProfile({ createNew = false }: { createNew?: boolean }) {
  const { data , actorId}=usePlatform();
  const { role } = useDemoSession();
  const company = createNew ? undefined : employerCompany(data,actorId);
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(false);
  if ((!company && role !== "employer") || (company && !canManageCompany(data,"profile",actorId))) return <Empty title="Недостаточно прав" text="Создать компанию может работодатель, а изменить её профиль — владелец или администратор компании." href="/dashboard/employer" label="В кабинет" />;
  return <>
    <Heading
      title={company ? editing ? "Редактирование компании" : "Компания" : createNew ? "Добавить компанию" : "Регистрация компании"}
      text={company ? editing ? "Измени сведения, контакты и филиалы компании. Сохрани изменения, когда всё будет готово." : "Описание и сведения о твоей компании." : "Опиши, чем занимается ваша команда. Эти сведения будут доступны кандидатам."}
      action={company && !editing && <div className="flex flex-wrap gap-3"><Link href={companyHref(company.id)} className="btn btn-light">Открыть страницу ↗</Link><button type="button" className="btn btn-primary" onClick={() => { setNotice(""); setEditing(true); }}>Редактировать</button></div>}
    />
    <Notice>{notice}</Notice>
    {!company && !createNew && <p className="mb-6 rounded-xl bg-[#edf3e3] p-4 text-sm leading-6"><span className="mb-2 block font-semibold">Шаг 2 из 2 · Регистрация компании</span>Аккаунт работодателя уже создан. Теперь расскажи о компании — после сохранения профиля можно будет создавать вакансии. Если заполнишь позже, вернись в раздел «Компания».</p>}
    {company && !editing ? <CompanyDescription company={company} /> : <CompanyProfileForm
      key={company?.id || data.users.find(user => user.id === "hr")?.email || "new"}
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
  const { data, update , actorId}=usePlatform();
  const requireSignIn = useRequireSignIn();
  const initial = company || emptyCompanyDetails(data.users.find(user => user.id === "hr")?.email);
  const [details, setDetails] = useState(initial);
  const [logo, setLogo] = useState(company?.logo || "");
  const [branches, setBranches] = useState(company?.branches || []);
  const [hasBranches, setHasBranches] = useState(Boolean(company?.branches?.length));
  const usedBranches = company ? data.jobs.filter(job => companyJob(company, job)).flatMap(job => job.branchId ? [job.branchId] : []) : [];
  const [errors, setErrors] = useState<CompanyErrors>({});
  const [error, setError] = useState("");
  return <Panel><form noValidate className="space-y-6" onSubmit={event => {
    event.preventDefault(); if (!requireSignIn()) return;
    const issues = companyErrors(details, data.companies, company?.id); setErrors(issues); setError("");
    const field = Object.keys(issues)[0];
    if (field) { (event.currentTarget.querySelector(`#company-${field}`) as HTMLElement | null)?.focus(); return; }
    const failure = update(draft => {
      const current = company ? employerCompany(draft,actorId) : undefined;
      if (company && current?.id !== company.id) throw new CompanyRegistrationError("Компания изменилась в другой вкладке. Обнови страницу перед сохранением.");
      if (company) requireCompanyPermission(draft,"profile",actorId,company.id);
      else if (actorId !== employerId(draft)) throw new CompanyRegistrationError("Создать компанию может только работодатель.");
      const latestIssues = companyErrors(details, draft.companies, current?.id);
      if (Object.keys(latestIssues).length) throw new CompanyRegistrationError(Object.values(latestIssues)[0]);
      if (current) {
        const previous = current.name;
        Object.assign(current, normalizeCompanyDetails(details), { logo, verified: false });
        draft.jobs.forEach(job => { if (job.companyId ? job.companyId === current.id : job.company === previous) { job.companyId = current.id; job.company = current.name; job.letter = current.name[0]; } });
      } else { createEmployerCompany(draft, details).logo = logo; }
      const saved = employerCompany(draft,actorId)!;
      if (hasBranches && !branches.length) throw new CompanyRegistrationError("Добавь хотя бы один филиал или сними отметку о филиалах.");
      saveCompanyBranches(draft, saved, hasBranches ? branches : []);
      audit(draft, `${current ? "Обновлён профиль" : "Зарегистрирована компания"}: ${saved.name}`, "Работодатель", saved.id);
      notify(draft, "moderator", current ? "Профиль компании обновлён" : "Новая компания", saved.name, "/moderator/companies");
    });
    setError(failure || ""); if (!failure) onSaved(company ? "Профиль сохранён. Изменения доступны на странице компании." : "Компания зарегистрирована. Теперь можно создать первую вакансию.");
  }}>
    <CompanyFields value={details} onChange={(key, value) => { setDetails(current => ({ ...current, [key]: value })); setErrors(current => ({ ...current, [key]: undefined })); onSaved(""); }} errors={errors} />
    <CompanyBranches city={details.city} branches={branches} enabled={hasBranches} usedIds={usedBranches} onEnabledChange={value => { setHasBranches(value); onSaved(""); }} onChange={value => { setBranches(value); onSaved(""); setError(""); }} />
    <div className="flex flex-wrap items-center gap-5"><CompanyMark company={{ ...details, id: company?.id || "new", logo, verified: false, blocked: false }} /><div className="min-w-0"><Field label="Логотип компании (необязательно)"><input className="field" type="file" accept="image/png,image/jpeg,image/webp" onChange={async event => { const file = event.target.files?.[0]; if (!file) return; try { setLogo(await readAttachment(file, "avatar")); setError(""); onSaved(""); } catch (error) { setError((error as Error).message); } event.target.value = ""; }} /></Field><p className="mt-2 text-xs text-muted">PNG, JPEG, WebP · до 512 КБ</p>{logo && <button type="button" className="mt-2 text-sm underline" onClick={() => setLogo("")}>Удалить логотип</button>}</div></div>
    {company?.blocked && <Notice error>Компания скрыта модератором. Изменение профиля не снимает ограничение на публикацию вакансий.</Notice>}
    <Notice error>{error}</Notice><div className="flex flex-wrap gap-3"><button className="btn btn-primary">{company ? "Сохранить профиль" : "Зарегистрировать компанию"}</button><button type="button" className="btn btn-light" onClick={() => { if (onCancel) { onCancel(); return; } setDetails(initial); setLogo(company?.logo || ""); setBranches(company?.branches || []); setHasBranches(Boolean(company?.branches?.length)); setErrors({}); setError(""); onSaved(""); }}>{company ? "Отмена" : "Отменить изменения"}</button></div>
  </form></Panel>;
}

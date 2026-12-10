"use client";
import Link from "next/link";
import { employerCompany, employerCanPost, ownsJob } from "@/lib/employer-company";
import { CompanyRequired } from "./company-required";
import { useRequireSignIn } from "@/components/auth/require-sign-in";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { type Vacancy } from "@/lib/platform";
import { usePlatform } from "./store";
import { Field, Heading, Notice, Panel } from "./ui";

export function JobEditor({ job, onSaved, onCancel }: { job?: Vacancy; onSaved?: () => void; onCancel?: () => void }) {
  const { data, mutate, ready, actorId }=usePlatform();const router=useRouter();const [error,setError]=useState("");const company=employerCompany(data,actorId);const requireSignIn=useRequireSignIn();
  const legacyLocation = Boolean(job && !job.branchId && !job.locationType && job.city !== company?.city);
  const [location, setLocation] = useState(job?.branchId || (legacyLocation ? "legacy" : "headquarters"));
  const branch = company?.branches?.find(item => item.id === location);
  const locationCity = location === "legacy" ? job?.city : branch?.city || company?.city;
  const [saving, setSaving] = useState(false);
  async function save(form: HTMLFormElement, status: "Draft" | "Published"){
    if(saving || !requireSignIn())return;if(!employerCanPost(data,actorId) || (job && !ownsJob(data,job,actorId))){setError("Сначала зарегистрируй свою компанию.");return;}if(!form.reportValidity())return;const f=new FormData(form);const str=(key:string)=>String(f.get(key)||"").trim();const min=Number(f.get("min"));const max=Number(f.get("max"));if(max<min){setError("Верхняя граница зарплаты должна быть не меньше нижней.");return;}
    if(str("title").length<3||str("description").length<20){setError("Укажи название от 3 символов и описание от 20 символов.");return;}
    setError(""); setSaving(true);
    try {
      const value = { companyId: company!.id, title: str("title"), category: str("category"), location: str("location"),
        format: str("format"), employment: str("employment"), experience: str("experience"), min, max,
        tags: str("tags").split(",").map(s => s.trim()).filter(Boolean), description: str("description"),
        tasks: str("tasks").split("\n").map(s => s.trim()).filter(Boolean),
        requirements: str("requirements").split("\n").map(s => s.trim()).filter(Boolean), conditions: str("conditions"), status };
      await mutate(job ? `/api/jobs/${job.id}` : "/api/jobs", job ? "PATCH" : "POST", job ? { version: job.version, job: value } : value);
      if (onSaved) onSaved(); else router.push("/dashboard/employer/jobs");
    } catch (error) { setError((error as Error).message); }
    finally { setSaving(false); }
  }
  if (!ready) return <Panel>Загружаем компанию…</Panel>;
  if(!employerCanPost(data,actorId) || (job && !ownsJob(data,job,actorId)))return <CompanyRequired/>;
  return <>{!onSaved&&<Heading title="Новая вакансия" text="Расскажи о роли и команде. После публикации вакансия сразу появится в каталоге." />}<Panel><form onSubmit={e=>{e.preventDefault();save(e.currentTarget,"Published");}} className="space-y-5"><fieldset disabled={saving} className="space-y-5 disabled:opacity-70"><Field label="Название должности"><input className="field" name="title" required minLength={3} maxLength={120} defaultValue={job?.title} placeholder="Например, Frontend-разработчик" /></Field><div className="grid gap-5 sm:grid-cols-2"><Field label="Направление"><select className="field" name="category" defaultValue={job?.category}>{Array.from(new Set([...data.categories,...(job?[job.category]:[])])).map(c=><option key={c}>{c}</option>)}</select></Field><Field label="Офис или филиал"><select required className="field" name="location" value={location} onChange={event => setLocation(event.target.value)}><option value="headquarters">Основной офис · {company?.city}</option>{company?.branches?.map(item => <option key={item.id} value={item.id}>{item.name} · {item.city}</option>)}{legacyLocation && <option value="legacy">Ранее указанный город · {job?.city}</option>}</select></Field><Field label="Город работы"><input className="field !bg-[#f3f6ee]" name="city" value={locationCity || ""} readOnly /></Field><div className="text-xs leading-6 text-muted">{branch ? <p>{branch.name}: {branch.address}</p> : <p>Город подставляется из выбранного офиса.</p>}<Link href="/dashboard/employer/company" className="underline">Профиль компании и филиалы →</Link></div>{[["Формат работы","format",["В офисе","Удалённо","Гибрид"]],["Занятость","employment",["Полная занятость","Частичная занятость","Стажировка"]],["Опыт","experience",["Без опыта","1–3 года","3–6 лет","Более 6 лет"]]].map(([label,name,options])=><Field key={String(name)} label={String(label)}><select className="field" name={String(name)} defaultValue={job?.[name as "format"|"employment"|"experience"]}>{(options as string[]).map(v=><option key={v}>{v}</option>)}</select></Field>)}</div><div className="grid gap-5 sm:grid-cols-2"><Field label="Зарплата от, ₸"><input className="field" required type="number" min={0} max={100000000} name="min" defaultValue={job?.min||0} /></Field><Field label="Зарплата до, ₸"><input className="field" required type="number" min={0} max={100000000} name="max" defaultValue={job?.max||0} /></Field></div>{[["Описание роли","description",job?.description],["Обязанности (по одной на строку)","tasks",job?.tasks.join("\n")],["Требования (по одному на строку)","requirements",job?.requirements.join("\n")],["Условия работы","conditions",job?.conditions]].map(([label,name,value])=><Field key={name} label={label!}><textarea className="field" required rows={4} maxLength={6000} name={name} defaultValue={value} /></Field>)}<Field label="Навыки через запятую"><input className="field" name="tags" maxLength={500} defaultValue={job?.tags.join(", ")} placeholder="React, TypeScript, Next.js" /></Field>{job?.status==="Published"&&<Notice>Изменения сразу появятся на сайте после сохранения.</Notice>}{job?.moderationLocked && <Notice error>Публикация ограничена модератором. Можно исправить и сохранить черновик.</Notice>}<Notice error>{error}</Notice><div className="flex flex-wrap gap-3"><button type="submit" disabled={job?.moderationLocked} className="btn btn-primary">{saving ? "Сохраняем…" : job?.status==="Published"?"Сохранить изменения":"Опубликовать вакансию"}</button><button type="button" className="btn btn-light" onClick={e=>save(e.currentTarget.form!,"Draft")}>Сохранить черновик</button><button type="button" className="btn btn-light" onClick={()=>onCancel?onCancel():router.push("/dashboard/employer/jobs")}>Отмена</button></div></fieldset></form></Panel></>;
}

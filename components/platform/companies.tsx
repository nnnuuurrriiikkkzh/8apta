"use client";
import { CompanyLink, CompanyText } from "@/components/company-link";

import { useState } from "react";
import { usePlatform } from "./store";

import { CompanyMark } from "@/components/company-mark";
import { Badge, Empty, Field, Heading, Modal, Notice, Panel } from "./ui";

export { Companies } from "./company-directory";

export { CompanyProfile } from "./company-profile";

export function CompanyManagement({admin=false}:{admin?:boolean}) {
 const {data,mutate,ready}=usePlatform(); const [saving,setSaving]=useState(false);const [query,setQuery]=useState("");const [selected,setSelected]=useState<string|null>(null);const [error,setError]=useState("");const company=data.companies.find(c=>c.id===selected);const list=data.companies.filter(c=>c.name.toLowerCase().includes(query.toLowerCase()));
 if (!ready) return <Panel>Загружаем компании…</Panel>;
 return <><Heading title={admin?"Управление компаниями":"Проверка компаний"} text="Проверяй публичные сведения и фиксируй решения по профилям."/><Field label="Название компании"><input className="field mb-5" value={query} onChange={e=>setQuery(e.target.value)}/></Field><div className="space-y-4">{list.map(c=><Panel key={c.id}><div className="flex flex-wrap items-center justify-between gap-4"><div className="flex items-center gap-4"><CompanyMark company={c}/><div><h2 className="font-semibold"><CompanyLink id={c.id} /></h2><p className="mt-1 text-xs text-muted">{c.city} · {c.industry}</p></div></div><Badge tone={c.blocked?"red":c.verified?"green":"amber"}>{c.blocked?"Скрыта":c.verified?"Проверена":"Нужна проверка"}</Badge></div><button className="btn btn-light mt-5" onClick={()=>{setSelected(c.id);setError("");}}>Рассмотреть профиль</button></Panel>)}</div>{!list.length&&<Empty text="Компаний с таким названием не найдено."/>}{company&&<Modal title={<CompanyLink id={company.id} />} onClose={()=>setSelected(null)}><p className="whitespace-pre-line text-sm leading-7 text-muted"><CompanyText text={company.description} /></p><p className="mt-4 break-words text-sm">{company.email} · {company.website}</p><form className="mt-6 space-y-5" onSubmit={async e=>{e.preventDefault(); if(saving)return; const f=new FormData(e.currentTarget);
 setSaving(true);setError("");
 try { await mutate(`/api/companies/${company.id}/moderation`,"POST",{version:company.version,action:String(f.get("action")),reason:String(f.get("reason")).trim()});setSelected(null); }
 catch(error){setError((error as Error).message);}finally{setSaving(false);}}}><Field label="Действие"><select name="action" className="field"><option value="verify">Подтвердить профиль / снять блокировку</option><option value="revise">Вернуть на доработку</option><option value="block">Скрыть компанию и её вакансии</option></select></Field><Field label="Комментарий"><textarea name="reason" required minLength={5} maxLength={1000} rows={3} className="field"/></Field><Notice error>{error}</Notice><button disabled={saving} className="btn btn-primary">{saving ? "Сохраняем…" : "Сохранить решение"}</button></form></Modal>}</>;
}

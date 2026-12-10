"use client";
import { CompanyLink, CompanyText } from "@/components/company-link";
import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { dateLabel, reportStatuses } from "@/lib/platform";
import type { CaseList, ReportCase, ReportDetail } from "@/lib/cases";
import { useRequireSignIn } from "@/components/auth/require-sign-in";
import { useDemoSession } from "@/components/auth/demo-session";
import { usePlatform } from "./store";
import { changeCommunication, useCommunication } from "./communication-store";
import { CaseError, CaseFilters, CasePages } from "./case-ui";
import { Heading, Panel, Badge, Field, Modal, Notice, Empty } from "./ui";

export function ReportButton({ type, target, targetId }: { type: "job" | "company"; target: string; targetId: string }) {
  const requireSignIn = useRequireSignIn(), { signedIn } = useDemoSession();
  const [open,setOpen] = useState(false), [sent,setSent] = useState(false), [error,setError] = useState(""), [saving,setSaving] = useState(false);
  const busy=useRef(false), attempt=useRef({body:"",id:""});
  return <><button className="text-xs text-muted underline" onClick={() => { if(requireSignIn()) setOpen(true); }}>Пожаловаться</button>{sent && <Notice>Жалоба отправлена. <Link href="/support?tab=reports" className="underline">Мои жалобы</Link></Notice>}{signedIn && open && <Modal title="Сообщить о проблеме" onClose={() => {if(!busy.current)setOpen(false);}}><form className="space-y-5" onSubmit={async e => {
    e.preventDefault(); if(busy.current || !requireSignIn())return;
    const form=new FormData(e.currentTarget), body={type,targetId,reason:String(form.get("reason")),description:String(form.get("description")).trim()}, fingerprint=JSON.stringify(body);
    if(attempt.current.body!==fingerprint)attempt.current={body:fingerprint,id:crypto.randomUUID()};
    busy.current=true;setSaving(true);setError("");
    try {await changeCommunication("/api/reports","POST",{...body,clientId:attempt.current.id});setOpen(false);setSent(true);attempt.current={body:"",id:""};}catch(err){setError((err as Error).message);}finally{busy.current=false;setSaving(false);}
  }}><p className="break-words text-sm"><CompanyText text={target}/></p><Field label="Причина"><select name="reason" className="field">{["Подозрение на мошенничество","Недостоверная информация","Дискриминация","Спам","Другое"].map(r=><option key={r}>{r}</option>)}</select></Field><Field label="Описание проблемы"><textarea name="description" required minLength={10} maxLength={2000} rows={4} className="field"/></Field><Notice error>{error}</Notice><button disabled={saving} className="btn btn-primary">{saving?"Отправка…":"Отправить жалобу"}</button></form></Modal>}</>;
}
export function Reports({admin=false}:{admin?:boolean}) {return <ReportList queue base={admin?"/admin/reports":"/moderator/reports"}/>;}
export function MyReports(){return <ReportList base="/support?tab=reports"/>;}
function ReportList({queue=false,base}:{queue?:boolean;base:string}) {
  const router=useRouter(), params=useSearchParams();
  const [q,setQ]=useState(""),[status,setStatus]=useState(""),[page,setPage]=useState(1);
  const remote=useCommunication<CaseList<ReportCase>>(`/api/reports?${new URLSearchParams({scope:queue?"queue":"mine",q,status,page:String(page)})}`);
  return <><Heading title={queue?"Жалобы пользователей":"Мои жалобы"} text={queue?"Рассмотрите обращение и сохраните решение. История доступна автору жалобы.":"Статусы и решения по отправленным вами жалобам."}/><CaseFilters status={status} statuses={reportStatuses} search={v=>{setQ(v);setPage(1);}} changeStatus={v=>{setStatus(v);setPage(1);}}/><CaseError error={remote.error} retry={remote.refresh}/>{!remote.ready&&<p role="status">Загрузка жалоб…</p>}{remote.data&&<><p className="mb-4 text-sm text-muted">Жалоб: {remote.data.total}</p><div className="space-y-4">{remote.data.items.map(r=><Panel key={r.id}><div className="flex flex-wrap justify-between gap-3"><div className="min-w-0"><p className="text-xs text-muted">{dateLabel(r.createdAt)} · {r.type==="job"?"Вакансия":"Компания"}</p><h2 className="mt-2 break-words text-lg font-semibold">{r.type==="company"?<CompanyLink id={r.targetId} name={r.target}/>:<CompanyText text={r.target}/>}</h2><p className="mt-2 text-sm text-muted">{r.reason}</p></div><div className="flex flex-wrap gap-2"><Badge>{reportStatuses[r.status]}</Badge>{r.escalated&&<Badge tone="amber">Передана администратору</Badge>}</div></div><button className="btn btn-light mt-4" onClick={()=>router.replace(`${base}${base.includes("?")?"&":"?"}report=${r.id}`,{scroll:false})}>Открыть жалобу</button></Panel>)}</div>{!remote.data.items.length&&<Empty text="Жалоб не найдено. Измените фильтры или отправьте жалобу со страницы компании или вакансии."/>}<CasePages page={remote.data.page} pages={remote.data.pages} change={setPage}/></>}{params.get("report")&&<ReportDialog key={params.get("report")} id={params.get("report")!} queue={queue} close={()=>router.replace(base,{scroll:false})}/>}</>;
}
function ReportDialog({id,queue,close}:{id:string;queue:boolean;close:()=>void}) {
  const remote=useCommunication<ReportDetail>(`/api/reports/${id}`),[busy,setBusy]=useState(false);
  const item=remote.data?.item;
  return <Modal title="Жалоба" onClose={()=>{if(!busy)close();}}><CaseError error={remote.error} retry={remote.refresh}/>{!remote.ready&&<p role="status">Загрузка…</p>}{item&&<><h2 className="break-words font-semibold">{item.target}</h2><p className="mt-2 text-sm">{item.reason}</p><div className="my-3"><Badge>{reportStatuses[item.status]}</Badge></div>{item.reporter&&queue&&<p className="break-all text-sm text-muted">Автор: {item.reporter.name} · {item.reporter.email}</p>}<p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6">{item.description}</p><Link href={item.type==="job"?`/jobs/${item.targetId}`:`/companies/${item.targetId}`} className="mt-3 inline-block text-sm underline">Открыть материал ↗</Link>{queue&&remote.data?.canReview?<Decision item={item} busyChange={setBusy} done={close}/>:<p className="mt-5 text-sm text-muted">{item.escalated&&item.status==="InReview"?"Жалобу рассматривает администратор.":item.decision||"Жалоба ожидает рассмотрения."}</p>}<h3 className="mt-6 font-semibold">История рассмотрения</h3>{item.events.length?item.events.map(event=><div key={event.id} className="mt-3 border-t border-line pt-3 text-sm"><p className="text-muted">{dateLabel(event.createdAt)} · {reportStatuses[event.newStatus]}</p><p className="mt-2 whitespace-pre-wrap break-words">{event.decision}</p>{event.hidden&&<p className="mt-2">Материал скрыт</p>}{event.warned&&<p>Работодателю отправлено предупреждение</p>}{event.escalated&&<p>Передана администратору</p>}</div>):<p className="mt-3 text-sm text-muted">Решений пока нет.</p>}</>}</Modal>;
}
function Decision({item,busyChange,done}:{item:ReportDetail["item"];busyChange:(v:boolean)=>void;done:()=>void}) {
  const {role}=useDemoSession(),{refresh}=usePlatform();
  const [snapshot]=useState(()=>({version:item.version,targetVersion:item.targetVersion}));
  const [status,setStatus]=useState("InReview"),[escalate,setEscalate]=useState(false),[error,setError]=useState(""),[saving,setSaving]=useState(false); const busy=useRef(false);
  return <form className="mt-6 space-y-4" onSubmit={async e=>{
    e.preventDefault();if(busy.current)return;const form=new FormData(e.currentTarget);busy.current=true;setSaving(true);busyChange(true);setError("");
    try{await changeCommunication(`/api/reports/${item.id}`,"PATCH",{...snapshot,status,decision:String(form.get("decision")).trim(),hide:!escalate&&status==="Resolved"&&form.get("hide")==="on",warn:!escalate&&status==="Resolved"&&form.get("warn")==="on",escalate});void refresh();done();}catch(err){setError((err as Error).message);}finally{busy.current=false;setSaving(false);busyChange(false);}
  }}><Field label="Решение"><select className="field" value={status} disabled={escalate||saving} onChange={e=>setStatus(e.target.value)}><option value="InReview">В работе</option><option value="Resolved">Решена</option><option value="Rejected">Отклонена</option></select></Field><Field label="Комментарий к решению"><textarea className="field" name="decision" required minLength={5} maxLength={2000} rows={4}/></Field>{status==="Resolved"&&!escalate&&<><label className="flex gap-2 text-sm"><input name="hide" type="checkbox"/>Скрыть материал из каталога</label><label className="flex gap-2 text-sm"><input name="warn" type="checkbox"/>Предупредить работодателя</label></>}{role==="moderator"&&<label className="flex gap-2 text-sm"><input type="checkbox" checked={escalate} disabled={saving} onChange={e=>{setEscalate(e.target.checked);if(e.target.checked)setStatus("InReview");}}/>Передать администратору</label>}<Notice error>{error}</Notice><button disabled={saving} className="btn btn-primary">{saving?"Сохранение…":"Сохранить решение"}</button></form>;
}

export function History({ accessHistory }: { accessHistory?: React.ReactNode }) {
  const {data}=usePlatform();const [query,setQuery]=useState(""); const list=data.history.filter(h=>`${h.action} ${h.actor}`.toLowerCase().includes(query.toLowerCase()));
  return <><Heading title="Журнал действий" text="Изменения доступа, компаний и вакансий сохраняются на сервере. Другие события пока хранятся в этом браузере." />{accessHistory}<Field label="Поиск по журналу"><input className="field mb-5" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Действие или роль" /></Field><div className="space-y-3">{list.map(h=><Panel key={h.id}><p className="text-xs text-muted">{dateLabel(h.date)} · {h.actor}</p><p className="mt-2 break-words text-sm leading-6"><CompanyText text={h.action} /></p></Panel>)}</div>{!list.length&&<Empty text="События появятся после публикации вакансии, изменения статуса или решения модератора." />}</>;
}

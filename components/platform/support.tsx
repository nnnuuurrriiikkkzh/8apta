"use client";
import { CompanyText } from "@/components/company-link";
import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useDemoSession } from "@/components/auth/demo-session";
import { dateLabel } from "@/lib/platform";
import { supportCategories, supportStatuses } from "@/lib/support";
import type { CaseList, Ticket, TicketDetail } from "@/lib/cases";
import { changeCommunication, useCommunication } from "./communication-store";
import { MyReports } from "./reports";
import { CaseError, CaseFilters, CasePages } from "./case-ui";
import { Badge, Empty, Field, Heading, Modal, Notice, Panel } from "./ui";

export function Support({ admin = false }: { admin?: boolean }) {
  const { role } = useDemoSession(), params = useSearchParams(), router = useRouter();
  const [creating, setCreating] = useState(false), [q, setQ] = useState(""), [status, setStatus] = useState(""), [page, setPage] = useState(1);
  const reports = !admin && params.get("tab") === "reports";
  const remote = useCommunication<CaseList<Ticket>>(reports ? "" : `/api/support?${new URLSearchParams({ scope: admin ? "queue" : "mine", q, status, page: String(page) })}`);
  const base = admin ? "/admin/support" : "/support";
  if (admin && role !== "admin") return <Empty title="Раздел для администратора" text="Свои обращения доступны в службе поддержки." href="/support" label="Мои обращения" />;
  return <>
    {!admin && <nav aria-label="Обращения" className="mb-6 flex flex-wrap gap-3"><Link href="/support" className={`btn ${!reports ? "btn-primary" : "btn-light"}`}>Поддержка</Link><Link href="/support?tab=reports" className={`btn ${reports ? "btn-primary" : "btn-light"}`}>Мои жалобы</Link></nav>}
    {reports ? <MyReports /> : <><Heading title={admin ? "Обращения в поддержку" : "Служба поддержки"} text={admin ? "Общая очередь обращений, ответы и история решений." : "Опишите вопрос. Ответ и история сохранятся в вашем аккаунте."} action={!admin && <button className="btn btn-primary" onClick={() => setCreating(true)}>+ Новое обращение</button>} />
      {!admin && <Panel className="mb-6"><h2 className="mb-4 text-lg font-semibold">Быстрые ответы</h2>{[
        ["Как добавить резюме?", "Откройте «Мои резюме» и нажмите «Создать резюме». Можно сохранить несколько вариантов для разных вакансий."],
        ["Почему не загружается файл?", "Для резюме подходит PDF до 1 МБ. Для фото и логотипа — PNG, JPEG или WebP до 512 КБ."],
        ["Где посмотреть ответ работодателя?", "Статус виден в «Моих откликах», переписка — в «Сообщениях». Важные изменения приходят в уведомления."],
      ].map(([question, answer]) => <details key={question} className="border-t border-line py-3"><summary className="cursor-pointer text-sm font-medium">{question}</summary><p className="mt-3 text-sm leading-6 text-muted">{answer}</p></details>)}</Panel>}
      <CaseFilters status={status} statuses={supportStatuses} search={value => { setQ(value); setPage(1); }} changeStatus={value => { setStatus(value); setPage(1); }} />
      <CaseError error={remote.error} retry={remote.refresh} />{!remote.ready && <p role="status">Загрузка обращений…</p>}
      {remote.data && <><p className="mb-4 text-sm text-muted">Обращений: {remote.data.total}</p><div className="space-y-4">{remote.data.items.map(item => <Panel key={item.id}><div className="flex flex-wrap justify-between gap-3"><div className="min-w-0"><p className="text-xs text-muted">{item.category} · {dateLabel(item.updatedAt)}</p><h2 className="mt-2 break-words text-lg font-semibold"><CompanyText text={item.subject} /></h2>{admin && <p className="mt-2 break-all text-sm text-muted">{item.owner.name} · {item.owner.email}</p>}</div><Badge tone={item.status === "Resolved" ? "green" : "neutral"}>{supportStatuses[item.status]}</Badge></div><button className="btn btn-light mt-4" onClick={() => router.replace(`${base}?ticket=${item.id}`, { scroll: false })}>Открыть обращение</button></Panel>)}</div>{!remote.data.items.length && <Empty title="Обращений не найдено" text="Создайте обращение или измените выбранные фильтры." />}<CasePages page={remote.data.page} pages={remote.data.pages} change={setPage} /></>}
      {creating && <NewTicket close={() => setCreating(false)} created={id => { setCreating(false); router.replace(`${base}?ticket=${id}`, { scroll: false }); }} />}
      {params.get("ticket") && <TicketDialog key={params.get("ticket")} id={params.get("ticket")!} close={() => router.replace(base, { scroll: false })} />}
    </>}
  </>;
}
function NewTicket({ close, created }: { close: () => void; created: (id: string) => void }) {
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const pending = useRef(false), attempt = useRef({ body: "", id: "" });
  return <Modal title="Новое обращение" onClose={() => { if (!pending.current) close(); }}><form className="space-y-5" onSubmit={async e => {
    e.preventDefault(); if (pending.current) return;
    const form = new FormData(e.currentTarget), fields = { subject: String(form.get("subject")).trim(), category: String(form.get("category")), text: String(form.get("text")).trim() }, body = JSON.stringify(fields);
    if (attempt.current.body !== body) attempt.current = { body, id: crypto.randomUUID() };
    pending.current = true; setBusy(true); setError("");
    try { const result = await changeCommunication("/api/support", "POST", { ...fields, clientId: attempt.current.id }); created(result.id); }
    catch (error) { setError((error as Error).message); } finally { pending.current = false; setBusy(false); }
  }}><Field label="Тема"><input className="field" name="subject" required minLength={3} maxLength={120} disabled={busy} /></Field><Field label="Категория"><select className="field" name="category" disabled={busy}>{supportCategories.map(item => <option key={item}>{item}</option>)}</select></Field><Field label="Описание проблемы"><textarea className="field" name="text" required minLength={10} maxLength={4000} rows={5} disabled={busy} /></Field><Notice error>{error}</Notice><button className="btn btn-primary" disabled={busy}>{busy ? "Отправка…" : "Отправить обращение"}</button></form></Modal>;
}
function TicketDialog({ id, close }: { id: string; close: () => void }) {
  const [before, setBefore] = useState<number>(), [reply, setReply] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const remote = useCommunication<TicketDetail>(`/api/support/${id}${before ? `?before=${before}` : ""}`);
  const pending = useRef(false), attempt = useRef({ text: "", id: "" });
  const ticket = remote.data?.item;
  async function status(next: string) {
    if (!ticket || pending.current) return; pending.current = true; setBusy(true); setError("");
    try { await changeCommunication(`/api/support/${id}`, "PATCH", { version: ticket.version, status: next }); }
    catch (error) { setError((error as Error).message); } finally { pending.current = false; setBusy(false); }
  }
  return <Modal title={ticket ? <CompanyText text={ticket.subject} /> : "Обращение"} onClose={() => { if (!pending.current) close(); }}>
    <CaseError error={remote.error} retry={remote.refresh} />{!remote.ready && <p role="status">Загрузка переписки…</p>}
    {remote.data && ticket && <><div className="mb-4 flex flex-wrap gap-3"><Badge>{supportStatuses[ticket.status]}</Badge><span className="text-xs text-muted">{ticket.category}</span></div>
      <div className="mb-3 flex gap-4 text-xs">{remote.data.hasOlder && <button className="underline" onClick={() => setBefore(remote.data!.messages[0].sequence)}>Предыдущие сообщения</button>}{before && <button className="underline" onClick={() => setBefore(undefined)}>К новым сообщениям</button>}</div>
      <div role="log" aria-label="Переписка с поддержкой" className="max-h-80 space-y-3 overflow-y-auto rounded-xl border border-line bg-white p-4">{remote.data.messages.map(message => <div key={message.id} className={`rounded-xl p-4 ${message.side === "support" ? "bg-[#edf3e3]" : "bg-paper"}`}><p className="text-xs font-semibold">{message.side === "support" ? "Служба поддержки" : message.sender.name}</p><p className={`mt-2 whitespace-pre-wrap text-sm leading-6 [overflow-wrap:anywhere] ${message.kind === "status" ? "italic" : ""}`}><CompanyText text={message.text} /></p><p className="mt-2 text-[10px] text-muted">{new Date(message.createdAt).toLocaleString("ru-RU")}</p></div>)}</div>
      {remote.data.canManage && <div className="mt-5"><Field label="Изменить статус"><select className="field" value={ticket.status} disabled={busy} onChange={e => void status(e.target.value)}>{Object.entries(supportStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field></div>}
      <Notice error>{error}</Notice>
      {ticket.status === "Resolved" ? <div className="mt-5"><p className="text-sm text-muted">Обращение решено. Если вопрос остался, его можно открыть снова.</p><button disabled={busy} className="btn btn-light mt-4" onClick={() => void status("Open")}>Открыть снова</button></div> : <form className="mt-5 space-y-4" onSubmit={async e => {
        e.preventDefault(); if (pending.current || !reply.trim()) return;
        const text = reply.trim(); if (attempt.current.text !== text) attempt.current = { text, id: crypto.randomUUID() };
        pending.current = true; setBusy(true); setError("");
        try { await changeCommunication(`/api/support/${id}/messages`, "POST", { text, clientId: attempt.current.id }); setReply(""); attempt.current = { text: "", id: "" }; setBefore(undefined); }
        catch (error) { setError((error as Error).message); } finally { pending.current = false; setBusy(false); }
      }}><Field label={remote.data.canManage ? "Ответ пользователю" : "Сообщение поддержке"}><textarea className="field" required maxLength={4000} rows={3} value={reply} disabled={busy} onChange={e => setReply(e.target.value)} /></Field><button disabled={busy || !reply.trim()} className="btn btn-primary">{busy ? "Отправка…" : "Отправить ответ"}</button></form>}
    </>}
  </Modal>;
}

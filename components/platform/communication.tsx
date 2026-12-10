"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useDemoSession } from "@/components/auth/demo-session";
import { CompanyLink, CompanyText } from "@/components/company-link";
import { employerCompany } from "@/lib/employer-company";
import { dateLabel } from "@/lib/platform";
import type { Conversations, MessagesPage, NotificationsPage } from "@/lib/communication";
import { usePlatform } from "./store";
import { useCommunication, changeCommunication } from "./communication-store";
import { Badge, Empty, Field, Heading, Notice, Panel } from "./ui";

function Pages({ page, pages, change }: { page: number; pages: number; change: (page: number) => void }) {
  return <nav aria-label="Страницы" className="mt-4 flex flex-wrap items-center gap-3 text-sm"><button className="btn btn-light" disabled={page <= 1} onClick={() => change(page - 1)}>Назад</button><span>{page} / {pages}</span><button className="btn btn-light" disabled={page >= pages} onClick={() => change(page + 1)}>Далее</button></nav>;
}
export function Messages({ companyView = false }: { companyView?: boolean }) {
  const { role } = useDemoSession(), params = useSearchParams(), router = useRouter();
  const { data, actorId } = usePlatform();
  const view = companyView || role === "employer" || params.get("view") === "employer" ? "employer" : "seeker";
  const company = employerCompany(data, actorId);
  const [draft, setDraft] = useState(""), [q, setQ] = useState(""), [page, setPage] = useState(1);
  const query = new URLSearchParams({ view, q, page: String(page), ...(view === "employer" && company ? { companyId: company.id } : {}) });
  const remote = useCommunication<Conversations>(`/api/conversations?${query}`);
  const selected = params.get("application") || remote.data?.items[0]?.id;
  const base = companyView ? "/dashboard/employer/messages" : "/messages";
  return <><Heading title="Сообщения" text="Переписка по откликам. Новые сообщения появляются автоматически." action={<Link className="btn btn-light" href={view === "employer" ? "/dashboard/employer/applications" : "/dashboard/seeker/applications"}>К откликам</Link>} />
    <Notice error>{remote.error && <>{remote.error} <button className="underline" onClick={() => void remote.refresh()}>Повторить</button></>}</Notice>
    {!remote.ready && <p role="status">Загрузка диалогов…</p>}
    {remote.data && <div className="grid min-w-0 overflow-hidden rounded-2xl border border-line bg-white xl:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="min-w-0 border-b border-line p-4 xl:border-r xl:border-b-0"><form onSubmit={e => { e.preventDefault(); setQ(draft.trim()); setPage(1); }}><Field label="Поиск диалога"><input className="field" value={draft} maxLength={100} onChange={e => setDraft(e.target.value)} placeholder="Имя, компания или вакансия" /></Field><button className="btn btn-light mt-3 w-full">Найти</button></form>
        <nav className="mt-4 max-h-72 space-y-2 overflow-y-auto xl:max-h-[560px]" aria-label="Диалоги">{remote.data.items.map(item => <div key={item.id} className={`rounded-xl p-3 ${selected === item.id ? "bg-[#edf3e3]" : "bg-paper"}`}><div className="flex justify-between gap-2 text-sm font-semibold"><span className="min-w-0 break-words">{item.side === "employer" ? item.candidateName : <CompanyLink id={item.companyId} name={item.companyName} />}</span>{!!item.unread && <Badge tone="green">{item.unread}</Badge>}</div><button type="button" aria-pressed={selected === item.id} aria-label={`Открыть диалог: ${item.jobTitle}`} className="mt-2 w-full text-left" onClick={() => router.replace(`${base}?application=${item.id}&view=${view}`, { scroll: false })}><span className="block break-words text-xs text-muted">{item.jobTitle}</span>{item.status === "Withdrawn" && <span className="mt-1 block text-xs text-muted">Отклик отозван · только чтение</span>}<span className="mt-2 block text-xs underline">Открыть переписку →</span></button></div>)}</nav>
        {!remote.data.items.length && <p className="mt-5 text-sm text-muted">Диалоги не найдены. Переписка доступна после отклика на вакансию.</p>}<Pages page={remote.data.page} pages={remote.data.pages} change={setPage} />
      </aside><section className="min-w-0">{selected ? <Conversation key={selected} id={selected} companyId={view === "employer" ? company?.id : undefined} /> : <div className="p-5"><Empty title="Пока нет диалогов" text={view === "employer" ? "Когда кандидат откликнется, здесь можно будет обсудить вакансию." : "Откликнитесь на вакансию, чтобы написать работодателю."} /></div>}</section>
    </div>}
  </>;
}
function Conversation({ id, companyId }: { id: string; companyId?: string }) {
  const [before, setBefore] = useState<number>(), [text, setText] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const remote = useCommunication<MessagesPage>(`/api/conversations/${encodeURIComponent(id)}${before ? `?before=${before}` : ""}`);
  const attempt = useRef<{ text: string; clientId: string } | null>(null), sending = useRef(false), reading = useRef(false), bottom = useRef<HTMLDivElement>(null);
  const latest = remote.data?.items.at(-1)?.sequence || 0, myRead = remote.data?.myRead || 0;
  useEffect(() => {
    if (!latest || latest <= myRead || reading.current || document.hidden || (companyId && remote.data?.thread.companyId !== companyId)) return;
    let alive = true; reading.current = true;
    void changeCommunication(`/api/conversations/${id}/read`, "POST", { through: latest })
      .catch(error => { if (alive) setError(error.message); }).finally(() => { reading.current = false; });
    return () => { alive = false; };
  }, [id, latest, myRead, remote.data, companyId]);
  useEffect(() => { if (!before) bottom.current?.scrollIntoView({ block: "nearest" }); }, [latest, before]);
  if (companyId && remote.data && remote.data.thread.companyId !== companyId) return <div className="p-5"><Empty title="Выберите диалог компании" text="Открытая переписка относится к другой компании. Выберите отклик из списка или переключите компанию." /></div>;
  return <>
    <Notice error>{remote.error && <>{remote.error} <button className="underline" onClick={() => void remote.refresh()}>Повторить</button></>}</Notice>
    {!remote.ready && <p role="status" className="p-5">Загрузка переписки…</p>}
    {remote.data && <><header className="border-b border-line p-5"><h2 className="break-words font-semibold">{remote.data.thread.side === "employer" ? remote.data.thread.candidateName : <CompanyLink id={remote.data.thread.companyId} name={remote.data.thread.companyName} />}</h2><p className="mt-1 break-words text-xs text-muted">{remote.data.thread.jobTitle}</p></header>
      <div className="flex flex-wrap gap-3 px-5 pt-3 text-xs">{remote.data.hasOlder && <button className="underline" onClick={() => setBefore(remote.data!.items[0].sequence)}>Предыдущие сообщения</button>}{before && <button className="underline" onClick={() => setBefore(undefined)}>К новым сообщениям</button>}</div>
      <div className="flex h-[360px] flex-col gap-4 overflow-y-auto p-5" aria-label="История сообщений" role="log">{remote.data.items.map(message => <div key={message.id} className={`max-w-[90%] rounded-2xl px-4 py-3 ${message.mine ? "self-end bg-ink text-white" : "self-start bg-[#eff3e8]"}`}><p className="mb-1 break-words text-xs font-semibold">{message.senderName}{message.side === "employer" ? " · Компания" : ""}</p><p className="whitespace-pre-wrap text-sm leading-6 [overflow-wrap:anywhere]"><CompanyText text={message.text} /></p><p className="mt-2 text-[10px] opacity-70">{dateLabel(message.createdAt)} · {new Date(message.createdAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}{message.mine ? message.read ? " · Прочитано" : " · Отправлено" : ""}</p></div>)}{!remote.data.items.length && <p className="my-auto text-center text-sm text-muted">Задайте вопрос о вакансии или предложите время встречи.</p>}<div ref={bottom} /></div>
      <form className="border-t border-line p-4" onSubmit={async e => {
        e.preventDefault(); if (sending.current || !text.trim()) return;
        const value = text.trim(); if (!attempt.current || attempt.current.text !== value) attempt.current = { text: value, clientId: crypto.randomUUID() };
        sending.current = true; setBusy(true); setError("");
        try { await changeCommunication(`/api/conversations/${id}/messages`, "POST", attempt.current); setText(""); attempt.current = null; setBefore(undefined); }
        catch (error) { setError((error as Error).message); } finally { sending.current = false; setBusy(false); }
      }}><Field label="Сообщение"><textarea className="field resize-y" rows={3} maxLength={3000} value={text} disabled={busy || !remote.data.thread.canSend} onChange={e => setText(e.target.value)} placeholder="Напишите сообщение…" /></Field><Notice error>{error}</Notice><div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted">{remote.data.thread.canSend ? "До 3000 символов" : "Переписка доступна только для чтения."}</p><button disabled={busy || !text.trim() || !remote.data.thread.canSend} className="btn btn-primary">{busy ? "Отправка…" : "Отправить"}</button></div></form>
    </>}
  </>;
}
export function Notifications() {
  const [unread, setUnread] = useState(false), [page, setPage] = useState(1), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const router = useRouter(), platform = usePlatform();
  const remote = useCommunication<NotificationsPage>(`/api/notifications?page=${page}&unread=${unread}`);
  async function read(body: { id: string } | { through: number }, item?: NotificationsPage["items"][number]) {
    if (busy) return; setBusy(true); setError("");
    try {
      if (item?.companyId) await platform.mutate("/api/account/active-company", "POST", { companyId: item.companyId });
      await changeCommunication("/api/notifications", "PATCH", body);
      if (item) router.push(item.href);
    } catch (error) { setError((error as Error).message); } finally { setBusy(false); }
  }
  return <><Heading title="Уведомления" text="События по откликам, переписке и командам." action={<button className="btn btn-light" disabled={busy || !remote.data?.unread} onClick={() => void read({ through: remote.data!.through })}>Прочитать все</button>} />
    <div className="mb-5 flex flex-wrap justify-between gap-3 text-sm"><label className="flex gap-2"><input type="checkbox" checked={unread} onChange={e => { setUnread(e.target.checked); setPage(1); }} />Только непрочитанные</label><Link className="underline" href="/settings">Настроить уведомления</Link></div>
    <Notice error>{error || remote.error}</Notice>{remote.error && <button className="btn btn-light" onClick={() => void remote.refresh()}>Повторить загрузку</button>}{!remote.ready && <p role="status">Загрузка уведомлений…</p>}
    {remote.data && <><div className="space-y-3">{remote.data.items.map(item => <Panel key={item.id} className={!item.read ? "border-l-4 border-l-[#9fbd62]" : ""}><div className="flex flex-wrap justify-between gap-3"><h2 className="break-words font-semibold"><CompanyText text={item.title} /></h2>{!item.read && <Badge tone="green">Новое</Badge>}</div><p className="mt-3 break-words text-sm leading-6 text-muted"><CompanyText text={item.text} /></p><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted">{dateLabel(item.createdAt)}</p><div className="flex gap-4 text-sm">{!item.read && <button disabled={busy} onClick={() => void read({ id: item.id })} className="underline">Прочитано</button>}<button disabled={busy} onClick={() => void read({ id: item.id }, item)} className="font-semibold">Перейти →</button></div></div></Panel>)}</div>{!remote.data.items.length && <Empty title="Новых событий нет" text="Здесь появятся уведомления о сообщениях, откликах и заявках в команды." />}<Pages page={remote.data.page} pages={remote.data.pages} change={setPage} /></>}
  </>;
}
export function NotificationPreferences() {
  const remote = useCommunication<NotificationsPage>("/api/notifications");
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false);
  return <Panel><h2 className="mb-5 text-xl font-semibold">Уведомления на сайте</h2><Notice error>{error || remote.error}</Notice><Notice>{notice}</Notice>{!remote.data ? <p>Загрузка настроек…</p> : <form key={JSON.stringify(remote.data.preferences)} className="space-y-5" onSubmit={async e => {
    e.preventDefault(); if (busy) return; const form = new FormData(e.currentTarget); setBusy(true); setError(""); setNotice("");
    try { await changeCommunication("/api/notifications/preferences", "PATCH", { messages: form.get("messages") === "on", applications: form.get("applications") === "on" }); setNotice("Настройки сохранены в аккаунте."); }
    catch (error) { setError((error as Error).message); } finally { setBusy(false); }
  }}><label className="flex gap-3 text-sm"><input type="checkbox" name="messages" defaultChecked={remote.data.preferences.messages} disabled={busy} />Уведомления о новых сообщениях</label><label className="flex gap-3 text-sm"><input type="checkbox" name="applications" defaultChecked={remote.data.preferences.applications} disabled={busy} />Уведомления об откликах и их статусах</label><p className="text-xs leading-6 text-muted">Отключение уведомлений не скрывает сообщения и отклики. Решения по заявкам в команды приходят всегда. Email-рассылка пока не подключена.</p><button disabled={busy} className="btn btn-primary">{busy ? "Сохранение…" : "Сохранить настройки"}</button></form>}</Panel>;
}

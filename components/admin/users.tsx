"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { roleLabels, type Role } from "@/lib/platform";
import { Badge, Empty, Field, Heading, Modal, Notice, Panel, Stats } from "@/components/platform/ui";

type User = { id: string; name: string; email: string; emailVerified: boolean; role: Role; blocked: boolean; accessVersion: number; createdAt: string };
type UserList = { users: User[]; total: number; page: number; pages: number; stats: { all: number; blocked: number; employers: number; admins: number } };
type EventList = { total: number; page: number; pages: number; events: {
  id: string; createdAt: string; oldRole: Role; newRole: Role; oldBlocked: boolean; newBlocked: boolean; reason: string;
  actor: { name: string; email: string } | null; target: { name: string; email: string };
}[] };

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, cache: "no-store" });
  if (response.status === 401 || response.status === 403) {
    window.location.replace("/login");
    throw new Error("Доступ изменился. Войдите заново.");
  }
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "Не удалось выполнить запрос.");
  return body;
}

// Private administrator data stays in component memory, never in the shared local store.
function useAdminData<T>(url: string) {
  const [state, setState] = useState<{ url: string; data?: T; error?: string }>({ url: "" });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const data = await request<T>(url, { signal: controller.signal });
        if (!controller.signal.aborted) setState({ url, data });
      } catch (error) {
        if (!controller.signal.aborted) setState({ url, error: error instanceof Error ? error.message : "Не удалось загрузить данные." });
      } finally { pending = false; }
    }
    void refresh();
    const timer = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => { controller.abort(); clearInterval(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, [url, revision]);
  return { data: state.url === url ? state.data : undefined, error: state.url === url ? state.error : undefined, reload: () => setRevision(value => value + 1) };
}

function Pages({ page, pages, change }: { page: number; pages: number; change: (page: number) => void }) {
  return <nav aria-label="Страницы списка" className="mt-5 flex flex-wrap items-center gap-3">
    <button className="btn btn-light" disabled={page <= 1} onClick={() => change(page - 1)}>Назад</button>
    <span className="text-sm">Страница {page} из {pages}</span>
    <button className="btn btn-light" disabled={page >= pages} onClick={() => change(page + 1)}>Далее</button>
  </nav>;
}

export function AdminUserStats() {
  const { data, error, reload } = useAdminData<UserList>("/api/admin/users");
  if (error) return <Notice error>{error} <button className="underline" onClick={reload}>Повторить</button></Notice>;
  return <Stats items={[["Пользователей", data?.stats.all ?? "…"], ["Работодателей", data?.stats.employers ?? "…"], ["Администраторов", data?.stats.admins ?? "…"], ["Заблокировано", data?.stats.blocked ?? "…"]]} />;
}

export function Users() {
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<User | null>(null);
  const [message, setMessage] = useState("");
  const params = new URLSearchParams({ q: query, role, status, page: String(page) });
  const { data, error, reload } = useAdminData<UserList>(`/api/admin/users?${params}`);
  return <>
    <Heading title="Пользователи" text="Управляйте ролями и доступом зарегистрированных пользователей." action={<Link className="btn btn-light" href="/admin/history">Журнал изменений</Link>} />
    {data && <Stats items={[["Всего аккаунтов", data.stats.all], ["Работодателей", data.stats.employers], ["Администраторов", data.stats.admins], ["Заблокировано", data.stats.blocked]]} />}
    <Panel className="mb-5"><form className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={event => { event.preventDefault(); setQuery(draft.trim()); setPage(1); reload(); }}>
      <Field label="Поиск пользователя"><input className="field" maxLength={100} value={draft} onChange={event => setDraft(event.target.value)} placeholder="Имя или email" /></Field>
      <Field label="Роль"><select className="field" value={role} onChange={event => { setRole(event.target.value); setPage(1); }}><option value="">Все роли</option>{Object.entries(roleLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
      <Field label="Состояние"><select className="field" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="all">Все аккаунты</option><option value="active">Активные</option><option value="blocked">Заблокированные</option></select></Field>
      <button className="btn btn-primary">Найти</button>
    </form></Panel>
    <Notice>{message}</Notice>
    <Notice error>{error && <>{error} <button className="underline" onClick={reload}>Повторить</button></>}</Notice>
    {!data && !error && <p role="status">Загрузка пользователей…</p>}
    {data && <><p className="mb-4 text-sm text-muted">Найдено: {data.total}</p><div className="space-y-3">{data.users.map(user => <Panel key={user.id}>
      <div className="flex flex-wrap justify-between gap-4"><div className="min-w-0"><h2 className="break-words font-semibold">{user.name}</h2><p className="mt-2 break-all text-sm text-muted">{user.email}</p><p className="mt-2 text-xs text-muted">Регистрация: {new Date(user.createdAt).toLocaleDateString("ru-RU")} · {user.emailVerified ? "Почта подтверждена" : "Почта не подтверждена"}</p></div><div className="flex flex-wrap items-start gap-2"><Badge>{roleLabels[user.role]}</Badge><Badge tone={user.blocked ? "red" : "green"}>{user.blocked ? "Заблокирован" : "Активен"}</Badge></div></div>
      <button className="btn btn-light mt-4" onClick={() => { setSelected(user); setMessage(""); }}>Управлять доступом</button>
    </Panel>)}</div>{!data.users.length && <Empty title="Пользователи не найдены" text="Измените имя, email или выбранные фильтры." />}<Pages page={data.page} pages={data.pages} change={setPage} /></>}
    {selected && <AccessForm user={selected} close={() => setSelected(null)} saved={() => { setSelected(null); setMessage("Доступ изменён. Пользователю нужно войти заново."); reload(); }} />}
  </>;
}

function AccessForm({ user, close, saved }: { user: User; close: () => void; saved: () => void }) {
  const [role, setRole] = useState(user.role), [blocked, setBlocked] = useState(user.blocked);
  const [reason, setReason] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  return <Modal title={`Доступ: ${user.name}`} onClose={() => { if (!submitting.current) close(); }}><form className="space-y-5" onSubmit={async event => {
    event.preventDefault(); if (submitting.current) return;
    submitting.current = true; setBusy(true); setError("");
    try {
      const result = await request<{ reauthenticate: boolean }>(`/api/admin/users/${encodeURIComponent(user.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role, blocked, reason, accessVersion: user.accessVersion }) });
      if (result.reauthenticate) window.location.replace("/login"); else saved();
    } catch (error) { setError(error instanceof Error ? error.message : "Не удалось сохранить доступ."); }
    finally { submitting.current = false; setBusy(false); }
  }}>
    <p className="break-all text-sm text-muted">{user.email}</p>
    <Field label="Назначить роль"><select className="field" value={role} disabled={busy} onChange={event => setRole(event.target.value as Role)}>{Object.entries(roleLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={blocked} disabled={busy} onChange={event => setBlocked(event.target.checked)} />Заблокировать аккаунт</label>
    <Field label="Основание изменения"><textarea className="field" required minLength={5} maxLength={1000} rows={3} value={reason} disabled={busy} onChange={event => setReason(event.target.value)} /></Field>
    <p className="text-xs leading-6 text-muted">Текущие сеансы пользователя завершатся. После блокировки он не сможет войти. Резюме, компании и вакансии сохранятся.</p>
    <Notice error>{error}</Notice>
    <div className="flex flex-wrap gap-3"><button className="btn btn-primary" disabled={busy || (role === user.role && blocked === user.blocked)}>{busy ? "Сохранение…" : "Подтвердить изменение"}</button><button type="button" className="btn btn-light" disabled={busy} onClick={close}>Отмена</button></div>
  </form></Modal>;
}

export function UserAccessHistory() {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useAdminData<EventList>(`/api/admin/user-events?page=${page}`);
  return <section className="mb-10" aria-labelledby="access-history-title">
    <h2 id="access-history-title" className="mb-4 text-2xl font-semibold">Изменения доступа пользователей</h2>
    <Notice error>{error && <>{error} <button className="underline" onClick={reload}>Повторить</button></>}</Notice>
    {!data && !error && <p role="status">Загрузка журнала…</p>}
    {data && <><div className="space-y-3">{data.events.map(event => <Panel key={event.id}>
      <p className="text-xs text-muted">{new Date(event.createdAt).toLocaleString("ru-RU")}</p>
      <h3 className="mt-2 break-words font-semibold">{event.target.name}</h3><p className="break-all text-sm text-muted">{event.target.email}</p>
      <p className="mt-3 text-sm">{roleLabels[event.oldRole]} → {roleLabels[event.newRole]} · {event.oldBlocked ? "Заблокирован" : "Активен"} → {event.newBlocked ? "Заблокирован" : "Активен"}</p>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm">Причина: {event.reason}</p>
      <p className="mt-3 break-all text-xs text-muted">Автор: {event.actor ? `${event.actor.name} (${event.actor.email})` : "Серверная команда"}</p>
    </Panel>)}</div>{!data.events.length && <p className="text-sm text-muted">Изменений доступа пока нет.</p>}<Pages page={data.page} pages={data.pages} change={setPage} /></>}
  </section>;
}

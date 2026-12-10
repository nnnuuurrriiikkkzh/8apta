"use client";
import { useState } from "react";
import { Field, Notice, Panel } from "./ui";

export function CasePages({ page, pages, change }: { page: number; pages: number; change: (page: number) => void }) {
  return <nav aria-label="Страницы обращений" className="mt-5 flex flex-wrap items-center gap-3 text-sm"><button className="btn btn-light" disabled={page <= 1} onClick={() => change(page - 1)}>Назад</button><span>{page} / {pages}</span><button className="btn btn-light" disabled={page >= pages} onClick={() => change(page + 1)}>Далее</button></nav>;
}
export function CaseFilters({ search, status, statuses, changeStatus }: { search: (q: string) => void; status: string; statuses: Record<string, string>; changeStatus: (status: string) => void }) {
  const [draft, setDraft] = useState("");
  return <Panel className="mb-5"><form className="grid items-end gap-4 sm:grid-cols-3" onSubmit={e => { e.preventDefault(); search(draft.trim()); }}><Field label="Поиск обращений"><input className="field" value={draft} maxLength={100} onChange={e => setDraft(e.target.value)} placeholder="Тема, материал или категория" /></Field><Field label="Статус"><select className="field" value={status} onChange={e => changeStatus(e.target.value)}><option value="">Все статусы</option>{Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field><button className="btn btn-light">Найти</button></form></Panel>;
}
export function CaseError({ error, retry }: { error: string; retry: () => Promise<void> | void }) {
  return <Notice error>{error && <>{error} <button className="underline" onClick={() => void retry()}>Повторить загрузку</button></>}</Notice>;
}

"use client";
import Link from "next/link";
import { useState } from "react";
import { CompanyLink, CompanyText } from "@/components/company-link";
import { employerCompany } from "@/lib/employer-company";
import { applicationStatuses, type ApplicationStatus } from "@/lib/applications";
import { dateLabel, type Response as Application } from "@/lib/platform";
import { usePlatform } from "./store";
import { useRecruiting } from "./recruiting-store";
import { Badge, Empty, Field, Heading, Modal, Notice, Panel, Stats } from "./ui";

export function Applications({ employer = false }: { employer?: boolean }) {
  const { data, actorId } = usePlatform();
  const remote = useRecruiting();
  const [query, setQuery] = useState(""), [status, setStatus] = useState(""), [jobId, setJobId] = useState("");
  const [selected, setSelected] = useState<string | null>(null), [withdraw, setWithdraw] = useState<Application | null>(null);
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false);
  const companyId = employerCompany(data, actorId)?.id;
  const all = remote.data.applications.filter(app => employer ? app.companyId === companyId : app.mine);
  const list = all.filter(app => (!status || app.status === status) && (!jobId || app.jobId === jobId) && `${app.name} ${app.jobTitle} ${app.companyName}`.toLocaleLowerCase("ru").includes(query.trim().toLocaleLowerCase("ru")));
  const candidate = all.find(app => app.id === selected);
  const vacancies = [...new Map(all.map(app => [app.jobId, app.jobTitle || "Вакансия"])).entries()];
  async function changeStatus(app: Application, next: ApplicationStatus) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await remote.mutate(`/api/applications/${app.id}`, "PATCH", { version: app.version, status: next });
      setWithdraw(null); setNotice(next === "Withdrawn" ? "Отклик отозван." : "Статус сохранён и доступен соискателю.");
    } catch(error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }
  return <>
    <Heading title={employer ? "Отклики кандидатов" : "Мои отклики"} text={employer ? "Рассматривайте резюме и сообщайте кандидатам о следующем шаге." : "Твои заявки и ответы работодателей."} action={<button className="btn btn-light" disabled={busy} onClick={() => void remote.refresh()}>Обновить список</button>} />
    <Notice error>{error || remote.error}</Notice><Notice>{notice}</Notice>
    {!remote.ready ? <p role="status">Загружаем отклики…</p> : <>
      <Stats items={[["Всего откликов", all.length], ["Новые", all.filter(a => a.status === "Submitted").length], ["Собеседования", all.filter(a => a.status === "Interview").length], ["Приняты", all.filter(a => a.status === "Accepted").length]]} />
      <Panel className="mb-5"><div className="grid gap-4 md:grid-cols-3">
        <Field label="Поиск"><input className="field" placeholder="Имя, компания или вакансия" value={query} onChange={e => setQuery(e.target.value)} /></Field>
        <Field label="Статус отклика"><select className="field" value={status} onChange={e => setStatus(e.target.value)}><option value="">Все статусы</option>{Object.entries(applicationStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
        <Field label="Вакансия"><select className="field" value={jobId} onChange={e => setJobId(e.target.value)}><option value="">Все вакансии</option>{vacancies.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select></Field>
      </div></Panel>
      <p className="mb-3 text-xs text-muted">Найдено: {list.length}</p>
      <div className="space-y-3">{list.map(app => <Panel key={app.id}>
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0">
          <p className="text-xs text-muted">{dateLabel(app.date)} · {employer ? app.city || "Отклик отозван" : <CompanyLink id={app.companyId} name={app.companyName} />}</p>
          <h2 className="mt-2 break-words text-lg font-semibold">{employer ? app.name : app.jobTitle}</h2>
          {employer && <p className="mt-1 break-words text-sm text-muted">{app.jobTitle}</p>}
        </div><Badge tone={app.status === "Interview" || app.status === "Accepted" ? "green" : "neutral"}>{applicationStatuses[app.status]}</Badge></div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn btn-light" onClick={() => { setSelected(app.id); setError(""); }}>{employer && app.resume ? "Посмотреть резюме" : "Детали отклика"}</button>
          {data.jobs.some(job => job.id === app.jobId && job.status === "Published") && <Link className="btn btn-light" href={`/jobs/${app.jobId}`}>Вакансия</Link>}
          {(!employer || app.status !== "Withdrawn") && <Link className="btn btn-light" href={`${employer ? "/dashboard/employer/messages" : "/messages"}?application=${app.id}`}>Написать сообщение</Link>}
          {!employer && app.status !== "Withdrawn" && <button disabled={busy} className="px-3 py-2 text-sm text-muted underline" onClick={() => { setWithdraw(app); setError(""); }}>Отозвать</button>}
        </div>
      </Panel>)}</div>
      {!list.length && !remote.error && <Empty title={all.length ? "Нет совпадений" : "Пока нет откликов"} text={all.length ? "Измени поисковый запрос или выбранные фильтры." : employer ? "Новые заявки появятся здесь после отклика на вашу вакансию." : "Выбери вакансию и отправь своё резюме."} href={employer ? "/dashboard/employer/jobs" : "/jobs"} label={employer ? "Мои вакансии" : "Найти работу"} />}
    </>}
    {candidate && <Modal title={employer ? candidate.name : "Детали отклика"} onClose={() => { if (!busy) setSelected(null); }}>
      <Badge>{applicationStatuses[candidate.status]}</Badge>
      <p className="mt-4 break-words text-lg font-semibold">{candidate.jobTitle}</p>
      <p className="mt-2 text-sm text-muted"><CompanyLink id={candidate.companyId} name={candidate.companyName} /></p>
      {!candidate.resume ? <p className="mt-5 text-sm leading-6 text-muted">Соискатель отозвал заявку. Доступ к копии резюме закрыт.</p> : <>
        <p className="mt-4 text-xs leading-6 text-muted">Копия резюме на момент отправки отклика. Изменения оригинала сюда не переносятся.</p>
        {[["О кандидате", candidate.summary], ["Опыт", candidate.resume.experience], ["Образование", candidate.education], ["Навыки", candidate.skills.join(", ")], ["Языки", candidate.resume.languages], ["Сопроводительное письмо", candidate.coverLetter || "Не добавлено"]].map(([label, text]) => text && <section key={label} className="mt-5"><h3 className="text-sm font-semibold">{label}</h3><p className="mt-2 whitespace-pre-line break-words text-sm leading-6 text-muted"><CompanyText text={text} /></p></section>)}
        <p className="mt-4 break-words text-sm">{candidate.resume.email}{candidate.resume.phone && ` · ${candidate.resume.phone}`}</p>
        {candidate.resume.portfolio && /^https?:\/\//.test(candidate.resume.portfolio) && <a href={candidate.resume.portfolio} target="_blank" rel="noreferrer" className="mt-3 block text-sm underline">Портфолио ↗</a>}
        {candidate.resume.fileUrl && <a className="btn btn-light mt-4" href={candidate.resume.fileUrl} download={candidate.resume.fileName}>Скачать PDF-резюме</a>}
      </>}
      {employer && <div className="mt-6 border-t border-line pt-5"><Field label="Изменить статус"><select disabled={busy || candidate.status === "Withdrawn"} className="field" value={candidate.status} onChange={e => void changeStatus(candidate, e.target.value as ApplicationStatus)}>{Object.entries(applicationStatuses).filter(([key]) => key !== "Withdrawn" || candidate.status === "Withdrawn").map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field><p className="mt-3 text-xs text-muted">Соискатель увидит новый статус в своём кабинете.</p><Notice error>{error}</Notice></div>}
    </Modal>}
    {withdraw && <Modal title="Отозвать отклик?" onClose={() => { if (!busy) setWithdraw(null); }}><p className="text-sm leading-6 text-muted">Работодатель увидит, что заявка отозвана. Доступ к копии резюме в его кабинете будет закрыт. На открытую вакансию можно откликнуться снова.</p><Notice error>{error}</Notice><div className="mt-6 flex flex-wrap gap-3"><button disabled={busy} className="btn btn-primary" onClick={() => void changeStatus(withdraw, "Withdrawn")}>Подтвердить отзыв</button><button disabled={busy} className="btn btn-light" onClick={() => setWithdraw(null)}>Отмена</button></div></Modal>}
  </>;
}

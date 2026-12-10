"use client";
import { CompanyLink } from "@/components/company-link";
import Link from "next/link";
import { useState } from "react";
import { type Job, salary } from "@/lib/jobs";
import { useRecruiting } from "./platform/recruiting-store";
import { SaveButton } from "./favorites";
import { useRequireSignIn } from "./auth/require-sign-in";
import { useDemoSession } from "./auth/demo-session";
import { useSeeker } from "./seeker/store";
import { usePlatform } from "./platform/store";
import { Field, Modal, Notice } from "./platform/ui";
import { ReportButton } from "./platform/reports";

export function JobActions({ job }: { job: Job }) {
  const requireSignIn = useRequireSignIn();
  const { signedIn, role } = useDemoSession(); const { data: seeker, ready: seekerReady, error: seekerError } = useSeeker(); const { data } = usePlatform();
  const remote = useRecruiting();
  const resumes = seeker.resumes.filter(resume => resume.visibility === "application");
  const isDemo = data.jobs.find(item => item.id === job.id)?.isDemo === true;
  const [busy, setBusy] = useState(false), [consent, setConsent] = useState(false);
  const [open, setOpen] = useState(false); const [resumeId, setResumeId] = useState(""); const [letter, setLetter] = useState(""); const [error, setError] = useState(""); const [shared, setShared] = useState("");
  const existing = signedIn && role === "seeker" && data.applications.find(a => a.mine && a.jobId === job.id && a.status !== "Withdrawn");
  async function share() { if (!requireSignIn()) return; try { await navigator.clipboard.writeText(window.location.href); setShared("Ссылка скопирована"); } catch { setShared("Скопируйте адрес из строки браузера"); } }
  async function apply(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !requireSignIn() || role !== "seeker") return;
    const resume = resumes.find(item => item.id === resumeId);
    if (!resume || !consent) { setError("Выбери резюме и подтверди передачу копии."); return; }
    setBusy(true); setError("");
    try {
      await remote.mutate("/api/applications", "POST", { jobId: job.id, resumeId: resume.id, resumeVersion: resume.version, coverLetter: letter.trim(), consent });
      setOpen(false); setLetter(""); setConsent(false);
    } catch(error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  return <><div className="rounded-2xl border border-line bg-white p-6"><p className="text-xs text-muted">Зарплата в месяц, до вычета налогов</p><p className="mt-2 text-xl font-semibold">{salary(job)}</p>{existing ? <Link href="/dashboard/seeker/applications" className="btn btn-primary mt-6 w-full">Отклик отправлен →</Link> : <button disabled={isDemo} onClick={() => { if (!requireSignIn()) return; setOpen(true); setResumeId(resumes[0]?.id || ""); setConsent(false); setError(""); }} className="btn btn-primary mt-6 w-full">{isDemo ? "Учебная вакансия" : "Откликнуться →"}</button>}<div className="mt-3"><SaveButton id={job.id} label /></div><div className="mt-6 space-y-4 border-t border-line pt-5">{[["Город", job.city], ...(job.branchName ? [["Филиал", job.branchName], ["Адрес", job.branchAddress || "Не указан"]] : []), ["Формат", job.format], ["Занятость", job.employment], ["Опыт", job.experience]].map(([label,value]) => <div key={label}><p className="text-xs text-muted">{label}</p><p className="mt-1 text-sm">{value}</p></div>)}</div><button onClick={share} className="mt-6 w-full border-t border-line pt-5 text-sm">Поделиться вакансией ↗</button><Notice>{shared}</Notice><div className="mt-4 text-center"><ReportButton type="job" target={job.title} targetId={job.id} /></div></div>
  {open && <Modal title="Отклик на вакансию" onClose={() => { if (!busy) setOpen(false); }}><p className="mb-5 text-sm text-muted">{job.title} · <CompanyLink name={job.company} /></p>{!signedIn ? <><p className="text-sm">Войди, чтобы отправить резюме и следить за ответом.</p><Link href="/login" className="btn btn-primary mt-5">Войти</Link></> : role !== "seeker" ? <p className="text-sm leading-6">Откликнуться можно из аккаунта соискателя. Сейчас открыт кабинет другой роли.</p> : !seekerReady ? <p role="status">Загружаем резюме…</p> : seekerError ? <Notice error>{seekerError}</Notice> : !resumes.length ? <><p>Добавь резюме в кабинете и выбери видимость «Доступно для выбора при отклике».</p><Link href="/dashboard/seeker/resumes" className="btn btn-primary mt-5">Настроить резюме</Link></> : <form onSubmit={apply}><fieldset disabled={busy} className="space-y-5"><Field label="Резюме"><select required className="field" value={resumeId} onChange={e => setResumeId(e.target.value)}>{resumes.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}</select></Field><Field label="Сопроводительное письмо (необязательно)"><textarea className="field" rows={5} maxLength={3000} value={letter} onChange={e => setLetter(e.target.value)} placeholder="Расскажи, почему тебе интересна эта работа" /></Field><label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" required checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1 size-4 shrink-0 accent-ink" />Разрешаю приложить копию выбранного резюме к этому отклику.</label><p className="text-xs leading-5 text-muted">Работодатель получит копию этого резюме и PDF-вложение. Дальнейшие изменения оригинала не изменят отправленную копию.</p><Notice error>{error}</Notice><button className="btn btn-primary w-full">{busy ? "Отправляем…" : "Отправить отклик"}</button></fieldset></form>}</Modal>}</>;
}

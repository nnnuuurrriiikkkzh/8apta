"use client";
import { useMemo, useState, useSyncExternalStore } from "react";
import { useDemoSession } from "@/components/auth/demo-session";
import { useSeeker } from "./store";
import type { SeekerData } from "@/lib/seeker";
import { profilePayload, resumePayload } from "@/lib/resume-input";

const subscribe = () => () => {};
export function SeekerImport() {
  const { user } = useDemoSession();
  const { data, mutate, ready } = useSeeker();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const raw = useSyncExternalStore(subscribe, () => { try { return user ? localStorage.getItem(`jobhub-seeker-v2:${user.id}`) || "" : ""; } catch { return ""; } }, () => "");
  const pending = useMemo(() => {
    try {
      const old = JSON.parse(raw) as SeekerData;
      if (old.version !== 1 || !old.profile || !Array.isArray(old.resumes)) return null;
      const resumes = old.resumes.filter(resume => /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(resume.id) && !data.resumes.some(item => item.id === resume.id)).slice(0, 20);
      const profile = !data.profileVersion && (old.profile.title || old.profile.phone || old.profile.city || old.profile.bio || old.profile.avatar) ? { ...old.profile, name: data.profile.name } : undefined;
      return resumes.length || profile ? { resumes: resumes.map(resume => ({ legacyId: resume.id, resume: resumePayload(resume) })), ...(profile ? { profile: profilePayload(profile) } : {}) } : null;
    } catch { return null; }
  }, [raw, data]);
  if (!ready || !pending) return null;
  return <section className="mb-5 rounded-xl border border-line bg-[#eff4e7] p-5"><h2 className="font-semibold">В браузере есть сохранённые резюме</h2><p className="mt-2 text-sm leading-6 text-muted">Перенеси профиль и резюме в аккаунт, чтобы открывать их с других устройств. Исходные данные сохранятся в браузере. Старые учебные отклики не отправляются работодателям.</p>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}<button disabled={busy} className="btn btn-primary mt-4" onClick={async () => { setBusy(true); setError(""); try { await mutate("/api/seeker/import", "POST", pending); } catch(error) { setError((error as Error).message); } finally { setBusy(false); } }}>{busy ? "Переносим…" : "Перенести резюме в аккаунт"}</button></section>;
}

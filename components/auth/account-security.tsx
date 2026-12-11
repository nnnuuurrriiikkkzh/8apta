"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { authError } from "@/lib/auth-errors";
import { Field, Notice, Panel } from "@/components/platform/ui";

export function PasswordSettings() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget, values = new FormData(form);
    setNotice(""); setError("");
    if (values.get("password") !== values.get("confirm")) { setError("Пароли не совпадают."); return; }
    setBusy(true);
    try {
      const result = await authClient.changePassword({ currentPassword: String(values.get("current")), newPassword: String(values.get("password")), revokeOtherSessions: true });
      if (result.error) setError(authError(result.error));
      else { setNotice("Пароль изменён. Сеансы на других устройствах завершены."); form.reset(); }
    } catch { setError(authError(null)); }
    finally { setBusy(false); }
  }
  return <Panel><h2 className="text-xl font-semibold">Смена пароля</h2><p className="my-4 text-xs leading-6 text-muted">После смены пароля потребуется снова войти на других устройствах.</p>
    <form onSubmit={submit} className="space-y-4">
      <Field label="Текущий пароль"><input name="current" required type="password" autoComplete="current-password" className="field" /></Field>
      <Field label="Новый пароль"><input name="password" required minLength={8} maxLength={100} type="password" autoComplete="new-password" className="field" /></Field>
      <Field label="Повтори новый пароль"><input name="confirm" required minLength={8} maxLength={100} type="password" autoComplete="new-password" className="field" /></Field>
      <Notice error>{error}</Notice><Notice>{notice}</Notice>
      <button disabled={busy} className="btn btn-light">{busy ? "Сохраняем…" : "Сохранить новый пароль"}</button>
    </form>
    <Link href="/verify-email" className="mt-5 inline-block text-sm underline">Подтверждение email</Link>
  </Panel>;
}

export function AuthCompletion({ reset = false }: { reset?: boolean }) {
  const params = useSearchParams();
  const { data: session, isPending } = authClient.useSession();
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  const token = params.get("token");
  const invalid = Boolean(params.get("error"));
  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !token) return;
    const form = event.currentTarget, fields = new FormData(form);
    if (fields.get("password") !== fields.get("confirm")) { setError("Пароли не совпадают."); return; }
    setBusy(true); setError("");
    try {
      const result = await authClient.resetPassword({ token, newPassword: String(fields.get("password")) });
      if (result.error) setError(authError(result.error));
      else { setDone(true); form.reset(); }
    } catch { setError(authError(null)); }
    finally { setBusy(false); }
  }
  async function sendVerification() {
    if (!session?.user || busy || cooldown > 0) return;
    setBusy(true); setError("");
    try {
      const result = await authClient.sendVerificationEmail({ email: session.user.email, callbackURL: "/verify-email" });
      if (result.error) {
        setError(authError(result.error));
        if (result.error.status === 429) setCooldown(60);
      } else { setDone(true); setCooldown(60); }
    } catch { setError(authError(null)); }
    finally { setBusy(false); }
  }
  return <>
    <h1 className="text-3xl font-semibold">{reset ? "Новый пароль" : "Подтверждение email"}</h1>
    <div className="mt-5 space-y-5">
      <Notice error>{error || (invalid ? "Ссылка недействительна или срок её действия истёк. Запросите новую." : "")}</Notice>
      {reset ? done ? <><Notice>Пароль изменён. Войдите с новым паролем.</Notice><Link href="/login" className="btn btn-primary">Войти</Link></>
        : token && !invalid ? <form className="space-y-5" onSubmit={resetPassword}>
          <Field label="Новый пароль"><input name="password" type="password" required minLength={8} maxLength={100} autoComplete="new-password" className="field" /></Field>
          <Field label="Повтори пароль"><input name="confirm" type="password" required minLength={8} maxLength={100} autoComplete="new-password" className="field" /></Field>
          <button disabled={busy} className="btn btn-primary">{busy ? "Сохраняем…" : "Сохранить пароль"}</button>
        </form> : <><p className="text-sm text-muted">Для смены пароля откройте ссылку из письма.</p><Link href="/forgot-password" className="btn btn-primary">Получить новую ссылку</Link></>
        : isPending ? <p role="status">Проверяем аккаунт…</p>
          : session?.user.emailVerified ? <><Notice>Email подтверждён.</Notice><Link href="/" className="btn btn-primary">На главную</Link></>
            : session ? <><p className="text-sm leading-7 text-muted">Подтвердите адрес {session.user.email} по ссылке из письма.</p>{done && <Notice>Письмо принято к отправке. Проверьте входящие и папку «Спам». Ссылка действует 1 час.</Notice>}<button disabled={busy || cooldown > 0} onClick={sendVerification} className="btn btn-primary">{busy ? "Отправляем…" : cooldown > 0 ? `Повторить через ${cooldown} с` : done ? "Отправить ещё раз" : "Отправить ссылку"}</button></>
              : <><p className="text-sm text-muted">Войдите в аккаунт, чтобы проверить email или запросить новое письмо.</p><Link href="/login" className="btn btn-primary">Войти</Link></>}
    </div>
  </>;
}

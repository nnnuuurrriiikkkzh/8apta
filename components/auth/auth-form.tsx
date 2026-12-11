"use client";

import Link from "next/link";
import { usePlatform } from "@/components/platform/store";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { authClient } from "@/lib/auth-client";
import { authError } from "@/lib/auth-errors";

type Mode = "login" | "register" | "forgot";
type FieldName = "name" | "email" | "password" | "confirmation";
type Values = Record<FieldName, string>;
type Errors = Partial<Record<FieldName, string>>;

const content = {
  login: { title: "С возвращением!", subtitle: "Продолжи поиск своей следующей возможности.", button: "Войти" },
  register: { title: "Начнём знакомство", subtitle: "Выбери свою роль и заполни короткую форму.", button: "Создать аккаунт" },
  forgot: { title: "Забыли пароль?", subtitle: "Укажи email, связанный с аккаунтом.", button: "Получить ссылку" },
};

export function AuthForm({ mode }: { mode: Mode }) {
  const platform = usePlatform();
  const [formError, setFormError] = useState("");
  const [values, setValues] = useState<Values>({ name: "", email: "", password: "", confirmation: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [role, setRole] = useState("seeker");
  const [visible, setVisible] = useState({ password: false, confirmation: false });
  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const [submittedEmail, setSubmittedEmail] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const successHeading = useRef<HTMLHeadingElement>(null);
  const copy = content[mode];

  useEffect(() => { if (status === "success") successHeading.current?.focus(); }, [status]);

  function change(field: FieldName, value: string) {
    setValues(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: undefined, ...(field === "password" ? { confirmation: undefined } : {}) }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "loading") return;
    setFormError("");
    const next: Errors = {};
    if (mode === "register" && values.name.trim().length < 2) next.name = "Укажи имя — минимум 2 символа.";
    if (!values.email.trim()) next.email = "Укажи email.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) next.email = "Проверь адрес, например: name@example.com.";
    if (mode !== "forgot" && values.password.length < 8) next.password = "Пароль должен содержать минимум 8 символов.";
    if (mode === "register" && !values.confirmation) next.confirmation = "Повтори пароль.";
    else if (mode === "register" && values.password !== values.confirmation) next.confirmation = "Пароли не совпадают.";
    setErrors(next);
    const first = Object.keys(next)[0];
    if (first) {
      (form.current?.elements.namedItem(first) as HTMLInputElement | null)?.focus();
      return;
    }
    setStatus("loading");
    try {
      const email = values.email.trim().toLowerCase();
      const result = mode === "register"
        ? await authClient.signUp.email({ name: values.name.trim(), email, password: values.password, accountType: role === "employer" ? "employer" : "seeker" })
        : mode === "login"
          ? await authClient.signIn.email({ email, password: values.password })
          : await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
      if (result.error) { setFormError(authError(result.error)); setStatus("idle"); return; }
      setValues(current => ({ ...current, password: "", confirmation: "" }));
      if (mode === "forgot") { setSubmittedEmail(email); setStatus("success"); return; }
      // Clear any previous account's private UI state after switching accounts.
      window.location.assign(mode === "register" && role === "employer" ? "/dashboard/employer/company" : "/");
    } catch {
      setFormError(authError(null)); setStatus("idle");
    }
  }

  function field(name: FieldName, label: string, placeholder: string, autoComplete: string) {
    const password = name === "password" || name === "confirmation";
    const shown = password && visible[name];
    const error = errors[name];
    return <div>
      <label htmlFor={`auth-${name}`} className="mb-2 block text-sm font-medium">{label}</label>
      <div className="relative">
        <input id={`auth-${name}`} name={name} value={values[name]} required disabled={status === "loading"}
          onChange={event => change(name, event.target.value)}
          type={password ? (shown ? "text" : "password") : name === "email" ? "email" : "text"}
          autoComplete={autoComplete} placeholder={placeholder} maxLength={name === "email" ? 254 : 100}
          aria-invalid={Boolean(error)} aria-describedby={error ? `${name}-error` : name === "password" ? "password-hint" : undefined}
          className="field disabled:opacity-60" style={{ paddingRight: password ? "6.2rem" : undefined, borderColor: error ? "#b54439" : undefined }} />
        {password && <button type="button" disabled={status === "loading"}
          onClick={() => setVisible(current => ({ ...current, [name]: !current[name] }))}
          aria-label={`${shown ? "Скрыть" : "Показать"} ${name === "confirmation" ? "повтор пароля" : "пароль"}`} aria-pressed={Boolean(shown)}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-2 py-2 text-xs font-medium text-[#536646]">
          {shown ? "Скрыть" : "Показать"}
        </button>}
      </div>
      {error && <p id={`${name}-error`} className="mt-2 text-xs text-[#a4352d]">{error}</p>}
      {name === "password" && <p id="password-hint" className="mt-2 text-xs text-muted">Минимум 8 символов.</p>}
    </div>;
  }

  if (mode === "register" && !platform.ready) return <p role="status">Загрузка регистрации…</p>;
  if (mode === "register" && platform.error) return <div><p role="alert">Не удалось проверить доступность регистрации.</p><button className="btn btn-light mt-4" onClick={() => void platform.refresh()}>Повторить загрузку</button></div>;
  if (mode === "register" && !platform.data.settings.registration) return <div><h1 className="text-3xl font-semibold">Регистрация временно закрыта</h1><p className="mt-4 text-sm leading-7 text-muted">Вход в существующие аккаунты и восстановление пароля доступны.</p><Link href="/login" className="btn btn-primary mt-5">Войти в аккаунт</Link><Link href="/forgot-password" className="mt-4 block text-sm underline">Восстановить пароль</Link></div>;

  if (status === "success" && mode !== "login") {
    return <div className="py-6 sm:py-10">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-lime"><Icon name="check" className="size-7" /></span>
      <p className="eyebrow mt-7 text-muted">ВОССТАНОВЛЕНИЕ ДОСТУПА</p>
      <h1 ref={successHeading} tabIndex={-1} className="mt-3 text-3xl font-semibold tracking-tight outline-none">
        Проверьте почту
      </h1>
      <p className="mt-4 break-words text-sm leading-7 text-muted">
        Если аккаунт с адресом <strong className="text-ink">{submittedEmail}</strong> существует, мы отправили инструкцию для восстановления. Ссылка действует 30 минут.
      </p>
      <Link href="/login" className="btn btn-primary mt-7 w-full">
        Перейти ко входу<Icon name="arrow" className="size-4" />
      </Link>
      <button type="button" onClick={() => { setStatus("idle"); setErrors({}); }} className="mt-4 w-full rounded-lg py-2 text-sm text-muted underline underline-offset-4">
        {mode === "forgot" ? "Указать другой email" : "Вернуться к форме"}
      </button>
    </div>;
  }

  return <>
    <p className="eyebrow text-[#738554]">{mode === "register" ? "ПРИСОЕДИНЯЙСЯ К JOBHUB" : mode === "forgot" ? "ВОССТАНОВЛЕНИЕ ДОСТУПА" : "РАДЫ ВИДЕТЬ ТЕБЯ"}</p>
    <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{copy.title}</h1>
    <p className="mt-3 text-sm leading-6 text-muted">{copy.subtitle}</p>

    <form ref={form} noValidate onSubmit={submit} aria-busy={status === "loading"} className="mt-6 space-y-5">
      {mode === "register" && <fieldset disabled={status === "loading"}>
        <legend className="mb-3 text-sm font-medium">Я хочу</legend>
        <div className="grid grid-cols-2 gap-3">
          {[["seeker", "Найти работу", "briefcase"], ["employer", "Найти сотрудника", "people"]].map(([value, label, icon]) =>
            <label key={value} className={`flex cursor-pointer flex-wrap items-center gap-2 rounded-xl border p-3 text-xs font-medium sm:text-sm ${role === value ? "border-[#8ca761] bg-[#eff5e3]" : "border-line bg-white"}`}>
              <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} className="size-4 accent-ink" />
              <Icon name={icon} className="hidden size-4 sm:block" />{label}
            </label>)}
        </div>
      </fieldset>}
      {mode === "register" && role === "employer" && <div className="rounded-xl bg-[#f0f4e8] p-4 text-sm leading-6"><p className="font-semibold">Шаг 1 из 2 · Аккаунт работодателя</p><p className="mt-1 text-muted">Сначала создай аккаунт. На следующем шаге заполнишь сведения о компании, чтобы размещать вакансии.</p></div>}
      {mode === "register" && field("name", "Имя", "Как к тебе обращаться?", "name")}
      {field("email", "Email", "name@example.com", "email")}
      {mode !== "forgot" && field("password", "Пароль", "Не менее 8 символов", mode === "register" ? "new-password" : "current-password")}
      {mode === "register" && field("confirmation", "Повтори пароль", "Ещё раз тот же пароль", "new-password")}
      {mode === "login" && <div className="text-right"><Link href="/forgot-password" className="text-sm font-medium underline decoration-[#b8c5a5] underline-offset-4 hover:text-[#648237]">Забыли пароль?</Link></div>}
      {Object.values(errors).some(Boolean) && <p role="alert" className="text-xs text-[#a4352d]">Проверь отмеченные поля.</p>}
      {formError && <p role="alert" className="text-sm text-[#a4352d]">{formError}</p>}
      <button type="submit" disabled={status === "loading"} className="btn btn-primary w-full">
        {status === "loading" ? "Подождите…" : copy.button}<Icon name="arrow" className="size-4" />
      </button>
    </form>
    <div className="mt-6 border-t border-line pt-6 text-center text-sm text-muted">
      {mode === "login" ? <>Ещё нет аккаунта? <Link href="/register" className="font-semibold text-ink underline underline-offset-4">Зарегистрироваться</Link></>
        : <>{mode === "register" ? "Уже есть аккаунт? " : "Вспомнил пароль? "}<Link href="/login" className="font-semibold text-ink underline underline-offset-4">Войти</Link></>}
    </div>
  </>;
}

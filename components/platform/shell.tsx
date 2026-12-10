"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type Role, roleLabels, roleHomes } from "@/lib/platform";
import { useDemoSession } from "@/components/auth/demo-session";
import { usePlatform } from "./store";
import { Empty } from "./ui";
import { useSeeker } from "@/components/seeker/store";
import { accessibleCompanies, employerCompany, companyRole, canManageCompany, type CompanyPermission } from "@/lib/employer-company";
import { CompanySwitcher } from "./company-switcher";
import { CatalogImport } from "./catalog-import";

const companyPagePermissions: Record<string, CompanyPermission> = {
  "/dashboard/employer/company": "profile", "/dashboard/employer/jobs": "jobs", "/dashboard/employer/jobs/new": "jobs",
  "/dashboard/employer/applications": "applications", "/dashboard/employer/messages": "applications", "/dashboard/employer/analytics": "analytics",
};

const menus: Record<Role, [string, string][]> = {
  seeker: [["/dashboard/seeker", "Обзор"], ["/dashboard/seeker/profile", "Профиль"], ["/dashboard/seeker/resumes", "Резюме"], ["/dashboard/seeker/applications", "Мои отклики"], ["/dashboard/seeker/favorites", "Избранное"]],
  employer: [["/dashboard/employer", "Обзор"], ["/dashboard/employer/company", "Компания"], ["/dashboard/employer/jobs", "Мои вакансии"], ["/dashboard/employer/jobs/new", "Создать вакансию"], ["/dashboard/employer/applications", "Отклики кандидатов"], ["/dashboard/employer/messages", "Переписка с кандидатами"], ["/dashboard/employer/team", "Команда компании"], ["/dashboard/employer/memberships", "Мои команды"], ["/dashboard/employer/analytics", "Аналитика"]],
  moderator: [["/moderator", "Обзор"], ["/moderator/jobs", "Проверка вакансий"], ["/moderator/reports", "Жалобы"], ["/moderator/companies", "Проверка компаний"], ["/moderator/history", "История решений"]],
  admin: [["/admin", "Обзор платформы"], ["/admin/users", "Пользователи"], ["/admin/companies", "Компании"], ["/admin/jobs", "Все вакансии"], ["/admin/categories", "Категории"], ["/admin/roles", "Роли и доступ"], ["/admin/reports", "Жалобы"], ["/admin/analytics", "Аналитика"], ["/admin/subscriptions", "Тарифы"], ["/admin/history", "Журнал действий"], ["/admin/settings", "Настройки платформы"]],
};

export function WorkspaceShell({ children, area }: { children: React.ReactNode; area?: Role }) {
  const path = usePathname(); const { role, signedIn, signOut, user } = useDemoSession();
  const { ready, data, actorId } = usePlatform(); const current = area || role;
  const company = employerCompany(data, actorId);
  const staff = area === "employer" && role === "seeker" && accessibleCompanies(data,actorId).length > 0;
  const allowed = (href: string) => current !== "employer" || (href === "/dashboard/employer/company/new" ? role === "employer" : !companyPagePermissions[href] || (!company && role === "employer") || (company?.ownerId === actorId && ["/dashboard/employer/company", "/dashboard/employer/jobs"].includes(href)) || canManageCompany(data,companyPagePermissions[href],actorId));
  const { data: seeker } = useSeeker();
  const displayName = user?.name || seeker.profile.name;
  const restricted = true;
  if (ready && restricted && (!signedIn || (area && role !== area && !staff))) return <main id="main" className="shell py-12"><h1 className="mb-6 text-3xl font-semibold">Личный кабинет</h1><Empty title={!signedIn ? "Войди в аккаунт" : "Этот раздел для другой роли"} text={!signedIn ? "После входа здесь будут доступны твои инструменты и данные." : `Текущая роль: ${roleLabels[role]}. Открой свой кабинет.`} href={signedIn ? roleHomes[role] : "/login"} label={signedIn ? "Мой кабинет" : "Войти"}/>{!signedIn && <Link href="/register" className="mt-5 block text-center text-sm underline">Создать аккаунт</Link>}</main>;
  const unread = data.notifications.filter(n => n.role === current && (!n.recipientId || n.recipientId === actorId) && !n.read).length;
  return <main id="main" className="shell py-8 sm:py-10"><div className="mb-6 flex flex-wrap justify-between gap-3 text-xs text-muted"><Link href="/">← На главную</Link><span>Рабочее пространство · {roleLabels[current]}</span></div><div className="grid min-w-0 items-start gap-6 lg:grid-cols-[230px_minmax(0,1fr)]"><aside className="rounded-2xl border border-line bg-white p-5"><Link href={roleHomes[current]} className="block border-b border-line pb-5 text-lg font-semibold"><span className="block break-words">{displayName || roleLabels[current]}</span><span className="mt-1 block text-xs font-normal text-muted">{roleLabels[current]} · рабочий кабинет</span></Link>{current === "employer" && <CompanySwitcher />}{staff && <Link href="/dashboard/seeker/team" className="mt-3 block text-xs underline">← Мой личный кабинет</Link>}<nav aria-label="Навигация кабинета" className="my-4 grid gap-1 sm:grid-cols-2 lg:grid-cols-1">{[...menus[current].filter(([href]) => allowed(href)), ...(current === "seeker" ? [["/messages", "Сообщения"] as [string, string]] : []), ["/notifications", `Уведомления${unread ? ` · ${unread}` : ""}`] as [string, string], ["/settings", "Мои настройки"] as [string, string], [current === "admin" ? "/admin/support" : "/support", "Служба поддержки"] as [string, string]].map(([href,label]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className={`rounded-lg px-3 py-2.5 text-sm ${path === href ? "bg-ink font-medium text-white" : "text-muted hover:bg-[#f0f4e8] hover:text-ink"}`}>{label}</Link>)}</nav><div className="border-t border-line pt-4"><p className="mt-3 text-[11px] leading-5 text-muted">Компании, вакансии и отклики сохранены в аккаунте. Переписка пока работает локально.</p>{signedIn && <button className="mt-3 text-sm underline" onClick={async () => { if (await signOut()) { window.location.replace("/"); } }}>Выйти</button>}</div></aside><div className="min-w-0" key={current === "employer" ? `${actorId}:${company?.id}:${companyRole(data,actorId)}` : current}>{current === "employer" && <CatalogImport />}{ready ? allowed(path) ? children : <Empty title="Недостаточно прав" text="Этот раздел недоступен для твоей роли в компании. Обратись к её владельцу." href="/dashboard/employer" label="Обзор компании" /> : <p role="status" className="p-8">Загружаем рабочее пространство…</p>}</div></div></main>;
}

import { roleHomes, type Platform, type Role } from "./platform";
import { latestModeratorApplication, ModeratorApplicationError, normalizeAccountEmail } from "./moderator-applications";

export type DemoIdentity = { userId?: string; moderatorApplicant?: boolean };
export type DemoSession = DemoIdentity & { role: Role };
const roles: Role[] = ["seeker", "employer", "moderator", "admin"];

export function parseDemoSession(value: string): DemoSession | null {
  if (value === "active") return { role: "seeker" };
  if (roles.includes(value as Role)) return { role: value as Role };
  try {
    const parsed = JSON.parse(value);
    if (!parsed || !roles.includes(parsed.role)) return null;
    return { role: parsed.role, ...(typeof parsed.userId === "string" ? { userId: parsed.userId } : {}), ...(parsed.moderatorApplicant === true ? { moderatorApplicant: true } : {}) };
  } catch { return null; }
}
export function demoSessionHome(session: DemoSession) {
  return session.moderatorApplicant && session.role === "seeker" ? "/moderator-application" : roleHomes[session.role];
}
export function demoActorId(data: Platform, session: DemoSession) {
  return session.userId || (session.role === "employer" ? data.employerAccountId || "hr" : session.role === "seeker" ? data.seekerAccountId || "me" : session.role === "moderator" ? "mod" : "admin");
}
export function canOpenStaffWorkspace(data: Platform, session: DemoSession, area: "moderator" | "admin") {
  if (session.role !== area && !(area === "moderator" && session.role === "admin")) return false;
  const user = data.users.find(item => item.id === demoActorId(data, session));
  if (!user || user.blocked || user.role !== session.role) return false;
  const application = latestModeratorApplication(data, user.id);
  return user.role === "admin" || !application || application.status === "Approved";
}
export function localEmailLogin(data: Platform, email: string, seekerEmail?: string): DemoSession {
  const normalized = normalizeAccountEmail(email);
  const user = data.users.find(item => normalizeAccountEmail(item.email) === normalized);
  if (user?.blocked) throw new ModeratorApplicationError("Этот аккаунт заблокирован. Обратись в службу поддержки.");
  if (user) {
    const application = latestModeratorApplication(data, user.id);
    if (application) return { role: user.role, userId: user.id, moderatorApplicant: true };
    if (user.role === "admin" || user.role === "moderator") return { role: user.role, userId: user.id };
    return { role: user.role };
  }
  // Older registrations stored the seeker's email only in the profile store.
  if (seekerEmail && normalizeAccountEmail(seekerEmail) === normalized) return { role: "seeker" };
  throw new ModeratorApplicationError("Аккаунт с таким email не найден в этом браузере. Проверь почту или зарегистрируйся.");
}

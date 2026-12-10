import { audit, notify, type Platform } from "./platform";

export const moderatorApplicationStatuses = { Pending: "На рассмотрении", Approved: "Одобрена", Rejected: "Отклонена" } as const;
export type ModeratorApplication = {
  id: string;
  userId: string;
  name: string;
  email: string;
  message: string;
  status: keyof typeof moderatorApplicationStatuses;
  date: string;
  decision: string;
  reviewedAt?: string;
  reviewedBy?: string;
};
export class ModeratorApplicationError extends Error {}
export function normalizeAccountEmail(email: string) { return email.trim().toLowerCase(); }
export function latestModeratorApplication(data: Platform, userId: string) {
  return data.moderatorApplications?.find(application => application.userId === userId);
}

function validateMessage(message: string) {
  if (message.trim().length < 10 || message.trim().length > 2000) throw new ModeratorApplicationError("Расскажи об опыте и желании стать модератором: от 10 до 2000 символов.");
}
function addApplication(data: Platform, user: Platform["users"][number], message: string) {
  const application: ModeratorApplication = { id: crypto.randomUUID(), userId: user.id, name: user.name, email: user.email, message: message.trim(), status: "Pending", date: new Date().toISOString(), decision: "" };
  (data.moderatorApplications ??= []).unshift(application);
  notify(data, "admin", "Новая заявка модератора", `${user.name} · ${user.email}`, "/admin/moderator-applications");
  audit(data, `${user.name}: подана заявка на роль модератора сайта`, user.name);
  return application;
}
export function registerModeratorApplicant(data: Platform, input: { name: string; email: string; message: string }) {
  const name = input.name.trim().replace(/\s+/g, " ");
  const email = normalizeAccountEmail(input.email);
  if (!data.settings.registration) throw new ModeratorApplicationError("Регистрация временно закрыта.");
  if (name.length < 2 || name.length > 100) throw new ModeratorApplicationError("Укажи имя: от 2 до 100 символов.");
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ModeratorApplicationError("Укажи корректный email.");
  validateMessage(input.message);
  if (data.users.some(user => normalizeAccountEmail(user.email) === email) || data.moderatorApplications?.some(application => normalizeAccountEmail(application.email) === email)) {
    throw new ModeratorApplicationError("Этот email уже зарегистрирован. Войди в аккаунт, чтобы посмотреть свою заявку.");
  }
  // An application records the requested role; it does not grant moderation access.
  const user: Platform["users"][number] = { id: crypto.randomUUID(), name, email, role: "seeker", blocked: false };
  data.users.push(user);
  return addApplication(data, user, input.message);
}
export function resubmitModeratorApplication(data: Platform, userId: string, message: string) {
  const user = data.users.find(item => item.id === userId);
  if (!user || user.blocked || user.role !== "seeker" || latestModeratorApplication(data, userId)?.status !== "Rejected") throw new ModeratorApplicationError("Повторную заявку сейчас отправить нельзя.");
  if (!data.settings.registration) throw new ModeratorApplicationError("Приём заявок временно закрыт.");
  validateMessage(message);
  return addApplication(data, user, message);
}
export function reviewModeratorApplication(data: Platform, applicationId: string, actorId: string, decision: "Approved" | "Rejected", reason: string) {
  const actor = data.users.find(user => user.id === actorId);
  if (!actor || actor.role !== "admin" || actor.blocked) throw new ModeratorApplicationError("Рассматривать заявки может только администратор сайта.");
  if (!["Approved", "Rejected"].includes(decision)) throw new ModeratorApplicationError("Выбери решение по заявке.");
  const application = data.moderatorApplications?.find(item => item.id === applicationId);
  if (!application || application.status !== "Pending") throw new ModeratorApplicationError("Эта заявка уже рассмотрена.");
  const user = data.users.find(item => item.id === application.userId);
  if (!user || user.blocked || !["seeker", "moderator"].includes(user.role)) throw new ModeratorApplicationError("Аккаунт недоступен или его роль уже изменена. Проверь раздел «Пользователи».");
  const comment = reason.trim();
  if (comment.length > 1000 || (decision === "Rejected" && comment.length < 3)) throw new ModeratorApplicationError("При отказе укажи причину: от 3 до 1000 символов.");
  user.role = decision === "Approved" ? "moderator" : "seeker";
  application.status = decision;
  application.decision = comment;
  application.reviewedAt = new Date().toISOString();
  application.reviewedBy = actorId;
  notify(data, user.role, decision === "Approved" ? "Заявка модератора одобрена" : "Решение по заявке модератора", decision === "Approved" ? "Теперь тебе доступен кабинет модератора сайта." : comment, "/moderator-application", { recipientId: user.id });
  audit(data, `${user.name}: заявка модератора ${decision === "Approved" ? "одобрена" : "отклонена"}${comment ? `. ${comment}` : ""}`, actor.name);
}

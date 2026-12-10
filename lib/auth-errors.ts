export function authError(error: { code?: string; message?: string; status?: number } | null | undefined) {
  if (error?.status === 429) return "Слишком много попыток. Подождите минуту и попробуйте снова.";
  const messages: Record<string, string> = {
    INVALID_EMAIL_OR_PASSWORD: "Неверный email или пароль.",
    USER_ALREADY_EXISTS: "Этот email уже зарегистрирован. Войдите или восстановите пароль.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Этот email уже зарегистрирован. Войдите или восстановите пароль.",
    PASSWORD_TOO_SHORT: "Пароль должен содержать минимум 8 символов.",
    PASSWORD_TOO_LONG: "Пароль должен содержать не больше 100 символов.",
    INVALID_PASSWORD: "Неверный текущий пароль.",
    INVALID_TOKEN: "Ссылка недействительна или уже использована. Запросите новую.",
    TOKEN_EXPIRED: "Срок действия ссылки истёк. Запросите новую.",
    INVALID_EMAIL: "Проверьте email.",
    SESSION_EXPIRED: "Сеанс завершён. Войдите снова.",
  };
  if (error?.code && messages[error.code]) return messages[error.code];
  if (error?.message && /[А-Яа-яЁё]/.test(error.message)) return error.message;
  return "Не удалось выполнить запрос. Проверьте соединение и попробуйте снова.";
}

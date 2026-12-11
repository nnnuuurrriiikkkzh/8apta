import "server-only";
import { createAccountMailer, mailFailure } from "./mail-delivery";

export async function sendAccountMail(to: string, subject: string, text: string, html?: string) {
  let mailer: ReturnType<typeof createAccountMailer> | undefined;
  try {
    mailer = createAccountMailer();
    await mailer.send(to, subject, text, html);
  } catch (error) {
    console.error("[account-mail]", mailFailure(error));
    throw new Error("Не удалось отправить письмо. Попробуйте позже или обратитесь в поддержку.");
  } finally { mailer?.close(); }
}

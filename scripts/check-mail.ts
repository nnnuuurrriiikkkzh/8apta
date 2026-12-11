import { loadEnvConfig } from "@next/env";
import { createAccountMailer, mailFailure } from "../lib/server/mail-delivery";

const production = process.argv.includes("--production");
if (production) Object.assign(process.env, { NODE_ENV: "production" });
loadEnvConfig(process.cwd(), !production);
async function main() {
let mailer: ReturnType<typeof createAccountMailer> | undefined;
try {
  mailer = createAccountMailer();
  if (mailer.mode === "file") {
    console.log("Локальный режим: письма сохраняются в .local/mail. Отправка через интернет не подключена.");
  } else {
    await mailer.verify();
    console.log("SMTP: соединение и авторизация проверены. Письмо не отправлялось. Разрешение отправителя и доставку во входящие проверяют отдельно.");
  }
} catch (error) {
  console.error(mailFailure(error));
  process.exitCode = 1;
} finally { mailer?.close(); }

}
void main();

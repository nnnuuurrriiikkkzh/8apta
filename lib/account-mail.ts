function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

export function accountMail(kind: "reset" | "verify", url: string) {
  const reset = kind === "reset";
  const subject = reset ? "Восстановление доступа к JobHub" : "Подтвердите email в JobHub";
  const action = reset ? "Задать новый пароль" : "Подтвердить email";
  const instruction = reset ? "Чтобы задать новый пароль, перейдите по ссылке в течение 30 минут." : "Подтвердите свой email по ссылке в течение 1 часа.";
  const footer = "Если вы не запрашивали это письмо, ничего делать не нужно.";
  return { subject, text: `${instruction}\n${url}\n\n${footer}`,
    html: `<!doctype html><html lang="ru"><head><meta charset="utf-8"></head><body style="margin:0;padding:24px;background:#f7f9f3;font-family:Arial,sans-serif;color:#183e32"><div style="max-width:560px;margin:auto;padding:28px;background:#fff;border-radius:16px"><p style="font-size:20px;font-weight:bold">JobHub</p><h1 style="font-size:24px">${subject}</h1><p style="line-height:1.6">${instruction}</p><p style="margin:28px 0"><a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 22px;border-radius:8px;background:#183e32;color:white;text-decoration:none">${action}</a></p><p style="font-size:13px;line-height:1.6">Если кнопка не открывается, скопируйте ссылку:<br><a href="${escapeHtml(url)}" style="color:#183e32;word-break:break-all">${escapeHtml(url)}</a></p><p style="font-size:13px;color:#65756d">${footer}</p></div></body></html>` };
}

require("tsx/cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { mkdtemp, readdir, readFile, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { createAccountMailer, mailConfiguration, mailFailure } = require("../lib/server/mail-delivery.ts");
const { accountMail } = require("../lib/account-mail.ts");
const base = { MAIL_TRANSPORT: "smtp", SMTP_HOST: "smtp.example.com", MAIL_FROM: "JobHub <sender@example.com>", SMTP_USER: "user", SMTP_PASSWORD: "private-secret" };

test("Mail configuration requires TLS, valid settings and paired credentials without leaking secrets", () => {
  assert.equal(mailConfiguration(base).options.requireTLS, true);
  assert.equal(mailConfiguration({ ...base, SMTP_PORT: "465" }).options.secure, true);
  for (const extra of [{ MAIL_TRANSPORT: "unknown" }, { SMTP_PORT: "NaN" }, { SMTP_PASSWORD: "" }, { SMTP_SECURE: "yes" }, { SMTP_ALLOW_INSECURE_LOCAL: "true" }, { MAIL_FROM: "a@b.com\r\nBcc: victim@example.com" }, { SMTP_PORT: "465", SMTP_SECURE: "false" }]) {
    assert.throws(() => mailConfiguration({ ...base, ...extra }), error => !error.message.includes("private-secret"));
  }
  assert.throws(() => mailConfiguration({ MAIL_TRANSPORT: "file", NODE_ENV: "production" }), /только для разработки/);
  assert.ok(!mailFailure({ code: "EAUTH", message: "private-secret" }).includes("private-secret"));
});

test("Development mailbox stores both formats privately; HTML escapes link parameters", async () => {
  const folder = await mkdtemp(path.join(tmpdir(), "jobhub-mail-test-"));
  try {
    const mail = accountMail("reset", 'https://example.com/reset?token=abc&callback="<x>');
    assert.match(mail.html, /&amp;callback=&quot;&lt;x&gt;/);
    const sender = createAccountMailer({ MAIL_TRANSPORT: "file", NODE_ENV: "development" }, folder);
    await sender.send("test@example.com", mail.subject, mail.text, mail.html);
    const files = await readdir(folder); assert.equal(files.length, 1);
    const stored = JSON.parse(await readFile(path.join(folder, files[0]), "utf8"));
    assert.equal(stored.text, mail.text); assert.equal(stored.html, mail.html);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test("SMTP verification sends nothing; delivery includes both formats and rejection fails", async () => {
  const { smtpFixture } = await import("./smtp-fixture.mjs");
  const smtp = await smtpFixture(), sender = createAccountMailer(smtp.env);
  try {
    await sender.verify(); assert.equal(smtp.messages.length, 0);
    const mail = accountMail("verify", "https://example.com/verify?token=test");
    await sender.send("test@example.com", mail.subject, mail.text, mail.html);
    assert.equal(smtp.messages.length, 1);
    assert.deepEqual(smtp.messages[0].recipients, ["test@example.com"]);
    assert.match(smtp.messages[0].raw, /multipart\/alternative/);
    smtp.state.reject = true;
    await assert.rejects(sender.send("test@example.com", "Test", "Test"));
    assert.equal(smtp.messages.length, 1);
    const secureSender = createAccountMailer({ ...smtp.env, SMTP_ALLOW_INSECURE_LOCAL: "false" });
    try { await assert.rejects(secureSender.verify()); } finally { secureSender.close(); }
  } finally { sender.close(); await smtp.close(); }
});

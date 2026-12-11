import { createServer } from "node:net";

// An isolated loopback SMTP sink. It never forwards mail or resolves recipient domains.
export async function smtpFixture() {
  const messages = [], sockets = new Set();
  const state = { reject: false };
  const server = createServer(socket => {
    sockets.add(socket); socket.on("close", () => sockets.delete(socket)); socket.on("error", () => {});
    socket.write("220 localhost test SMTP\r\n");
    let buffer = "", data = false, body = [], recipients = [];
    socket.on("data", chunk => {
      buffer += chunk.toString();
      let end;
      while ((end = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        if (data) {
          if (line !== ".") { body.push(line.replace(/^\.\./, ".")); continue; }
          messages.push({ recipients, raw: body.join("\r\n") });
          body = []; data = false; socket.write("250 queued locally\r\n"); continue;
        }
        if (/^(EHLO|HELO)/i.test(line)) socket.write("250-localhost\r\n250 AUTH PLAIN\r\n");
        else if (/^AUTH PLAIN /i.test(line)) socket.write("235 authenticated\r\n");
        else if (/^MAIL FROM:/i.test(line)) { recipients = []; socket.write("250 OK\r\n"); }
        else if (/^RCPT TO:/i.test(line)) {
          if (state.reject) socket.write("550 rejected for test\r\n");
          else { recipients.push(line.match(/<([^>]+)>/)[1]); socket.write("250 OK\r\n"); }
        } else if (line === "DATA") { data = true; socket.write("354 send data\r\n"); }
        else if (line === "QUIT") socket.end("221 bye\r\n");
        else if (line === "RSET" || line === "NOOP") socket.write("250 OK\r\n");
        else socket.write("502 unsupported\r\n");
      }
    });
  });
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  return { messages, state, env: { MAIL_TRANSPORT: "smtp", SMTP_HOST: "127.0.0.1", SMTP_PORT: String(server.address().port), SMTP_SECURE: "false", SMTP_ALLOW_INSECURE_LOCAL: "true", SMTP_USER: "fixture", SMTP_PASSWORD: "fixture", MAIL_FROM: "JobHub <sender@jobhub.test>" },
    async close() { for (const socket of sockets) socket.destroy(); await new Promise(resolve => server.close(resolve)); },
  };
}

export function mailLink(message) {
  const decoded = message.raw.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  const link = decoded.match(/https?:\/\/[^\s<>"\r\n]+/);
  if (!link) throw new Error("Missing account link in SMTP message");
  return link[0];
}

// Ein Mailserver zum Testen: spricht SMTP, nimmt alles an und behält es im Speicher. Er steht auf diesem Rechner, hinaus geht nichts.

import { createServer, connect as open } from "node:net";
import { Duplex } from "node:stream";

/**
 * @param {{ account?: string, password?: string, answers?: Record<string, string> }} [options] answers: eigene Antwort auf einen Befehl, «» heisst schweigen
 */
export async function startMailServer({ account = "post@openahv.test", password = "nur-fuer-den-test", answers = {} } = {}) {
  const mails = [];
  const talks = [];
  const sockets = new Set();
  const server = createServer((socket) => {
    sockets.add(socket);
    const talk = [];
    talks.push(talk);
    let [buffer, data, mail] = ["", null, {}];
    const say = (command, text) => {
      const own = answers[command];
      if (own !== "") socket.write(`${own ?? text}\r\n`);
    };
    socket.on("error", () => {});
    say("GREETING", "220 mail.test ESMTP");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("latin1");
      for (let end = buffer.indexOf("\r\n"); end >= 0; end = buffer.indexOf("\r\n")) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (data !== null) {
          if (line === ".") {
            mails.push({ ...mail, raw: data.join("\r\n") });
            [data, mail] = [null, {}];
            say("TEXT", "250 2.0.0 Ok: queued");
          } else data.push(line.startsWith("..") ? line.slice(1) : line);
          continue;
        }
        const command = line.split(/[ :]/)[0].toUpperCase();
        talk.push(command);
        if (command === "EHLO") say("EHLO", "250-mail.test\r\n250-SIZE 52428800\r\n250 AUTH PLAIN LOGIN");
        else if (command === "AUTH") {
          const given = Buffer.from(line.split(" ")[2] ?? "", "base64").toString();
          say("AUTH", given === `\0${account}\0${password}` ? "235 2.7.0 Ok" : "535 5.7.8 Authentication failed");
        } else if (command === "MAIL") {
          mail.from = line.slice(11, -1);
          say("MAIL", "250 Ok");
        } else if (command === "RCPT") {
          mail.to = line.slice(9, -1);
          say("RCPT", "250 Ok");
        } else if (command === "DATA") {
          data = [];
          say("DATA", "354 End data with <CR><LF>.<CR><LF>");
        } else if (command === "QUIT") socket.end("221 Bye\r\n");
        else socket.write("500 unknown\r\n");
      }
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const cut = () => {
    for (const socket of sockets) socket.destroy(); // mitten im Gespräch weg
  };
  return { port, mails, talks, account, password, cut, close: () => new Promise((resolve) => server.close(resolve)) };
}

/** Dieselbe Funktion wie `connect` aus cloudflare:sockets, für Node. */
export function connectInNode({ hostname, port }) {
  const socket = open({ host: hostname, port });
  const { readable, writable } = Duplex.toWeb(socket);
  return { readable, writable, close: async () => void socket.destroy() };
}

/** Liest eine Mail so, wie es ein Mailprogramm tut. */
export function readMail(raw) {
  const cut = raw.indexOf("\r\n\r\n");
  const headers = Object.fromEntries(
    raw
      .slice(0, cut)
      .replace(/\r\n[ \t]+/g, " ")
      .split("\r\n")
      .map((line) => [line.slice(0, line.indexOf(":")).toLowerCase(), line.slice(line.indexOf(":") + 2)]),
  );
  const decodeWord = (_, text) => Buffer.from(text, "base64").toString("latin1");
  const subject = Buffer.from(headers.subject.replace(/\?=\s+=\?/g, "?==?").replace(/=\?UTF-8\?B\?([^?]*)\?=/g, decodeWord), "latin1").toString();
  const bytes = raw
    .slice(cut + 4)
    .replace(/=\r\n/g, "")
    .replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
  return {
    headers,
    subject: /=\?/.test(headers.subject) ? subject : headers.subject,
    text: Buffer.from(bytes, "latin1").toString().replaceAll("\r\n", "\n"),
  };
}

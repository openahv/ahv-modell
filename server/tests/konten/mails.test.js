// Mails: der Versand über das eigene Postfach und die Texte.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { PARTS } from "../../src/app.js";
import { count } from "../../src/kern/index.js";
import { clock, db, queueMail } from "../../src/plattform/index.js";
import { smtpMail } from "../../src/plattform/mail.js";
import { composeMail, encodedSubject, quotedPrintable, sendOverSmtp } from "../../src/plattform/smtp.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { sendQueued } from "../../src/plattform/warteliste.js";
import { mailText } from "../../src/rahmen/bausteine.js";
import { addMember } from "../hilfe/anmeldung.js";
import { connectInNode, readMail, startMailServer } from "../hilfe/postfach.js";
import { newServer } from "../hilfe/server.js";

const MAIL = "person@beispiel.test";
const boxOf = (server) => ({ server: `localhost:${server.port}`, account: server.account, password: server.password });
async function postfach(t, options) {
  const server = await startMailServer(options);
  t.after(() => server.close());
  return server;
}

test("eine Mail kommt so an, wie sie gemeint war, mit Umlauten und einem Punkt am Anfang der Zeile", async (t) => {
  await newServer();
  const server = await postfach(t);
  const text = `Grüezi\n\n.Diese Zeile beginnt mit einem Punkt\n.\n${"Zürich über alles, ".repeat(20)}\nGleichheit = Gerechtigkeit \nEnde 🙂`;
  const message = composeMail({
    from: server.account,
    to: MAIL,
    subject: "Für Ihr Konto gibt es einen neuen Zugang, überall und sofort gültig",
    text,
    id: "abc",
    at: "2027-03-01T10:00:00.000Z",
  });
  for (const line of message.split("\r\n")) assert.ok(line.length <= 78, line);
  assert.match(message, /^[\x20-\x7e\r\n]*$/, "auf der Leitung sind nur einfache Zeichen");
  await sendOverSmtp(
    connectInNode,
    { host: "localhost", port: server.port, account: server.account, password: server.password },
    { to: MAIL, message },
  );
  assert.deepEqual([server.mails[0].from, server.mails[0].to], [server.account, MAIL]);
  const read = readMail(server.mails[0].raw);
  assert.equal(read.text, text);
  assert.equal(read.subject, "Für Ihr Konto gibt es einen neuen Zugang, überall und sofort gültig");
  assert.equal(read.headers["message-id"], "<abc@openahv.test>");
  assert.equal(read.headers.date, "Mon, 01 Mar 2027 10:00:00 +0000");
  assert.equal(read.headers["content-type"], "text/plain; charset=utf-8");
  assert.deepEqual(server.talks[0].slice(0, 5), ["EHLO", "AUTH", "MAIL", "RCPT", "DATA"]);
});

test("der Betreff trennt nie ein Zeichen", () => {
  const subject = "ä€🙂".repeat(20);
  const pieces = encodedSubject(subject).split("\r\n ");
  assert.ok(pieces.length > 1);
  for (const piece of pieces) assert.ok(piece.length <= 75);
  const decoded = pieces.map((piece) => Buffer.from(piece.slice(10, -2), "base64").toString());
  assert.equal(decoded.join(""), subject);
  assert.equal(encodedSubject("Einfach"), "Einfach");
  assert.equal(quotedPrintable("a \nb"), "a=20\r\nb", "ein Leerzeichen am Ende ginge sonst verloren");
});

test("sagt der Mailserver Nein oder gar nichts, scheitert der Versand, und das Kennwort steht nie im Fehler", async (t) => {
  await newServer();
  for (const [answers, expected] of [
    [{ GREETING: "554 no" }, /Begrüssung: 554/],
    [{ RCPT: "550 5.1.1 unknown" }, /Empfänger: 550/],
    [{ TEXT: "452 4.3.1 full" }, /Text: 452/],
    [{ MAIL: "250-weiter\r\n550 doch nicht" }, /Absender: 250-weiter/],
  ]) {
    const server = await postfach(t, { answers });
    await assert.rejects(smtpMail(async () => connectInNode, boxOf(server)).send({ to: MAIL, template: "no_password" }), expected);
  }
  const server = await postfach(t);
  const wrong = smtpMail(async () => connectInNode, { ...boxOf(server), password: "falsches-kennwort" });
  await assert.rejects(
    wrong.send({ to: MAIL, template: "no_password" }),
    (error) => /Anmelden: 535/.test(error.message) && !error.message.includes("falsches"),
  );
  await assert.rejects(smtpMail(async () => connectInNode, {}).send({ to: MAIL, template: "no_password" }), /noch nicht eingerichtet/);
  assert.equal(server.mails.length, 0);
});

test("bricht es nach dem Text ab, sagt der Fehler, dass die Mail trotzdem ankommen kann. Ein Nein ist ein Nein", async (t) => {
  await newServer();
  const failure = async (answers, close = false) => {
    const server = await postfach(t, { answers });
    const sending = smtpMail(async () => connectInNode, boxOf(server)).send({ to: MAIL, template: "no_password" });
    if (close) setTimeout(() => server.cut(), 300);
    const error = await sending.then(
      () => assert.fail("ging hinaus"),
      (reason) => reason,
    );
    return [error.onItsWay, server.mails.length];
  };
  assert.deepEqual(await failure({ TEXT: "" }, true), [true, 1], "angenommen, aber nie bestätigt");
  assert.deepEqual(await failure({ TEXT: "452 4.3.1 full" }), [false, 1]);
  assert.deepEqual(await failure({ RCPT: "550 5.1.1 unknown" }), [false, 0]);
});

test("eine Adresse mit Zeilenwechsel kommt nie bis zum Mailserver", async (t) => {
  await newServer();
  const server = await postfach(t);
  const mail = smtpMail(async () => connectInNode, boxOf(server));
  for (const to of ["a@b.test>\r\nRCPT TO:<c@d.test", "a@b.test\nX", "a b@c.test", "<a@b.test>", ""])
    await assert.rejects(mail.send({ to, template: "no_password" }), TypeError);
  assert.deepEqual(server.talks, []);
});

test("verschlüsselt wird immer, ausser zum Testen auf diesem Rechner", async () => {
  await newServer();
  const used = [];
  const connect = (address, options) => {
    used.push([address.hostname, address.port, options.secureTransport]);
    throw new Error("genug gesehen");
  };
  for (const server of ["mail.infomaniak.com", "mail.infomaniak.com:465", "localhost.boese.test:465", "localhost:25"])
    await smtpMail(async () => connect, { server, account: "post@openahv.test", password: "x" })
      .send({ to: MAIL, template: "no_password" })
      .catch(() => {});
  assert.deepEqual(used, [
    ["mail.infomaniak.com", 465, "on"],
    ["mail.infomaniak.com", 465, "on"],
    ["localhost.boese.test", 465, "on"],
    ["localhost", 25, "off"],
  ]);
});

// ---- Texte ----------------------------------------------------------------------------------------------------------------------------------

const SAMPLES = {
  code: ["signup", "unlock", "recovery", "change_email", "organisation"].map((purpose) => ({ code: "123456", purpose, minutes: 10 })),
  password_reset: [{ token: "geheimer-teil", minutes: 10 }],
  account_blocked: [
    { rule: "", reason: "Jemand Fremdes hat sich angemeldet." },
    { rule: "R-3", reason: "" },
  ],
  account_unblocked: [{ rule: "", reason: "Das Gerät ist wieder da." }],
  sessions_ended: [{ rule: "", reason: "Ihr Laptop ist weg." }],
  invitation: [{ token: "geheimer-teil", organisation: "Beispiel-Hochschule", days: 14 }],
  person_revoked: [{ rule: "" }, { rule: "R-3" }],
  person_expires: [{ until: "2029-03-01T10:00:00.000Z" }],
  account_unused: [{ days: 30 }, { days: 7 }],
  backup_missing: [{ last: "2027-03-01T10:00:00.000Z" }],
  profile_hidden: [{ rule: "R-3" }],
  factors_reset: [{ from: "2027-03-04T10:00:00.000Z" }, { from: "2027-03-04T10:00:00.000Z", rule: "", reason: "Sie haben Ihr Gerät verloren." }],
};

test("jede Mail, die der Server verschickt, hat einen Text", () => {
  const root = new URL("../../src/", import.meta.url);
  const used = new Set();
  for (const file of readdirSync(root, { recursive: true }).filter((name) => name.endsWith(".js"))) {
    const text = readFileSync(new URL(file.replaceAll("\\", "/"), root), "utf8").replace(/^\s*(\/\/|\*).*$/gm, "");
    for (const [, name] of text.matchAll(/(?:queueMail\(\s*|template: |hint\(email, )"(\w+)"/g)) used.add(name);
  }
  assert.ok(used.size > 10 && used.has("account_exists") && used.has("factors_reset"));
  const known = new Set(Object.values(PARTS).flatMap((part) => Object.keys(part.mails ?? {})));
  assert.deepEqual(
    [...used].filter((name) => !known.has(name)),
    [],
  );
});

test("die Texte sind vollständig, ohne Gedankenstrich und Semikolon, und versprechen nichts über Fachwissen", async () => {
  await newServer();
  for (const name of Object.keys(PARTS.konten.mails)) {
    for (const data of SAMPLES[name] ?? [{}]) {
      const { subject, text } = mailText(name, data);
      const all = `${subject}\n${text}`;
      assert.doesNotMatch(all, /undefined|null|NaN|\[object/, name);
      assert.doesNotMatch(all, /[;–—ß]/, name);
      assert.doesNotMatch(all, /expert|verifizier|geprüft/i, name);
      assert.ok(subject.length <= 70, `${name}: Betreff mit ${subject.length} Zeichen`);
      for (const [address] of all.matchAll(/https?:\S+/g)) assert.ok(address.startsWith("https://openahv.test/"), address);
    }
  }
  assert.throws(() => mailText("gibt_es_nicht", {}), /keinen Text/);
});

test("wer gesperrt wird, liest beide Wege: den Einspruch im Konto, und die Meldung für alle, die nicht mehr hineinkommen", async () => {
  await newServer();
  const { text } = mailText("account_blocked", SAMPLES.account_blocked[0]);
  assert.match(text, /herunterladen und löschen: https:\/\/openahv\.test\/konto\n\n.*Sechs Monate lang können Sie dort Einspruch erheben/);
  assert.match(text, /nicht mehr in Ihr Konto\? Dann schreiben Sie uns: https:\/\/openahv\.test\/meldung\n/);
});

test("Geheimes steht im Link nach dem «#», und Zeiten sind Schweizer Zeit", async () => {
  await newServer();
  assert.match(mailText("password_reset", SAMPLES.password_reset[0]).text, /https:\/\/openahv\.test\/passwort#geheimer-teil\n/);
  assert.match(mailText("factors_reset", SAMPLES.factors_reset[0]).text, /Ab 4\. März 2027, 11:00 Uhr/);
});

test("Nachrichten füllen das Postfach nie: zehn je Konto und fünfzig für alle am Tag, der Rest wartet und geht nicht verloren", async () => {
  const server = await newServer();
  const work = async () => {
    for (let i = 0; i < 12; i += 1) {
      await sendQueued();
      advanceClock({ minutes: 5 });
    }
  };
  const to = (name) => server.mail.box.filter((mail) => mail.to === `${name}@beispiel.test`).length;
  await addMember("viel");
  await addMember("andere");
  await db.batch(Array.from({ length: 30 }, () => queueMail("factor_added", { member: "viel" })));
  await db.batch([queueMail("factor_added", { member: "andere" })]);
  await work();
  assert.deepEqual([to("viel"), to("andere")], [10, 1], "ein Konto hält die andern nicht auf");

  for (let person = 0; person < 6; person += 1) {
    await addMember(`p${person}`);
    await db.batch(Array.from({ length: 10 }, () => queueMail("factor_added", { member: `p${person}` })));
  }
  await work();
  assert.equal(server.mail.box.length, 50);
  await count("mail", { all: true }); // Codes zählen getrennt

  for (let day = 0; day < 3; day += 1) {
    advanceClock({ hours: 24 });
    await work();
  }
  assert.equal(server.mail.box.length, 91, "am Schluss ist jede angekommen");
  assert.equal(await db.value("SELECT count(*) FROM mail_queue"), 0);
});

test("was ans Team geht, wartet nie auf die Menge aller, und mehr als zehn am Tag bekommt auch dort niemand", async () => {
  const server = await newServer();
  const to = (name) => server.mail.box.filter((mail) => mail.to === `${name}@beispiel.test`).length;
  for (let person = 0; person < 5; person += 1) {
    await addMember(`p${person}`);
    await db.batch(Array.from({ length: 10 }, () => queueMail("factor_added", { member: `p${person}` })));
  }
  for (let i = 0; i < 3; i += 1) await sendQueued();
  assert.equal(server.mail.box.length, 50);
  await addMember("dienst", { role: "team" });
  await addMember("spaet");
  await db.batch([
    queueMail("factor_added", { member: "spaet" }),
    ...Array.from({ length: 12 }, () => queueMail("backup_missing", { member: "dienst" }, { last: clock.now() })),
  ]);
  await sendQueued();
  assert.deepEqual([to("dienst"), to("spaet")], [10, 0]);
  advanceClock({ hours: 25 });
  await sendQueued();
  assert.deepEqual([to("dienst"), to("spaet")], [12, 1]);
});

test("was ans Team geht, kommt vor allem, was schon wartet, auch vor Antworten an Leute ohne Konto", async () => {
  const server = await newServer();
  for (let person = 0; person < 3; person += 1) {
    await addMember(`p${person}`);
    await db.batch(Array.from({ length: 9 }, () => queueMail("factor_added", { member: `p${person}` })));
  }
  await addMember("dienst", { role: "team" });
  await db.run(
    `INSERT INTO ticket (id, code, secret_hash, client_key, kind, body, reply_email, due_at, created_at, updated_at)
     VALUES ('ohne-konto', 'T2TTTT', 'x', 'k', 'feedback', 'x', 'ohne@beispiel.test', 'x', 'x', 'x')`,
  );
  await db.batch([queueMail("factor_added", { ticket: "ohne-konto" }), queueMail("backup_missing", { member: "dienst" }, { last: clock.now() })]);
  await sendQueued();
  assert.equal(server.mail.box[0].to, "dienst@beispiel.test");
  assert.equal(server.mail.box.length, 20, "der Rest kommt fünf Minuten später");
});

test("ging eine Nachricht nicht hinaus, zählt sie nicht", async () => {
  const server = await newServer();
  await addMember("a");
  server.mail.fail = new Error("weg");
  await db.batch(Array.from({ length: 10 }, () => queueMail("factor_added", { member: "a" })));
  await assert.rejects(sendQueued());
  server.mail.fail = null;
  advanceClock({ minutes: 6 });
  await sendQueued();
  assert.equal(server.mail.box.length, 10);
});

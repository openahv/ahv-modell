// Aus einer Meldung wird ein Gespräch: Antwort lesen, zurückschreiben, wieder öffnen, zurückziehen.

import assert from "node:assert/strict";
import { test } from "node:test";
import { clock, db, secondDb } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { read, send, teamMember, write } from "../hilfe/meldung.js";
import { newServer } from "../hilfe/server.js";

const row = (code) => db.one("SELECT * FROM ticket WHERE code = ?", code);

test("die Person sieht «Team OpenAHV», nie einen Namen und nie, wer entschieden hat", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server, "zuständig");
  const sent = await send(server);
  const answer = await team.decide(sent.code, { do: "close", result: "explained", message: "Der Wert ist teuerungsbereinigt." });
  assert.equal(answer.status, 200, answer.text);
  const ticket = await read(server, sent);
  assert.deepEqual(ticket.messages, [{ author: "team", body: "Der Wert ist teuerungsbereinigt.", created_at: clock.now() }]);
  assert.deepEqual([ticket.state, ticket.result, ticket.new_answer], ["closed", "explained", true]);
  assert.equal(ticket.delete_on, clock.plus({ days: 365 }).slice(0, 10));
  assert.ok(!JSON.stringify(ticket).includes("zuständig"));
  assert.equal((await read(server, sent)).new_answer, false, "beim zweiten Mal ist sie nicht mehr neu");
});

test("eine Nachricht öffnet die Meldung wieder, mit neuer Frist und ohne Löschtag", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const sent = await send(server);
  await team.decide(sent.code, { do: "close", result: "explained", message: "So ist es gemeint." });
  assert.equal((await team.inbox()).total, 0);
  advanceClock({ days: 3 });
  const answer = await write(server, sent, "Ich bin nicht einverstanden.");
  assert.equal(answer.status, 201, answer.text);
  assert.deepEqual([answer.body.state, answer.body.delete_on, answer.body.due_at], ["in_progress", null, clock.plus({ days: 7 })]);
  const team2 = await signIn("team");
  const inbox = (await server.call("GET", "/admin/inbox", null, { cookie: team2 })).body;
  assert.deepEqual([inbox.total, inbox.items[0].details.reason], [1, "person_wrote"]);
  const { closed_at, decided_by } = await row(sent.code);
  assert.deepEqual([closed_at, decided_by], [null, null]);
});

test("solange niemand geantwortet hat, ändert eine Ergänzung die Frist nicht", async () => {
  const server = await newServer({ stage: 1 });
  const sent = await send(server);
  advanceClock({ days: 2 });
  const { body } = await write(server, sent, "Noch etwas dazu.");
  assert.deepEqual([body.state, body.due_at], ["new", sent.due_at]);
});

test("dieselbe Nachricht zweimal gesendet steht einmal da und öffnet nichts nochmals", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const sent = await send(server);
  await Promise.all([1, 2, 3].map(() => write(server, sent, "Noch etwas dazu.")));
  assert.equal((await read(server, sent)).messages.length, 1);
  await team.decide(sent.code, { do: "close", result: "no_action", message: "Danke." });
  // Dasselbe nach einer Antwort des Teams ist eine neue Nachricht
  await write(server, sent, "Noch etwas dazu.");
  const ticket = await read(server, sent);
  assert.deepEqual(
    ticket.messages.map(({ author }) => author),
    ["sender", "team", "sender"],
  );
  assert.equal(ticket.state, "in_progress");
});

test("zurückziehen löscht Text und Verlauf, und eine Sicherung bringt sie nicht wieder", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const sent = await send(server);
  await team.decide(sent.code, { do: "answer", message: "Wir schauen es an." });
  const { id } = await row(sent.code);
  assert.equal((await server.call("POST", `/tickets/${sent.code}/withdraw`, { secret: sent.secret })).status, 204);
  assert.equal(await db.value("SELECT (SELECT count(*) FROM ticket) + (SELECT count(*) FROM ticket_message)"), 0);
  assert.equal(await secondDb.value("SELECT what FROM stop_list WHERE subject = ?", id), "erased");
  await read(server, sent, 404);
});

test("steht dazu schon eine öffentliche Zeile, bleibt nur sie, unter einer neuen Kennung", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const sent = await send(server, { reply_email: "a@beispiel.test" });
  await team.decide(sent.code, {
    do: "close",
    result: "fixed",
    message: "Behoben, danke.",
    outcome: "Die Beschriftung nennt jetzt die Einheit.",
    outcome_public: true,
  });
  const before = await row(sent.code);
  assert.equal((await server.call("POST", `/tickets/${sent.code}/withdraw`, { secret: sent.secret })).status, 204);
  const after = await row(sent.code);
  assert.notEqual(after.id, before.id, "die alte Kennung steht in der Löschliste");
  assert.deepEqual(
    [after.body, after.context, after.reply_email, after.member_id, after.outcome, after.outcome_public],
    [null, "{}", null, null, "Die Beschriftung nennt jetzt die Einheit.", 1],
  );
  assert.equal(await db.value("SELECT count(*) FROM ticket_message"), 0);
  await read(server, sent, 404);
  const { body } = await server.call("GET", "/public/outcomes");
  assert.equal(body.items.length, 1);
});

test("zieht jemand zurück, solange der Fall offen ist, sieht das Team noch, um welche öffentliche Zeile es geht", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const sent = await send(server);
  await team.decide(sent.code, { do: "answer", message: "Danke.", outcome: "Die Legende ist verdeckt.", outcome_public: true });
  await server.call("POST", `/tickets/${sent.code}/withdraw`, { secret: sent.secret });
  assert.deepEqual(
    (await team.inbox()).items.map(({ ref, title }) => [ref, title]),
    [[sent.code, "Die Legende ist verdeckt."]],
  );
  assert.equal((await team.look(sent.code)).title, "Die Legende ist verdeckt.");
  assert.equal((await team.decide(sent.code, { do: "close", result: "fixed" })).status, 200, "ohne Satz, denn niemand wartet mehr");
});

test("ein Beleg lässt sich nicht zurückziehen, solange der Fall offen ist oder mit Verbergen endete", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const withdraw = async (sent) => (await server.call("POST", `/tickets/${sent.code}/withdraw`, { secret: sent.secret })).status;
  const threat = await send(server, { kind: "threat", subject: "vorschlag:K7M2QX/1" });
  assert.equal(await withdraw(threat), 409);
  await team.decide(threat.code, { do: "close", result: "hidden", message: "Wir haben es verborgen." });
  assert.equal(await withdraw(threat), 409);
  const insult = await send(server, { kind: "insult", subject: "vorschlag:ABCDEF/1" });
  await team.decide(insult.code, { do: "close", result: "kept", message: "Das ist harte Kritik und erlaubt." });
  assert.equal(await withdraw(insult), 204);
});

test("nach dem Anmelden sagt die Seite, welche Meldung eine neue Antwort hat, und «Meine Daten» enthält alles", async () => {
  const server = await newServer({ stage: 2 });
  await addMember("p1");
  const cookie = await signIn("p1");
  const team = await teamMember(server);
  const sent = await send(server, { with_account: true, reply_email: "privat@beispiel.test" }, { cookie });
  await send(server, { with_account: true, subject: "seite:start" }, { cookie });
  await team.decide(sent.code, { do: "answer", message: "Danke, wir schauen es an." });
  const notices = async () => (await server.call("GET", "/session", null, { cookie })).body.member.notices;
  assert.deepEqual(await notices(), [{ kind: "ticket_answered", code: sent.code }]);
  await server.call("POST", `/tickets/${sent.code}/read`, {}, { cookie });
  assert.deepEqual(await notices(), []);
  const { tickets } = (await server.call("GET", "/account/export", null, { cookie })).body.meldungen;
  assert.equal(tickets.length, 2);
  const answered = tickets.find(({ code }) => code === sent.code);
  assert.equal(answered.reply_email, "privat@beispiel.test");
  assert.equal(answered.messages.length, 1);
});

test("eine lange Liste kommt in Stücken, die neuste zuerst, keine doppelt", async () => {
  const server = await newServer({ stage: 1 });
  await addMember("p1");
  const cookie = await signIn("p1");
  for (let i = 0; i < 53; i += 1) {
    await send(server, { with_account: true, subject: `seite:s${i}` }, { cookie });
    if (i % 2) advanceClock({ seconds: 1 });
  }
  const first = (await server.call("GET", "/tickets", null, { cookie })).body;
  const second = (await server.call("GET", `/tickets?cursor=${encodeURIComponent(first.next)}`, null, { cookie })).body;
  assert.deepEqual([first.items.length, second.items.length, second.next], [50, 3, null]);
  assert.equal(new Set([...first.items, ...second.items].map(({ code }) => code)).size, 53);
  assert.equal(first.items[0].subject, "seite:s52");
  assert.equal((await server.call("GET", "/tickets?cursor=unsinn", null, { cookie })).status, 422);
});

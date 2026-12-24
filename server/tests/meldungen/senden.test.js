// Eine Meldung kommt an: mit und ohne Konto, doppelt gesendet, mit Dingen, die niemand senden soll, und viele auf einmal.

import assert from "node:assert/strict";
import { test } from "node:test";
import { solvePuzzle } from "../../../web/static/js/plattform/raetsel.js";
import { clock, db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { read, report, send, teamMember, write } from "../hilfe/meldung.js";
import { newServer } from "../hilfe/server.js";

const stored = (code) => db.one("SELECT * FROM ticket WHERE code = ?", code);

test("gespeichert ist genau, was in der Anfrage steht, und die Person liest es mit ihrem Link", async () => {
  const server = await newServer({ stage: 1 });
  const context = {
    page: "rechner",
    setting: { scenario: "low", values: { rentenalter: 66 } },
    model_version: "2.0.0, aaaaaaa",
    device: "Firefox 150 auf Windows, Fenster 1280 mal 800",
    chat: { question: "Wie lange reicht das Geld?", answer: "Bis 2040.", citations: [{ title: "Rechner", address: "rechner.html" }], runs: [] },
  };
  const sent = await send(server, { kind: "wrong_answer", subject: "ki", body: "  Das stimmt nicht.  ", context });
  assert.match(sent.secret, /^[0-9a-f]{32}$/);
  const ticket = await read(server, sent);
  assert.deepEqual(
    { ...ticket, code: "", created_at: "" },
    {
      code: "",
      kind: "wrong_answer",
      subject: "ki",
      body: "Das stimmt nicht.",
      context,
      state: "new",
      due_at: clock.plus({ days: 7 }),
      wants_reply: true,
      new_answer: false,
      result: null,
      outcome: "",
      github_issue: null,
      fixed_version: null,
      delete_on: null,
      created_at: "",
      messages: [],
    },
  );
  const row = await stored(sent.code);
  assert.equal(row.member_id, null);
  assert.equal(row.reply_email, null);
  assert.ok(!JSON.stringify(row).includes(sent.secret), "der Schlüssel steht nirgends in der Datenbank");
});

test("vom Konto weiss eine Meldung nur, wenn die Person es will", async () => {
  const server = await newServer({ stage: 1 });
  await addMember("p1");
  const cookie = await signIn("p1");
  const without = await send(server, {}, { cookie });
  const withIt = await send(server, { with_account: true }, { cookie });
  assert.equal((await stored(without.code)).member_id, null);
  assert.equal((await stored(withIt.code)).member_id, "p1");
  const { body } = await server.call("GET", "/tickets", null, { cookie });
  assert.deepEqual(
    body.items.map(({ code }) => code),
    [withIt.code],
  );
  // Ohne Anmeldung bleibt der Wunsch ohne Wirkung
  assert.equal((await stored((await send(server, { with_account: true })).code)).member_id, null);
});

test("dieselbe Meldung nochmals gesendet: ein Eintrag, dieselbe Antwort, der neuste Text", async () => {
  const server = await newServer({ stage: 1 });
  const first = report({ body: "Erster Text" });
  const one = await send(server, first);
  advanceClock({ minutes: 1 });
  assert.deepEqual(await send(server, first), one, "Kennung und Schlüssel kommen nochmals, denn die erste Antwort ging verloren");
  assert.deepEqual(await send(server, { ...first, body: "Zweiter Text" }), one);
  assert.equal(await db.value("SELECT count(*) FROM ticket"), 1);
  assert.equal((await read(server, one)).body, "Zweiter Text");

  // Das Team hatte den Text schon offen. Dann bleibt er, und der neue steht darunter
  const team = await teamMember(server);
  await team.call("POST", `/admin/tickets/${one.code}`, { do: "take" });
  assert.deepEqual(await send(server, { ...first, body: "Dritter Text" }), one);
  await send(server, { ...first, body: "Dritter Text" });
  const ticket = await read(server, one);
  assert.equal(ticket.body, "Zweiter Text");
  assert.deepEqual(
    ticket.messages.map(({ author, body }) => [author, body]),
    [["sender", "Dritter Text"]],
  );
});

test("hat das Team sie schon offen und die Person mehr als den Text geändert, ist es eine eigene Meldung", async () => {
  const server = await newServer({ stage: 1 });
  const first = report({ body: "Ich komme an fremde Daten." });
  const one = await send(server, first);
  await (await teamMember(server)).call("POST", `/admin/tickets/${one.code}`, { do: "take" });
  const changed = { ...first, kind: "security", subject: "", reply_email: "person@beispiel.test" };
  const two = await send(server, changed);
  assert.notEqual(two.code, one.code);
  assert.deepEqual(await send(server, changed), two, "auch sie gibt es nur einmal");
  const rows = await db.all("SELECT kind, subject, body, reply_email FROM ticket ORDER BY rowid");
  assert.deepEqual(
    rows.map((row) => ({ ...row })),
    [
      { kind: "wrong_number", subject: "seite:rechner", body: "Ich komme an fremde Daten.", reply_email: null },
      { kind: "security", subject: "", body: "Ich komme an fremde Daten.", reply_email: "person@beispiel.test" },
    ],
  );
});

test("dieselbe Meldung zweimal im selben Moment gibt einen Eintrag", async () => {
  const server = await newServer({ stage: 1 });
  const body = report();
  const answers = await Promise.all([1, 2, 3, 4].map(() => send(server, body)));
  assert.equal(new Set(answers.map(({ code }) => code)).size, 1);
  assert.equal(await db.value("SELECT count(*) FROM ticket"), 1);
});

test("hundert Meldungen kommen alle an, jede mit eigener Kennung und eigenem Schlüssel", async () => {
  const server = await newServer({ stage: 1 });
  const answers = await Promise.all(
    Array.from({ length: 100 }, (_, index) => send(server, { body: `Meldung ${index}`, subject: `seite:s${index}` })),
  );
  assert.equal(new Set(answers.map(({ code }) => code)).size, 100);
  assert.equal(new Set(answers.map(({ secret }) => secret)).size, 100);
  const texts = (await db.all("SELECT body FROM ticket")).map(({ body }) => body);
  assert.equal(new Set(texts).size, 100);
});

test("eine AHV-Nummer nimmt der Server nirgends an", async () => {
  const server = await newServer({ stage: 1 });
  const refused = async (more, field) => {
    const answer = await server.call("POST", "/tickets", report(more));
    assert.deepEqual([answer.status, answer.body.error.field], [422, field]);
  };
  await refused({ body: "Meine Nummer ist 756.1234.5678.97, bitte prüfen" }, "body");
  await refused({ body: "Meine Nummer ist 7561234567897" }, "body");
  await refused({ context: { chat: { question: "Ich bin 756 1234 5678 97", answer: "…" } } }, "context");
  await refused({ kind: "threat", subject: "person:x", reporter_name: "756-1234-5678-97" }, "reporter_name");
  assert.equal(await db.value("SELECT count(*) FROM ticket"), 0);
  const sent = await send(server);
  assert.equal((await write(server, sent, "756.1234.5678.97")).status, 422);
});

test("was nicht passt, lehnt der Server ab und nennt das Feld", async () => {
  const server = await newServer({ stage: 1 });
  const cases = [
    [{ body: "   " }, "body"],
    [{ kind: "appeal" }, "kind"],
    [{ reporter_name: "Beispielperson A" }, "reporter_name"], // bei einer falschen Zahl braucht es keinen Namen
    [{ subject: "https://openahv.test/entwurf#geheim" }, "subject"],
    [{ subject: "seite:rechner#s=low" }, "subject"],
    [{ context: { ip: "203.0.113.7" } }, "context.ip"],
    [{ reply_email: "keine Adresse" }, "reply_email"],
  ];
  for (const [more, field] of cases) {
    const answer = await server.call("POST", "/tickets", report(more), { address: `10.9.0.${cases.findIndex(([entry]) => entry === more)}` });
    assert.deepEqual([answer.status, answer.body.error.field], [422, field], JSON.stringify(more));
  }
});

test("zieht das Team die Notbremse, kommt nur noch durch, was Personen, Daten und Sicherheit betrifft", async () => {
  const server = await newServer({ stage: 1 });
  const before = await send(server);
  await db.run("UPDATE switch SET is_on = 0 WHERE name = 'tickets'");
  for (const kind of ["feedback", "wrong_number", "wrong_answer", "broken", "barrier"]) {
    const answer = await server.call("POST", "/tickets", report({ kind }));
    assert.deepEqual([answer.status, answer.body.error.code], [503, "paused"], kind);
  }
  await send(server, { kind: "threat", subject: "vorschlag:K7M2QX/1" });
  await send(server, { kind: "data_request", subject: "" });
  await send(server, { kind: "security", subject: "" });
  // Wer schon gemeldet hat, liest und schreibt weiter
  await read(server, before);
  assert.equal((await write(server, before, "Noch etwas dazu")).status, 201);
});

test("nach fünf Meldungen vom selben Anschluss rechnet der Browser, nach fünfzig ist Schluss", async () => {
  const server = await newServer({ stage: 1 });
  const address = "203.0.113.50";
  for (let i = 0; i < 5; i += 1) await send(server, {}, { address });
  const sixth = await server.call("POST", "/tickets", report(), { address });
  assert.deepEqual([sixth.status, sixth.body.error.code], [429, "task_needed"]);
  await send(server); // ein anderer Anschluss merkt nichts davon
});

test("ist diese Grenze erreicht, kann man trotzdem noch antworten: mit einer gelösten Rechenaufgabe", async () => {
  const server = await newServer({ stage: 1 });
  const address = "203.0.113.51";
  let sent;
  for (let i = 0; i < 5; i += 1) sent = await send(server, {}, { address });
  const answer = (more = {}) => server.call("POST", `/tickets/${sent.code}/messages`, { secret: sent.secret, body: "2035", ...more }, { address });
  const refused = await answer();
  assert.deepEqual([refused.status, refused.body.error.code], [429, "task_needed"]);
  assert.equal((await answer({ task: await solvePuzzle(refused.body.error.task) })).status, 201);
});

test("läuft die Anmeldung beim Schreiben ab, sagt der Server, dass die Meldung an keinem Konto hängt", async () => {
  const server = await newServer({ stage: 1 });
  await addMember("p1");
  assert.equal((await send(server, { with_account: true }, { cookie: await signIn("p1") })).with_account, true);
  assert.equal((await send(server, { with_account: true })).with_account, false);
});

test("mit falschem Schlüssel sieht es aus, als gäbe es die Meldung nicht", async () => {
  const server = await newServer({ stage: 1 });
  await addMember("p1");
  await addMember("p2");
  const sent = await send(server, { with_account: true }, { cookie: await signIn("p1") });
  const foreign = { cookie: await signIn("p2") };
  const missing = await server.call("POST", "/tickets/ZZZZZZ/read", { secret: sent.secret });
  assert.equal(missing.status, 404);
  for (const [body, options] of [
    [{ secret: "0".repeat(32) }, {}],
    [{}, {}],
    [{ secret: "" }, foreign],
    [{}, foreign],
  ]) {
    for (const path of ["read", "withdraw"]) {
      const answer = await server.call("POST", `/tickets/${sent.code}/${path}`, body, options);
      assert.deepEqual([answer.status, answer.body], [404, missing.body], path);
    }
    assert.equal((await server.call("POST", `/tickets/${sent.code}/messages`, { ...body, body: "x" }, options)).status, 404);
  }
  // Angemeldet braucht es den Schlüssel nicht
  assert.equal((await server.call("POST", `/tickets/${sent.code}/read`, {}, { cookie: await signIn("p1") })).status, 200);
});

test("der Stand mehrerer Meldungen auf einmal: Fremdes und Gelöschtes fehlt einfach", async () => {
  const server = await newServer({ stage: 1 });
  const [a, b] = [await send(server), await send(server, { subject: "seite:start" })];
  const team = await teamMember(server);
  await team.decide(b.code, { do: "answer", message: "Wir schauen es an." });
  const { body } = await server.call("POST", "/tickets/states", {
    items: [
      { code: a.code, secret: a.secret },
      { code: b.code, secret: b.secret },
      { code: a.code, secret: b.secret },
      { code: "ZZZZZZ", secret: "x" },
    ],
  });
  assert.deepEqual(
    body.items.toSorted((x, y) => Number(x.new_answer) - Number(y.new_answer)),
    [
      { code: a.code, state: "new", new_answer: false },
      { code: b.code, state: "in_progress", new_answer: true },
    ],
  );
  await read(server, b);
  const again = await server.call("POST", "/tickets/states", { items: [{ code: b.code, secret: b.secret }] });
  assert.equal(again.body.items[0].new_answer, false, "gelesen");
});

// Der Eingang des Teams: Was gehört zusammen, was ist wie dringend, und was geschieht mit einem Entscheid, wenn zwei Personen oder die Zeit dazwischenkommen?

import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyTicketsFrom, urgentOpen } from "../../src/meldungen/offen.js";
import { clock, db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { read, send, teamMember, write } from "../hilfe/meldung.js";
import { newServer } from "../hilfe/server.js";

const many = (count, run) => Promise.all(Array.from({ length: count }, (_, index) => run(index)));
const log = () => db.all("SELECT actor_id, action, object, reason FROM audit_log ORDER BY id");

test("hundert Meldungen gegen dasselbe sind ein Fall mit einem Zähler", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  // Gründe zu einem Inhalt gehören zusammen, egal welcher Grund und welche Fassung
  await many(100, (i) => send(server, { kind: i % 2 ? "insult" : "threat", subject: `vorschlag:K7M2QX/${1 + (i % 3)}`, body: `Grund ${i}` }));
  await many(20, (i) => send(server, { subject: "grafik:fonds", body: i % 2 ? "Falsch" : " falsch " }));
  await many(3, () => send(server, { kind: "data_request", subject: "", body: "Bitte meine Daten löschen." }));
  const { items, total, minutes } = await team.inbox();
  assert.equal(total, 5, "ein Vorschlag, eine Grafik, und jede Bitte um Daten für sich");
  assert.deepEqual(
    items.map(({ count }) => count).toSorted((a, b) => b - a),
    [100, 20, 1, 1, 1],
  );
  assert.equal(
    minutes,
    items.reduce((sum, one) => sum + one.minutes, 0),
  );
  assert.ok(items.find(({ count }) => count === 100).minutes < 20, "hundert gleiche kosten nicht hundertmal so viel Zeit");
});

test("verschiedene Meldungen zur selben Grafik sind verschiedene Fälle, zur selben Zahl oder Störung einer", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const counts = async (more) => {
    for (const body of ["Die Farbe fehlt.", "2030 ist zu hoch.", "Die Quelle ist alt.", "Der Titel verspricht zu viel."])
      await send(server, { ...more, body });
    return (await team.inbox()).items.filter(({ details }) => details.subject === more.subject).map(({ count }) => count);
  };
  assert.deepEqual(await counts({ kind: "wrong_number", subject: "grafik:fonds" }), [1, 1, 1, 1]);
  assert.deepEqual(await counts({ kind: "barrier", subject: "seite:rechner" }), [1, 1, 1, 1]);
  assert.deepEqual(await counts({ kind: "wrong_number", subject: "wert:fund_ratio/base/2050" }), [4]);
  assert.deepEqual(await counts({ kind: "broken", subject: "seite:daten" }), [4], "sonst weckte eine Störung nie jemanden");
});

test("dieselbe Stelle, aber ein anderer Grund, ist ein anderer Fall", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  await send(server, { kind: "wrong_number", subject: "grafik:fonds" });
  await send(server, { kind: "broken", subject: "grafik:fonds" });
  await send(server, { kind: "wrong_number", subject: "grafik:renten" });
  assert.equal((await team.inbox()).total, 3);
});

test("bei der KI zählt die Frage, und ohne Stelle zählt der Text", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const wrong = (question) =>
    send(server, { kind: "wrong_answer", subject: "ki:antwort", context: { chat: { question, answer: "…" } }, body: "Falsch." });
  await wrong("Wie lange reicht das Geld?");
  await wrong("wie lange  reicht das Geld?");
  await wrong("Wann kommt die 13. Rente?");
  assert.deepEqual((await team.inbox()).items.map(({ count }) => count).toSorted(), [1, 2]);
  await send(server, { kind: "broken", subject: "", body: "Der Knopf geht nicht." });
  await send(server, { kind: "broken", subject: "", body: "Die Karte ist leer." });
  await send(server, { kind: "broken", subject: "", body: "Die Karte ist leer. " });
  assert.deepEqual((await team.inbox()).items.map(({ count }) => count).toSorted(), [1, 1, 2, 2]);
  assert.ok(
    !(await db.all("SELECT case_key FROM ticket")).some(({ case_key }) => case_key.includes("reicht")),
    "vom Text steht dort nur ein Prüfwert",
  );
});

test("Rückmeldungen ohne Wunsch nach einer Antwort liest das Team auf einmal, die anderen einzeln", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  await many(12, (i) => send(server, { kind: "feedback", subject: `seite:s${i}`, body: `Idee ${i}`, wants_reply: false }));
  await send(server, { kind: "feedback", body: "Können Sie das auf Französisch anbieten?" });
  await send(server, { kind: "feedback", body: "  Können sie das auf   französisch anbieten?" }); // kopiert
  await send(server, { kind: "feedback", body: "Wer steckt dahinter?" });
  const { items } = await team.inbox();
  assert.deepEqual(
    items.map(({ count }) => count).toSorted((a, b) => b - a),
    [12, 2, 1],
  );
  const reading = items.find(({ count }) => count === 12);
  const { details } = await team.look(reading.ref);
  assert.equal(details.reports.length, 12);
  assert.equal((await team.decide(reading.ref, { do: "close", result: "no_action" })).status, 200, "gelesen, ohne dass jemand schreiben muss");
  assert.equal((await team.inbox()).total, 2);
});

test("der Eingang steht nach Fristen, und jede Art hat die Frist aus dem Konzept", async () => {
  const server = await newServer({ stage: 1, now: "2027-03-05T10:00:00.000Z" }); // ein Freitag
  const team = await teamMember(server);
  const wanted = {
    threat: "2027-03-06T10:00:00.000Z",
    private_data: "2027-03-06T10:00:00.000Z",
    identity: "2027-03-06T10:00:00.000Z",
    data_request: "2027-03-06T10:00:00.000Z",
    security: "2027-03-06T10:00:00.000Z",
    insult: "2027-03-09T10:00:00.000Z", // zwei Arbeitstage: Montag und Dienstag
    rule: "2027-03-09T10:00:00.000Z",
    unlawful: "2027-03-09T10:00:00.000Z",
    wrong_number: "2027-03-12T10:00:00.000Z",
    wrong_answer: "2027-03-12T10:00:00.000Z",
    broken: "2027-03-12T10:00:00.000Z",
    barrier: "2027-03-12T10:00:00.000Z",
    feedback: "2027-03-19T10:00:00.000Z",
  };
  for (const [index, [kind, due]] of Object.entries(wanted).reverse().entries())
    assert.equal((await send(server, { kind, subject: `seite:s${index}` })).due_at, due, kind);
  const { items } = await team.inbox();
  assert.deepEqual(
    items.map(({ due_at }) => due_at),
    Object.values(wanted),
  );
  assert.deepEqual(
    items.slice(0, 5).map(({ urgency }) => urgency),
    Array(5).fill("now"),
  );
});

test("in den Ferien rückt eine Frist auf den Tag danach, Dringendes nie", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  assert.equal((await team.call("PUT", "/admin/settings/away_until", { value: "2027-03-20", reason: "Ferien" })).status, 204);
  const normal = await send(server);
  const urgent = await send(server, { kind: "threat", subject: "person:a" });
  assert.equal(normal.due_at, "2027-03-21T00:00:00.000Z", "die Quittung sagt es schon");
  assert.equal(urgent.due_at, clock.plus({ hours: 24 }));
  assert.equal((await read(server, normal)).due_at, normal.due_at);
  assert.deepEqual(
    (await team.inbox()).items.map(({ due_at }) => due_at),
    [urgent.due_at, normal.due_at],
  );
});

test("was vor den Ferien fällig ist, bleibt vorher fällig", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const due = (await send(server)).due_at.slice(0, 10);
  const day = (days) => clock.plus({ days }, `${due}T00:00:00.000Z`).slice(0, 10);
  const away = async (from, until) => {
    await team.call("PUT", "/admin/settings/away_from", { value: from, reason: "Ferien" });
    await team.call("PUT", "/admin/settings/away_until", { value: until, reason: "Ferien" });
    return (await team.inbox()).items[0].due_at.slice(0, 10);
  };
  assert.equal(await away(day(1), day(5)), due, "beginnt am Tag danach");
  assert.equal(await away(due, day(5)), day(6), "beginnt am selben Tag");
  assert.equal(await away(day(-5), due), day(1), "endet am selben Tag");
  assert.equal(await away(day(-5), day(-1)), due, "ist schon vorbei");
  assert.equal(await away("", ""), due);
});

test("eine Drohung versteckt sich nie hinter einer harmlosen Meldung, auch nicht in den Ferien", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  await team.call("PUT", "/admin/settings/away_until", { value: clock.plus({ days: 20 }).slice(0, 10), reason: "Ferien" });
  await send(server, { kind: "rule", subject: "vorschlag:K7M2QX/1", body: "Das ist Werbung." });
  advanceClock({ minutes: 1 });
  const threat = await send(server, { kind: "threat", subject: "vorschlag:K7M2QX/2", body: "Darin steht eine Drohung." });
  const [item] = (await team.inbox()).items;
  const found = await team.look(threat.code);
  for (const one of [item, found]) {
    assert.deepEqual([one.ref, one.count, one.urgency, one.details.kind], [threat.code, 2, "now", "threat"]);
    assert.equal(one.due_at, threat.due_at, "Dringendes rückt nie nach hinten");
  }
});

test("Dringendes steht zuerst, auch wenn fünfzig andere früher fällig sind, und der Rest kommt auf der nächsten Seite", async () => {
  const server = await newServer({ stage: 1 });
  await many(50, (i) => send(server, { kind: "feedback", subject: "", body: `Frage ${i}` }));
  await many(20, () => send(server, { kind: "security", subject: "", body: "Your site has no header X." })); // ein Werkzeug, zwanzigmal
  advanceClock({ days: 13, hours: 12 });
  const team = await teamMember(server);
  const threat = await send(server, { kind: "threat", subject: "", body: "Darin steht eine Drohung." });
  const first = await team.inbox();
  assert.deepEqual([first.total, first.items.length, first.next], [52, 50, "50"]);
  assert.deepEqual(
    first.items.slice(0, 2).map(({ details, count }) => [details.kind, count]),
    [
      ["security", 20],
      ["threat", 1],
    ],
  );
  assert.equal(first.items[1].ref, threat.code);
  const rest = (await team.call("GET", "/admin/inbox?cursor=50")).body;
  assert.deepEqual([rest.items.length, rest.next], [2, null]);
  assert.equal(new Set([...first.items, ...rest.items].map(({ ref }) => ref)).size, 52);
  assert.equal((await team.call("GET", "/admin/inbox?cursor=x")).status, 422);
});

test("drei gleiche Störungen an einem Tag sind dringend", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const urgency = async () => (await team.inbox()).items[0].urgency;
  await many(2, () => send(server, { kind: "broken" }));
  assert.equal(await urgency(), "normal");
  await send(server, { kind: "broken" });
  assert.equal(await urgency(), "now");
  advanceClock({ hours: 25 });
  const cookie = await signIn("team");
  assert.equal((await server.call("GET", "/admin/inbox", null, { cookie })).body.items[0].urgency, "normal");
});

test("ein Entscheid gilt für alle gleichen Meldungen, und jede Person bekommt dieselbe Antwort", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const sent = await many(30, (i) => send(server, { body: `Falsch ${i}`, reply_email: i < 2 ? `p${i}@beispiel.test` : null }));
  const answer = await team.decide(sent[0].code, { do: "close", result: "explained", message: "Der Wert ist teuerungsbereinigt." });
  assert.equal(answer.status, 200, answer.text);
  for (const one of sent) {
    const ticket = await read(server, one);
    assert.deepEqual([ticket.state, ticket.messages.length], ["closed", 1]);
  }
  assert.equal((await team.inbox()).total, 0);
  assert.equal(await db.value("SELECT count(*) FROM mail_queue WHERE template = 'ticket_answered'"), 2, "eine Mail nur an die mit Adresse");
  const entries = await log();
  assert.deepEqual(entries, [
    {
      actor_id: "team",
      action: "ticket.close",
      object: `meldung:${(await db.one("SELECT code FROM ticket ORDER BY created_at, id")).code}`,
      reason: "erklärt, 30 Meldungen",
    },
  ]);
});

test("was nach dem Nachsehen kam, bleibt offen: Niemand schliesst etwas, das er nicht gelesen hat", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const first = await send(server);
  const { details } = await team.look(first.code);
  advanceClock({ minutes: 1 });
  const second = await send(server, { body: "Bei mir auch, und dazu noch etwas ganz anderes" });
  const decide = (code) => team.call("POST", `/admin/tickets/${code}`, { do: "close", result: "explained", message: "Erklärt.", seen: details.seen });
  assert.equal((await decide(first.code)).status, 200);
  assert.deepEqual([(await read(server, first)).state, (await read(server, second)).state], ["closed", "new"]);
  assert.equal((await decide(second.code)).status, 409, "diese hat noch niemand gesehen");
  // Schreibt die Person selbst noch etwas, gilt dasselbe
  const { details: fresh } = await team.look(second.code);
  advanceClock({ minutes: 1 });
  await write(server, second, "Halt, noch etwas!");
  const late = await team.call("POST", `/admin/tickets/${second.code}`, { do: "close", result: "explained", message: "Erklärt.", seen: fresh.seen });
  assert.equal(late.status, 409);
  assert.equal(
    (await team.call("POST", `/admin/tickets/${second.code}`, { do: "close", result: "explained", message: "x" })).body.error.field,
    "seen",
  );
});

test("mehr als fünfzig in einem Fall: Geschlossen wird, was das Team sah, und was Wort für Wort dasselbe sagt", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const close = { do: "close", result: "explained", message: "So ist es gemeint." };
  const sent = [];
  for (let i = 0; i < 60; i += 1) {
    sent.push(await send(server, { body: `Beobachtung ${i}` }));
    advanceClock({ seconds: 1 });
  }
  await write(server, sent[0], "Noch etwas dazu."); // danach ist der neuste Stand jünger als alle sechzig
  const found = await team.look(sent[0].code);
  assert.deepEqual([found.count, found.details.reports.length], [60, 50]);
  assert.equal((await team.decide(sent[0].code, close)).status, 200);
  assert.deepEqual([(await read(server, sent[49])).state, (await read(server, sent[50])).state], ["closed", "new"]);
  assert.equal((await team.inbox()).items[0].count, 10, "der Rest liegt noch da, damit ihn jemand liest");
  // Hundertmal derselbe Text geht in einem Zug. Wer noch etwas dazu schrieb, bleibt offen
  const same = [];
  for (let i = 0; i < 100; i += 1) {
    same.push(await send(server, { subject: "grafik:fonds", body: i % 2 ? "Falsch!" : " falsch! " }));
    advanceClock({ seconds: 1 });
  }
  await write(server, same[70], "Bei mir steht 2040.");
  await team.decide(same[0].code, close);
  const left = (await team.inbox()).items.find(({ details }) => details.subject === "grafik:fonds");
  assert.deepEqual([left.ref, left.count], [same[70].code, 1]);
});

test("nur die genannten Meldungen eines Falls lassen sich einzeln entscheiden", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const sent = [];
  for (let i = 0; i < 4; i += 1) sent.push(await send(server, { body: `Falsch ${i}` }));
  await team.decide(sent[0].code, { do: "close", result: "explained", message: "Nur für zwei.", codes: [sent[1].code, sent[3].code] });
  const states = await Promise.all(sent.map(async (one) => (await read(server, one)).state));
  assert.deepEqual(states, ["new", "closed", "new", "closed"]);
  assert.equal((await team.inbox()).items[0].count, 2);
});

test("zwei Personen im Team: Wer den Fall offen hat, hält ihn eine Viertelstunde", async () => {
  const server = await newServer({ stage: 1 });
  const [a, b] = [await teamMember(server, "a"), await teamMember(server, "b")];
  const [one, two] = [await send(server), await send(server, { subject: "seite:start" })];
  const take = (who, code, more = {}) => who.call("POST", `/admin/tickets/${code}`, { do: "take", ...more });
  assert.equal((await take(a, one.code)).status, 200);
  assert.equal((await b.inbox()).items.find(({ ref }) => ref === one.code).open_with, "Beispielperson a");
  assert.equal((await take(b, one.code)).status, 409);
  assert.equal((await b.decide(one.code, { do: "close", result: "explained", message: "x" })).status, 409, "entscheiden kann b auch nicht");
  // a geht zum nächsten Fall, und der erste ist wieder frei
  await take(a, two.code);
  assert.equal((await take(b, one.code)).status, 200);
  // b holt sich auch den zweiten, obwohl a ihn offen hat
  assert.equal((await take(b, two.code)).status, 409);
  assert.equal((await take(b, two.code, { over: true })).status, 200);
  assert.equal((await a.decide(two.code, { do: "close", result: "explained", message: "x" })).status, 409);
  // Nach einer Viertelstunde ist er von selbst frei
  advanceClock({ minutes: 16 });
  assert.equal((await a.decide(two.code, { do: "close", result: "explained", message: "x" })).status, 200);
});

test("entscheiden beide im selben Moment, gilt nur einer, und die Person bekommt eine Antwort", async () => {
  const server = await newServer({ stage: 1 });
  const [a, b] = [await teamMember(server, "a"), await teamMember(server, "b")];
  const sent = await send(server);
  const { details } = await a.look(sent.code);
  const decision = (message) => ({ do: "close", result: "explained", message, seen: details.seen });
  const answers = await Promise.all([
    a.call("POST", `/admin/tickets/${sent.code}`, decision("von a")),
    b.call("POST", `/admin/tickets/${sent.code}`, decision("von b")),
  ]);
  assert.deepEqual(answers.map(({ status }) => status).toSorted(), [200, 409]);
  assert.equal((await read(server, sent)).messages.length, 1);
  assert.equal((await log()).length, 1);
});

test("schreibt die Person genau dann, wenn das Team schliesst, geht ihre Nachricht nie unter", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  for (let i = 0; i < 10; i += 1) {
    const sent = await send(server, { subject: `seite:s${i}` });
    const { details } = await team.look(sent.code);
    advanceClock({ seconds: 1 });
    await Promise.all([
      team.call("POST", `/admin/tickets/${sent.code}`, { do: "close", result: "explained", message: "Erklärt.", seen: details.seen }),
      write(server, sent, "Halt!"),
    ]);
    const { state, messages } = await read(server, sent);
    assert.ok(messages.some(({ body }) => body === "Halt!"));
    assert.notEqual(state, "closed", "die Meldung ist nach dieser Nachricht offen, egal wer schneller war");
  }
});

test("schreibt sie genau zwischen dem Nachsehen und dem Eintragen, fällt der ganze Entscheid dahin", async (t) => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const sent = await send(server);
  const { details } = await team.look(sent.code);
  advanceClock({ seconds: 1 });
  const real = db.batch;
  let isFirst = true;
  t.mock.method(db, "batch", async (steps) => {
    if (isFirst && steps.some((step) => String(step?.[0]).includes("'team'"))) {
      isFirst = false;
      await write(server, sent, "Halt!");
    }
    return real.call(db, steps);
  });
  const answer = await team.call("POST", `/admin/tickets/${sent.code}`, {
    do: "close",
    result: "explained",
    message: "Erklärt.",
    seen: details.seen,
  });
  assert.equal(isFirst, false, "die Nachricht kam dazwischen");
  assert.equal(answer.status, 409);
  const { state, messages } = await read(server, sent);
  assert.deepEqual([state, messages.map(({ body }) => body)], ["new", ["Halt!"]]);
});

test("niemand entscheidet über die eigene Meldung oder über eine zur eigenen Person", async () => {
  const server = await newServer({ stage: 1 });
  const [a, b] = [await teamMember(server, "a"), await teamMember(server, "b")];
  const own = await send(server, { with_account: true }, { cookie: a.cookie });
  const about = await send(server, { kind: "insult", subject: "person:x" });
  await db.run("UPDATE ticket SET about_id = 'a' WHERE code = ?", about.code);
  for (const { code } of [own, about]) {
    const answer = await a.decide(code, { do: "close", result: "no_action", message: "Alles gut." });
    assert.deepEqual([answer.status, answer.body.error.code], [403, "not_allowed"]);
    assert.equal((await b.decide(code, { do: "close", result: "no_action", message: "Danke." })).status, 200);
  }
});

test("bei einer Person merkt sich der Server nur die zufällige Kennung, und was sie betrifft, geht mit ihrem Konto", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  await addMember("p-zufall", { handle: "beispiel-a" });
  const identity = (subject) => send(server, { kind: "identity", subject, body: "Das ist nicht diese Person." });
  const sent = await identity("person:beispiel-a");
  await identity("person:beispiel-a");
  await identity("person:gibt-es-nicht");
  await identity("person:auch-nicht");
  const rows = await db.all("SELECT * FROM ticket");
  assert.ok(!JSON.stringify(rows).includes("beispiel-a"), "der Name aus der Adresse steht nirgends");
  assert.deepEqual(rows.map(({ about_id }) => about_id).toSorted(), ["p-zufall", "p-zufall", null, null].toSorted());
  assert.deepEqual((await team.inbox()).items.map(({ count }) => count).toSorted(), [1, 1, 2], "zwei Unbekannte sind nicht derselbe Fall");
  assert.equal(await urgentOpen({ member: "p-zufall" }), true);
  await db.run("DELETE FROM member WHERE id = 'p-zufall'");
  assert.equal((await team.look(sent.code)).details.reports[0].person_gone, 2);
});

test("wer im Team selbst gemeldet ist oder wem der Vorschlag gehört, entscheidet nicht und erfährt nie, von wem", async () => {
  const server = await newServer({ stage: 1 });
  const [a, b] = [await teamMember(server, "a"), await teamMember(server, "b")];
  await db.run("UPDATE profile SET handle = 'beispiel-a' WHERE member_id = 'a'");
  await db.run(
    "INSERT INTO document (id, code, kind, owner_id, draft, created_at, updated_at) VALUES ('dokument-nummer-eins-01', 'K7M2QX', 'proposal', 'a', '{}', '', '')",
  );
  await db.run("UPDATE document SET share_token = 'geheimer-link-1234567890'"); // wer im Team ist, veröffentlicht nichts
  // Auch ohne gültigen Link und bei einer Fassung, die nie erschien: Sonst sähe die Person, wer sie gemeldet hat
  for (const more of [
    { subject: "person:beispiel-a" },
    { subject: "entwurf:K7M2QX", share_token: "geheimer-link-1234567890" },
    { subject: "entwurf:K7M2QX" },
    { subject: "vorschlag:K7M2QX/9" },
  ]) {
    const { subject } = more;
    const { code } = await send(server, { kind: "insult", ...more, reporter_name: "Beispielperson M" });
    const answer = await a.decide(code, { do: "close", result: "kept", message: "Das bleibt." });
    assert.deepEqual([answer.status, answer.body.error.code], [403, "not_allowed"], subject);
    assert.equal((await a.call("GET", `/admin/tickets/${code}?contact=question`)).status, 403);
    assert.equal((await b.call("GET", `/admin/tickets/${code}?contact=question`)).body.details.contact.name, "Beispielperson M");
    assert.equal((await b.decide(code, { do: "close", result: "kept", message: "Das bleibt." })).status, 200);
  }
});

test("zieht jemand genau dann zurück, wenn das Team schliesst, geht auch die Nachricht einer anderen Person nicht unter", async (t) => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const first = await send(server, { kind: "feedback", body: "Gut gemacht", wants_reply: false });
  advanceClock({ seconds: 1 });
  const second = await send(server, { kind: "feedback", body: "Schön", wants_reply: false });
  const { details } = await team.look(first.code);
  advanceClock({ seconds: 1 });
  const real = db.batch;
  let isFirst = true;
  t.mock.method(db, "batch", async (steps) => {
    if (isFirst && steps.some((step) => String(step?.[0]).includes("audit_log"))) {
      isFirst = false;
      await server.call("POST", `/tickets/${first.code}/withdraw`, { secret: first.secret });
      await write(server, second, "Wichtig: Eine Zahl ist falsch.");
    }
    return real.call(db, steps);
  });
  const answer = await team.call("POST", `/admin/tickets/${first.code}`, { do: "close", result: "no_action", seen: details.seen });
  assert.equal(isFirst, false);
  assert.equal(answer.status, 409);
  assert.equal((await read(server, second)).state, "new");
});

test("eine öffentliche Zeile lässt sich ändern und wegnehmen, auch wenn der Fall längst zu ist", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const sent = await send(server);
  const lines = async () => (await server.call("GET", "/public/outcomes")).body.items.map(({ outcome }) => outcome);
  await team.decide(sent.code, { do: "close", result: "fixed", message: "Danke.", outcome: "Beispielperson M hat recht.", outcome_public: true });
  assert.deepEqual(await lines(), ["Beispielperson M hat recht."]);
  assert.equal((await team.decide(sent.code, { do: "outcome", outcome: "Die Zahl stimmt jetzt." })).status, 200);
  assert.deepEqual(await lines(), ["Die Zahl stimmt jetzt."]);
  assert.equal((await team.decide(sent.code, { do: "outcome", outcome_public: false })).status, 200);
  assert.deepEqual(await lines(), []);
  assert.equal((await team.decide(sent.code, { do: "outcome" })).status, 422);
  assert.deepEqual(
    (await log()).slice(1).map(({ action, reason }) => [action, reason]),
    [
      ["ticket.outcome", "neuer Satz"],
      ["ticket.outcome", "nicht mehr öffentlich"],
    ],
  );
  assert.equal((await read(server, sent)).state, "closed", "der Fall bleibt zu");
});

test("geht etwas Behobenes doch wieder an die Entwicklung, steht es öffentlich als bekannt da", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const sent = await send(server);
  const line = async () => (await server.call("GET", "/public/outcomes")).body.items.map(({ result, version }) => [result, version]);
  const done = {
    do: "close",
    result: "fixed",
    fixed_version: "2.1.0",
    message: "Behoben.",
    outcome: "Die Zahl ist berichtigt.",
    outcome_public: true,
  };
  await team.decide(sent.code, done);
  assert.deepEqual(await line(), [["fixed", "2.1.0"]]);
  await write(server, sent, "Es stimmt immer noch nicht.");
  const { details } = await team.look(sent.code);
  const again = { number: 7, seen: details.seen, message: "Sie haben recht.", outcome: "Die Zahl ist noch falsch.", outcome_public: true };
  assert.equal((await team.call("POST", `/admin/tickets/${sent.code}/issue`, again)).status, 204);
  assert.deepEqual(await line(), [["known", null]]);
  assert.equal((await read(server, sent)).fixed_version, null);
});

test("zu einem Fall steht öffentlich höchstens eine Zeile, auch wenn eine Meldung keinen Haken hat", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const later = async () => {
    advanceClock({ minutes: 1 }); // die älteste steht vorn, gleich alte in zufälliger Reihe
    return send(server);
  };
  const [first, second] = [await later(), await later()];
  const lines = async () => (await server.call("GET", "/public/outcomes")).body.items.map(({ code, outcome }) => [code, outcome]);
  await team.decide(first.code, { do: "answer", outcome: "Wir prüfen die Zahl.", outcome_public: true });
  assert.deepEqual(await lines(), [[first.code, "Wir prüfen die Zahl."]]);
  const close = { do: "close", result: "explained", message: "So ist es gemeint.", codes: [second.code] };
  await team.decide(first.code, { ...close, outcome: "Die Zahl stimmt.", outcome_public: true });
  assert.deepEqual(await lines(), [[second.code, "Die Zahl stimmt."]]);

  // Wegnehmen gilt ebenso für den ganzen Fall, aber nie für einen früheren
  const third = await later();
  await team.decide(first.code, { do: "answer", outcome: "Nochmals offen.", outcome_public: true });
  assert.equal((await team.look(third.code)).details.outcome_public, true);
  await team.decide(first.code, { ...close, codes: [third.code], outcome_public: false });
  assert.deepEqual(await lines(), [[second.code, "Die Zahl stimmt."]]);
});

test("fragt jemand nach dem Verbergen nochmals nach, bleibt der Beleg", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  await addMember("p1");
  await addMember("p2", { verified: true, handle: "beispielperson-p2" });
  const sent = await send(server, { kind: "insult", subject: "person:beispielperson-p2", with_account: true }, { cookie: await signIn("p1") });
  assert.equal((await team.call("POST", "/admin/people/p2", { decision: "hide", rule: "respekt", reason: "Ein Satz." })).status, 204);
  assert.equal((await team.decide(sent.code, { do: "close", result: "hidden", message: "Wir haben es verborgen." })).status, 200);
  await db.run("DELETE FROM member WHERE id = 'p1'");
  await write(server, sent, "Danke, aber warum?");
  await team.decide(sent.code, { do: "close", result: "explained", message: "Weil sie eine Person angreift." });
  const { body, result } = await db.one("SELECT body, result FROM ticket WHERE code = ?", sent.code);
  assert.deepEqual([result, body !== null], ["hidden", true]);
});

test("wer eine Antwort wünscht, bekommt beim Abschluss immer einen Satz", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const sent = await send(server);
  const refused = async (decision, field) => {
    const answer = await team.decide(sent.code, decision);
    assert.deepEqual([answer.status, answer.body.error.field], [422, field], JSON.stringify(decision));
  };
  await refused({ do: "close", result: "explained" }, "message");
  await refused({ do: "close", result: "explained", message: "   " }, "message");
  await refused({ do: "close", message: "Danke." }, "result");
  await refused({ do: "ask" }, "message");
  await refused({ do: "answer" }, "message");
  await refused({ do: "answer", message: "Ihre Nummer 756.1234.5678.97 brauchen wir nicht." }, "message");
  await refused({ do: "close", result: "fixed", message: "x", outcome_public: true }, "outcome");
  assert.equal((await read(server, sent)).state, "new");
  assert.equal((await log()).length, 0);
});

test("eine Frage an die Person hält den Fall an, bis sie antwortet", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const sent = await send(server, { reply_email: "p@beispiel.test" });
  await team.decide(sent.code, { do: "ask", message: "Welches Jahr meinen Sie?" });
  assert.equal((await read(server, sent)).state, "waiting");
  assert.equal((await team.inbox()).total, 0);
  assert.equal(await db.value("SELECT template FROM mail_queue"), "ticket_question");
  await write(server, sent, "2035");
  const { items } = await team.inbox();
  assert.equal(items[0].details.reason, "person_wrote");
  // Wer keine Antwort will, bekommt auch keine Frage
  const quiet = await send(server, { kind: "feedback", wants_reply: false });
  assert.equal((await team.decide(quiet.code, { do: "ask", message: "Warum?" })).body.error.field, "do");
});

test("zusammenlegen: Die zweite gehört danach zum ersten Fall, auch wenn die Entwicklung schon daran arbeitet", async () => {
  const server = await newServer({ stage: 1 });
  await addMember("p1");
  const team = await teamMember(server);
  const first = await send(server, { subject: "grafik:fonds" });
  const second = await send(server, { subject: "seite:rechner" });
  await db.run("UPDATE ticket SET about_id = 'p1' WHERE code = ?", first.code);
  await team.decide(second.code, { do: "merge", into: first.code });
  assert.deepEqual([(await team.inbox()).total, (await team.inbox()).items[0].count], [1, 2]);
  const [a, b] = await db.all("SELECT case_key, about_id FROM ticket ORDER BY created_at, id");
  assert.deepEqual(a, b, "auch um wen es geht, sonst bliebe ihr Text stehen, wenn die Person ihr Konto löscht");

  const { details } = await team.look(first.code);
  const linked = await team.call("POST", `/admin/tickets/${first.code}/issue`, {
    number: 41,
    seen: details.seen,
    message: "Die Entwicklung schaut es an.",
  });
  assert.equal(linked.status, 204, linked.text);
  const third = await send(server, { subject: "seite:start" });
  await team.decide(third.code, { do: "merge", into: first.code, message: "Das ist schon bekannt." });
  const ticket = await read(server, third);
  assert.deepEqual([ticket.state, ticket.github_issue, ticket.messages.length], ["waiting", 41, 1]);
  assert.equal((await team.inbox()).total, 0);

  // Der häufigste Fall: Zu derselben Stelle, an der die Entwicklung schon arbeitet, kommt noch eine Meldung. Sie steht allein im Eingang
  const again = await send(server, { subject: "grafik:fonds" });
  const known = await team.look(again.code);
  assert.deepEqual([known.count, known.details.alike[0].github_issue], [1, 41]);
  const put = await team.decide(again.code, { do: "merge", into: known.details.alike[0].code, message: "Das ist schon bekannt." });
  assert.equal(put.status, 200, put.text);
  assert.equal((await read(server, again)).github_issue, 41);
  assert.equal((await team.inbox()).total, 0);
  // Mit sich selbst geht es nicht, und zwei Meldungen, die beide im Eingang liegen, sind schon ein Fall
  const [one, two] = [await send(server, { subject: "grafik:alter" }), await send(server, { subject: "grafik:alter" })];
  assert.equal((await team.decide(one.code, { do: "merge", into: two.code })).body.error.field, "into");
});

test("zusammenlegen geht nicht mit sich selbst, nicht mit Unbekanntem und nicht mit etwas ganz anderem", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const [number, threat] = [await send(server), await send(server, { kind: "threat", subject: "person:x" })];
  for (const into of [number.code, "ZZZZZZ", threat.code, undefined])
    assert.equal((await team.decide(number.code, { do: "merge", into })).body.error.field, "into");
});

test("was Personen, Daten oder die Sicherheit betrifft, geht nie an GitHub und nie in die öffentliche Liste", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  for (const kind of ["insult", "threat", "private_data", "identity", "rule", "unlawful", "data_request", "security"]) {
    const { code } = await send(server, { kind, subject: `seite:${kind}` });
    const { details } = await team.look(code);
    assert.equal(details.may_publish, false, kind);
    const issue = await team.call("POST", `/admin/tickets/${code}/issue`, { number: 7, seen: details.seen, message: "x" });
    assert.deepEqual([issue.status, issue.body.error.field], [422, "number"], kind);
    const line = await team.decide(code, { do: "close", result: "explained", message: "x", outcome: "Öffentlich", outcome_public: true });
    assert.deepEqual([line.status, line.body.error.field], [422, "outcome"], kind);
  }
});

test("der Fall zeigt, was es zur selben Stelle schon gab, damit niemand dasselbe nochmals schreibt", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const old = await send(server);
  await team.decide(old.code, { do: "close", result: "explained", message: "Der Wert ist teuerungsbereinigt." });
  advanceClock({ minutes: 1 });
  const { details } = await team.look((await send(server)).code);
  assert.deepEqual(
    details.alike.map(({ code, answer, state }) => ({ code, answer, state })),
    [{ code: old.code, answer: "Der Wert ist teuerungsbereinigt.", state: "closed" }],
  );
});

test("einen Fall öffnen und übernehmen steht im Protokoll, nochmals laden nicht", async () => {
  const server = await newServer({ stage: 1 });
  const [a, b] = [await teamMember(server), await teamMember(server, "team2")];
  const { code } = await send(server);
  const take = (who, over) => who.call("POST", `/admin/tickets/${code}`, { do: "take", ...(over ? { over } : {}) });
  assert.equal((await take(a)).status, 200);
  assert.equal((await take(a)).status, 200);
  assert.equal((await take(b)).status, 409);
  assert.equal((await take(b, true)).status, 200);
  const seen = [
    { actor_id: "team", action: "ticket.take", object: `meldung:${code}`, reason: "zum Bearbeiten geöffnet" },
    { actor_id: "team2", action: "ticket.take_over", object: `meldung:${code}`, reason: "war bei jemand anderem offen" },
  ];
  assert.deepEqual(await log(), seen, "abgewiesen steht nichts da");
  advanceClock({ minutes: 16 });
  assert.equal((await take(a)).status, 200);
  assert.deepEqual((await log()).at(-1), seen[0], "nach fünfzehn Minuten ist er frei");
});

test("wer das Konto löscht, nimmt auch mit, was ohne Anmeldung mit derselben Adresse kam", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const mine = { reply_email: "Person@beispiel.test", body: "Ich heisse Beispielperson A." };
  const about = { kind: "insult", subject: "vorschlag:K7M2QX/1" };
  const sent = [];
  for (const more of [mine, { ...mine, ...about, reporter_name: "Beispielperson A" }, { ...mine, reply_email: "andere@beispiel.test" }])
    sent.push(await send(server, more));
  await team.decide(sent[0].code, { do: "answer", message: "Guten Tag Beispielperson A" });
  await db.batch(emptyTicketsFrom("person@beispiel.test"));
  const rows = await db.all(
    "SELECT code, body, context, reporter_name, reply_email, wants_reply, (SELECT count(*) FROM ticket_message m WHERE m.ticket_id = ticket.id) AS messages FROM ticket",
  );
  const of = ({ code }) => {
    const { code: _, ...row } = rows.find((one) => one.code === code);
    return row;
  };
  const gone = { reporter_name: null, reply_email: null, wants_reply: 0, messages: 0 };
  assert.deepEqual(of(sent[0]), { ...gone, body: null, context: "{}" });
  assert.deepEqual({ ...of(sent[1]), context: "" }, { ...gone, body: mine.body, context: "" }, "ein offener Rechtsfall braucht den Text noch");
  assert.deepEqual([of(sent[2]).body, of(sent[2]).reply_email], [mine.body, "andere@beispiel.test"]);
});

test("wer mit dem eigenen Konto meldet und eine fremde Adresse angibt, behält Text und Antwort, wenn das andere Konto weg ist", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  await addMember("p1");
  const cookie = await signIn("p1");
  const sent = await send(server, { with_account: true, reply_email: "andere@beispiel.test", body: "Mein Text" }, { cookie });
  await team.decide(sent.code, { do: "answer", message: "Wir schauen es an." });
  await db.batch(emptyTicketsFrom("andere@beispiel.test"));
  assert.deepEqual(await db.one("SELECT body, reply_email, wants_reply, person_gone FROM ticket"), {
    body: "Mein Text",
    reply_email: null,
    wants_reply: 1,
    person_gone: 0,
  });
  assert.equal((await read(server, sent)).messages.length, 1);
  assert.equal((await team.decide(sent.code, { do: "close", result: "explained" })).body.error.field, "message", "die Person wartet noch darauf");
});

test("Kontaktangaben gibt es nur mit einem Grund, und beides steht im Protokoll", async () => {
  const server = await newServer({ stage: 1 });
  await addMember("p1");
  const team = await teamMember(server);
  const sent = await send(server, { with_account: true, reply_email: "privat@beispiel.test" }, { cookie: await signIn("p1") });
  const first = await team.look(sent.code);
  assert.equal(first.details.reports[0].has_contact, true);
  assert.ok(!JSON.stringify(first).includes("privat@beispiel.test"));
  assert.ok(!JSON.stringify(first).includes("p1"), "auch die Kennung des Kontos nicht");
  assert.equal((await log()).length, 0);
  const { body } = await team.call("GET", `/admin/tickets/${sent.code}?contact=question`);
  assert.deepEqual(body.details.contact, { name: null, email: "privat@beispiel.test", account: { id: "p1", name: "Beispielperson p1" } });
  assert.deepEqual(await log(), [{ actor_id: "team", action: "ticket.show_contact", object: `meldung:${sent.code}`, reason: "Rückfrage" }]);
  assert.equal((await team.call("GET", `/admin/tickets/${sent.code}?contact=neugier`)).status, 422);
});

test("jede Handlung steht mit Person, Zeit und Grund im Protokoll, und niemand kann es ändern", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const sent = await send(server);
  await team.decide(sent.code, { do: "answer", message: "Wir schauen es an." });
  await team.decide(sent.code, { do: "close", result: "fixed", message: "Behoben.", fixed_version: "2.1.0" });
  const { body } = await team.call("GET", "/admin/log");
  assert.deepEqual(body.items, [
    { at: clock.now(), actor: "Beispielperson team", action: "ticket.close", object: `meldung:${sent.code}`, about: null, reason: "behoben" },
    {
      at: clock.now(),
      actor: "Beispielperson team",
      action: "ticket.answer",
      object: `meldung:${sent.code}`,
      about: null,
      reason: "der Fall bleibt offen",
    },
  ]);
  await assert.rejects(db.run("UPDATE audit_log SET reason = 'anders'"));
  await assert.rejects(db.run("DELETE FROM audit_log"));
  assert.ok(!JSON.stringify(body).includes("Behoben"), "der Text der Antwort steht nicht darin");
});

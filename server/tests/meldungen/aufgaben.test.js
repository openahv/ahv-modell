// Was von selbst geschieht: Dringendes meldet sich, Fragen ohne Antwort schliessen sich, Texte verschwinden, GitHub wird gefragt. Die Uhr springt, die
// Aufgaben laufen wie im Betrieb.

import assert from "node:assert/strict";
import { test } from "node:test";
import { setOutside } from "../../src/plattform/abruf.js";
import { runTasks } from "../../src/plattform/aufgaben.js";
import { clock, db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember } from "../hilfe/anmeldung.js";
import { read, send, teamMember, write } from "../hilfe/meldung.js";
import { newServer } from "../hilfe/server.js";

const run = async (every) => assert.deepEqual(await runTasks(every), [], "eine Aufgabe ist gescheitert");
const setting = (name, value) =>
  db.run(
    "INSERT INTO setting (name, value, changed_at, changed_by) VALUES (?, ?, '', 'test') ON CONFLICT (name) DO UPDATE SET value = excluded.value",
    name,
    value,
  );
const alarms = (server) => server.mail.box.filter(({ template }) => template === "team_alarm").map(({ to, data }) => [to.split("@")[0], data.count]);
const threat = (server, subject) => send(server, { kind: "threat", subject });
/** Lässt die Zeit in Schritten von fünf Minuten vergehen und führt die Aufgaben aus, wie es Cloudflare tut. */
async function minutes(count) {
  for (let i = 0; i < count; i += 5) {
    advanceClock({ minutes: 5 });
    await run("5min");
  }
}

test("Dringendes ist nach fünf Minuten beim Dienst, und in der Mail steht nur eine Zahl", async () => {
  const server = await newServer({ stage: 1 });
  await addMember("a", { role: "team" });
  await addMember("b", { role: "team" });
  await setting("on_duty", "a");
  await send(server); // eine falsche Zahl eilt nicht
  await minutes(5);
  assert.deepEqual(alarms(server), []);
  await threat(server, "person:geheim");
  await minutes(5);
  assert.deepEqual(server.mail.box, [{ to: "a@beispiel.test", template: "team_alarm", data: { count: 1 } }]);
  await minutes(60);
  assert.equal(alarms(server).length, 1, "derselbe Fall meldet sich nicht nochmals");
});

test("schaut sechs Stunden niemand hinein, bekommt es auch die Vertretung, einmal", async () => {
  const server = await newServer({ stage: 1 });
  for (const id of ["a", "b", "c"]) await addMember(id, { role: "team" });
  await setting("on_duty", "a");
  await setting("deputy", "b");
  await threat(server, "person:x");
  await minutes(355);
  assert.deepEqual(alarms(server), [["a", 1]]);
  await minutes(15);
  assert.deepEqual(alarms(server), [
    ["a", 1],
    ["a", 1],
    ["b", 1],
  ]);
  await minutes(600);
  assert.equal(alarms(server).length, 3);
});

test("hat jemand den Fall angeschaut, bekommt die Vertretung nichts", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server, "a");
  await addMember("b", { role: "team" });
  await setting("on_duty", "a");
  await setting("deputy", "b");
  const { code } = await threat(server, "person:x");
  await minutes(30);
  await team.call("POST", `/admin/tickets/${code}`, { do: "take" });
  await minutes(600);
  assert.deepEqual(alarms(server), [["a", 1]]);
});

test("ist niemand eingetragen oder der Dienst gesperrt, geht es an das ganze Team", async () => {
  const server = await newServer({ stage: 1 });
  await addMember("a", { role: "team" });
  await addMember("b", { role: "team" });
  await addMember("p1");
  await threat(server, "person:x");
  await minutes(5);
  assert.deepEqual(alarms(server).toSorted(), [
    ["a", 1],
    ["b", 1],
  ]);
  await setting("on_duty", "a");
  await db.run("UPDATE member SET status = 'blocked' WHERE id = 'a'");
  await threat(server, "person:y");
  await minutes(65);
  assert.deepEqual(alarms(server).slice(2), [["b", 2]]);
});

test("ein Ansturm mit hundert dringenden Fällen füllt kein Postfach, und am Abend ist noch Platz für einen neuen", async () => {
  const server = await newServer({ stage: 1 });
  await addMember("a", { role: "team" });
  await setting("on_duty", "a");
  const start = clock.now();
  const times = [];
  for (let i = 0; i < 100; i += 1) {
    await threat(server, `person:p${i}`);
    if (i % 3) continue;
    const before = alarms(server).length;
    await minutes(5);
    if (alarms(server).length > before) times.push((Date.parse(clock.now()) - Date.parse(start)) / 60_000);
  }
  assert.equal(times[0], 5, "die erste Mail nach fünf Minuten");
  assert.ok(
    times.every((time, index) => index === 0 || time - times[index - 1] >= 60),
    `mindestens eine Stunde dazwischen: ${times}`,
  );
  await minutes(12 * 60);
  const perDay = alarms(server).length;
  assert.ok(perDay <= 8, `${perDay} Mails an einem Tag`);
  // Am Abend: ein neuer Fall kommt noch am selben Tag an
  const before = alarms(server).length;
  await threat(server, "person:abend");
  await minutes(6 * 60);
  assert.ok(alarms(server).length > before);
  assert.deepEqual(alarms(server).at(-1), ["a", 101]);
  assert.equal(await db.value("SELECT count(*) FROM mail_queue"), 0, "nichts bleibt hängen");
});

test("schreibt die Person in einem dringenden Fall wieder, meldet er sich wieder", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server, "a");
  const sent = await send(server, { kind: "data_request", subject: "" });
  await minutes(5);
  await team.decide(sent.code, { do: "ask", message: "Welche Daten meinen Sie?" });
  await minutes(120);
  assert.equal(alarms(server).length, 1);
  await write(server, sent, "Alle.");
  await minutes(5);
  assert.equal(alarms(server).length, 2);
});

test("kommt in einen offenen Fall eine neue Drohung, weckt auch sie das Team, weitere Meldungen zur selben Störung nicht", async () => {
  const server = await newServer({ stage: 1 });
  await addMember("a", { role: "team" });
  await threat(server, "vorschlag:K7M2QX/1");
  await minutes(400);
  const before = alarms(server).length;
  assert.equal(before, 2, "nach fünf Minuten und nach sechs Stunden");
  advanceClock({ days: 3 });
  await threat(server, "vorschlag:K7M2QX/2");
  await minutes(5);
  assert.equal(alarms(server).length, before + 1);
  for (let i = 0; i < 3; i += 1) await send(server, { kind: "broken", subject: "seite:rechner" });
  await minutes(65);
  const known = alarms(server).length;
  for (let i = 0; i < 5; i += 1) await send(server, { kind: "broken", subject: "seite:rechner" });
  await minutes(65);
  assert.equal(alarms(server).length, known);
});

test("was alle fünf Minuten läuft und der Eingang lesen nie die ganze Tabelle", async (t) => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  await threat(server, "vorschlag:K7M2QX/1");
  const real = db.all;
  const asked = [];
  t.mock.method(db, "all", (sql, ...values) => {
    asked.push([sql, values]);
    return real.call(db, sql, ...values);
  });
  await run("5min");
  await team.inbox();
  const about = asked.filter(([sql]) => /\bFROM ticket\b/.test(sql));
  assert.equal(about.length, 3);
  for (const [sql, values] of about) {
    const plan = await real.call(db, `EXPLAIN QUERY PLAN ${sql}`, ...values);
    assert.deepEqual(
      plan.map(({ detail }) => detail).filter((detail) => /^SCAN ticket\b/.test(detail)),
      [],
      sql,
    );
  }
});

test("drei gleiche Störungen an einem Tag wecken das Team, zwei nicht", async () => {
  const server = await newServer({ stage: 1 });
  await addMember("a", { role: "team" });
  for (let i = 0; i < 2; i += 1) await send(server, { kind: "broken" });
  await minutes(5);
  assert.deepEqual(alarms(server), []);
  await send(server, { kind: "broken" });
  await minutes(5);
  assert.deepEqual(alarms(server), [["a", 1]]);
});

test("auf eine Frage kommt keine Antwort: Nach vierzehn Tagen schliesst sich der Fall und lässt sich wieder öffnen", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const [asked, issue] = [await send(server), await send(server, { subject: "seite:start" })];
  await team.decide(asked.code, { do: "ask", message: "Welches Jahr?" });
  const { details } = await team.look(issue.code);
  await team.call("POST", `/admin/tickets/${issue.code}/issue`, { number: 3, seen: details.seen, message: "Wir schauen es an." });
  advanceClock({ days: 13 });
  await run("night");
  assert.equal((await read(server, asked)).state, "waiting");
  advanceClock({ days: 1, minutes: 1 });
  await run("night");
  await run("night");
  const ticket = await read(server, asked);
  assert.deepEqual([ticket.state, ticket.result], ["closed", "no_action"]);
  assert.equal((await read(server, issue)).state, "waiting", "was bei der Entwicklung liegt, bleibt offen");
  assert.deepEqual(await db.all("SELECT actor_id, object FROM audit_log WHERE action = 'ticket.close'"), [
    { actor_id: "system", object: `meldung:${asked.code}` },
  ]);
  await write(server, asked, "2035, entschuldigen Sie.");
  assert.equal((await read(server, asked)).state, "in_progress");
});

test("ein Einspruch ohne Antwort kommt zurück zum Team und hält keine Löschfrist auf", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const old = await send(server, { reply_email: "a@beispiel.test" });
  await team.decide(old.code, { do: "close", result: "explained", message: "So ist es gemeint." });
  const appeal = await send(server, { kind: "rule", subject: "vorschlag:K7M2QX/1" });
  await db.run("UPDATE ticket SET kind = 'appeal', not_by = 'system', state = 'waiting' WHERE code = ?", appeal.code);
  advanceClock({ days: 31 });
  await run("night");
  assert.equal(await db.value("SELECT reply_email FROM ticket WHERE code = ?", old.code), null);
  assert.equal((await read(server, appeal)).state, "in_progress");
});

test("die Adresse verschwindet nach dreissig Tagen, Text und Verlauf am Löschtag, die öffentliche Zeile bleibt", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const normal = await send(server, { reply_email: "a@beispiel.test" });
  const open = await send(server, { subject: "seite:start", reply_email: "b@beispiel.test" });
  const shown = await send(server, { subject: "seite:karte" });
  const legal = await send(server, { kind: "insult", subject: "person:x", reporter_name: "Beispielperson A" });
  await team.decide(normal.code, { do: "close", result: "explained", message: "Erklärt." });
  await team.decide(shown.code, {
    do: "close",
    result: "fixed",
    message: "Behoben.",
    outcome: "Die Karte zeigt den Massstab.",
    outcome_public: true,
  });
  await team.decide(legal.code, { do: "close", result: "kept", message: "Bleibt sichtbar." });
  const row = (sent) => db.one("SELECT * FROM ticket WHERE code = ?", sent.code);
  const nightAfter = async (days) => {
    advanceClock({ days });
    await run("night");
  };

  await nightAfter(29);
  assert.equal((await row(normal)).reply_email, "a@beispiel.test");
  await nightAfter(2);
  assert.equal((await row(normal)).reply_email, null);
  assert.equal((await row(normal)).body, "Der Stand des Fonds für 2030 stimmt nicht.");
  assert.equal((await row(open)).reply_email, "b@beispiel.test", "solange der Fall offen ist, braucht es sie");

  await nightAfter(333);
  assert.ok(await row(normal), "am Tag davor ist noch alles da");
  await nightAfter(1);
  assert.equal(await row(normal), null);
  const { body, secret_hash, outcome } = await row(shown);
  assert.deepEqual([body, secret_hash, outcome], [null, "gelöscht", "Die Karte zeigt den Massstab."]);
  assert.equal(await db.value("SELECT count(*) FROM ticket_message WHERE ticket_id = (SELECT id FROM ticket WHERE code = ?)", shown.code), 0);
  assert.equal((await server.call("GET", "/public/outcomes")).body.items.length, 1);
  await read(server, shown, 404);
  assert.ok((await row(legal)).body, "ein Beleg bleibt drei Jahre");
  await nightAfter(729);
  assert.ok(await row(legal));
  await nightAfter(1);
  assert.equal(await row(legal), null);
  assert.ok(await row(open), "was offen ist, verschwindet nie von selbst");
});

// ---- GitHub ---------------------------------------------------------------------------------------------------------------------------------

const SITE = { "daten/seite.json": JSON.stringify({ repo_url: "https://github.com/beispiel/modell", quellcode_oeffentlich: true }) };

/** Ein nachgestelltes GitHub mit offenen Einträgen. Merkt sich, was es gefragt wird. */
function fakeGitHub(t, open) {
  const asked = [];
  const place = { open, asked, status: 200 };
  setOutside(async (url, options) => {
    asked.push({ url: String(url), ...options });
    const page = Number(new URL(url).searchParams.get("page"));
    return new Response(JSON.stringify(place.open.slice((page - 1) * 100, page * 100).map((number) => ({ number }))), { status: place.status });
  });
  t.after(() => setOutside());
  return place;
}

async function atDevelopment(server, team, number, more = {}) {
  const sent = await send(server, { subject: `seite:e${number}`, ...more });
  const { details } = await team.look(sent.code);
  const answer = await team.call("POST", `/admin/tickets/${sent.code}/issue`, {
    number,
    seen: details.seen,
    message: "Die Entwicklung schaut es an.",
  });
  assert.equal(answer.status, 204, answer.text);
  return sent;
}

test("ist ein Eintrag auf GitHub geschlossen, kommt der Fall zurück in den Eingang", async (t) => {
  const server = await newServer({ stage: 1, files: SITE });
  const team = await teamMember(server);
  const place = fakeGitHub(t, [12, 99]);
  const [still, done] = [await atDevelopment(server, team, 12), await atDevelopment(server, team, 13)];
  assert.equal((await team.inbox()).total, 0);
  await run("hour");
  assert.deepEqual([(await read(server, still)).state, (await read(server, done)).state], ["waiting", "in_progress"]);
  const { items } = await team.inbox();
  assert.deepEqual([items.length, items[0].ref, items[0].details.reason], [1, done.code, "issue_closed"]);
  assert.equal(items[0].due_at, clock.plus({ days: 7 }));
  assert.equal(place.asked.length, 1);
  const [{ url, headers }] = place.asked;
  assert.ok(url.startsWith("https://api.github.com/repos/beispiel/modell/issues?state=open"));
  assert.ok(!JSON.stringify(headers).toLowerCase().includes("authorization"), "ohne Schlüssel");
});

test("fragt das Team danach zurück, wartet der Fall auf die Person und schliesst sich nach vierzehn Tagen", async (t) => {
  const server = await newServer({ stage: 1, files: SITE });
  const team = await teamMember(server);
  fakeGitHub(t, [12]);
  const [still, done] = [
    await atDevelopment(server, team, 12, { reply_email: "a@beispiel.test" }),
    await atDevelopment(server, team, 13, { reply_email: "b@beispiel.test" }),
  ];
  await run("hour");
  assert.equal((await read(server, done)).github_issue, null, "die Entwicklung ist fertig, der Fall liegt wieder beim Team");
  await run("5min");
  server.mail.box.length = 0;
  await team.decide(done.code, { do: "ask", message: "Sehen Sie den Fehler noch?" });
  await write(server, still, "Bei mir auch in Firefox.");
  await team.decide(still.code, { do: "ask", message: "In welcher Version?" });
  await run("5min");
  assert.deepEqual(
    server.mail.box.map(({ to, template }) => [to, template]),
    [
      ["b@beispiel.test", "ticket_question"],
      ["a@beispiel.test", "ticket_answered"], // hier schliesst sich nichts von selbst, die Mail darf es nicht versprechen
    ],
  );
  advanceClock({ hours: 25 });
  await run("hour");
  assert.equal((await read(server, done)).state, "waiting", "er springt nicht zurück in den Eingang");
  advanceClock({ days: 14 });
  await run("night");
  assert.deepEqual([(await read(server, done)).state, (await read(server, still)).state], ["closed", "waiting"]);
});

test("der Server fragt höchstens einmal am Tag, und nach einem Fehler in der nächsten Stunde wieder", async (t) => {
  const server = await newServer({ stage: 1, files: SITE });
  const team = await teamMember(server);
  const place = fakeGitHub(t, [13]);
  await run("hour");
  assert.equal(place.asked.length, 0, "wartet nichts, fragt er nicht");
  const sent = await atDevelopment(server, team, 13);
  place.status = 403;
  assert.deepEqual(await runTasks("hour"), ["eintraege"]);
  assert.equal((await read(server, sent)).state, "waiting", "eine Störung schliesst nichts");
  place.status = 200;
  for (let i = 0; i < 12; i += 1) {
    advanceClock({ hours: 1 });
    await run("hour");
  }
  assert.equal(place.asked.length, 2);
  advanceClock({ hours: 12 });
  place.open = [];
  await run("hour");
  assert.equal((await read(server, sent)).state, "in_progress");
});

test("mehr als hundert offene Einträge liest er Seite für Seite, und ohne öffentliches Repo fragt er nie", async (t) => {
  const server = await newServer({ stage: 1, files: SITE });
  const team = await teamMember(server);
  const place = fakeGitHub(
    t,
    Array.from({ length: 230 }, (_, index) => index + 1),
  );
  const sent = await atDevelopment(server, team, 230);
  await run("hour");
  assert.deepEqual([place.asked.length, (await read(server, sent)).state], [3, "waiting"]);

  const closed = await newServer({ stage: 1, files: { "daten/seite.json": JSON.stringify({ quellcode_oeffentlich: false }) } });
  await atDevelopment(closed, await teamMember(closed), 5);
  await run("hour");
  assert.equal(place.asked.length, 3);
});

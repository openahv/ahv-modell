// Schalter, Einstellungen, Stand, Protokoll und Personen. Vor allem: Wirkt es sofort, steht es im Protokoll, und kann das Team einander aussperren?

import assert from "node:assert/strict";
import { test } from "node:test";
import { runTasks } from "../../src/plattform/aufgaben.js";
import { clock, db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { mailText } from "../../src/rahmen/bausteine.js";
import { readSwitches } from "../../src/rahmen/schalter.js";
import { setting } from "../../src/verwaltung/einstellungen.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { send, teamMember } from "../hilfe/meldung.js";
import { newServer } from "../hilfe/server.js";

const log = () => db.all("SELECT actor_id, action, object, reason FROM audit_log ORDER BY id");
const flip = (team, name, on, reason = "Probe") => team.call("PUT", `/admin/switches/${name}`, { on, reason });
const set = (team, name, value, reason = "Beispiel") => team.call("PUT", `/admin/settings/${name}`, { value, reason });

test("die Pausentaste hält alles an, das Team kann sie selbst wieder lösen, und beides steht im Protokoll", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  assert.equal((await flip(team, "platform", false, "Etwas stimmt nicht")).status, 204);
  assert.equal((await server.call("GET", "/public/outcomes")).body.error.code, "paused");
  assert.equal((await team.call("GET", "/admin/inbox")).body.error.code, "paused");
  // Stand, Personen und Protokoll gehen weiter, sonst käme niemand mehr zur Taste
  for (const path of ["/admin/status", "/admin/log", "/admin/people?query=team", "/admin/people/team"])
    assert.equal((await team.call("GET", path)).status, 200, path);
  assert.equal((await flip(team, "platform", true, "Behoben")).status, 204);
  assert.equal((await server.call("GET", "/public/outcomes")).status, 200);
  assert.deepEqual(await log(), [
    { actor_id: "team", action: "switch.set", object: "schalter:platform", reason: "aus, Etwas stimmt nicht" },
    { actor_id: "team", action: "switch.set", object: "schalter:platform", reason: "an, Behoben" },
  ]);
});

test("die Anmeldung lässt sich hier schliessen, aber nicht öffnen", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  assert.equal((await flip(team, "sign_in", true)).body.error.code, "not_allowed");
  assert.equal((await flip(team, "sign_in", false, "Lücke in der Bibliothek")).status, 204);
  assert.equal((await team.call("GET", "/admin/status")).body.error.code, "paused", "danach ist auch das Team draussen");
  assert.equal((await readSwitches()).sign_in, false);
});

test("ohne Grund und ohne frischen zweiten Faktor bewegt sich kein Schalter", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  assert.equal((await flip(team, "tickets", false, "  ")).body.error.field, "reason");
  const old = await signIn("team", { fresh: false });
  const answer = await server.call("PUT", "/admin/switches/tickets", { on: false, reason: "x" }, { cookie: old });
  assert.equal(answer.body.error.code, "fresh_factor_needed");
  assert.equal((await readSwitches()).tickets, true);
  assert.equal((await log()).length, 0);
});

test("die zweite Person im Team sperrt die erste aus, und das wirkt sofort", async () => {
  const server = await newServer({ stage: 1 });
  const [a, b] = [await teamMember(server, "a"), await teamMember(server, "b")];
  const { team } = (await b.call("GET", "/admin/status")).body;
  assert.deepEqual(team, [
    { id: "a", name: "Beispielperson a", status: "active", you: false },
    { id: "b", name: "Beispielperson b", status: "active", you: true },
  ]);
  assert.equal((await b.call("POST", "/admin/people/a", { decision: "block", reason: "Laptop gestohlen" })).status, 204);
  assert.equal((await a.call("GET", "/admin/inbox")).body.error.code, "not_signed_in", "ihre Sitzung ist weg");
  assert.equal((await server.call("GET", "/admin/inbox", null, { cookie: await signIn("a") })).body.error.code, "blocked");
  assert.equal((await b.call("GET", "/admin/status")).body.team[0].status, "blocked");
  // Sich selbst sperrt niemand, und ein Grund braucht es immer
  assert.equal((await b.call("POST", "/admin/people/b", { decision: "block", reason: "x" })).body.error.code, "not_allowed");
  assert.equal((await b.call("POST", "/admin/people/a", { decision: "unblock" })).body.error.field, "reason");
  const { items } = (await b.call("GET", "/admin/log")).body;
  assert.deepEqual(items, [
    { at: clock.now(), actor: "Beispielperson b", action: "account.block", object: "konto:a", about: "Beispielperson a", reason: "Laptop gestohlen" },
  ]);
});

test("Personen findet das Team nach Name und Profil, nie nach Mail, und die Mail steht nirgends", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  await addMember("p1", { verified: true, handle: "beispielperson-p1" });
  const find = async (query) => (await team.call("GET", `/admin/people?query=${encodeURIComponent(query)}`)).body.items;
  assert.deepEqual(
    (await find("PERSON P1")).map(({ id }) => id),
    ["p1"],
  );
  assert.equal((await find("person-p1")).length, 1);
  assert.deepEqual(await find("p1@beispiel.test"), []);
  const person = await team.call("GET", "/admin/people/p1");
  assert.equal(person.body.details.name, "Beispielperson p1");
  assert.ok(!person.text.includes("p1@"));
  assert.equal((await team.call("GET", "/admin/people/gibt-es-nicht")).status, 404);
});

test("jede Einstellung hat eine Vorgabe und nimmt nur, was Sinn ergibt", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  await addMember("p1");
  await addMember("weg", { role: "team", status: "blocked" });
  assert.equal(await setting("new_publishers_per_week"), "5");
  await assert.rejects(setting("farbe"), TypeError);
  const good = { away_from: "2027-03-08", away_until: "2027-03-14", on_duty: "team", deputy: "", new_publishers_per_week: "12", chat_per_day: "0" };
  for (const [name, value] of Object.entries(good)) {
    assert.equal((await set(team, name, value)).status, 204, name);
    assert.equal(await setting(name), value);
  }
  const bad = [
    ["away_from", "8.3.2027"],
    ["away_until", "14.3.2027"],
    ["away_until", "2027-02-30"],
    ["away_until", "2030-01-01"],
    ["on_duty", "Beispielperson team"],
    ["on_duty", "p1"],
    ["deputy", "weg"],
    ["new_publishers_per_week", "viele"],
    ["new_publishers_per_week", "-1"],
    ["chat_per_day", "121"],
    ["chat_per_day", "1.5"],
    ["chat_provider", "irgendwer"],
  ];
  for (const [name, value] of bad) assert.equal((await set(team, name, value)).body.error.field, "value", `${name} = ${value}`);
  assert.equal((await set(team, "farbe", "blau")).status, 404);
  const { settings } = (await team.call("GET", "/admin/status")).body;
  assert.deepEqual({ ...settings, chat_provider: "" }, { ...good, chat_provider: "" });
  assert.equal((await log()).length, Object.keys(good).length);
  assert.deepEqual((await log())[0], { actor_id: "team", action: "setting.set", object: "einstellung:away_from", reason: "2027-03-08, Beispiel" });
});

test("zu jeder Einstellung stehen neuer Wert und Grund im Protokoll, und ohne Grund geht nichts", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  await addMember("team2", { role: "team" });
  for (const reason of ["", "  "]) assert.equal((await set(team, "chat_per_day", "50", reason)).body.error.field, "reason");
  assert.equal((await team.call("PUT", "/admin/settings/chat_per_day", { value: "50" })).status, 422);
  assert.deepEqual(await log(), []);
  await set(team, "chat_per_day", "50", "Viele Fragen, wenig Menge");
  await set(team, "on_duty", "team2", "Wochenwechsel, wie abgemacht");
  await set(team, "on_duty", "", "Alle schauen");
  const { items } = (await team.call("GET", "/admin/log")).body;
  assert.deepEqual(
    items.map(({ object, about, reason }) => [object, about, reason]),
    [
      ["einstellung:on_duty", null, "leer, Alle schauen"],
      ["einstellung:on_duty", "Beispielperson team2", "Wochenwechsel, wie abgemacht"],
      ["einstellung:chat_per_day", null, "50, Viele Fragen, wenig Menge"],
    ],
  );
});

test("wo es absichtlich keine Kopie der Daten gibt, ist auch keine überfällig", async () => {
  const server = await newServer({ stage: 1 });
  server.secrets.OPENAHV_ABLAGE = "keine";
  const team = await teamMember(server);
  const names = async () => (await team.call("GET", "/admin/status")).body.jobs.map(({ name }) => name);
  assert.equal((await names()).includes("sicherung"), false);
  assert.equal((await names()).includes("mails"), true);
});

test("der Stand sagt, was zuletzt lief, was scheiterte und was ausblieb", async () => {
  const server = await newServer({ stage: 1 });
  server.secrets.OPENAHV_ABLAGE = "https://ablage.test/kopien";
  const team = await teamMember(server);
  const jobs = async () => {
    const { body } = await server.call("GET", "/admin/status", null, { cookie: await signIn("team") });
    return Object.fromEntries(body.jobs.map(({ name, state }) => [name, state]));
  };
  // Eben erst aufgeschaltet: Nichts lief, aber nichts ist fällig
  assert.deepEqual(new Set(Object.values(await jobs())), new Set(["new"]));
  // Nach zwei Tagen ohne einen einzigen Lauf stehen die Zeitpläne still
  advanceClock({ days: 2 });
  assert.deepEqual(new Set(Object.values(await jobs())), new Set(["overdue"]));
  for (const every of ["5min", "hour", "night"]) await runTasks(every);
  let now = await jobs();
  assert.deepEqual([now.mails, now.mengen, now.meldungen], ["ok", "ok", "ok"]);
  // Eine neue Aufgabe, die noch nie lief, ist neu, solange die anderen im selben Takt laufen
  await db.run("DELETE FROM job_run WHERE name = 'meldungen'");
  assert.equal((await jobs()).meldungen, "new");
  advanceClock({ minutes: 25 });
  now = await jobs();
  assert.deepEqual([now.mails, now.mengen], ["overdue", "ok"], "alle fünf Minuten: nach zwanzig fehlt etwas");
  await db.run("UPDATE job_run SET last_error_at = ?, last_error = 'Beispiel' WHERE name = 'mengen'", clock.now());
  assert.equal((await jobs()).mengen, "failed");
  await db.run(
    "INSERT INTO job_run (name, last_ok_at) VALUES ('sicherung', ?) ON CONFLICT (name) DO UPDATE SET last_ok_at = excluded.last_ok_at",
    clock.plus({ hours: -35 }),
  );
  assert.equal((await jobs()).sicherung, "ok");
  advanceClock({ hours: 2 });
  assert.equal((await jobs()).sicherung, "overdue");
  assert.equal(team.id, "team");
});

test("ab 80 Prozent einer Menge kommt eine Mail, zu jeder höchstens eine am Tag, zur KI eine in der Woche", async () => {
  const server = await newServer({ stage: 1 });
  await addMember("a", { role: "team" });
  await addMember("b", { role: "team" });
  await db.run("INSERT INTO setting (name, value, changed_at, changed_by) VALUES ('on_duty', 'a', '', 'test')");
  const use = (name, value) =>
    db.run(
      "INSERT INTO counter (name, period, value) VALUES (?, ?, ?) ON CONFLICT (name, period) DO UPDATE SET value = excluded.value",
      name,
      clock.now(),
      value,
    );
  const warned = () => server.mail.box.filter(({ template }) => template === "team_amounts").map(({ to, data }) => [to, data.amounts]);
  const hour = async () => {
    advanceClock({ hours: 1 });
    assert.deepEqual([...(await runTasks("hour")), ...(await runTasks("5min"))], []);
  };
  await use("mail:2:all", 63);
  await hour();
  assert.deepEqual(warned(), []);
  await use("mail:2:all", 1);
  await use("signup:1:all", 40);
  await hour();
  assert.deepEqual(warned(), [["a@beispiel.test", "mail:64:80,signup:40:40"]], "beides in derselben Mail, nur an den Dienst");
  await use("notice:1:all", 45);
  for (let i = 0; i < 5; i += 1) await hour();
  assert.deepEqual(warned().slice(1), [["a@beispiel.test", "notice:45:50"]]);
  for (let i = 0; i < 24; i += 1) await hour();
  assert.equal(warned().length, 2, "ist die Menge wieder frei, kommt nichts mehr");
});

test("eine Mail am Tag, wenn eine Frist abläuft, auch bei zwei Läufen in derselben Nacht, und in den Ferien keine", async () => {
  const server = await newServer({ stage: 1 });
  await addMember("a", { role: "team" });
  await send(server);
  await send(server, { subject: "seite:start" });
  const due = async () => {
    assert.deepEqual([...(await runTasks("night")), ...(await runTasks("5min"))], []);
    return server.mail.box.filter(({ template }) => template === "team_due").map(({ data }) => data.count);
  };
  advanceClock({ days: 6 });
  assert.deepEqual(await due(), []);
  advanceClock({ days: 1 });
  assert.deepEqual(await due(), [2]);
  assert.deepEqual(await due(), [2]);
  await db.run("INSERT INTO setting (name, value, changed_at, changed_by) VALUES ('away_until', '2027-03-20', '', 'test')");
  advanceClock({ days: 1 });
  assert.deepEqual(await due(), [2]);
  advanceClock({ days: 13 });
  assert.deepEqual(await due(), [2, 2], "am Tag nach den Ferien");
});

test("jede Mail ans Team sagt, was zu tun ist, und nennt keinen Inhalt", async () => {
  await newServer();
  for (const [template, data] of [
    ["team_alarm", { count: 1 }],
    ["team_alarm", { count: 7 }],
    ["team_due", { count: 1 }],
    ["team_due", { count: 3 }],
    ["team_amounts", { amounts: "mail:64:80" }],
    ["team_amounts", { amounts: "notice:41:50,question:90:100,signup:40:40,invite:18:20,neues:9:10" }],
    ["ticket_answered", { code: "K7M2QX", secret: "geheim" }],
    ["ticket_question", { code: "K7M2QX", secret: "geheim" }],
  ]) {
    const { subject, text } = mailText(template, data);
    assert.ok(subject.length <= 78, subject);
    assert.match(text, /https:\/\/openahv\.test\/(?:verwaltung|meldung#K7M2QX\.geheim)/);
    assert.doesNotMatch(subject + text, /[–—;]|undefined|\{|ß/, template);
  }
});

test("das Protokoll kommt in Stücken und nennt, wer von selbst handelte oder nicht mehr da ist", async () => {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  const insert = (actor, object) =>
    db.run("INSERT INTO audit_log (at, actor_id, action, object, reason) VALUES (?, ?, 'probe', ?, 'Probe')", clock.now(), actor, object);
  for (let i = 0; i < 52; i += 1) await insert("team", `probe:${i}`);
  await insert("system", "konto:weg");
  await insert("befehl", "konto:team");
  await insert("weg", "probe");
  const first = (await team.call("GET", "/admin/log")).body;
  assert.deepEqual(
    first.items.slice(0, 4).map(({ actor, about }) => [actor, about]),
    [
      ["früher im Team", null],
      ["Befehl auf dem Server", "Beispielperson team"],
      ["", "Konto gelöscht"],
      ["Beispielperson team", null],
    ],
  );
  const second = (await team.call("GET", `/admin/log?cursor=${first.next}`)).body;
  assert.deepEqual([first.items.length, second.items.length, second.next], [50, 5, null]);
  assert.equal((await team.call("GET", "/admin/log?cursor=unsinn")).status, 422);
});

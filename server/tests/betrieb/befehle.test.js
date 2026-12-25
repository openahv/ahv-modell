// Die Befehle für den Betrieb, so wie ein Mensch sie eintippt.

import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { COMMANDS, run } from "../../betrieb/befehl.js";
import { settingsOf } from "../../betrieb/verbinden.js";
import { rememberGone } from "../../src/kern/loeschliste.js";
import { listCopies, loadInto, newKeyPair, readCopy, secretKey, writeCopy } from "../../src/kern/sicherung.js";
import { BY_ITSELF } from "../../src/konten/aufraeumen.js";
import { eraseAccount } from "../../src/konten/eigenes.js";
import { decidePerson, OPERATOR } from "../../src/konten/entscheide.js";
import { copyListIfChanged } from "../../src/konten/nachtkopie.js";
import { setOutside } from "../../src/plattform/abruf.js";
import { clock, db, secondDb } from "../../src/plattform/index.js";
import { closeLink } from "../../src/oeffentlich/sperre.js";
import { openSqlite, sqliteDriver } from "../../src/plattform/sqlite.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { seed } from "../../werkzeuge/beispiele.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { begin, lastMail } from "../hilfe/konto.js";
import { newBrowser } from "../hilfe/geraet.js";
import { newServer } from "../hilfe/server.js";
import { fakeS3 } from "../hilfe/speicher.js";

const code = (answer) => answer.body?.error?.code ?? answer.status;

/** Tippt einen Befehl ein. `answers` sind die Antworten auf Fragen. */
async function type(server, line, { answers = [], secrets = [], folder = null, values = {} } = {}) {
  const lines = [];
  const status = await run(typeof line === "string" ? line.split(" ") : line, {
    say: (text) => lines.push(text),
    ask: async () => answers.shift() ?? "",
    askSecret: async () => secrets.shift() ?? "",
    open: async () => ({ environment: server.environment, folder, close: async () => {} }),
    values,
  });
  return { status, text: lines.join("\n") };
}
const log = async () => (await db.all("SELECT actor_id, action, reason FROM audit_log ORDER BY id")).map((row) => Object.values(row).join(" | "));

test("ohne Angabe kommt die Übersicht, bei einem Tippfehler auch", async () => {
  const server = await newServer();
  const help = await type(server, []);
  assert.equal(help.status, 0);
  for (const name of Object.keys(COMMANDS)) assert.ok(help.text.includes(`  ${name} `), name);
  assert.equal((await type(server, "tem-einladen")).status, 1);
  assert.match((await type(server, "stand --wo hier")).text, /lokal, test, echt/);
});

test("das erste Teamkonto: ein Befehl, ein Link, und nur mit ihm entsteht es", async () => {
  const server = await newServer({ stage: 1 });
  const mail = "erste@beispiel.test";
  assert.match((await type(server, "team-einladen keine-adresse")).text, /stimmt nicht/);
  const first = await type(server, `team-einladen ${mail}`);
  const { status, text } = await type(server, `team-einladen ${mail}`);
  assert.equal(status, 0);
  const tokenOf = (output) => /https:\/\/openahv\.test\/konto-erstellen#([\w-]{32})\n/.exec(output)[1];
  assert.equal(await db.value("SELECT count(*) FROM invitation"), 1, "die zweite Einladung ersetzt die erste");
  const browser = newBrowser(server);
  assert.equal(code(await begin(browser, mail, { invitation: tokenOf(first.text) })), "invitation_needed");
  const { registration } = (await begin(browser, mail, { invitation: tokenOf(text) })).body;
  assert.equal((await browser.call("POST", "/account/confirm", { registration, code: lastMail(server, mail).data.code })).body.stage, "first_step");
  assert.equal(await db.value("SELECT role FROM member"), "team");
  assert.match((await type(server, `team-einladen ${mail}`)).text, /schon ein Konto/);
  assert.deepEqual((await log()).slice(0, 2), Array(2).fill("befehl | invitation.create | Teamkonto, per Befehl"));
});

test("eine Rolle im Team endet sofort und auf allen Geräten, aber erst nach dem Ja", async () => {
  const server = await newServer();
  await addMember("t1", { role: "team" });
  const cookie = await signIn("t1");
  assert.match((await type(server, "team-beenden t1@beispiel.test", { answers: ["nein"] })).text, /niemand mehr im Team[\s\S]*Nichts geändert/);
  assert.equal(await db.value("SELECT role FROM member"), "team");
  assert.equal((await type(server, "team-beenden T1@beispiel.test", { answers: ["ja"] })).status, 0);
  assert.equal(await db.value("SELECT role FROM member"), "member");
  assert.equal((await server.call("GET", "/session", null, { cookie })).body.signed_in, false);
  assert.equal(await secondDb.value("SELECT what FROM stop_list"), "team_ended");
  assert.match((await type(server, "team-beenden t1@beispiel.test")).text, /nicht im Team/);
  assert.match((await type(server, "team-beenden niemand@beispiel.test")).text, /kein Konto/);
});

test("über Konten entscheidet der Befehl nur den Zugang, mit Grund und im Protokoll", async () => {
  const server = await newServer();
  await addMember("t1", { role: "team" });
  assert.match((await type(server, "konto-sperren t1@beispiel.test")).text, /fehlt der Grund/);
  assert.equal((await type(server, "konto-sperren t1@beispiel.test Laptop gestohlen")).status, 0);
  assert.match((await type(server, "konto-sperren t1@beispiel.test Laptop gestohlen")).text, /schon so/);
  assert.equal((await type(server, "konto-entsperren t1@beispiel.test wieder da")).status, 0);
  assert.equal((await type(server, "konto-abmelden t1@beispiel.test zur Sicherheit")).status, 0);
  assert.equal((await type(server, "konto-zuruecksetzen t1@beispiel.test Gerät verloren, am Telefon erkannt")).status, 0);
  assert.equal(await db.value("SELECT count(*) FROM auth_passkey"), 0);
  assert.deepEqual(await log(), [
    "befehl | account.block | Laptop gestohlen",
    "befehl | account.unblock | wieder da",
    "befehl | account.end_sessions | zur Sicherheit",
    "befehl | account.reset_factors | Gerät verloren, am Telefon erkannt",
  ]);
});

test("eine Person bestätigen oder ihren Namen ändern kann kein Befehl, das tut immer ein Mensch im Team", async () => {
  await newServer();
  await addMember("p1", { verified: true });
  for (const decision of ["confirm", "approve", "reject", "revoke", "hide", "show", "text_ok"])
    await assert.rejects(decidePerson("p1", { decision, reason: "x", rule: "R-1" }, OPERATOR), { code: "not_allowed" }, decision);
  await assert.rejects(
    decidePerson("p1", { decision: "block", reason: "x" }, { id: "befehl" }),
    { code: "not_allowed" },
    "der Name allein genügt nicht",
  );
});

test("die Anmeldung schliessen und wieder öffnen, auch wenn das Team draussen ist", async () => {
  const server = await newServer();
  await addMember("t1", { role: "team" });
  const cookie = await signIn("t1");
  assert.equal((await type(server, "anmeldung-schliessen")).status, 0);
  assert.equal((await server.call("GET", "/session", null, { cookie })).body.signed_in, false);
  assert.match((await type(server, "anmeldung-schliessen")).text, /schon zu/);
  assert.equal((await type(server, "anmeldung-oeffnen")).status, 0);
  assert.equal((await server.call("GET", "/session", null, { cookie })).body.signed_in, true);
});

test("der Riegel: zu mit Grund, auf erst, wenn die Löschliste zur Datenbank passt", async () => {
  const server = await newServer();
  await addMember("p1");
  const visit = async () => code(await server.call("GET", "/session"));
  assert.match((await type(server, "riegel-zu")).text, /fehlt der Grund/);
  assert.match((await type(server, "nach-ruecksprung")).text, /Zuerst den Riegel/);
  await type(server, "riegel-zu Zurückspielen nach einem Fehler");
  assert.equal(await visit(), "paused");
  assert.match((await type(server, "stand")).text, /Riegel: zu seit .*2027.*, Zurückspielen nach einem Fehler/);
  await rememberGone("p1", "erased"); // gelöscht, und durch das Zurückspielen wieder da
  assert.match((await type(server, "riegel-auf")).text, /wieder da[\s\S]*nach-ruecksprung/);
  assert.equal(await visit(), "paused");
  assert.match((await type(server, "nach-ruecksprung")).text, /gelöscht 1/);
  assert.equal(await db.value("SELECT count(*) FROM member"), 0);
  assert.equal((await type(server, "riegel-auf")).status, 0);
  assert.equal(await visit(), 200);
});

test("nach dem Zurücksetzen geht der Riegel erst auf, wenn aufgeräumt ist, auch wenn die Löschliste leer ist", async () => {
  const server = await newServer({ pause: false });
  await addMember("p1");
  const cookie = await signIn("p1");
  const session = await db.one("SELECT * FROM auth_session");
  await db.run("DELETE FROM auth_session"); // Das Gerät wurde gestohlen, und die Person hat überall abgemeldet
  await type(server, "riegel-zu Fehler");
  assert.match((await type(server, "riegel-zu nochmals")).text, /schon zu, seit/);
  // Cloudflare setzt die Hauptdatenbank zurück: Die Sitzung ist wieder da, und vom Riegel weiss sie nichts
  const names = Object.keys(session);
  await db.run(["INSERT INTO auth_session (", names.join(), ") VALUES (", names.map(() => "?").join(), ")"].join(""), ...Object.values(session));
  await db.batch([["DROP TRIGGER audit_log_no_early_delete"], ["DELETE FROM audit_log"]]);
  assert.match((await type(server, "riegel-auf")).text, /zurückgesetzt, seit der Riegel zu ist[\s\S]*nach-ruecksprung/);
  assert.equal((await type(server, "nach-ruecksprung")).status, 0);
  assert.equal((await type(server, "riegel-auf")).status, 0);
  assert.equal((await server.call("GET", "/session", null, { cookie })).body.signed_in, false);
  assert.match((await type(server, "riegel-auf")).text, /Zuerst den Riegel schliessen/);
});

test("eine neue Mail-Adresse von Hand: nur nach dem Ja, und die alte gilt danach nirgends mehr", async () => {
  const server = await newServer();
  await addMember("p1");
  await addMember("p2");
  assert.match((await type(server, "konto-adresse p1@beispiel.test")).text, /fehlt die neue Adresse/);
  assert.match((await type(server, "konto-adresse p1@beispiel.test p2@beispiel.test", { answers: ["ja"] })).text, /schon ein Konto/);
  assert.match((await type(server, "konto-adresse p1@beispiel.test neu@beispiel.test", { answers: ["nein"] })).text, /Nichts geändert/);
  assert.equal((await type(server, "konto-adresse p1@beispiel.test neu@beispiel.test", { answers: ["ja"] })).status, 0);
  assert.equal(await db.value("SELECT email FROM auth_user WHERE id = 'p1'"), "neu@beispiel.test");
  assert.equal(await db.value("SELECT kind FROM security_event WHERE member_id = 'p1'"), "email_changed");
  assert.equal(await secondDb.value("SELECT what FROM stop_list WHERE subject = 'p1'"), "mail_changed");
  assert.equal((await type(server, "konto-adresse p1 zweite@beispiel.test", { answers: ["ja"] })).status, 0, "auch mit der Kennung");
});

test("«stand» nennt, was zu tun ist", async () => {
  const server = await newServer();
  await addMember("t1", { role: "team" });
  await db.run("INSERT INTO job_run (name, last_error_at, last_error) VALUES ('sicherung-lauf', ?, 'Der Speicher sagt Nein')", clock.now());
  const { text } = await type(server, "stand");
  for (const line of [
    "Riegel: offen",
    "chat AUS",
    "Daten: 1 Konten, 0 Dokumente, 0 öffentliche Fassungen. Im Team: 1",
    "Letzte Sicherung: noch nie",
    "Gescheitert: sicherung-lauf",
    "stimmt mit der Datenbank",
  ])
    assert.ok(text.includes(line), line);
});

// ---- Sicherung ------------------------------------------------------------------------------------------------------------------------------

/** Ein Laptop mit Dateien in einem eigenen Ordner, wie nach «npm run dev». */
async function laptop(t) {
  const folder = mkdtempSync(join(tmpdir(), "openahv-test-"));
  const server = await newServer({ pause: false });
  const open = (name, which) => sqliteDriver(openSqlite(join(folder, name), which));
  server.environment.driver = open("openahv.sqlite", "main");
  server.environment.secondDriver = open("loeschliste.sqlite", "second");
  writeFileSync(join(folder, "geheim.json"), JSON.stringify(server.secrets));
  await seed();
  t.after(() => {
    server.environment.driver.raw.close();
    server.environment.secondDriver.raw.close();
    rmSync(folder, { recursive: true, force: true });
  });
  return { server, folder, enter: (line, more) => type(server, line, { folder, ...more }) };
}

test("üben auf dem Laptop: Kopie, etwas geschieht, zurückspielen, und «npm run dev» startet danach", async (t) => {
  const { server, folder, enter } = await laptop(t);
  assert.match((await enter("ueben-einrichten")).text, /Bereit/);
  assert.match((await enter("kopien")).text, /Konten, \d+ Dokumente/);
  await server.call("DELETE", "/account", null, { cookie: await signIn("beispiel-a") });
  assert.equal((await enter("konto-sperren beispiel-c@beispiel.test Übung")).status, 0);
  await db.run("UPDATE document SET title = 'kaputt'");
  assert.match((await enter("zurueckspielen", { answers: ["nein"] })).text, /Nichts geändert/);
  assert.equal(await db.value("SELECT count(*) FROM document WHERE title <> 'kaputt'"), 0);
  const { status, text } = await enter("zurueckspielen", { answers: ["ja"] });
  assert.equal(status, 0, text);
  assert.match(text, /neuer als die Kopie und gilt/);
  assert.equal(await db.value("SELECT count(*) FROM document WHERE title = 'kaputt'"), 0);
  // Beides geschah erst nach der Kopie und gilt trotzdem. Das ist der Sinn der Übung
  assert.equal(await db.value("SELECT count(*) FROM member WHERE id = 'beispiel-a'"), 0, "gelöscht bleibt gelöscht");
  assert.equal(await db.value("SELECT status FROM member WHERE id = 'beispiel-c'"), "blocked", "gesperrt bleibt gesperrt");
  assert.ok(
    readdirSync(folder).some((name) => name.startsWith("alt-")),
    "die alten Dateien bleiben",
  );
  assert.equal(await secondDb.value("SELECT is_open FROM gate"), 0, "der Riegel bleibt zu, bis ein Mensch ihn öffnet");
  assert.equal((await enter("riegel-auf")).status, 0);
  // Dieselbe Prüfung wie beim Start von «npm run dev»
  for (const [name, which] of [
    ["openahv.sqlite", "main"],
    ["loeschliste.sqlite", "second"],
  ])
    openSqlite(join(folder, name), which).close();
});

test("ein geschlossener geheimer Link: Nach dem Zurückspielen nennt der Befehl den Entwurf, und ein zweiter lässt ihn wieder zu", async (t) => {
  const { enter } = await laptop(t);
  await enter("ueben-einrichten");
  const { id, code: draft } = await db.one("SELECT id, code FROM document WHERE public_edition IS NOT NULL ORDER BY code LIMIT 1");
  await closeLink(draft, { rule: "respekt" }, { id: "beispiel-team" });
  await rememberGone(id, "link_closed");
  advanceClock({ hours: 1 });
  const { text } = await enter("zurueckspielen", { answers: ["ja"] });
  assert.match(text, /geheimer Link geschlossen 1/);
  assert.match(text, new RegExp(`die das Team geschlossen hatte: ${draft}\\. Sie bleiben zu`));
  assert.match((await enter("link-zulassen")).text, /Es fehlt die Kennung/);
  const again = `link-zulassen ${draft.toLowerCase()}`;
  assert.equal((await enter(again)).status, 0);
  assert.equal(await db.value("SELECT count(*) FROM link_gate"), 0);
  assert.equal(await db.value("SELECT template FROM mail_queue ORDER BY created_at DESC LIMIT 1"), "link_reopened");
  assert.match((await enter(again)).text, /nicht geschlossen/);
  const opened = await enter("riegel-auf");
  assert.equal(opened.status, 0, opened.text);
});

/** Zwei frische, leere Datenbanken, wie sie ein Mensch bei Cloudflare angelegt hat. */
async function emptyPair(server, { keepSecond = false } = {}) {
  const { DatabaseSync } = await import("node:sqlite");
  const open = () => {
    const raw = new DatabaseSync(":memory:");
    raw.exec("PRAGMA foreign_keys = ON");
    return sqliteDriver(raw);
  };
  server.environment.driver = open();
  if (!keepSecond) server.environment.secondDriver = open();
}
async function realSite(t) {
  const server = await newServer({ pause: false });
  await seed();
  const place = fakeS3({ now: () => clock.now() });
  const people = await Promise.all(["person-1", "person-2"].map(newKeyPair));
  Object.assign(server.secrets, place.secrets, { OPENAHV_KOPIE_FUER: people.map((entry) => entry.open).join(", ") });
  setOutside(place.answer);
  t.after(() => setOutside());
  await writeCopy();
  return { server, people, place, enter: (line, more) => type(server, `${line} --wo echt`, more) };
}

test("Weg B: Das Konto bei Cloudflare ist weg. Aus der Kopie entsteht alles neu, auch die Löschliste", async (t) => {
  const { server, people, enter } = await realSite(t);
  const members = await db.value("SELECT count(*) FROM member");
  assert.match((await enter("zurueckspielen", { secrets: [people[1].secret], answers: ["ja"] })).text, /nicht leer/);
  await emptyPair(server);
  assert.match((await enter("zurueckspielen", { secrets: ["falsch"] })).text, /kein geheimer Schlüssel/);
  assert.match((await enter("zurueckspielen", { secrets: [(await newKeyPair("fremd")).secret] })).text, /öffnet die Kopie nicht/);
  const { status, text } = await enter("zurueckspielen", { secrets: [people[1].secret], answers: ["ja"] });
  assert.equal(status, 0, text);
  assert.match(text, /Löschliste kommt darum auch aus dem Speicher/);
  assert.match(text, /Notbremsen, so wie damals: chat AUS, platform an/);
  assert.equal(await db.value("SELECT count(*) FROM member"), members);
  assert.equal((await enter("riegel-auf")).status, 0);
  assert.equal((await server.call("GET", "/session")).status, 200);
});

test("Weg B mit der alten Löschliste: Was seit der Kopie gelöscht wurde, bleibt weg", async (t) => {
  const { server, people, enter } = await realSite(t);
  await server.call("DELETE", "/account", null, { cookie: await signIn("beispiel-a") });
  await emptyPair(server, { keepSecond: true });
  const { text } = await enter("zurueckspielen", { secrets: [people[0].secret], answers: ["ja"] });
  assert.match(text, /neuer als die Kopie und gilt[\s\S]*gelöscht 1/);
  assert.equal(await db.value("SELECT count(*) FROM member WHERE id = 'beispiel-a'"), 0);
});

test("Weg B, beide Datenbanken sind weg: Was seit der Kopie gelöscht und gesperrt wurde, bleibt es trotzdem", async (t) => {
  const { server, people, enter } = await realSite(t);
  advanceClock({ hours: 9 });
  await server.call("DELETE", "/account", null, { cookie: await signIn("beispiel-a") });
  await decidePerson("beispiel-c", { decision: "block", reason: "Übung" }, OPERATOR);
  await copyListIfChanged();
  await emptyPair(server);
  const { status, text } = await enter("zurueckspielen", { secrets: [people[0].secret], answers: ["ja"] });
  assert.equal(status, 0, text);
  assert.match(text, /Löschliste kommt darum auch aus dem Speicher[\s\S]*gelöscht 1, gesperrt 1/);
  assert.equal(await db.value("SELECT count(*) FROM member WHERE id = 'beispiel-a'"), 0);
  assert.equal(await db.value("SELECT status FROM member WHERE id = 'beispiel-c'"), "blocked");
  assert.equal(await secondDb.value("SELECT is_open FROM gate"), 0, "der Riegel bleibt zu");
});

test("Weg B, und die neue zweite Datenbank hat schon Tabellen: Sie gilt nicht als die alte, und Gelöschtes bleibt weg", async (t) => {
  const { server, people, enter } = await realSite(t);
  advanceClock({ hours: 9 });
  await server.call("DELETE", "/account", null, { cookie: await signIn("beispiel-a") });
  await copyListIfChanged();
  await emptyPair(server);
  server.environment.secondDriver = sqliteDriver(openSqlite(":memory:", "second")); // wie nach «wrangler d1 migrations apply»
  await secondDb.run("UPDATE d1_migrations SET applied_at = '2027-03-02 08:00:00'");
  const { status, text } = await enter("zurueckspielen", { secrets: [people[0].secret], answers: ["ja"] });
  assert.equal(status, 0, text);
  assert.match(text, /Löschliste kommt darum auch aus dem Speicher[\s\S]*gelöscht 1/);
  assert.equal(await db.value("SELECT count(*) FROM member WHERE id = 'beispiel-a'"), 0);
});

test("eine neuere Kopie, die nicht von unserem Server stammt, zählt nicht, und der Befehl sagt es", async (t) => {
  const { server, people, place, enter } = await realSite(t);
  const body = '{"pieces":[],"rows":{"main.member":5},"finished_at":"9999-01-01T00:00:00.000Z"}';
  place.versions.push({ key: "9999-01-01/inhalt.json", id: "fremd", at: clock.now(), body: Buffer.from(body), lockedUntil: "" });
  await emptyPair(server);
  assert.match((await enter("zurueckspielen 9999-01-01", { secrets: [people[0].secret] })).text, /hat nicht unser Server gemacht/);
  const { status, text } = await enter("zurueckspielen", { secrets: [people[0].secret], answers: ["ja"] });
  assert.equal(status, 0, text);
  assert.match(text, /Achtung: 1 neuere Kopien hat nicht unser Server gemacht/);
});

test("zur Probe einspielen: Der Befehl zählt nach und ändert nichts, und eine verdorbene Kopie fällt auf", async (t) => {
  const { server, people, place, enter } = await realSite(t);
  const members = await db.value("SELECT count(*) FROM member");
  const values = place.secrets;
  // Die echten Datenbanken fasst er gar nicht erst an
  for (const name of ["driver", "secondDriver"])
    for (const way of ["query", "batch"]) server.environment[name][way] = () => assert.fail("fasst die echte Datenbank an");
  const { OPENAHV_KOPIE_FUER: _open, ...secrets } = server.secrets;
  const { status, text } = await enter("kopie-pruefen", { secrets: [people[1].secret], values: { ...secrets, ...values } });
  assert.equal(status, 0, text);
  assert.match(text, new RegExp(`Sie lässt sich einspielen: ${members} Konten, 8 Dokumente`));
  const piece = place.versions.find((entry) => /0009-\w+\.jwe$/.test(entry.key));
  piece.body = Buffer.from("verdorben");
  assert.match((await enter("kopie-pruefen", { secrets: [people[1].secret], values: { ...secrets, ...values } })).text, /fehlt oder ist beschädigt/);
});

test("Weg B bricht mittendrin ab: Eine halbe Löschliste gilt nie als die neuste", async (t) => {
  const { server, people, enter } = await realSite(t);
  await rememberGone("jemand", "erased");
  await copyListIfChanged();
  await emptyPair(server);
  const { batch } = server.environment.secondDriver;
  let calls = 0;
  server.environment.secondDriver.batch = async (steps) => {
    calls += 1;
    if (calls === 2) throw new Error("Verbindung weg");
    return batch(steps);
  };
  await assert.rejects(enter("zurueckspielen", { secrets: [people[0].secret], answers: ["ja"] }), /Verbindung weg/);
  server.environment.secondDriver.batch = batch;
  assert.ok((await secondDb.value("SELECT count(*) FROM sqlite_master")) > 0, "der Test taugt nur, wenn schon etwas da ist");
  assert.match((await enter("zurueckspielen", { secrets: [people[0].secret], answers: ["ja"] })).text, /zweite Datenbank ist nur halb gefüllt/);
  await emptyPair(server);
  const { status, text } = await enter("zurueckspielen", { secrets: [people[0].secret], answers: ["ja"] });
  assert.equal(status, 0, text);
  assert.equal(await secondDb.value("SELECT count(*) FROM stop_list WHERE subject = 'jemand'"), 1);
  assert.ok(await db.value("SELECT last_ok_at FROM job_run WHERE name = 'sicherung'"), "die Verwaltung weiss, wann die letzte Kopie war");
});

test("löschte der Server durch einen Fehler Konten, kommen sie zurück. Was Menschen selbst wollten, bleibt gelöscht", async (t) => {
  const { server, people, enter } = await realSite(t);
  const [copy] = await listCopies();
  const { main } = await readCopy(copy.folder, await secretKey(people[0].secret));
  advanceClock({ hours: 1 });
  const before = clock.now();
  advanceClock({ minutes: 1 });
  await server.call("DELETE", "/account", null, { cookie: await signIn("beispiel-a") });
  await eraseAccount("beispiel-b", BY_ITSELF.unused); // der Fehler
  await rememberGone("ein-vorschlag", "erased");
  const goBack = async () => {
    await emptyPair(server, { keepSecond: true });
    await loadInto(db, structuredClone(main));
    return enter("nach-ruecksprung");
  };
  assert.match((await enter("loeschungen-zuruecknehmen gestern")).text, /Zuerst den Riegel schliessen/);
  await enter("riegel-zu Fehler");
  assert.match((await enter("loeschungen-zuruecknehmen gestern")).text, /fehlt der Zeitpunkt/);
  assert.match((await enter(`loeschungen-zuruecknehmen ${before}`, { answers: ["nein", "nein"] })).text, /Nichts geändert/);
  const { text } = await enter(`loeschungen-zuruecknehmen ${before}`, { answers: ["ja", "nein"] });
  assert.match(
    text,
    /1 Konten auf Wunsch der Person\. Sie bleiben gelöscht\n {2}1 Konten vom Server selbst: 24 Monate nicht benutzt\n {2}1 Vorschläge/,
  );
  assert.match(text, /1 Einträge gestrichen/);
  assert.equal((await goBack()).status, 0);
  // Zu spät: Die Datenbank weiss jetzt nicht mehr, wer was löschte. Sonst hiesse es, die Menschen hätten es selbst gewollt
  assert.match((await enter(`loeschungen-zuruecknehmen ${before}`, { answers: ["ja", "ja"] })).text, /hier zu spät/);
  assert.deepEqual(
    (await db.all("SELECT id FROM member WHERE id IN ('beispiel-a', 'beispiel-b')")).map((row) => row.id),
    ["beispiel-b"],
  );
  assert.equal(await secondDb.value("SELECT count(*) FROM stop_list WHERE subject = 'ein-vorschlag'"), 1);
  assert.equal((await enter("riegel-auf")).status, 0);
});

test("auf der echten Seite bestellt «kopie-machen» nur, denn der Laptop hat keinen Zugang zum Speicher", async (t) => {
  const { enter } = await realSite(t);
  await db.run("INSERT INTO job_run (name, last_ok_at) VALUES ('sicherung', ?)", clock.now());
  assert.match((await enter("kopie-machen")).text, /nächsten Lauf/);
  assert.equal(await db.value("SELECT last_ok_at FROM job_run WHERE name = 'sicherung'"), null);
});

test("ein neues Paar Schlüssel: zwei Zeilen, und sie gehören zusammen", async () => {
  const server = await newServer();
  assert.match((await type(server, "schluessel Mein-Name!")).text, /kleinen Buchstaben/);
  const { text } = await type(server, "schluessel person-1");
  assert.match(text, /\n {2}person-1=[\w-]{87}\n/);
  assert.equal((await secretKey(/openahv-kopie-[\w-]+/.exec(text)[0])).type, "private");
});

test("der Speicher: anlegen, sperren, und der Befehl versucht selbst zu löschen", async (t) => {
  t.after(() => setOutside());
  const server = await newServer();
  const set = (more) => {
    const place = fakeS3({ now: () => clock.now(), made: false, ...more });
    setOutside(place.answer);
    server.environment.secrets = { ...server.secrets, ...place.secrets };
    return place;
  };
  const enter = async (place) => {
    const { OPENAHV_ABLAGE, OPENAHV_ABLAGE_KENNUNG, OPENAHV_ABLAGE_SCHLUESSEL } = place.secrets;
    return type(server, "ablage-einrichten --wo echt", { values: { OPENAHV_ABLAGE }, secrets: [OPENAHV_ABLAGE_KENNUNG, OPENAHV_ABLAGE_SCHLUESSEL] });
  };
  const good = set();
  const { status, text } = await enter(good);
  assert.equal(status, 0, text);
  assert.match(text, /Löschen trotz Sperre: abgelehnt[\s\S]*Sperre verkürzen: abgelehnt[\s\S]*bereit/);
  assert.match(good.settings.lifecycle, /<Days>26<\/Days>/);
  assert.match(good.settings["object-lock"], /<Mode>COMPLIANCE<\/Mode><Days>26<\/Days>/);
  assert.equal((await enter(good)).status, 0, "zweimal schadet nicht");
  assert.match((await enter(set({ leaky: true }))).text, /darf nicht sein/);
});

test("jede Umgebung hat ihre eigene Adresse, und jeder Befehl steht in der Anleitung", () => {
  assert.notEqual(settingsOf("echt").vars.OPENAHV_ADRESSEN, settingsOf("test").vars.OPENAHV_ADRESSEN);
  const guide = readFileSync(new URL("../../betrieb/README.md", import.meta.url), "utf8");
  for (const name of Object.keys(COMMANDS)) assert.ok(guide.includes(name), `${name} fehlt in betrieb/README.md`);
});

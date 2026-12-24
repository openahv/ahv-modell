// Was das Team über ein Konto entscheidet. Die Verwaltung ruft decidePerson() genau so auf, wie es hier der kleine Ersatz tut.

import assert from "node:assert/strict";
import { test } from "node:test";
import { mails } from "../../src/konten/mails.js";
import { decidePerson } from "../../src/konten/personen.js";
import { clock, db, secondDb } from "../../src/plattform/index.js";
import { ApiError } from "../../src/rahmen/fehler.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";

const stand = {
  konten: {
    routes: {
      getProfile: async ({ member }) => ({ display_name: `Beispielperson ${member.id}`, revision: 1 }),
      listConsents: async () => ({ items: [], next: null }), // geht auch mit einem gesperrten Konto
    },
  },
  verwaltung: { routes: { decidePerson: async ({ path, body, member }) => decidePerson(path.id, body, member) } },
};
const start = async () => {
  const server = await newServer({ stage: 1, parts: stand });
  await addMember("team-1", { role: "team" });
  await addMember("team-2", { role: "team" });
  await addMember("person");
  return server;
};
const decide = async (server, id, decision, { by = "team-1", session = {}, reason = "Gerät gestohlen" } = {}) =>
  server.call("POST", `/admin/people/${id}`, { decision, ...(reason === null ? {} : { reason }) }, { cookie: await signIn(by, session) });
const codeOf = (answer) => answer.body?.error.code ?? answer.status;
const refusedWith = (code) => (error) => error instanceof ApiError && error.code === code;
const lastLog = () => db.one("SELECT actor_id, action, object, reason FROM audit_log ORDER BY id DESC LIMIT 1");
const waiting = async () => (await db.all("SELECT template, member_id FROM mail_queue ORDER BY id")).map((row) => `${row.template} ${row.member_id}`);
const listed = async (id) => (await secondDb.all("SELECT what FROM stop_list WHERE subject = ? ORDER BY what", id)).map((row) => row.what);

test("sperren wirkt auf allen Geräten sofort, auch bei jemandem aus dem Team", async () => {
  const server = await start();
  const stolen = [await signIn("team-2"), await signIn("team-2", { ownDevice: false })];
  for (const cookie of stolen) assert.equal((await server.call("GET", "/profile", null, { cookie })).status, 200);
  assert.equal((await decide(server, "team-2", "block")).status, 204);
  for (const cookie of stolen) assert.equal(codeOf(await server.call("GET", "/profile", null, { cookie })), "not_signed_in");
  // Auch neu angemeldet geht nur noch, was für Gesperrte offen ist: das Eigene herausgeben und löschen
  const again = await signIn("team-2");
  assert.equal(codeOf(await server.call("GET", "/profile", null, { cookie: again })), "blocked");
  assert.equal(codeOf(await server.call("POST", "/admin/people/person", { decision: "block", reason: "x" }, { cookie: again })), "blocked");
  assert.equal((await server.call("GET", "/consents", null, { cookie: again })).status, 200);
  assert.deepEqual(await lastLog(), { actor_id: "team-1", action: "account.block", object: "konto:team-2", reason: "Gerät gestohlen" });
  assert.deepEqual(await waiting(), ["account_blocked team-2"]);
  assert.deepEqual(await listed("team-2"), ["blocked"]);
  assert.equal(await db.value("SELECT device FROM security_event WHERE member_id = 'team-2' AND kind = 'sessions_ended'"), "Team OpenAHV");
});

test("entsperren gibt das Konto zurück, und die Löschliste vergisst es", async () => {
  const server = await start();
  await decide(server, "person", "block");
  assert.equal((await decide(server, "person", "unblock", { reason: "geklärt" })).status, 204);
  assert.equal((await server.call("GET", "/profile", null, { cookie: await signIn("person") })).status, 200);
  assert.deepEqual(await listed("person"), []);
  assert.equal((await lastLog()).action, "account.unblock");
});

test("Sitzungen beenden meldet ab, sperrt aber nicht", async () => {
  const server = await start();
  const cookie = await signIn("person");
  assert.equal((await decide(server, "person", "end_sessions")).status, 204);
  assert.equal(codeOf(await server.call("GET", "/profile", null, { cookie })), "not_signed_in");
  assert.equal((await server.call("GET", "/profile", null, { cookie: await signIn("person") })).status, 200);
});

test("Faktoren zurücksetzen lässt keinen einzigen Weg offen", async () => {
  const server = await start();
  const now = clock.now();
  await db.batch([
    ["INSERT INTO auth_totp (id, secret, userId, verified, createdAt) VALUES ('t', 'x', 'person', 1, ?)", clock.now()],
    [
      "INSERT INTO auth_account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES ('a', 'person', 'credential', 'person', '$argon2id$x', ?, ?)",
      now,
      now,
    ],
    ["INSERT INTO recovery_code (member_id, number, code_hash, created_at) VALUES ('person', 1, '$argon2id$x', '2027-01-01')"],
  ]);
  const cookie = await signIn("person");
  assert.equal((await decide(server, "person", "reset_factors")).status, 204);
  assert.equal(codeOf(await server.call("GET", "/profile", null, { cookie })), "not_signed_in");
  for (const [table, column] of [
    ["auth_passkey", "userId"],
    ["auth_totp", "userId"],
    ["auth_account", "userId"],
    ["auth_session", "userId"],
    ["recovery_code", "member_id"],
  ]) {
    const left = await db.all(`SELECT ${column} AS id FROM ${table}`);
    assert.ok(!left.some((row) => row.id === "person"), table);
  }
  assert.equal(await db.value("SELECT reset_from FROM member WHERE id = 'person'"), clock.plus({ days: 3 }));
  assert.deepEqual(
    await listed("person"),
    ["codes_gone", "factor_removed", "password_gone"],
    "keiner der drei Wege kommt mit einer Sicherung zurück",
  );
  assert.deepEqual(await waiting(), ["factors_reset person"]);
  // Die Faktoren der anderen bleiben
  assert.equal(await db.value("SELECT count(*) FROM auth_passkey"), 2);
});

test("niemand entscheidet über sich selbst, und nur mit frischem Faktor", async () => {
  const server = await start();
  for (const decision of ["block", "unblock", "end_sessions", "reset_factors"]) {
    assert.equal(codeOf(await decide(server, "team-1", decision)), "not_allowed", decision);
    assert.equal(codeOf(await decide(server, "person", decision, { session: { fresh: false } })), "fresh_factor_needed", decision);
    assert.equal(codeOf(await decide(server, "team-1", decision, { by: "person" })), "not_allowed", decision);
  }
  assert.equal(await db.value("SELECT count(*) FROM audit_log"), 0);
  assert.equal(await db.value("SELECT status FROM member WHERE id = 'team-1'"), "active");
});

test("jede Mail über den Zugang nennt den Grund wörtlich und einen Weg, sich zu wehren", async () => {
  const server = await start();
  const mail = async (decision, reason) => {
    await db.run("DELETE FROM mail_queue");
    const answer = await decide(server, "person", decision, { reason });
    assert.equal(answer.status, 204, answer.text);
    const row = await db.one("SELECT template, data FROM mail_queue WHERE member_id = 'person'");
    return mails[row.template](JSON.parse(row.data)).text;
  };
  for (const decision of ["block", "unblock", "end_sessions", "reset_factors"]) {
    const reason = `Ihr Laptop ist weg, sagt «${decision}».`;
    const text = await mail(decision, reason);
    assert.ok(text.includes(`Der Grund: ${reason}`), text);
    assert.ok(decision === "unblock" || text.includes("https://openahv.test/meldung"), text);
    assert.equal((await lastLog()).reason, reason, "im Protokoll steht dasselbe");
  }
  // Ein Zeilenwechsel sieht nie aus wie ein neuer Absatz von uns. Was wie der Name klingt, fehlt nur im Protokoll
  assert.match(
    await mail("end_sessions", "Beispielperson hat angerufen.\n\nFreundliche Grüsse"),
    /Der Grund: Beispielperson hat angerufen\. Freundliche Grüsse\n/,
  );
  assert.equal((await lastLog()).reason, "… hat angerufen. Freundliche Grüsse");
});

test("wer noch keinen Namen hat, heisst «Neue Person», und im Protokoll fehlt deswegen kein Wort", async () => {
  const server = await start();
  await db.run("UPDATE profile SET display_name = 'Neue Person' WHERE member_id = 'person'");
  const reason = "Eine fremde Person war angemeldet. Bitte richten Sie eine neue App ein.";
  assert.equal((await decide(server, "person", "end_sessions", { reason })).status, 204);
  assert.equal((await lastLog()).reason, reason);
});

test("ein Grund passt immer in die Mail", async () => {
  const server = await start();
  const tooLong = await decide(server, "person", "end_sessions", { reason: "x".repeat(401) });
  assert.deepEqual([codeOf(tooLong), tooLong.body.error.field], ["invalid", "reason"]);
  assert.deepEqual(await waiting(), []);
  assert.equal((await decide(server, "person", "end_sessions", { reason: '"'.repeat(400) })).status, 204, "auch wenn jedes Zeichen zwei braucht");
});

test("ein Grund gehört dazu, und derselbe Entscheid gilt nicht zweimal", async () => {
  const server = await start();
  assert.equal(codeOf(await decide(server, "person", "block", { reason: null })), "invalid");
  assert.equal(codeOf(await decide(server, "person", "block", { reason: "   " })), "invalid");
  assert.equal(codeOf(await decide(server, "person", "unblock")), "conflict");
  assert.equal((await decide(server, "person", "block")).status, 204);
  assert.equal(codeOf(await decide(server, "person", "block", { by: "team-2" })), "conflict");
  assert.equal((await decide(server, "person", "reset_factors")).status, 204);
  assert.equal(codeOf(await decide(server, "person", "reset_factors", { by: "team-2" })), "conflict");
  assert.equal(codeOf(await decide(server, "gibt-es-nicht-gibt-es-nicht", "block")), "not_found");
  assert.equal(await db.value("SELECT count(*) FROM audit_log"), 2);
});

test("ein Entscheid gilt ganz oder gar nicht", async () => {
  await start();
  await db.run("DROP TABLE mail_queue");
  await assert.rejects(decidePerson("person", { decision: "block", reason: "x" }, { id: "team-1" }));
  assert.equal(await db.value("SELECT status FROM member WHERE id = 'person'"), "active");
  assert.equal(await db.value("SELECT count(*) FROM audit_log"), 0);
  assert.deepEqual(await listed("person"), []);
});

test("im Protokoll steht die Regel vor dem Satz, und nie ein Name", async () => {
  await start();
  await decidePerson("person", { decision: "block", rule: "identitaet", reason: "Zweimal gemeldet" }, { id: "team-1" });
  assert.equal((await lastLog()).reason, "identitaet: Zweimal gemeldet");
  assert.doesNotMatch(JSON.stringify(await db.all("SELECT * FROM audit_log")), /Beispielperson|@/);
  assert.doesNotMatch(JSON.stringify(await db.all("SELECT * FROM mail_queue")), /Beispielperson|@/);
});

test("ein Wort, das nicht zu Personen passt, wird abgelehnt", async () => {
  await start();
  await assert.rejects(decidePerson("person", { decision: "statement" }, { id: "team-1" }), refusedWith("invalid"));
  await assert.rejects(decidePerson("person", { decision: "constructor" }, { id: "team-1" }), refusedWith("invalid"));
});

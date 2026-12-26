// Eigene Daten: herausgeben, Einwilligung zurückziehen, löschen. Der strengste Test sucht nach dem Löschen in allen Tabellen beider Datenbanken nach dem
// Namen und der Adresse.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { compareLists } from "../../src/kern/loeschliste.js";
import { caseOf } from "../../src/konten/faelle.js";
import { decidePerson } from "../../src/konten/personen.js";
import { clock, db, random, secondDb } from "../../src/plattform/index.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { elsewhere, invitationTo, lastMail, newAccount } from "../hilfe/konto.js";
import { newServer } from "../hilfe/server.js";

const TEAM = { id: "team" };
const NAME = "Beispielperson Quittenbaum";
const MAIL = "quittenbaum@privat.beispiel.test";
const PDF = "a".repeat(40);
const code = (answer) => answer.body?.error?.code ?? answer.status;

/** Alle Zeilen aller Tabellen beider Datenbanken. */
async function everything() {
  const found = {};
  for (const [which, database] of [
    ["", db],
    ["zweite: ", secondDb],
  ])
    for (const { name } of await database.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"))
      found[which + name] = await database.all(["SELECT * FROM", name].join(" "));
  return found;
}
const hits = (all, pattern) =>
  Object.entries(all).flatMap(([table, rows]) => rows.filter((row) => pattern.test(JSON.stringify(row))).map((row) => ({ table, ...row })));

/** Ein Vorschlag mit einer erschienenen Fassung, so wie ihn dokumente und oeffentlich anlegen. */
async function publish(owner, name, documentCode) {
  const id = random.id();
  const consent = random.id();
  const now = clock.now();
  await db.batch([
    [
      "INSERT INTO document (id, code, kind, owner_id, title, draft, created_at, updated_at) VALUES (?, ?, 'proposal', ?, ?, '{}', ?, ?)",
      id,
      documentCode,
      owner,
      `Vorschlag von ${name}`,
      now,
      now,
    ],
    ["INSERT INTO document_snapshot (document_id, revision, content, created_at) VALUES (?, 1, ?, ?)", id, JSON.stringify({ von: name }), now],
    [
      "INSERT INTO consent (id, member_id, purpose, object, text_version, given_at) VALUES (?, ?, 'publish', ?, '2027-01', ?)",
      consent,
      owner,
      id,
      now,
    ],
    [
      `INSERT INTO edition (document_id, number, state, title, summary, content, basis, author_name, author_interests, consent_id, submitted_at)
       VALUES (?, 1, 'waiting', 'Titel', ?, '{}', ?, ?, '[]', ?, ?)`,
      id,
      `Von ${name}`,
      "b".repeat(64),
      name,
      consent,
      now,
    ],
    [
      `INSERT INTO edition_result (document_id, number, model_fingerprint, model_version, data_as_of, card, result, computed_by, computed_at)
       VALUES (?, 1, ?, '1.1.0', '2026-11-30', '{}', '{}', 'team', ?)`,
      id,
      "a".repeat(64),
      now,
    ],
    ["UPDATE edition SET state = 'public', decided_by = 'team', decided_at = ?, published_at = ? WHERE document_id = ?", now, now, id],
    ["INSERT INTO statement (document_id, body, by_name, set_at) VALUES (?, 'Stimmt nicht', 'Beispielperson B', ?)", id, now],
  ]);
  return id;
}

const ticket = (more) => {
  const row = {
    id: random.id(),
    code: random.code(),
    secret_hash: "x",
    client_key: random.id(),
    kind: "feedback",
    subject: "seite:rechner",
    document_id: null,
    about_id: null,
    member_id: null,
    reporter_name: null,
    reply_email: null,
    body: `Es geht um ${NAME}`,
    evidence: null,
    due_at: clock.plus({ days: 2 }),
    created_at: clock.now(),
    updated_at: clock.now(),
    ...more,
  };
  const names = Object.keys(row);
  return { id: row.id, step: [`INSERT INTO ticket (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})`, ...Object.values(row)] };
};

/** Eine Person, von der in jeder Tabelle etwas steht. Die zehn Ersatzcodes kosten eine Sekunde, darum nur auf Wunsch. */
async function rich({ codes = false } = {}) {
  const server = await newServer({ stage: 3 });
  await addMember("team", { role: "team" });
  await addMember("andere");
  const account = await newAccount(server, MAIL, { app: true, codes, domain: "quittenbaum-beratung.test" });
  const { id, browser } = account;
  const save = async (more) => {
    const { body } = await browser.call("GET", "/profile");
    const answer = await browser.call("PUT", "/profile", { display_name: body.display_name, revision: body.revision, ...more });
    assert.equal(answer.status, 200, answer.text);
  };
  await save({ display_name: NAME, headline: "Beratung Quittenbaum" });
  const { seen, proofs } = (await caseOf("verification", id)).details;
  const organisation = { name: "Quittenbaum Beratung", audience: "staff", staff_page: "https://www.quittenbaum-beratung.ch/team/quittenbaum" };
  const chosen = proofs.map((proof) => ({ id: proof.id, strength: "strong" }));
  await decidePerson(id, { decision: "confirm", seen, proofs: chosen, organisation }, TEAM);
  await browser.call("POST", "/verifications", { method: "org_email", address: "quittenbaum@anderswo.beispiel.test" });
  await save({
    display_name: `${NAME}-Neu`,
    about: `Ich bin ${NAME}`,
    website: "https://www.quittenbaum.ch/",
    interests: [{ group: "job", role: "Beratung" }],
  });
  // Das Team schreibt den Namen in den Grund, obwohl es das nicht soll
  await decidePerson(id, { decision: "end_sessions", reason: `Frau Quittenbaum hat angerufen, Mail ${MAIL}` }, TEAM);
  const cookie = await signIn(id);
  const call = (method, path, body = null, more = {}) => server.call(method, path, body, { cookie, ...more });

  const document = await publish(id, NAME, "K7M2QX");
  const legal = ticket({ kind: "threat", about_id: id, document_id: document, evidence: `Drohung von ${NAME}` });
  // Auch in der öffentlichen Antwort nennt das Team sie, obwohl es das nicht soll
  const said = { outcome: "Frau Quittenbaum hat recht, die Zahl ist berichtigt.", outcome_public: 1 };
  const own = ticket({ member_id: id, reporter_name: NAME, reply_email: MAIL, ...said });
  const quiet = ticket({ reply_email: MAIL.toUpperCase(), body: `Ohne Anmeldung geschrieben, ${NAME}`, kind: "broken", ...said });
  const quietLegal = ticket({ reply_email: MAIL, reporter_name: NAME, body: "Ohne Anmeldung eine Drohung gemeldet", kind: "threat" });
  await db.batch([
    ["INSERT INTO shelf (member_id, ref, position, added_at) VALUES (?, 'vorschlag:K7M2QX', 1, ?)", id, clock.now()],
    legal.step,
    own.step,
    quiet.step,
    quietLegal.step,
    ["INSERT INTO ticket_message (id, ticket_id, author, body, created_at) VALUES (?, ?, 'sender', ?, ?)", random.id(), own.id, NAME, clock.now()],
    ["INSERT INTO precaution (member_id, ticket_id, hidden_at) VALUES (?, ?, ?)", id, legal.id, clock.now()],
    // Ein erster Versuch zu eröffnen, nie zu Ende geführt. Er hängt noch an keinem Konto
    [
      "INSERT INTO mail_code (id, purpose, email, code_hash, created_at, expires_at) VALUES (?, 'signup', ?, 'x', ?, ?)",
      random.id(),
      MAIL,
      clock.now(),
      clock.plus({ minutes: 10 }),
    ],
  ]);
  const note = { document: null, anchor: "entscheid:C-1.4", body: `Notiz von ${NAME}`, model: { version: "1.1.0", commit: PDF }, revision: 0 };
  assert.equal((await call("PUT", "/notes/neue-notiz-quittenbaum-1", note)).status, 200);
  await call("POST", "/password/forgot", { email: MAIL });
  await call("POST", "/session/code", { email: MAIL, purpose: "recovery" });
  await server.settle();
  await invitationTo(MAIL);
  return { server, id, call, document, legal: legal.id, quiet: quiet.id, quietLegal: quietLegal.id, cookie };
}

test("nach dem Löschen steht in keiner Tabelle mehr Name oder Adresse, ausser im offenen Rechtsfall", async () => {
  const { server, id, call, legal, quiet, quietLegal } = await rich({ codes: true });
  // Zuerst: Der Test taugt nur, wenn wirklich in jeder Tabelle etwas steht, die an einer Person hängt. Kommt eine neue dazu, fällt es hier auf.
  for (const { name } of await db.all("SELECT name FROM sqlite_master WHERE type = 'table'"))
    for (const link of await db.all('SELECT "from" AS field, "table" AS target FROM pragma_foreign_key_list(?)', name))
      if (["member", "auth_user"].includes(link.target))
        assert.ok(await db.value(["SELECT count(*) FROM", name, "WHERE", link.field, "= ?"].join(" "), id), `${name}.${link.field} ist im Test leer`);
  const before = await everything();
  const filled = [...new Set(hits(before, /quittenbaum/i).map((row) => row.table))];
  assert.ok(filled.length >= 12, filled.join(", "));

  const answer = await call("DELETE", "/account");
  assert.equal(answer.status, 204, answer.text);
  assert.match(answer.headers.get("Set-Cookie"), /Max-Age=0/);
  await server.settle();
  const after = await everything();
  assert.deepEqual(
    hits(after, /quittenbaum/i).map((row) => [row.table, row.id]),
    [["ticket", legal]],
  );
  assert.deepEqual(
    [...new Set(hits(after, new RegExp(id)).map((row) => row.table))].sort(),
    ["audit_log", "zweite: stop_list"],
    "die Kennung nur noch hier",
  );
  assert.deepEqual(
    { ...(await db.one("SELECT kind, body, reply_email FROM ticket WHERE id = ?", quiet)) },
    { kind: "broken", body: null, reply_email: null },
    "auch was ohne Anmeldung, aber mit derselben Adresse kam, ist leer",
  );
  assert.deepEqual(
    { ...(await db.one("SELECT body, reporter_name, reply_email FROM ticket WHERE id = ?", quietLegal)) },
    { body: "Ohne Anmeldung eine Drohung gemeldet", reporter_name: null, reply_email: null },
    "im offenen Rechtsfall bleibt der Text, aber nicht, wer ihn schrieb",
  );
  assert.deepEqual(
    (await server.call("GET", "/public/outcomes")).body.items.map((item) => item.outcome),
    Array(2).fill("Frau … hat recht, die Zahl ist berichtigt."),
    "die öffentlichen Antworten bleiben, der Name nicht",
  );
  assert.deepEqual({ ...(await db.one("SELECT code, number FROM tombstone")) }, { code: "K7M2QX", number: 1 });
  assert.equal(lastMail(server, MAIL).template, "account_deleted");
  assert.equal(code(await call("GET", "/profile")), "not_signed_in");
});

test("auch wer im Team war, hinterlässt nichts, nicht einmal die Domain der eigenen Firma", async () => {
  const server = await newServer({ stage: 1 });
  const { browser } = await newAccount(server, MAIL, { role: "team", app: true, domain: "quittenbaum-beratung.test" });
  assert.ok(hits(await everything(), /quittenbaum-beratung/i).length);
  assert.equal((await browser.call("DELETE", "/account")).status, 204);
  assert.deepEqual(hits(await everything(), /quittenbaum/i), []);
});

test("eine frühere Mail-Adresse kennt der Server nicht mehr. Darum sagt die Datenschutzseite, was mit alten Meldungen ohne Anmeldung ist", async () => {
  const server = await newServer({ stage: 2 });
  const { browser } = await newAccount(server, "frueher@beispiel.test", { app: true });
  await browser.call("PATCH", "/account", { email: "jetzt@beispiel.test" });
  const { code: email_code } = lastMail(server, "jetzt@beispiel.test", "code").data;
  assert.equal((await browser.call("PATCH", "/account", { email: "jetzt@beispiel.test", email_code })).status, 200);
  await server.settle();
  assert.deepEqual(hits(await everything(), /frueher@/i), []);
  const page = readFileSync(new URL("../../../web/texts/de/plattform/seiten/datenschutz.md", import.meta.url), "utf8");
  assert.match(
    page,
    /ohne Anmeldung gemeldet haben, löschen wir mit, solange Ihre jetzige Mail-Adresse noch dabei steht\. Sonst löschen Sie es selbst über den Link/,
  );
});

test("das Konto lässt sich danach neu eröffnen, und nichts von früher ist da", async () => {
  const { server, call } = await rich();
  // Drei Codes in dieser Stunde, keiner benutzt. Mit dem Löschen beginnt die Zählung neu, sonst käme jetzt keine Mail mehr
  for (const from of [1, 2, 3]) await elsewhere(server, from).call("POST", "/session/code", { email: MAIL, purpose: "recovery" });
  await call("DELETE", "/account");
  await server.settle();
  const { browser } = await newAccount(server, MAIL);
  const { body } = await browser.call("GET", "/profile");
  assert.deepEqual([body.display_name, body.about, body.handle], ["Neue Person", "", null]);
});

test("steht die Löschliste still, löscht der Server nicht", async (t) => {
  const { id, call, server } = await rich();
  const { query } = server.environment.secondDriver;
  server.environment.secondDriver.query = async (step) => {
    if (/^INSERT INTO stop_list/.test(step.sql)) throw new Error("zu");
    return query(step);
  };
  t.after(() => Object.assign(server.environment.secondDriver, { query }));
  await assert.rejects(call("DELETE", "/account"));
  assert.equal(await db.value("SELECT count(*) FROM member WHERE id = ?", id), 1, "sonst käme es mit der nächsten Sicherung wieder");
});

test("scheitert das Löschen, bleibt das Konto auch später. Ging nur die Antwort der Datenbank verloren, ist es weg", async () => {
  const server = await newServer({ pause: false, strict: false });
  await addMember("p1");
  const cookie = await signIn("p1");
  const { driver } = server.environment;
  const { batch } = driver;
  const erase = async (instead) => {
    driver.batch = (steps) => (steps.some(({ sql }) => sql.startsWith("DELETE FROM auth_user")) ? instead(steps) : batch(steps));
    const { status } = await server.call("DELETE", "/account", null, { cookie });
    driver.batch = batch;
    return status;
  };
  const lost = () => Promise.reject(new Error("D1_ERROR: Network connection lost"));
  assert.equal(await erase(lost), 503);
  assert.equal(await secondDb.value("SELECT count(*) FROM stop_list"), 0, "sonst löschte es das nächste Zurückspielen");
  await compareLists();
  assert.equal(await erase((steps) => batch(steps).then(lost)), 204);
  assert.equal(await db.value("SELECT count(*) FROM member"), 0);
  assert.equal(await secondDb.value("SELECT what FROM stop_list"), "erased");
});

test("herausgeben: alles Eigene ist drin, nichts Geheimes und niemand anderes", async () => {
  const { id, call } = await rich({ codes: true });
  const answer = await call("GET", "/account/export");
  assert.equal(answer.status, 200, answer.text);
  assert.match(answer.headers.get("Content-Disposition"), /^attachment; filename="openahv-meine-daten-2027-03-01\.json"$/);
  const { konten, notizen } = answer.body;
  assert.equal(konten.account.email, MAIL);
  assert.equal(konten.profile.display_name, NAME);
  assert.equal(konten.profile.pending.display_name, `${NAME}-Neu`);
  assert.deepEqual([konten.access.password, konten.access.passkeys.length, konten.access.recovery_codes_left], [true, 1, 10]);
  assert.deepEqual(konten.consents.map((row) => row.purpose).sort(), ["account", "publish"]);
  assert.deepEqual(konten.confirmations.map((row) => row.status).sort(), ["confirmed", "pending"]);
  assert.deepEqual(
    konten.decisions_of_the_team.map((row) => row.action),
    ["account.accept_invitation", "account.confirm", "account.end_sessions"],
  );
  assert.equal(notizen.notes[0].body, `Notiz von ${NAME}`);
  for (const secret of [
    await db.value("SELECT password FROM auth_account WHERE userId = ?", id),
    await db.value("SELECT secret FROM auth_totp WHERE userId = ?", id),
    await db.value("SELECT token FROM auth_session WHERE userId = ?", id),
    await db.value("SELECT code_hash FROM recovery_code WHERE member_id = ?", id),
    await db.value("SELECT credentialID FROM auth_passkey WHERE userId = ?", id),
  ]) {
    assert.ok(secret);
    assert.ok(!answer.text.includes(secret));
  }
  assert.doesNotMatch(answer.text, /argon2id|"team"/);
  assert.equal((await call("GET", "/account/events")).body.items[0].kind, "exported");
  assert.equal(await db.value("SELECT count(*) FROM mail_queue WHERE template = 'exported'"), 1);
});

test("auch Gesperrte bekommen ihre Daten und können löschen, sonst nichts", async () => {
  const { id, server } = await rich();
  await decidePerson(id, { decision: "block", rule: "R-1" }, TEAM);
  const cookie = await signIn(id);
  const call = (method, path, body = null) => server.call(method, path, body, { cookie });
  assert.equal(code(await call("GET", "/profile")), "blocked");
  assert.equal((await call("GET", "/account/export")).status, 200);
  assert.equal((await call("GET", "/consents")).body.items.length, 2);
  assert.equal((await call("DELETE", "/consents/publish")).status, 204);
  assert.equal((await call("DELETE", "/account")).status, 204);
});

test("herausgeben und löschen verlangen einen frischen Nachweis", async () => {
  const { server, id } = await rich();
  const cookie = await signIn(id, { fresh: false });
  for (const [method, path] of [
    ["GET", "/account/export"],
    ["DELETE", "/account"],
    ["DELETE", "/consents/publish"],
    ["DELETE", "/consents/account"],
  ])
    assert.equal(code(await server.call(method, path, null, { cookie })), "fresh_factor_needed", path);
  assert.equal(await db.value("SELECT count(*) FROM member WHERE id = ?", id), 1);
});

// ---- Einwilligung ---------------------------------------------------------------------------------------------------------------------------

test("zurückziehen löscht alle Fassungen dieses Vorschlags, die Arbeitsfassung bleibt privat", async () => {
  const { id, call, document } = await rich();
  const second = await publish(id, NAME, "Q5KB9T");
  assert.equal((await call("DELETE", `/consents/publish?document=${document}`)).status, 204);
  assert.deepEqual(
    (await db.all("SELECT document_id FROM edition")).map((row) => row.document_id),
    [second],
  );
  assert.equal(await db.value("SELECT title FROM document WHERE id = ?", document), `Vorschlag von ${NAME}`);
  assert.equal(await db.value("SELECT code FROM tombstone"), "K7M2QX");
  assert.equal(await secondDb.value("SELECT what FROM stop_list WHERE subject = ?", document), "editions_erased");
  assert.deepEqual(new Set((await call("GET", "/consents")).body.items.map((item) => item.document)), new Set([second, null]));
  assert.equal(code(await call("DELETE", `/consents/publish?document=${document}`)), "not_found", "zurückgezogen ist es schon");
});

test("ohne Angabe gilt es für alle eigenen Vorschläge, nie für fremde", async () => {
  const { id, call } = await rich();
  await publish(id, NAME, "Q5KB9T");
  await db.run(
    "INSERT INTO verification (id, member_id, method, strength, status, confirmed_name, public_label, requested_at, decided_at, decided_by, expires_at) VALUES ('v2', 'andere', 'call', 'strong', 'confirmed', 'Beispielperson andere', 'x', ?1, ?1, 'team', '2029-01-01')",
    clock.now(),
  );
  const foreign = await publish("andere", "Beispielperson andere", "R4TW8H");
  assert.equal(code(await call("DELETE", `/consents/publish?document=${foreign}`)), "not_found");
  assert.equal((await call("DELETE", "/consents/publish")).status, 204);
  assert.deepEqual(
    (await db.all("SELECT document_id FROM edition")).map((row) => row.document_id),
    [foreign],
  );
  assert.equal((await call("DELETE", "/consents/publish")).status, 204, "zweimal schadet nicht");
});

test("wer die Einwilligung zum Konto zurückzieht, löscht das Konto", async () => {
  const { id, call } = await rich();
  assert.equal(code(await call("DELETE", "/consents/account?document=irgendeines")), "invalid");
  assert.equal((await call("DELETE", "/consents/account")).status, 204);
  assert.equal(await db.value("SELECT count(*) FROM member WHERE id = ?", id), 0);
});

test("im Protokoll steht nie ein Name, auch wenn das Team ihn in den Grund schreibt", async () => {
  await rich();
  const reasons = (await db.all("SELECT reason FROM audit_log")).map((row) => row.reason);
  assert.ok(reasons.includes("Frau … hat angerufen, Mail …"), JSON.stringify(reasons));
  assert.doesNotMatch(JSON.stringify(reasons), /quittenbaum/i);
});

test("die Seite der Organisation merkt sich die Seite nur ohne den Namen darin", async () => {
  await rich();
  assert.equal(await db.value("SELECT staff_page FROM org_domain"), "https://www.quittenbaum-beratung.ch/");
});

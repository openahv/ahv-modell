// Was Nacht für Nacht verschwindet oder abläuft. Die Uhr springt, die Aufgaben laufen wie im Betrieb.

import assert from "node:assert/strict";
import { test } from "node:test";
import { runTasks } from "../../src/plattform/aufgaben.js";
import { clock, db, random, secondDb } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";

const DAY = 86_400_000;
const night = async () => assert.deepEqual([...(await runTasks("hour")), ...(await runTasks("night"))], [], "eine Aufgabe ist gescheitert");
const mails = async (start = "") =>
  (await db.all("SELECT template FROM mail_queue ORDER BY id")).map((row) => row.template).filter((name) => name.startsWith(start));
const daysUntil = (time) => Math.round((Date.parse(time) - Date.parse(clock.now())) / DAY);
const lastSeen = (id, days) => db.run("UPDATE member SET last_seen_on = ? WHERE id = ?", clock.plus({ days: -days }).slice(0, 10), id);
const members = async () => (await db.all("SELECT id FROM member ORDER BY id")).map((row) => row.id);
/** Lässt so viele Nächte vergehen, wie es im Betrieb geschähe. */
async function nights(count) {
  for (let i = 0; i < count; i += 1) {
    advanceClock({ days: 1 });
    await night();
  }
}

test("zwei Mails, dann läuft die Bestätigung ab, und Öffentliches bleibt", async () => {
  await newServer();
  await addMember("p1", { verified: true, handle: "beispielperson-p1" });
  const until = await db.value("SELECT expires_at FROM verification");
  advanceClock({ days: daysUntil(until) - 32 });
  await lastSeen("p1", 0);
  await night();
  assert.deepEqual(await mails("person"), []);
  await nights(3);
  assert.deepEqual(await mails("person"), ["person_expires"], "dreissig Tage vorher");
  assert.equal(JSON.parse(await db.value("SELECT data FROM mail_queue WHERE template = 'person_expires'")).until, until);
  await nights(21);
  assert.deepEqual(await mails("person"), ["person_expires"]);
  await nights(1);
  assert.deepEqual(await mails("person"), ["person_expires", "person_expires"], "sieben Tage vorher");
  await nights(6);
  assert.equal(await db.value("SELECT status FROM verification"), "confirmed");
  await nights(2);
  assert.equal(await db.value("SELECT status FROM verification"), "expired");
  assert.deepEqual(await mails("person"), ["person_expires", "person_expires", "person_expired"]);
  assert.equal(await db.value("SELECT object FROM audit_log WHERE action = 'account.expire'"), "konto:p1");
  await nights(3);
  assert.equal((await mails("person")).length, 3, "danach ist Ruhe");
});

test("fiel der Lauf lange aus, kommt nur eine Mail in einer Nacht", async () => {
  await newServer();
  await addMember("p1", { verified: true });
  advanceClock({ days: daysUntil(await db.value("SELECT expires_at FROM verification")) - 5 });
  await lastSeen("p1", 0);
  await night();
  await night();
  assert.deepEqual(await mails("person"), ["person_expires"]);
});

test("zwei Belege laufen zusammen ab, und es gibt trotzdem nur je eine Mail", async () => {
  await newServer();
  await addMember("p1", { verified: true });
  await db.run(
    `INSERT INTO verification (id, member_id, method, strength, status, confirmed_name, public_label, requested_at, decided_at, decided_by, expires_at)
     SELECT 'zweiter', member_id, 'call', 'weak', status, confirmed_name, public_label, requested_at, decided_at, decided_by, expires_at FROM verification`,
  );
  advanceClock({ days: daysUntil(await db.value("SELECT expires_at FROM verification LIMIT 1")) - 20 });
  await lastSeen("p1", 0);
  await nights(2);
  assert.deepEqual(await mails("person"), ["person_expires"]);
  await nights(20);
  assert.deepEqual(await mails("person"), ["person_expires", "person_expires", "person_expired"]);
  assert.equal(await db.value("SELECT count(*) FROM verification WHERE status = 'expired'"), 2);
});

test("wer nie mehr kam, bekommt nur die Mails zum Löschen und nicht auch die zur Bestätigung", async () => {
  await newServer();
  await addMember("p1", { verified: true });
  await lastSeen("p1", 0);
  advanceClock({ days: 698 });
  await nights(31);
  assert.deepEqual(await mails(), ["account_unused", "account_unused"]);
  await nights(1);
  assert.deepEqual(await members(), []);
});

test("läuft die Bestätigung ab, während das Löschen schon angekündigt ist, geschieht es still", async () => {
  await newServer();
  await addMember("p1", { verified: true });
  await db.batch([
    ["UPDATE member SET unused_mails = 1, unused_mailed_on = ?, last_seen_on = ?", clock.day(), clock.day()],
    ["UPDATE verification SET expires_at = ?", clock.now()],
  ]);
  await night();
  assert.deepEqual([await db.value("SELECT status FROM verification"), await mails()], ["expired", []]);
});

test("Belege: Adressen bleiben höchstens 30 Tage, ein Nein ein Jahr", async () => {
  await newServer();
  await addMember("p1");
  const row = (id, more) => {
    const data = { id, member_id: "p1", method: "org_email", strength: "strong", status: "pending", requested_at: clock.now(), ...more };
    const names = Object.keys(data);
    return [`INSERT INTO verification (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})`, ...Object.values(data)];
  };
  await db.batch([
    row("angefangen", { pending_email: "a@org.test", code_hash: "x" }),
    row("vorgelegt", { pending_email: "b@org.test", submitted_at: clock.now() }),
    row("abgelehnt", { status: "rejected", decided_at: clock.now(), proof_url: "https://www.beispiel.ch/", reason: "nein" }),
    row("entzogen", { status: "revoked", decided_at: clock.now(), proof_url: "https://www.beispiel.ch/", findings: '{"host":"x"}', reason: "weil" }),
  ]);
  await night();
  const ids = async () => (await db.all("SELECT id FROM verification ORDER BY id")).map((entry) => entry.id);
  assert.deepEqual(await ids(), ["abgelehnt", "angefangen", "entzogen", "vorgelegt"]);
  assert.equal(
    await db.value("SELECT count(*) FROM verification WHERE proof_url IS NOT NULL OR findings <> '{}'"),
    0,
    "die Adresse der Seite braucht es nicht mehr",
  );
  advanceClock({ days: 31 });
  await night();
  assert.deepEqual(await ids(), ["abgelehnt", "entzogen", "vorgelegt"]);
  assert.equal(await db.value("SELECT count(*) FROM verification WHERE pending_email IS NOT NULL"), 0);
  advanceClock({ days: 335 });
  await night();
  assert.deepEqual(await ids(), ["entzogen", "vorgelegt"], "das Entziehen bleibt, sonst käme die Person zurück, als wäre nichts gewesen");
  assert.equal(await db.value("SELECT reason FROM verification WHERE id = 'entzogen'"), null, "der Grund dafür geht nach zwölf Monaten");
});

test("Ereignisse nach zwölf Monaten, die Adresse einer Einladung nach ihrem Ablauf", async () => {
  await newServer();
  await addMember("p1");
  await db.batch([
    ["INSERT INTO security_event (member_id, kind, at) VALUES ('p1', 'sign_in', ?)", clock.now()],
    [
      "INSERT INTO invitation (id, token_hash, email, org_domain, organisation, invited_by, created_at, expires_at) VALUES ('e1', 'x', 'a@org.test', 'org.test', 'Beispiel', 'befehl', ?, ?)",
      clock.now(),
      clock.plus({ days: 14 }),
    ],
  ]);
  advanceClock({ days: 13 });
  await night();
  assert.equal(await db.value("SELECT email FROM invitation"), "a@org.test");
  advanceClock({ days: 2 });
  await night();
  assert.equal(await db.value("SELECT email FROM invitation"), null);
  advanceClock({ days: 50 });
  await night();
  assert.equal(await db.value("SELECT count(*) FROM invitation"), 0);
  assert.equal(await db.value("SELECT count(*) FROM security_event"), 1);
  advanceClock({ days: 301 });
  await night();
  assert.equal(await db.value("SELECT count(*) FROM security_event"), 0);
});

// ---- Unbenutzte Konten ----------------------------------------------------------------------------------------------------------------------

test("das Protokoll verschwindet nach drei Jahren, keinen Tag früher", async () => {
  await newServer();
  const entry = (at) => db.run("INSERT INTO audit_log (at, actor_id, action, object, reason) VALUES (?, 'system', 'x', 'y', 'z')", at);
  await entry("2020-01-01T00:00:00.000Z");
  await entry(clock.plus({ days: -3 * 365 }));
  await night();
  assert.equal(await db.value("SELECT count(*) FROM audit_log WHERE action = 'x'"), 1);
});

test("viele auf einmal: Kein Lauf braucht mehr Schritte, als Cloudflare erlaubt, und nach einem Tag sind trotzdem alle weg", async () => {
  const server = await newServer({ pause: false });
  for (let i = 0; i < 40; i += 1) await addMember(`unfertig${i}`, { factor: "none" });
  for (let i = 0; i < 40; i += 1) await addMember(`unbenutzt${i}`);
  advanceClock({ days: 31 });
  await db.run(
    "UPDATE member SET unused_mails = 2, unused_mailed_on = ?, last_seen_on = '2024-01-01' WHERE id LIKE 'unbenutzt%'",
    clock.plus({ days: -8 }).slice(0, 10),
  );
  let steps = 0;
  for (const driver of [server.environment.driver, server.environment.secondDriver]) {
    const { query, batch } = driver;
    driver.query = (step) => query(step).finally(() => (steps += 1));
    driver.batch = (all) => batch(all).finally(() => (steps += all.length)); // Cloudflare zählt jeden Schritt eines Bündels
  }
  for (let hour = 0; hour < 24; hour += 1) {
    steps = 0;
    assert.deepEqual(await runTasks("hour"), []);
    assert.ok(steps < 500, `${steps} Schritte, erlaubt sind 1000 für alle Aufgaben zusammen`);
    advanceClock({ hours: 1 });
  }
  assert.deepEqual(await members(), []);
});

test("24 Monate ohne Besuch: zwei Mails, dann ist das Konto weg", async () => {
  const server = await newServer();
  await addMember("p1");
  await lastSeen("p1", 699);
  await night();
  assert.deepEqual(await mails(), []);
  await nights(1);
  assert.deepEqual(JSON.parse(await db.value("SELECT data FROM mail_queue")), { days: 30 });
  await nights(22);
  assert.equal((await mails()).length, 1);
  await nights(1);
  assert.deepEqual(JSON.parse(await db.value("SELECT data FROM mail_queue ORDER BY id DESC LIMIT 1")), { days: 7 });
  await nights(6);
  assert.deepEqual(await members(), ["p1"]);
  await nights(1);
  assert.deepEqual(await members(), []);
  assert.equal(server.mail.box.at(-1).template, "account_deleted");
  assert.equal(await secondDb.value("SELECT what FROM stop_list WHERE subject = 'p1'"), "erased");
  assert.equal(await db.value("SELECT reason FROM audit_log WHERE action = 'account.erase'"), "24 Monate nicht benutzt");
});

test("ein einziger Besuch genügt, und die Frist beginnt neu", async () => {
  const server = await newServer();
  await addMember("p1");
  await lastSeen("p1", 723);
  await night();
  await nights(1);
  assert.equal(await db.value("SELECT unused_mails FROM member"), 1);
  await server.call("GET", "/session", null, { cookie: await signIn("p1") });
  assert.deepEqual(
    { ...(await db.one("SELECT unused_mails, unused_mailed_on, last_seen_on FROM member")) },
    { unused_mails: 0, unused_mailed_on: null, last_seen_on: clock.day() },
  );
  await nights(40);
  assert.deepEqual(await members(), ["p1"]);
});

test("nach einem langen Ausfall gilt trotzdem die Frist, die in der Mail steht", async () => {
  await newServer();
  await addMember("p1");
  await lastSeen("p1", 900);
  await night();
  assert.deepEqual(await mails(), ["account_unused"]);
  await nights(22);
  assert.equal((await mails()).length, 1, "die erste Mail sagte dreissig Tage");
  await nights(1);
  assert.equal((await mails()).length, 2);
  await nights(6);
  assert.deepEqual(await members(), ["p1"]);
  await nights(1);
  assert.deepEqual(await members(), []);
});

test("wer etwas Öffentliches hat oder im Team ist, bleibt", async () => {
  await newServer();
  await addMember("team", { role: "team" });
  await addMember("p1", { verified: true });
  const now = clock.now();
  await db.batch([
    [
      "INSERT INTO document (id, code, kind, owner_id, title, draft, created_at, updated_at) VALUES ('dokument-nummer-eins-xxxx', 'K7M2QX', 'proposal', 'p1', 'Titel', '{}', ?, ?)",
      now,
      now,
    ],
    [
      "INSERT INTO consent (id, member_id, purpose, object, text_version, given_at) VALUES ('c1', 'p1', 'publish', 'dokument-nummer-eins-xxxx', '2027-01', ?)",
      now,
    ],
    [
      "INSERT INTO edition (document_id, number, state, title, summary, content, basis, author_name, author_interests, consent_id, submitted_at) VALUES ('dokument-nummer-eins-xxxx', 1, 'waiting', 'Titel', '', '{}', ?, 'Beispielperson p1', '[]', 'c1', ?)",
      "b".repeat(64),
      now,
    ],
    [
      "INSERT INTO edition_result (document_id, number, model_fingerprint, model_version, data_as_of, card, result, computed_by, computed_at) VALUES ('dokument-nummer-eins-xxxx', 1, ?, '1', '2026', '{}', '{}', 'team', ?)",
      "a".repeat(64),
      now,
    ],
    ["UPDATE edition SET state = 'public', decided_by = 'team', decided_at = ?, published_at = ?", now, now],
  ]);
  for (const id of ["team", "p1"]) await lastSeen(id, 1000);
  await db.run("UPDATE verification SET reminded = 2");
  await nights(40);
  assert.deepEqual(await members(), ["p1", "team"]);
  assert.deepEqual(await mails(), []);
});

test("räumt der Server ein Konto von selbst weg, bleibt eine offene Meldung mit derselben Adresse lesbar. Vielleicht wartet dort jemand auf Antwort", async () => {
  await newServer();
  await addMember("abgebrochen", { factor: "none" });
  await addMember("unbenutzt");
  advanceClock({ days: 31 });
  await lastSeen("unbenutzt", 731);
  await db.run("UPDATE member SET unused_mails = 2, unused_mailed_on = ? WHERE id = 'unbenutzt'", clock.plus({ days: -8 }).slice(0, 10));
  for (const id of ["abgebrochen", "unbenutzt"])
    await db.run(
      `INSERT INTO ticket (id, code, secret_hash, client_key, kind, subject, body, reply_email, wants_reply, due_at, created_at, updated_at)
       VALUES (?, ?, 'x', ?, 'data_request', 'seite:rechner', 'Was wissen Sie über mich?', ?, 1, ?, ?, ?)`,
      random.id(),
      random.code(),
      random.id(),
      `${id}@beispiel.test`,
      clock.plus({ days: 2 }),
      clock.now(),
      clock.now(),
    );
  await night();
  assert.deepEqual(await members(), []);
  assert.deepEqual(
    (await db.all("SELECT body, reply_email FROM ticket ORDER BY reply_email")).map((row) => ({ ...row })),
    ["abgebrochen", "unbenutzt"].map((id) => ({ body: "Was wissen Sie über mich?", reply_email: `${id}@beispiel.test` })),
  );
});

test("ein Konto, das nie fertig wurde, verschwindet nach 30 Tagen. Hat das Team die Faktoren zurückgesetzt, nicht", async () => {
  await newServer();
  await addMember("abgebrochen", { factor: "none" });
  await addMember("fertig");
  await addMember("wartet", { factor: "none" });
  await db.run("UPDATE member SET reset_from = ? WHERE id = 'wartet'", clock.now());
  advanceClock({ days: 29 });
  await night();
  assert.equal((await members()).length, 3);
  advanceClock({ days: 2 });
  await night();
  assert.deepEqual(await members(), ["fertig", "wartet"]);
});

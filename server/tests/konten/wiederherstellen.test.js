// Eine alte Sicherung kommt zurück. Danach ist wieder so viel weg, verborgen, gesperrt und entzogen wie vorher, und kein alter Zugang gilt (W-42).
// Der Test macht es wie im Betrieb: Kopie, dann geschieht viel, dann die Kopie in eine leere Datenbank, dann die Liste.

import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { compareLists, rememberGone } from "../../src/kern/loeschliste.js";
import { listCopies, loadInto, newKeyPair, readCopy, secretKey, writeCopy } from "../../src/kern/sicherung.js";
import { copyIfDue, copyListIfChanged, warnIfMissing } from "../../src/konten/nachtkopie.js";
import { decidePerson } from "../../src/konten/personen.js";
import { applyList } from "../../src/konten/wiederherstellen.js";
import { setOutside } from "../../src/plattform/abruf.js";
import { runTasks } from "../../src/plattform/aufgaben.js";
import { clock, db, secondDb } from "../../src/plattform/index.js";
import { sqliteDriver } from "../../src/plattform/sqlite.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { seed } from "../../werkzeuge/beispiele.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { addPasskey, lastMail, newAccount, PASSWORD, passkeySignIn, passwordSignIn } from "../hilfe/konto.js";
import { newBrowser } from "../hilfe/geraet.js";
import { newServer } from "../hilfe/server.js";
import { fakeS3 } from "../hilfe/speicher.js";

const TEAM = { id: "beispiel-team" };
const reader = await newKeyPair("person-1");
const code = (answer) => answer.body?.error?.code ?? answer.status;

async function start(t) {
  const server = await newServer({ stage: 3 });
  const documents = await seed();
  const place = fakeS3({ now: () => clock.now() });
  Object.assign(server.secrets, place.secrets, { OPENAHV_KOPIE_FUER: reader.open });
  setOutside(place.answer);
  t.after(() => setOutside());
  return { server, documents, place };
}

/** Setzt die Hauptdatenbank auf eine Kopie zurück. Die zweite bleibt, wie sie ist. */
async function goBack(server, folder) {
  const { main } = await readCopy(folder, await secretKey(reader.secret));
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON");
  server.environment.driver = sqliteDriver(raw);
  await loadInto(db, main);
}

test("was seither gelöscht, verborgen, zurückgezogen, gesperrt oder entzogen wurde, bleibt es", async (t) => {
  const { server, documents } = await start(t);
  const owner = async (id) => db.value("SELECT owner_id FROM document WHERE id = ?", id);
  const list = Object.entries(documents);
  const owners = Object.fromEntries(await Promise.all(list.map(async ([name, id]) => [name, await owner(id)])));
  const team2 = "zweite-im-team";
  await addMember(team2, { role: "team" });
  const { folder } = await writeCopy();
  advanceClock({ hours: 3 });

  // Je ein Vorschlag einer anderen Person, damit sich nichts überdeckt
  const people = [...new Set(Object.values(owners))];
  assert.ok(people.length >= 6, String(people.length));
  const documentOf = (person) => documents[list.find(([name]) => owners[name] === person)[0]];
  const [erased, hidden, withdrawn, blocked, revoked, noConsent] = people;
  const cookie = await signIn(erased);
  assert.equal((await server.call("DELETE", "/account", null, { cookie })).status, 204);
  await db.run(
    "UPDATE edition SET state = 'hidden', reason_code = 'R-1', decided_by = ?, decided_at = ? WHERE document_id = ? AND state = 'public'",
    TEAM.id,
    clock.now(),
    documentOf(hidden),
  );
  await db.run("UPDATE edition SET withdrawn_at = ? WHERE document_id = ? AND state = 'public'", clock.now(), documentOf(withdrawn));
  await compareLists(); // diese zwei trägt der nächtliche Vergleich nach, bis die Bausteine es selbst tun
  await decidePerson(blocked, { decision: "block", rule: "R-1" }, TEAM);
  await decidePerson(revoked, { decision: "revoke", reason: "falsch" }, TEAM);
  await decidePerson(noConsent, { decision: "hide", rule: "R-2" }, TEAM);
  assert.equal(
    (await server.call("DELETE", `/consents/publish?document=${documentOf(noConsent)}`, null, { cookie: await signIn(noConsent) })).status,
    204,
  );
  await db.run("UPDATE member SET role = 'member' WHERE id = ?", team2);
  await rememberGone(team2, "team_ended");
  const editions = async () =>
    (await db.all("SELECT document_id AS id, number FROM visible_edition WHERE withdrawn_at IS NULL ORDER BY 1, 2")).map((row) => ({ ...row }));
  const visible = await editions();

  advanceClock({ hours: 5 });
  await goBack(server, folder);
  assert.notDeepEqual(await editions(), visible, "ohne die Liste wäre alles wieder da");
  await assert.rejects(compareLists(), /wieder da/);
  const found = await applyList();
  assert.deepEqual(await editions(), visible);
  assert.equal(await db.value("SELECT count(*) FROM member WHERE id = ?", erased), 0);
  assert.equal(await db.value("SELECT status FROM member WHERE id = ?", blocked), "blocked");
  assert.equal(await db.value("SELECT status FROM verification WHERE member_id = ?", revoked), "revoked");
  assert.equal(await db.value("SELECT hidden_by FROM profile WHERE member_id = ?", noConsent), "system");
  assert.equal(await db.value("SELECT count(*) FROM consent WHERE object = ? AND withdrawn_at IS NULL", documentOf(noConsent)), 0);
  assert.equal(await db.value("SELECT role FROM member WHERE id = ?", team2), "member");
  assert.ok(found.erased >= 1);
  await compareLists();
  await applyList(); // zweimal schadet nicht
  assert.deepEqual(await editions(), visible);
});

// Je Art ein Eintrag zu etwas, das in der Datenbank noch da ist. So sieht es nach dem Zurückspielen aus.
const publicDocument = "SELECT id FROM document WHERE public_edition IS NOT NULL ORDER BY code LIMIT 1";
const KINDS = {
  "erased, Konto": "SELECT id FROM member WHERE role = 'member' ORDER BY id LIMIT 1",
  "erased, Dokument": publicDocument,
  "erased, Notiz": "SELECT id FROM note",
  "erased, Meldung": "SELECT id FROM ticket",
  editions_erased: publicDocument,
  "hidden, Vorschlag": publicDocument,
  "hidden, Profil": "SELECT member_id FROM profile WHERE hidden_at IS NULL ORDER BY member_id LIMIT 1",
  withdrawn: publicDocument,
  blocked: "SELECT id FROM member WHERE status = 'active' AND role = 'member' ORDER BY id LIMIT 1",
  team_ended: "SELECT id FROM member WHERE role = 'team'",
  "revoked, gültig": "SELECT member_id FROM verification WHERE status = 'confirmed' ORDER BY member_id LIMIT 1",
  "revoked, abgelaufen": "SELECT member_id FROM verification WHERE status = 'expired' ORDER BY member_id LIMIT 1",
  renamed: "SELECT member_id FROM verification WHERE status = 'confirmed' ORDER BY member_id LIMIT 1",
  "factor_removed, ein Passkey": "SELECT id FROM auth_passkey ORDER BY userId LIMIT 1",
  "factor_removed, die App": "SELECT id FROM auth_totp",
  "factor_removed, alle": "SELECT userId FROM auth_totp JOIN auth_passkey USING (userId)",
  password_gone: "SELECT userId FROM auth_account",
  "codes_gone, alle": "SELECT member_id FROM recovery_code LIMIT 1",
  "codes_gone, einer": "SELECT member_id || '#' || number FROM recovery_code LIMIT 1",
};
test("jede Art fällt in der Nacht auf, solange die Liste nicht angewendet ist, und danach ist Ruhe", async () => {
  for (const [name, sql] of Object.entries(KINDS)) {
    await newServer({ stage: 3 });
    await seed();
    const now = clock.now();
    await db.batch([
      [
        "INSERT INTO note (id, owner_id, anchor, anchor_label, body, model_version, model_commit, created_at, updated_at) VALUES ('notiz-nummer-eins-xxxxxx', 'beispiel-a', 'seite:rechner', '', 'x', '1', ?, ?, ?)",
        "a".repeat(40),
        now,
        now,
      ],
      [
        "INSERT INTO ticket (id, code, secret_hash, client_key, kind, body, due_at, created_at, updated_at) VALUES ('meldung-1', 'T2TTTT', 'x', 'k', 'feedback', 'x', ?, ?, ?)",
        now,
        now,
        now,
      ],
      [
        "INSERT INTO auth_account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES ('a', 'beispiel-a', 'credential', 'beispiel-a', 'x', ?, ?)",
        now,
        now,
      ],
      ["INSERT INTO auth_totp (id, secret, userId, verified, createdAt) VALUES ('app', 'x', 'beispiel-a', 1, ?)", now],
      ["INSERT INTO recovery_code (member_id, number, code_hash, created_at) VALUES ('beispiel-a', 3, '$argon2id$x', ?)", now],
      [
        "UPDATE verification SET status = 'expired' WHERE id = (SELECT id FROM verification WHERE status = 'confirmed' ORDER BY member_id DESC LIMIT 1)",
      ],
    ]);
    await compareLists();
    const subject = await db.value(sql);
    assert.ok(subject, `${name}: nichts gefunden`);
    advanceClock({ hours: 1 });
    await rememberGone(subject, name.split(",")[0]);
    // Seither geschah noch etwas anderes mit diesem Konto. Das darf nichts verdecken
    await db.run(
      "INSERT INTO audit_log (at, actor_id, action, object) VALUES (?, 'befehl', 'account.end_sessions', ?)",
      clock.now(),
      `konto:${subject}`,
    );
    await assert.rejects(compareLists(), /^Error: 1 Einträge .* wieder da/, name);
    await applyList();
    await compareLists().catch((error) => assert.fail(`${name}: ${error.message}`));
  }
});

test("alle Sitzungen, Links, Einladungen und wartenden Mails sind aus", async (t) => {
  const { server } = await start(t);
  const now = clock.now();
  await db.batch([
    ["UPDATE document SET share_token = 'geheim' WHERE code = 'Q5KB9T'"],
    [
      "INSERT INTO invitation (id, token_hash, email, org_domain, organisation, invited_by, created_at, expires_at) VALUES ('e', 'x', 'a@b.test', 'b.test', 'Beispiel', 'befehl', ?, ?)",
      now,
      clock.plus({ days: 14 }),
    ],
  ]);
  const { folder } = await writeCopy();
  await goBack(server, folder);
  const cookie = await signIn("beispiel-g");
  assert.equal((await server.call("GET", "/session", null, { cookie })).body.signed_in, true);
  // In der Kopie fehlt das alles schon. Setzt Cloudflare die Datenbank selbst zurück, ist es wieder da
  await db.batch([
    ["INSERT INTO mail_code (id, email, purpose, code_hash, created_at, expires_at) VALUES ('c', 'a@b.test', 'signup', 'x', ?, ?)", now, now],
    ["INSERT INTO auth_token (id, identifier, value, expiresAt, createdAt, updatedAt) VALUES ('t', 'x', 'y', ?1, ?1, ?1)", now],
    ["INSERT INTO mail_queue (member_id, template, data, next_try_at, created_at) VALUES ('beispiel-g', 'exported', '{}', ?, ?)", now, now],
    ["INSERT INTO counter (name, period, value) VALUES ('x', '2027-03-01', 9)"],
  ]);
  await applyList();
  assert.equal((await server.call("GET", "/session", null, { cookie })).body.signed_in, false);
  for (const sql of [
    "SELECT count(*) FROM mail_code",
    "SELECT count(*) FROM auth_token",
    "SELECT count(*) FROM counter",
    "SELECT count(*) FROM auth_session",
    "SELECT count(*) FROM invitation",
    "SELECT count(*) FROM document WHERE share_token IS NOT NULL",
    "SELECT count(*) FROM mail_queue",
  ])
    assert.equal(await db.value(sql), 0, sql);
  assert.match(await db.value("SELECT reason FROM audit_log WHERE action = 'backup.restored'"), /Löschliste/);
});

test("ein neuer Name: Der alte steht nirgends wieder da, und alles bleibt zu, bis die Person sich neu bestätigt", async (t) => {
  const { server } = await start(t);
  const { folder } = await writeCopy();
  advanceClock({ hours: 1 });
  const old = await db.value("SELECT display_name FROM profile WHERE member_id = 'beispiel-a'");
  await db.run(
    "UPDATE profile SET pending = ?, pending_since = ? WHERE member_id = 'beispiel-a'",
    JSON.stringify({ display_name: "Zoë Neuname" }),
    clock.now(),
  );
  const { stampOf } = await import("../../src/konten/profil.js");
  await decidePerson("beispiel-a", { decision: "approve", seen: await stampOf("beispiel-a") }, TEAM);
  advanceClock({ hours: 1 });
  const { folder: newer } = await writeCopy();

  await goBack(server, folder);
  await applyList();
  const found = [];
  for (const { name } of await db.all("SELECT name FROM sqlite_master WHERE type = 'table'"))
    for (const row of await db.all(["SELECT * FROM", name].join(" "))) if (JSON.stringify(row).includes(`"${old}"`)) found.push(name);
  assert.deepEqual(found, [], `«${old}» steht noch da`);
  assert.equal(await db.value("SELECT count(*) FROM visible_edition e JOIN document d ON d.id = e.document_id WHERE d.owner_id = 'beispiel-a'"), 0);
  const { body } = await server.call("GET", "/verifications", null, { cookie: await signIn("beispiel-a") });
  assert.match(body.items[0].reason, /neuer Name fehlt darin/);

  // War die Sicherung jünger als der neue Name, bleibt alles, wie es ist
  await goBack(server, newer);
  await applyList();
  assert.equal(await db.value("SELECT display_name FROM profile WHERE member_id = 'beispiel-a'"), "Zoë Neuname");
  assert.ok((await db.value("SELECT count(*) FROM visible_edition e JOIN document d ON d.id = e.document_id WHERE d.owner_id = 'beispiel-a'")) > 0);
});

test("ein entfernter Passkey, ein altes Passwort und benutzte Ersatzcodes gelten nicht wieder", async (t) => {
  const { server } = await start(t);
  const { id, email, browser, device: stolen, recovery } = await newAccount(server, "wechsel@beispiel.test", { app: true, codes: true });
  const { folder } = await writeCopy();
  advanceClock({ hours: 1 });
  assert.equal((await passkeySignIn(browser, stolen)).status, 200);
  await addPasskey(browser);
  const gone = await db.value("SELECT id FROM auth_passkey WHERE userId = ? ORDER BY createdAt LIMIT 1", id);
  assert.equal((await browser.call("DELETE", `/account/factors/${gone}`)).status, 200);
  assert.equal((await browser.call("PATCH", "/account", { password: "ein ganz neues Passwort" })).status, 200);
  assert.equal((await browser.call("POST", "/account/factors/recovery")).status, 201);

  await goBack(server, folder);
  await applyList();
  const elsewhere = newBrowser(server, { address: "198.51.100.9" });
  assert.equal(code(await passkeySignIn(elsewhere, stolen)), "sign_in_failed", "der gestohlene Passkey");
  assert.equal(code(await passwordSignIn(elsewhere, email, PASSWORD)), "sign_in_failed", "das alte Passwort");
  assert.equal(await db.value("SELECT count(*) FROM recovery_code WHERE member_id = ?", id), 0, "die alten Ersatzcodes");
  assert.equal(await db.value("SELECT count(*) FROM auth_totp WHERE userId = ?", id), 1, "die App bleibt, sie wurde nie entfernt");
  assert.equal(recovery.length, 10);
});

test("wer das Gerät verlor und seither neu einrichtete, hat den alten Zugang nicht wieder und wartet 72 Stunden", async (t) => {
  const { server } = await start(t);
  const { id, email, device: lost, recovery } = await newAccount(server, "verloren@beispiel.test", { codes: true });
  const { folder } = await writeCopy();
  advanceClock({ hours: 1 });
  const browser = newBrowser(server, { address: "198.51.100.7" });
  await browser.call("POST", "/session/code", { email, purpose: "recovery" });
  await server.settle();
  const mailed = { email, mail_code: lastMail(server, email).data.code, recovery_code: recovery[2] };
  assert.equal((await browser.call("POST", "/session/recovery", mailed)).body.stage, "first_step");
  await addPasskey(browser);

  await goBack(server, folder);
  await applyList();
  assert.equal(code(await passkeySignIn(newBrowser(server, { address: "198.51.100.9" }), lost)), "sign_in_failed");
  assert.equal(
    await db.value("SELECT used_at IS NOT NULL FROM recovery_code WHERE member_id = ? AND number = 3", id),
    1,
    "der benutzte Code bleibt benutzt",
  );
  assert.equal(await db.value("SELECT reset_from FROM member WHERE id = ?", id), clock.plus({ hours: 72 }));
  assert.equal(await db.value("SELECT template FROM mail_queue WHERE member_id = ?", id), "factors_reset");
});

// ---- Wann die Kopie entsteht ----------------------------------------------------------------------------------------------------------------

test("einmal am Tag eine Kopie, nach einem Fehler jede Stunde ein neuer Versuch", async (t) => {
  const { place } = await start(t);
  const hours = async (count) => {
    for (let i = 0; i < count; i += 1) {
      await copyIfDue().catch(() => {});
      advanceClock({ hours: 1 });
    }
  };
  await hours(24);
  assert.equal((await listCopies()).length, 1);
  await hours(24);
  assert.equal((await listCopies()).length, 2);
  setOutside(async () => new Response("", { status: 503 }));
  await hours(5);
  setOutside(place.answer);
  await hours(1);
  assert.equal((await listCopies()).length, 3, "fünf Stunden später, sobald der Speicher wieder antwortet");
});

test("was auf die Löschliste kommt, liegt fünf Minuten später auch im Speicher, und ohne Änderung geschieht nichts", async (t) => {
  const { place } = await start(t);
  const lists = () => new Set(place.versions.map((entry) => entry.key).filter((key) => key.startsWith("liste/") && key.endsWith("inhalt.json"))).size;
  const run = async (minutes) => {
    for (let i = 0; i < minutes; i += 5) {
      assert.deepEqual(await runTasks("5min"), []);
      advanceClock({ minutes: 5 });
    }
  };
  await run(60);
  const before = lists();
  await run(60);
  assert.equal(lists(), before, "ohne Änderung keine neue");
  await rememberGone("jemand", "erased");
  await run(5);
  assert.equal(lists(), before + 1);
  await run(60);
  assert.ok(lists() <= before + 2, "höchstens eine zu viel");
  // Scheitert es, versucht es der nächste Lauf wieder
  const settled = lists();
  await rememberGone("noch jemand", "erased");
  setOutside(async () => new Response("", { status: 503 }));
  for (let i = 0; i < 6; i += 1) {
    assert.deepEqual(await runTasks("5min"), ["loeschliste-kopie"]);
    advanceClock({ minutes: 5 });
  }
  setOutside(place.answer);
  await run(5);
  assert.equal(lists(), settled + 1);
});

test("fehlt sie 36 Stunden, bekommt das Team jeden Tag eine Mail", async (t) => {
  await start(t);
  await copyIfDue();
  const mails = () => db.value("SELECT count(*) FROM mail_queue WHERE template = 'backup_missing'");
  const team = await db.value("SELECT count(*) FROM member WHERE role = 'team'");
  const hours = async (count) => {
    for (let i = 0; i < count; i += 1) {
      advanceClock({ hours: 1 });
      await warnIfMissing();
    }
  };
  await hours(35);
  assert.equal(await mails(), 0);
  await hours(2);
  assert.equal(await mails(), team);
  await hours(22);
  assert.equal(await mails(), team);
  await hours(2);
  assert.equal(await mails(), 2 * team);
});

test("gab es noch nie eine Kopie, kommt die Mail 36 Stunden nach dem ersten Konto", async (t) => {
  await start(t);
  await db.run("UPDATE member SET created_at = ?", clock.now());
  const mails = () => db.value("SELECT count(*) FROM mail_queue WHERE template = 'backup_missing'");
  advanceClock({ hours: 35 });
  await warnIfMissing();
  assert.equal(await mails(), 0);
  advanceClock({ hours: 2 });
  await warnIfMissing();
  assert.ok((await mails()) > 0);
});

test("ohne Speicher, zum Beispiel in der Vorschau, geschieht nichts", async () => {
  await newServer();
  await addMember("team", { role: "team" });
  advanceClock({ days: 3 });
  await copyIfDue();
  await copyListIfChanged();
  await warnIfMissing();
  assert.equal(await db.value("SELECT count(*) FROM mail_queue"), 0);
  assert.equal(await secondDb.value("SELECT count(*) FROM stop_list"), 0);
});

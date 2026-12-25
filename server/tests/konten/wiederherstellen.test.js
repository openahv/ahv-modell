// Eine alte Sicherung kommt zurück. Danach ist wieder so viel weg, verborgen, gesperrt und entzogen wie vorher, und kein alter Zugang gilt (W-42).
// Der Test macht es wie im Betrieb: Kopie, dann geschieht viel, dann die Kopie in eine leere Datenbank, dann die Liste.

import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { compareLists, forgetGone, rememberGone } from "../../src/kern/loeschliste.js";
import { listCopies, loadInto, newestList, newKeyPair, readCopy, secretKey, writeCopy } from "../../src/kern/sicherung.js";
import { copyIfDue, copyListIfChanged, warnIfMissing } from "../../src/konten/nachtkopie.js";
import { decidePerson } from "../../src/konten/personen.js";
import { applyList } from "../../src/konten/wiederherstellen.js";
import { closeLink } from "../../src/oeffentlich/sperre.js";
import { setOutside } from "../../src/plattform/abruf.js";
import { runTasks } from "../../src/plattform/aufgaben.js";
import { clock, db, queueMail } from "../../src/plattform/index.js";
import { sqliteDriver } from "../../src/plattform/sqlite.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { sendQueued } from "../../src/plattform/warteliste.js";
import { seed } from "../../werkzeuge/beispiele.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { addPasskey, lastMail, newAccount, PASSWORD, passkeySignIn, passwordSignIn } from "../hilfe/konto.js";
import { appCode, newBrowser } from "../hilfe/geraet.js";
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

test("verborgen und danach zurückgenommen: Auch nach dem Zurückspielen öffnet kein neuer geheimer Link, was verborgen war", async (t) => {
  const { server, documents } = await start(t);
  const neverOut = await db.value("SELECT id FROM document WHERE id NOT IN (SELECT document_id FROM edition)");
  const [out, shownAgain] = [documents.R4TW8H, documents.T3JQ7M];
  const decide = (id, from, to) =>
    db.run(
      "UPDATE edition SET state = ?, reason_code = 'R-1', decided_by = ?, decided_at = ? WHERE document_id = ? AND state = ?",
      to,
      TEAM.id,
      clock.now(),
      id,
      from,
    );
  const takeBack = async (id) => {
    const cookie = await signIn(await db.value("SELECT owner_id FROM document WHERE id = ?", id));
    assert.equal((await server.call("DELETE", `/consents/publish?document=${id}`, null, { cookie })).status, 204);
  };
  // Schon vor der Kopie verborgen und wieder gezeigt. Der Eintrag blieb aus Versehen in der Liste
  await decide(shownAgain, "public", "hidden");
  await rememberGone(shownAgain, "hidden");
  advanceClock({ hours: 1 });
  await decide(shownAgain, "hidden", "public");
  advanceClock({ hours: 1 });
  const { folder } = await writeCopy();
  advanceClock({ hours: 1 });
  // Zur Zeit der Kopie war er öffentlich. Das Verbergen trug niemand in die Liste ein, erst der nächtliche Vergleich
  await decide(out, "public", "hidden");
  // Dieser hier erschien erst nach der Kopie, darum kennt sie keine Fassung davon
  await rememberGone(neverOut, "hidden");
  advanceClock({ hours: 1 });
  await takeBack(out);
  await rememberGone(neverOut, "editions_erased");
  await takeBack(shownAgain);
  await compareLists();

  advanceClock({ hours: 1 });
  await goBack(server, folder);
  await applyList();
  for (const id of [out, neverOut, shownAgain]) await db.run("UPDATE document SET share_token = ? WHERE id = ?", `neuer-link-${id}`, id);
  const open = (await db.all("SELECT share_token FROM shared_draft")).map((row) => row.share_token);
  assert.deepEqual(open, [`neuer-link-${shownAgain}`]);
  await compareLists();
});

test("ein geheimer Link, den das Team nach einer Meldung schloss, bleibt zu, und was erschienen ist, bleibt sichtbar", async (t) => {
  const { server, documents } = await start(t);
  const [before, after, never] = Object.values(documents);
  const close = async (id) => {
    await closeLink(await db.value("SELECT code FROM document WHERE id = ?", id), { rule: "respekt", reason: "Ein Satz." }, TEAM);
    await rememberGone(id, "link_closed");
  };
  const visible = async () => (await db.all("SELECT document_id FROM visible_edition ORDER BY 1")).map((row) => row.document_id);
  await close(before);
  const [editions, closedAt] = [await visible(), clock.now()];
  assert.ok(editions.includes(after));
  advanceClock({ hours: 1 });
  const { folder } = await writeCopy();
  advanceClock({ hours: 1 });
  await close(after);
  const later = clock.now();
  advanceClock({ hours: 1 });
  await goBack(server, folder);
  for (let round = 0; round < 2; round += 1) {
    await applyList(); // zweimal schadet nicht
    assert.deepEqual(
      (await db.all("SELECT * FROM link_gate")).map(Object.values).sort(),
      [
        [before, closedAt, TEAM.id, "respekt", "Ein Satz."], // der Entscheid von damals gilt weiter
        [after, later, "system", "zurueckgespielt", null],
      ].sort(),
    );
  }
  for (const id of [before, after, never]) await db.run("UPDATE document SET share_token = ? WHERE id = ?", `neuer-link-${id}`, id);
  assert.deepEqual(
    (await db.all("SELECT id FROM shared_draft")).map((row) => row.id),
    [never],
  );
  assert.deepEqual(await visible(), editions);
  await compareLists();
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
  link_closed: publicDocument,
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
  mail_changed: "SELECT id FROM auth_user WHERE id = 'beispiel-a'",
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
      "INSERT INTO audit_log (at, actor_id, action, object, reason) VALUES (?, 'befehl', 'account.end_sessions', ?, 'Probe')",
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

test("seither ein neues Passwort: Das alte gilt nicht mehr, und mit «Passwort vergessen» und der App kommt die Person hinein", async (t) => {
  const { server } = await start(t);
  const { id, email, browser, secret } = await newAccount(server, "passwort@beispiel.test", { passkey: false, app: true });
  const { folder } = await writeCopy();
  advanceClock({ hours: 1 });
  await passwordSignIn(browser, email);
  assert.equal((await browser.call("POST", "/session/second-factor", { code: appCode(secret) })).status, 200);
  assert.equal((await browser.call("PATCH", "/account", { password: "ein ganz neues Passwort" })).status, 200);

  await goBack(server, folder);
  await applyList();
  const fresh = newBrowser(server, { address: "198.51.100.9" });
  assert.equal(code(await passwordSignIn(fresh, email, PASSWORD)), "sign_in_failed");
  advanceClock({ minutes: 10 });
  await fresh.call("POST", "/password/forgot", { email });
  const { token } = lastMail(server, email, "password_reset").data;
  assert.equal((await fresh.call("POST", "/password/reset", { token, password: "noch ein neues Passwort" })).status, 204);
  assert.equal((await passwordSignIn(fresh, email, "noch ein neues Passwort")).body.stage, "first_step");
  assert.equal((await fresh.call("POST", "/session/second-factor", { code: appCode(secret) })).status, 200);
  await compareLists();
  assert.equal(await db.value("SELECT reset_from FROM member WHERE id = ?", id), null);
});

test("seither eine neue Mail-Adresse: An die alte geht nichts mehr, und die Person trägt ihre neue wieder ein", async (t) => {
  const { server } = await start(t);
  const { id, email: old, device, browser } = await newAccount(server, "alt@beispiel.test");
  const { folder } = await writeCopy();
  advanceClock({ hours: 1 });
  await passkeySignIn(browser, device);
  const change = async (who, email) => {
    await who.call("PATCH", "/account", { email });
    await server.settle();
    return who.call("PATCH", "/account", { email, email_code: lastMail(server, email, "code").data.code });
  };
  assert.equal((await change(browser, "neu@beispiel.test")).status, 200);
  const { folder: newer } = await writeCopy();

  await goBack(server, folder);
  await assert.rejects(compareLists(), /wieder da/);
  await applyList();
  await compareLists();
  server.mail.box.length = 0;
  const stranger = newBrowser(server, { address: "198.51.100.66" }); // liest das alte Postfach
  await stranger.call("POST", "/session/code", { email: old, purpose: "recovery" });
  await stranger.call("POST", "/password/forgot", { email: old });
  await server.settle();
  await db.batch([queueMail("factor_added", { member: id })]);
  await sendQueued();
  assert.deepEqual(server.mail.box, []);

  const person = newBrowser(server, { address: "198.51.100.7" });
  assert.equal((await passkeySignIn(person, device)).body.stage, "full");
  assert.equal((await person.call("GET", "/account/factors")).body.email, "", "die Seite bittet um eine neue");
  assert.equal((await change(person, "neu@beispiel.test")).status, 200, "obwohl es keine alte gibt, die eine Nachricht bekäme");
  await applyList(); // auch ein zweiter Lauf nimmt sie nicht wieder weg
  assert.equal(await db.value("SELECT email FROM auth_user WHERE id = ?", id), "neu@beispiel.test");

  // War die Sicherung jünger als die Änderung, bleibt alles, wie es ist
  await goBack(server, newer);
  await applyList();
  assert.equal(await db.value("SELECT email FROM auth_user WHERE id = ?", id), "neu@beispiel.test");
});

test("bricht das Aufräumen ab, führt man es nochmals aus, und am Schluss steht dasselbe da", async (t) => {
  const { server } = await start(t);
  const { id: lost, browser } = await newAccount(server, "ohne@beispiel.test"); // wird unten alle Zugänge verlieren
  await browser.call("GET", "/session");
  const { folder } = await writeCopy();
  advanceClock({ hours: 1 });
  await rememberGone("beispiel-a", "renamed");
  await rememberGone(lost, "factor_removed");
  await rememberGone("beispiel-b", "erased");
  await rememberGone("beispiel-c", "blocked");
  await rememberGone("beispiel-e", "mail_changed");
  const state = async () => {
    const found = {};
    for (const { name } of await db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('audit_log', 'sqlite_sequence')"))
      found[name] = (await db.all(["SELECT * FROM", name].join(" "))).map((row) => ({ ...row }));
    return found;
  };
  const closedAt = clock.now();
  advanceClock({ minutes: 5 });
  await goBack(server, folder);
  await applyList(closedAt);
  const once = await state();
  assert.deepEqual(once.mail_queue.map((row) => row.template).sort(), ["factors_reset", "person_revoked"]);
  advanceClock({ minutes: 5 });
  await applyList(closedAt);
  assert.deepEqual(await state(), once);

  // Und bricht es nach jeder einzelnen Frage ab, fehlt am Schluss auch niemandem seine Nachricht
  for (let k = 2; k < 40; k += 7) {
    await goBack(server, folder);
    const { driver } = server.environment;
    const { batch } = driver;
    let left = k;
    driver.batch = async (steps) => {
      left -= 1;
      if (left === 0) throw new Error("Verbindung weg");
      return batch(steps);
    };
    const broken = await applyList(closedAt).then(
      () => false,
      () => true,
    );
    driver.batch = batch;
    if (broken) await applyList(closedAt);
    const { mail_queue, verification, member, profile } = await state();
    assert.deepEqual(mail_queue.map((row) => row.template).sort(), ["factors_reset", "person_revoked"], `Abbruch bei Schritt ${k}`);
    assert.ok(
      verification.some((row) => row.member_id === "beispiel-a" && /neuer Name fehlt/.test(row.reason)),
      `Abbruch bei Schritt ${k}`,
    );
    assert.deepEqual([member.length, profile.length], [once.member.length, once.profile.length]);
  }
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
  assert.equal(lists(), before + 1);
  // Auch was von der Liste verschwindet, zum Beispiel eine aufgehobene Sperre. Sonst wäre die Person nach dem Zurückspielen wieder gesperrt
  await forgetGone("jemand", "erased");
  await run(5);
  assert.equal(lists(), before + 2);
  const { second } = await newestList(await secretKey(reader.secret));
  assert.deepEqual(second.tables.find(({ name }) => name === "stop_list").rows, []);
  // Kommt etwas dazu, während die Liste gerade hinausgeht, geht es mit der nächsten hinaus
  let between = null;
  setOutside((url, init) => {
    between ??= init?.method === "PUT" ? rememberGone("dazwischen", "erased") : null;
    return Promise.resolve(between).then(() => place.answer(url, init));
  });
  await rememberGone("vorher", "erased");
  await run(5);
  setOutside(place.answer);
  await run(5);
  assert.equal(lists(), before + 4);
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

test("absichtlich ohne Speicher geschieht nichts. Fehlt die Angabe, hat sie jemand vergessen, und das Team erfährt es", async () => {
  const server = await newServer();
  await addMember("team", { role: "team" });
  const mails = async () => {
    advanceClock({ days: 3 });
    await copyIfDue();
    await copyListIfChanged();
    await warnIfMissing();
    return db.value("SELECT count(*) FROM mail_queue");
  };
  assert.equal(server.secrets.OPENAHV_ABLAGE, "keine");
  assert.equal(await mails(), 0);
  delete server.secrets.OPENAHV_ABLAGE;
  assert.equal(await mails(), 1);
});

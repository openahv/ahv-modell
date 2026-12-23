// Was der Kern verspricht. Diese Datei prüft die vorläufige Fassung und jede, die danach kommt.

import assert from "node:assert/strict";
import { test } from "node:test";
import { solveChallenge } from "altcha-lib";
import { deriveKey } from "altcha-lib/algorithms/web/pbkdf2";
import { audit, count, isService, may, who } from "../../src/kern/index.js";
import { forgetGone, rememberGone } from "../../src/kern/loeschliste.js";
import { checkPuzzle, newPuzzle } from "../../src/kern/raetsel.js";
import { db, secondDb } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { ApiError } from "../../src/rahmen/fehler.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";

const asking = (cookie) => new Request("https://openahv.test/api/v1/session", { headers: cookie ? { Cookie: cookie } : {} });
const refuses = (run, code) =>
  assert.throws(run, (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, code);
    return true;
  });
const refusesLater = (promise, code) =>
  assert.rejects(promise, (error) => {
    assert.ok(error instanceof ApiError, String(error));
    assert.equal(error.code, code);
    return true;
  });

export async function solve(task) {
  const challenge = JSON.parse(task);
  const solution = await solveChallenge({ challenge, deriveKey });
  return JSON.stringify({ challenge, solution });
}

test("who: niemand ohne Cookie, mit fremdem Cookie, mit erfundenem oder abgelaufenem", async () => {
  await newServer();
  await addMember("p1");
  assert.equal(await who(asking(null)), null);
  assert.equal(await who(asking("andere=1")), null);
  assert.equal(await who(asking("__Host-openahv=erfunden")), null);
  assert.equal(await who(asking("__Host-openahv=")), null);
  const cookie = await signIn("p1");
  assert.equal((await who(asking(cookie))).id, "p1");
  assert.equal((await who(asking(`a=1; ${cookie}; b=2`))).id, "p1");
  advanceClock({ days: 8 });
  assert.equal(await who(asking(cookie)), null);
});

test("who: kennt Rolle, Bestätigung, Sperre, Faktor und wie frisch er ist", async () => {
  await newServer();
  await addMember("p1", { verified: true });
  await addMember("t1", { role: "team" });
  await addMember("neu", { factor: "none" });
  const person = await who(asking(await signIn("p1")));
  assert.deepEqual(
    { ...person, session: null },
    { id: "p1", role: "member", status: "active", verified: true, full: true, fresh: true, noFactor: false, session: null },
  );
  assert.equal((await who(asking(await signIn("t1")))).role, "team");
  const first = await who(asking(await signIn("neu", { full: false })));
  assert.deepEqual([first.full, first.fresh, first.noFactor], [false, false, true]);
  const cookie = await signIn("p1");
  advanceClock({ minutes: 9 });
  assert.equal((await who(asking(cookie))).fresh, true);
  advanceClock({ minutes: 2 });
  assert.equal((await who(asking(cookie))).fresh, false);
  await db.run("UPDATE member SET status = 'blocked' WHERE id = 'p1'");
  await db.run("UPDATE verification SET status = 'expired' WHERE member_id = 'p1'");
  const later = await who(asking(cookie));
  assert.deepEqual([later.status, later.verified], ["blocked", false]);
});

test("may: gibt nichts zurück oder wirft das richtige Wort", () => {
  const base = { id: "p1", role: "member", status: "active", verified: false, full: true, fresh: true, noFactor: false };
  assert.equal(may(null, { right: "visitor" }), undefined);
  assert.equal(may(base, { right: "member", fresh: true }), undefined);
  refuses(() => may(null, { right: "member" }), "not_signed_in");
  refuses(() => may({ ...base, full: false }, { right: "member" }), "factor_missing");
  refuses(() => may(base, { right: "verified" }), "not_verified");
  refuses(() => may(base, { right: "team" }), "not_allowed");
  refuses(() => may({ ...base, fresh: false }, { right: "member", fresh: true }), "fresh_factor_needed");
  refuses(() => may({ ...base, status: "blocked" }, { right: "member" }), "blocked");
  assert.equal(may({ ...base, status: "blocked" }, { right: "member", whenBlocked: true }), undefined);
});

test("count: zählt je Anschluss und je Konto, und nach dem Fenster beginnt es neu", async () => {
  await newServer();
  for (let i = 0; i < 30; i += 1) await count("link", { connection: "a" });
  await refusesLater(count("link", { connection: "a" }), "too_many");
  await count("link", { connection: "b" });
  advanceClock({ minutes: 10 });
  await count("link", { connection: "a" });
  for (let i = 0; i < 10; i += 1) await count("submit", { member: "p1", connection: "a" });
  await refusesLater(count("submit", { member: "p1", connection: "z" }), "too_many");
  await count("submit", { member: "p2", connection: "a" });
  await assert.rejects(count("gibt_es_nicht", {}), TypeError);
});

test("count: sagt, wie lange es dauert, und merkt sich weder Adresse noch Anschluss", async () => {
  await newServer({ now: "2027-03-01T10:04:00.000Z" });
  const subject = { address: "Person@Beispiel.test", connection: "0123456789abcdef", all: true };
  for (let i = 0; i < 3; i += 1) await count("mail", subject);
  await assert.rejects(
    count("mail", { ...subject, address: "person@beispiel.test" }),
    (error) => error.code === "too_many" && error.retryAfter > 0 && error.retryAfter <= 3600,
  );
  const stored = JSON.stringify(await db.all("SELECT * FROM counter"));
  assert.doesNotMatch(stored, /beispiel/i);
  assert.doesNotMatch(stored, /0123456789abcdef/);
});

test("count: zwanzig Anfragen im selben Augenblick zählen zwanzigmal", async () => {
  await newServer();
  const results = await Promise.allSettled(Array.from({ length: 40 }, () => count("link", { connection: "a" })));
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 30);
});

test("Rechenaufgabe: nach fünf Meldungen verlangt, einmal gelöst gilt sie einmal", async () => {
  await newServer();
  for (let i = 0; i < 5; i += 1) await count("ticket", { connection: "a" });
  let task;
  await assert.rejects(count("ticket", { connection: "a" }), (error) => {
    task = error.task;
    return error.code === "task_needed" && typeof task === "string" && task.length < 1500;
  });
  const solution = await solve(task);
  assert.ok(solution.length <= 1500, `${solution.length} Zeichen`);
  await count("ticket", { connection: "a" }, { puzzle: solution });
  await refusesLater(count("ticket", { connection: "a" }, { puzzle: solution }), "task_needed");
});

test("Rechenaufgabe: Gefälschtes, Leichteres und Fremdes gilt nicht", async () => {
  await newServer();
  const task = await newPuzzle();
  const solution = JSON.parse(await solve(task));
  assert.equal(await checkPuzzle(null), false);
  assert.equal(await checkPuzzle("{}"), false);
  assert.equal(await checkPuzzle("kein json"), false);
  assert.equal(await checkPuzzle(JSON.stringify({ ...solution, solution: { ...solution.solution, derivedKey: "00".repeat(32) } })), false);
  const easier = structuredClone(solution);
  easier.challenge.parameters.keyPrefix = "00";
  assert.equal(await checkPuzzle(JSON.stringify(easier)), false);
  const longer = structuredClone(solution);
  longer.challenge.parameters.expiresAt += 1_000_000;
  assert.equal(await checkPuzzle(JSON.stringify(longer)), false);
  assert.equal(await checkPuzzle(JSON.stringify(solution)), true);
  await newServer(); // anderes Geheimnis
  assert.equal(await checkPuzzle(await solve(task)), false);
});

test("audit: ein Schritt fürs Bündel, der zusammen mit der Handlung gilt oder gar nicht", async () => {
  await newServer();
  await addMember("t1", { role: "team" });
  await db.batch([["UPDATE switch SET is_on = 0 WHERE name = 'chat'"], audit({ id: "t1" }, "switch.set", "schalter:chat", "Wartung")]);
  const [row] = await db.all("SELECT actor_id, action, object, reason FROM audit_log");
  assert.deepEqual(row, { actor_id: "t1", action: "switch.set", object: "schalter:chat", reason: "Wartung" });
  await assert.rejects(
    db.batch([
      audit("system", "edition.hide", "vorschlag:K7M2QX/1", "regel"),
      ["UPDATE document SET public_edition = 1 WHERE 1 = 0"],
      ["INSERT INTO switch (name, is_on, changed_at) VALUES ('alles', 1, '')"],
    ]),
  );
  assert.equal(await db.value("SELECT count(*) FROM audit_log"), 1);
});

test("isService: nur mit dem Schlüssel der Sicherung", async () => {
  const server = await newServer();
  const request = (value) => new Request("https://openahv.test/", { headers: value ? { Authorization: value } : {} });
  assert.equal(await isService(request(`Bearer ${server.secrets.OPENAHV_SICHERUNG}`)), true);
  for (const value of [
    null,
    "Bearer",
    "Bearer x",
    `Bearer ${server.secrets.OPENAHV_SICHERUNG}x`,
    `Basic ${server.secrets.OPENAHV_SICHERUNG}`,
    `Bearer ${server.secrets.OPENAHV_GEHEIMNIS}`,
  ]) {
    assert.equal(await isService(request(value)), false, String(value).slice(0, 12));
  }
});

test("Löschliste: merkt sich, vergisst wieder und nimmt nur bekannte Wörter", async () => {
  await newServer();
  await rememberGone("dok1", "hidden");
  await rememberGone("dok1", "hidden");
  await rememberGone("dok1", "erased");
  assert.equal(await secondDb.value("SELECT count(*) FROM stop_list"), 2);
  await forgetGone("dok1", "hidden");
  assert.equal(await secondDb.value("SELECT what FROM stop_list"), "erased");
  await assert.rejects(rememberGone("dok1", "irgendwas"));
});

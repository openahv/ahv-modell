// Der Einspruch: nur gegen einen Entscheid, nur von der Person, die er betrifft, sechs Monate lang, und nie entscheidet, wer zuerst entschied.

import assert from "node:assert/strict";
import { test } from "node:test";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { report } from "../hilfe/meldung.js";
import { approve, propose, start } from "../vorschlaege/hilfe.js";

const appeal = (subject, more = {}) => report({ kind: "appeal", subject, body: "Der Satz ist belegt, siehe Fussnote.", ...more });

/** Ein erschienener Vorschlag, den «team» verborgen hat, und eine zweite Person im Team. */
async function hidden() {
  const server = await start();
  const [person, other, first, second] = [
    await server.member("p1"),
    await server.member("p2"),
    await server.team("team"),
    await server.team("team-2"),
  ];
  const one = await propose(person);
  await one.submit();
  await approve(server, first, one.code, 1);
  advanceClock({ minutes: 1 });
  const path = `/admin/editions/${one.code}/1`;
  assert.equal((await first("POST", path, { decision: "hide", rule: "taeuschung", reason: "Die Quelle fehlt." })).status, 204);
  advanceClock({ minutes: 1 });
  return { server, person, other, first, second, one, path, subject: `vorschlag:${one.code}/1` };
}
const look = async (team, code) => (await team("GET", `/admin/tickets/${code}`)).body.details;
const close = async (team, code, more) => {
  const { seen } = await look(team, code);
  const { status, body } = await team("POST", `/admin/tickets/${code}`, { do: "close", message: "So ist es.", seen, ...more });
  return [status, body.error?.code ?? null, body.error?.field ?? null];
};

test("wer zuerst entschied, entscheidet nicht nochmals, und gutgeheissen ist erst, was wieder zu sehen ist", async () => {
  const { person, first, second, path, subject } = await hidden();
  const { status, body } = await person("POST", "/tickets", appeal(subject));
  assert.deepEqual([status, body.with_account], [201, true]);
  const { code } = body;
  const seen = await look(second, code);
  assert.deepEqual([seen.target.state, seen.target.rule, seen.target.reason, seen.for_others], ["hidden", "taeuschung", "Die Quelle fehlt.", false]);
  assert.equal((await look(first, code)).for_others, true);
  assert.equal((await first("POST", `/admin/tickets/${code}`, { do: "take" })).status, 200);
  assert.equal((await second("POST", `/admin/tickets/${code}`, { do: "take" })).status, 200, "wer nur nachschaut, hält niemanden auf");
  assert.deepEqual(await close(first, code, { result: "as_intended" }), [409, "conflict", null], "die zweite Person hat ihn offen");
  assert.deepEqual(await close(second, code, { result: "kept" }), [422, "invalid", "result"]);
  assert.deepEqual(await close(second, code, { result: "fixed" }), [422, "invalid", "result"]);
  assert.equal((await second("POST", path, { decision: "show" })).status, 204);
  assert.deepEqual(await close(second, code, { result: "fixed" }), [200, null, null]);
  const last = await db.one("SELECT actor_id, reason FROM audit_log WHERE action = 'ticket.close' ORDER BY id DESC LIMIT 1");
  assert.deepEqual({ ...last }, { actor_id: "team-2", reason: "Einspruch gutgeheissen" });
});

test("bleibt der Entscheid, bekommt die Person einen Satz und kann zurückschreiben", async () => {
  const { person, second, subject } = await hidden();
  const { code } = (await person("POST", "/tickets", appeal(subject))).body;
  assert.deepEqual(await close(second, code, { result: "as_intended", message: "" }), [422, "invalid", "message"]);
  assert.deepEqual(await close(second, code, { result: "as_intended" }), [200, null, null]);
  const view = (await person("POST", `/tickets/${code}/read`, {})).body;
  assert.deepEqual([view.kind, view.result, view.messages.length], ["appeal", "as_intended", 1]);
  assert.equal(JSON.stringify(view).includes("team-2"), false, "nie steht da, wer entschieden hat");
});

test("Einspruch erhebt nur, wen es betrifft, mit Konto, und nur gegen einen Entscheid", async () => {
  const { server, person, other, one, subject } = await hidden();
  const errorOf = async (answer) => {
    const { status, body } = await answer;
    return [status, body.error?.code];
  };
  assert.deepEqual(await errorOf(server.call("POST", "/tickets", appeal(subject))), [401, "not_signed_in"]);
  assert.deepEqual(await errorOf(other("POST", "/tickets", appeal(subject))), [404, "not_found"]);
  assert.deepEqual(await errorOf(person("POST", "/tickets", appeal(`vorschlag:${one.code}/2`))), [404, "not_found"]);
  assert.deepEqual(await errorOf(person("POST", "/tickets", appeal(`grafik:${one.code}/1`))), [404, "not_found"]);
  assert.deepEqual(await errorOf(person("POST", "/tickets", appeal("person"))), [404, "not_found"]);
  advanceClock({ minutes: 61 }); // sonst verlangt der Server zuerst eine Rechenaufgabe
  await person.signIn();
  for (const nothing of ["seite:rechner", "konto", "constructor", ""])
    assert.deepEqual(await errorOf(person("POST", "/tickets", appeal(nothing))), [404, "not_found"], nothing);
  assert.equal(await db.value("SELECT count(*) FROM ticket"), 0);
});

test("nach sechs Monaten ist es zu spät", async () => {
  const { person, subject } = await hidden();
  advanceClock({ days: 182 });
  await person.signIn();
  assert.equal((await person("POST", "/tickets", appeal(subject))).status, 201);
  advanceClock({ days: 1 });
  await person.signIn();
  assert.equal((await person("POST", "/tickets", appeal(subject))).status, 409);
});

test("auch gegen eine Ablehnung, ein verborgenes Profil und eine entzogene Bestätigung", async () => {
  const { server, first, second } = await hidden();
  const person = await server.member("p3");
  const one = await propose(person);
  await one.submit();
  const path = `/admin/editions/${one.code}/1`;
  assert.equal((await first("POST", path, { decision: "reject", rule: "werbung", reason: "Es wirbt für ein Produkt." })).status, 204);
  const { code } = (await person("POST", "/tickets", appeal(`vorschlag:${one.code}/1`))).body;
  const { target } = await look(second, code);
  assert.deepEqual([target.ref, target.state, target.rule], [`${one.code}/1`, "rejected", "werbung"], "auch wenn die Fassung nie erschien");
  assert.deepEqual(await close(second, code, { result: "fixed" }), [200, null, null], "die Person reicht dann nochmals ein");

  assert.equal((await first("POST", "/admin/people/p3", { decision: "hide", rule: "taeuschung", reason: "x" })).status, 204);
  const profile = (await person("POST", "/tickets", appeal("person"))).body;
  assert.equal((await look(first, profile.code)).for_others, true);
  assert.deepEqual(await close(second, profile.code, { result: "fixed" }), [422, "invalid", "result"]);
  assert.equal((await second("POST", "/admin/people/p3", { decision: "show" })).status, 204);
  assert.deepEqual(await close(second, profile.code, { result: "fixed" }), [200, null, null]);

  const { seen } = (await second("GET", "/admin/people/p3")).body.details;
  assert.equal((await second("POST", "/admin/people/p3", { decision: "revoke", reason: "Die Stelle gibt es nicht mehr.", seen })).status, 204);
  const revoked = await person("POST", "/tickets", appeal("person"));
  assert.equal(revoked.status, 201);
  assert.equal((await look(second, revoked.body.code)).for_others, true, "jetzt hat die zweite Person entschieden");
  assert.equal((await look(first, revoked.body.code)).for_others, false);
});

test("ein Einspruch lässt sich nicht mit einer Meldung zusammenlegen", async () => {
  const { server, person, second, subject } = await hidden();
  const { code } = (await person("POST", "/tickets", appeal(subject))).body;
  const other = (await server.call("POST", "/tickets", report({ kind: "insult", subject: "person:beispielperson-p1" }))).body;
  for (const [from, into] of [
    [code, other.code],
    [other.code, code],
  ]) {
    const { seen } = await look(second, from);
    const { body } = await second("POST", `/admin/tickets/${from}`, { do: "merge", into, seen });
    assert.deepEqual([body.error?.code, body.error?.field], ["invalid", "into"]);
  }
});

/** Ein Konto, das «team» gesperrt hat. Die Person meldet sich neu an, das geht auch gesperrt. */
async function blocked() {
  const all = await hidden();
  assert.equal((await all.first("POST", "/admin/people/p1", { decision: "block", reason: "Mehrere Drohungen." })).status, 204);
  advanceClock({ minutes: 1 });
  await all.person.signIn();
  return all;
}

test("Einspruch gegen eine Sperre: eine andere Person hebt sie auf, erst dann ist er gutgeheissen", async () => {
  const { person, first, second } = await blocked();
  const { status, body } = await person("POST", "/tickets", appeal("konto"));
  assert.deepEqual([status, body.with_account], [201, true]);
  const { target, for_others: isForOthers } = await look(second, body.code);
  assert.deepEqual([target.kind, target.ref, target.state, target.reason, isForOthers], ["person", "p1", "blocked", "Mehrere Drohungen.", false]);
  assert.equal((await look(first, body.code)).for_others, true, "wer gesperrt hat, entscheidet nicht nochmals");
  assert.deepEqual(await close(first, body.code, { result: "as_intended" }), [403, "not_allowed", null]);
  assert.deepEqual(await close(second, body.code, { result: "fixed" }), [422, "invalid", "result"]);
  assert.equal((await second("POST", "/admin/people/p1", { decision: "unblock", reason: "Ihr Einspruch ist gutgeheissen." })).status, 204);
  assert.deepEqual([(await look(second, body.code)).target.state, (await look(second, body.code)).target.reason], ["active", null]);
  assert.deepEqual(await close(second, body.code, { result: "fixed" }), [200, null, null]);
  assert.equal((await person("POST", "/tickets", appeal("konto"))).status, 404, "danach gibt es nichts mehr anzufechten");
});

test("Sperre und verborgenes Profil sind zwei Entscheide und zwei Fälle, je für die andere Person", async () => {
  const { person, first, second } = await blocked();
  advanceClock({ minutes: 1 });
  assert.equal((await second("POST", "/admin/people/p1", { decision: "hide", rule: "taeuschung", reason: "x" })).status, 204);
  const [account, profile] = [
    (await person("POST", "/tickets", appeal("konto"))).body.code,
    (await person("POST", "/tickets", appeal("person"))).body.code,
  ];
  assert.deepEqual([(await look(second, account)).for_others, (await look(second, account)).reports.length], [false, 1]);
  assert.deepEqual([(await look(first, profile)).for_others, (await look(first, profile)).reports.length], [false, 1]);
  assert.equal((await second("POST", "/admin/people/p1", { decision: "unblock", reason: "x" })).status, 204);
  assert.deepEqual(
    await close(second, account, { result: "fixed" }),
    [200, null, null],
    "das Profil bleibt verborgen und hält diesen Fall nicht auf",
  );
  assert.deepEqual(await close(first, profile, { result: "fixed" }), [422, "invalid", "result"]);
});

test("auch gegen die Sperre geht es sechs Monate, und fehlt sie im Protokoll, geht der Einspruch trotzdem", async () => {
  const { person, first, second } = await blocked();
  advanceClock({ days: 184 });
  await Promise.all([person.signIn(), first.signIn(), second.signIn()]);
  assert.equal((await person("POST", "/tickets", appeal("konto"))).status, 409);
  // So sieht es aus, wenn eine Sicherung von vor der Sperre eingespielt ist: Die Löschliste sperrt wieder, das Protokoll endet mit dem Entsperren
  assert.equal((await second("POST", "/admin/people/p1", { decision: "unblock", reason: "x" })).status, 204);
  await db.run("UPDATE member SET status = 'blocked' WHERE id = 'p1'");
  const { status, body } = await person("POST", "/tickets", appeal("konto"));
  assert.equal(status, 201);
  assert.equal(await db.value("SELECT not_by FROM ticket WHERE code = ?", body.code), "befehl");
  assert.deepEqual([(await look(first, body.code)).for_others, (await look(first, body.code)).target.reason], [false, null]);
});

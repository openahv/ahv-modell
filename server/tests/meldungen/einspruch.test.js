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
  assert.deepEqual(await errorOf(person("POST", "/tickets", appeal("seite:rechner"))), [404, "not_found"]);
  assert.equal(await db.value("SELECT count(*) FROM ticket"), 0);
});

test("nach sechs Monaten ist es zu spät, und gegen das vorläufige Verbergen braucht es keinen", async () => {
  const { person, subject } = await hidden();
  await db.run("UPDATE edition SET decided_by = 'system'");
  assert.equal((await person("POST", "/tickets", appeal(subject))).status, 409);
  await db.run("UPDATE edition SET decided_by = 'team'");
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

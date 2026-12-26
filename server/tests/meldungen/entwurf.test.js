// Ein Entwurf hinter einem geheimen Link: Verletzt er eine Regel, geht nur der Link zu, nie die Arbeit der Person (Abnahme 2, Fund 2-F1). Das Team sieht ihn
// nicht, nur die Kopie der gemeldeten Stelle. Fünf Punkte: nur der Link, das Team ab und wieder an, vorläufig nach 24 Stunden, kein neuer Link, solange er zu
// ist, und Protokoll, Mail und Einspruch wie bei einer Fassung.

import assert from "node:assert/strict";
import { test } from "node:test";
import { FIXED } from "../../../web/static/js/plattform/verwaltung/gruende.js";
import { goneBefore } from "../../src/kern/loeschliste.js";
import { exportFor } from "../../src/oeffentlich/index.js";
import { runTasks } from "../../src/plattform/aufgaben.js";
import { clock, db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { report } from "../hilfe/meldung.js";
import { approve, propose, start } from "../vorschlaege/hilfe.js";

const NAMED = { reporter_name: "Beispielperson M", reply_email: "person-m@beispiel.test" };
const HIDE = { decision: "hide", rule: "privat", reason: "Auf Zeile zwei steht eine Adresse." };
let last = 0;

/** Jemand teilt einen Entwurf, und zwei Personen sind im Team. */
async function shared() {
  const server = await start();
  const [person, first, second] = [await server.member("p1"), await server.team("team"), await server.team("team-2")];
  const one = await propose(person);
  const { share_token: token } = (await one.share({ on: true })).body;
  advanceClock({ minutes: 1 });
  const send = async (more = {}) => {
    last += 1;
    const body = report({ kind: "private_data", subject: `entwurf:${one.code}`, share_token: token, ...more });
    return (await server.call("POST", "/tickets", body, { address: `10.9.${last >> 8}.${last & 255}` })).body;
  };
  const open = async () => (await server.call("POST", "/public/shared", { token })).status === 200;
  const decide = (team, decision) => team("POST", `/admin/drafts/${one.code}`, decision);
  return { server, person, first, second, one, token, send, open, decide };
}
/** Eine Meldung mit Name und bestätigter Adresse. */
async function confirmed({ server, send }, more = {}) {
  const sent = await send({ ...NAMED, ...more });
  await server.settle();
  const { digits } = server.mail.box.findLast(({ template }) => template === "ticket_code").data;
  assert.equal((await server.call("POST", `/tickets/${sent.code}/email`, { secret: sent.secret, code: digits })).status, 204);
  return sent;
}
const look = async (team, code) => (await team("GET", `/admin/tickets/${code}`)).body.details;
const close = async (team, code, result) => {
  const { seen } = await look(team, code);
  const { status, body } = await team("POST", `/admin/tickets/${code}`, { do: "close", result, message: "So ist es.", seen });
  return [status, body.error?.field ?? body.error?.code ?? null];
};
const wait = async (hours) => {
  advanceClock({ hours });
  await runTasks("5min");
};
/** Alle Mails zu diesem Entwurf, verschickt oder noch in der Warteliste. */
async function mailsAbout({ server, one }) {
  await server.settle();
  const waiting = (await db.all("SELECT template, data FROM mail_queue ORDER BY id")).map(({ template, data }) => ({
    template,
    data: JSON.parse(data),
  }));
  return [...server.mail.box, ...waiting].filter(({ data }) => data.code === one.code);
}

test("Punkt 1: Zu geht nur der Link. Die Person behält ihren Entwurf, schreibt weiter und reicht ein", async () => {
  const all = await shared();
  const { server, person, first, one, token, open } = all;
  const off = await server.call("POST", "/public/shared", { token: "gibt-es-nicht-gibt-es-nicht" });
  const before = (await person("GET", `/documents/${one.id}`)).body;
  await all.send();
  assert.equal(await open(), true);
  assert.equal((await all.decide(first, HIDE)).status, 204);
  const closed = await server.call("POST", "/public/shared", { token });
  assert.deepEqual([closed.status, closed.body], [off.status, off.body], "wie bei einem Link, den es nicht gibt");
  const after = (await person("GET", `/documents/${one.id}`)).body;
  assert.deepEqual([after.title, after.draft, after.revision, after.status], [before.title, before.draft, before.revision, before.status]);
  const { state, rule, reason, can_object_until: until } = after.link;
  assert.deepEqual(
    [state, rule, reason, until > clock.now()],
    ["closed", HIDE.rule, HIDE.reason, true],
    "die Person liest, warum und bis wann sie sich wehren kann",
  );
  await one.edit((now) => {
    now.title = "Ein neuer Titel";
  });
  assert.equal(await open(), false, "ein geänderter Text öffnet den Link nicht");
  assert.equal((await one.submit()).status, 201);
});

test("Punkt 2: Das Team sieht, von wem der Entwurf ist, schaltet den Link mit einer Regel ab und lässt ihn wieder zu", async () => {
  const all = await shared();
  const { first, one, open, decide } = all;
  assert.equal((await decide(first, HIDE)).status, 404, "ohne Meldung erfährt das Team nicht, dass es den Entwurf gibt");
  await all.send({ share_token: "geraten-geraten-geraten" });
  assert.equal((await decide(first, HIDE)).status, 404, "auch nicht mit einem geratenen Link");
  const { code } = await all.send();
  const { target, evidence } = await look(first, code);
  assert.deepEqual([target.kind, target.ref, target.state], ["draft", one.code, "public"]);
  assert.deepEqual(target.author, { id: "p1", name: "Beispielperson p1" });
  assert.ok(evidence.text.length > 0);
  assert.equal((await first("GET", `/admin/editions/${one.code}/1`)).status, 404, "den Entwurf selbst sieht es nicht");
  assert.deepEqual(await close(first, code, "hidden"), [422, "result"], "verborgen heisst wirklich verborgen");
  for (const [wrong, field] of [
    [{ ...HIDE, rule: undefined }, "rule"],
    [{ ...HIDE, rule: "gefällt mir nicht" }, "rule"],
    [{ ...HIDE, decision: "approve" }, "decision"],
  ])
    assert.equal((await decide(first, wrong)).body.error.field, field);
  assert.equal((await decide(first, { decision: "show" })).status, 409, "es ist nichts zu");
  assert.equal((await decide(first, HIDE)).status, 204);
  assert.equal((await decide(first, HIDE)).status, 409);
  const now = (await look(first, code)).target;
  assert.deepEqual([now.state, now.paused, now.rule, now.reason], ["hidden", false, HIDE.rule, HIDE.reason]);
  assert.deepEqual(await close(first, code, "hidden"), [200, null]);
  assert.equal(await open(), false);
  assert.equal((await decide(first, { decision: "show" })).status, 204);
  assert.equal(await open(), true, "derselbe Link geht wieder");
});

test("Punkt 2: Über den eigenen Entwurf entscheidet niemand", async () => {
  const all = await shared();
  await all.send();
  await db.run("UPDATE member SET role = 'team' WHERE id = 'p1'");
  await all.person.signIn();
  assert.equal((await all.decide(all.person, HIDE)).status, 403);
  assert.equal(await all.open(), true);
});

test("Punkt 3: Nach 24 Stunden ohne Entscheid geht der Link vorläufig zu, und ein Mensch entscheidet danach", async () => {
  const all = await shared();
  const { first, open } = all;
  const { code } = await confirmed(all);
  await wait(23);
  assert.equal(await open(), true);
  await wait(1);
  assert.equal(await open(), false);
  advanceClock({ minutes: 1 });
  await first.signIn();
  assert.equal((await look(first, code)).target.paused, true);
  await all.person.signIn();
  const { state, rule } = (await all.one.read()).link;
  assert.deepEqual([state, rule], ["paused", null], "vorläufig steht kein Vorwurf da");
  assert.equal((await mailsAbout(all)).length, 1, "die Person erfährt es, und zwar einmal");
  assert.deepEqual(await close(first, code, "hidden"), [422, "result"], "vorläufig ist noch kein Entscheid");
  assert.equal((await all.decide(first, HIDE)).status, 204);
  assert.deepEqual(await close(first, code, "hidden"), [200, null]);
});

test("Punkt 3: Bleibt er sichtbar, geht derselbe Link wieder, und die Seite schaltet ihn nie mehr von selbst ab", async () => {
  const all = await shared();
  const { code } = await confirmed(all);
  await wait(24);
  advanceClock({ minutes: 1 });
  await all.first.signIn();
  assert.deepEqual(await close(all.first, code, "kept"), [200, null]);
  assert.equal(await all.open(), true);
  await all.one.edit((now) => {
    now.title = "Ein neuer Titel";
  });
  await confirmed(all, { kind: "threat", reply_email: "andere@beispiel.test" });
  await wait(48);
  assert.equal(await all.open(), true, "auch nicht, wenn sich der Entwurf ändert");
});

test("Punkt 3: Ohne Namen, ohne bestätigte Adresse oder nach drei anderen geschieht nichts", async () => {
  const all = await shared();
  await all.send();
  await all.send(NAMED);
  await all.send({ ...NAMED, share_token: "geraten-geraten-geraten" });
  await wait(48);
  assert.equal(await all.open(), true);
  const { code } = await confirmed(all);
  for (let i = 0; i < 3; i += 1) {
    await all.server.member(`q${i}`);
    await db.run("INSERT INTO precaution (member_id, hidden_at) VALUES (?, '2999-01-01T00:00:00.000Z')", `q${i}`);
  }
  await wait(24);
  assert.equal(await all.open(), true, "drei am Tag auf der ganzen Plattform");
  await all.first.signIn();
  assert.equal((await look(all.first, code)).target.state, "public");
});

test("Punkt 3: Entwurf und Vorschlag zählen getrennt", async () => {
  const all = await shared();
  const { server, first, one } = all;
  await one.submit();
  await approve(server, first, one.code, 1);
  const { code } = await confirmed(all);
  await wait(24);
  assert.deepEqual([await all.open(), (await server.call("GET", `/public/documents/${one.code}`)).body.state], [false, "public"]);
  advanceClock({ minutes: 1 });
  await first.signIn();
  assert.deepEqual(await close(first, code, "kept"), [200, null]);
  await confirmed(all, { subject: `vorschlag:${one.code}/1`, share_token: undefined, reply_email: "andere@beispiel.test" });
  await wait(24);
  assert.equal((await server.call("GET", `/public/documents/${one.code}`)).body.state, "hidden", "über den Vorschlag hat noch niemand entschieden");
});

test("Punkt 4: Solange der Link zu ist, gibt es keinen neuen, auch keinen erneuerten", async () => {
  const all = await shared();
  await all.send();
  await all.decide(all.first, HIDE);
  for (const wish of [{ on: true }, { on: true, renew: true }]) assert.equal((await all.one.share(wish)).status, 409);
  await all.one.share({ on: false });
  assert.equal((await all.one.share({ on: true })).status, 409, "aus- und wieder einschalten hilft nicht");
  await all.decide(all.first, { decision: "show" });
  assert.equal((await all.one.share({ on: true })).status, 200);
});

test("wer im Team die Kopie aus dem Entwurf liest, steht im Protokoll, einmal je Person und Meldung", async () => {
  const all = await shared();
  const readings = async () =>
    (await db.all("SELECT actor_id, object, reason FROM audit_log WHERE action = 'draft.read' ORDER BY id")).map((row) =>
      Object.values(row).join(" | "),
    );
  const { code } = await all.send();
  await all.first("GET", "/admin/inbox");
  assert.deepEqual(await readings(), [], "im Eingang steht die Kopie nicht");
  for (const team of [all.first, all.first, all.second, all.first]) assert.ok((await look(team, code)).evidence);
  const line = `meldung:${code} | ${FIXED["draft.read"]}`;
  assert.deepEqual(await readings(), [`team | ${line}`, `team-2 | ${line}`]);

  // Eine zweite Meldung zum selben Text teilt sich die Kopie. Hat die Person weitergeschrieben, ist es eine neue
  const { code: same } = await all.send();
  await look(all.first, same);
  assert.equal((await readings()).length, 2);
  assert.deepEqual(await close(all.first, code, "kept"), [200, null]);
  await all.one.edit(({ draft }) => {
    draft.steps[0].why = "Noch ein Satz mehr.";
  });
  const { code: later } = await all.send({ kind: "threat" });
  await look(all.first, later);
  assert.equal((await readings()).at(-1), `team | meldung:${later} | ${FIXED["draft.read"]}`);
});

test("die Kopie aus etwas Veröffentlichtem darf das Team ohne Zeile lesen", async () => {
  const all = await shared();
  await all.one.submit();
  await approve(all.server, all.first, all.one.code, 1);
  const { code } = await all.send({ subject: `vorschlag:${all.one.code}/1`, share_token: undefined });
  assert.ok((await look(all.first, code)).evidence);
  assert.equal(await db.value("SELECT count(*) FROM audit_log WHERE action = 'draft.read'"), 0);
});

test("Punkt 5: Im Protokoll stehen Kennung und Regel, nie der Name, und die Mail nennt nur die Regel", async () => {
  const all = await shared();
  await all.send();
  await all.decide(all.first, HIDE);
  await all.decide(all.first, { decision: "show" });
  const rows = await db.all("SELECT actor_id, action, object, reason FROM audit_log WHERE action LIKE 'draft.%' ORDER BY id");
  assert.deepEqual(
    rows.map((row) => ({ ...row })),
    [
      { actor_id: "team", action: "draft.close", object: `entwurf:${all.one.code}`, reason: "privat" },
      { actor_id: "team", action: "draft.open", object: `entwurf:${all.one.code}`, reason: FIXED["draft.open"] },
    ],
  );
  const sent = await mailsAbout(all);
  assert.equal(sent.length, 2);
  assert.ok(!JSON.stringify(sent).includes("Zeile zwei"), "der Satz steht nie in der Mail");
});

test("Punkt 5: Einspruch gegen den abgeschalteten Link, nur von der Person selbst, und nie entscheidet, wer zuerst entschied", async () => {
  const all = await shared();
  const { person, first, second, one, open, decide } = all;
  const subject = `entwurf:${one.code}`;
  const object = (by) => by("POST", "/tickets", report({ kind: "appeal", subject, body: "Es ist die Adresse unserer Stelle." }));
  assert.equal((await object(person)).status, 404, "noch ist nichts entschieden");
  await all.send();
  await decide(first, HIDE);
  advanceClock({ minutes: 1 });
  assert.equal((await object(await all.server.member("p2"))).status, 404);
  const { status, body } = await object(person);
  assert.equal(status, 201);
  assert.deepEqual([(await look(first, body.code)).for_others, (await look(second, body.code)).for_others], [true, false]);
  assert.deepEqual(await close(second, body.code, "fixed"), [422, "result"]);
  assert.equal((await decide(second, { decision: "show" })).status, 204);
  assert.deepEqual(await close(second, body.code, "fixed"), [200, null]);
  assert.equal(await open(), true);
});

test("Punkt 5: Gegen das vorläufige Abschalten braucht es keinen Einspruch, und nach sechs Monaten ist es zu spät", async () => {
  const all = await shared();
  const object = () => all.person("POST", "/tickets", report({ kind: "appeal", subject: `entwurf:${all.one.code}`, body: "Das stimmt nicht." }));
  await confirmed(all);
  await wait(24);
  await Promise.all([all.person.signIn(), all.first.signIn()]);
  assert.equal((await object()).status, 409);
  await all.decide(all.first, HIDE);
  advanceClock({ days: 184 });
  await all.person.signIn();
  assert.equal((await object()).status, 409);
});

/** Legt den Entwurf in den Papierkorb, holt ihn heraus oder schaltet nur den Link aus. */
const hideAway = ({ person, one }) => person("DELETE", `/documents/${one.id}`);
const bringBack = async ({ person, one }) => {
  assert.equal((await person("POST", `/documents/${one.id}/restore`)).status, 200);
};

test("Papierkorb: Das Team schaltet den Link trotzdem ab, und nach dem Zurückholen bleibt er zu", async () => {
  const all = await shared();
  const { first, one, decide } = all;
  const { code } = await all.send();
  assert.equal((await hideAway(all)).status, 204);
  assert.equal((await look(first, code)).target.state, "trash");
  assert.deepEqual(await close(first, code, "hidden"), [422, "result"], "noch ist nichts abgeschaltet");
  assert.equal((await decide(first, HIDE)).status, 204);
  assert.equal((await look(first, code)).target.state, "hidden");
  assert.deepEqual(await close(first, code, "hidden"), [200, null]);
  await bringBack(all);
  assert.equal((await one.share({ on: true })).body.error.code, "conflict");
  assert.equal((await one.read()).link.state, "closed");
  assert.equal((await decide(first, { decision: "show" })).status, 204, "das Team lässt ihn auch danach wieder zu");
  assert.equal((await one.share({ on: true })).status, 200);
});

test("Papierkorb oder ausgeschaltet: Nach 24 Stunden geht der Link trotzdem vorläufig zu", async () => {
  for (const [away, back] of [
    [hideAway, bringBack],
    [({ one }) => one.share({ on: false }), () => {}],
  ]) {
    const all = await shared();
    const { code } = await confirmed(all);
    await away(all);
    await wait(24);
    for (const one of [all.first, all.person]) await one.signIn();
    assert.equal((await look(all.first, code)).target.paused, true);
    await back(all);
    assert.equal((await all.one.share({ on: true })).body.error.code, "conflict");
    assert.equal((await all.one.read()).link.state, "paused");
  }
});

test("ist der Entwurf endgültig gelöscht, steht es so im Fall, und niemand schliesst ihn als «verborgen» oder «bleibt sichtbar»", async () => {
  const all = await shared();
  const { code } = await all.send();
  await hideAway(all);
  advanceClock({ days: 31 });
  await runTasks("night");
  await all.first.signIn();
  const { target, deleted } = await look(all.first, code);
  assert.deepEqual([target, deleted], [null, true]);
  assert.equal((await all.decide(all.first, HIDE)).status, 404);
  for (const result of ["hidden", "kept"]) assert.deepEqual(await close(all.first, code, result), [422, "result"]);
  assert.deepEqual(await close(all.first, code, "no_action"), [200, null]);
});

test("fehlte der ersten Meldung der gültige Link, zeigt der Fall trotzdem, worum es geht", async () => {
  const all = await shared();
  const { code } = await all.send({ share_token: undefined, body: "Hier steht etwas über mich." });
  advanceClock({ minutes: 1 });
  await all.send({ body: "Meine Adresse steht da." });
  const { target, reports } = await look(all.first, code);
  assert.deepEqual([reports.length, target?.state], [2, "public"]);
});

test("der Entscheid überlebt eine ältere Sicherung und steht in «Meine Daten», bis das Team den Link wieder zulässt", async () => {
  const all = await shared();
  await all.send();
  const mine = async () => (await exportFor("p1")).closed_links;
  assert.equal((await all.decide(all.first, HIDE)).status, 204);
  assert.equal(await goneBefore(all.one.id, "link_closed"), true);
  assert.deepEqual(await mine(), [{ code: all.one.code, because: "reported", rule: HIDE.rule, reason: HIDE.reason, at: clock.now() }]);
  advanceClock({ minutes: 1 });
  assert.equal((await all.decide(all.second, { decision: "show" })).status, 204);
  assert.equal(await goneBefore(all.one.id, "link_closed"), false);
  assert.deepEqual(await mine(), []);
});

test("entscheiden zwei im selben Augenblick, gilt nur der erste, und im Protokoll steht nur einer", async () => {
  const all = await shared();
  await all.send();
  const answers = await Promise.all([all.decide(all.first, HIDE), all.decide(all.second, { ...HIDE, rule: "respekt" })]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [204, 409]);
  assert.equal(await db.value("SELECT count(*) FROM audit_log WHERE action = 'draft.close'"), 1);
  assert.equal((await mailsAbout(all)).length, 1);
});

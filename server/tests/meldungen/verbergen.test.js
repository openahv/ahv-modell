// Melden auf Vorschlägen und Profilen: die Kopie als Beleg, der Code per Mail und das vorläufige Verbergen mit seinen vier Bedingungen (W-22). Jede Bedingung
// hält für sich allein auf. Sonst würde aus dem Schutz eine Waffe.

import assert from "node:assert/strict";
import { test } from "node:test";
import { basisOf, inputOf } from "../../src/oeffentlich/grundlage.js";
import { db } from "../../src/plattform/index.js";
import { runTasks } from "../../src/plattform/aufgaben.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { report } from "../hilfe/meldung.js";
import { FUND } from "../grafiken/zahlen.js";
import { approve, NUMBERS, propose, start } from "../vorschlaege/hilfe.js";

const NAMED = { reporter_name: "Beispielperson M", reply_email: "person-m@beispiel.test" };
let last = 0;
const send = (server, more, options = {}) => {
  last += 1;
  return server.call("POST", "/tickets", report({ kind: "threat", ...more }), { address: `10.7.${last >> 8}.${last & 255}`, ...options });
};
async function codeIn(server) {
  await server.settle(); // die Mail geht erst nach der Antwort hinaus
  return server.mail.box.findLast(({ template }) => template === "ticket_code")?.data.digits ?? null;
}
const confirm = (server, { code, secret }, digits) => server.call("POST", `/tickets/${code}/email`, { secret, code: digits });
const stateOf = async (server, code) => (await server.call("GET", `/public/documents/${code}`)).body.state;
const wait = async (hours) => {
  advanceClock({ hours });
  await runTasks("5min");
};

/** Ein erschienener Vorschlag und jemand im Team. */
async function published(id = "p1") {
  const server = await start();
  const [person, team] = [await server.member(id), await server.team()];
  const one = await propose(person);
  await one.submit();
  await approve(server, team, one.code, 1);
  return { server, person, team, one, spot: `vorschlag:${one.code}/1` };
}
/** Eine Meldung mit Name und bestätigter Adresse. */
async function confirmed(server, subject, more = {}) {
  const { body } = await send(server, { subject, ...NAMED, ...more });
  assert.equal(body.asks_code, true);
  assert.equal((await confirm(server, body, await codeIn(server))).status, 204);
  return body;
}

test("nach 24 Stunden ohne Entscheid ist der Vorschlag vorläufig zu, vorher nicht, und die Person erfährt es ohne Vorwurf", async () => {
  const { server, one, spot } = await published();
  await confirmed(server, spot);
  await wait(23);
  assert.equal(await stateOf(server, one.code), "public");
  await wait(1);
  assert.equal(await stateOf(server, one.code), "hidden");
  assert.deepEqual(await db.all("SELECT actor_id, action, reason FROM audit_log WHERE action = 'edition.hide'"), [
    { actor_id: "system", action: "edition.hide", reason: "respekt" },
  ]);
  await runTasks("5min"); // stellt zu, was in der Warteliste liegt
  assert.equal(server.mail.box.filter(({ template }) => template === "edition_paused").length, 1);
});

test("Bedingung 1: ohne Name, ohne Adresse oder ohne den Code geschieht nichts", async () => {
  const { server, one, spot } = await published();
  for (const more of [{}, { reporter_name: NAMED.reporter_name }, { reply_email: NAMED.reply_email }])
    assert.equal((await send(server, { subject: spot, ...more })).body.asks_code, false);
  const { body } = await send(server, { subject: spot, ...NAMED });
  const right = await codeIn(server);
  const wrong = right === "000000" ? "000001" : "000000";
  assert.equal((await confirm(server, body, wrong)).body.error.code, "code_wrong");
  assert.equal((await confirm(server, { ...body, secret: "falsch".repeat(5) }, right)).status, 404);
  await wait(48);
  assert.equal(await stateOf(server, one.code), "public");
  // Erst mit dem richtigen Code beginnt die Frist
  assert.equal((await confirm(server, body, right)).status, 204);
  await wait(23);
  assert.equal(await stateOf(server, one.code), "public");
  await wait(1);
  assert.equal(await stateOf(server, one.code), "hidden");
});

test("den Code errät niemand: Nach fünf Versuchen ist zu, egal von welchem Anschluss", async () => {
  const { server, spot } = await published();
  const { body } = await send(server, { subject: spot, ...NAMED });
  const right = await codeIn(server);
  for (let i = 0; i < 5; i += 1) {
    const guess = String((Number(right) + 1 + i) % 1_000_000).padStart(6, "0");
    const answer = await server.call("POST", `/tickets/${body.code}/email`, { secret: body.secret, code: guess }, { address: `10.8.0.${i}` });
    assert.equal(answer.body.error.code, "code_wrong");
  }
  assert.equal((await confirm(server, body, right)).status, 429);
});

test("wer mit dem eigenen Konto meldet, braucht keinen Code", async () => {
  const { server, one, spot } = await published();
  await addMember("m");
  const { body } = await send(server, { subject: spot, with_account: true }, { cookie: await signIn("m") });
  assert.equal(body.asks_code, false);
  await wait(24);
  assert.equal(await stateOf(server, one.code), "hidden");
});

test("Bedingung 2 und 3: nur einmal je Fassung, und nach «bleibt sichtbar» nie mehr", async () => {
  const { server, team, one, spot } = await published();
  const first = await confirmed(server, spot);
  await wait(24);
  advanceClock({ minutes: 1 });
  await team.signIn();
  const { details } = (await team("GET", `/admin/tickets/${first.code}`)).body;
  assert.deepEqual(details.target, {
    kind: "edition",
    ref: `${one.code}/1`,
    title: "Ein Vorschlag",
    state: "hidden",
    paused: true,
    rule: "respekt",
    reason: null,
  });
  const kept = { do: "close", result: "kept", message: "Das ist harte Kritik, aber keine Drohung.", seen: details.seen };
  assert.equal((await team("POST", `/admin/tickets/${first.code}`, kept)).status, 200);
  assert.equal(await stateOf(server, one.code), "public", "es ist sofort wieder da");
  advanceClock({ minutes: 1 });
  await confirmed(server, spot, { reply_email: "andere@beispiel.test" });
  await wait(48);
  assert.equal(await stateOf(server, one.code), "public");
});

for (const order of [
  [1, 2],
  [2, 1],
])
  test(`ist ein Vorschlag beurteilt, geht es über keine seiner Fassungen nochmals: zuerst ${order[0]}, dann ${order[1]}`, async () => {
    const { server, team, one } = await published();
    advanceClock({ minutes: 1 });
    await one.edit((now) => {
      now.title = "Ein neuer Titel";
    });
    const { body } = await one.submit();
    if (body.state === "waiting") await approve(server, team, one.code, body.number);
    assert.equal(body.number, 2);
    const [first, second] = order.map((number) => `vorschlag:${one.code}/${number}`);
    const newer = await confirmed(server, first);
    await wait(24);
    assert.equal(await stateOf(server, one.code), "hidden");
    advanceClock({ minutes: 1 });
    await team.signIn();
    const { details } = (await team("GET", `/admin/tickets/${newer.code}`)).body;
    const kept = { do: "close", result: "kept", message: "Das ist harte Kritik, aber keine Drohung.", seen: details.seen };
    assert.equal((await team("POST", `/admin/tickets/${newer.code}`, kept)).status, 200);
    await confirmed(server, second, { reply_email: "andere@beispiel.test" });
    await wait(48);
    assert.equal(await stateOf(server, one.code), "public");
  });

test("entscheidet das Team vor der Frist, verbirgt die Seite danach auch nichts mehr", async () => {
  const { server, team, one, spot } = await published();
  const first = await confirmed(server, spot);
  const { details } = (await team("GET", `/admin/tickets/${first.code}`)).body;
  await team("POST", `/admin/tickets/${first.code}`, {
    do: "close",
    result: "no_action",
    message: "Dazu gibt es nichts zu prüfen.",
    seen: details.seen,
  });
  await confirmed(server, spot, { reply_email: "andere@beispiel.test" });
  await wait(48);
  assert.equal(await stateOf(server, one.code), "public");
});

test("Bedingung 4: höchstens dreimal in 24 Stunden auf der ganzen Plattform", async () => {
  const { server, team, one, spot } = await published();
  const all = [[one.code, spot]];
  for (const id of ["p2", "p3", "p4"]) {
    const other = await propose(await server.member(id));
    await other.submit();
    await approve(server, team, other.code, 1);
    all.push([other.code, `vorschlag:${other.code}/1`]);
  }
  for (const [, subject] of all)
    await confirmed(server, subject, { reply_email: `person${subject.length}${subject.slice(10, 13).toLowerCase()}@beispiel.test` });
  await wait(24);
  const states = () => Promise.all(all.map(([code]) => stateOf(server, code)));
  assert.equal((await states()).filter((state) => state === "hidden").length, 3);
  await wait(23);
  assert.equal((await states()).filter((state) => state === "hidden").length, 3);
  await wait(2);
  assert.equal((await states()).filter((state) => state === "hidden").length, 4, "am nächsten Tag geht es weiter");
});

test("hundert harmlose Gründe verbergen nichts, auch nicht mit Name und Konto", async () => {
  const { server, one, spot } = await published();
  for (const kind of ["insult", "rule", "unlawful", "wrong_number"]) {
    const { body } = await send(server, { kind, subject: spot, ...(kind === "wrong_number" ? { reply_email: NAMED.reply_email } : NAMED) });
    assert.equal(body.asks_code, false, kind);
  }
  await db.run("UPDATE ticket SET email_confirmed_at = created_at");
  await wait(72);
  assert.equal(await stateOf(server, one.code), "public");
});

test("auch ein Profil geht vorläufig zu", async () => {
  const { server, team, one } = await published();
  const handle = (await server.call("GET", `/public/documents/${one.code}`)).body.author.handle;
  const { code } = await confirmed(server, `person:${handle}`, { kind: "identity" });
  await wait(24);
  assert.deepEqual((await server.call("GET", `/public/people/${handle}`)).body, { state: "hidden" });
  await team.signIn(); // die Sitzung des Teams ist nach einer Stunde zu
  const { details } = (await team("GET", `/admin/tickets/${code}`)).body;
  assert.deepEqual([details.target.kind, details.target.ref, details.target.paused], ["person", "p1", true]);
  assert.equal(
    (await team("POST", `/admin/tickets/${code}`, { do: "close", result: "kept", message: "Die Person ist echt.", seen: details.seen })).status,
    200,
  );
  assert.equal((await server.call("GET", `/public/people/${handle}`)).body.state, "public");
});

test("«verborgen» gilt erst, wenn ein Mensch wirklich verborgen hat", async () => {
  const { server, team, one, spot } = await published();
  const { code } = await confirmed(server, spot);
  const close = async () => {
    const { details } = (await team("GET", `/admin/tickets/${code}`)).body;
    return team("POST", `/admin/tickets/${code}`, { do: "close", result: "hidden", message: "Wir haben es verborgen.", seen: details.seen });
  };
  const { code: problem, field } = (await close()).body.error;
  assert.deepEqual([problem, field], ["invalid", "result"]);
  assert.equal((await team("POST", `/admin/editions/${one.code}/1`, { decision: "hide", rule: "respekt", reason: "Ein Satz." })).status, 204);
  assert.equal((await close()).status, 200);
  assert.equal(await stateOf(server, one.code), "hidden");
});

const closeAs = async (team, code, result) => {
  const { seen } = (await team("GET", `/admin/tickets/${code}`)).body.details;
  const { status, body } = await team("POST", `/admin/tickets/${code}`, { do: "close", result, message: "So ist es.", seen });
  return [status, body.error?.field ?? null];
};
const REFUSED = [422, "result"];

test("zurückziehen hilft nicht: Der Text bleibt lesbar, darum geht er nach 24 Stunden vorläufig zu, und das Team kann ihn verbergen", async () => {
  const { server, team, one, spot } = await published();
  const { code } = await confirmed(server, spot);
  assert.equal((await one.withdraw(1)).status, 200);
  const page = () => server.call("GET", `/public/documents/${one.code}?edition=1`);
  assert.ok((await page()).body.content, "mit einem Vermerk steht alles noch da");
  assert.deepEqual(await closeAs(team, code, "hidden"), REFUSED);
  await wait(24);
  assert.equal((await page()).body.content ?? null, null);
  await team.signIn();
  assert.deepEqual(await closeAs(team, code, "hidden"), REFUSED, "vorläufig zählt nicht");
  assert.equal((await team("POST", `/admin/editions/${one.code}/1`, { decision: "hide", rule: "respekt", reason: "Ein Satz." })).status, 204);
  assert.deepEqual(await closeAs(team, code, "hidden"), [200, null]);
  assert.equal((await page()).body.content ?? null, null);
});

test("«verborgen» gilt nie, wenn niemand etwas verborgen hat: ausgeschaltetes Profil, gelöschter Vorschlag, gewöhnliche Rückmeldung", async () => {
  const { server, person, team, one, spot } = await published();
  const about = async (more) => (await send(server, more)).body.code;
  const profile = await about({ subject: "person:beispielperson-p1" });
  const proposal = await about({ subject: spot });
  const plain = await about({ kind: "feedback", subject: "seite:start" });
  await db.run("UPDATE profile SET visible = 0 WHERE member_id = 'p1'");
  assert.equal((await person("DELETE", `/documents/${one.id}`)).status, 204);
  for (const code of [profile, proposal, plain]) assert.deepEqual(await closeAs(team, code, "hidden"), REFUSED);
  const { target, deleted, evidence } = (await team("GET", `/admin/tickets/${proposal}`)).body.details;
  assert.deepEqual([target, deleted, evidence.title], [null, true, "Ein Vorschlag"], "im Fall steht, dass er gelöscht ist, mit der Kopie von damals");
  assert.deepEqual(await closeAs(team, proposal, "kept"), REFUSED, "gelöscht bleibt auch nichts sichtbar");
  assert.equal((await team("POST", "/admin/people/p1", { decision: "hide", rule: "respekt", reason: "Ein Satz." })).status, 204);
  assert.deepEqual(await closeAs(team, profile, "hidden"), [200, null], "ein ausgeschaltetes Profil kann das Team verbergen");
});

test("ist ein gemeldeter Vorschlag endgültig gelöscht, geht nicht an seiner Stelle das Profil zu", async () => {
  const { server, person, team, one, spot } = await published();
  const { code } = await confirmed(server, spot);
  assert.equal((await person("DELETE", `/documents/${one.id}`)).status, 204);
  advanceClock({ days: 31 });
  await runTasks("night");
  assert.equal(await db.value("SELECT about_id FROM ticket"), "p1", "wem er gehörte, merkt sich die Datenbank fürs Löschen des Kontos");
  await runTasks("5min");
  assert.equal(await db.value("SELECT hidden_at FROM profile WHERE member_id = 'p1'"), null);
  await team.signIn();
  const { target, deleted } = (await team("GET", `/admin/tickets/${code}`)).body.details;
  assert.deepEqual([target, deleted], [null, true]);
});

test("der Beleg bleibt, auch wenn die Person ihren Vorschlag löscht, und steht nicht hundertmal da", async () => {
  const { server, person, team, one, spot } = await published();
  const { body } = await send(server, { kind: "insult", subject: spot });
  await send(server, { kind: "insult", subject: spot });
  assert.equal(await db.value("SELECT count(*) FROM ticket WHERE evidence IS NOT NULL"), 1);
  assert.equal((await person("POST", `/documents/${one.id}/editions/1/withdraw`, { what: "published" })).status, 200);
  const { details } = (await team("GET", `/admin/tickets/${body.code}`)).body;
  assert.equal(details.target.state, "withdrawn");
  assert.equal(details.evidence.title, "Ein Vorschlag");
  assert.ok(details.evidence.text.length > 100, "die Sätze der Begründung");
});

test("ist der Vorschlag endgültig gelöscht, geht die Kopie der Stelle, sobald der Fall ohne Verbergen endet", async () => {
  const { server, person, team, one, spot } = await published();
  const { code } = (await send(server, { kind: "insult", subject: spot })).body;
  const copies = () => db.value("SELECT count(*) FROM ticket WHERE evidence IS NOT NULL");
  assert.equal((await person("DELETE", `/documents/${one.id}`)).status, 204);
  advanceClock({ days: 31 });
  await runTasks("night");
  assert.deepEqual([await db.value("SELECT count(*) FROM document"), await copies()], [0, 1], "solange der Fall offen ist, braucht sie das Team");
  await team.signIn();
  assert.deepEqual(await closeAs(team, code, "no_action"), [200, null]);
  assert.equal(await copies(), 0, "so steht es auf der Datenschutzseite");
  assert.ok(await db.value("SELECT body FROM ticket"), "was die meldende Person schrieb, bleibt bis zum Löschtag");
});

test("aus einem Entwurf kopiert der Server nur mit dem gültigen Link, und den Link speichert er nie", async () => {
  const server = await start();
  const team = await server.team();
  const one = await propose(await server.member("p1"));
  const { share_token: token } = (await one.share({ on: true })).body;
  const subject = `entwurf:${one.code}`;
  const answers = [];
  for (const more of [{}, { share_token: "geraten-geraten-geraten" }, { share_token: token }]) {
    const { status, body } = await send(server, { kind: "insult", subject, ...more });
    answers.push([status, Object.keys(body).join()]);
  }
  assert.equal(new Set(answers.map(String)).size, 1, "die Antwort verrät nicht, ob der Link stimmt");
  const rows = await db.all("SELECT * FROM ticket ORDER BY created_at, rowid");
  assert.deepEqual(
    rows.map(({ document_id, evidence }) => [document_id === one.id, evidence !== null]),
    [
      [false, false],
      [false, false],
      [true, true],
    ],
  );
  assert.ok(!JSON.stringify(rows).includes(token));
  assert.equal((await team("GET", `/admin/editions/${one.code}/1`)).status, 404, "den Entwurf selbst sieht das Team nicht");
});

test("hundert Drohungen ohne Namen sind ein Fall, und der Vorschlag bleibt sichtbar, bis ein Mensch entscheidet", async () => {
  const { server, team, one, spot } = await published();
  for (let i = 0; i < 100; i += 1) assert.equal((await send(server, { subject: spot, body: `Meldung Nummer ${i}` })).status, 201);
  const { items } = (await team("GET", "/admin/inbox")).body;
  assert.deepEqual(
    items.map(({ kind, count }) => [kind, count]),
    [["ticket", 100]],
  );
  await wait(72);
  assert.equal(await stateOf(server, one.code), "public");
  assert.equal(await db.value("SELECT count(*) FROM precaution"), 0);
});

test("aus einer alten Rückmeldung wird keine Drohung, deren 24 Stunden schon vorbei sind", async () => {
  const { server, one, spot } = await published();
  await addMember("m");
  const options = { cookie: await signIn("m") };
  const same = { client_key: "derselbe-schluessel-fuer-beide", with_account: true };
  await send(server, { ...same, kind: "feedback", subject: "seite:rechner" }, options);
  await wait(30);
  const again = { cookie: await signIn("m") };
  assert.equal((await send(server, { ...same, subject: spot }, again)).status, 201);
  await wait(1);
  assert.equal(await stateOf(server, one.code), "public");
  assert.equal(await db.value("SELECT count(*) FROM ticket"), 2, "es ist eine eigene Meldung mit eigener Frist");
  await wait(23);
  assert.equal(await stateOf(server, one.code), "hidden");
});

test("worauf ein Verbergen beruht, lässt sich nicht mehr in etwas anderes verwandeln", async () => {
  const { server, team, spot } = await published();
  const more = { client_key: "derselbe-schluessel-nochmals", subject: spot, ...NAMED };
  const { body } = await send(server, more);
  await confirm(server, body, await codeIn(server));
  await wait(24);
  await send(server, { client_key: more.client_key, kind: "feedback", subject: "", wants_reply: false });
  await team.signIn();
  const { details } = (await team("GET", `/admin/tickets/${body.code}`)).body;
  assert.deepEqual([details.kind, details.target.paused], ["threat", true]);
});

test("wechselt die Adresse, gilt die alte Bestätigung nicht mehr", async () => {
  const { server, one, spot } = await published();
  const more = { client_key: "derselbe-schluessel-adresse-1", subject: spot, ...NAMED };
  const { body } = await send(server, more);
  await confirm(server, body, await codeIn(server));
  await send(server, { ...more, reply_email: "ganz-andere@beispiel.test" });
  await wait(48);
  assert.equal(await stateOf(server, one.code), "public");
});

test("fragt das Team zurück und niemand antwortet, kommt vorläufig Verborgenes zurück in den Eingang, statt für immer zu zu bleiben", async () => {
  const { server, team, one, spot } = await published();
  const { code } = await confirmed(server, spot);
  await wait(24);
  await team.signIn();
  const { details } = (await team("GET", `/admin/tickets/${code}`)).body;
  assert.equal((await team("POST", `/admin/tickets/${code}`, { do: "ask", message: "Welcher Satz?", seen: details.seen })).status, 200);
  advanceClock({ days: 15 });
  await runTasks("night");
  assert.equal(await db.value("SELECT state FROM ticket WHERE code = ?", code), "in_progress");
  await team.signIn();
  assert.equal((await team("GET", "/admin/inbox")).body.items[0].urgency, "now");
  assert.equal(await stateOf(server, one.code), "hidden");
});

/** Zuerst geht es nach 24 Stunden vorläufig zu, dann verbirgt es ein Mensch, die Meldung schliesst, und die Person kann Einspruch erheben. */
async function hideForGood(kind) {
  const { server, person, team, one, spot } = await published();
  const { handle } = (await server.call("GET", `/public/documents/${one.code}`)).body.author;
  const [subject, path, against] =
    kind === "edition" ? [spot, `/admin/editions/${one.code}/1`, spot] : [`person:${handle}`, "/admin/people/p1", "person"];
  const { code } = await confirmed(server, subject);
  await wait(24);
  advanceClock({ minutes: 1 });
  await Promise.all([team.signIn(), person.signIn()]);
  const objection = report({ kind: "appeal", subject: against, body: "Der Name stimmt." });
  assert.equal((await person("POST", "/tickets", objection)).status, 409, "vorläufig ist noch kein Entscheid");
  const look = async () => (await team("GET", `/admin/tickets/${code}`)).body.details;
  const { target, seen } = await look();
  assert.equal(target.paused, true);
  assert.equal((await team("POST", path, { decision: "hide", rule: "taeuschung", reason: "Ein Satz." })).status, 204);
  const after = (await look()).target;
  assert.deepEqual([after.state, after.paused, after.rule, after.reason], ["hidden", false, "taeuschung", "Ein Satz."]);
  const closed = { do: "close", result: "hidden", message: "Wir haben es verborgen.", seen };
  assert.equal((await team("POST", `/admin/tickets/${code}`, closed)).status, 200);
  const { status, body } = await person("POST", "/tickets", objection);
  assert.equal(status, 201);
  assert.equal(await db.value("SELECT not_by FROM ticket WHERE code = ?", body.code), "team");
}
test("was vorläufig zu ist, kann ein Mensch endgültig verbergen, mit Regel und Einspruch: ein Vorschlag", () => hideForGood("edition"));
test("was vorläufig zu ist, kann ein Mensch endgültig verbergen, mit Regel und Einspruch: ein Profil", () => hideForGood("person"));

/** Eine erschienene eigene Grafik. Ihre Zahlen legt sonst der Browser des Teams ab. */
async function publishedChart() {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const id = "grafik-beispiel-00000001";
  const { code } = (await person("POST", "/documents", { id, kind: "chart", title: "Reicht das Geld?", draft: FUND })).body;
  const { revision } = (await person("GET", `/documents/${id}`)).body;
  const [consent, license] = [{ text_version: "2027-01" }, "CC-BY-4.0"];
  const sent = await person("POST", `/documents/${id}/editions`, { revision, summary: "Kurz gesagt.", on_behalf: false, consent, license });
  assert.equal(sent.status, 201, sent.text);
  const row = await db.one("SELECT e.content, e.summary FROM edition e JOIN document d ON d.id = e.document_id WHERE d.code = ?", code);
  const model = server.model("chart");
  const series = { s1: { x: [2025], y: [13.6], label: "Fonds", unit: "Monate", sources: ["Beispiel."], as_of: "3.12.2026" } };
  const saved = await team("PUT", `/admin/results/${code}/1`, {
    model_fingerprint: model.fingerprint,
    basis: await basisOf(inputOf("chart", JSON.parse(row.content), row.summary)),
    calibration: NUMBERS,
    card: null,
    result: { model, series, computed_at: "2027-03-01T10:00:00.000Z" },
  });
  assert.equal(saved.status, 204, saved.text);
  advanceClock({ minutes: 1 });
  assert.equal((await team("POST", `/admin/editions/${code}/1`, { decision: "approve" })).status, 204);
  advanceClock({ minutes: 1 });
  return { server, team, code };
}
for (const name of ["grafik", "vorschlag"])
  test(`eine Grafik ist geschützt wie ein Vorschlag, auch wenn die Seite sie «${name}» nennt`, async () => {
    const { server, team, code } = await publishedChart();
    const ticket = await confirmed(server, `${name}:${code}/1`);
    const { details } = (await team("GET", `/admin/tickets/${ticket.code}`)).body;
    assert.deepEqual([details.subject, details.target.kind, details.target.state], [`grafik:${code}/1`, "edition", "public"]);
    assert.equal(details.evidence.title, "Reicht das Geld?");
    await wait(24);
    assert.equal(await stateOf(server, code), "hidden");
  });

// Wann der geheime Link zugeht, und wann es wieder einen gibt. Jeder Fall prüft, was jemand ohne Konto mit dem Link noch bekommt.

import assert from "node:assert/strict";
import { test } from "node:test";
import { decideEdition } from "../../src/oeffentlich/fassungen.js";
import { exportFor } from "../../src/oeffentlich/index.js";
import { isLinkOpen, sharedDocument } from "../../src/oeffentlich/link.js";
import { clock, db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { FUND } from "../grafiken/zahlen.js";
import { approve, contentOf, propose, start } from "./hilfe.js";

const TEAM = { id: "team" };
const RULE = { rule: "respekt" };
const FREE = { state: "off", named: true, rule: null, reason: null };
const change = (one, text = "Ganz andere Worte.") =>
  one.edit((now) => {
    now.draft.turning_point = text;
  });

/** Ein Vorschlag mit offenem Link. `shown` sagt, was hinter einem Link steht: der Status und der Name. */
async function shared() {
  const server = await start({ stage: 2 });
  const [person, team] = [await server.member("p1"), await server.team()];
  const one = await propose(person);
  const open = async () => {
    const { status, body } = await one.share({ on: true });
    assert.equal(status, 200);
    return body.share_token;
  };
  const shown = async (token) => {
    const { status, body } = await server.call("POST", "/public/shared", { token });
    return status === 200 ? body.author.name : status;
  };
  const publish = async () => {
    await one.submit();
    await approve(server, team, one.code, 1);
  };
  return { server, person, team, one, open, shown, publish, link: async () => (await one.read()).link };
}
const NAME = "Beispielperson p1";

test("nach dem Zurückziehen ist der Link sofort zu, und die Person erstellt selbst einen neuen", async () => {
  const { one, open, shown, publish, link } = await shared();
  await publish();
  const token = await open();
  assert.equal(await shown(token), NAME);
  assert.equal((await one.withdraw(1)).status, 200);
  assert.equal(await shown(token), 404);
  assert.deepEqual(await link(), FREE);
  const next = await open();
  assert.notEqual(next, token);
  assert.deepEqual([await shown(next), await shown(token)], [NAME, 404]);
});

test("eine wartende Fassung zurücknehmen oder ersetzen schliesst den Link nicht", async () => {
  const { one, open, shown } = await shared();
  const token = await open();
  await one.submit();
  await one.withdraw(1);
  await change(one);
  await one.submit();
  await change(one, "Nochmals anders.");
  await one.submit();
  assert.equal(await shown(token), NAME);
});

test("nach dem Widerruf ist der Link sofort zu, und ein neuer zeigt keinen Namen, bis die Person wieder einwilligt", async () => {
  const { server, person, one, open, shown, publish, link } = await shared();
  await publish();
  const token = await open();
  await person.signIn();
  const { status, text } = await person("DELETE", `/consents/publish?document=${one.id}`);
  assert.equal(status, 204, text);
  assert.equal(await shown(token), 404);
  assert.deepEqual(await link(), { ...FREE, named: false });
  const next = await open();
  const { body } = await server.call("POST", "/public/shared", { token: next });
  assert.deepEqual(body.author, { name: "", handle: "", headline: "", speaks_for: "", verification: "", verified_until: null });
  assert.equal(body.interests, null);
  assert.ok(!JSON.stringify(body).includes(NAME));
  await one.submit();
  assert.equal(await shown(next), NAME);
  assert.equal((await link()).named, true);
});

test("gesperrtes Konto, Papierkorb und abgelaufene Bestätigung: sofort zu, nicht erst in der Nacht", async () => {
  const { person, one, open, shown } = await shared();
  const token = await open();
  await db.run("UPDATE member SET status = 'blocked' WHERE id = 'p1'");
  assert.equal(await shown(token), 404);
  await db.run("UPDATE member SET status = 'active' WHERE id = 'p1'");
  await db.run("UPDATE verification SET expires_at = ? WHERE member_id = 'p1'", clock.plus({ minutes: 1 }));
  assert.equal(await shown(token), NAME);
  advanceClock({ minutes: 1 });
  assert.equal(await shown(token), 404);
  await db.run("UPDATE verification SET expires_at = ? WHERE member_id = 'p1'", clock.plus({ days: 30 }));
  assert.equal(await shown(token), NAME);
  await person("DELETE", `/documents/${one.id}`);
  assert.equal(await shown(token), 404);
});

for (const decision of ["reject", "hide"])
  test(`${decision}: Der Link geht zu, und für diesen Stand gibt es keinen neuen, auch nicht über eine Kopie oder durch Zurückändern`, async () => {
    const { person, one, open, shown, publish, link } = await shared();
    if (decision === "hide") await publish();
    else await one.submit();
    const token = await open();
    advanceClock({ minutes: 1 });
    await decideEdition(one.code, 1, { decision, ...RULE }, TEAM);
    assert.equal(await shown(token), 404);
    const barred = { state: "barred", named: true, rule: "respekt", reason: null };
    assert.deepEqual(await link(), barred);
    assert.equal((await one.share({ on: true })).status, 403);
    assert.equal((await one.read()).share_token, null);
    // Ein Komma oder ein Abstand mehr ist kein neuer Text
    const { turning_point: before } = contentOf();
    await change(one, `${before} ,`);
    assert.deepEqual(await link(), barred);
    const copy = await propose(person);
    assert.equal((await copy.share({ on: true })).status, 403, "eine Kopie in einem neuen Dokument");
    // Geändert darf er wieder einen haben. Ändert die Person zurück, zeigt derselbe Link nichts
    await change(one);
    assert.deepEqual((await link()).state, "off");
    const next = await open();
    assert.equal(await shown(next), NAME);
    await change(one, before);
    assert.equal(await shown(next), 404);
    assert.deepEqual(await link(), barred);
    assert.equal(await isLinkOpen(one.code), false);
    assert.equal((await one.share({ on: false })).status, 200, "abschalten geht immer");
  });

test("hat die Person den Entwurf vor dem Entscheid geändert, muss sie ihn danach nochmals ändern", async () => {
  const { one, open, link } = await shared();
  await one.submit();
  await change(one, "Schon weiter, aber noch ohne die Regel zu kennen.");
  await decideEdition(one.code, 1, { decision: "reject", ...RULE }, TEAM);
  assert.equal((await link()).state, "barred");
  await change(one);
  await open();
});

test("der gesperrte Stand bleibt gesperrt, auch wenn die Person danach alle Fassungen löscht", async () => {
  const { person, one, publish } = await shared();
  await publish();
  advanceClock({ minutes: 1 });
  await decideEdition(one.code, 1, { decision: "hide", ...RULE }, TEAM);
  await person.signIn();
  assert.equal((await person("DELETE", `/consents/publish?document=${one.id}`)).status, 204);
  assert.equal(await db.value("SELECT count(*) FROM edition"), 0);
  assert.equal((await one.share({ on: true })).status, 403);
});

test("aus einem anderen Grund abgelehnt, bleibt der Link offen", async () => {
  const { one, open, shown, link } = await shared();
  await one.submit();
  const token = await open();
  await decideEdition(one.code, 1, { decision: "reject", rule: "unvollstaendig" }, TEAM);
  assert.equal(await shown(token), NAME);
  assert.equal((await link()).state, "open");
});

test("vorläufig verborgen zeigt der Link nichts und geht danach von selbst wieder. Nach einem Entscheid ist er weg", async () => {
  const { one, open, shown, publish, link } = await shared();
  await publish();
  const token = await open();
  await decideEdition(one.code, 1, { decision: "hide", ...RULE }, "system");
  assert.equal(await shown(token), 404);
  await change(one);
  assert.equal(await shown(token), 404, "auch geändert nicht");
  assert.equal((await link()).state, "paused");
  advanceClock({ minutes: 1 });
  await decideEdition(one.code, 1, { decision: "show" }, TEAM);
  assert.equal(await shown(token), NAME);
  advanceClock({ minutes: 1 });
  await decideEdition(one.code, 1, { decision: "hide", ...RULE }, "system");
  advanceClock({ minutes: 1 });
  await decideEdition(one.code, 1, { decision: "hide", ...RULE }, TEAM);
  assert.equal((await one.read()).share_token, null);
  assert.equal((await link()).state, "barred");
  await change(one, "Ein dritter Text.");
  assert.equal(await shown(await open()), NAME);
});

test("zeigt das Team Verborgenes wieder oder gibt es denselben Text doch frei, darf es wieder einen Link geben", async () => {
  const { server, team, one, open, publish, link } = await shared();
  await publish();
  advanceClock({ minutes: 1 });
  await decideEdition(one.code, 1, { decision: "hide", ...RULE }, TEAM);
  advanceClock({ minutes: 1 });
  await decideEdition(one.code, 1, { decision: "show" }, TEAM);
  assert.deepEqual(await link(), FREE);
  await one.edit((now) => {
    now.title = "Zweiter Titel";
  });
  await one.submit();
  await decideEdition(one.code, 2, { decision: "reject", ...RULE }, TEAM);
  assert.equal((await link()).state, "barred");
  await one.submit(); // nach einem Einspruch nochmals dasselbe
  await approve(server, team, one.code, 3);
  assert.deepEqual(await link(), FREE);
  await open();
});

test("«Meine Daten» nennt jeden Stand, für den das Team den Link geschlossen hat, und ein Link gehört nur zu seinem Code", async () => {
  const { one, open } = await shared();
  const token = await open();
  assert.equal(await sharedDocument(one.code, token), one.id);
  assert.equal(await sharedDocument("K7M2QX", token), null);
  assert.equal(await isLinkOpen(one.code), true);
  await one.submit();
  await decideEdition(one.code, 1, { decision: "reject", ...RULE }, TEAM);
  assert.equal(await sharedDocument(one.code, token), null);
  assert.deepEqual((await exportFor("p1")).closed_links, [{ code: one.code, because: "rejected", rule: "respekt", reason: null, at: clock.now() }]);
  assert.deepEqual((await exportFor("p2")).closed_links, []);
});

test("für Grafiken und Vorträge gilt dasselbe, und eine Notiz macht aus einem gesperrten Vortrag keinen neuen", async () => {
  const server = await start({ stage: 3 });
  const person = await server.member("p1");
  await server.team();
  const slides = (notes, title = "Anfang") => ({ format: 1, slides: [{ id: "f1", layout: "title", title, text: "", notes }] });
  for (const [kind, first, same, other] of [
    ["deck", slides("eins"), slides("zwei"), slides("eins", "Neuer Anfang")],
    ["chart", FUND, FUND, { ...FUND, title: "Ein neuer Titel" }],
  ]) {
    const id = `${kind}-beispiel-000000001`;
    const made = await person("POST", "/documents", { id, kind, title: "Ein Beispiel", draft: first });
    assert.equal(made.status, 201, made.text);
    const share = () => person("PUT", `/documents/${id}/share`, { on: true });
    const revision = async () => (await person("GET", `/documents/${id}`)).body.revision;
    const save = async (draft) => {
      const saved = await person("PUT", `/documents/${id}`, { title: "Ein Beispiel", draft, revision: await revision() });
      assert.equal(saved.status, 200, saved.text);
    };
    const token = (await share()).body.share_token;
    const wanted = { summary: "Kurz gesagt.", on_behalf: false, consent: { text_version: "2027-01" }, license: "CC-BY-4.0" };
    const sent = await person("POST", `/documents/${id}/editions`, { revision: await revision(), ...wanted });
    assert.equal(sent.status, 201, sent.text);
    await decideEdition(made.body.code, 1, { decision: "reject", ...RULE }, TEAM);
    assert.equal((await server.call("POST", "/public/shared", { token })).status, 404, kind);
    await save(same);
    assert.equal((await share()).status, 403, kind);
    await save(other);
    assert.equal((await share()).status, 200, kind);
  }
});

// Eine Fassung in der Verwaltung: lesen, ablehnen, verbergen, wieder zeigen. Das Nachrechnen und Freigeben selbst prüft tests/vorschlaege/freigabe.test.js.

import assert from "node:assert/strict";
import { test } from "node:test";
import { openPage, preview, refuse } from "../hilfe/seite.js";

const { call } = await import("../../../web/static/js/plattform/api.js");
const { MODEL, PROPOSALS } = await import("../../../web/static/js/plattform/beispiele.js");

const LATER = { freshUntil: "2999-01-01T00:00:00.000Z" };
const NUMBERS = [90.5];
const LEVER = { range: [0, 100], unit: "Jahre", measure: true, today: 65 };
const FILES = {
  "recht/huerden": {},
  "recht/eichung": { cases: [{ scenario: "base", values: {} }], numbers: NUMBERS },
  "recht/regler": {
    levers: Object.fromEntries(
      PROPOSALS.flatMap(({ content }) => Object.keys(content.settings.values)).map((id) => [id, { ...LEVER, label: `Regler ${id}` }]),
    ),
    assumptions: {},
  },
  unsicher: { assumptions: [] },
  stand: { bytecode: true },
  seite: { repo_url: "https://github.com/beispiel/modell", quellcode_oeffentlich: true },
  "plattform/modell": MODEL,
};
let calculations = 0;
globalThis.Worker = class extends EventTarget {
  terminate() {}
  postMessage({ type, id, call: name }) {
    if (type === "start") return setImmediate(() => this.onmessage({ data: { type: "bereit" } }));
    if (name !== "calibration_json") calculations += 1;
    const { card, result } = PROPOSALS[0];
    const answer = name === "calibration_json" ? { ok: true, numbers: NUMBERS } : { ok: true, steps: 1, card, result };
    setImmediate(() => this.onmessage({ data: { type: "zusatz", id, answer } }));
  }
};
const admin = (hash) => openPage("verwaltung", { who: "beispiel-team", stage: 2, fresh: true, files: FILES, hash });
const logged = async (action) => (await call("GET", "/admin/log")).items.find((entry) => entry.action === action);
const stateOf = async (code) => (await call("GET", `/public/documents/${code}`)).state;

/** Eine Person reicht etwas ein, das auf das Team wartet. */
async function submitted() {
  await admin("#schalter");
  preview.be("beispiel-g", LATER);
  const { id } = (await call("GET", "/documents")).items.find(({ code }) => code === "Q5KB9T");
  const { title, draft, revision } = await call("GET", `/documents/${id}`);
  const saved = await call("PUT", `/documents/${id}`, { title: `${title} neu`, draft, revision });
  const { number } = await call("POST", `/documents/${id}/editions`, {
    revision: saved.revision,
    summary: "Kurz gesagt.",
    change_note: "",
    on_behalf: false,
    consent: { text_version: "2027-01" },
    license: "CC-BY-4.0",
  });
  preview.be("beispiel-team", LATER);
  return `Q5KB9T/${number}`;
}
const open = (key) => openPage("verwaltung", { who: "beispiel-team", stage: 2, files: FILES, hash: `#eingang/${key}`, keep: true });

test("eine neue Fassung steht im Eingang, mit Person, Prüfungen und Nachrechnen, und lässt sich mit einer Regel ablehnen", async () => {
  const ref = await submitted();
  const page = await open(`edition/${ref}`);
  await page.see("Eingereicht von");
  await page.see("Person bestätigt");
  await page.see("Nachgerechnet");
  await page.see("Zahlen ablegen und freigeben");
  await page.press("Ablehnen");
  await page.see("Gegen welche Regel verstösst es?");
  await page.press("Ablehnen");
  await page.see("Passt keine, bleibt es stehen.");
  page.fieldOf("Täuschung").click();
  await page.press("Ablehnen");
  await page.see("Bitte schreiben Sie der Person, worum es geht.");
  await page.fill("Satz an die Person", "Die Zahl auf Zeile drei stammt nicht von uns.");
  await page.press("Ablehnen");
  await page.says("Abgelehnt:");
  const { object, reason } = await logged("edition.reject");
  assert.deepEqual({ object, reason }, { object: `vorschlag:${ref}`, reason: "taeuschung" });
  assert.equal((await call("GET", `/admin/editions/${ref}`)).details.state, "rejected");
});

test("Erschienenes verbergen und wieder zeigen, ohne dass es im Eingang liegt", async () => {
  await admin("#schalter");
  const page = await open("edition/K7M2QX/2");
  await page.see("öffentlich");
  page.hides("Gelesen, in Ordnung");
  await page.press("Verbergen");
  await page.see("Alle erschienenen Fassungen und der geheime Link sind sofort zu.");
  page.fieldOf("Verstoss gegen das Gesetz").click();
  await page.fill("Satz an die Person", "Ein Satz.");
  await page.press("Verbergen");
  await page.says("Verborgen:");
  assert.equal(await stateOf("K7M2QX"), "hidden");
  const again = await open("edition/K7M2QX/2");
  await again.see("verborgen");
  await again.press("Wieder zeigen");
  await again.says("Wieder sichtbar:");
  assert.equal(await stateOf("K7M2QX"), "public");
});

test("war jemand schneller, sagt es die Seite, und nichts geschieht doppelt", async (t) => {
  await admin("#schalter");
  const page = await open("edition/K7M2QX/2");
  await page.press("Verbergen");
  page.fieldOf("Verstoss gegen das Gesetz").click();
  await page.fill("Satz an die Person", "Ein Satz.");
  refuse(t, "decideEdition", "conflict");
  await page.press("Verbergen");
  await page.see("Darüber ist inzwischen entschieden");
  assert.equal(page.fieldOf("Satz an die Person").value, "Ein Satz.", "der Text bleibt");
  assert.equal(await stateOf("K7M2QX"), "public");
});

test("eine Fassung, die es nicht gibt, ist kein leerer Bildschirm", async () => {
  await admin("#schalter");
  const page = await open("edition/K7M2QX/99");
  await page.see("Diese Fassung gibt es nicht mehr.");
});

test("wer den nächsten Fall öffnet, hört auf zu rechnen", async () => {
  const ref = await submitted();
  const page = await open(`edition/${ref}`);
  await page.see("Zahlen ablegen und freigeben");
  const before = calculations;
  assert.ok(before > 0);
  location.hash = "#eingang/edition/K7M2QX/2";
  await page.see("K7M2QX, Fassung 2");
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(calculations, before, "Erschienenes rechnet niemand ungefragt nach");
});

test("eine Stellungnahme steht unter dem Vorschlag, und ein leeres Feld nimmt sie weg", async () => {
  await admin("#schalter");
  const page = await open("edition/K7M2QX/2");
  await page.press("Stellungnahme");
  await page.press("Veröffentlichen");
  await page.see("Bitte fügen Sie den Text ein.");
  await page.fill("Text der Stellungnahme, höchstens 600 Zeichen", "Wir haben das nie so gesagt.");
  await page.press("Veröffentlichen");
  await page.see("Bitte schreiben Sie, von wem die Stellungnahme ist.");
  await page.fill("Von wem?", "Beispiel-Verband");
  await page.press("Veröffentlichen");
  await page.says("Stellungnahme veröffentlicht:");
  const given = async () => (await call("GET", "/public/documents/K7M2QX")).statement;
  assert.deepEqual(await given(), { text: "Wir haben das nie so gesagt.", by: "Beispiel-Verband" });
  const again = await open("edition/K7M2QX/2");
  await again.press("Stellungnahme");
  await again.see("verschwindet die Stellungnahme.");
  assert.equal(again.fieldOf("Von wem?").value, "Beispiel-Verband");
  await again.fill("Text der Stellungnahme, höchstens 600 Zeichen", "");
  await again.press("Veröffentlichen");
  await again.says("Stellungnahme entfernt:");
  assert.equal(await given(), null);
});

test("auch ohne Meldung findet das Team einen Vorschlag, und Verborgenes über das Protokoll", async () => {
  const page = await admin("#finden");
  await page.fill("Name einer Person oder Kennung einer Meldung", "k7m2qx");
  await page.press("Suchen");
  await page.see("K7M2QX, Fassung 2");
  await call("POST", "/admin/editions/K7M2QX/2", { decision: "hide", rule: "respekt", reason: "Ein Satz." });
  const again = await openPage("verwaltung", { who: "beispiel-team", stage: 2, files: FILES, hash: "#finden", keep: true });
  await again.fill("Name einer Person oder Kennung einer Meldung", "K7M2QX");
  await again.press("Suchen");
  await again.see("Dieser Vorschlag ist verborgen.");
  const log = await openPage("verwaltung", { who: "beispiel-team", stage: 2, files: FILES, hash: "#protokoll", keep: true });
  await log.see("K7M2QX");
  assert.ok(document.querySelector('main a[href="#eingang/edition/K7M2QX/2"]') !== null);
});

test("ein Profil verbergen und wieder zeigen, ohne dass jemand gemeldet hat", async () => {
  const page = await admin("#finden/beispiel-g");
  await page.press("Profil verbergen");
  await page.see("Gegen welche Regel verstösst es?");
  page.fieldOf("Werbung").click();
  await page.fill("Satz an die Person", "Bitte ohne Werbung für das Buch.");
  await page.press("Profil verbergen");
  await page.see("Profil verborgen");
  assert.equal((await call("GET", "/admin/people/beispiel-g")).details.hidden, true);
  await page.press("Profil wieder zeigen");
  await page.see("Von selbst steht dort «nochmals geprüft, keine Regel verletzt»");
  await page.press("Profil wieder zeigen");
  await page.says("Gemacht.");
  assert.equal((await logged("account.show")).reason, "nochmals geprüft, keine Regel verletzt", "niemand muss etwas tippen");
  assert.equal((await call("GET", "/admin/people/beispiel-g")).details.hidden, false);
});

test("freigeben schreibt von selbst einen Grund ins Protokoll, und ein eigener ersetzt ihn", async () => {
  for (const [own, expected] of [
    ["", "Zahlen nachgerechnet, keine Regel verletzt"],
    ["Quelle am Telefon geklärt.", "Quelle am Telefon geklärt."],
  ]) {
    const ref = await submitted();
    const page = await open(`edition/${ref}`);
    await page.see("Zahlen ablegen und freigeben");
    await page.see("Von selbst steht dort: «Zahlen nachgerechnet, keine Regel verletzt».");
    if (own) {
      await page.press("Grund fürs Protokoll");
      await page.fill("Eigener Grund, freiwillig", own);
    }
    await page.press("Zahlen ablegen und freigeben");
    await page.says("Freigegeben");
    const entry = (await call("GET", "/admin/log")).items.find(({ action, object }) => action === "edition.approve" && object.endsWith(ref));
    assert.equal(entry.reason, expected);
  }
});

test("eine Fassung wieder zeigen: Der feste Grund steht da, und ein eigener ersetzt ihn", async () => {
  await admin("#schalter");
  await call("POST", "/admin/editions/K7M2QX/2", { decision: "hide", rule: "respekt", reason: "Ein Satz." });
  const page = await open("edition/K7M2QX/2");
  await page.see("Von selbst steht dort «nochmals geprüft, keine Regel verletzt», nach einem Einspruch die Nummer des Falls.");
  await page.press("Grund fürs Protokoll");
  await page.fill("Eigener Grund, freiwillig", "Die Stelle ist geändert.");
  await page.press("Wieder zeigen");
  await page.says("Wieder sichtbar:");
  assert.equal((await logged("edition.show")).reason, "Die Stelle ist geändert.");
});

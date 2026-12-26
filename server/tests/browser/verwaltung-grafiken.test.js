// Eigene Grafiken und Vorträge in der Verwaltung: Der Fall zeigt das Bild einmal, rechnet nach und gibt frei. Ist schon entschieden, bleibt das Bild ohne den
// Knopf. Wie das Rechnen und Zeichnen selbst geht, prüft tests/grafiken/freigabe.test.js.

import assert from "node:assert/strict";
import { test } from "node:test";
import { FILES as FACTS, FUND } from "../grafiken/zahlen.js";
import { openPage, preview, until } from "../hilfe/seite.js";

const { call, newId } = await import("../../../web/static/js/plattform/api.js");
const { MODEL } = await import("../../../web/static/js/plattform/beispiele.js");

const LATER = { freshUntil: "2999-01-01T00:00:00.000Z" };
const NUMBERS = [90.5];
const FILES = {
  ...FACTS,
  "plattform/modell": MODEL,
  "recht/huerden": {},
  "recht/eichung": { cases: [{ scenario: "base", values: {} }], numbers: NUMBERS },
  "recht/regler": { levers: {}, assumptions: {} },
  unsicher: { assumptions: [] },
  seite: { repo_url: "https://github.com/beispiel/modell", quellcode_oeffentlich: true },
};
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.Worker = class extends EventTarget {
  terminate() {}
  postMessage({ type, id }) {
    const data = type === "start" ? { type: "bereit" } : { type: "zusatz", id, answer: { ok: true, numbers: NUMBERS } };
    setImmediate(() => this.onmessage({ data }));
  }
};
const DRAFT = {
  chart: FUND,
  deck: {
    format: 1,
    slides: [
      { id: "f1", layout: "title", title: "Anfang", text: "Guten Tag.", notes: "" },
      { id: "f2", layout: "chart", title: "Fonds", chart: FUND, notes: "" },
    ],
  },
};
const PICTURE = { chart: ".gf-plot svg", deck: ".gd-pages svg" };
const open = (hash) => openPage("verwaltung", { who: "beispiel-team", stage: 3, files: FILES, hash, keep: true });
const stateOf = async (code) => (await call("GET", `/public/documents/${code}`)).state;
const count = (selector) => document.querySelectorAll(selector).length;

/** Eine Person reicht eine Grafik oder einen Vortrag ein, danach öffnet das Team den Fall. */
async function openCase(kind) {
  await openPage("verwaltung", { who: "beispiel-team", stage: 3, fresh: true, files: FILES, hash: "#schalter" });
  preview.be("beispiel-g", LATER);
  const id = newId();
  const { code } = await call("POST", "/documents", { id, kind, title: "Reicht das Geld?", draft: DRAFT[kind] });
  const { revision } = await call("GET", `/documents/${id}`);
  const more = { on_behalf: false, consent: { text_version: "2027-01" }, license: "CC-BY-4.0" };
  await call("POST", `/documents/${id}/editions`, { revision, summary: "Kurz gesagt.", ...more });
  preview.be("beispiel-team", LATER);
  return { page: await open(`#eingang/edition/${code}/1`), code };
}

/** Gibt frei und wartet, bis die Verwaltung beim nächsten Fall ist. Sonst verstellte sie der nächsten Seite die Adresse. */
async function approve(page, code) {
  await page.see("Zahlen ablegen und freigeben");
  await page.press("Zahlen ablegen und freigeben");
  await page.says("Freigegeben");
  await until(() => !location.hash.includes(code), "Der nächste Fall öffnet sich nicht");
}

for (const kind of ["chart", "deck"])
  test(`${kind}: Das Bild steht einmal da, und freigeben geht erst danach`, async () => {
    const { page, code } = await openCase(kind);
    await page.see("Zahlen ablegen und freigeben");
    assert.equal(count(PICTURE[kind]), { chart: 1, deck: 2 }[kind]);
    page.hides("liess sich hier nicht zeigen");
    await approve(page, code);
    assert.equal(await stateOf(code), "public");
  });

test("ist schon entschieden, bleibt das Bild, und der Knopf zum Freigeben ist weg", async () => {
  const { page, code } = await openCase("chart");
  await approve(page, code);
  for (const [decision, sentence] of [
    [null, "Verbergen"],
    ["hide", "Wieder zeigen"],
  ]) {
    if (decision) await call("POST", `/admin/editions/${code}/1`, { decision, rule: "taeuschung", reason: "Ein Satz." });
    const again = await open(`#eingang/edition/${code}/1`);
    await again.see(sentence);
    await until(() => count(PICTURE.chart) === 1, "Das Bild fehlt");
    assert.equal(count(".v-computed"), 0);
    again.hides("Zahlen ablegen und freigeben");
  }
});

test("meldet jemand in einer Grafik eine falsche Zahl, rechnet das Team sie im Fall nach", async () => {
  const { page, code } = await openCase("chart");
  await approve(page, code);
  // Die Seite der Grafik nennt die Stelle «vorschlag:…». Es zählt die Kennung
  const body = { client_key: newId(), kind: "wrong_number", subject: `vorschlag:${code}/1`, body: "Die Zahl für 2040 stimmt nicht.", context: {} };
  const ticket = await call("POST", "/tickets", body);
  const desk = await open(`#eingang/${ticket.code}`);
  await desk.see("Zahlen dieser Fassung nachrechnen");
  assert.equal((await call("GET", `/admin/tickets/${ticket.code}`)).details.subject, `grafik:${code}/1`);
  const box = [...document.querySelectorAll("details")].find((one) => one.textContent.includes("Zahlen dieser Fassung nachrechnen"));
  box.open = true;
  box.dispatchEvent(new Event("toggle"));
  await until(() => box.querySelector(".v-computed button"), "Das Nachrechnen öffnet sich nicht");
  box.querySelector(".v-computed button").click();
  await until(() => box.querySelector(PICTURE.chart), "Das Bild fehlt");
  await desk.see("Es kommen dieselben Zahlen heraus wie abgelegt.");
});

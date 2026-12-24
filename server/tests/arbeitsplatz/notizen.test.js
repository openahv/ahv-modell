// Private Notizen am Arbeitsplatz, im nachgebauten Browser und mit echten Klicks: ein Blatt entsteht beim Schreiben, hängt an seinem Ort, findet ihn wieder
// und sagt, was sich dort geändert hat.

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { openPage, preview, textsOf } from "../hilfe/seite.js";

const modules = "../../../web/static/js/plattform/";
const { PACE } = await import(`${modules}arbeitsplatz/speichern.js`);
const { call, callAll } = await import(`${modules}api.js`);
Object.assign(PACE, { device: 5, account: 30, foreign: 30, retry: [40, 40, 40, 40] });
const T = textsOf("arbeitsplatz");
const N = textsOf("notizen");

// Auf einem breiten Bildschirm steht die Spalte neben der Arbeit, auf einem schmalen liegt sie darüber.
let isWide = true;
globalThis.matchMedia = (query) => ({ matches: query === "(min-width: 62rem)" && isWide, addEventListener: () => {} });

let onHash = () => {};
const goTo = (hash) => {
  history.replaceState(null, "", hash === "#" ? location.pathname : hash);
  onHash();
};
const listen = globalThis.addEventListener;
globalThis.addEventListener = (name, run, ...more) => {
  if (name === "hashchange") onHash = run;
  else listen(name, run, ...more);
};
location.assign = goTo;
globalThis.DOMParser ??= window.DOMParser;
const opened = [];
window.open = (address) => opened.push(address);

const START = `<main><h1>Start</h1><h2 id="erster">Erster</h2><p>Ohne Reform ist das Geld im AHV-Fonds <b>2045</b> aufgebraucht. Danach fehlt es.</p>
  <h2 id="zweiter">Zweiter</h2><p>Etwas ganz anderes.</p></main>`;
const SEARCH = {
  kinds: {},
  words: {},
  entries: [
    { a: "seite", t: "Start: Erster", u: "index.html#erster", s: "", k: "" },
    { a: "quelle", t: "Finanzperspektiven", u: "annahmen.html#q-bsv_fp", s: "", k: "" },
    { a: "entscheid", t: "C-1.4 Wirkung", u: "entscheide/C-1-erwerb.html#c-1-4", s: "", k: "" },
    { a: "annahme", t: "Referenzalter Männer", u: "annahmen.html#p-reference_age_men", s: "", k: "" },
  ],
};
const MODEL = { version: "2.0.0", commit: "0".repeat(40), data_as_of: "2025-12-31" };
const readTexts = globalThis.fetch;
globalThis.fetch = async (address) => {
  const path = String(address);
  if (path.endsWith("/plattform/modell.json")) return Response.json(MODEL);
  if (path.endsWith("/plattform/anker.json")) return Response.json({ "quelle:alt": "quelle:bsv_fp", "quelle:weg": null });
  if (path.endsWith("/daten/suche.json")) return Response.json(SEARCH);
  if (path.endsWith("/index.html")) return new Response(START, { headers: { "content-type": "text/html" } });
  return readTexts(address);
};

const until = async (check, what) => {
  for (let count = 0; count < 500; count += 1) {
    const found = await check();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return assert.fail(what);
};
const G = "dokument-q5kb9t-beispiel";
let page = null;
async function open() {
  for (const key of Object.keys(sessionStorage)) if (key.startsWith("openahv.vorschau.geraet.")) sessionStorage.removeItem(key);
  page = await openPage("arbeitsplatz", { who: "beispiel-g", hash: `#${G}` });
  await until(() => document.querySelector(".r-objection .r-note"), "Der Vorschlag öffnet sich nicht");
}
afterEach(async () => {
  preview.break("");
  isWide = true;
  goTo("#");
  await until(() => document.querySelector(".a-head") === null, "Der Vorschlag bleibt offen");
});

const column = () => document.querySelector(".a-column:not([hidden])") ?? document.querySelector(".p-panel");
const papers = () => [...column().querySelectorAll(".n-list .n-text")].map((node) => node.textContent);
const fresh = () => [...column().querySelectorAll("[data-key]")].find((node) => node.dataset.key === "+");
const paperWith = (text) => [...column().querySelectorAll(".n-paper")].find((node) => node.textContent.includes(text));
const press = (node, label) => [...node.querySelectorAll("button")].find((one) => one.textContent === label).click();
const mark = (spot) => document.querySelector(`[data-do="note ${spot}"]`);
const inAccount = () => callAll("/notes");
function type(node, text) {
  node.focus();
  node.append(document.createTextNode(text));
  node.dispatchEvent(new Event("input", { bubbles: true }));
}
const pause = () => new Promise((resolve) => setImmediate(resolve));

test("eine Notiz zu einem Einwand: Sie entsteht beim Schreiben, die Marke wird gelb, und nach dem Neuladen ist sie noch da", async () => {
  await open();
  const spot = document.querySelector(".r-objection").dataset.spot;
  assert.equal(mark(spot).classList.contains("r-has-note"), false);
  mark(spot).click();
  assert.ok(document.activeElement === fresh(), "der Fokus steht im leeren Blatt");
  type(fresh(), "N");
  await pause();
  assert.ok(
    document.activeElement.dataset.key !== "+" && document.activeElement.textContent === "N",
    "beim ersten Buchstaben bleibt die Schreibmarke",
  );
  type(document.activeElement, "achfragen");
  document.activeElement.blur();
  assert.equal(papers()[0], "Nachfragen");
  assert.equal(fresh().textContent, "", "darüber liegt wieder ein leeres Blatt");
  assert.ok(mark(spot).classList.contains("r-has-note"));
  await until(async () => (await inAccount()).some(({ body }) => body === "Nachfragen"), "Die Notiz kommt nie im Konto an");
  const note = (await inAccount()).find(({ body }) => body === "Nachfragen");
  assert.deepEqual([note.anchor, note.document, note.model.commit], [`baustein:${spot}`, G, MODEL.commit]);
  assert.ok(note.anchor_label.startsWith("Einwand: "));
});

test("löschen lässt sich zurücknehmen, mit der Meldung und mit Strg Z", async () => {
  await open();
  inHead("Notizen, 2 zu diesem Vorschlag").click();
  const text = "Mit 67 ginge es auch ohne Mehrwertsteuer. Nochmals prüfen.";
  press(paperWith(text), N["blatt.loeschen"]);
  assert.equal(paperWith(text), undefined);
  await page.says(N["blatt.geloescht"]);
  document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true, cancelable: true }));
  assert.ok(paperWith(text));
  await pause();
  press(paperWith(text), N["blatt.loeschen"]);
  await until(async () => !(await inAccount()).some(({ body }) => body === text), "Sie bleibt im Konto");
  document.querySelector(".p-toast button").click();
  await until(async () => (await inAccount()).some(({ body }) => body === text), "Sie kommt nicht zurück");
});

test("ein leeres Blatt hinterlässt nichts, und wer eine Notiz leer schreibt, löscht sie", async () => {
  await open();
  mark("goal").click();
  type(fresh(), "x");
  await pause();
  document.activeElement.replaceChildren();
  document.activeElement.dispatchEvent(new Event("input", { bubbles: true }));
  document.activeElement.blur();
  assert.equal(mark("goal").classList.contains("r-has-note"), false);
  const node = [...column().querySelectorAll("[data-key]")].find((one) => one.textContent.startsWith("Ohne Änderung ist hier"));
  node.focus();
  node.replaceChildren();
  node.dispatchEvent(new Event("input", { bubbles: true }));
  await pause();
  node.blur();
  assert.equal(papers().length, 1);
  document.querySelector(".p-toast button").click();
  const text = "Ohne Änderung ist hier das Geld aufgebraucht.";
  assert.ok(papers().includes(text), "der Text von vorhin ist wieder da");
  await until(() => document.querySelector(".a-saved").textContent === T["stand.gespeichert"], "Es ist nie gespeichert");
  assert.equal((await inAccount()).filter(({ body }) => body === text).length, 1);
});

test("der Ort fehlt oder heisst neu: Die Notiz bleibt und sagt es, und sie rutscht nirgends hin", async () => {
  preview.reset();
  await open();
  const note = (anchor, body, more = {}) =>
    call("PUT", `/notes/${crypto.randomUUID()}`, {
      anchor,
      anchor_label: body,
      body,
      model: { version: "1.0.0", commit: "1".repeat(40) },
      revision: 0,
      ...more,
    });
  await note("quelle:alt", "Umgezogene Quelle");
  await note("quelle:weg", "Verschwundene Quelle");
  await note("regler:gibt_es_nicht", "Verschwundener Regler");
  await note("baustein:g99999", "Weggelegter Einwand", { document: G });
  const quote = (text) => ({ anchor_detail: { quote: text, before: "", after: "" } });
  await note("text:index#erster", "Alter Satz", quote("Ohne Reform ist der AHV-Fonds 2049 leer."));
  await note("text:index#erster", "Gleicher Satz", quote("Ohne Reform ist das Geld im AHV-Fonds 2045 aufgebraucht."));
  await note("text:index#dritter", "Verschwundener Abschnitt", quote("Es war einmal."));
  goTo("#");
  await until(() => document.querySelector(".a-head") === null, "Der Vorschlag bleibt offen");
  await openPageAgain();
  (await until(() => inHead("Notizen, 3 zu diesem Vorschlag"), "Die Zahl im Kopf stimmt nicht")).click();
  press(column(), N["notizen.alle"].replace("{zahl}", "10"));
  const says = (body) => paperWith(body).querySelector(".n-news")?.textContent ?? "";
  await until(() => says("Alter Satz"), "Von der Änderung steht nichts da");
  assert.equal(says("Umgezogene Quelle"), "");
  assert.equal(says("Gleicher Satz"), "");
  for (const body of ["Verschwundene Quelle", "Verschwundener Regler", "Weggelegter Einwand", "Verschwundener Abschnitt"])
    assert.equal(says(body), N["seither.ort_weg"], body);
  assert.ok(says("Alter Satz").includes("Heute: «Ohne Reform ist das Geld im AHV-Fonds 2045 aufgebraucht.»"));
  press(paperWith("Alter Satz"), N["seither.passt"]);
  await until(() => says("Alter Satz") === "", "«Passt noch» ändert nichts");
  const saved = await until(async () => (await inAccount()).find(({ body, revision }) => body === "Alter Satz" && revision > 1), "Es kommt nicht an");
  assert.equal(saved.anchor_detail.quote, "Ohne Reform ist das Geld im AHV-Fonds 2045 aufgebraucht.");
});
async function openPageAgain() {
  page = await openPage("arbeitsplatz", { who: "beispiel-g", hash: `#${G}`, keep: true });
  await until(() => document.querySelector(".r-objection .r-note"), "Der Vorschlag öffnet sich nicht");
}

test("zum Ort springen: ein Teil dieses Vorschlags, ein anderer Vorschlag, eine Quelle", async () => {
  await open();
  mark("m1").click();
  type(fresh(), "Zum Schritt");
  document.activeElement.blur();
  await pause();
  inHead("Notizen").click();
  paperWith("Zum Schritt").querySelector(".n-place").click();
  assert.equal(document.activeElement.dataset.key, "m1.title");
  press(column(), N["notizen.alle"].replace("{zahl}", "4"));
  paperWith("Warum der Satz bei der Kürzung").querySelector(".n-place").click();
  assert.deepEqual(await until(() => opened.length && opened.splice(0), "Es öffnet sich nichts"), ["/entscheide/C-1-erwerb.html#c-1-4"]);
});
const inHead = (label) => [...document.querySelectorAll(".a-head button")].find((node) => (node.getAttribute("aria-label") ?? "").startsWith(label));

test("in die Begründung: Aus einer Notiz wird ein Einwand oder ein Grund, und sie selbst bleibt privat", async () => {
  await open();
  inHead("Notizen").click();
  const text = "Ohne Änderung ist hier das Geld aufgebraucht.";
  press(paperWith(text), N["blatt.begruendung"]);
  const dialog = () => document.querySelector("dialog[open]");
  [...dialog().querySelectorAll("button")].find((node) => node.textContent === T["stelle.objections"]).click();
  assert.ok(dialog() === null);
  assert.equal(document.activeElement.textContent, text);
  assert.ok(document.activeElement.closest(".r-objection"));
  assert.ok(paperWith(text), "die Notiz ist noch da");
  await pause();
  press(paperWith(text), N["blatt.begruendung"]);
  const [why] = [...dialog().querySelectorAll("button")].filter((node) => node.textContent.includes(T["stelle.why"]));
  why.click();
  const field = [...document.querySelectorAll("[data-key]")].find((node) => node.dataset.key === "m1.why");
  assert.ok(field.textContent.endsWith(`\n${text}`) && field.textContent.length > text.length + 10, "der bisherige Text bleibt davor");
});

test("auf dem Handy liegt die Liste über der Arbeit und macht Platz, sobald jemand zum Ort will", async () => {
  isWide = false;
  await open();
  mark("m1").click();
  assert.ok(document.querySelector(".p-panel") && document.querySelector(".a-column").hidden);
  type(fresh(), "Unterwegs notiert");
  document.activeElement.blur();
  await pause();
  document.querySelector('.p-panel [aria-label="Schliessen"]').click();
  assert.ok(document.querySelector(".p-panel") === null);
  inHead("Notizen").click();
  paperWith("Unterwegs notiert").querySelector(".n-place").click();
  assert.ok(document.querySelector(".p-panel") === null);
  assert.equal(document.activeElement.dataset.key, "m1.title");
});

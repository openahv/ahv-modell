// Was die Prüfungen am ganzen Arbeitsplatz gemeinsam brauchen: eine Seite, die sich in jeder Prüfung neu öffnet, ein kleines Verzeichnis von OpenAHV und
// Griffe für Felder, Notizen und Meldungen. Bedient wird mit echten Klicks und Tasten im nachgebauten Browser.

import assert from "node:assert/strict";
import { afterEach } from "node:test";
import { openPage, preview, textsOf } from "../hilfe/seite.js";
import { FILES, machine, SAMPLE } from "./rechner.js";

const modules = "../../../web/static/js/plattform/";
const { PACE } = await import(`${modules}arbeitsplatz/speichern.js`);
const { call, callAll } = await import(`${modules}api.js`);
const FAST = { device: 5, account: 40, foreign: 40, retry: [60, 60, 60, 60] };
Object.assign(PACE, FAST);
export { call, callAll, machine, preview };
/**
 * Was die Person ab jetzt tippt, geht noch nicht ins Konto. So kommt ein anderes Gerät sicher dazwischen, auch auf einem vollen Laptop.
 * @returns {() => void} Jetzt geht es hinein
 */
export function holdSaving() {
  Object.assign(PACE, { account: 60_000, foreign: 60_000 });
  return () => {
    Object.assign(PACE, FAST);
    window.dispatchEvent(new Event("online"));
  };
}
// Was die Seite als unseren Fehler meldet, lässt die Prüfung scheitern, auch wenn die Person nur «lädt nicht» liest.
const faults = [];
globalThis.reportError = (error) => faults.push(error);
window.addEventListener("error", ({ error, message }) => faults.push(error ?? message)); // auch in einem Klick

export const T = textsOf("arbeitsplatz");
export const N = textsOf("notizen");
export const G = "dokument-q5kb9t-beispiel"; // «Rentenalter 66 und etwas mehr Mehrwertsteuer», mit zwei Notizen
export const FIRST = "dokument-m4xq8t-beispiel"; // «Erste Idee, noch nichts gerechnet»
export const MODEL = { version: "2.0.0", commit: "0".repeat(40), data_as_of: "2025-12-31" };

/** Auf einem breiten Bildschirm steht die Spalte neben der Arbeit, auf einem schmalen liegt sie darüber. Auf dem Handy rollt zudem die ganze Seite. */
export const screen = { isWide: true, isPhone: false };
const WIDE = ["(min-width: 62rem)", "(min-width: 72rem)"];
const PHONE = "(max-width: 47.99rem)";
const fits = (query) => (WIDE.includes(query) ? screen.isWide : query === PHONE && screen.isPhone);
globalThis.matchMedia = (query) => ({ matches: fits(query), addEventListener() {}, removeEventListener() {} });
globalThis.DOMParser ??= window.DOMParser;
globalThis.getSelection ??= () => document.getSelection();
globalThis.getComputedStyle ??= (node) => window.getComputedStyle(node);
Object.assign(globalThis, { scrollX: 0, scrollY: 0, innerWidth: 1280, innerHeight: 800, scrollTo() {} });
// Nimmt jemand ein Feld mit dem Fokus aus der Seite, meldet Chrome zuerst «focusout», und dieselbe Seite zeichnet vielleicht mittendrin nochmals.
const { remove } = window.Element.prototype;
window.Element.prototype.remove = function removeLikeChrome() {
  const { parentNode } = this;
  const { activeElement } = document;
  if (parentNode && activeElement !== document.body && this.contains(activeElement))
    activeElement.dispatchEvent(new window.FocusEvent("focusout", { bubbles: true }));
  if (parentNode !== this.parentNode) throw new Error("Dieser Knoten steht nicht mehr dort, vielleicht hat ihn «focusout» bewegt");
  remove.call(this);
};
export const opened = []; // neue Fenster
window.open = (address) => opened.push(address);

// Ein Link auf eine Stelle derselben Seite wechselt im Browser nur, was hinter dem «#» steht, und meldet es der Seite.
let onHash = () => {};
export const goTo = (hash) => {
  history.replaceState(null, "", hash === "#" ? location.pathname : hash);
  onHash();
};
location.assign = goTo;
document.addEventListener(
  "click",
  (event) => {
    const link = event.target.closest?.('a[href^="#"]');
    if (!link) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    goTo(link.getAttribute("href"));
  },
  true,
);
// Im Browser gibt es die Seite nur einmal. Hier öffnet sie jede Prüfung neu, und zuhören soll nur die letzte.
const listen = globalThis.addEventListener;
const unlisten = globalThis.removeEventListener;
const ofPage = [];
globalThis.addEventListener = (name, run, ...more) => {
  if (name === "hashchange") onHash = run;
  else {
    listen(name, run, ...more);
    if (name === "keydown" || name === "click") ofPage.push([name, run, ...more]);
  }
};

const START = `<main><h1>Start</h1><h2 id="erster">Erster</h2><p>Ohne Reform ist das Geld im AHV-Fonds <b>2045</b> aufgebraucht. Danach fehlt es.</p>
  <h2 id="zweiter">Zweiter</h2><p>Etwas ganz anderes.</p></main>`;
const DECISIONS = `<main><h1>C Leistungen</h1>
  <p><a id="c-1-4"></a></p><h2>C-1.4 Wirkung</h2><p id="satz">Beim Bezug kommt es <a href="../annahmen.html#q-bsv_fp">ganz</a> an.</p>
  <h3>Im Einzelnen</h3><p>Der Vorbezug bleibt <button type="button">ab 63 Jahren</button>.</p><script>alert(1)</script>
  <p><a id="c-1-5"></a></p><h2>C-1.5 Etwas anderes</h2><p>Das gehört nicht dazu.</p></main>`;
const fold = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, ""); // prettier-ignore
const entry = (a, t, u, s = "") => ({ a, t, u, s, k: fold(`${t} ${s}`) });
const SEARCH = {
  kinds: { seite: "Seiten", annahme: "Annahmen", quelle: "Quellen", entscheid: "Entscheide" },
  words: { rentenalter: ["referenzalter"] },
  entries: [
    entry("seite", "Start: Erster", "index.html#erster"),
    entry("quelle", "Finanzperspektiven des Bundes", "annahmen.html#q-bsv_fp", "BSV"),
    entry("entscheid", "C-1.4 Wirkung", "entscheide/C-1-erwerb.html#c-1-4", "Was bewirkt ein höheres Referenzalter? rentenalter"),
    entry("annahme", "Referenzalter Männer", "annahmen.html#p-reference_age_men", "rentenalter"),
  ],
};
const { parameters } = SAMPLE.annahmen;
const ASSUMPTIONS = {
  ...SAMPLE.annahmen,
  parameters: {
    ...parameters,
    reference_age_men: { ...parameters.reference_age_men, description: "Ab wann ohne Kürzung.", rationale: "So steht es im Gesetz." },
  },
  sources: {
    bsv_fp: {
      title: "Finanzperspektiven des Bundes",
      publisher: "BSV",
      kind: "publication",
      url: "https://example.test/fp.pdf",
      table: "S. 4",
      retrieved: "2026-12-23",
    },
    schlecht: { title: "Falscher Link", publisher: "Wer?", kind: "?", url: "javascript:alert(1)", table: "", retrieved: "2026-12-23" },
  },
};
/** Alles, wonach die Seiten seit dem letzten Öffnen fragten. */
export const asked = [];
/** Dateien des Modells, die gerade nicht ankommen. */
export const lost = new Set();
const readTexts = globalThis.fetch;
globalThis.fetch = async (address, ...more) => {
  const path = String(address);
  asked.push(path);
  if (path.endsWith("/plattform/modell.json")) return Response.json(MODEL);
  if (path.endsWith("/plattform/anker.json")) return Response.json({ "quelle:alt": "quelle:bsv_fp", "quelle:weg": null });
  if (path.endsWith("/daten/suche.json")) return Response.json(SEARCH);
  if (path.endsWith("/daten/annahmen.json")) return Response.json(ASSUMPTIONS);
  if (path in FILES && !lost.has(path)) return Response.json(FILES[path]);
  if (path in FILES) return new Response("", { status: 503 });
  const html = { "/index.html": START, "/entscheide/C-1-erwerb.html": DECISIONS }[path];
  return html ? new Response(html, { headers: { "content-type": "text/html" } }) : readTexts(address, ...more);
};

export async function until(check, what) {
  for (let count = 0; count < 600; count += 1) {
    const found = await check();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return assert.fail(what);
}
export const pause = () => new Promise((resolve) => setImmediate(resolve));

/** @param {string} [hash] zum Beispiel `#${G}` @param {{ who?: string, keep?: boolean }} [options] keep: Das Gerät behält, was es hat */
export async function open(hash = "", options = {}) {
  await toList(); // sonst hält die Seite von vorhin den Vorschlag noch besetzt
  if (!options.keep) for (const key of Object.keys(sessionStorage)) if (key.startsWith("openahv.vorschau.geraet.")) sessionStorage.removeItem(key);
  for (const one of ofPage.splice(0)) unlisten(...one);
  asked.length = 0;
  opened.length = 0;
  return openPage("arbeitsplatz", { who: "beispiel-g", hash, ...options });
}
export const isOpen = () => until(() => document.querySelector(".p-reason"), "Der Vorschlag öffnet sich nicht");
// Eine Seite, die noch speichert, hält ihren Vorschlag besetzt. Die nächste Prüfung ist hier ein neues Fenster und müsste sonst zuerst übernehmen.
const RESTING = ["gespeichert", "neu", "papierkorb", "anderswo"].map((name) => T[`stand.${name}`]);
async function rest() {
  const isBusy = () => head() !== null && !RESTING.includes(head().querySelector(".a-saved").textContent);
  for (let count = 0; count < 80 && isBusy(); count += 1) await new Promise((resolve) => setTimeout(resolve, 10));
}
async function toList() {
  await rest();
  for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
  goTo("#");
  await until(() => document.querySelector(".a-head") === null, "Der Vorschlag bleibt offen");
}
// Jede Prüfung hinterlässt die Liste. So ist nichts mehr besetzt, was die nächste braucht.
afterEach(async () => {
  Object.assign(PACE, FAST);
  preview.break("");
  Object.assign(screen, { isWide: true, isPhone: false });
  lost.clear();
  machine.reset();
  await toList();
  assert.deepEqual(faults.splice(0), [], "Die Seite meldet einen Fehler im Code");
});

export const head = () => document.querySelector(".a-head");
export const inHead = (label) =>
  [...head().querySelectorAll("button, a")].find((node) => (node.getAttribute("aria-label") ?? node.textContent).startsWith(label));
export const field = (place) => [...document.querySelectorAll("[data-key]")].find((node) => node.dataset.key === place) ?? null;
/** Die Spalte neben der Arbeit, oder das Fenster darüber. */
export const column = () => document.querySelector(".a-column:not([hidden])") ?? document.querySelector(".p-panel");
export const press = (node, label) => {
  const found = [...node.querySelectorAll("button, a")].find((one) => one.textContent === label);
  assert.ok(found, `Kein Knopf «${label}»`);
  found.click();
};
export function type(node, text) {
  node.focus();
  node.append(document.createTextNode(text));
  node.dispatchEvent(new window.InputEvent("input", { bubbles: true }));
}
/** Eine Taste, wie der Browser sie meldet. @returns {boolean} ob die Seite sie genommen hat */
export function hit(key, { target = document.activeElement ?? document.body, ...more } = {}) {
  return !target.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more }));
}

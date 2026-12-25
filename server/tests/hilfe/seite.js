// Bedient eine Seite im nachgebauten Browser wie ein Mensch: liest, füllt Felder über ihre Beschriftung und drückt Knöpfe über ihren Namen. Findet ein Test
// etwas nur über eine Klasse, findet es ein Vorleseprogramm nicht. Es antwortet der nachgestellte Server (attrappe.js).
//
//   const page = await openPage("anmelden");
//   page.fill("Mail-Adresse", "beispiel-g@beispiel.test");
//   await page.press("Weiter");
//   await page.see("Code aus Ihrer App");

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { parse } from "yaml";
import { bodyWith } from "../browser/rahmen.js";

const web = new URL("../../../web/", import.meta.url);
const TEXTS = new URL("texts/de/plattform/", web);
const HOST = "https://openahv.test";

let address = new URL(HOST);
/** Alles, was die Seite nach aussen tat: wohin sie wollte, was sie speicherte oder druckte. */
let done = [];
const saved = new Map();

const window = new Window({ url: HOST, width: 1280, height: 800 });
const { document } = window;
const given = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
const NEEDED = [
  "document",
  "sessionStorage",
  "localStorage",
  "Node",
  "HTMLElement",
  "Event",
  "CustomEvent",
  "KeyboardEvent",
  "CSS",
  "ResizeObserver",
  "MutationObserver",
];
for (const name of NEEDED) given(name, window[name]);
given("window", window);
// Der nachgestellte Server wartet je Antwort 150 Millisekunden, damit beim Ansehen auffällt, wenn eine Seite das vergisst. Hier genügt eine
const realTimeout = setTimeout;
given("setTimeout", (run, time, ...more) => realTimeout(run, time === 150 ? 1 : time, ...more));
// Was eine Seite beim Wechsel hinter dem «#» tut, soll nach dem Öffnen der nächsten nicht mehr mitlaufen
let onHash = [];
given("addEventListener", (name, run, options) => {
  if (name === "hashchange") onHash.push(run);
  window.addEventListener(name, run, options);
});
given("removeEventListener", window.removeEventListener.bind(window));
const goTo = (next) => done.push(new URL(next, address).href.replace(HOST, ""));
given("location", {
  ...Object.fromEntries(["href", "origin", "pathname", "search", "hash"].map((key) => [key, ""])),
  assign: goTo,
  replace: goTo,
  reload: () => done.push("neu laden"),
});
for (const key of ["href", "origin", "pathname", "search"]) Object.defineProperty(globalThis.location, key, { get: () => address[key] });
/** Wechselt nur, was hinter dem «#» steht, wie ein Link auf dieselbe Seite. */
function goInside(hash) {
  address = new URL(hash, address);
  window.dispatchEvent(new window.Event("hashchange"));
}
Object.defineProperty(globalThis.location, "hash", { get: () => address.hash, set: goInside });
let kept = null; // was der Browser zu dieser Adresse behält, auch über ein Neuladen hinweg
const changeAddress = (state, _title, next) => {
  kept = structuredClone(state);
  address = new URL(next, address);
};
given("history", {
  replaceState: changeAddress,
  pushState: changeAddress,
  get state() {
    return kept;
  },
});
window.print = () => done.push("drucken");
URL.createObjectURL = (blob) => {
  const place = `blob:${saved.size}`;
  saved.set(place, blob);
  return place;
};
// Ein Link führt im Test nirgends hin. Es genügt zu wissen, wohin er gewollt hätte
document.addEventListener("click", (event) => {
  const link = event.target.closest?.("a[href]");
  if (!link) return;
  event.preventDefault();
  if (link.getAttribute("href").startsWith("#")) goInside(link.getAttribute("href"));
  else if (link.hasAttribute("download")) done.push({ name: link.download, text: saved.get(link.getAttribute("href")).text() });
  else goTo(link.getAttribute("href"));
});
const readTexts = (name) => parse(readFileSync(new URL(`${name}.yaml`, TEXTS), "utf8"));
let data = null; // weitere Dateien aus daten/, die der Bau schriebe. Ein Versprechen, das sich nie erfüllt, ist eine Datei, die nie ankommt
globalThis.fetch = async (wanted) => {
  const name = /\/daten\/plattform\/texte-([a-z-]+)\.json$/.exec(String(wanted))?.[1];
  if (name) return Response.json(readTexts(name));
  assert.ok(data, `unerwartete Anfrage an ${wanted}`);
  const file = /\/daten\/(.+)\.json$/.exec(String(wanted))?.[1];
  return file in data ? Response.json(await data[file]) : new Response("", { status: 404 });
};

const { HANDLERS, preview, Refusal } = await import(new URL("static/js/plattform/attrappe.js", web));
const { session } = await import(new URL("static/js/plattform/sitzung.js", web));
export { preview };

/**
 * Der Server tut beim nächsten Mal, was er soll, aber seine Antwort kommt nie an. Danach ist wieder alles gut.
 * @param {import("node:test").TestContext} t
 * @param {string} id Name des Aufrufs, zum Beispiel «confirmEmail»
 * @param {{ cookie?: boolean }} [more] cookie: Damit ging auch ein neues Cookie verloren, und das alte gilt nicht mehr
 * @returns {() => number} wie oft die Seite ihn seither aufgerufen hat
 */
export function loseAnswer(t, id, { cookie = false } = {}) {
  const real = HANDLERS[id];
  const { mock } = t.mock.method(HANDLERS, id);
  mock.mockImplementationOnce((request) => {
    real(request);
    if (cookie) preview.be("");
    throw new Refusal("offline");
  });
  return () => mock.callCount();
}
/** Der Server lehnt den Aufruf beim nächsten Mal ab, ohne etwas zu tun. `after`: Zuerst antwortet er noch so viele Male richtig. */
export const refuse = (t, id, code, { after = 0, ...more } = {}) =>
  t.mock.method(HANDLERS, id).mock.mockImplementationOnce(() => {
    throw new Refusal(code, more);
  }, after);

const squeeze = (text) => text.replace(/\s+/g, " ").trim();
const nameOf = (node) => squeeze(node.getAttribute("aria-label") ?? node.textContent);
/** Wo der Mensch gerade ist: im obersten offenen Fenster, im Fenster rechts, sonst auf der Seite. */
const place = () => [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.querySelector(".p-panel") ?? document.querySelector("main");
const isShown = (node) => !node.closest("[hidden]") && !(node.closest("details:not([open])") && !node.closest("summary"));
export async function until(check, what, patience = 5000) {
  const started = Date.now();
  for (;;) {
    const found = check();
    if (found) return found;
    if (Date.now() - started > patience) assert.fail(`${what}\nEs steht da: ${squeeze(place().textContent).slice(0, 700)}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}
// Steht irgendwo «null» oder «undefined» auf der Seite, hat jemand einen leeren Wert angehängt. Das prüft jeder Test von selbst mit.
function noStrayWords() {
  const texts = [...place().querySelectorAll("*")].flatMap((node) => [...node.childNodes].filter((child) => child.nodeType === 3));
  const stray = texts.map((node) => node.textContent.trim()).filter((text) => /^(?:null|undefined|true|false|NaN)$|\[object /.test(text));
  assert.deepEqual(stray, [], "Auf der Seite steht ein Wort aus dem Code");
}
const isWaiting = () => place().querySelector(".p-wait, [aria-busy=true], [aria-disabled=true]") !== null;

function fieldOf(label) {
  for (const node of [...place().querySelectorAll("label")].filter(isShown)) {
    if (!squeeze(node.textContent).startsWith(label)) continue;
    const control = node.htmlFor ? document.getElementById(node.htmlFor) : node.querySelector("input, select, textarea");
    if (control) return control;
  }
  return null;
}

let count = 0;
/**
 * @param {string} name Datei in web/texts/de/plattform/seiten
 * @param {{ who?: string, stage?: 1 | 2 | 3, hash?: string, keep?: boolean, fresh?: boolean, files?: Record<string, object> }} [options] keep: alles
 *   bleibt, wie die letzte Seite es hinterliess, wie beim Weitergehen. fresh: der zweite Faktor ist eben gezeigt. files: weitere Dateien aus daten/, zum
 *   Beispiel { seite: { … } }. Was darin fehlt, gibt es nicht
 */
export async function openPage(name, { who = "", stage = 3, hash = "", keep = false, fresh = false, files = null } = {}) {
  const [, head, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(readFileSync(new URL(`seiten/${name}.md`, TEXTS), "utf8").replaceAll("\r\n", "\n"));
  if (!keep) {
    preview.reset();
    sessionStorage.removeItem("openahv.eroeffnen");
    kept = null;
    preview.be(who, { freshUntil: fresh ? "2999-01-01T00:00:00.000Z" : "" });
  }
  address = new URL(`/${name}${hash}`, HOST);
  for (const run of onHash) window.removeEventListener("hashchange", run);
  onHash = [];
  done = [];
  data = files;
  document.body.innerHTML = bodyWith(body.replace(/^# (.*)$/m, "<h1>$1</h1>"));
  Object.assign(document.body.dataset, { page: name, root: "/", plattform: "vorschau", stufe: String(stage) });
  for (const node of document.querySelectorAll(".p-toast")) node.remove();
  await session({ renew: true });
  count += 1;
  for (const script of /^script: (.*)$/m.exec(head)[1].split(" ")) await import(new URL(`static/js/plattform/${script}.js?seite=${count}`, web));
  await until(() => !isWaiting(), "Die Seite wird nicht fertig");
  return {
    /** Alles, was gerade da steht. */
    text: () => squeeze(place().textContent),
    /** Wartet, bis der Satz da steht und nichts mehr lädt. */
    async see(text) {
      await until(() => !isWaiting() && squeeze(place().textContent).includes(text), `«${text}» erscheint nicht`);
      noStrayWords();
    },
    /** Wartet, bis der Satz weg ist. */
    async vanishes(text) {
      await until(() => !isWaiting() && !squeeze(place().textContent).includes(text), `«${text}» bleibt stehen`);
    },
    /** Wartet auf eine kurze Meldung am Rand, wie sie auch ein Vorleseprogramm vorliest. */
    says: (text) =>
      until(
        () => [...document.querySelectorAll(".p-toast")].some((toast) => squeeze(toast.textContent).includes(text)),
        `Die Seite meldet nie «${text}»`,
      ),
    hides: (text) => assert.ok(!squeeze(place().textContent).includes(text), `«${text}» steht da`),
    async fill(label, value) {
      const control = await until(() => fieldOf(label), `Kein Feld «${label}»`);
      if (control.type === "checkbox") {
        if (control.checked !== value) control.click();
        return;
      }
      control.value = value;
      control.dispatchEvent(new window.Event("input", { bubbles: true }));
      control.dispatchEvent(new window.Event("change", { bubbles: true }));
    },
    /** Drückt einen Knopf, folgt einem Link oder klappt etwas auf. `index`: der wievielte mit diesem Namen */
    async press(label, index = 0) {
      const find = () =>
        [...place().querySelectorAll("button, a[href], summary")].filter((node) => isShown(node) && nameOf(node).startsWith(label))[index];
      const node = await until(() => !isWaiting() && find(), `Kein Knopf «${label}»`);
      if (node.localName === "summary") node.parentElement.open = !node.parentElement.open;
      node.focus(); // mit der Tastatur steht der Fokus auf dem Knopf, bevor er drückt
      if (node.localName === "summary") node.parentElement.dispatchEvent(new window.Event("toggle"));
      else node.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
    /** Wartet auf das Nächste, was die Seite nach aussen tut: eine Adresse, eine Datei oder «drucken». */
    leaves: () => until(() => done.shift(), "Die Seite geht nirgends hin"),
    stays: () => assert.deepEqual(done, []),
    fieldOf,
    /** Gibt es dieses Feld gerade? Und steht der Fokus darin? Nie das Feld selbst in assert.equal geben, siehe speicherwacht.js. */
    has: (label) => fieldOf(label) !== null,
    isIn: (label) => document.activeElement === fieldOf(label),
    /** Der Text dort, wo der Fokus steht. Leer heisst: nirgends, er ist an den Anfang der Seite gefallen. */
    focus: () => (document.activeElement === document.body ? "" : squeeze(document.activeElement?.textContent ?? "")),
    /** Steht der Fehler bei diesem Feld, auch für ein Vorleseprogramm? */
    isWrong: (label) => fieldOf(label)?.getAttribute("aria-invalid") === "true",
    address: () => address.href.replace(HOST, ""),
  };
}

/** Die Sätze eines Bausteins, zum Vergleichen. */
export const textsOf = readTexts;

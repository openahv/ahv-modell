// Öffnet eine Seite der Plattform in einem nachgebauten Browser und meldet, was schiefging. Läuft je Fall in einem eigenen Thread, damit keine Seite
// etwas von der vorigen erbt. Aufgerufen von seiten-oeffnen.js.

import { existsSync, readFileSync } from "node:fs";
import { parentPort, workerData } from "node:worker_threads";
import { Window } from "happy-dom";
import { parse } from "yaml";
import { FILES } from "../grafiken/zahlen.js";
import { bodyWith } from "./rahmen.js";

const { page, who, trouble, stage } = workerData;
const web = new URL("../../../web/", import.meta.url);
const TEXTS = new URL("texts/de/plattform/", web);
const PATIENCE = 6000;

const problems = [];
const note = (text) => problems.push(String(text).slice(0, 300));
process.on("unhandledRejection", (error) => note(error?.stack ?? error));
process.on("uncaughtException", (error) => note(error?.stack ?? error));
console.error = (...parts) => note(parts.map((part) => part?.stack ?? part).join(" "));

const isBuilt = !existsSync(new URL(`seiten/${page}.md`, TEXTS)); // aus web/dist, von einem Baustein geschrieben
function readPage() {
  if (isBuilt) {
    const whole = readFileSync(new URL(`dist/${page}.html`, web), "utf8");
    const scripts = [...whole.matchAll(/<script type="module" src="\/js\/plattform\/([\w/-]+)\.js">/g)].map(([, name]) => name);
    return { scripts: scripts.filter((name) => !["rahmen", "vorschau"].includes(name)), html: /<main[^>]*>([\s\S]*)<\/main>/.exec(whole)[1] };
  }
  const [, head, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(readFileSync(new URL(`seiten/${page}.md`, TEXTS), "utf8").replaceAll("\r\n", "\n"));
  const fields = Object.fromEntries(head.split("\n").map((line) => line.split(/: (.*)/s, 2)));
  // Der Bau macht aus Markdown HTML. Hier genügt es, wenn Überschriften und eigenes HTML ankommen.
  const html = body.replace(/^(#{1,3}) (.*)$/gm, (_, level, text) => `<h${level.length}>${text}</h${level.length}>`);
  return { scripts: (fields.script ?? "").split(" ").filter(Boolean), html };
}

const window = new Window({ url: `https://openahv.test/${page}`, width: 1280, height: 800 });
const { document } = window;
for (const name of [
  "document",
  "location",
  "history",
  "localStorage",
  "sessionStorage",
  "navigator",
  "Node",
  "HTMLElement",
  "Event",
  "CustomEvent",
  "KeyboardEvent",
  "MutationObserver",
  "ResizeObserver",
  "DOMParser",
  "CSS",
]) {
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true, writable: true });
}
Object.assign(globalThis, {
  window,
  addEventListener: window.addEventListener.bind(window),
  removeEventListener: window.removeEventListener.bind(window),
  matchMedia: window.matchMedia.bind(window),
});

const { MODEL } = await import(new URL("static/js/plattform/beispiele.js", web));
const WORKSHOPS = ["grafik", "folien"]; // Eigene Grafiken und Vorträge brauchen die Liste der Reihen, und die schreibt erst der Bau
globalThis.fetch = async (address) => {
  const path = new URL(address, location.href).pathname;
  const text = /^\/daten\/plattform\/texte-([a-z-]+)\.json$/.exec(path)?.[1];
  if (text) return Response.json(parse(readFileSync(new URL(`${text}.yaml`, TEXTS), "utf8")));
  if (path === "/daten/plattform/modell.json") return Response.json(MODEL);
  if (isBuilt && existsSync(new URL(`dist${path}`, web))) return new Response(readFileSync(new URL(`dist${path}`, web)));
  const example = WORKSHOPS.includes(page) && FILES[/^\/daten\/([\w/-]+)\.json$/.exec(path)?.[1]];
  if (example) return Response.json(example);
  if (/^\/daten\/[\w-]+\.json$/.test(path)) return Response.json({});
  if (path === "/daten/recht/regler.json") return Response.json({ levers: {} }); // die Namen der Regler, die Begründung kommt auch ohne aus
  if (path.startsWith("/daten/wissen/index-")) return Response.json({ places: [] }); // der Index der Suche, leer
  note(`unerwartete Anfrage an ${path}`);
  return new Response("", { status: 404 });
};

const { scripts, html } = readPage();
document.body.innerHTML = bodyWith(html);
Object.assign(document.body.dataset, { page, root: "/", plattform: "vorschau", stufe: String(stage) });
const { preview } = await import(new URL("static/js/plattform/attrappe.js", web));
preview.be(who);
preview.break(trouble);

try {
  for (const script of [...scripts, "rahmen"]) await import(new URL(`static/js/plattform/${script}.js`, web));
} catch (error) {
  note(error?.stack ?? error);
}
// Fertig ist die Seite, wenn eine Weile nichts mehr wartet und sich nichts mehr ändert.
const started = Date.now();
let last = "";
for (let quiet = 0; quiet < 8; ) {
  await new Promise((resolve) => setTimeout(resolve, 50));
  const now = document.body.innerHTML;
  quiet = now === last && !document.querySelector(".p-wait, [aria-busy]") ? quiet + 1 : 0;
  last = now;
  if (Date.now() - started > PATIENCE) {
    note("Die Seite wird nicht fertig, es steht noch «Wird geladen» da");
    break;
  }
}

const main = document.querySelector("main");
const signedIn = who !== "" && trouble === "";
if (document.getElementById("p-account").hidden === signedIn)
  note(`Der Kopf zeigt ${signedIn ? "keinen Namen" : "einen Namen, obwohl niemand angemeldet ist"}`);
const text = main.textContent;
const german = text.replace(/(?<!\p{L})(?:unter|über|bei|auf|gegen) null(?!\p{L})/giu, ""); // «Unter null zeigt die Linie Schulden» ist kein Fehler
for (const word of ["undefined", "NaN", "[object ", "null"])
  if (new RegExp(`(?:^|[^\\p{L}])${word.replace("[", "\\[")}`, "u").test(german)) note(`Auf der Seite steht «${word}»`);
for (const [mark] of text.matchAll(/\{[a-z_]+\}/g)) note(`Ein Platzhalter blieb leer: ${mark}`);
if (main.querySelectorAll("h1").length !== 1) note(`${main.querySelectorAll("h1").length} Titel (h1) statt einem`);
const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
for (const id of new Set(ids.filter((entry, index) => ids.indexOf(entry) !== index))) note(`Kennung doppelt: ${id}`);
const nameOf = (node) => node.getAttribute("aria-label") || node.textContent.trim() || node.getAttribute("title");
for (const node of main.querySelectorAll("button, a[href]")) if (!nameOf(node)) note(`Ohne Namen: ${node.outerHTML.slice(0, 120)}`);
for (const node of main.querySelectorAll("input:not([type=hidden]), textarea, select")) {
  const labelled =
    node.getAttribute("aria-label") || node.closest("label")?.textContent.trim() || (node.id && document.querySelector(`label[for="${node.id}"]`));
  if (!labelled) note(`Feld ohne Beschriftung: ${node.outerHTML.slice(0, 120)}`);
}
parentPort.postMessage({ problems, text: text.replace(/\s+/g, " ").trim() });
process.exit(0);

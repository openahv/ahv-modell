// Das Fenster «Suchen» mit eingeschalteter Plattform, zusammen mit dem unveränderten kopf.js der heutigen Seite.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";

const web = new URL("../../../web/", import.meta.url);
const window = new Window({ url: "https://openahv.test/rechner" });
for (const name of ["document", "location", "Node", "CSS", "KeyboardEvent", "Event"])
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
globalThis.addEventListener = window.addEventListener.bind(window);
Object.assign(document.body.dataset, { page: "rechner", root: "/", plattform: "an", stufe: "3" });

// Die Suche selbst prüft tests/fragen/. Hier zählt nur, was bei ihr ankommt.
const asked = [];
globalThis.asked = asked;
let lost = false; // das Netz ist weg, während jemand die Suche öffnet
registerHooks({
  resolve: (name, context, next) =>
    name === "./fragen/suche.js" && !lost
      ? {
          url: "data:text/javascript,export const showHits = async (host, status, text) => { asked.push(text); host.textContent = 'neu'; };",
          shortCircuit: true,
        }
      : next(name, context),
});
const loaded = [];
globalThis.fetch = async (address) => {
  const name = new URL(address, location.href).pathname.split("/").at(-1);
  loaded.push(name);
  if (name === "texte.json") return Response.json(parse(readFileSync(new URL("texts/de/ui.yaml", web), "utf8")));
  return Response.json({ kinds: {}, entries: [], words: {} });
};

const [, dialogs] = /(<dialog id="suche"[\s\S]*?<\/dialog>)/.exec(readFileSync(new URL("templates/frame.html", web), "utf8"));
document.body.innerHTML = `<div class="leiste"><button id="menue-auf"></button><button id="suche-auf"><span>Suchen</span></button></div><main><input id="notiz"></main>${dialogs}`;
await import("../../../web/static/js/kopf.js");
await import("../../../web/static/js/plattform/suchen.js");
const pause = () => new Promise((resolve) => setTimeout(resolve, 20));
await pause();

const dialog = document.getElementById("suche");
const field = document.getElementById("suche-feld");
beforeEach(() => {
  dialog.close();
  field.value = "";
  asked.length = 0;
  loaded.length = 0;
});
const press = (key, target = document.body, more = {}) =>
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more }));

test("ein Klick öffnet das Fenster, und der alte Suchindex lädt nicht", async () => {
  document.querySelector("#suche-auf span").click();
  await pause();
  assert.equal(dialog.open, true);
  assert.deepEqual([asked, loaded], [[""], []]);
});

test("was jemand tippt, beantwortet nur die neue Suche", async () => {
  document.getElementById("suche-auf").click();
  await pause();
  field.value = " Wann ist der Fonds leer? ";
  field.dispatchEvent(new Event("input", { bubbles: true }));
  await pause();
  assert.deepEqual(asked, ["", "Wann ist der Fonds leer?"]);
  assert.equal(document.getElementById("suche-treffer").textContent, "neu");
  assert.deepEqual(loaded, []);
});

test("die Tasten öffnen es auch, aber nie, während jemand schreibt", async () => {
  press("/", document.getElementById("notiz"));
  assert.equal(dialog.open, false);
  assert.equal(press("/"), false, "der Schrägstrich steht danach nicht im Feld");
  assert.equal(dialog.open, true);
  dialog.close();
  press("k", document.getElementById("notiz"), { ctrlKey: true });
  assert.equal(dialog.open, true);
  press("k", field, { ctrlKey: true });
  await pause();
  assert.equal(asked.length, 2, "offen bleibt offen, ohne nochmals zu suchen");
  assert.deepEqual(loaded, []);
});

test("Pfeiltasten und Schliessen gehören weiterhin kopf.js", async () => {
  document.getElementById("suche-auf").click();
  await pause();
  document.getElementById("suche-treffer").innerHTML = '<ul><li><a href="#a">A</a></li><li><a href="#b">B</a></li></ul>';
  field.focus();
  press("ArrowDown", field);
  assert.equal(document.activeElement.textContent, "A");
  document.getElementById("suche-zu").click();
  assert.equal(dialog.open, false);
});

// Zuletzt, denn Node merkt sich, was sich einmal nicht laden liess.
test("lässt sich die Suche nicht laden, sagt es das Fenster", async (context) => {
  const seen = context.mock.method(console, "error", () => {});
  lost = true;
  document.getElementById("suche-auf").click();
  await pause();
  assert.match(document.getElementById("suche-stand").textContent, /nicht laden/);
  assert.equal(seen.mock.callCount(), 1);
});

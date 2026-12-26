// Private Notizen auf jeder anderen Seite, im nachgebauten Browser: einen Satz markieren, dazu etwas schreiben, die Marke wiederfinden und hinspringen. Wer
// nicht angemeldet ist, lädt davon nichts, und am Text der Seite ändert sich nichts.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { preview, textsOf } from "../hilfe/seite.js";

const modules = "../../../web/static/js/plattform/";
const { PACE } = await import(`${modules}arbeitsplatz/speichern.js`);
const { call, callAll } = await import(`${modules}api.js`);
const { closePanel } = await import(`${modules}bausteine.js`);
const { forgetSignIn, session } = await import(`${modules}sitzung.js`);
const { openDevice } = await import(`${modules}arbeitsplatz/geraet.js`);
const { CALM } = await import(`${modules}arbeitsplatz/markieren.js`);
const { pageName, placesHere, start } = await import(`${modules}arbeitsplatz/ueberall.js`);
const { emptyChart, emptyDeck } = await import(`${modules}grafiken/regeln.js`);
Object.assign(PACE, { device: 5, account: 20, foreign: 20 });
const N = textsOf("notizen");

const SEARCH = { entries: [{ a: "quelle", t: "Finanzperspektiven", u: "annahmen.html#q-bsv_fp" }] };
const readTexts = globalThis.fetch;
globalThis.fetch = async (address) => {
  const path = String(address);
  if (path.endsWith("/plattform/modell.json")) return Response.json({ version: "2.0.0", commit: "0".repeat(40), data_as_of: "2025-12-31" });
  if (path.endsWith("/plattform/anker.json")) return Response.json({});
  if (path.endsWith("/daten/suche.json")) return Response.json(SEARCH);
  return readTexts(address);
};
globalThis.MutationObserver ??= window.MutationObserver;
globalThis.getSelection ??= () => document.getSelection();
globalThis.scrollX ??= 0;
globalThis.scrollY ??= 0;
globalThis.innerWidth ??= 1280;
globalThis.innerHeight ??= 800;
window.Element.prototype.scrollIntoView = function () {
  scrolled.push(this);
};
const scrolled = [];
const went = [];

const PAGE = `<h1>Was wir wissen</h1><p>Ein Anfang.</p>
  <h2 id="fonds">Der Fonds</h2><p>Das Geld ist 2045 aufgebraucht. Danach fehlt es.</p>
  <details id="q-bsv_fp"><summary><span>Finanzperspektiven</span><span>2026</span></summary><p>Eine Quelle.</p></details>
  <figure data-anker="fakt:alter"><figcaption>So alt werden wir</figcaption></figure>
  <details id="mehr"><summary>Mehr dazu</summary><p>Nur zum Aufklappen.</p></details>`;
const MENU = `<details id="p-account"><summary>B</summary><ul><li><a href="/arbeitsplatz">Mein Arbeitsplatz</a></li><li>Abmelden</li></ul></details>`;
const main = () => document.querySelector("main");
let here = null;
async function openPage(path = "/annahmen", { who = "beispiel-g" } = {}) {
  closePanel();
  preview.reset();
  preview.be(who);
  for (const key of Object.keys(sessionStorage)) if (key.startsWith("openahv.vorschau.geraet.")) sessionStorage.removeItem(key);
  Object.defineProperty(globalThis.location, "pathname", { configurable: true, get: () => path });
  document.body.innerHTML = `${MENU}<main>${PAGE}</main>`;
  Object.assign(document.body.dataset, { page: "annahmen", root: "/", plattform: "vorschau", stufe: "3" });
  went.length = 0;
  scrolled.length = 0;
  here = await start(await session({ renew: true }), { go: (address) => went.push(address) });
}
beforeEach(() => openPage());

const until = async (check, what) => {
  for (let count = 0; count < 300; count += 1) {
    const found = await check();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return assert.fail(what);
};
const pause = () => new Promise((resolve) => setImmediate(resolve));
const panel = () => document.querySelector(".p-panel");
const fresh = () => [...panel().querySelectorAll("[data-key]")].find((node) => node.dataset.key === "+");
const flags = () => [...main().querySelectorAll(".n-flag")].map((node) => node.getAttribute("aria-label"));
const mine = async (body) => (await callAll("/notes")).find((note) => note.body === body);
const press = (label) => [...document.querySelectorAll("button")].find((node) => node.textContent.trim().startsWith(label)).click();
function write(text) {
  const node = fresh();
  node.focus();
  node.append(document.createTextNode(text));
  node.dispatchEvent(new Event("input", { bubbles: true }));
}
/** Markiert ein paar Wörter. @returns {Promise<Element | null>} der Knopf daneben, sobald er da sein müsste */
async function select(text, root = main()) {
  const walker = document.createTreeWalker(root, 4);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const place = node.data.indexOf(text);
    if (place < 0) continue;
    getSelection().setBaseAndExtent(node, place, node, place + text.length);
    document.dispatchEvent(new Event("selectionchange"));
    await new Promise((resolve) => setTimeout(resolve, CALM)); // begann später und läuft gleich lang, also ist der Knopf vorher dran
    return document.querySelector(".n-bubble");
  }
  return assert.fail(`«${text}» steht nicht da`);
}

test("was auf einer Seite einen Ort hat: Titel, Abschnitte, Quellen und Grafiken, aber nichts, das nur aufklappt", () => {
  assert.equal(pageName("/"), "index");
  assert.equal(pageName("/entscheide/C-1-erwerb.html"), "entscheide/C-1-erwerb");
  assert.deepEqual(
    placesHere(main(), "annahmen").map(({ anchor, label, name }) => [anchor, label, name]),
    [
      ["text:annahmen", "Was wir wissen", "Was wir wissen"],
      ["text:annahmen#fonds", "Was wir wissen: Der Fonds", "Der Fonds"],
      ["quelle:bsv_fp", "Finanzperspektiven", "Finanzperspektiven"],
      ["fakt:alter", "So alt werden wir", "So alt werden wir"],
    ],
  );
  main().innerHTML = `<h1>C-1 Erwerb</h1><h2 id="c-14-wirkung">C-1.4 Wirkung</h2>`;
  assert.deepEqual(
    placesHere(main(), "entscheide/C-1-erwerb").map(({ anchor }) => anchor),
    ["text:entscheide/C-1-erwerb", "entscheid:C-1.4"],
  );
});

test("einen Satz markieren und dazu etwas notieren: Die Notiz kennt den Wortlaut, und der Text der Seite bleibt, wie er ist", async () => {
  const before = main().textContent;
  assert.ok((await select("Abmelden", document.body)) === null, "neben Wörtern ausserhalb des Textes erscheint kein Knopf");
  assert.ok(await select("Das Geld ist 2045 aufgebraucht."), "Der Knopf erscheint nicht");
  press(N["seite.markiert"]);
  assert.ok(panel().textContent.includes("«Das Geld ist 2045 aufgebraucht.»"));
  write("Gut erklärt");
  const note = await until(() => mine("Gut erklärt"), "Sie kommt nie an");
  assert.deepEqual([note.anchor, note.anchor_label, note.document], ["text:annahmen#fonds", "Was wir wissen: Der Fonds", null]);
  assert.equal(note.anchor_detail.quote, "Das Geld ist 2045 aufgebraucht.");
  assert.deepEqual(flags(), [N["blatt.eine"].replace("{ort}", "Was wir wissen: Der Fonds")]);
  assert.equal(main().textContent, before);
  // Von der Marke zurück zum Satz
  closePanel();
  main().querySelector(".n-flag").click();
  assert.ok(panel().textContent.includes("Gut erklärt"));
});

test("über das Menü, ganz ohne Maus: den Ort wählen, schreiben, und die Zahl steht im Menü", async () => {
  await until(() => document.querySelector("#p-account").textContent.includes(N["seite.menue"]), "Der Eintrag fehlt");
  press(N["seite.menue"]);
  const choice = panel().querySelector("select");
  assert.deepEqual(
    [...choice.options].map(({ textContent }) => textContent),
    ["Was wir wissen", "Der Fonds", "Finanzperspektiven", "So alt werden wir"],
  );
  choice.value = "quelle:bsv_fp";
  choice.dispatchEvent(new Event("change", { bubbles: true }));
  await pause();
  write("Seite 7 nachlesen");
  const note = await until(() => mine("Seite 7 nachlesen"), "Sie kommt nie an");
  assert.equal(note.anchor, "quelle:bsv_fp");
  const source = document.getElementById("q-bsv_fp");
  assert.equal(source.querySelector("summary").dataset.notes, "1", "auch zugeklappt sieht man, dass hier etwas hängt");
  assert.ok(document.querySelector("#p-account").textContent.includes(N["seite.menue_zahl"].replace("{zahl}", "1")));
  // Hinspringen klappt die Quelle auf
  panel().querySelector("select").value = "text:annahmen";
  panel()
    .querySelector("select")
    .dispatchEvent(new Event("change", { bubbles: true }));
  await pause();
  [...panel().querySelectorAll(".n-place")].find((node) => node.textContent === "Finanzperspektiven").click();
  assert.equal(source.open, true);
  assert.ok(scrolled.at(-1) === source);
});

test("Notizen zu anderen Orten führen dorthin: zum Vorschlag, zur Quelle auf einer anderen Seite", async () => {
  await openPage("/grenzen");
  const put = (anchor, body, more) =>
    call("PUT", `/notes/${crypto.randomUUID()}`, {
      anchor,
      anchor_label: body,
      body,
      model: { version: "2.0.0", commit: "0".repeat(40) },
      revision: 0,
      ...more,
    });
  await put("quelle:bsv_fp", "Eine Quelle anderswo");
  await put("baustein:m1", "Am Schritt", { document: "dokument-q5kb9t-beispiel" });
  await put("vorschlag:K7M2QX/2", "Fremder Vorschlag");
  main().querySelector("details").remove(); // hier gibt es die Quelle nicht
  await pause();
  await here.notebook.refresh();
  here.open();
  press(N["notizen.alle"].slice(0, 4));
  const go = (label) => [...panel().querySelectorAll(".n-place")].find((node) => node.textContent === label).click();
  go("Eine Quelle anderswo");
  await until(() => went.length === 1, "Es führt nirgends hin");
  go("Am Schritt");
  go("Fremder Vorschlag");
  assert.deepEqual(went, ["/annahmen.html#q-bsv_fp", "/arbeitsplatz#dokument-q5kb9t-beispiel", "/vorschlag/K7M2QX/2"]);
});

test("eine Notiz aus einem Vorschlag steht auch bei ihrer Quelle, auf jeder Seite, wo die Quelle steht", async () => {
  here.notebook.write({
    anchor: "quelle:bsv_fp",
    anchor_label: "Finanzperspektiven",
    body: "Aus dem Vorschlag",
    document: "dokument-q5kb9t-beispiel",
    model: { version: "2.0.0", commit: "0".repeat(40) },
  });
  assert.deepEqual(flags(), [N["blatt.eine"].replace("{ort}", "Finanzperspektiven")]);
  await until(() => mine("Aus dem Vorschlag"), "Sie kommt nie an");
});

test("ein gesperrtes Konto liest seine Notizen, aber es gibt kein Feld zum Schreiben", async () => {
  closePanel();
  here = await start({ ...(await session()), can: [] });
  await until(() => here.notebook.isLoaded, "Die Liste lädt nicht");
  here.open();
  press(N["notizen.alle"].slice(0, 4));
  assert.equal(panel().querySelectorAll(".n-paper").length, 3);
  assert.equal(panel().querySelectorAll("[contenteditable], [data-do^=remove]").length, 0);
  closePanel();
  document.body.innerHTML = `${MENU}<main>${PAGE}</main>`; // ohne die Seite der Person, die schreiben darf
  here = await start({ ...(await session()), can: [] });
  assert.ok((await select("Das Geld ist 2045 aufgebraucht.")) === null, "neben dem Satz erscheint kein Knopf");
});

test("was von hier hinausgeht, trägt die Kennung der Person, bis sie sich abmeldet, und Liegengebliebenes geht mit", async () => {
  const asked = [];
  const readFiles = globalThis.fetch;
  globalThis.fetch = async (address, options) => {
    if (!String(address).startsWith("/api/")) return readFiles(address);
    asked.push(options.headers["X-Person"]);
    return Response.json({ items: [], next: null });
  };
  try {
    const { id } = await session();
    document.body.dataset.plattform = "an";
    await call("GET", "/notes");
    document.body.dataset.plattform = "vorschau";
    forgetSignIn(); // die Sitzung lief nur ab: Was hier wartet, gehört weiter dieser Person
    document.body.dataset.plattform = "an";
    await call("GET", "/notes");
    document.body.dataset.plattform = "vorschau";
    assert.deepEqual(asked, [id, id]);
  } finally {
    globalThis.fetch = readFiles;
  }

  const device = await openDevice("beispiel-g", { own: true, preview: true });
  await openPage();
  const [{ id }] = (await call("GET", "/documents?kind=proposal")).items;
  const { title, draft, revision, updated_at } = await call("GET", `/documents/${id}`);
  const mine = { title, draft: { ...draft, summary: "Im Zug geschrieben." } };
  const kept = {
    kind: "proposal",
    base: { revision, updated_at, state: { title, draft } },
    mine,
    sent: null,
    aside: null,
    conflicts: [],
    changedAt: 1,
  };
  await device.write("document", id, { ...kept, changedAt: Date.now() });
  await start(await session({ renew: true }), {});
  await until(async () => (await call("GET", `/documents/${id}`)).draft.summary === "Im Zug geschrieben.", "Es kommt nie im Konto an");
  await until(async () => (await device.list("document")).length === 0, "Es bleibt auf dem Gerät");
});

/** Was ein Fenster ohne Leitung auf dem Gerät zurückliess. Es ist das Neuste, auch nach der Uhr der Vorschau. */
const leave = (device, id, kind, mine, base = null) =>
  device.write("document", id, { kind, base, mine, sent: null, aside: null, conflicts: [], changedAt: Date.parse("2999-01-01") });
const chart = (from, to) => ({ ...emptyChart(), x: { from, to } });

test("auch eine Grafik, die auf dem Gerät liegen blieb, geht von hier ins Konto, und ihr Zeitraum bleibt dabei ein Stück", async () => {
  const device = await openDevice("beispiel-g", { own: true, preview: true });
  await openPage();
  const id = "liegengebliebenegrafik";
  const title = "Kurve";
  const { revision, updated_at } = await call("POST", "/documents", { id, kind: "chart", title, draft: chart(1990, 2025) });
  await call("PUT", `/documents/${id}`, { title, draft: chart(2000, 2025), revision }); // inzwischen am Handy
  await leave(device, id, "chart", { title, draft: chart(1990, 2010) }, { revision, updated_at, state: { title, draft: chart(1990, 2025) } });
  await start(await session({ renew: true }), {});
  await until(async () => (await call("GET", `/documents/${id}`)).draft.x.to === 2010, "Sie kommt nie im Konto an");
  assert.deepEqual((await call("GET", `/documents/${id}`)).draft.x, { from: 1990, to: 2010 }, "halb von hier und halb vom Handy wollte niemand");
});

test("auf der Seite der Grafiken kümmert sich ihre Liste darum: Der Kopf nimmt ihr nichts weg", async () => {
  await openPage("/grafik");
  const device = await openDevice("beispiel-g", { own: true, preview: true });
  await leave(device, "grafikdieserseitebeispiel", "chart", { title: "Kurve", draft: chart(1990, 2010) });
  await leave(device, "vortragvonnebenanbeispiel", "deck", { title: "Vortrag", draft: emptyDeck() });
  await start(await session({ renew: true }), {});
  await until(async () => (await device.list("document")).length === 1, "Der Vortrag kommt nie im Konto an");
  assert.deepEqual(await device.list("document"), ["grafikdieserseitebeispiel"]);
});

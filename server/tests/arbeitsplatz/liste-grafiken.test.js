// Dieselbe Liste zeigt auch eigene Grafiken und Vorträge (132). Was dort erst auf dem Gerät liegt, ist ebenso sicher wie ein Vorschlag: Es geht von selbst ins
// Konto, zuerst dorthin und dann in den Papierkorb, und eine Kopie ohne Netz bleibt, bis sie ankommt.

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { FILES } from "../grafiken/zahlen.js";
import { openPage, preview, refuse, textsOf, until } from "../hilfe/seite.js";

const modules = "../../../web/static/js/plattform/";
const { PACE } = await import(`${modules}arbeitsplatz/speichern.js`);
const { openDevice } = await import(`${modules}arbeitsplatz/geraet.js`);
const { emptyChart, emptyDeck } = await import(`${modules}grafiken/regeln.js`);
const { call, callAll } = await import(`${modules}api.js`);
const { HANDLERS, Refusal } = await import(`${modules}attrappe.js`);
Object.assign(PACE, { device: 5, account: 40, foreign: 40, retry: [60, 60, 60, 60] });
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
const T = textsOf("arbeitsplatz");
const WHO = "beispiel-g";
const ID = "grafiknurgeraetbeispiel";

const rows = () => [...document.querySelectorAll(".a-list li")].map((node) => node.textContent);
const charts = (more = "") => callAll(`/documents?kind=chart${more}`);
/** Eine Grafik, die ein Fenster ohne Leitung auf dem Gerät zurückliess. */
async function leave(title, id = ID) {
  const device = await openDevice(WHO, { own: true, preview: true });
  const mine = { title, draft: { ...emptyChart(), x: { from: 1990, to: 2020 } } };
  await device.write("document", id, { kind: "chart", base: null, mine, sent: null, aside: null, conflicts: [], changedAt: Date.now() });
  return device;
}
async function open(options) {
  const page = await openPage("grafik", { who: WHO, files: FILES, ...options });
  await until(() => document.querySelector(".a-list, .a-welcome"), "Die Liste fehlt");
  return page;
}
/** Nichts Neues kommt im Konto an, solange diese Prüfung läuft oder bis jemand die Rückgabe ruft. */
function refuseAll(t) {
  const { mock } = t.mock.method(HANDLERS, "createDocument", () => {
    throw new Refusal("offline");
  });
  return () => mock.restore();
}
afterEach(() => {
  preview.break("");
  for (const key of Object.keys(sessionStorage)) if (key.startsWith("openahv.vorschau.geraet.")) sessionStorage.removeItem(key);
});

test("was auf dem Gerät liegen blieb, geht mit der Liste von selbst ins Konto, und die Zeile sagt es", async (t) => {
  await open();
  const device = await leave("Kurve aus dem Zug");
  const goOn = refuseAll(t);
  await open({ keep: true });
  await until(() => rows().some((text) => text.includes(T["liste.nur_hier"])), "Dass es nur hier liegt, steht nicht da");
  goOn();
  await until(() => rows().length === 1 && !rows()[0].includes(T["liste.nur_hier"]), "Die Zeile sagt es nicht");
  assert.deepEqual(
    (await charts()).map(({ title }) => title),
    ["Kurve aus dem Zug"],
  );
  assert.deepEqual(await device.list("document"), []);
});

test("eine Grafik weglegen, die noch nicht an der Reihe war: Sie geht zuerst ins Konto, und beim Zurückholen ist alles wieder da", async (t) => {
  await open();
  const names = { grafikeinsaufdemgeraet: "Kurve eins", grafikzweiaufdemgeraet: "Kurve zwei" };
  for (const [id, title] of Object.entries(names)) await leave(title, id);
  let stuck = null; // auf die erste antwortet der Server nie, die andere wartet dahinter
  const real = HANDLERS.getDocument;
  t.mock.method(HANDLERS, "getDocument", (request) => {
    stuck ??= request.path.id;
    return request.path.id === stuck ? new Promise(() => {}) : real(request);
  });
  const page = await open({ keep: true });
  await until(() => stuck !== null && rows().length === 2, "Die Liste fehlt");
  const [id] = Object.keys(names).filter((one) => one !== stuck);
  await page.press(`Weglegen: ${names[id]}`);
  await page.says(T["liste.weggelegt"]);
  assert.deepEqual(
    (await charts("&trash=1")).map(({ title }) => title),
    [names[id]],
  );
  [...document.querySelectorAll(".p-toast button")].at(-1).click();
  await until(() => rows().some((text) => text.startsWith(names[id])), "Sie kommt nicht zurück");
  assert.deepEqual((await call("GET", `/documents/${id}`)).draft.x, { from: 1990, to: 2020 });
});

test("ohne Netz weglegen, was es nur hier gibt: Erst nach einer Rückfrage ist es fort", async (t) => {
  await open();
  const device = await leave("Nur auf dem Gerät");
  refuseAll(t);
  const page = await open({ keep: true });
  await page.press("Weglegen: Nur auf dem Gerät");
  await page.see(T["liste.verwerfen_text"]);
  await page.press("Abbrechen");
  assert.deepEqual(await device.list("document"), [ID]);
});

test("die Kopie einer Grafik, die beim ersten Mal nicht ankommt, bleibt und geht von selbst ins Konto", async (t) => {
  await open();
  await leave("Vorlage");
  const page = await open({ keep: true });
  await until(() => rows().length === 1 && !rows()[0].includes(T["liste.nur_hier"]), "Die Vorlage kommt nie im Konto an");
  refuse(t, "createDocument", "offline");
  await page.press("Kopie: Vorlage");
  const title = T["liste.kopie_von"].replace("{titel}", "Vorlage");
  await until(() => rows().some((text) => text.startsWith(title)), "Die Kopie steht nicht da");
  await until(async () => (await charts()).some((one) => one.title === title), "Die Kopie kommt nie ins Konto");
});

test("eine Grafik und einen Vortrag endgültig löschen: nur sie, und was danach noch wartet, bekommt seinen Platz", async (t) => {
  for (const [name, kind, draft] of [
    ["grafik", "chart", emptyChart()],
    ["folien", "deck", emptyDeck()],
  ]) {
    await openPage(name, { who: WHO, files: FILES });
    for (const [id, title] of Object.entries({ [`${kind}wegbeispielbeispiel`]: "Kann weg", [`${kind}bleibtbeispielbeispiel`]: "Bleibt" }))
      await call("POST", "/documents", { id, kind, title, draft });
    await call("DELETE", `/documents/${kind}wegbeispielbeispiel`);
    const goOn = refuseAll(t);
    if (kind === "chart") await leave("Ohne Platz");
    const page = await openPage(name, { who: WHO, files: FILES, keep: true });
    await until(() => document.querySelector(".a-trash"), "Der Papierkorb fehlt");
    goOn();
    document.querySelector(".a-trash").open = true;
    await page.press(`${T["liste.endgueltig"]}: Kann weg`);
    await page.see(T["liste.endgueltig_text"]);
    await page.press(T["liste.endgueltig"]);
    await page.says(T["liste.endgueltig_weg"].replace("{titel}", "Kann weg"));
    const titles = async (more = "") => (await callAll(`/documents?kind=${kind}${more}`)).map(({ title }) => title);
    if (kind === "chart") await until(async () => (await titles()).includes("Ohne Platz"), "Was wartet, kommt nie im Konto an");
    assert.ok((await titles()).includes("Bleibt"), "nur sie");
    assert.deepEqual(await titles("&trash=1"), []);
    await assert.rejects(call("POST", `/documents/${kind}wegbeispielbeispiel/restore`), { code: "not_found" });
  }
});

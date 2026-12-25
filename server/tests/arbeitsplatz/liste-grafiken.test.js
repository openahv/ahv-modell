// Dieselbe Liste zeigt auch eigene Grafiken und Vorträge (132). Was dort erst auf dem Gerät liegt, ist ebenso sicher wie ein Vorschlag: Es geht zuerst ins
// Konto und dann in den Papierkorb, und eine Kopie ohne Netz bleibt, bis sie ankommt.

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { FILES } from "../grafiken/zahlen.js";
import { openPage, preview, refuse, textsOf, until } from "../hilfe/seite.js";

const modules = "../../../web/static/js/plattform/";
const { PACE } = await import(`${modules}arbeitsplatz/speichern.js`);
const { openDevice } = await import(`${modules}arbeitsplatz/geraet.js`);
const { emptyChart } = await import(`${modules}grafiken/regeln.js`);
const { call, callAll } = await import(`${modules}api.js`);
Object.assign(PACE, { device: 5, account: 40, foreign: 40, retry: [60, 60, 60, 60] });
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
const T = textsOf("arbeitsplatz");
const WHO = "beispiel-g";
const ID = "grafiknurgeraetbeispiel";

const rows = () => [...document.querySelectorAll(".a-list li")].map((node) => node.textContent);
const charts = (more = "") => callAll(`/documents?kind=chart${more}`);
/** Eine Grafik, die ein Fenster ohne Leitung auf dem Gerät zurückliess. */
async function leave(title) {
  const device = await openDevice(WHO, { own: true, preview: true });
  const mine = { title, draft: { ...emptyChart(), x: { from: 1990, to: 2020 } } };
  await device.write("document", ID, { kind: "chart", base: null, mine, sent: null, aside: null, conflicts: [], changedAt: Date.now() });
  return device;
}
async function open(options) {
  const page = await openPage("grafik", { who: WHO, files: FILES, ...options });
  await until(() => document.querySelector(".a-list, .a-welcome"), "Die Liste fehlt");
  return page;
}
afterEach(() => {
  preview.break("");
  for (const key of Object.keys(sessionStorage)) if (key.startsWith("openahv.vorschau.geraet.")) sessionStorage.removeItem(key);
});

test("eine Grafik weglegen, die noch nie im Konto war: Sie geht zuerst hinein, und beim Zurückholen ist alles wieder da", async () => {
  await open();
  const device = await leave("Kurve aus dem Zug");
  const page = await open({ keep: true });
  await page.see("Kurve aus dem Zug");
  assert.ok(rows().some((text) => text.includes(T["liste.nur_hier"])));
  await page.press("Weglegen: Kurve aus dem Zug");
  await page.says(T["liste.weggelegt"]);
  assert.deepEqual(await device.list("document"), []);
  assert.deepEqual(
    (await charts("&trash=1")).map(({ title }) => title),
    ["Kurve aus dem Zug"],
  );
  [...document.querySelectorAll(".p-toast button")].at(-1).click();
  await until(() => rows().some((text) => text.startsWith("Kurve aus dem Zug")), "Sie kommt nicht zurück");
  assert.deepEqual((await call("GET", `/documents/${ID}`)).draft.x, { from: 1990, to: 2020 });
});

test("ohne Netz weglegen, was es nur hier gibt: Erst nach einer Rückfrage ist es fort", async () => {
  await open();
  const device = await leave("Nur auf dem Gerät");
  const page = await open({ keep: true });
  preview.break("offline");
  await page.press("Weglegen: Nur auf dem Gerät");
  await page.see(T["liste.verwerfen_text"]);
  await page.press("Abbrechen");
  assert.deepEqual(await device.list("document"), [ID]);
});

test("die Kopie einer Grafik, die beim ersten Mal nicht ankommt, bleibt und geht von selbst ins Konto", async (t) => {
  await open();
  await leave("Vorlage");
  const page = await open({ keep: true });
  refuse(t, "createDocument", "offline");
  await page.press("Kopie: Vorlage");
  const title = T["liste.kopie_von"].replace("{titel}", "Vorlage");
  await until(() => rows().some((text) => text.startsWith(title)), "Die Kopie steht nicht da");
  await until(async () => (await charts()).some((one) => one.title === title), "Die Kopie kommt nie ins Konto");
});

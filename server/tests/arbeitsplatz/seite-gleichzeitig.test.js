// Ein Vorschlag vom letzten Besuch wartet noch auf die Leitung. Jemand öffnet ihn, und genau dann kommt sie zurück. Das steht in einer eigenen Datei: Nur beim
// ersten Öffnen lädt die Seite noch etwas nach, und nur dann dauert der Augenblick lange genug.

import assert from "node:assert/strict";
import { test } from "node:test";
import { call, field, FIRST, goTo, head, open, preview, T, type, until } from "./werkbank.js";

const { openDevice } = await import("../../../web/static/js/plattform/arbeitsplatz/geraet.js");
const readFiles = globalThis.fetch;
globalThis.fetch = async (address, ...more) => {
  if (String(address).endsWith("/plattform/modell.json")) await new Promise((resolve) => setTimeout(resolve, 200));
  return readFiles(address, ...more);
};
const inAccount = async () => (await call("GET", `/documents/${FIRST}`)).draft;

test("wer ihn öffnet, während er noch gespeichert wird, kann darin schreiben, und es kommt an", async () => {
  const page = await open();
  await page.see("Erste Idee");
  const { title, draft, revision, updated_at } = await call("GET", `/documents/${FIRST}`);
  const device = await openDevice("beispiel-g", { own: true, preview: true });
  const base = { revision, updated_at, state: { title, draft } };
  const mine = { title, draft: { ...draft, summary: "Vom letzten Mal." } };
  await device.write("document", FIRST, { kind: "proposal", base, mine, sent: null, aside: null, conflicts: [], changedAt: Date.now() });
  preview.break("offline");
  goTo("#gibtesnichtgibtesnicht");
  goTo("#");
  await page.see(T["liste.nur_hier"]);
  await page.press("Weglegen: Erste Idee"); // geht ohne Leitung nicht, aber ab jetzt hält ihn dieses Fenster
  await page.press(T["liste.weg_ja"]);
  await until(() => document.querySelector(".p-toast")?.textContent, "Die Seite sagt nicht, dass es nicht geht");
  goTo(`#${FIRST}`);
  preview.break("");
  window.dispatchEvent(new Event("online"));
  await until(async () => (await inAccount()).summary === "Vom letzten Mal.", "Es geht nicht von selbst ins Konto");
  assert.equal(head(), null, "noch lädt er");
  await until(() => head() && field("goal.text"), "Danach kann niemand darin schreiben");
  type(field("goal.text"), "Hier weiter.");
  await until(async () => (await inAccount()).goal.text.includes("Hier weiter."), "Danach speichert er nicht mehr");
});

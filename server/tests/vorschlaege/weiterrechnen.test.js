// «Selbst weiterrechnen»: Der Link trägt dieselbe Einstellung, der Rechner sagt, woher sie kommt, und wer sie ändert, hängt sie niemandem an.

import assert from "node:assert/strict";
import { test } from "node:test";
import { openPage, refuse } from "../hilfe/seite.js";

document.body.dataset.root = "/"; // Der Rechner liest das beim Laden
const { PROPOSALS, MODEL } = await import("../../../web/static/js/plattform/beispiele.js");
const { calculatorAddress } = await import("../../../web/static/js/plattform/vorschlaege/weiteradresse.js");
const { Rechenkern } = await import("../../../web/static/js/rechenkern.js");
const kern = await import("../../../web/static/js/kern.js");

const CODE = "K7M2QX";
const { content, result } = PROPOSALS.find(({ code }) => code === CODE);
const stored = result.runs.own ?? result.runs.base;
const known = { levers: Object.fromEntries(Object.keys(content.settings.values).map((id) => [id, { measure: true }])), assumptions: {} };
const files = {
  "plattform/modell": MODEL,
  "recht/regler": known,
  laeufe: { model: { base_year: stored.years.from } },
  stand: { version: MODEL.version },
  texte: {},
};

const asked = [];
let factor = 1;
let refusal = {}; // Szenario -> Antwort des Rechners, wenn er keine Zahlen liefert
globalThis.Worker = class {
  postMessage({ type, id, request }) {
    if (type === "start") return setImmediate(() => this.onmessage({ data: { type: "bereit" } }));
    asked.push({ type, request });
    const kept = type === "nebenbei" ? result.runs[request.based_on] : stored;
    const yearly = { fund_ratio: kept.yearly.fund_ratio.map((value) => value * factor) };
    const answer = (type === "nebenbei" && refusal[request.based_on]) || { ok: true, result: { yearly } };
    return setImmediate(() => this.onmessage({ data: { type: type === "rechnen" ? "ergebnis" : type, id, answer } }));
  }
};

/** Öffnet den Rechner über eine Adresse und lässt ihn einmal rechnen, so wie es die Seite selbst täte. */
async function calculator(address) {
  asked.length = 0;
  const url = new URL(address, "https://openahv.test");
  const page = await openPage("verwaltung", { files });
  const dialog = Object.assign(document.createElement("dialog"), { id: "woher" });
  dialog.append(Object.assign(document.createElement("button"), { id: "woher-zu" }));
  document.body.append(dialog); // gehört zu jeder Seite mit Zahlen
  await kern.start();
  const main = document.querySelector("main");
  main.replaceChildren(Object.assign(document.createElement("div"), { id: "rechner" }));
  const { start } = await import("../../../web/static/js/plattform/vorschlaege/weiterrechnen.js");
  const said = start(url.searchParams.get("vorschlag"), url.hash);
  const kernel = new Rechenkern(() => {});
  await kernel.start();
  await kernel.rechnen("base", { etwas: 1 }); // was die Person inzwischen verstellt hat
  await said;
  return page;
}

test("der Link enthält genau die Einstellung des Vorschlags, und der Rechner prüft genau diese nach", async () => {
  factor = 1;
  const address = calculatorAddress(known, content, `${CODE}/2`);
  const values = Object.fromEntries(new URLSearchParams(address.split("#")[1]));
  for (const [id, setting] of Object.entries(content.settings.values)) assert.deepEqual(JSON.parse(values[id]), setting, id);
  const page = await calculator(address);
  await page.see("Diese Einstellung stammt aus dem Vorschlag von Beispielperson A");
  await page.see("Er ist nicht von OpenAHV.");
  await page.see("Ihr Browser kommt beim Fonds auf dieselben Zahlen");
  const checks = asked.filter(({ type }) => type === "nebenbei").map(({ request }) => request);
  assert.deepEqual(
    checks,
    ["base", "low", "high"].map((scenario) => ({ based_on: scenario, values: content.settings.values })),
  );
});

test("rechnet der Browser anders, steht es im Rechner und lässt sich melden", async () => {
  factor = 1.01;
  const page = await calculator(calculatorAddress(known, content, `${CODE}/2`));
  await page.see("Hier stimmt etwas nicht.");
  await page.see("Unterschied melden");
});

test("bricht die Rechnung ab, ist das kein Unterschied. Verweigert das Modell ein Szenario, das abgelegt ist, schon", async () => {
  const address = calculatorAddress(known, content, `${CODE}/2`);
  factor = 1;
  for (const scenario of ["base", "low", "high"]) {
    refusal = { [scenario]: { ok: false, message: "out of memory" } };
    const page = await calculator(address);
    await page.see("liess sich nicht prüfen");
    page.hides("Hier stimmt etwas nicht.");
    page.hides("dieselben Zahlen wie der");
    page.hides("Unterschied melden");
  }
  refusal = { low: { ok: false, problems: [{ code: "out_of_range" }] } };
  const page = await calculator(address);
  await page.see("Hier stimmt etwas nicht.");
  refusal = {};
});

test("eine geänderte Einstellung gilt nie als jene der Person, und geprüft wird sie nicht", async () => {
  factor = 1;
  const page = await calculator(calculatorAddress(known, content, `${CODE}/2`).replace("2030", "2031"));
  await page.see("Diese Einstellung ist nicht mehr dieselbe wie im Vorschlag von Beispielperson A");
  page.hides("stammt aus dem");
  assert.ok(!asked.some(({ type }) => type === "nebenbei"));
});

test("Unsinn in der Adresse und ein verborgener Vorschlag stören den Rechner nicht", async (t) => {
  for (const spot of ["<b>x</b>", "K7M2QX/0", "../../x"]) await calculator(`/rechner?vorschlag=${encodeURIComponent(spot)}`);
  refuse(t, "getPublished", "not_found");
  await calculator(`/rechner?vorschlag=${CODE}`);
  assert.equal(document.querySelector("main").children.length, 1);
});

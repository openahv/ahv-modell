// Die Regler oder das Modell kommen beim ersten Mal nicht an. Das steht in einer eigenen Datei, weil der Browser jede Datei nur einmal holt: Nach dem ersten
// geglückten Laden käme alles aus dem Speicher.

import assert from "node:assert/strict";
import { test } from "node:test";
import { field, G, lost, machine, open, press, T, until } from "./werkbank.js";

test("laden die Regler nicht, geht das Schreiben trotzdem, und ein Knopf versucht es nochmals", async () => {
  lost.add("/daten/regler.json");
  await open(`#${G}`);
  const message = await until(() => [...document.querySelectorAll(".w-host .a-situation")].at(-1), "Die Seite sagt nichts");
  assert.ok(message.textContent.includes(T["sehen.regler_fehlen"]));
  assert.ok(field("goal.text"), "rechts lässt sich weiter schreiben");
  lost.clear();
  press(message, T["sehen.nochmals"]);
  await until(() => document.querySelector(".w-desk"), "Der zweite Versuch bringt nichts");
});

test("lädt das Modell nicht, lassen sich die Regler trotzdem stellen, und ein Knopf versucht es nochmals", async () => {
  // Die Prüfung davor hat das Modell geladen. Hier stürzt es ab, wie ohne Speicher.
  await open(`#${G}`);
  await until(() => document.querySelector(".w-desk"), "Die Regler laden nicht");
  await until(() => !document.querySelector(".w-wait"), "Das Modell antwortet nicht");
  machine.crash();
  const status = await until(() => document.querySelector(".w-status:not([hidden])"), "Vom Absturz steht nichts da");
  assert.ok(status.textContent.includes(T["sehen.modell_fehlt"]));
  press(status, T["sehen.nochmals"]);
  await until(() => status.hidden, "Der zweite Versuch bringt nichts");
});

test("stürzt das Modell mitten im Rechnen ab, wartet danach nichts ewig: Nach «Nochmals» rechnen Grafik und Begründung wieder", async () => {
  await open(`#${G}`);
  await until(() => document.querySelector(".w-desk") && !document.querySelector(".w-wait"), "Das Modell antwortet nicht");
  machine.ahead = 0;
  document.querySelector(".w-used .w-lever summary").click();
  await until(() => machine.ahead > 0, "Das Modell rechnet nicht im Voraus");
  machine.hold();
  const move = (to) => {
    const range = document.querySelector('.w-used .w-lever input[type="range"]');
    range.value = String(to);
    for (const name of ["input", "change"]) range.dispatchEvent(new Event(name, { bubbles: true }));
  };
  move(67);
  await until(() => machine.waiting.length > 0, "Es fragt niemand");
  machine.crash();
  machine.waiting.length = 0; // darauf antwortet niemand mehr
  machine.release();
  const status = await until(() => document.querySelector(".w-status:not([hidden])"), "Vom Absturz steht nichts da");
  move(68); // und die Person arbeitet weiter
  await until(() => [...document.querySelectorAll(".w-used .w-lever summary")][0].textContent.includes("68"), "Der Regler steht nicht dort");
  await new Promise((resolve) => setTimeout(resolve, 150)); // so lange wartet die Seite, bevor sie den Rechner fragt
  const before = machine.proposals;
  machine.ahead = 0;
  press(status, T["sehen.nochmals"]);
  await until(() => !document.querySelector(".w-old"), "Die Grafik kommt nicht mehr");
  await until(() => machine.ahead > 0, "Im Voraus rechnet es nicht mehr");
  await until(() => machine.proposals > before, "Die Begründung bekommt keine Zahlen mehr");
});

test("startet nach einem Absturz jemand anderes das Modell neu, gehört es auch wieder den Reglern", async () => {
  await open(`#${G}`);
  await until(() => document.querySelector(".w-desk") && !document.querySelector(".w-wait"), "Das Modell antwortet nicht");
  document.querySelector(".w-used .w-lever summary").click();
  machine.crash();
  const status = await until(() => document.querySelector(".w-status:not([hidden])"), "Vom Absturz steht nichts da");
  const range = document.querySelector('.w-used .w-lever input[type="range"]');
  range.value = "69"; // die Begründung rechnet neu und holt sich dafür einen neuen Rechner
  for (const name of ["input", "change"]) range.dispatchEvent(new Event(name, { bubbles: true }));
  await until(() => document.querySelector(".w-old"), "Die alte Zahl sieht aus wie eine fertige");
  await until(() => status.hidden, "Niemand startet das Modell neu");
  await until(() => !document.querySelector(".w-old"), "Die Grafik bleibt bei der alten Zahl");
});

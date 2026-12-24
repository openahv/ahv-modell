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

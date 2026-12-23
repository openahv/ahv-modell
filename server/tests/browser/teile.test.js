// Kleine Teile der Oberfläche, die ohne Browser prüfbar sind: Rechenaufgabe, Zahlen, Sätze.

import assert from "node:assert/strict";
import { test } from "node:test";
import { solvePuzzle } from "../../../web/static/js/plattform/raetsel.js";
import { fill } from "../../../web/static/js/plattform/texte.js";
import { formatDay, formatMoment, formatMonths, monthsOf, monthsPhrase } from "../../../web/static/js/plattform/zahlen.js";
import { checkPuzzle, newPuzzle } from "../../src/kern/raetsel.js";
import { newServer } from "../hilfe/server.js";

test("der Browser löst jede Rechenaufgabe des Servers, und jede Lösung gilt nur einmal", async () => {
  await newServer();
  for (let round = 0; round < 3; round += 1) {
    const solution = await solvePuzzle(await newPuzzle());
    assert.ok(solution.length <= 1500, `Lösung hat ${solution.length} Zeichen`);
    assert.equal(await checkPuzzle(solution), true);
    assert.equal(await checkPuzzle(solution), false);
  }
});

test("Monate: unter zehn auf halbe gerundet, darüber auf ganze", () => {
  const expected = {
    0: "0",
    0.2: "0",
    0.3: "½",
    1.2: "1",
    1.3: "1½",
    9.7: "9½",
    9.75: "10",
    13.6: "14",
    113.4: "113",
    1234: "1’234",
    "-0.2": "0",
    "-0.5": "−½",
    "-13.4": "−13",
  };
  for (const [value, text] of Object.entries(expected)) assert.equal(formatMonths(Number(value)), text, value);
});

test("der Satz zu den Monaten passt zur gerundeten Zahl", () => {
  const cases = [
    [15.8, "monate.reicht", "16"],
    [1.1, "monate.reicht_einen", "1"],
    [0.4, "monate.reicht_einen", "½"],
    [0.1, "monate.leer", "0"],
    [-0.1, "monate.leer", "0"],
    [-0.9, "monate.fehlt_einer", "1"],
    [-13.42, "monate.fehlen", "13"],
  ];
  for (const [value, key, number] of cases) assert.deepEqual(monthsPhrase(value), { key, number }, String(value));
  assert.equal(monthsOf(100), 12);
});

test("Tage und Zeiten gelten in der Schweiz, im Winter und im Sommer", () => {
  assert.equal(formatDay("2027-03-12T09:00:00.000Z"), "12.03.2027");
  assert.equal(formatDay("2027-06-30T22:30:00.000Z"), "01.07.2027");
  assert.equal(formatDay("2027-01-01"), "01.01.2027");
  assert.equal(formatDay(null), "");
  assert.equal(formatMoment("2027-01-12T09:05:00.000Z"), "12.01.2027, 10.05 Uhr");
  assert.equal(formatMoment("2027-07-12T09:05:00.000Z"), "12.07.2027, 11.05 Uhr");
});

test("Werte kommen in einen Satz, ein Punkt am Ende bleibt einer", () => {
  assert.equal(fill("Vorschlag von {name}, nicht von OpenAHV", { name: "Beispielperson A" }), "Vorschlag von Beispielperson A, nicht von OpenAHV");
  assert.equal(fill("Es kostet {preis}.", { preis: "2 Mrd. Fr." }), "Es kostet 2 Mrd. Fr.");
  assert.equal(fill("{fehlt}", {}), "{fehlt}");
  assert.equal(fill("{name}", { name: "{name} $& $1" }), "{name} $& $1");
});

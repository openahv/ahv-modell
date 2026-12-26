// Die Rechenaufgabe bei Andrang. Eigene Datei, weil das Lösen auch auf dem Laptop einige Sekunden dauert.

import assert from "node:assert/strict";
import { test } from "node:test";
import { solveChallenge } from "altcha-lib";
import { deriveKey } from "altcha-lib/algorithms/web/pbkdf2";
import { count } from "../../src/kern/index.js";
import { checkPuzzle, newPuzzle } from "../../src/kern/raetsel.js";
import { clock, db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { LIMITS } from "../../src/rahmen/aufrufe.js";
import { newServer } from "../hilfe/server.js";

const refusesLater = (promise, code) => assert.rejects(promise, (error) => error.code === code);

async function solve(task) {
  const challenge = JSON.parse(task);
  const solution = await solveChallenge({ challenge, deriveKey });
  return JSON.stringify({ challenge, solution });
}

test("Rechenaufgabe: nach fünf Meldungen verlangt, einmal gelöst gilt sie einmal", async () => {
  await newServer();
  for (let i = 0; i < 5; i += 1) await count("ticket", { connection: "a" });
  let task;
  await assert.rejects(count("ticket", { connection: "a" }), (error) => {
    task = error.task;
    return error.code === "task_needed" && typeof task === "string" && task.length < 1500;
  });
  const solution = await solve(task);
  assert.ok(solution.length <= 1500, `${solution.length} Zeichen`);
  await count("ticket", { connection: "a" }, { puzzle: solution });
  await refusesLater(count("ticket", { connection: "a" }, { puzzle: solution }), "task_needed");
});

test("Rechenaufgabe: Sie öffnet keine feste Grenze der Schnittstelle, auch wenn jede Anfrage eine neue Lösung mitbringt", async () => {
  await newServer();
  const puzzle = await solve(await newPuzzle());
  for (const [limit, { rules }] of Object.entries(LIMITS))
    for (const { per, max, seconds } of rules.filter((rule) => rule.then !== "puzzle")) {
      const passed = [];
      while (passed.length <= max) {
        await db.run("DELETE FROM counter WHERE name LIKE 'puzzle:%'"); // so gilt dieselbe Lösung wieder als neu, und niemand muss tausendmal rechnen
        await count(limit, { [per]: `${limit} ${seconds}` }, { puzzle }).then(
          () => passed.push(Date.parse(clock.now())),
          (error) => {
            assert.equal(error.code, "too_many", limit);
            advanceClock({ seconds: error.retryAfter });
          },
        );
      }
      const span = (passed.at(-1) - passed[0]) / 1000;
      assert.ok(span >= seconds, `${limit}: ${max + 1} Anfragen in ${span} Sekunden, erlaubt sind ${max} in ${seconds}`);
    }
});

test("Rechenaufgabe: Gefälschtes, Leichteres und Fremdes gilt nicht", async () => {
  await newServer();
  const task = await newPuzzle();
  const solution = JSON.parse(await solve(task));
  assert.equal(await checkPuzzle(null), false);
  assert.equal(await checkPuzzle("{}"), false);
  assert.equal(await checkPuzzle("kein json"), false);
  assert.equal(await checkPuzzle(JSON.stringify({ ...solution, solution: { ...solution.solution, derivedKey: "00".repeat(32) } })), false);
  const easier = structuredClone(solution);
  easier.challenge.parameters.keyPrefix = "00";
  assert.equal(await checkPuzzle(JSON.stringify(easier)), false);
  const longer = structuredClone(solution);
  longer.challenge.parameters.expiresAt += 1_000_000;
  assert.equal(await checkPuzzle(JSON.stringify(longer)), false);
  assert.equal(await checkPuzzle(JSON.stringify(solution)), true);
  await newServer(); // anderes Geheimnis
  assert.equal(await checkPuzzle(await solve(task)), false);
});

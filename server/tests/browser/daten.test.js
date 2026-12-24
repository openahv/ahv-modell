// Dateien aus daten/ holt eine Seite nur einmal, und nach einem Fehler nochmals.

import assert from "node:assert/strict";
import { test } from "node:test";

globalThis.document = { body: { dataset: { root: "../" } } };
const asked = [];
let answer = null;
globalThis.fetch = async (address) => {
  asked.push(address);
  return answer();
};
const { loadData } = await import("../../../web/static/js/plattform/daten.js");

test("zwei Stellen, die dieselbe Datei wollen, fragen zusammen einmal", async () => {
  answer = () => Response.json({ wert: 1 });
  const [first, second] = await Promise.all([loadData("fakten/eine"), loadData("fakten/eine")]);
  assert.deepEqual([first, second, await loadData("fakten/eine")], [{ wert: 1 }, { wert: 1 }, { wert: 1 }]);
  assert.deepEqual(asked, ["../daten/fakten/eine.json"]);
});

for (const [name, broken, status] of [
  ["ohne Netz", () => Promise.reject(new TypeError("Failed to fetch")), 0],
  ["ohne die Datei", () => Response.json({ error: "not_found" }, { status: 404 }), 404],
  ["bricht die Leitung mittendrin ab", () => new Response('{"wert": '), 200],
])
  test(`${name} heisst es «offline», und der nächste Versuch gelingt`, async () => {
    answer = broken;
    await assert.rejects(loadData(name), { name: "ApiError", code: "offline", status });
    answer = () => Response.json({ wert: 2 });
    assert.deepEqual(await loadData(name), { wert: 2 });
  });

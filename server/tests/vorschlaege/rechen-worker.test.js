// Der Rechner im Hintergrund holt ein Modul der Plattform erst, wenn es jemand braucht. Hier läuft der echte Worker der Seite mit einer gespielten Laufzeit.

import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, test } from "node:test";
import { pathToFileURL } from "node:url";

const SOURCE = '"""Beispiel"""\n';
const folder = mkdtempSync(join(tmpdir(), "openahv-worker-"));
after(() => rmSync(folder, { recursive: true, force: true }));
for (const name of ["js", "pyodide"]) mkdirSync(join(folder, name));
writeFileSync(join(folder, "package.json"), '{"type": "module"}');
writeFileSync(join(folder, "pyodide", "pyodide.mjs"), "export const loadPyodide = async () => globalThis.fakeRuntime;\n");
copyFileSync(new URL("../../../web/static/js/rechen-worker.js", import.meta.url), join(folder, "js", "rechen-worker.js"));

let written = [];
let fetched = [];
let answerFor = () => new Response(SOURCE);
const waiting = new Map();
const nothing = () => {};
const module = {
  double: (request) => JSON.stringify({ ok: true, value: JSON.parse(request).value * 2 }),
  broken: () => {
    throw new Error("Tippfehler im Modul");
  },
};
const functions = new Proxy({}, { get: () => nothing });
Object.assign(globalThis, {
  self: globalThis,
  fakeRuntime: {
    FS: { mkdirTree: nothing, writeFile: (path, content) => written.push([path, content]) },
    unpackArchive: nothing,
    runPythonAsync: async () => {},
    globals: { get: () => functions },
    pyimport: (name) => (name === "ahv_model.beispiel" ? module : null),
  },
  fetch: async (address) => {
    if (String(address).endsWith(".py")) {
      fetched.push(new URL(address).pathname.split("/").slice(-3).join("/"));
      return answerFor();
    }
    return new Response(new Uint8Array(1));
  },
  postMessage: (message) => waiting.get(message.id ?? message.type)?.(message),
});
const reply = (key) => new Promise((resolve) => waiting.set(key, resolve));
await import(pathToFileURL(join(folder, "js", "rechen-worker.js")));
const ready = reply("bereit");
globalThis.onmessage({ data: { type: "start", bytecode: false } });
await ready;

let count = 0;
function ask(call, request, name = "beispiel") {
  count += 1;
  const answer = reply(count);
  globalThis.onmessage({ data: { type: "zusatz", id: count, module: name, call, request } });
  return answer.then((message) => message.answer);
}
beforeEach(() => {
  written = [];
  fetched = [];
});

test("kommt statt des Moduls nichts oder eine Seite, scheitert nur diese Frage", async () => {
  for (const wrong of [() => new Response("", { status: 404 }), () => new Response("<!doctype html><title>Start</title>")]) {
    answerFor = wrong;
    const answer = await ask("double", { value: 1 });
    assert.equal(answer.ok, false);
    assert.match(answer.message, /beispiel/);
  }
  assert.deepEqual(written, []);
});

test("danach gelingt es, und das Modul kommt für viele Fragen einmal", async () => {
  answerFor = () => new Response(SOURCE);
  const answers = await Promise.all([1, 2, 3].map((value) => ask("double", { value })));
  assert.deepEqual(
    answers.map(({ value }) => value),
    [2, 4, 6],
  );
  await ask("double", { value: 4 });
  assert.deepEqual(fetched, ["daten/recht/beispiel.py"]);
  assert.deepEqual(written, [["/repo/src/ahv_model/beispiel.py", SOURCE]]);
});

test("ein Fehler im Modul kommt als Antwort zurück und nicht als Schweigen", async () => {
  assert.deepEqual(await ask("broken", {}), { ok: false, message: "Tippfehler im Modul" });
});

// Ein scheiternder Vergleich mit einem Knoten der Seite braucht mehr Speicher, als ein Laptop hat (siehe tests/hilfe/speicherwacht.js). Darum gehört ein
// Knoten nie in assert.equal. Sicher ist assert.ok(knoten === null).

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const TESTS = new URL("../", import.meta.url);
const COMPARES = /assert\.(?:equal|notEqual|strictEqual|notStrictEqual|deepEqual|notDeepEqual|deepStrictEqual)\(\s*([^\n]*)/g;
// Endet ein Teil des Vergleichs auf einen Knoten statt auf eine Eigenschaft davon?
const NODE =
  /(?:\.(?:activeElement|querySelector\([^()]*\)|getElementById\([^()]*\)|closest\([^()]*\)|parentElement|firstElementChild)|\.fieldOf\([^()]*\))\s*[,)]/;

test("kein Test vergleicht einen Knoten der Seite mit assert.equal", () => {
  const found = [];
  for (const name of readdirSync(TESTS, { recursive: true }))
    if (name.endsWith(".js") && !name.endsWith("knoten.test.js"))
      for (const [, rest] of readFileSync(new URL(name.replaceAll("\\", "/"), TESTS), "utf8").matchAll(COMPARES))
        if (NODE.test(rest)) found.push(`${name}: ${rest.slice(0, 80)}`);
  assert.deepEqual(found, []);
  assert.match("document.activeElement, knopf);", NODE);
  assert.match('host.querySelector("img"), null);', NODE);
  assert.doesNotMatch('host.querySelector("img").alt, "x");', NODE);
});

test("die Speicherwacht beendet einen Prozess, der nicht mehr aufhört, auch wenn er keine Uhr mehr zulässt", () => {
  const endless = "const kept = []; for (;;) kept.push(new Uint8Array(20_000_000).fill(1));";
  const { status, signal, stderr } = spawnSync(
    process.execPath,
    ["--import", new URL("hilfe/speicherwacht.js", TESTS).href, "--input-type=module", "--eval", endless],
    { cwd: fileURLToPath(TESTS), encoding: "utf8", timeout: 60_000, env: { ...process.env, SPEICHER_MB: "400" } },
  );
  assert.match(stderr, /Speicherwacht: \d+ MB sind zu viel/);
  assert.ok(status !== 0 || signal !== null);
});

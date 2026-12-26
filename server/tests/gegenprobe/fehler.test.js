// Zeigt jeder absichtliche Fehler noch auf genau eine Stelle? Nach einem Umbau tut er es oft nicht mehr, und dann beweist er nichts. Ob ein Test ihn auch
// merkt, sagt erst «npm run test:fehler», und das dauert lange.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { MISTAKES } from "./fehler.js";

const placeOf = (file) => new URL(`../../${file}`, import.meta.url);
const texts = new Map();
function textOf(file) {
  if (!texts.has(file)) texts.set(file, readFileSync(placeOf(file), "utf8"));
  return texts.get(file);
}

test("jeder absichtliche Fehler zeigt auf genau eine Stelle", () => {
  const lost = MISTAKES.filter(({ file, from }) => textOf(file).split(from).length !== 2).map(({ name, file }) => `${name} (${file})`);
  assert.deepEqual(lost, []);
});

test("jeder ändert etwas, heisst anders als die übrigen und nennt Tests, die es gibt", () => {
  assert.deepEqual(
    MISTAKES.filter(({ from, to }) => from === to).map(({ name }) => name),
    [],
  );
  const names = MISTAKES.map(({ name }) => name);
  assert.deepEqual(
    names.filter((name, place) => names.indexOf(name) !== place),
    [],
  );
  assert.deepEqual(
    MISTAKES.filter(({ tests }) => !tests.length || tests.some((file) => !existsSync(placeOf(file)))).map(({ name }) => name),
    [],
  );
});

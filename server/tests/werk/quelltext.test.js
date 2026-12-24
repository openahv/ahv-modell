// Regeln, die sich am Quelltext ablesen lassen.

import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../src/", import.meta.url));
const FILES = globSync("**/*.js", { cwd: root }).map((name) => [name.replaceAll("\\", "/"), readFileSync(`${root}/${name}`, "utf8")]);

test("kein Wert steht im SQL-Text, immer als Fragezeichen", () => {
  assert.ok(FILES.length > 30);
  const STARTS = "(?:SELECT|INSERT|UPDATE|DELETE|WITH|REPLACE)\\s";
  for (const [name, text] of FILES) {
    for (const [sql] of text.matchAll(new RegExp(`\`\\s*${STARTS}[^\`]*\``, "g"))) assert.ok(!sql.includes("${"), `${name}: ${sql.slice(0, 100)}`);
    assert.doesNotMatch(text, new RegExp(`["'\`]\\s*${STARTS}[^"'\`]*["'\`]\\s*\\+`), name);
  }
});

test("kein Suchtext steht in einem LIKE oder GLOB, D1 nimmt dort höchstens 50 Bytes an", () => {
  for (const [name, text] of FILES)
    assert.doesNotMatch(text, /\b(?:LIKE|GLOB) \?/i, `${name}: instr(lower(spalte), lower(?)) > 0 geht mit jeder Länge`);
});

test("Cloudflare kommt nur in src/plattform/ vor", () => {
  for (const [name, text] of FILES) {
    if (name.startsWith("plattform/") || ["index.js", "node.js"].includes(name)) continue; // die zwei Einstiege
    const code = text.replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, "");
    assert.doesNotMatch(code, /cloudflare:|\benv\.|\bcaches\.|\bctx\.|node:/, name);
  }
});

test("Uhr, Zufall und Umgebung kommen aus src/plattform/, damit Tests sie stellen können", () => {
  for (const [name, text] of FILES) {
    // Die Bibliothek für die Rechenaufgabe prüft den Ablauf mit der echten Uhr, darum braucht es sie dort auch.
    if (name.startsWith("plattform/") || ["node.js", "kern/raetsel.js"].includes(name)) continue;
    const code = text.replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, "");
    assert.doesNotMatch(code, /Date\.now\(|new Date\(\)|Math\.random|crypto\.(?:randomUUID|getRandomValues)|process\.env/, name);
  }
});

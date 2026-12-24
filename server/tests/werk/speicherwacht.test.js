// Ein Test, der den Speicher füllt, darf nur sich selbst beenden. Am 24.12.2026 riss einer den ganzen Laptop mit.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = new URL("../../", import.meta.url);
const read = (name) => readFileSync(new URL(name, root), "utf8").replaceAll("\r\n", "\n");

const HANGS = 300_000; // Millisekunden. Nur für einen Prozess, der nie endet. Auf einem ausgelasteten Laptop braucht allein das Laden eine Minute

/** Führt ein paar Zeilen mit der Wacht aus. Endet der Prozess nicht von selbst, gibt es keinen Rückgabewert. */
const run = (code, guard = ["--import", "./tests/hilfe/speicherwacht.js"]) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [...guard, "--input-type=module", "-e", code], {
      cwd: fileURLToPath(root),
      env: { ...process.env, SPEICHER_MB: "200" },
      stdio: ["ignore", "ignore", "pipe"],
    });
    let said = "";
    child.stderr.on("data", (piece) => {
      said += piece;
    });
    const limit = setTimeout(() => child.kill("SIGKILL"), HANGS);
    child.on("exit", (code) => {
      clearTimeout(limit);
      resolve({ code, said });
    });
  });

// Wächst ausserhalb von JavaScript, dort hilft die Grenze von Node nicht. Die Schleife lässt keine Uhr zu. Bei 1,5 GB hört sie auf, falls niemand eingreift.
const GREEDY = "const all = []; while (all.length < 300) { const end = Date.now() + 15; while (Date.now() < end); all.push(Buffer.alloc(5e6, 1)); }";

test("wer zu viel Speicher braucht, endet von selbst, auch ohne je zu warten", async () => {
  const { code, said } = await run(GREEDY);
  assert.notEqual(code, 0);
  assert.match(said, /Speicherwacht: \d+ MB sind zu viel/);
});

test("die Wacht hängt nicht am Befehl: Wer eine Seite oder einen Server braucht, hat sie", async () => {
  for (const needs of ["happy-dom", "./tests/hilfe/server.js"]) {
    const { code, said } = await run(`await import("${needs}"); ${GREEDY}`, []);
    assert.notEqual(code, 0, needs);
    assert.match(said, /Speicherwacht: \d+ MB sind zu viel/, needs);
  }
});

test("am Umweg für «happy-dom» führt nichts vorbei", async () => {
  const pages = await import("happy-dom");
  assert.equal(typeof pages.Window, "function");
  for (const name of globSync("{tests,werkzeuge,src}/**/*.js", { cwd: fileURLToPath(root) })) {
    if (/(?:happy-dom.index|speicherwacht\.test)\.js$/.test(name)) continue;
    assert.doesNotMatch(read(name.replaceAll("\\", "/")), /happy-dom-echt/, name);
  }
});

test("wer wenig braucht, merkt nichts davon, und die Wacht hält den Prozess nicht offen", async () => {
  const { code, said } = await run("await new Promise((resolve) => setTimeout(resolve, 300));");
  assert.deepEqual([code, said], [0, ""]);
});

test("jeder Befehl, der Tests oder den Server auf dem Laptop startet, hat die Wacht", () => {
  const { scripts } = JSON.parse(read("package.json"));
  const names = Object.keys(scripts).filter((name) => /^(?:test|dev|vorschau)/.test(name));
  assert.ok(names.length >= 6);
  for (const name of names) {
    const file = / ((?:tests|werkzeuge)\/\S+\.js)(?: |$)/.exec(scripts[name].replace(/--import \S+/, ""))?.[1];
    const watched =
      scripts[name].includes("--import ./tests/hilfe/speicherwacht.js") || (file && /^import ".*speicherwacht\.js";$/m.test(read(file)));
    assert.ok(watched, `npm run ${name}`);
  }
});

// Scheitert ein solcher Vergleich, schreibt Node für die Meldung jeden Knoten der Seite mit allem aus, was daran hängt. Das endet nie.
test("kein Test vergleicht einen Knoten der Seite mit assert.equal", () => {
  const NODE =
    /assert\.\w*[eE]qual\(\s*[\w.()]*(?:querySelector|getElementById|byId|closest)\((?:[^()]|\([^()]*\))*\)\s*,|assert\.\w*[eE]qual\([^\n]*\.activeElement\s*[,)]/;
  for (const name of globSync("tests/**/*.js", { cwd: fileURLToPath(root) })) {
    if (name.endsWith("speicherwacht.test.js")) continue;
    const found = read(name.replaceAll("\\", "/"))
      .split("\n")
      .find((line) => NODE.test(line));
    assert.ok(!found, `${name}: ${found?.trim()} Besser: assert.ok(a === b)`);
  }
  assert.match('assert.equal(form.querySelector(".p-form-error a"), null);', NODE);
  assert.match("assert.equal(document.activeElement, field);", NODE);
  assert.doesNotMatch('assert.equal(document.querySelector("h2").textContent, "Titel");', NODE);
});

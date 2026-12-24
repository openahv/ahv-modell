// Der gebaute Server und schnittstelle.yaml sagen dasselbe.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { PARTS } from "../../src/app.js";
import { CALLS, FORMS, LIMITS, STATUS } from "../../src/rahmen/aufrufe.js";
import { problemsOf } from "../../src/rahmen/formen.js";
import { derivedFiles, readInterface } from "../../werkzeuge/schnittstelle.js";

test("die abgeleiteten Dateien sind auf dem Stand von schnittstelle.yaml, auch im Browser (sonst: npm run erzeugen)", () => {
  for (const [target, text] of derivedFiles()) assert.equal(readFileSync(target, "utf8").replaceAll("\r\n", "\n"), text, target.pathname);
});

test("jeder Aufruf hat einen Ordner, und jeder Ordner gehört zu einem Baustein", () => {
  for (const call of CALLS) assert.ok(call.part in PARTS, `${call.id}: ${call.part}`);
  const folders = readdirSync(new URL("../../src/", import.meta.url), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !["kern", "plattform", "rahmen"].includes(entry.name))
    .map((entry) => entry.name);
  assert.deepEqual(folders.sort(), Object.keys(PARTS).sort());
});

test("kein Baustein beantwortet etwas, das nicht in der Schnittstelle steht oder einem anderen gehört", () => {
  const owner = Object.fromEntries(CALLS.map((call) => [call.id, call.part]));
  for (const [name, part] of Object.entries(PARTS)) {
    for (const [id, run] of Object.entries(part.routes)) {
      assert.equal(owner[id], name, `${id} steht in ${name}`);
      assert.equal(typeof run, "function");
    }
  }
});

test("jede Kennung und jede Adresse gibt es einmal", () => {
  assert.equal(new Set(CALLS.map((call) => call.id)).size, CALLS.length);
  assert.equal(new Set(CALLS.map((call) => `${call.method} ${call.path}`)).size, CALLS.length);
});

test("Rechte, Stufen, Grenzen und Schalter sind bekannte Wörter", () => {
  const rights = new Set(["visitor", "first_step", "member", "verified", "team", "service"]);
  const switches = FORMS.Status && readInterface().components.parameters.switch.schema.enum;
  for (const call of CALLS) {
    assert.ok(rights.has(call.right), `${call.id}: ${call.right}`);
    assert.ok([1, 2, 3].includes(call.stage), call.id);
    if (call.limit) assert.ok(call.limit in LIMITS, `${call.id}: ${call.limit}`);
    if (call.switch) assert.ok(switches.includes(call.switch), `${call.id}: ${call.switch}`);
    if (call.publicFrom) assert.equal(call.right, "visitor", call.id);
  }
});

test("über mehr als einen Tag zählt nur, was für alle zusammen gilt", () => {
  // Zähler je Person oder Anschluss heissen jeden Tag anders und verschwinden nach einem Tag.
  for (const [name, { rules }] of Object.entries(LIMITS))
    for (const { per, seconds } of rules) assert.ok(seconds <= 86_400 || per === "all", `${name} je ${per}`);
});

test("wer etwas ändert, bekommt eine Prüfung der Herkunft, und wer einen Inhalt schickt, eine Grenze der Grösse", () => {
  for (const call of CALLS) {
    if (call.method !== "GET") assert.ok(call.errors.includes(403), call.id);
    if (call.body) assert.ok(call.errors.includes(413) && call.errors.includes(422), call.id);
    if (call.limit) assert.ok(call.errors.includes(429), call.id);
    if (call.right !== "visitor") assert.ok(call.errors.includes(401) && call.errors.includes(403), call.id);
  }
});

test("kein Feld einer Anfrage lässt jemanden seine Rolle, seinen Status oder eine Bestätigung setzen", () => {
  const forbidden = new Set([
    "role",
    "status",
    "confirmed",
    "verified",
    "state",
    "public_edition",
    "decided_by",
    "computed_by",
    "owner_id",
    "member_id",
  ]);
  const walk = (form, path, seen = new Set()) => {
    if (!form || typeof form !== "object") return;
    if (form.$ref) {
      if (seen.has(form.$ref)) return;
      walk(FORMS[form.$ref], `${path}>${form.$ref}`, new Set([...seen, form.$ref]));
    }
    for (const [name, inner] of Object.entries(form.properties ?? {})) {
      // «role» in einer Interessenbindung ist die Rolle in einem Verein, nicht auf der Plattform.
      if (!path.endsWith(">Interest")) assert.ok(!forbidden.has(name), `${path}.${name}`);
      walk(inner, `${path}.${name}`, seen);
    }
    for (const inner of [form.items, ...(form.anyOf ?? []), ...(form.oneOf ?? []), ...(form.allOf ?? [])]) walk(inner, path, seen);
  };
  for (const call of CALLS) walk(call.body, call.id);
});

test("jede Anfrage lehnt unbekannte Felder ab, ausser dort, wo der Inhalt frei ist", () => {
  const free = new Set(["planFrei"]);
  for (const call of CALLS) {
    if (!call.body || free.has(call.id)) continue;
    const form = call.body.$ref ? FORMS[call.body.$ref] : call.body;
    assert.equal(form.additionalProperties, false, call.id);
    assert.ok(
      problemsOf(call.body, { gibt_es_nicht: 1 }).some((problem) => problem.field === "gibt_es_nicht"),
      call.id,
    );
  }
});

test("jeder Fehlercode hat einen Status, den die Form erlaubt", () => {
  const codes = FORMS.Error.properties.error.properties.code.enum;
  assert.deepEqual(Object.keys(STATUS).sort(), [...codes].sort());
  for (const [code, status] of Object.entries(STATUS)) assert.ok(status >= 400 && status < 600, code);
});

test("jede Form lässt sich prüfen, kein Wort ist unbekannt", () => {
  for (const [name, form] of Object.entries(FORMS))
    for (const value of [null, 1, "a", [], {}]) assert.ok(Array.isArray(problemsOf(form, value)), name);
});

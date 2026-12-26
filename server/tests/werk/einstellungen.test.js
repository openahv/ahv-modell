// Keine Vorschau und keine alte Fassung zeigt je echte Daten. Das hängt an ein paar Zeilen in wrangler.jsonc.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { readConfig } from "./einstellungen.js";

const config = readConfig();
const places = { echt: config, test: config.env.test, vorschau: config.previews };

test("jede Umgebung hat eigene Datenbanken, alle in der EU", () => {
  const ids = Object.values(places).flatMap((place) => place.d1_databases.map((entry) => entry.database_id));
  assert.equal(ids.length, 6);
  assert.equal(new Set(ids).size, 6);
  const names = Object.values(places).flatMap((place) => place.d1_databases.map((entry) => entry.database_name));
  assert.equal(new Set(names).size, 6);
  for (const place of Object.values(places)) {
    assert.deepEqual(
      place.d1_databases.map((entry) => [entry.binding, entry.migrations_dir, entry.jurisdiction]),
      [
        ["DB", "migrations", "eu"],
        ["STOP_LIST", "migrations-loeschliste", "eu"],
      ],
    );
    assert.equal(place.ratelimits[0].name, "BRAKE");
  }
});

test("alte Fassungen haben keine eigene Adresse, und der Server antwortet nur unter der richtigen", () => {
  for (const place of [config, config.env.test]) {
    assert.equal(place.workers_dev, false);
    assert.equal(place.preview_urls, false);
    assert.doesNotMatch(place.vars.OPENAHV_ADRESSEN, /\*/);
  }
});

test("niemand schaltet die Plattform hier ein, das steht nur in web/site.yaml", () => {
  for (const place of [config, config.env.test]) for (const name of ["OPENAHV_PLATTFORM", "OPENAHV_STUFE"]) assert.ok(!(name in place.vars), name);
  assert.equal(config.previews.vars.OPENAHV_PLATTFORM, "aus", "die Vorschau eines Zweigs ist öffentlich und unbeaufsichtigt");
});

test("kein geheimer Wert steht in der Datei, nur welche es braucht", () => {
  const text = JSON.stringify(config);
  const always = ["OPENAHV_GEHEIMNIS", "OPENAHV_POSTFACH_KENNWORT"];
  assert.deepEqual(config.secrets.required, [...always, "OPENAHV_ABLAGE_KENNUNG", "OPENAHV_ABLAGE_SCHLUESSEL"]);
  assert.deepEqual(config.env.test.secrets.required, always);
  assert.doesNotMatch(text, /[0-9a-f]{32}|[A-Za-z0-9_-]{40,}/);
});

test("jeder Wert, den es braucht, steht in der Anleitung für den Betrieb", () => {
  const guide = readFileSync(new URL("../../betrieb/README.md", import.meta.url), "utf8");
  const names = [...config.secrets.required, "OPENAHV_ABLAGE", "OPENAHV_KOPIE_FUER"];
  for (const name of names) assert.ok(guide.includes(`\`${name}\``), name);
  for (const name of ["OPENAHV_MAILSERVER", "OPENAHV_POSTFACH"]) assert.equal(config.vars[name], config.env.test.vars[name], name);
  assert.equal(config.env.test.vars.OPENAHV_ABLAGE, "keine");
  assert.notEqual(config.vars.OPENAHV_ABLAGE, "keine", "auf der echten Seite soll der Alarm kommen, bis es eine Sicherung gibt");
});

test("was der Server liest, steht in beiden Umgebungen, sonst fiele es erst nachts auf", () => {
  const root = new URL("../../src/", import.meta.url);
  const files = readdirSync(root, { recursive: true }).filter((name) => name.endsWith(".js"));
  const source = files.map((name) => readFileSync(new URL(name.replaceAll("\\", "/"), root), "utf8")).join("\n");
  const used = [...new Set(source.match(/OPENAHV_[A-Z_]+/g))].sort();
  const given = (place, ...more) => [...Object.keys(place.vars), ...place.secrets.required, "OPENAHV_PLATTFORM", "OPENAHV_STUFE", ...more].sort();
  assert.deepEqual(used, given(config));
  assert.deepEqual(used, given(config.env.test, "OPENAHV_ABLAGE_KENNUNG", "OPENAHV_ABLAGE_SCHLUESSEL"), "dort gibt es keine Kopie");
});

test("nur diese Wege starten den Server, und Cloudflare hält zu keiner Anfrage die Adresse fest", () => {
  assert.deepEqual(config.assets.run_worker_first, ["/api/*", "/vorschlag/*", "/person/*", "/grafik/*", "/folien/*"]);
  const local = readFileSync(new URL("../../src/node.js", import.meta.url), "utf8");
  const names = /DYNAMIC = \/\^\\\/\(\?:([a-z|]+)\)\\\/\//.exec(local)?.[1].split("|");
  assert.deepEqual(
    names?.map((name) => `/${name}/*`),
    config.assets.run_worker_first,
    "auf dem Laptop dieselben",
  );
  assert.equal(config.assets.not_found_handling, "404-page");
  assert.equal(config.observability.logs.invocation_logs, false);
  assert.equal(config.observability.redact_query_string, true);
});

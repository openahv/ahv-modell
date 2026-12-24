// Keine Vorschau und keine alte Fassung zeigt je echte Daten. Das hängt an ein paar Zeilen in wrangler.jsonc.

import assert from "node:assert/strict";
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
  assert.deepEqual(config.secrets.required, ["OPENAHV_GEHEIMNIS", "OPENAHV_SICHERUNG"]);
  assert.doesNotMatch(text, /[0-9a-f]{32}|[A-Za-z0-9_-]{40,}/);
});

test("nur diese Wege starten den Server, und Cloudflare hält zu keiner Anfrage die Adresse fest", () => {
  assert.deepEqual(config.assets.run_worker_first, ["/api/*", "/vorschlag/*", "/person/*", "/grafik/*", "/folien/*"]);
  assert.equal(config.assets.not_found_handling, "404-page");
  assert.equal(config.observability.logs.invocation_logs, false);
  assert.equal(config.observability.redact_query_string, true);
});

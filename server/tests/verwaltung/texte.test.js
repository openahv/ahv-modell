// In der Verwaltung hat alles einen Namen in Worten: jede Aufgabe, jede Menge, jede Handlung im Protokoll. Kommt in einem Baustein etwas dazu, sagt dieser
// Test, welcher Satz in verwaltung.yaml fehlt.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";
import { KINDS } from "../../../web/static/js/plattform/hilfe/arten.js";
import { hasContact, quoted } from "../../../web/static/js/plattform/verwaltung/oeffentlich.js";
import { hasGap, resultsFor, TEMPLATES, templatesFor } from "../../../web/static/js/plattform/verwaltung/vorlagen.js";
import { agoInWords, dueInWords } from "../../../web/static/js/plattform/verwaltung/zeit.js";
import { lastRuns } from "../../src/plattform/aufgaben.js";
import { allAmounts } from "../../src/rahmen/bausteine.js";
import { allSettings } from "../../src/verwaltung/einstellungen.js";
import { readSwitches } from "../../src/rahmen/schalter.js";
import { newServer } from "../hilfe/server.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const TEXTS = parse(read("../../../web/texts/de/plattform/verwaltung.yaml"));
const say = (key, values = {}) => TEXTS[key].replace(/\{([a-z_]+)\}/g, (_, name) => values[name]);
const has = (key) => assert.ok(TEXTS[key], `In verwaltung.yaml fehlt «${key}»`);

test("jede Aufgabe, jede Menge, jeder Schalter und jede Einstellung hat einen Namen", async () => {
  await newServer();
  for (const { name } of await lastRuns()) has(`lauf.${name}`);
  for (const { name } of await allAmounts()) {
    has(`menge.${name}`);
    has(`menge.${name}_folge`);
  }
  for (const name of Object.keys(await readSwitches())) has(`schalter.${name}`);
  for (const name of Object.keys(await allSettings())) has(`einstellung.${name}`);
});

test("jede Handlung im Protokoll steht in Worten da", () => {
  const source = ["src", "betrieb"]
    .flatMap((folder) =>
      readdirSync(new URL(`../../${folder}/`, import.meta.url), { recursive: true })
        .filter((name) => name.endsWith(".js"))
        .map((name) => read(`../../${folder}/${name.replaceAll("\\", "/")}`)),
    )
    .join("\n");
  const written = [...source.matchAll(/audit\(\s*[^,]+(?:\{[^}]*\})?,\s*"([a-z]+\.[a-z_]+)"/g)].map(([, name]) => name);
  const decided = [...source.matchAll(/\blog\(by, "([a-z_]+)"/g)].map(([, name]) => `account.${name}`);
  const editions = [...source.matchAll(/decideOn\(edition, "([a-z_]+)"/g)].map(([, name]) => `edition.${name}`);
  const tickets = ["answer", "ask", "close", "issue"].map((name) => `ticket.${name}`);
  assert.ok(written.length >= 20 && decided.length >= 8 && editions.length >= 5, "Der Test findet die Handlungen im Quelltext nicht mehr");
  for (const name of new Set([...written, ...decided, ...editions, ...tickets, "edition.statement", "edition.statement_gone"])) has(`tat.${name}`);
});

test("jede Vorlage hat Namen und Text, und was danach geschieht, passt zur Art", () => {
  for (const kind of Object.keys(KINDS)) {
    const names = templatesFor(kind);
    assert.ok(names.length >= 1, kind);
    for (const name of names) {
      has(`vorlage.${name}`);
      has(`vorlage.${name}_text`);
      const after = TEMPLATES[name];
      assert.ok(["ask", "open", ...resultsFor(kind)].includes(after), `${kind}: Nach «${name}» käme ${after}, das gibt es bei dieser Art nicht`);
    }
  }
  assert.equal(hasGap(TEXTS["vorlage.stimmt_text"]), true);
  assert.equal(hasGap("Siehe [1] und [Link]"), true);
  assert.equal(hasGap(TEXTS["vorlage.idee_text"]), false);
});

test("ein Satz aus der Meldung fällt auf, eigene Worte nicht", () => {
  const report = "Die Regler lassen sich auf dem Handy nicht verschieben. Ich tippe darauf, und nichts geschieht.";
  assert.equal(quoted("Meldung: Ich tippe darauf, und nichts geschieht!", [report]), "Ich tippe darauf und nichts");
  assert.equal(
    quoted("ich  TIPPE darauf und\nnichts geschieht", [report]),
    "ich TIPPE darauf und nichts",
    "Gross, klein und Satzzeichen zählen nicht",
  );
  assert.equal(quoted("Auf schmalen Bildschirmen reagieren die Schieber nicht auf Berührung.", [report]), null);
  assert.equal(quoted("Sie schrieb: Alles kaputt.", ["Alles kaputt"]), "Alles kaputt", "eine kurze Meldung zählt als Ganzes");
  assert.equal(quoted("Danke für den Hinweis", ["Danke"]), null, "ein einzelnes Wort ist kein Satz");
  assert.equal(quoted("Irgendetwas", [""]), null);
});

test("Mail, Telefon und AHV-Nummer fallen auf, Jahre und Beträge nicht", () => {
  for (const text of [
    "Fragen an person@beispiel.test bitte",
    "Rufen Sie 079 123 45 67 an",
    "Tel. +41 44 123 45 67",
    "0041791234567",
    "044/123 45 67",
    "+41 (0)79 123 45 67",
    "756.1234.5678.97",
  ])
    assert.equal(hasContact(text), true, text);
  for (const text of [
    "Von 2030 bis 2050 fehlen 13,5 Milliarden",
    "Rentenalter 65 statt 66, 8,7 Prozent",
    "Stand 95fcc7b, Fenster 375 mal 667",
    "10.12.2026, 08.30 Uhr",
  ])
    assert.equal(hasContact(text), false, text);
});

test("Fristen stehen in Worten da, gezählt in Tagen der Schweiz", () => {
  const now = new Date("2027-06-02T07:00:00.000Z"); // Mittwoch, 9 Uhr in der Schweiz
  const due = (time, urgency = "normal") => dueInWords(say, { due_at: time, urgency }, now);
  assert.equal(due("2027-06-02T18:30:00.000Z", "now"), "noch 11 Stunden");
  assert.equal(due("2027-06-02T08:15:00.000Z", "now"), "noch 1 Stunde");
  assert.equal(due("2027-06-02T07:20:00.000Z", "now"), "heute fällig");
  assert.equal(due("2027-06-02T06:00:00.000Z", "now"), "heute fällig", "eben abgelaufen");
  assert.equal(due("2027-06-02T20:00:00.000Z"), "heute fällig");
  assert.equal(due("2027-06-02T22:30:00.000Z"), "bis morgen", "nach Mitternacht in der Schweiz");
  assert.equal(due("2027-06-05T07:00:00.000Z"), "bis Samstag");
  assert.equal(due("2027-06-09T07:00:00.000Z"), "bis 09.06.2027");
  assert.equal(due("2027-06-01T07:00:00.000Z"), "seit gestern überfällig");
  assert.equal(due("2027-05-30T07:00:00.000Z", "now"), "seit 3 Tagen überfällig");
  assert.equal(agoInWords(say, "2027-06-01T21:59:00.000Z", now), "gestern");
  assert.equal(agoInWords(say, "2027-06-01T22:01:00.000Z", now), "heute");
  assert.equal(agoInWords(say, "2027-05-28T07:00:00.000Z", now), "vor 5 Tagen");
});

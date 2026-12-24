// Was wir über Meldungen versprechen, muss stimmen: Fristen auf der Datenschutzseite, im Fenster «Hilfe», in den Mails und in den Vorlagen des Teams. Ändert
// jemand nur den Code oder nur den Text, fällt es hier auf.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";
import { parse } from "yaml";
import { ALARMING, FOR_ALL_TO_READ, KEEP, KINDS, LEGAL, UNANSWERED } from "../../../web/static/js/plattform/hilfe/arten.js";
import { RESET_WAIT } from "../../src/konten/entscheide.js";
import { mails } from "../../src/meldungen/mails.js";
import { newServer } from "../hilfe/server.js";

const read = (path) => readFileSync(new URL(`../../../web/texts/de/plattform/${path}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const HELP = parse(read("hilfe.yaml"));
const TEAM = parse(read("verwaltung.yaml"));
const PRIVACY = read("seiten/datenschutz.md").replace(/ ?<!--.*?-->/g, "");
before(newServer); // eine Mail kennt die Adresse der Seite

test("wie lange Text, Verlauf und Adresse bleiben, steht überall gleich da", () => {
  assert.deepEqual(KEEP, { legal: 3 * 365, other: 365, email: 30 }, "ändert sich eine Frist, ändern sich auch die Sätze darunter");
  assert.match(
    PRIVACY,
    /Ein Jahr nach dem Abschluss löschen wir den Text, bei Beleidigung, Drohung und anderen Rechtsfällen nach drei Jahren\. Ihre Mail-Adresse löschen wir schon 30 Tage nach dem Abschluss\./,
  );
  assert.match(HELP["meldung.loeschtag_spaeter"], /^Ein Jahr nach dem Abschluss/);
  assert.match(HELP["meldung.loeschtag_drei"], /^Drei Jahre nach dem Abschluss/);
  assert.match(HELP["senden.mail_hinweis"], /30 Tage nach dem Abschluss löschen wir die Adresse/);
  assert.match(TEAM["vorlage.auskunft_text"], /die Adresse nach 30 Tagen und der Text nach einem Jahr/);
});

test("bis wann eine Antwort kommt, steht vor dem Senden richtig da", () => {
  const days = (name) => KINDS[name].days;
  for (const name of ["wrong_number", "wrong_answer", "broken", "barrier"]) assert.equal(days(name), 7, name);
  for (const key of ["senden.frist_woche", "hilfe.mensch"]) assert.match(HELP[key], /meist innert 7 Tagen/, key);
  assert.equal(days("feedback"), 14);
  assert.match(HELP["senden.frist_zwei"], /meist innert 14 Tagen/);
  for (const name of ["data_request", "security", "threat", "private_data", "identity"]) assert.equal(days(name), 1, name);
  assert.match(HELP["senden.frist_tag"], /innert 24 Stunden/);
  assert.match(mails.team_alarm({ count: 1 }).text, /Dafür haben wir 24 Stunden/);
});

test("wann sich eine Frage von selbst schliesst, steht überall gleich da", () => {
  assert.equal(UNANSWERED, 14);
  assert.match(HELP["meldung.frage_hinweis"], /schliessen wir die Meldung 14 Tage nach unserer Frage/);
  assert.match(TEAM["antwort.fragen"], /nach 14 Tagen/);
  assert.match(mails.ticket_question({ code: "K7M2QX", secret: "x" }).text, /in 14 Tagen/);
});

test("was dringend ist, sagt die Mail richtig, und ein zurückgesetzter Zugang braucht seine Wartezeit", () => {
  assert.equal(ALARMING, 3);
  assert.match(mails.team_alarm({ count: 2 }).text, /wenn drei Meldungen am selben Tag sagen, dass etwas nicht geht/);
  assert.equal(RESET_WAIT.hours, 72);
  for (const key of ["vorlage.zugang_text", "person.reset_factors_satz"]) assert.match(TEAM[key], /nach 72 Stunden/, key);
});

test("was öffentlich werden darf und was als Beleg bleibt, überschneidet sich nie", () => {
  for (const name of FOR_ALL_TO_READ) assert.equal(LEGAL.has(name), false, name);
  for (const name of Object.keys(KINDS)) assert.ok(HELP[`art.${name}`], `Die Art ${name} hat keinen Namen`);
});

test("wer gemeldet hat, bleibt bei uns, aber wir versprechen nie, dass es niemand herausfindet", () => {
  assert.match(PRIVACY, /Der betroffenen Person sagen wir von uns aus nicht, wer gemeldet hat\./);
  const all = [...Object.values(HELP), ...Object.values(TEAM), PRIVACY].join("\n");
  assert.equal(/nie, wer gemeldet hat|anonym/i.test(all), false);
});

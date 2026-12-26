// Was auf den Seiten steht, muss stimmen: Fristen, Einwilligungen, Namen von Knöpfen in den Mails. Ändert jemand nur den Code oder nur den Text, fällt es
// hier auf.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";
import { LOCKED_DAYS } from "../../src/kern/sicherung.js";
import { LIFE } from "../../src/kern/sitzung.js";
import { KEEP_DAYS } from "../../src/kern/loeschliste.js";
import { KEEP } from "../../src/konten/aufraeumen.js";
import { KEEP_CODES } from "../../src/konten/codes.js";
import { INVITED_FOR } from "../../src/konten/einladen.js";
import { WORDING } from "../../src/konten/einwilligung.js";
import { CONFIRMED_FOR, RESET_WAIT } from "../../src/konten/entscheide.js";
import { NEW_NAME } from "../../src/konten/eroeffnen.js";
import { ANSWER_DAYS } from "../../src/konten/fristen.js";
import { mails } from "../../src/konten/mails.js";
import { newServer } from "../hilfe/server.js";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const TEXTS = parse(read("../web/texts/de/plattform/konten.yaml"));
const PRIVACY_PAGE = read("../web/texts/de/plattform/seiten/datenschutz.md");
const PRIVACY = PRIVACY_PAGE.replace(/ ?<!--.*?-->/g, "");

/** Wie lange etwas bleibt, laut der Zeile auf der Datenschutzseite. */
const kept = (what) => {
  const row = PRIVACY.split("\n").find((line) => line.includes(`<dt>${what}</dt>`));
  assert.ok(row, `«${what}» fehlt auf der Seite`);
  return /<strong>(.*?)<\/strong>/.exec(row)[1];
};
const MONTHS = (days) => Math.round((days / 365) * 12);

test("die Fristen auf der Datenschutzseite sind die im Code", () => {
  assert.equal(kept("Adresse bei Ihrer Organisation"), `Bis zum Entscheid, höchstens ${KEEP.proof} Tage`);
  assert.equal(kept("Seite mit Ihrem Link"), `Solange die Bestätigung gilt, höchstens ${MONTHS(CONFIRMED_FOR.days)} Monate`);
  assert.equal(kept("Ein Nein zu Ihrer Bestätigung"), `${MONTHS(KEEP.refused)} Monate`);
  assert.equal(kept("Anmeldungen und Änderungen am Konto"), `${MONTHS(KEEP.event)} Monate`);
  assert.equal(kept("Einladungen"), `Bis Sie die Einladung einlösen, höchstens ${INVITED_FOR.days} Tage`);
  assert.match(PRIVACY, new RegExp(`Ein Konto ohne fertigen Zugang löschen wir nach ${KEEP.unfinished} Tagen`));
  assert.match(PRIVACY, new RegExp(`Waren Sie ${MONTHS(KEEP.unused)} Monate nicht mehr da`));
  // Die Aufgabe läuft jede Stunde, darum vergeht nach der Frist höchstens noch eine
  assert.match(PRIVACY, new RegExp(`löschen wir Ihre Adresse nach spätestens ${["", "", "zwei", "drei"][1 - KEEP_CODES.hours]} Stunden`));
  assert.match(
    PRIVACY,
    new RegExp(
      `Auf Ihrem eigenen Gerät gelten sie höchstens ${LIFE.own.most.days} Tage, auf einem fremden höchstens ${LIFE.foreign.most.hours} Stunden`,
    ),
  );
});

test("was im zweiten Cookie steht, steht auch auf der Datenschutzseite", () => {
  const written = [...read("../web/static/js/plattform/sitzung.js").matchAll(/writeMark\(`(\w+)\.\$\{(\w+)\}`/g)];
  assert.deepEqual(
    written.map(([, device, more]) => [device, more]),
    [
      ["eigen", "number"],
      ["fremd", "number"],
    ],
  );
  assert.match(PRIVACY, /Darin stehen «eigen» oder «fremd» für das Gerät und eine Zufallszahl\./);
});

test("schon in Stufe 1 steht da, was wir zu einem Konto speichern, denn das Team hat dann eines", () => {
  const first = PRIVACY_PAGE.split("\n")
    .filter((line) => !/<!--ab [23]-->/.test(line))
    .join("\n");
  for (const what of ["Mail-Adresse", "Zugang", "Anmeldungen und Änderungen am Konto", "Einladungen", "Sicherungen", "Liste des Gelöschten"])
    assert.ok(first.includes(`<dt>${what}</dt>`), `«${what}» fehlt in Stufe 1`);
  for (const words of ["zwei Cookies", "**Herunterladen:**", "**Löschen:**", `> ${TEXTS["einwilligung.account"]}`])
    assert.ok(first.includes(words), words);
  assert.equal(first.includes(TEXTS["einwilligung.publish"]), false, "veröffentlichen kann dann noch niemand");
});

test("wie lange jemand angemeldet bleibt und auf eine Antwort wartet, steht richtig auf den Seiten", () => {
  assert.match(TEXTS["anmelden.mein_geraet_text"], new RegExp(`bis zu ${LIFE.own.most.days} Tage angemeldet`));
  assert.equal(LIFE.foreign.idle.hours, 2);
  assert.match(TEXTS["anmelden.mein_geraet_text"], /nach zwei Stunden Pause/);
  assert.equal(LIFE.team.idle.hours, 1);
  for (const key of ["anmelden.mein_geraet_team", "fertig.team"]) assert.match(TEXTS[key], /nach einer Stunde Pause/, key);
  assert.equal(RESET_WAIT.hours, 72);
  for (const key of ["verloren.warten", "verloren.kein_code_text"]) assert.match(TEXTS[key], /drei Tagen?/, key);
  assert.equal(ANSWER_DAYS.verification, 4);
  for (const key of ["fertig.person_text", "beleg.warum"]) assert.match(TEXTS[key], /antwortet innert vier Tagen/, key);
  assert.match(TEXTS["beleg.link_bitten_text"], new RegExp(`Dafür haben Sie ${KEEP.proof} Tage`));
});

test("Sicherungen verschwinden in 30 Tagen, überall wo das steht", () => {
  // Gesperrt sind sie 26 Tage. Danach löscht der Speicher sie von selbst, das dauert höchstens drei Tage
  assert.ok(LOCKED_DAYS + 3 <= 30);
  assert.equal(kept("Sicherungen"), "Höchstens 30 Tage");
  for (const text of [TEXTS["loeschen.was"], TEXTS["loeschen.fertig_text"], mails.account_deleted.toString()])
    assert.match(text, /höchstens 30 Tagen?/);
});

test("das Protokoll des Teams lässt sich erst nach der Frist löschen, die auf der Seite steht", () => {
  assert.equal(kept("Handlungen des Teams"), "3 Jahre");
  assert.ok(KEEP.log > 3 * 365 && KEEP.log <= 3 * 365 + 7, "und danach verschwindet es auch");
  assert.equal(kept("Liste des Gelöschten"), `${KEEP_DAYS} Tage`);
  assert.match(read("migrations/0602_verwaltung.sql"), /audit_log_no_early_delete[\s\S]*?'-3 years'/);
});

// Wer den Wortlaut ändert, gibt ihm eine neue Fassung. Sonst stünde in der Datenbank, jemand habe etwas zugestimmt, das er nie gelesen hat.
// «2027-01» ist die erste. Bis zum Start hat ihr niemand zugestimmt, nur darum durfte sich ihr Wortlaut am 25.12.2026 noch ändern.
const AGREED = {
  "2027-01": { account: "7d2fb0f90a471fcf", publish: "a87851ebe799c492" },
};
test("jede Einwilligung steht wörtlich auf der Datenschutzseite, und ein neuer Wortlaut braucht eine neue Fassung", () => {
  for (const [purpose, version] of Object.entries(WORDING)) {
    assert.equal(TEXTS[`einwilligung.${purpose}_fassung`], version);
    const words = `${TEXTS[`einwilligung.${purpose}`]} ${TEXTS[`einwilligung.${purpose}_mehr`]}`;
    assert.ok(PRIVACY.includes(`> ${words}\n`), `Der Wortlaut von «${purpose}» auf der Seite ist ein anderer`);
    assert.equal(
      createHash("sha256").update(words).digest("hex").slice(0, 16),
      AGREED[version]?.[purpose],
      `Neuer Wortlaut für «${purpose}», aber die alte Fassung`,
    );
  }
});

test("wer noch keinen Namen hat, heisst auf Server und Seite gleich", () => {
  assert.equal(TEXTS["profil.noch_ohne_namen"], NEW_NAME);
});

test("jede Mail nennt nur Knöpfe und Abschnitte, die es auf den Seiten gibt", async () => {
  await newServer();
  const shown = new Set(
    readdirSync(new URL("../../../web/texts/de/plattform/", import.meta.url))
      .filter((name) => name.endsWith(".yaml"))
      .flatMap((name) => Object.values(parse(read(`../web/texts/de/plattform/${name}`)))),
  );
  shown.add("Konto und Sicherheit"); // Titel der Seite
  shown.add("Zustand"); // Seite der Verwaltung, kommt mit 134
  const data = {
    code: "123456",
    purpose: "signup",
    minutes: 10,
    token: "x",
    rule: "x",
    organisation: "Beispiel",
    days: 14,
    until: "2027-03-01T10:00:00.000Z",
    from: "2027-03-01T10:00:00.000Z",
    last: null,
  };
  for (const [name, write] of Object.entries(mails))
    for (const purpose of name === "code" ? ["signup", "unlock", "recovery", "change_email", "organisation"] : ["signup"]) {
      const { subject, text } = write({ ...data, purpose });
      for (const [, quoted] of `${subject}\n${text}`.matchAll(/«([^»]+)»/g))
        assert.ok(shown.has(quoted), `Die Mail «${name}» nennt «${quoted}», das steht auf keiner Seite`);
      assert.doesNotMatch(`${subject}\n${text}`, /[–—;ß]|undefined|null/, name);
    }
});

test("zu allem, was die Schnittstelle melden kann, gibt es einen Satz", () => {
  const { components } = parse(read("schnittstelle.yaml"));
  const words = (form, field) => {
    const found = form.properties?.[field] ?? form;
    return (found.enum ?? found.anyOf?.find((entry) => entry.enum)?.enum ?? []).filter(Boolean);
  };
  const { Verification, Interest } = components.schemas;
  const [, kinds] = /CREATE TABLE security_event[\s\S]*?kind IN \(([^)]*)\)/.exec(read("migrations/0102_konto.sql"));
  const expected = [
    ...words(Verification, "status")
      .filter((status) => status !== "pending")
      .map((status) => `beleg.${status}`),
    ...words(Verification, "place").map((place) => `weg.ort.${place}`),
    ...[...kinds.matchAll(/'([a-z_]+)'/g)].map(([, kind]) => `ereignis.${kind}`),
    ...words(Interest, "group").map((group) => `gruppe.${group}`),
  ];
  assert.ok(expected.length > 20, `nur ${expected.length} Wörter gefunden, heissen die Formen noch gleich?`);
  assert.deepEqual(
    expected.filter((key) => !TEXTS[key]),
    [],
  );
});

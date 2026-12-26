// Dieselben Anfragen an den nachgestellten Server im Browser und an den echten. Beide müssen gleich antworten, sonst baut jemand gegen etwas, das es
// nicht gibt. Jeder Baustein ergänzt hier seine Fälle, sobald sein Serverteil steht.

import assert from "node:assert/strict";
import { test } from "node:test";
import { answer, preview } from "../../../web/static/js/plattform/attrappe.js";
import { sample } from "../../../web/static/js/plattform/attrappe/dokumente.js";
import { MODEL, PROPOSALS } from "../../../web/static/js/plattform/beispiele.js";
import { setOutside } from "../../src/plattform/abruf.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { seed } from "../../werkzeuge/beispiele.js";
import { signIn } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";
import { FILES } from "../vorschlaege/hilfe.js";
import { DOCUMENTS } from "./gleich-dokumente.js";
import { ACCOUNT } from "./gleich-konten.js";
import { TICKETS } from "./gleich-meldungen.js";
import { PUBLISHED } from "./gleich-vorschlaege.js";

const G = "beispiel-g";
const A = "beispiel-a";
const NEW = "neue-notiz-beispiel-1";
const note = (more = {}) => ({ anchor: "entscheid:C-1.4", body: "Neu", model: { version: "1.1.0", commit: "a".repeat(40) }, revision: 0, ...more });
const save = (more, id = NEW) => ["PUT", `/notes/${id}`, note(more)];
const erase = ["DELETE", `/notes/${NEW}`];
const EARLY = "since=2000-01-01T00:00:00.000Z";
const shelf = (items) => ["PUT", "/shelf", { items }];

// [Name, wer, Schritte davor, Anfrage]. EIGEN und FREMD stehen für die Kennung eines eigenen und eines fremden Dokuments, GEMACHT für den Zeitpunkt der
// letzten Ersatzcodes.
const CASES = [
  ["Liste", G, [], ["GET", "/notes"]],
  ["Liste als Besuch", "", [], ["GET", "/notes"]],
  ["Liste gesperrt", "beispiel-j", [], ["GET", "/notes"]],
  ["Liste ohne «deleted», wenn niemand fragt", G, [save(), erase], ["GET", "/notes"]],
  ["Liste zu unbekanntem Vorschlag", G, [], ["GET", `/notes?document=gibt-es-nicht&${EARLY}`]],
  ["Liste zum eigenen Vorschlag", G, [], ["GET", "/notes?document=EIGEN"]],
  ["Liste mit leerem Vorschlag", G, [], ["GET", "/notes?document="]],
  ["«since» ist keine Zeit", G, [], ["GET", "/notes?since=gestern"]],
  ["«cursor» ist Unsinn", G, [], ["GET", "/notes?cursor=unsinn"]],
  ["unbekannte Angabe", G, [], ["GET", "/notes?farbe=blau"]],
  ["doppelte Angabe", G, [], ["GET", `/notes?${EARLY}&${EARLY}`]],
  ["mehr als fünfzig", G, Array.from({ length: 52 }, (_, index) => save({}, `viele-notizen-beispiel-${index}`)), ["GET", "/notes"]],
  ["falsche Methode", G, [], ["POST", "/notes", {}]],
  ["neu", G, [], save()],
  ["nochmals neu mit derselben Kennung", G, [save()], save()],
  ["ändern", G, [save()], save({ body: "Geändert", revision: 1 })],
  ["ändern mit altem Stand", G, [save(), save({ body: "Geändert", revision: 1 })], save({ body: "Alt", revision: 1 })],
  ["ändern, was es nicht gibt", G, [], save({ revision: 5 })],
  ["ändern, ohne den Vorschlag zu nennen", G, [save({ document: "EIGEN" })], save({ revision: 1 })],
  ["Kennung zu kurz", G, [], save({}, "kurz")],
  ["Kennung zu lang", G, [], save({}, "x".repeat(41))],
  ["Kennung mit kaputtem Prozent", G, [], ["DELETE", "/notes/%E0%A4%A"]],
  ["Kennung mit NUL", G, [], ["DELETE", `/notes/${"a".repeat(20)}%00`]],
  ["Kennung leer", G, [], ["DELETE", "/notes/"]],
  ["unbekanntes Feld", G, [], save({ owner_id: "x" })],
  ["kein Inhalt", G, [], ["PUT", `/notes/${NEW}`, null]],
  ["Inhalt ist eine Liste", G, [], ["PUT", `/notes/${NEW}`, []]],
  ["Text leer", G, [], save({ body: "" })],
  ["Text zu lang", G, [], save({ body: "x".repeat(4001) })],
  ["Text mit NUL", G, [], save({ body: "a\0b" })],
  ["zu gross", G, [], save({ anchor_detail: { text: "x".repeat(40_000) } })],
  ["Modell mit weiterem Feld", G, [], save({ model: { version: "1", commit: "a", data_as_of: "2025-12-31" } })],
  ["«seen» zu lang", G, [], save({ seen: { text: "x".repeat(500) } })],
  ["fremder Vorschlag", G, [], save({ document: "FREMD" })],
  ["Vorschlag gibt es nicht", G, [], save({ document: "gibt-es-nicht" })],
  ["dasselbe nochmals, weil die Antwort verloren ging", G, [save()], save()],
  ["etwas anderes mit altem Stand", G, [save()], save({ body: "Anders" })],
  ["löschen", G, [save()], erase],
  ["löschen mit Inhalt", G, [save()], [...erase, {}]],
  ["löschen mit dem jetzigen Stand", G, [save()], ["DELETE", `/notes/${NEW}?revision=1`]],
  ["löschen mit altem Stand", G, [save(), save({ body: "Geändert", revision: 1 })], ["DELETE", `/notes/${NEW}?revision=1`]],
  ["löschen mit einem Stand, den es nie gibt", G, [save()], ["DELETE", `/notes/${NEW}?revision=0`]],
  ["nochmals löschen", G, [save(), erase], erase],
  ["Fremdes löschen", A, [[G, save()]], erase],
  ["Fremdes ändern", A, [[G, save()]], save({ revision: 1 })],
  ["Kennung von jemand anderem", A, [[G, save()]], save()],
  ["Gelöschtes mit «since»", G, [save(), erase], ["GET", `/notes?${EARLY}`]],
  [
    "Gelöschtes anderer",
    A,
    [
      [G, save()],
      [G, erase],
    ],
    ["GET", `/notes?${EARLY}`],
  ],
  ["Gelöschtes neu anlegen", G, [save(), erase], save()],
  ["Merkliste", G, [], ["GET", "/shelf"]],
  ["Merkliste, noch leer", A, [], ["GET", "/shelf"]],
  ["Merkliste als Besuch", "", [], ["GET", "/shelf"]],
  ["Merkliste gesperrt", "beispiel-j", [], ["GET", "/shelf"]],
  ["Merkliste ersetzen", G, [], shelf(["fakt:babyboomer", "vorschlag:K7M2QX/2"])],
  ["Merkliste nach dem Ersetzen", G, [shelf(["fakt:babyboomer", "vorschlag:K7M2QX/2"])], ["GET", "/shelf"]],
  [
    "Merkliste umgeordnet und mit einem Eintrag zweimal",
    G,
    [shelf(["fakt:a", "fakt:b", "fakt:c"]), shelf(["fakt:c", "fakt:a", "fakt:c"])],
    ["GET", "/shelf"],
  ],
  ["Merkliste geleert", G, [shelf([])], ["GET", "/shelf"]],
  ["Merkliste einer anderen Person", A, [[G, shelf(["fakt:babyboomer"])]], ["GET", "/shelf"]],
  ["Merkliste mit etwas, das kein Verweis ist", G, [], shelf(["https://beispiel.test"])],
  ["Merkliste zu lang", G, [], shelf(Array.from({ length: 201 }, (_, index) => `fakt:a${index}`))],
  ["Merkliste ohne Inhalt", G, [], ["PUT", "/shelf", {}]],
  ["angemeldet", A, [], ["GET", "/session"]],
  ["angemeldet als Team", "beispiel-team", [], ["GET", "/session"]],
  ["angemeldet, aber gesperrt", "beispiel-j", [], ["GET", "/session"]],
  ["nicht angemeldet", "", [], ["GET", "/session"]],
  ...DOCUMENTS,
  ...ACCOUNT,
  ...TICKETS,
  ...PUBLISHED,
];

async function realServer() {
  const server = await newServer({
    now: "2027-06-01T08:00:00.000Z",
    pause: false,
    files: { ...FILES, "daten/plattform/modell.json": JSON.stringify(MODEL) },
  });
  await seed();
  const idOf = (code) => db.value("SELECT id FROM document WHERE code = ?", code);
  const cookies = {};
  setOutside(async () => new Response("")); // Kein Fall geht ins Netz
  return {
    own: await idOf("Q5KB9T"),
    foreign: await idOf("K7M2QX"),
    mailCode: () => server.mail.box.at(-1)?.data.digits ?? server.mail.box.at(-1)?.data.code,
    async send(who, [method, path, body = null]) {
      if (who) cookies[who] ??= await signIn(who);
      const result = await server.call(method, path, body, { cookie: cookies[who] ?? null });
      await server.settle(); // Mails gehen erst nach der Antwort hinaus
      advanceClock({ seconds: 1 });
      return result;
    },
  };
}
function fakeServer() {
  sample.isModelNew = false;
  preview.reset();
  return {
    own: "dokument-q5kb9t-beispiel",
    foreign: "dokument-k7m2qx-beispiel",
    mailCode: () => "123456",
    async send(who, [method, path, body = null]) {
      preview.be(who, { freshUntil: "2999-01-01T00:00:00.000Z" });
      await new Promise((resolve) => setTimeout(resolve, 2)); // damit zwei Änderungen nie dieselbe Zeit tragen
      return answer(method, path, body);
    },
  };
}

// Zeiten, zufällige Kennungen und Merkzeichen sind verschieden. Ihre Form und ihr Dasein müssen gleich sein.
const always = (word) => (value) => value && word;
const KNOWN = new Set(PROPOSALS.map(({ code }) => code));
const MOVING = {
  code: (value) => (/^[2-9A-HJKMNP-Z]{6}$/.test(value) && !KNOWN.has(value) ? "CODE" : value), // der eines neuen Dokuments ist zufällig
  id: (value) => (value.startsWith("beispiel-") || value === NEW ? value : "KENNUNG"),
  next: always("MERKZEICHEN"),
  registration: always("KENNUNG"),
  codes: always("ERSATZCODE"),
  secret: always("SCHLÜSSEL"),
  share_token: always("LINK"),
  uri: always("ADRESSE"),
  added_on: always("TAG"),
  gone_on: always("TAG"), // setzt die Datenbank mit ihrer eigenen Uhr
  text: (value) => value.replace(/^https:.*\/person\/\w+$/, "LINK ZURÜCK"),
  seen: always("STAND"),
};
function comparable(value, name = "") {
  if (Array.isArray(value)) return value.map((entry) => comparable(entry, name));
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, comparable(value[key], key)]),
    );
  if (typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value)) return "ZEIT";
  return typeof value === "string" && MOVING[name] ? MOVING[name](value) : value;
}

test("beide Server antworten auf dieselbe Anfrage gleich", async () => {
  const different = [];
  for (const [name, who, before, request] of CASES) {
    const results = [];
    for (const make of [fakeServer, realServer]) {
      const server = await make();
      let last = ""; // Kennung aus der letzten Antwort
      let made = "";
      const ticket = { code: "ZZZZZZ", secret: "", seen: "" }; // die letzte Meldung und ihr Stand beim Team
      const words = () => ({
        EIGEN: server.own,
        FREMD: server.foreign,
        MAILCODE: server.mailCode(),
        LETZTE: last,
        GEMACHT: made,
        NEUE: ticket.code,
        SCHLÜSSEL: ticket.secret,
        GESEHEN: ticket.seen,
      });
      const fill = (step) =>
        JSON.parse(JSON.stringify(step).replace(/EIGEN|FREMD|MAILCODE|LETZTE|GEMACHT|NEUE|SCHLÜSSEL|GESEHEN/g, (word) => words()[word]));
      for (const step of before) {
        const [person, what] = Array.isArray(step[1]) ? step : [who, step];
        const { body } = await server.send(person, fill(what));
        last = body?.share_token ?? body?.id ?? body?.registration ?? body?.passkeys?.[0]?.id ?? last;
        made = body?.made_at ?? made;
        if (body?.secret && body.code) Object.assign(ticket, body);
        ticket.seen = body?.details?.seen ?? ticket.seen;
      }
      const { status, body } = await server.send(who, fill(request));
      const known = { [server.own]: "EIGEN", [server.foreign]: "FREMD", [ticket.code]: "NEUE", ...(body?.secret ? { [body.code]: "NEUE" } : {}) };
      results.push(Object.entries(known).reduce((text, [from, to]) => text.replaceAll(from, to), JSON.stringify(comparable({ status, body }))));
    }
    if (results[0] === results[1]) continue;
    const place = Math.max(0, [...results[0]].findIndex((letter, index) => letter !== results[1][index]) - 60);
    different.push(`${name}\n  nachgestellt ${results[0].slice(place, place + 400)}\n  echt         ${results[1].slice(place, place + 400)}`);
  }
  assert.equal(different.length, 0, `\n${different.join("\n")}`);
});

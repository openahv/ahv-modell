// Die Fälle des Bausteins «oeffentlich» für gleich.test.js. EIGEN hat eine öffentliche Fassung, FREMD gehört jemand anderem. Die Reihenfolge der Liste fehlt
// hier, denn der nachgestellte Server mischt mit einem einfacheren Prüfwert.

import { PROPOSALS } from "../../../web/static/js/plattform/beispiele.js";

const G = "beispiel-g";
const A = "beispiel-a";
const own = PROPOSALS.find(({ code }) => code === "Q5KB9T");
const editions = "/documents/EIGEN/editions";
const submit = (more = {}) => [
  "POST",
  editions,
  { revision: 1, summary: "Kurz gesagt.", on_behalf: false, consent: { text_version: "2027-01" }, license: "CC-BY-4.0", ...more },
];
const save = (change, revision = 1) => {
  const next = { title: own.title, draft: structuredClone(own.content) };
  change(next);
  return ["PUT", "/documents/EIGEN", { ...next, revision }];
};
const newTitle = save((next) => {
  next.title = "Anderer Titel";
});
const newText = save((next) => {
  next.draft.turning_point = "Neu.";
});
const newComma = save((next) => {
  next.draft.turning_point = `${next.draft.turning_point ?? ""} ,`;
});
const newNumbers = save((next) => {
  next.draft.settings.values.vat_ahv_standard_rate_points.reform.value = 1.8;
});
const withdraw = (number, what = "published") => ["POST", `${editions}/${number}/withdraw`, { what }];
const hide = ["POST", "/admin/editions/Q5KB9T/1", { decision: "hide", rule: "respekt" }];
const share = (body) => ["PUT", "/documents/EIGEN/share", body];
const read = (path) => ["GET", `/public${path}`];
const mine = ["GET", "/documents/EIGEN"];

export const PUBLISHED = [
  ["Fassung: nur Text neu", G, [newText], submit({ revision: 2, change_note: "Ein Satz" })],
  ["Fassung: danach das Dokument", G, [newText, submit({ revision: 2 })], mine],
  ["Fassung: anderer Titel", G, [newTitle], submit({ revision: 2 })],
  ["Fassung: vorher weiss man, warum", G, [newTitle], mine],
  ["Fassung: andere Zahlen", G, [newNumbers], mine],
  ["Fassung: eine zweite ersetzt die wartende", G, [newTitle, submit({ revision: 2 }), submit({ revision: 2, summary: "Besser." })], mine],
  ["Fassung: veralteter Stand", G, [newTitle], submit()],
  ["Fassung: ohne Zusammenfassung", G, [], submit({ summary: " " })],
  ["Fassung: Einwilligung zu einem alten Wortlaut", G, [], submit({ consent: { text_version: "2020-01" } })],
  ["Fassung: für niemanden sprechen", G, [], submit({ on_behalf: true })],
  ["Fassung: mit einem Ergebnis", G, [], submit({ card: {} })],
  ["Fassung: fremdes Dokument", A, [], submit()],
  ["Fassung: ohne Bestätigung", "beispiel-i", [], submit()],
  ["Zurückziehen", G, [], withdraw(1)],
  ["Zurückziehen: danach das Dokument", G, [withdraw(1)], mine],
  ["Zurückziehen: nur die wartende", G, [newTitle, submit({ revision: 2 }), withdraw(2, "waiting")], mine],
  ["Zurückziehen mit einem alten Fenster", G, [newText, submit({ revision: 2 })], withdraw(2, "waiting")],
  ["Zurückziehen, was es nicht gibt", G, [], withdraw(9)],
  ["Link einschalten", G, [], share({ on: true })],
  ["Link ausschalten", G, [share({ on: true })], share({ on: false })],
  ["Link einschalten beim fremden", A, [], share({ on: true })],
  ["Entwurf hinter dem Link", "", [[G, share({ on: true })]], ["POST", "/public/shared", { token: "LETZTE" }]],
  ["Entwurf hinter einem falschen Link", "", [], ["POST", "/public/shared", { token: "gibt-es-nicht" }]],
  ["Nach dem Zurückziehen ist der Link weg", G, [share({ on: true }), withdraw(1)], mine],
  ["Nach dem Zurückziehen ein neuer Link", G, [share({ on: true }), withdraw(1)], share({ on: true })],
  [
    "Entwurf hinter dem Link nach dem Zurückziehen",
    "",
    [
      [G, share({ on: true })],
      [G, withdraw(1)],
    ],
    ["POST", "/public/shared", { token: "LETZTE" }],
  ],
  ["Nach dem Verbergen gibt es für diesen Stand keinen Link", G, [share({ on: true }), ["beispiel-team", hide]], share({ on: true })],
  ["Verborgen: das Dokument sagt, warum", G, [share({ on: true }), ["beispiel-team", hide]], mine],
  ["Verborgen und geändert: Es gibt wieder einen Link", G, [["beispiel-team", hide], newText], share({ on: true })],
  ["Verborgen und nur ein Komma dazu: kein Link", G, [["beispiel-team", hide], newComma], share({ on: true })],
  ["Vorschlag lesen", "", [], read("/documents/Q5KB9T")],
  [
    "Vorschlag lesen, zwei Fassungen",
    "",
    [
      [G, newText],
      [G, submit({ revision: 2 })],
    ],
    read("/documents/Q5KB9T"),
  ],
  [
    "Vorschlag lesen, alte Fassung",
    "",
    [
      [G, newText],
      [G, submit({ revision: 2 })],
    ],
    read("/documents/Q5KB9T?edition=1"),
  ],
  ["Vorschlag lesen, gibt es nicht", "", [], read("/documents/ZZZZZZ")],
  ["Vorschlag lesen, Fassung gibt es nicht", "", [], read("/documents/Q5KB9T?edition=7")],
  ["Vorschlag lesen, zurückgezogen", "", [[G, withdraw(1)]], read("/documents/Q5KB9T")],
  ["Vorschlag lesen, zurückgezogen und zitiert", "", [[G, withdraw(1)]], read("/documents/Q5KB9T?edition=1")],
  ["Vorschlag lesen, gelöscht", "", [[G, ["DELETE", "/documents/EIGEN"]]], read("/documents/Q5KB9T")],
  ["Liste ohne Art", "", [], read("/documents")],
  ["Liste, nichts gefunden", "", [], read("/documents?kind=proposal&lot=1&search=gibtesnicht")],
  ["Liste, ein Treffer", "", [], read("/documents?kind=proposal&lot=1&search=VIER%20schritten")],
  ["Liste, nach Regler", "", [], read("/documents?kind=proposal&lot=1&lever=federal_contribution_rate")],
  ["Liste, für eine Organisation", "", [], read("/documents?kind=proposal&lot=1&speaks_for=organisation")],
  ["Liste, ein Los, das es nicht gibt", "", [], read("/documents?kind=proposal&lot=0")],
  ["Profil", "", [], read("/people/beispielperson-g")],
  ["Profil, gibt es nicht", "", [], read("/people/niemand-hier")],
  ["Profil, nichts mehr öffentlich", "", [[G, withdraw(1)]], read("/people/beispielperson-g")],
  ["Nachrechnen als Person", G, [], ["GET", `/admin/compute?model_fingerprint=${"a".repeat(64)}`]],
];

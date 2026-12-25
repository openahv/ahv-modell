// Die Fälle des Bausteins «dokumente» für gleich.test.js. EIGEN hat eine öffentliche Fassung, FREMD gehört jemand anderem.

import { filled, proposal } from "../dokumente/vorschlag-beispiel.js";

const G = "beispiel-g";
const A = "beispiel-a";
const H = "beispiel-h"; // noch nicht bestätigt, also mit dem kleinen Platz
const ID = "neue-notiz-beispiel-1"; // dieselbe Kennung wie dort, damit der Vergleich sie stehen lässt
const make = (more = {}) => ["POST", "/documents", { id: ID, kind: "proposal", title: "Neu", draft: proposal(), ...more }];
const save = (summary, revision, more = {}) => ["PUT", `/documents/${ID}`, { title: "Neu", draft: proposal({ summary }), revision, ...more }];
const read = ["GET", `/documents/${ID}`];
const trash = ["DELETE", `/documents/${ID}`];
const restore = ["POST", `/documents/${ID}/restore`];
const erase = ["POST", `/documents/${ID}/erase`];
const states = ["GET", `/documents/${ID}/snapshots`];
const name = (revision, text) => ["PUT", `/documents/${ID}/snapshots/${revision}`, { name: text }];
const step = proposal().steps[0];
const others = (count) => [
  { ...step, alternatives: Array.from({ length: count }, (_, index) => ({ ...step.alternatives[1], id: `a${index + 1}` })) },
];

const RUN = { id: "r1", ref: "lauf:fund_months", setting: { scenario: "base", values: {} } };
const chart = (more = {}) => ({ format: 1, form: "line", x: { from: 2025, to: 2060 }, series: [RUN], marks: [], ...more });
const deck = (...slides) => ({ format: 1, slides: slides.map((slide, index) => ({ id: `f${index + 1}`, ...slide })) });

const many = (count, letters) =>
  Array.from({ length: count }, (_, n) => make({ id: `viele-dokumente-beispiel-${n}`, title: "", draft: filled(letters) }));
const put = (letters, revision, more = {}) => ["PUT", `/documents/${ID}`, { title: "Neu", draft: filled(letters), revision, ...more }];
const note = (id, body) => [
  "PUT",
  `/notes/${id}`,
  { anchor: "entscheid:C-1.4", body, model: { version: "1.1.0", commit: "a".repeat(40) }, revision: 0 },
];

export const DOCUMENTS = [
  ["Dokumente: Liste", G, [], ["GET", "/documents"]],
  ["Dokumente: Liste je Art", G, [], ["GET", "/documents?kind=chart"]],
  ["Dokumente: leerer Papierkorb", G, [], ["GET", "/documents?trash=1"]],
  ["Dokumente: Papierkorb", G, [make(), trash], ["GET", "/documents?trash=1"]],
  ["Dokumente: Liste nach dem Papierkorb", G, [make(), trash], ["GET", "/documents"]],
  ["Dokumente: «cursor» ist Unsinn", G, [], ["GET", "/documents?cursor=unsinn"]],
  ["Dokumente: «cursor» am Anfang der Zeit", G, [], ["GET", "/documents?cursor=2000-01-01T00:00:00.000Z~a"]],
  ["Dokumente: neu", G, [], make()],
  ["Dokumente: nochmals neu, weil die Antwort verloren ging", G, [make(), save("Weiter", 1)], make()],
  ["Dokumente: neu, liegt schon im Papierkorb", G, [make(), trash], make()],
  ["Dokumente: neu mit der Kennung von jemand anderem", A, [[G, make()]], make()],
  ["Dokumente: neu und ganz leer", G, [], make({ draft: { format: 1 } })],
  ["Dokumente: neu mit einer Wirkung", G, [], make({ draft: proposal({ steps: [{ ...step, effect: 84 }] }) })],
  ["Dokumente: dieselbe Kennung zweimal", G, [], make({ draft: proposal({ steps: [step, step] }) })],
  ["Dokumente: so viele andere Wege, wie gehen", G, [], make({ draft: proposal({ steps: others(20) }) })],
  ["Dokumente: ein anderer Weg zu viel", G, [], make({ draft: proposal({ steps: [...others(20), { ...step, id: "m2" }] }) })],
  [
    "Dokumente: zu viele Marken",
    G,
    [],
    make({ draft: proposal({ turning_point: Array.from({ length: 10 }, (_, n) => `[[need vat_points m1 20${60 + n}]]`).join() }) }),
  ], // prettier-ignore
  ["Dokumente: zu lang", G, [], make({ kind: "chart", draft: { format: 1, text: "x".repeat(200_000) } })],
  ["Dokumente: neue Grafik", G, [], make({ kind: "chart", draft: chart() })],
  ["Dokumente: Grafik mit einer eigenen Zahl", G, [], make({ kind: "chart", draft: chart({ values: [1] }) })],
  ["Dokumente: Grafik, gestapelt aus einem Lauf", G, [], make({ kind: "chart", draft: chart({ form: "stacked", series: [RUN] }) })],
  ["Dokumente: neue Folien", G, [], make({ kind: "deck", draft: deck({ layout: "chart", chart: chart() }) })],
  ["Dokumente: Folien ohne Folie", G, [], make({ kind: "deck", draft: deck() })],
  ["Dokumente: Folie mit falscher Grafik", G, [], make({ kind: "deck", draft: deck({ layout: "chart", chart: chart({ form: "torte" }) }) })],
  ["Dokumente: lesen", G, [make()], read],
  ["Dokumente: eigenes mit Fassung lesen, seither nichts geändert", G, [], ["GET", "/documents/EIGEN"]],
  ["Dokumente: fremdes lesen", G, [], ["GET", "/documents/FREMD"]],
  ["Dokumente: speichern", G, [make()], save("Zwei", 1)],
  ["Dokumente: dasselbe nochmals speichern", G, [make(), save("Zwei", 1)], save("Zwei", 1)],
  ["Dokumente: speichern mit altem Stand", G, [make(), save("Zwei", 1)], save("Drei", 1)],
  ["Dokumente: speichern mit einem Stand aus der Zukunft", G, [make()], save("Zwei", 7)],
  ["Dokumente: zwei Stände zusammenführen", G, [make()], save("Beide", 1, { aside: proposal({ summary: "Laptop" }) })],
  ["Dokumente: Verlauf danach", G, [make(), save("Beide", 1, { aside: proposal({ summary: "Laptop" }) })], states],
  [
    "Dokumente: nochmals zusammenführen, weil die Antwort verloren ging",
    G,
    [make(), save("Beide", 1, { aside: proposal({ summary: "Laptop" }) })],
    save("Beide", 1, { aside: proposal({ summary: "Laptop" }) }),
  ],
  [
    "Dokumente: der eigene Stand kommt auch dann in den Verlauf, wenn der andere gilt",
    G,
    [make(), save("Beide", 1, { aside: proposal({ summary: "Laptop" }) }), save("Beide", 3, { aside: proposal({ summary: "Handy" }) })],
    states,
  ],
  ["Dokumente: im Papierkorb speichern", G, [make(), trash], save("Zwei", 1)],
  ["Dokumente: in den Papierkorb", G, [make()], trash],
  ["Dokumente: nochmals in den Papierkorb", G, [make(), trash], trash],
  ["Dokumente: zurückholen", G, [make(), trash], restore],
  ["Dokumente: zurückholen, was nicht im Papierkorb liegt", G, [make()], restore],
  ["Dokumente: Öffentliches ist nach dem Zurückholen privat", G, [["DELETE", "/documents/EIGEN"]], ["POST", "/documents/EIGEN/restore"]],
  ["Dokumente: Fremdes zurückholen", G, [], ["POST", "/documents/FREMD/restore"]],
  ["Dokumente: endgültig löschen", G, [make(), trash], erase],
  ["Dokumente: nochmals endgültig löschen", G, [make(), trash, erase], erase],
  ["Dokumente: endgültig löschen, was nicht im Papierkorb liegt", G, [make()], erase],
  ["Dokumente: der Papierkorb danach", G, [make(), trash, erase], ["GET", "/documents?trash=1"]],
  ["Dokumente: endgültig Gelöschtes zurückholen", G, [make(), trash, erase], restore],
  ["Dokumente: unter der Kennung von endgültig Gelöschtem neu anlegen", G, [make(), trash, erase], make()],
  [
    "Dokumente: Fremdes endgültig löschen",
    A,
    [
      [G, make()],
      [G, trash],
    ],
    erase,
  ],
  [
    "Dokumente: Platz ist danach wieder da",
    H,
    [...many(5, 180_000), ["DELETE", "/documents/viele-dokumente-beispiel-0"], ["POST", "/documents/viele-dokumente-beispiel-0/erase"]],
    make({ draft: filled(180_000) }),
  ],
  ["Dokumente: Verlauf", G, [make(), save("Zwei", 1), save("Drei", 2)], states],
  ["Dokumente: ein früherer Stand", G, [make(), save("Zwei", 1)], ["GET", `/documents/${ID}/snapshots/1`]],
  ["Dokumente: der jetzige Stand steht nicht im Verlauf", G, [make(), save("Zwei", 1)], ["GET", `/documents/${ID}/snapshots/2`]],
  ["Dokumente: benennen", G, [make(), save("Zwei", 1)], name(1, "Vorher")],
  ["Dokumente: Verlauf nach dem Benennen", G, [make(), save("Zwei", 1), name(2, " Jetzt "), name(1, "Vorher"), name(1, "")], states],
  ["Dokumente: benennen, was es nicht gibt", G, [make()], name(5, "Vorher")],
  [
    "Dokumente: zu viele Namen",
    G,
    [make(), ...Array.from({ length: 20 }, (_, n) => [name(n + 1, "Name"), save(`Stand ${n}`, n + 1)]).flat()],
    name(21, "Noch einer"),
  ], // prettier-ignore
  ["Platz: ein Dokument mehr, als hineingeht", H, many(5, 180_000), make({ draft: filled(180_000) })],
  ["Platz: bestätigt geht es hinein", G, many(5, 180_000), make({ draft: filled(180_000) })],
  ["Platz: im vollen Konto länger speichern", H, [make({ draft: filled(60_000) }), ...many(5, 180_000)], put(120_000, 1)],
  ["Platz: im vollen Konto kürzer speichern", H, [make({ draft: filled(60_000) }), ...many(5, 180_000)], put(50_000, 1)],
  ["Platz: der Zwischenstand fehlt dann im Verlauf", H, [make({ draft: filled(60_000) }), ...many(5, 180_000), put(50_000, 1)], states],
  ["Platz: im vollen Konto einen Stand benennen", H, [make({ draft: filled(60_000) }), ...many(5, 180_000)], name(1, "Vorher")],
  [
    "Platz: im vollen Konto zwei Stände zusammenführen",
    H,
    [make({ draft: filled(60_000) }), ...many(5, 180_000)],
    put(60_000, 1, { aside: filled(60_000) }),
  ],
  ["Platz: alter Verlauf fällt weg", H, [make({ draft: filled(90_000) }), put(91_000, 1), ...many(4, 180_000)], many(5, 180_000)[4]],
  ["Platz: und ist danach fort", H, [make({ draft: filled(90_000) }), put(91_000, 1), ...many(4, 180_000), many(5, 180_000)[4]], states],
  ["Platz: ein benannter fällt nicht weg", H, [make({ draft: filled(90_000) }), name(1, "Bleibt"), ...many(4, 180_000)], many(5, 180_000)[4]],
  [
    "Platz: eine Notiz mehr, als hineingeht",
    H,
    [make({ draft: filled(100_000) }), ...many(5, 180_000), note("viele-notizen-beispiel-1", "🙂".repeat(3900))],
    note("viele-notizen-beispiel-2", "🙂".repeat(3900)),
  ],
];

// Orte: wie sie heissen, ob es sie noch gibt, und wie eine Textstelle ihren Satz wiederfindet oder sagt, dass er anders heisst.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Window } from "happy-dom";

const window = new Window({ url: "https://openahv.test/" });
for (const name of ["document", "location", "Node"]) Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
const modules = "../../../web/static/js/plattform/";
const SEARCH = {
  entries: [
    { a: "seite", t: "Start", u: "index.html" },
    { a: "seite", t: "Start: Der Fonds", u: "index.html#fonds" },
    { a: "quelle", t: "Finanzperspektiven", u: "annahmen.html#q-bsv_fp" },
    { a: "annahme", t: "Referenzalter Männer", u: "annahmen.html#p-reference_age_men" },
    { a: "annahme", t: "Unsichere Annahmen: Pflege", u: "rechner.html#u-pflege" },
    { a: "entscheid", t: "C-1.4 Wirkung eines höheren Referenzalters", u: "entscheide/C-1-erwerb.html#c-1-4" },
    { a: "begriff", t: "AHV", u: "entscheide/index.html#begriffe" },
  ],
};
const MOVES = { "quelle:alt": "quelle:aelter", "quelle:aelter": "quelle:bsv_fp", "quelle:weg": null };
let isOnline = false;
globalThis.fetch = async (address) => {
  if (!isOnline) throw new TypeError("offline");
  return Response.json(String(address).includes("anker") ? MOVES : SEARCH);
};
const { anchorOfAddress, findQuote, lookUp, openDirectory, quoteFrom, readAnchor, sectionOf } = await import(`${modules}arbeitsplatz/anker.js`);

test("ein Ort ist ein Name, auch mit einem Jahr", () => {
  assert.deepEqual(readAnchor("jahr:fund_ratio@2037"), { kind: "jahr", name: "fund_ratio", year: 2037 });
  assert.deepEqual(readAnchor("text:entscheide/C-1-erwerb#c-1-4"), { kind: "text", name: "entscheide/C-1-erwerb#c-1-4", year: null });
  assert.equal(readAnchor("irgendetwas"), null);
  const names = [
    ["annahmen.html#q-bsv_fp", "quelle:bsv_fp"],
    ["annahmen.html#p-reference_age_men", "regler:reference_age_men"],
    ["rechner.html#u-pflege", "annahme:pflege"],
    ["entscheide/C-1-erwerb.html#c-1-4", "entscheid:C-1.4"],
    ["index.html#fonds", "text:index#fonds"],
    ["grenzen.html", "text:grenzen"],
  ];
  for (const [address, anchor] of names) assert.equal(anchorOfAddress(address), anchor);
});

test("umgezogen, verschwunden, unbekannt: Jeder Fall sagt etwas anderes, und ohne Netz geht es beim nächsten Mal", async () => {
  await assert.rejects(openDirectory(), { code: "offline" });
  isOnline = true;
  const places = await openDirectory();
  const known = { isThere: true, title: "Finanzperspektiven", address: "annahmen.html#q-bsv_fp" };
  assert.deepEqual(lookUp(places, "quelle:bsv_fp"), { anchor: "quelle:bsv_fp", ...known });
  assert.deepEqual(lookUp(places, "quelle:alt"), { anchor: "quelle:bsv_fp", ...known }, "auch über zwei Umzüge");
  assert.equal(lookUp(places, "quelle:weg").isThere, false);
  assert.equal(lookUp(places, "regler:gibt_es_nicht").isThere, false);
  assert.equal(lookUp(places, "fakt:alter").isThere, true, "solche Orte stehen nicht im Verzeichnis, also behauptet niemand, dass es sie nicht gibt");
});

const PAGE = `<h1 id="start">Start</h1>
  <h2 id="fonds">Der Fonds</h2><p>Ohne Reform ist das Geld im <b>AHV-Fonds</b> 2045 aufgebraucht. Danach fehlt es.</p><p>Es fehlt viel.</p>
  <ul><li>Es fehlt</li><li>viel</li></ul><script>geheim</script><p data-extra>Knopf</p>
  <h2 id="ende">Das Ende</h2><p>Es fehlt nichts.</p>`;
function page(html = PAGE) {
  document.body.innerHTML = `<main>${html}</main>`;
  return sectionOf(document, "index#fonds");
}
/** Markiert einen Satz, so wie es die Maus täte, auch über mehrere Teile hinweg. */
function select(section, from, to) {
  const walker = document.createTreeWalker(section.parentElement, 4);
  const range = document.createRange();
  let isOpen = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!isOpen && node.data.includes(from)) {
      range.setStart(node, node.data.indexOf(from));
      isOpen = true;
    }
    if (isOpen && node.data.includes(to)) {
      range.setEnd(node, node.data.indexOf(to) + to.length);
      return range;
    }
  }
  return assert.fail("Das steht nicht da");
}

test("eine Textstelle merkt sich Wortlaut und Umgebung und findet sich wieder", () => {
  const section = page();
  const detail = quoteFrom(section, select(section, "Ohne Reform", "aufgebraucht."));
  assert.deepEqual(detail, {
    quote: "Ohne Reform ist das Geld im AHV-Fonds 2045 aufgebraucht.",
    before: "Der Fonds ",
    after: " Danach fehlt es. Es fehlt viel.",
  });
  const { range } = findQuote(section, detail);
  assert.equal(range.toString(), detail.quote);
});

test("zweimal derselbe Wortlaut: Die Umgebung entscheidet, und hilft sie nicht, sagt es die Notiz", () => {
  const section = page();
  const detail = quoteFrom(section, select(section, "Es fehlt viel", "viel"));
  assert.equal(detail.quote, "Es fehlt viel");
  assert.ok(findQuote(section, detail).range.startContainer.parentElement.localName === "p");
  const second = { quote: "Es fehlt viel", before: "Es fehlt viel. ", after: "" };
  assert.ok(findQuote(section, second).range.startContainer.parentElement.localName === "li", "auch über zwei Zeilen hinweg");
  assert.deepEqual(findQuote(section, { quote: "Es fehlt", before: "", after: "" }), { range: null, today: "Es fehlt" });
});

test("der Satz heisst anders oder ist weg: Die Notiz rutscht nirgends hin", () => {
  const section = page();
  const old = { quote: "Ohne Reform ist der AHV-Fonds 2049 leer.", before: "", after: "" };
  assert.deepEqual(findQuote(section, old), { range: null, today: "Ohne Reform ist das Geld im AHV-Fonds 2045 aufgebraucht." });
  assert.deepEqual(findQuote(section, { quote: "Hier stand ein Rezept für Suppe.", before: "", after: "" }), { range: null, today: null });
  // Im nächsten Abschnitt sucht niemand
  assert.deepEqual(findQuote(section, { quote: "Es fehlt nichts.", before: "", after: "" }).range, null);
  // Was nicht zur Seite gehört, liest niemand mit
  assert.equal(findQuote(section, { quote: "geheim", before: "", after: "" }).range, null);
  assert.equal(findQuote(section, { quote: "Knopf", before: "", after: "" }).range, null);
});

// Orte, an denen eine Notiz hängt, und ob es sie noch gibt. Ein Ort ist ein Name und keine Stelle auf dem Bildschirm:
//
//   regler:reference_age_men    jahr:fund_ratio@2037    grafik:fund_ratio         annahme:pflege     quelle:bsv_fp_2026    entscheid:C-1.4
//   baustein:g48213             vorschlag:K7M2QX/2      fakt:alter                text:index#die-wichtigsten-zahlen
//
// Nur bei Text genügt der Name nicht. Dort merkt sich die Notiz auch den Wortlaut mit dem, was davor und danach steht, und sucht ihn im selben Abschnitt.
// Findet sie ihn nicht mehr, sagt sie es. Eine Notiz rutscht nie still an eine andere Stelle.
//
// Heisst etwas neu, steht es in web/anker-umzug.yaml. Verschwindet ein Name ohne Eintrag dort, scheitert tests/test_web_anker.py.

import { loadData } from "../daten.js";

const FORM = /^([a-z]+):([^@]+)(?:@(\d{4}))?$/;

/** @returns {{ kind: string, name: string, year: number | null } | null} */
export function readAnchor(anchor) {
  const [, kind, name, year] = FORM.exec(anchor) ?? [];
  return kind ? { kind, name, year: year ? Number(year) : null } : null;
}

// ---- Alle Orte der Seite, aus dem Verzeichnis der Suche -------------------------------------------------------------------------------------------

const PARTS = { p: "regler", q: "quelle", r: "regler", u: "annahme" }; // die Seiten «annahmen» und «rechner» geben jedem Eintrag eine Kennung mit so einem Anfang
const PAGES = { p: "annahmen", q: "annahmen", r: "rechner", u: "rechner" };

/** Der Ort zu einer Adresse der Seite, zum Beispiel «annahmen.html#q-bsv_fp_2026». Ohne Kennung ist es die ganze Seite. */
export function anchorOfAddress(address) {
  const [page, id = ""] = address.split("#");
  const name = page.replace(/\.html$/, "");
  const [, letter, rest] = /^([pqru])-(.+)$/.exec(id) ?? [];
  if (letter && PAGES[letter] === name) return `${PARTS[letter]}:${rest}`;
  if (name.startsWith("entscheide/") && /^[a-z]-\d+-\d+$/.test(id))
    return `entscheid:${id.replace(/^([a-z])-(\d+)-(\d+)$/, (_, topic, a, b) => `${topic.toUpperCase()}-${a}.${b}`)}`;
  return `text:${name}${id ? `#${id}` : ""}`;
}

let directory = null;
/**
 * Das Verzeichnis aller Orte, einmal geladen. Ohne Netz wirft es ApiError «offline».
 * @returns {Promise<{ moved: (anchor: string) => string | null, find: (anchor: string) => { title: string, address: string } | null, knows: (kind: string) => boolean }>}
 *   moved: wie der Ort heute heisst, null heisst, es gibt ihn mit Absicht nicht mehr. knows: Stehen Orte dieser Art im Verzeichnis?
 */
export function openDirectory() {
  directory ??= Promise.all([loadData("suche"), loadData("plattform/anker")]).then(
    ([{ entries }, moves]) => {
      const places = new Map();
      for (const { a, t: title, u: address } of entries) {
        if (a === "begriff") continue; // alle Begriffe stehen am selben Ort
        const anchor = anchorOfAddress(address);
        if (!places.has(anchor)) places.set(anchor, { title, address });
      }
      const kinds = new Set(Array.from(places.keys(), (anchor) => readAnchor(anchor).kind));
      const moved = (anchor) => {
        let now = anchor;
        for (let step = 0; now in moves && step < 20; step += 1) now = moves[now];
        return now;
      };
      return { moved, find: (anchor) => places.get(anchor) ?? null, knows: (kind) => kinds.has(kind) };
    },
    (error) => {
      directory = null;
      throw error;
    },
  );
  return directory;
}

/**
 * Gibt es den Ort noch, wie heisst er heute, und wo steht er?
 * @param {Awaited<ReturnType<typeof openDirectory>>} places
 * @returns {{ anchor: string, isThere: boolean, title: string | null, address: string | null }} title und address nur, wenn das Verzeichnis ihn kennt
 */
export function lookUp(places, anchor) {
  const now = places.moved(anchor);
  if (now === null) return { anchor, isThere: false, title: null, address: null };
  const found = places.find(now);
  if (found) return { anchor: now, isThere: true, ...found };
  // Ein Abschnitt ohne Eintrag kann auf einer Seite stehen, die nicht im Verzeichnis ist. Die Seite selbst gibt es dann trotzdem.
  return { anchor: now, isThere: !places.knows(readAnchor(now)?.kind ?? ""), title: null, address: null };
}

// ---- Eine Stelle im Text --------------------------------------------------------------------------------------------------------------------------

const AROUND = 32; // Zeichen davor und danach
const MOST_QUOTED = 300;
const NOT_READ = "script, style, template, [data-extra]"; // was nicht zum Text der Seite gehört, auch die eigenen Knöpfe
const HEADING = /^H[1-6]$/;
const BLOCK = /^(P|LI|H[1-6]|DIV|DT|DD|TR|TD|TH|SECTION|DETAILS|SUMMARY|FIGURE|FIGCAPTION|UL|OL|DL|TABLE|BR)$/;

/** Alle Wörter ab einer Überschrift bis zur nächsten, oder die eines einzelnen Teils. Mehrere Abstände zählen als einer. */
function readSection(start) {
  const isHeading = HEADING.test(start.nodeName);
  const root = isHeading ? (start.closest("main") ?? document.body) : start;
  const walker = document.createTreeWalker(root, 5); // 5: Elemente und Text
  walker.currentNode = start;
  let text = "";
  const origin = []; // zu jedem Zeichen: der Knoten und die Stelle darin. Null bei einem Abstand zwischen zwei Absätzen
  const space = (place) => {
    if (text === "" || text.endsWith(" ")) return;
    text += " ";
    origin.push(place);
  };
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === 1) {
      if (isHeading && HEADING.test(node.nodeName) && node.id) break;
      if (BLOCK.test(node.nodeName)) space(null);
    } else if (!node.parentElement.closest(NOT_READ))
      for (let index = 0; index < node.data.length; index += 1)
        if (/\s/.test(node.data[index])) space([node, index]);
        else {
          text += node.data[index];
          origin.push([node, index]);
        }
  }
  return { text, origin };
}

/**
 * Merkt sich, was die Person markiert hat.
 * @param {Element} section Überschrift des Abschnitts oder der Teil, in dem es steht
 * @param {Range} range
 * @returns {{ quote: string, before: string, after: string } | null} null, wenn darin kein Wort steht
 */
export function quoteFrom(section, range) {
  const { text, origin } = readSection(section);
  const touched = new Map();
  const isInside = (place) => {
    if (place === null) return false;
    const [node, index] = place;
    if (!touched.has(node)) touched.set(node, range.intersectsNode(node));
    return touched.get(node) && /\S/.test(node.data[index]) && range.comparePoint(node, index) === 0 && range.comparePoint(node, index + 1) === 0;
  };
  const first = origin.findIndex(isInside);
  if (first < 0) return null;
  const last = Math.min(origin.findLastIndex(isInside), first + MOST_QUOTED - 1);
  return {
    quote: text.slice(first, last + 1),
    before: text.slice(Math.max(0, first - AROUND), first),
    after: text.slice(last + 1, last + 1 + AROUND),
  };
}

const common = (a, b) => {
  let length = 0;
  while (length < Math.min(a.length, b.length) && a[length] === b[length]) length += 1;
  return length;
};
const reversed = (text) => [...text].reverse().join("");
const wordsOf = (text) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);

// Steht der Satz nicht mehr da, ist vielleicht einer ähnlich. Er dient nur zum Vergleichen. Zu ihm gehört die Notiz erst, wenn die Person «Passt noch» sagt.
function mostSimilar({ text, origin }, quote) {
  const wanted = wordsOf(quote);
  const lines = origin.map((place, index) => (place === null ? "\n" : text[index])).join(""); // ein Titel gehört nicht zum Satz darunter
  let best = { share: 0.3, sentence: null };
  for (const sentence of lines.match(/[^.!?\n]+(?:[.!?](?=\S)[^.!?\n]*)*[.!?]*/g) ?? []) {
    const words = wordsOf(sentence);
    const both = [...wanted].filter((word) => words.has(word)).length;
    const share = both / (wanted.size + words.size - both);
    if (share > best.share) best = { share, sentence: sentence.trim() };
  }
  return best.sentence;
}

/**
 * Sucht den Wortlaut im Abschnitt.
 * @param {Element} section
 * @param {{ quote: string, before: string, after: string }} detail aus quoteFrom()
 * @returns {{ range: Range | null, today: string | null }} range: Er steht noch genau so da. Sonst ist `today`, was heute an seiner Stelle steht, oder null.
 *   Steht er mehrmals da und lässt sich nicht unterscheiden, ist range null und today derselbe Wortlaut
 */
export function findQuote(section, { quote, before, after }) {
  const read = readSection(section);
  const { text, origin } = read;
  const found = [];
  for (let place = text.indexOf(quote); place >= 0; place = text.indexOf(quote, place + 1))
    found.push({ place, fits: common(reversed(text.slice(0, place)), reversed(before)) + common(text.slice(place + quote.length), after) });
  if (found.length === 0) return { range: null, today: mostSimilar(read, quote) };
  found.sort((a, b) => b.fits - a.fits);
  if (found.length > 1 && found[0].fits === found[1].fits) return { range: null, today: quote };
  const [{ place }] = found;
  const [node, index] = origin[place + quote.length - 1];
  const range = document.createRange();
  range.setStart(...origin[place]);
  range.setEnd(node, index + 1);
  return { range, today: quote };
}

// ---- Eine andere Seite lesen ------------------------------------------------------------------------------------------------------------------------

/** Der Teil einer Seite, an dem ein Ort hängt. @param {Document | Element} root @param {string} name zum Beispiel «index#die-wichtigsten-zahlen» */
export function sectionOf(root, name) {
  const [, id = null] = name.split("#");
  if (id === null) return root.querySelector("main h1");
  return [...root.querySelectorAll("main [id]")].find((node) => node.id === id) ?? null;
}

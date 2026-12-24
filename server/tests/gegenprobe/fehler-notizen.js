// Absichtliche Fehler bei den Notizen im Browser, in der Suche mit Strg K, beim Nachlesen und bei den Tastenkürzeln. Aufbau wie in fehler.js.
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: Hier stehen Ausschnitte aus dem Quelltext.

const mistakesIn = (file, test) => (name, from, to, only) => ({
  name: `Notizbuch: ${name}`,
  file: `../web/static/js/plattform/arbeitsplatz/${file}.js`,
  from,
  to,
  tests: [`tests/${test}.test.js`],
  only,
});
const notebook = mistakesIn("notizbuch", "dokumente/notizbuch");
const anchors = mistakesIn("anker", "arbeitsplatz/anker");
const papers = mistakesIn("notizen", "arbeitsplatz/notizen");
const wiring = mistakesIn("zettel", "arbeitsplatz/notizen");
const everywhere = mistakesIn("ueberall", "arbeitsplatz/ueberall");
const marking = mistakesIn("markieren", "arbeitsplatz/ueberall");
const finding = mistakesIn("finden", "arbeitsplatz/finden");
const reading = mistakesIn("lesen", "arbeitsplatz/finden");
const keys = mistakesIn("tasten", "arbeitsplatz/finden");
const open = mistakesIn("offen", "arbeitsplatz/finden");

export const NOTES = [
  // ---- Zwei Geräte, ohne Leitung
  notebook("was das andere Gerät schrieb, geht verloren", "if (!isOwn) this.write(contentOf(current));", "", "zwei Geräte ändern"),
  notebook(
    "eine verlorene Antwort verdoppelt die Notiz",
    "const isOwn = tried.includes(current.body);",
    "const isOwn = false;",
    "Antwort ging verloren",
  ),
  notebook(
    "eine leere Notiz geht hinaus",
    "if (note.body.trim()) this.#wait(id, note, note.revision);",
    "if (true) this.#wait(id, note, note.revision);",
    "nie im Konto",
  ),
  notebook(
    "nach einem Absturz fehlt, was noch wartete",
    "      this.#waiting.set(id, entry);\n      this.#kept.set(id, entry);\n      if (entry.note)",
    "      if (entry.note)",
    "stürzt ab",
  ),
  notebook(
    "sie geht hinaus, bevor es ihren Vorschlag gibt",
    "if (entry.note?.document && !(await this.#isThere(entry.note.document))) return false;",
    "",
    "neuen Vorschlag",
  ),
  notebook("auf dem anderen Gerät gelöscht, hier noch da", "gone.push(...(answer.deleted ?? []));", "", "fünfhundert"),
  notebook("jedes Mal alles laden", "this.#asOf === null ? [] : [`since=", "true ? [] : [`since=", "fünfhundert"),
  // ---- Orte
  anchors(
    "ein verschwundener Ort gilt als da",
    "if (now === null) return { anchor, isThere: false,",
    "if (now === null) return { anchor, isThere: true,",
    "verschwunden",
  ),
  anchors(
    "steht der Satz zweimal da, gilt einfach der erste",
    "if (found.length > 1 && found[0].fits === found[1].fits)",
    "if (false)",
    "zweimal derselbe",
  ),
  anchors("ein ähnlicher Satz gilt als derselbe", "today: mostSimilar(read, quote) };", "today: quote };", "heisst anders"),
  wiring("ein weggelegter Teil: Die Notiz sagt nichts", "return isGone ? {", "return false ? {", "Ort fehlt"),
  // ---- Schreiben
  papers("wer sie leer schreibt, behält ein leeres Blatt", 'if (notebook.get(id)?.body.trim() === "") {', "if (false) {", "leeres Blatt"),
  papers("jeder Buchstabe wird eine eigene Notiz", "    node.dataset.key = id;\n", "", "zu einem Einwand"),
  papers("ein volles Blatt nimmt noch mehr an", "if (!node || fitsIn(node, event, MOST_LETTERS)) return;", "return;", "volles Blatt"),
  papers(
    "bei «Ziel» steht auch die Notiz zum Ziel eines anderen Vorschlags",
    "(note.document === null || !chosen.document || note.document === chosen.document)",
    "true",
    "anderen Vorschlags",
  ),
  wiring("aus der Notiz wird ein Grund, und der bisherige ist weg", "why ? `${why}\\n${text}` : text", "text", "in die Begründung"),
  // ---- Auf jeder anderen Seite
  everywhere(
    "eine Notiz aus einem Vorschlag fehlt bei ihrer Quelle",
    "if (note.document !== null) counts.set(",
    "if (false) counts.set(",
    "aus einem Vorschlag",
  ),
  everywhere("ein gesperrtes Konto bekommt den Knopf zum Schreiben", "const bubble = mayWrite\n", "const bubble = true\n", "gesperrtes Konto"),
  marking(
    "der Knopf erscheint auch neben Markiertem ausserhalb des Textes",
    "return root()?.contains(node) && !isField ? range : null;",
    "return range;",
    "Satz markieren",
  ),
  // ---- Suchen und nachlesen
  finding(
    "das Eigene steht hinter dem Rest",
    "ORDER.indexOf(a.name) - ORDER.indexOf(b.name)",
    "ORDER.indexOf(b.name) - ORDER.indexOf(a.name)",
    "das Eigene zuerst",
  ),
  finding(
    "Umlaute und Grossbuchstaben müssen stimmen",
    'folded: fold(`${item.title} ${item.text ?? ""}`)',
    'folded: `${item.title} ${item.text ?? ""}`',
    "Eigene|Notiz geht",
  ),
  reading("ein Link zur Quelle führt Code aus", 'source.url?.startsWith("https://")', "true", "eine Quelle"),
  reading("ein Skript der anderen Seite kommt mit", ".filter((node) => !node.matches(DROPPED))", "", "ein Entscheid"),
  reading("der nächste Entscheid steht auch da", "if (size !== null && size <= level) break;", "if (false) break;", "ein Entscheid"),
  keys("ein Buchstabe beim Schreiben löst etwas aus", "isWriting(event.target) || !lettersOn()", "!lettersOn()", "einzelne Buchstaben"),
  keys("abgeschaltete Kürzel gelten weiter", "isWriting(event.target) || !lettersOn()", "isWriting(event.target)", "einzelne Buchstaben"),
  open("der Beleg hängt nirgends", "if (id && owner) edit.attachEvidence(now.draft, owner, id);", "", "als Beleg"),
  open("der markierte Satz fehlt in der Notiz", "range ? { ...here, detail: quoteFrom(text, range) } : here", "here", "markierten Satz"),
];

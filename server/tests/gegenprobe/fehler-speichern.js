// Absichtliche Fehler beim Speichern im Browser: Gerät, Konto, zwei Geräte, Zurück. Aufbau wie in fehler.js.

const mistakesIn = (file, test) => (name, from, to, only) => ({
  name: `Speichern: ${name}`,
  file: `../web/static/js/plattform/${file}.js`,
  from,
  to,
  tests: [`tests/${test}.test.js`],
  only,
});
const merging = mistakesIn("arbeitsplatz/zusammenfuehren", "dokumente/zusammenfuehren");
const saving = mistakesIn("arbeitsplatz/speichern", "dokumente/speichern");
const device = mistakesIn("arbeitsplatz/geraet", "dokumente/geraet");
const session = mistakesIn("sitzung", "dokumente/geraet");
const leaving = mistakesIn("rahmen", "browser/rahmen");
const inBook = mistakesIn("arbeitsplatz/notizbuch", "dokumente/notizbuch");
const waiting = mistakesIn("arbeitsplatz/speichern", "dokumente/notizbuch");
const page = mistakesIn("arbeitsplatz/seite", "arbeitsplatz/seite");
const list = mistakesIn("arbeitsplatz/liste", "arbeitsplatz/seite");
const everywhere = mistakesIn("arbeitsplatz/ueberall", "arbeitsplatz/ueberall");
const signingOut = mistakesIn("arbeitsplatz/abmelden", "dokumente/geraet");
const writing = mistakesIn("arbeitsplatz/feld", "arbeitsplatz/schreiben");
const inNotes = mistakesIn("arbeitsplatz/notizen", "arbeitsplatz/notizen");
const RANDOM = "fünfhundert zufällige";

export const SAVING = [
  // ---- Zusammenführen
  merging("nur die eigene Fassung zählt", "    if (same(m, b)) return t;\n", "", "gilt beides"),
  merging("die andere Fassung gewinnt still", "if (!quiet(path)) conflicts.push(", "if (false) conflicts.push(", RANDOM),
  merging(
    "löscht einer, geht der Text des anderen verloren",
    'mineHere === NONE ? "theirs" : theirsHere === NONE ? "mine" : prefer',
    "prefer",
    "löscht eines",
  ),
  merging("ein Regler wird aus zwei Einstellungen gemischt", "    if (!whole(path)) {", "    if (true) {", "ein Stück"),
  merging(
    "ein eigener verlorener Stand gilt als Streit",
    "if (s !== NONE && same(t, s)) return m;",
    "",
    "niemand mit sich selbst|Streit mit sich selbst",
  ),
  merging(
    "Neues kommt immer ans Ende",
    "order.splice(index === 0 ? 0 : order.indexOf(second[index - 1]) + 1, 0, key)",
    "order.push(key)",
    "Reihenfolge",
  ),
  merging("umordnen wirkt nur auf einer Seite", "iMoved ? [mine2, theirs2] : [theirs2, mine2]", "[theirs2, mine2]", "Reihenfolge"),
  merging("weggenommene Belege kommen zurück", "t.filter((entry) => m.includes(entry) || !known.includes(entry))", "[...t]", "Listen von Namen"),
  // ---- Speichern
  saving(
    "«Gespeichert», obwohl im Konto vielleicht etwas anderes steht",
    " || this.#aside !== null || this.#sent !== null;",
    " || this.#aside !== null;",
    "vielleicht schon im Konto",
  ),
  saving("auf dem Gerät liegt es erst nach einer Minute", "device: 1000", "device: 60_000", "auf dem eigenen Gerät"),
  saving("auf einem fremden Gerät wartet es zehn Sekunden", "foreign: 3000", "foreign: 10_000", "auf einem fremden Gerät"),
  saving("jede Änderung geht sofort hinaus", "account: 10_000", "account: 100", "ununterbrochen schreibt"),
  saving("Gesendetes bleibt auf dem Gerät", '} else await this.#device.erase("document", this.#id);', "}", "nach einer Sekunde"),
  saving("abgemeldet fragt es weiter", "if (!STOPPED.has(this.#problem?.code))", "if (true)", "30 Minuten ohne Netz"),
  saving("ohne Netz gibt es auf", "if (PASSING.has(this.#problem.code)) this.#tryLater(this.#problem);", "", "niemand schreibt mehr"),
  saving(
    "nach einer verlorenen Antwort kommt gleich das Neue",
    "this.#sent ??= { ...this.#mine, aside: this.#aside, revision: this.#base?.revision ?? null };",
    "this.#sent = { ...this.#mine, aside: this.#aside, revision: this.#base?.revision ?? null };",
    "schon weitergearbeitet",
  ), // prettier-ignore
  saving("der eigene Stand geht beim Streit nicht mit", "    this.#aside = before.draft;\n", "", "zwei Geräte, 20 Versuche"),
  saving("beim Öffnen gilt immer die alte Fassung vom Gerät", 'prefer: newer ? "mine" : "theirs"', 'prefer: "mine"', "seit gestern"),
  saving("Streitfälle sind nach dem Neuladen weg", "if (this.#isDirty || this.#conflicts.length) {", "if (this.#isDirty) {", "seit gestern"),
  saving("«Zurück» nimmt mit, was vom anderen Gerät kam", "if (this.#undo.length) this.#undo.at(-1).open = false;", "", "«Zurück» nimmt nie weg"),
  saving(
    "«Zurück» stellt den ganzen alten Stand her",
    'merge(base, mine, this.#mine, { ...this.#rules, prefer: "mine" }).value',
    "mine",
    "«Zurück» nimmt nie weg",
  ),
  saving("jeder Buchstabe ist ein eigener Schritt", "if (goesOn)", "if (false)", "Zurück und Vor"),
  saving("eine vergebene Kennung ist das Ende", "else await this.#rename();", "else throw error;", "gehört schon etwas anderem"),
  saving(
    "beim Wiederherstellen geht der jetzige Stand verloren",
    'await this.name("", this.#base.revision)',
    "await Promise.resolve()",
    "wiederherstellen",
  ),
  saving("nach dem Übernehmen schreibt das alte Fenster weiter", "if (this.state.readOnly) return false;", "", "ein anderes Fenster"),
  // ---- Gerät, Abmelden
  device(
    "eine Person sieht, was der anderen gehört",
    "const keyOf = (kind, id) => [memberId, kind, id];",
    'const keyOf = (kind, id) => ["", kind, id];',
    "für jede Person",
  ),
  device("auf einem fremden Gerät bleibt etwas liegen", "own ? deviceStore : windowStore()", "deviceStore", "auf einem fremden"),
  device("Nachzählen legt eine Datenbank an", "if (!(await exists(DATABASE))) return 0;", "", "auf einem fremden"),
  device("ein offenes Fenster verhindert das Löschen", "        open.close();\n", "", "wer sich abmeldet"),
  session("nach dem Abmelden liegt noch alles da", "if (!isPreview()) forgetDevice();", "", "wer sich abmeldet"),
  session("jedes Gerät gilt als das eigene", 'markNow()?.startsWith("eigen") ?? false', "true", "ob es das eigene"),
  device(
    "wer sich abmeldet, nimmt das Ungesendete einer anderen Person mit",
    "if (key[0] !== memberId) await othersStore.write",
    "if (false) await othersStore.write",
    "einer anderen Person",
  ),
  device("was jemand liegen liess, bleibt für immer auf dem Gerät", ".since + KEEP <= Date.now())", ".since + KEEP <= 0)", "dreissig Tage"),
  device("mit dem Alten verschwindet auch das Neue", ".since + KEEP <= Date.now())", ".since > 0)", "dreissig Tage"),
  device("beim Umziehen gewinnt der ältere Stand", "if ((await deviceStore.read(key)) === null) await", "await", "einer anderen Person"),
  signingOut("beim Abmelden zieht nichts um", "if (member && !isPreview()) await keepOthers(member.id).catch(() => {});", "", "einer anderen Person"),
  // ---- Zweite Runde: übernehmen, während etwas noch lädt oder unterwegs ist
  {
    ...waiting(
      "wer einen Vorschlag gerade holt, merkt nicht, dass ihn ein anderes Fenster übernimmt",
      "    if (isLost) made.close();\n",
      "",
      "inzwischen auf das Gerät",
    ),
    tests: ["tests/dokumente/uebernehmen.test.js"],
  },
  {
    ...waiting("das Dokument erfährt erst nach dem Speichern, wem es gehört", "    onMade(draft);\n", "", "inzwischen auf das Gerät"),
    tests: ["tests/dokumente/uebernehmen.test.js"],
  },
  saving(
    "was nur im Fenster steht, ist weg, sobald es anderswo im Papierkorb liegt",
    '!(isStuck && place === "device")',
    "!isStuck",
    "fremden Gerät steht es nur",
  ),
  saving("nach dem Übernehmen hört das alte Fenster zu früh auf", "!draft.isClosed &&", "!draft.state.readOnly &&", "auch das Letzte unterwegs"),
  inBook(
    "nach vielen Versuchen vergisst eine gelöschte Notiz, dass der Text ihr eigener war",
    "    if (!entry.tried.includes(body)) entry",
    "    entry",
    "gelöscht bleibt gelöscht",
  ),
  mistakesIn("arbeitsplatz/schreiben", "arbeitsplatz/schreiben")(
    "nach einem Klick auf «Zurück» gibt es kein «Vor»",
    "const isSame = edit.textAt(draft.content, place) === text;",
    "const isSame = true;",
    "geht «Vor»",
  ),
  // ---- Was vom letzten Besuch liegen blieb, und weglegen
  inBook(
    "eine gelöschte Notiz kommt nach dem Neuladen wieder",
    " || waiting.tried.includes(note.body)) return;",
    ") return;",
    "gelöscht bleibt gelöscht",
  ),
  waiting("eine Notiz geht ihrem neuen Vorschlag voraus", "return known === null || known.base !== null;", "return true;", "nur auf dem Gerät"),
  page(
    "was liegen blieb, wartet, bis jemand es öffnet",
    "for (const { id } of await leftOn(device)) await bring(id).catch(() => {});",
    "",
    "vom letzten Besuch",
  ),
  page("die Seite fragt nicht, ob der Vorschlag einer Notiz schon im Konto ist", ": isInAccount(device, id));", ": true);", "vom letzten Besuch"),
  everywhere("auf anderen Seiten bleibt es liegen", "  sendLeft(member, device, { except: OWN_KIND[pageName()] });\n", "", "Liegengebliebenes"),
  {
    ...saving("eine Grafik vom Gerät folgt den Regeln der Vorschläge", '(await import("../grafiken/regeln.js")).rules', "PROPOSAL", "ein Stück"),
    tests: ["tests/arbeitsplatz/ueberall.test.js"],
  },
  {
    ...saving("eine Grafik vom Gerät wartet auf ihrer eigenen Seite, bis jemand sie öffnet", "found === kind", "false", "geht mit der Liste"),
    file: "../web/static/js/plattform/grafiken/werkbank.js",
    tests: ["tests/arbeitsplatz/liste-grafiken.test.js"],
  },
  {
    ...saving("der Kopf nimmt der Seite der Grafiken ihr Dokument weg", "    if (kind === except) continue;\n", "", "nimmt ihr nichts weg"),
    tests: ["tests/arbeitsplatz/ueberall.test.js"],
  },
  everywhere("auf anderen Seiten steht nicht dabei, von wem es kommt", "  standFor(member.id);\n", "", "die Kennung der Person"),
  everywhere("läuft die Sitzung ab, gehört Wartendes niemandem mehr", "if (now || elsewhere) standFor", "standFor", "die Kennung der Person"),
  list(
    "ein gesperrtes Konto liest nur eine Fehlermeldung",
    "if (!mayWrite) return { items: joined([], waiting), gone: [] };",
    "",
    "gesperrtes Konto erfährt",
  ),
  list("ein gesperrtes Konto erfährt nicht, wo seine Arbeit ist", 'href: "/konto"', 'href: "/"', "gesperrtes Konto erfährt"),
  list(
    "was nur auf dem Gerät eines gesperrten Kontos liegt, verschwindet",
    "items: joined([], waiting), gone: [] };",
    "items: [], gone: [] };",
    "gesperrtes Konto nur",
  ),
  list("ohne Leitung gilt jeder Vorschlag als neu", "changedAt, isNew: base === null }", "changedAt, isNew: true }", "ohne Verbindung weglegen"),
  list("weglegen nimmt Ungesendetes mit", "      await entry?.draft.send();\n", "", "ohne Verbindung weglegen|geht zuerst hinein"),
  list(
    "die Zeile sagt nach dem Speichern noch «nur auf diesem Gerät»",
    "Object.assign(row.one, { isWaiting: false,",
    "Object.assign(row.one, {",
    "vom letzten Besuch",
  ),
  writing("beim Drücken der Maus verrutscht, was sie treffen will", "(isDown ? waiting.push(run) : run())", "run()", "aus einem Feld heraus"),
  mistakesIn("arbeitsplatz/abgleich", "arbeitsplatz/abgleich")(
    "«Zahl einfügen» rutscht ans Ende",
    "(used.has(next) || isExtra(next))",
    "used.has(next)",
    "dazugestellt hat",
  ),
  inNotes("eine leere Notiz verschwindet unter der Maus", "    press.after(() => {", "    [() => {}].map(() => {", "in ein anderes Feld"),
  inNotes(
    "wer eine leere Notiz verlässt, verliert das Feld, in das er klickte",
    "if (!next?.isConnected && !frame",
    "if (!frame",
    "in ein anderes Feld",
  ),
  leaving("abmelden fragt nicht nach", "if (!(await mayLeave())) return;", "", "noch nicht im Konto"),
  // ---- Das Konto ist voll
  list("endgültig weg ohne Rückfrage", '!(await askYesNo(t("liste.endgueltig_titel"', '!(true || t("liste.endgueltig_titel"', "endgültig löschen"),
  list(
    "was ein anderes Gerät zurückholte, verliert hier das Ungesendete",
    'if (error.code === "not_found") return { text: t("liste.nicht_im_papierkorb", { titel: name }) };',
    'if (error.code !== "not_found")',
    "aus einer alten Liste",
  ),
  inBook(
    "Notizen zu etwas endgültig Gelöschtem gehen noch hinaus",
    "for (const known of [this.#notes, this.#waiting, this.#refused])",
    "for (const known of [this.#notes])",
    "endgültig gelöscht",
  ),
  inBook("eine Notiz ohne ihren Vorschlag bricht das Senden ab", "if (!entry) return true; // oder", "// oder", "endgültig gelöscht"),
  inBook("eine Notiz ohne Vorschlag kommt leer zurück", "      if (!this.#waiting.has(id)) return true;\n", "", "endgültig gelöscht"),
  list(
    "ist wieder Platz, wartet das Liegengebliebene trotzdem",
    "if (left.kind === kind) bring(left.id)",
    "if (false) bring(left.id)",
    "endgültig löschen",
  ),
  inBook("eine Notiz ohne Platz hält alle anderen auf", '|| error.code !== "too_large") throw error;', "|| true) throw error;", "ist das Konto voll"),
  inBook(
    "Gelöschtes wartet hinter dem, dem es Platz machen würde",
    "next.find((one) => this.#waiting.get(one).note === null) ?? next[0]",
    "next[0]",
    "ist das Konto voll",
  ),
  inBook(
    "was jemand schreibt, während die Seite nach dem Vorschlag schaut, geht verloren",
    "let entry = this.#waiting.get(id); // erst",
    "let entry = { ...this.#waiting.get(id), note }; // erst",
    "verliert keinen Buchstaben",
  ),
  inBook(
    "ohne Platz fragt es alle zehn Sekunden wieder",
    "      const later = new Set();\n",
    "      const later = new Set();\n      this.#refused.clear();\n",
    "nicht alle zehn Sekunden",
  ),
  inBook(
    "wer es selbst nochmals versucht, bekommt keine Antwort",
    "    this.#refused.clear();\n    await this.send();",
    "    await this.send();",
    "nicht alle zehn Sekunden",
  ),
  saving("ein Fenster hält fest, was im Konto keinen Platz hat", 'gone || problem?.code === "too_large"', "gone", "ist das Konto voll"),
  {
    ...saving("bei vollem Konto heisst es nur «zu gross»", "error.field in FULL", "false", "jede Störung"),
    file: "../web/static/js/plattform/arbeitsplatz/lage.js",
    tests: ["tests/arbeitsplatz/worte.test.js"],
  },
  inNotes("ohne Platz sagt die Notiz nichts", 'if (problem?.code !== "too_large") return null;', "return null;", "keinen Platz mehr"),
  {
    ...mistakesIn("api", "browser/api")("die Seite sagt nicht, für wen sie steht", '{ "X-Person": person }', "{}", "trägt jede Anfrage"),
  },
  {
    ...mistakesIn("", "rahmen/verteilung")("ein Entwurf landet im falschen Konto", " && meant !== member.id)", " && false)", "für jemand anderen"),
    file: "src/rahmen/verteilung.js",
  },
];

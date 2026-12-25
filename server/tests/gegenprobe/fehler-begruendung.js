// Absichtliche Fehler in der Begründung und am Arbeitsplatz: Bild, Schreiben, Rechnen im Hintergrund, Kopf, Lage, Liste. Aufbau wie in fehler.js.

const mistakesIn = (file, test) => (name, from, to, only) => ({
  name: `Arbeitsplatz: ${name}`,
  file: `../web/static/js/plattform/arbeitsplatz/${file}.js`,
  from,
  to,
  tests: [`tests/arbeitsplatz/${test}.test.js`],
  only,
});
const values = mistakesIn("werte", "werte");
const parts = mistakesIn("teile", "bild");
const adapting = mistakesIn("abgleich", "abgleich");
const editing = mistakesIn("bearbeiten", "bearbeiten");
const writing = mistakesIn("schreiben", "schreiben");
const numbers = mistakesIn("rechnung", "rechnung");
const field = mistakesIn("feld", "schreiben");
const picture = mistakesIn("bild", "schreiben");
const choosing = mistakesIn("wahl", "schreiben");
const open = mistakesIn("offen", "seite");
const page = mistakesIn("seite", "seite");
const list = mistakesIn("liste", "seite");
const keeping = mistakesIn("speichern", "seite");
const head = mistakesIn("kopf", "worte");
const situation = mistakesIn("lage", "worte");

export const WORKPLACE = [
  // ---- Das Bild
  values("was fehlt, heisst null Monate", "(isKnown(ratio) ? monthsOf(ratio) : null)", "monthsOf(ratio ?? 0)", "steht dort nichts|alles unbekannt"),
  parts(
    "«nie aufgebraucht» steht da, als gälte es immer",
    'isComputed ? el("span", { class: "p-hint" }, t("ziel.womit")) : null',
    "null",
    "dieselben Zahlen",
  ),
  values("knapp verfehlt heisst erreicht", "const met = ratio >= test.min - NOISE;", "const met = ratio >= test.min - 1;", "Ziel erreicht"),
  values(
    "nicht gerechnet heisst «nie»",
    "(!alone || Object.values(alone.by_year).some(isKnown)) ? never : null",
    "true ? never : null",
    "eine Zahl im Satz",
  ),
  parts("ein Link führt irgendwohin", 'return url?.startsWith("https://") ? url : null;', "return url ?? null;", "nie Code"),
  parts(
    "eine Lücke sieht niemand",
    "export const gap = ({ t }, question) => el(",
    "export const gap = ({ t }, question) => null && el(",
    "alle acht Teile",
  ),
  parts(
    "warum jemand mit einer eigenen Annahme rechnet, liest niemand",
    "=> (sure || comment) && !values.cases.some((one) => one.ref === ref)",
    "=> false",
    "jeden Satz",
  ),
  parts("eine beurteilte Annahme steht doppelt da", " && !values.cases.some((one) => one.ref === ref)", "", "eigenen Annahme rechnet"),
  // ---- Schreiben
  adapting("Aufgeklapptes geht zu", 'new Set(["open", "style"])', 'new Set(["style"])', "Aufgeklapptes"),
  adapting("wer umordnet, verliert den Fokus", "back?.focus({ preventScroll: true });", "", "Aufgeklapptes"),
  adapting("Gelöschtes bleibt stehen", "    child.remove();\n  };", "  };", "umordnen"),
  editing("ein Verweis zeigt auf einen gelöschten Beleg", 'if (found.kind === "evidence") for (', "if (false) for (", "zufällige|wegnehmen"),
  editing("zwei stärkste Einwände", "for (const one of rivals) delete one.main;", "", "höchstens ein"),
  editing("mehr, als der Server annimmt", "if (!roomFor(kind, content)) return null;", "", "kein Platz"),
  field(
    "die Zahl steht fest im gespeicherten Satz",
    "if (child.dataset?.mark) text +=",
    "if (child.dataset?.mark) text += child.textContent;\n    else if (false) text +=",
    "steht fest im Satz",
  ),
  picture("nach «Zurück» steht noch der alte Text da", "if (write.core.isTyping) drawn = null;", "if (write.core.isTyping) return;", "tippen"),
  choosing("ein Beleg führt Code aus", "/^https:\\/\\/\\S+$/.test(url)", "/./.test(url)", "ein Beleg"),
  writing("ein leerer Einwand bleibt", "if (isSame && !isStillThere && edit.isBlank(draft.content, id))", "if (false)", "hinterlässt nichts"),
  writing(
    "ein volles Feld nimmt noch mehr an",
    '    event.preventDefault();\n    announce(t("schreiben.voll"',
    '    announce(t("schreiben.voll"',
    "volles Feld",
  ),
  writing("zu viel Text geht an den Server", ".slice(0, mostAt(placeOf(node)))", "", "volles Feld"),
  writing(
    "Strg Z nimmt zweimal zurück",
    '    event.preventDefault();\n    turn(isRedo || event.shiftKey ? "redo" : "undo");',
    '    turn(isRedo || event.shiftKey ? "redo" : "undo");',
    "tippen",
  ),
  writing("nach dem Weglegen beginnt die Tastatur wieder oben", "    keepFocus(around);\n", "", "weglegen"),
  // ---- Rechnen im Hintergrund
  numbers("eine alte Zahl gilt als fertig", "shown.key === wanted?.key;", "true;", "zwei schnelle"),
  numbers(
    "ein überholter Lauf zählt noch",
    "      if (isOver()) return;\n      shown = kept.get(key);",
    "      shown = kept.get(key);",
    "überholter Lauf",
  ),
  numbers("jeder Buchstabe rechnet neu", "if (key === wanted?.key) return;", "if (false) return;", "überholter Lauf"),
  numbers("die Reihenfolge rechnet neu", "parts.sort(byId)", "parts", "nur ein Satz"),
  numbers("eine neue Zahl im Satz rechnet niemand", "marksOf({ steps, goal, ...rest }).sort()", "[]", "nur ein Satz"),
  // ---- Die Seite
  open("läuft die Sitzung ab, geht das Feld zu", 'may("save");', 'may("save") && draft.state.problem === null;', "Sitzung läuft"),
  page("zwei Fenster schreiben zugleich", "if (!hold.held) {", "if (false) {", "zwei Fenstern"),
  page("Vorleseprogramme und das Papier behalten den alten Titel", "        heading.textContent = now;", "", "Titel und ein Satz"),
  open(
    "wer nicht bestätigt ist, erfährt nirgends, was zum Veröffentlichen fehlt",
    'may("save") ? inDialog(t("kopf.veroeffentlichen")',
    'may("publish") ? inDialog(t("kopf.veroeffentlichen")',
    "noch nicht bestätigt",
  ),
  {
    ...parts("solange es rechnet, behauptet das Modell, es rechne das nicht", "t(SOON[key] ?? key, more)", "t(key, more)", "rechne etwas nicht"),
    file: "../web/static/js/plattform/arbeitsplatz/bild.js",
  },
  parts("mit welchen eigenen Annahmen jemand rechnet, steht nirgends", ", ctx.describeOwn?.()]", "]", "eigenen Annahmen"),
  keeping("zurück in der Liste ist weg, was nicht ins Konto kam", "    await whenSaved(entry.draft);\n", "", "ohne Platz"),
  {
    ...page(
      "ein Vorschlag geht zu, während ihn jemand öffnet",
      "shown?.entry.draft === draft || draft.id === here,",
      "shown?.entry.draft === draft,",
      "während er noch",
    ),
    tests: ["tests/arbeitsplatz/seite-gleichzeitig.test.js"],
  },
  {
    ...list(
      "eine Grafik, die nur hier liegt, geht nicht zuerst ins Konto",
      "const entry = one.isWaiting ? await bring(one.id) : entryOf(one.id);",
      "const entry = entryOf(one.id);",
      "noch nicht an der Reihe",
    ),
    tests: ["tests/arbeitsplatz/liste-grafiken.test.js"],
  },
  list("Öffentliches verschwindet ohne Rückfrage", "if (isSeen && !(await", "if (false && !(await", "Rückfrage"),
  head("«Gespeichert», obwohl es nicht im Konto ist", 'if (place === "account") return {', "if (true) return {", "im Kopf"),
  situation("ein Streit bleibt still", "const { length } = draft.conflicts;", "const length = 0;", "jede Störung"),
];

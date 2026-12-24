// Absichtliche Fehler auf der Arbeitsfläche: stellen, sehen, warum. Dazu die Übernahme aus dem Rechner und das neue Modell. Aufbau wie in fehler.js.

const mistakesIn = (file, test) => (name, from, to, only) => ({
  name: `Arbeitsfläche: ${name}`,
  file: `../web/static/js/plattform/arbeitsplatz/${file}.js`,
  from,
  to,
  tests: [`tests/arbeitsplatz/${test}.test.js`],
  only,
});
const setting = mistakesIn("einstellen", "einstellen");
const shaping = mistakesIn("bearbeiten", "einstellen");
const ahead = mistakesIn("voraus", "einstellen");
const fund = mistakesIn("fonds", "flaeche");
const desk = mistakesIn("flaeche", "flaeche");
const levers = mistakesIn("stellen", "flaeche");
const why = mistakesIn("warum", "flaeche");
const taking = mistakesIn("uebernehmen", "uebernehmen");
const news = mistakesIn("neues", "uebernehmen");

export const DESK = [
  // ---- Stellen und rechnen
  setting("eine alte Zahl gilt als fertig", "(state.result !== null && shown === idNow())", "state.result !== null", "zwei schnelle"),
  setting(
    "eine späte Antwort überschreibt die neue",
    "if (answer === null || isClosed) return; // inzwischen",
    "if (isClosed) return; // inzwischen",
    "zwei schnelle",
  ),
  setting("jeder Schritt beim Ziehen steht im Vorschlag", '      onDraw("zug");\n', '      commit();\n      onDraw("zug");\n', "ein Zug am Regler"),
  setting("vom Paar bewegt sich nur einer", "[id, levers.partnerOf(id)] : [id]", "[id] : [id]", "gekoppeltes Paar"),
  setting(
    "wer zieht, verliert seinen Regler",
    "if (runs.moving() || levers.idOf(settings) === idNow()) return;",
    "if (levers.idOf(settings) === idNow()) return;",
    "ausser jemand zieht",
  ),
  setting("was nicht geht, bleibt stehen", "    else back(answer);\n", "", "kann das Modell nicht"),
  setting(
    "wer nur lesen darf, verstellt trotzdem",
    "    if (!isWritable()) {\n      onDraw",
    "    if (false) {\n      onDraw",
    "wer nicht schreiben darf",
  ),
  shaping("eine Annahme wird zur Massnahme", "Object.keys(values).filter(levers.isMeasure)", "Object.keys(values)", "eine Annahme keine"),
  shaping("beim Zurückstellen geht Geschriebenes verloren", "isUntouched(content, step, before, levers.titleOf)", "true", "zurückgestellt"),
  // ---- Im Voraus gerechnet
  ahead(
    "Ergebnisse von vorher gelten weiter, obwohl ein anderer Regler verstellt ist",
    "      results.clear();\n      place = null;",
    "      place = null;",
    "anderer Regler, gelten",
  ),
  ahead("wer wartet, muss sich hinten anstellen", " && isFree()) {", ") {", "geht vor"),
  ahead("ein langsames Gerät rechnet minutenlang voraus", "spent < BUDGET && ", "", "langsamen Gerät"),
  ahead(
    "das Zwischenbild läuft dem Regler voraus",
    "const isOnTheWay = value !== from && (value - from) * (value - place) <= 0;",
    "const isOnTheWay = value !== from;",
    "Bis das genaue",
  ),
  setting("ein Zwischenbild gilt als fertig", "    if (near) show(near);", "    if (near) show({ ...near, id });", "Bis das genaue"),
  // ---- Sehen
  fund(
    "vor dem ersten Lauf steht der Wert des Szenarios da",
    "isPlain ? setting.plain : setting.state.result;\n    const { plain }",
    "setting.run;\n    const { plain }",
    "noch nie gerechnet",
  ),
  fund(
    "die Tabelle nennt den Vorschlag auch ohne einen",
    "const isPlain = setting.isPlain(); // ohne eigene Einstellung gibt es nur eine Reihe",
    "const isPlain = false;",
    "einzige Reihe",
  ),
  // ---- Warum so?
  why("dass sich der Regler seither bewegte, sagt niemand", "if (stale === null) return null;", "return null;", "geschrieben ist"),
  desk(
    "eine Reform ohne Massnahme heisst «Ihre Annahme»",
    'levers.isMeasure(id) ? (isSet ? "frei" : "unberuehrt")',
    'false ? (isSet ? "frei" : "unberuehrt")',
    "nur ansieht|neuer Regler",
  ),
  levers("wer nur lesen darf, bekommt Regler", "box.disabled = !isWritable;", "", "nur lesen darf"),
  // ---- Aus dem Rechner übernehmen
  taking("alles ist vorher angekreuzt", 'type: "checkbox", id', 'type: "checkbox", checked: true, id', "ohne Varianten"),
  taking("auch Unangekreuztes geht ins Konto", "const wanted = chosen();", "const wanted = chosen().length ? left : [];", "nur, was angekreuzt"),
  taking("Übernommenes steht nochmals da", "all.filter(({ id }) => !known.has(id))", "all", "zwanzig|nur, was"),
  taking("dass etwas fehlt, sagt niemand", "if (dropped) words.push", "if (false) words.push", "nicht kennt"),
  taking("ist das Konto voll, bleibt ein halber Vorschlag", "        kept.drop();\n", "", "Konto voll"),
  taking("der eigene Text geht verloren", 'const text = (one.note ?? "").trim();', 'const text = "";', "eigene Text"),
  taking("was noch wartet, heisst übernommen", "isWaiting ||= problem !== null;", "", "bricht die Leitung"),
  // ---- Neues Modell
  news(
    "alt und neu sind vertauscht",
    "neu: formatMonths(next), alt: formatMonths(old)",
    "neu: formatMonths(old), alt: formatMonths(next)",
    "das Modell ist neu",
  ),
  news(
    "weggeklickt nur auf diesem Gerät",
    'await call("PUT", "/account/notices", { seen: [{ kind: notice.kind, code: notice.code }] });',
    "",
    "das Modell ist neu",
  ),
  // ---- Die alte Adresse
  {
    name: "Arbeitsfläche: auf der alten Adresse bleiben die Varianten still zurück",
    file: "../web/static/js/plattform/umzug.js",
    from: "if (!list.length) {",
    to: "if (true) {",
    tests: ["tests/browser/umzug.test.js"],
  },
  {
    name: "Arbeitsfläche: auch eine Vorschau zieht um",
    file: "../web/static/js/plattform/rahmen.js",
    from: "location.host === formerHost",
    to: "location.host.endsWith(formerHost)",
    tests: ["tests/browser/umzug.test.js"],
  },
];

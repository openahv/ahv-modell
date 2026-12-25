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
const crash = mistakesIn("rechenwerk", "flaeche-ohne-netz");
const fund = mistakesIn("fonds", "flaeche");
const desk = mistakesIn("flaeche", "flaeche");
const levers = mistakesIn("stellen", "flaeche");
const why = mistakesIn("warum", "flaeche");
const taking = mistakesIn("uebernehmen", "uebernehmen");
const news = mistakesIn("neues", "uebernehmen");
const every = (file) => mistakesIn(file, "alle-regler");

export const DESK = [
  fund(
    "die Achse rundet ihre Zahlen, und neben 2,5 steht «3»",
    ": axisLabels(ticks, unitOf(setting.state.column))",
    ": ticks.map((value) => formatNumber(value / 1000))",
    "neben jedem Strich",
  ),
  fund(
    "ist alles null, reicht die Achse nur bis eine Million Franken",
    "low === high ? axisPad(low, high, unitOf(setting.state.column)) : high",
    "high",
    "neben jedem Strich",
  ),
  levers("der Schieber eines geöffneten Reglers liegt unter dem Bildrand", "    bringUp(frame, row);\n", "", "Schieber zu sehen"),
  levers(
    "ein Regler geht über dem Bildrand auf, und niemand sieht ihn",
    "if (above >= 0 && below <= 0) return;",
    "if (below <= 0) return;",
    "Schieber zu sehen",
  ),
  levers("auf dem Handy verschwindet der geöffnete Regler unter der Grafik", "sum + one.offsetHeight, 0)", "sum, 0)", "auf dem Handy rollt"),
  levers("auf dem Handy rollt zum geöffneten Regler nichts", "{ scroller: document.scrollingElement,", "{ scroller: host,", "auf dem Handy rollt"),
  mistakesIn("hebel", "flaeche")(
    "wer den Namen von der Zeile sucht, findet den Regler nicht",
    "return [pair ? t(",
    "return [null ? t(",
    "neuer Regler",
  ),
  {
    ...desk(
      "in der Suche heisst ein Regler anders als auf seiner Zeile",
      "name: levers.titleOf(id, both), text",
      "name: levers.nameOf(id), text",
      "Strg K findet",
    ),
    tests: ["tests/arbeitsplatz/finden.test.js"],
  },
  // ---- Alles, was der Rechner stellen kann
  every("hebel")(
    "was nach 2040 und 2055 gilt, findet niemand",
    "inside: offered.filter((id) => ownCard(id) !== id)",
    "inside: offered.filter((id) => ownCard(id) !== id && !parameters[id].continues)",
    "jeden Regler",
  ),
  every("hebel")(
    "die Einstellungen eines Topfs findet niemand",
    "inside: offered.filter((id) => ownCard(id) !== id)",
    "inside: offered.filter((id) => parameters[id].continues)",
    "jeden Regler",
  ),
  every("hebel")("wer den zweiten eines Paars sucht, findet nichts", "pair && both ? [pair.lead, pair.partner] : [id]", "[id]", "jeden Regler"),
  every("stellen")("ein Szenario fehlt", "runs.model.official.map(", "runs.model.official.slice(1).map(", "jeden Regler"),
  every("stellen")("die Karte geht auf, die gesuchte Zeile zeigt niemand", "const row = rowIn(frame, wanted);", "const row = null;", "jeden Regler"),
  every("stellen")(
    "die gesuchte Zeile ist nach dem Aufklappen nicht mehr umrandet",
    "opened === id && cardFor(aimed) === id ? aimed : id",
    "id",
    "Zuwanderung nach 2055",
  ),
  every("stellen")(
    "nach dem Trennen eines Paars geht die Karte des andern auf",
    " && cardFor(aimed) === id ? aimed",
    " ? aimed",
    "wieder auseinander",
  ),
  every("stellen")(
    "ein Häkchen auf einer Karte fehlt am Arbeitsplatz",
    '    const note = el("button", { type: "button", class: "r-tool r-note" }',
    '    card.node.querySelector(\'input[type="checkbox"]\')?.remove();\n    const note = el("button", { type: "button", class: "r-tool r-note" }',
    "jede Karte hat",
  ),
  levers("in einem gesperrten Vorschlag sieht niemand, welche Zeile gemeint ist", "(free ?? row ?? frame", "(free ?? frame", "nur lesen darf"),
  desk("eine Quelle führt vom Arbeitsplatz weg, und das Modell lädt neu", '".w-desk a[href], #woher a[href]"', '"#woher a[href]"', "neuen Fenster"),
  desk("«Woher?» führt vom Arbeitsplatz weg, und das Modell lädt neu", '".w-desk a[href], #woher a[href]"', '".w-desk a[href]"', "neuen Fenster"),
  every("stellen")(
    "die Suche führt zu einer Zeile, die verborgen ist",
    '(row?.hidden ? row.parentElement.querySelector("[data-einstellung]:not([hidden])") : row)',
    "row",
    "gerade nicht",
  ),
  every("stellen")(
    "in der Liste sieht eine verstellte Annahme aus wie eine unberührte",
    "levers.inside.includes(id) ? id in draft.content.settings.values : isUsed(cardFor(id))",
    "isUsed(id)",
    "Zuwanderung nach 2055",
  ),
  every("flaeche")("der Kasten mit den Annahmen nach 2040 und 2055 fehlt", "  middle.append(later.node);\n", "", "der Kasten"),
  every("flaeche")(
    "ein Knopf im Kasten führt nur zur Karte",
    "onclick: () => stellen.open(id)",
    "onclick: () => stellen.open(levers.cardOf(id))",
    "der Kasten",
  ),
  every("flaeche")(
    "eine Notiz merkt nicht, dass nach 2055 etwas anderes gilt",
    "values[continuationOf(annahmen, id)] ?? null",
    "null",
    "eine Notiz dort",
  ),
  every("flaeche")("Strg K kennt nur die Karten", "[...levers.cards, ...levers.inside]", "levers.cards", "Strg K führt"),
  every("hebel")(
    "was nach 2055 gilt, wird eine Massnahme",
    "parameters[id]?.slider?.reform === true ||",
    "parameters[id]?.slider?.reform === true || Boolean(parameters[id]?.continues) ||",
    "niemand beschliessen",
  ),
  every("hebel")(
    "die Kosten eines Topfs gelten als Massnahme",
    "nominal_return|inflation|cost_rate",
    "nominal_return|inflation",
    "niemand beschliessen",
  ),
  every("bearbeiten")(
    "beim Übernehmen geht verloren, was auf der Karte eines anderen Reglers steht",
    "values: structuredClone(values) };",
    "values: Object.fromEntries(Object.entries(values).filter(([id]) => levers.cardOf(id) === id)) };",
    "eine Variante mit allem",
  ),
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
  setting("was nicht geht, bleibt stehen", '    else if (!back(answer)) return onDraw("neu");\n', "", "kann das Modell nicht"),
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
    "    results.clear();\n    place = null;",
    "    place = null;",
    "anderer Regler, gelten",
  ),
  ahead("wer wartet, muss sich hinten anstellen", " && isFree() && ", " && ", "geht vor"),
  ahead("ein langsames Gerät rechnet minutenlang voraus", "isSteady : spent < BUDGET", "isSteady : true", "langsamen Gerät"),
  ahead(
    "das Zwischenbild läuft dem Regler voraus",
    "const isOnTheWay = value !== from && (value - from) * (value - place) <= 0;",
    "const isOnTheWay = value !== from;",
    "Bis das genaue",
  ),
  setting("ein Zwischenbild gilt als fertig", "    if (near) show(moves, near);", "    if (near) show(moves, { ...near, id });", "Bis das genaue"),
  ahead(
    "der Lauf rechnet, wo die Hand war, statt wo sie sein wird",
    "place + ((place - from.value) / taken) * (time - last.time + pace)",
    "place",
    "zielt der Lauf",
  ),
  ahead(
    "hält die Hand still, fehlt genau diese Stellung",
    "    if (isMoving()) wishes.push(place);",
    "    if (false) wishes.push(place);",
    "Hand still",
  ),
  ahead("beim Ziehen am Jahr rechnet das Modell ins Leere", "(isMoving() ? isSteady : ", "(isMoving() ? true : ", "etwas anderes in derselben Karte"),
  ahead(
    "nach dem Ziehen am Jahr folgt die Linie dem Regler nur noch langsam",
    "    if (isMove) isSteady = isSame;\n",
    "    if (isMove) isSteady &&= isSame;\n",
    "etwas anderes in derselben Karte",
  ),
  ahead("wer über den amtlichen Wert zieht, verliert Jahr und Tempo", "    if (isMove) remember();\n", "", "amtlichen Wert"),
  ahead("was schon dasteht, rechnet das Modell nochmals", "if (result !== null && here.key === levers.idOf(now()))", "if (false)", "gleich daneben"),
  ahead(
    "das Szenario selbst rechnet das Modell nochmals",
    "if (!isPlain && !results.has(wanted.key))",
    "if (!results.has(wanted.key))",
    "sofort da, als fertiges",
  ),
  ahead("auf dem amtlichen Wert rechnet das Modell nochmals", "if (stages.length === 1 && value === official) return null;", "", "amtlichen Wert"),
  setting(
    "eine späte Antwort beim Ziehen gilt für die Stellung von jetzt",
    "show(move, { ...answer, level: here });",
    "show(move, { ...answer, id: idNow(), level: here });",
    "hundert zufällige",
  ),
  ahead(
    "ohne Einstellung gilt das Ergebnis einer Stufe auf dem amtlichen Wert",
    "if (result !== null && here.key === levers.idOf(now()))",
    "if (result !== null)",
    "Gesetz mit Verlauf",
  ),
  setting("nichts mehr verstellt, und das alte Ergebnis gilt weiter", "    if (isPlain()) state.result = null;\n", "", "nichts mehr verstellt"),
  setting("beim Ziehen fragt jeder Schritt das Modell nochmals", " || ahead.leads(idNow())) return;", ") return;", "zielt der Lauf"),
  setting(
    "nach dem Loslassen bleibt die fertige Antwort liegen",
    "if (runs.moving() || ahead.get(idNow())) showReady();",
    "if (runs.moving()) showReady();",
    "kaum losgelassen",
  ),
  ahead("wer die Karte schliesst und wieder öffnet, wartet nochmals", "    if (today === around) return true;\n", "", "wieder geöffnet"),
  // ---- Absturz, zurück zur letzten Einstellung, Fokus
  crash("nach einem Absturz wartet die Seite ewig", "  kernel?.end();\n", "  kernel?.worker?.terminate();\n", "mitten im Rechnen"),
  {
    ...desk(
      "startet jemand anderes das Modell neu, merken es die Regler nicht",
      '    if (state.phase === "bereit") load();\n',
      "",
      "gehört es auch wieder",
    ),
    tests: ["tests/arbeitsplatz/flaeche-ohne-netz.test.js"],
  },
  crash(
    "wer den toten Rechner noch fragt, bekommt nie eine Antwort",
    "    this.worker.postMessage = () => this.giveUp();\n",
    "",
    "mitten im Rechnen",
  ),
  setting(
    "ein Szenario, das nicht geht, löscht alle Regler",
    "scenario: last.scenario, values: { ...last.values }",
    "scenario: state.scenario, values: {}",
    "anderen Szenario nicht",
  ),
  setting(
    "schon beim Öffnen geht es nicht, und der Vorschlag ist leer",
    "const isRestored = last.count > 0;",
    "const isRestored = true;",
    "gespeicherten Vorschlag nicht",
  ),
  setting(
    "trifft ein Wert den anderen, springt das Paar zusammen",
    "    if (!sameValue(pair.lead, pair.partner)) split.add(pair.lead);\n    return !split.has(pair.lead);",
    "    return !split.has(pair.lead) && sameValue(pair.lead, pair.partner);",
    "bleiben sie trotzdem getrennt",
  ),
  setting("nach dem Verlassen meldet sich der Rechner noch", "    if (isClosed) return;\n    const next", "    const next", "löst nichts mehr aus"),
  levers("die Zeilen der Liste entstehen bei jeder Antwort neu", "if (!made.has(id)) {", "if (true) {", "bleibt, wo er ist"),
  fund("die Beschreibung der Grafik nennt alte Zahlen als neue", "const pending = isOld() ?", "const pending = false ?", "nie eine alte Zahl"),
  fund("es fehlen 0,0", "missing < LITTLE ?", "false ?", "nur ein Rest"),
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

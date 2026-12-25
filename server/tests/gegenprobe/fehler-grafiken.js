// Absichtliche Fehler in den Grafiken. Aufbau wie in fehler.js. Nur diese: npm run test:fehler -- "^grafiken"
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: Hier stehen Ausschnitte aus dem Quelltext.

const at = (file, test) => (name, from, to) => ({
  name: `Grafiken, ${name}`,
  file: file.replace("G/", "../web/static/js/plattform/grafiken/"),
  from,
  to,
  tests: [`tests/grafiken/${test}.test.js`],
});
const plot = at("G/aufbau.js", "zeichnen");
const series = at("G/reihen.js", "zeichnen");
const places = at("G/platz.js", "zeichnen");
const picture = at("G/tafel.js", "zeichnen");
const table = at("G/tabelle.js", "zeichnen");
const sentence = at("G/saetze.js", "zeichnen");
const server = at("src/grafiken/index.js", "merkliste");
const shelf = at("G/merkliste.js", "merken");
const library = at("G/bibliothek.js", "bibliothek");
const chart = at("G/zeichnen.js", "seite");
const page = at("G/seite.js", "seite");
const days = at("G/saetze.js", "seite");
const form = at("src/grafiken/pruefen.js", "eigene");
const others = at("src/grafiken/oeffentlich.js", "eigene");
const own = at("G/regeln.js", "eigene");
const state = at("G/stand.js", "eigene");
const beside = at("G/rand.js", "eigene");
const slide = at("G/folienbau.js", "folien");
const office = at("G/powerpoint.js", "folien");
const drawing = at("G/knoten.js", "folien");
const signs = at("../web/static/js/plattform/zeichen.js", "folien");
const pasted = at("../web/static/js/plattform/bausteine.js", "werkstatt");
const body = (name, from, to) => ({ ...at("src/rahmen/verteilung.js", "folien")(name, from, to), tests: ["tests/rahmen/zeichen.test.js"] });
const editor = at("G/bearbeiten.js", "werkstatt");
const decks = at("G/folien.js", "werkstatt");
const show = at("G/vorfuehren.js", "werkstatt");
const seen = at("G/veroeffentlicht.js", "werkstatt");
const sharing = at("G/teilen.js", "eigene");
const links = at("src/grafiken/seiten.js", "oeffentlich");
const stored = at("src/ergebnisse/staende.js", "oeffentlich");
const bench = at("G/werkbank.js", "werkstatt");
const check = at("G/pruefung.js", "freigabe");
const values = at("G/stand.js", "freigabe");
const slides = at("G/folienbau.js", "freigabe");
const shownAs = at("G/veroeffentlicht.js", "freigabe");
const approve = at("../web/static/js/plattform/vorschlaege/freigabe.js", "freigabe");
const kinds = at("../web/static/js/plattform/vorschlaege/arten.js", "freigabe");
const shared = at("../web/static/js/plattform/vorschlaege/geteilt.js", "freigabe");
const submits = at("../web/static/js/plattform/vorschlaege/einreichen.js", "freigabe");
const link = (...fault) => ({ ...submits(...fault), tests: ["tests/vorschlaege/einreichen.test.js"] });

export const CHARTS = [
  // ---- Regeln gegen Täuschung
  plot(
    "Achse: beginnt nicht bei null",
    "return [Math.min(0, ...main, ...guides), Math.max(0, ...main, ...guides)];",
    "return [Math.min(...main, ...guides), Math.max(...main, ...guides)];",
  ),
  plot(
    "Fläche: beginnt nicht bei null",
    "${scale.y(0).toFixed(1)}L${corners[0][0].toFixed(1)},${scale.y(0).toFixed(1)}Z",
    "${(scale.y(0) - 9).toFixed(1)}L${corners[0][0].toFixed(1)},${(scale.y(0) - 9).toFixed(1)}Z",
  ),
  plot(
    "Balken: schweben",
    "const [top, bottom] = [Math.min(scale.y(value), scale.y(0)), Math.max(scale.y(value), scale.y(0))];",
    "const [top, bottom] = [Math.min(scale.y(value), scale.y(0)) - 4, Math.max(scale.y(value), scale.y(0)) - 4];",
  ),
  plot(
    "Achse: Jahre mit ungleichen Abständen",
    "x: (year) => plot.left + ((year - from) / (to - from || 1)) *",
    "x: (year) => plot.left + ((year - from) / (to - from || 1)) ** 1.2 *",
  ),
  plot("Gerechnetes: durchgezogen", '"stroke-dasharray": measured ? null : dashes(size),', '"stroke-dasharray": null,'),
  plot("Werte: stehen bei der falschen Linie", '  if (form === "bar" || !near.length) return () => true;', "  if (form) return () => true;"),
  series("Lücken: werden überbrückt", "point[0] - last.at(-1)[0] <= 1", "point[0] - last.at(-1)[0] <= 30"),
  series(
    "Gemessen: gilt auch ohne Angabe",
    "isNumber(series.measured_to) && year <= series.measured_to",
    "!isNumber(series.measured_to) || year <= series.measured_to",
  ),
  series("Etikett: immer Fakt", 'note(isMeasured(series, year) ? "fact" : kindAfter(series)', 'note("fact"'),
  series(
    "Grenze: links davon steht Gerechnetes",
    "Math.min(...ends.map((one) => one.measured_to))",
    "Math.max(...ends.map((one) => one.measured_to))",
  ),
  series(
    "Farbe: folgt dem Rang",
    'role === "main" ? palette[slot++ % palette.length] : QUIET',
    'role === "main" ? palette[(points.length ? slot++ : slot) % palette.length] : QUIET',
  ),
  series("Stufe: beginnt zu spät", "return before && shown[0]?.[0] !== from ? [[from, before[1]], ...shown] : shown;", "return shown;"),
  series(
    "Flächen: in Grau gleich",
    'export const AREAS = ["#3075cf", "#de7527", "#006540", "#9352cc", "#bb8a12", "#1d2430"];',
    "export const AREAS = COLOURS;",
  ),
  plot(
    "Legende: nur die Farbe sagt, welche Linie es ist",
    "    return keys[index] === lastValues[index] ? `${one.label} ${keys[index]}` : `${keys[index]} ${one.label}`;",
    "    return one.label;",
  ),
  plot("Rand: der letzte Wert fehlt", "if (names[index].includes(lastValues[index])) told.add(one.id);", "told.add(one.id);"),
  plot("Rand: zweimal derselbe Wert", "if (new Set(keys).size < keys.length) keys = numbers;", ""),
  places("Beschriftung: kennt die anderen nicht", "if (best) boxes.push(best);", ""),
  places("Beschriftung: darf hinauslaufen", "      return Infinity;\n    if (boxes.some", "      return 0;\n    if (boxes.some"),
  // ---- Bild und Tabelle
  picture(
    "Bild: fremde Grafik ohne Hinweis",
    '    card.author ? t("bild.nicht_von_uns", { name: card.author }) : t("bild.erlaubnis"),',
    '    t("bild.erlaubnis"),',
  ),
  picture("Bild: Etikett fehlt", "  shapes.push(badges.shapes);\n", ""),
  picture("Bild: ein langes Etikett läuft hinaus", "if (at > x && at + w > x + width) [at, top] = [x, top + size * 2.2];", ""),
  picture(
    "Bilddatei: nennt fremde Grafik «von OpenAHV»",
    'entry("dc:rights", card.author ? t("bild.nicht_von_uns", { name: card.author }) : t("bild.erlaubnis_lang")),',
    'entry("dc:rights", t("bild.erlaubnis_lang")),',
  ),
  picture("Bilddatei: gibt eine fremde Grafik frei", 'card.author ? null : shape("cc:license"', 'shape("cc:license"'),
  sentence("Satz: eine fehlende Zahl bleibt leer", "if (!found) throw new Error(`Zur Marke ${mark} gibt es keine Zahl`);", 'if (!found) return "";'),
  table("Tabelle: Umlaute in Excel falsch", "return `\\ufeff${", "return `${"),
  table("Tabelle: eine Formel gilt als Formel", "const safe = /^[=+@]/.test(plain) ? ` ${plain}` : plain;", "const safe = plain;"),
  table("Tabelle: das Minus fällt weg", '.replace(/^-/, "−")', '.replace(/^-/, "")'),
  table("Tabelle: Excel macht aus dem Halbjahr ein Datum", "[yearCell(year), ...raw", "[yearText(year), ...raw"),
  // ---- Merkliste auf dem Server
  server("Server: löscht auch bei anderen", '"DELETE FROM shelf WHERE member_id = ? AND ref', '"DELETE FROM shelf WHERE ? IS NOT NULL AND ref'),
  server("Server: liest alle Listen", '"SELECT ref FROM shelf WHERE member_id = ? ORDER', '"SELECT ref FROM shelf WHERE ? IS NOT NULL ORDER'),
  server("Server: Reihenfolge egal", 'ORDER BY position", member.id', 'ORDER BY ref", member.id'),
  server("Server: Umordnen gilt nicht", "DO UPDATE SET position = excluded.position", "DO NOTHING"),
  server("Server: neue Zeit beim Umordnen", "position = excluded.position`", "position = excluded.position, added_at = excluded.added_at`"),
  server(
    "Server: nichts verschwindet",
    '["DELETE FROM shelf WHERE member_id = ? AND ref NOT IN (SELECT value FROM json_each(?))", member.id, list],',
    "",
  ),
  server("Server: Doppeltes bleibt", "[...new Set(body.items)]", "body.items"),
  server(
    "Server: «Meine Daten» zeigt Fremdes",
    'WHERE member_id = ? ORDER BY position", memberId',
    'WHERE ? IS NOT NULL ORDER BY position", memberId',
  ),
  // ---- Merkliste im Browser
  shelf("Merken: beim Speichern gilt der alte Stand", "const next = cleaned(edit(await read()));", "const next = cleaned(edit(stored));"),
  shelf("Merken: Liste bleibt nach dem Umzug im Browser", "  toBrowser(fromBrowser().filter((ref) => !together.includes(ref)));\n", ""),
  shelf("Merken: Liste des Browsers geht beim Anmelden verloren", "cleaned([...before, ...fromBrowser()])", "cleaned([...before])"),
  shelf("Merken: nach dem Abmelden bleibt sie sichtbar", "  owner = null;\n  show(fromBrowser());\n", "  owner = null;\n"),
  shelf(
    "Merken: Umzug in ein falsches Konto",
    "  if (meeting !== current) return; // Inzwischen ist hier niemand oder jemand anderes angemeldet. In dessen Konto gehört diese Liste nicht\n",
    "",
  ),
  shelf("Merken: Änderung in einem falschen Konto", "    if (who !== owner) return; // siehe moveIn()\n", ""),
  shelf("Merken: erscheint nach dem Abmelden", "  if (meeting !== current) return;\n  toBrowser", "  toBrowser"),
  shelf("Merken: ein Fehler bleibt still", "      announce(errorText(error));\n", ""),
  shelf("Merken: nach einem Fehler bleibt der Stern", "if (who === owner && !waiting) show(stored);", ""),
  shelf("Merken: Zwischenstände springen", "if (who === owner && !waiting) show(stored);", "if (who === owner) show(stored);"),
  shelf(
    "Merken: ein Klick vor der Antwort geht verloren",
    "  await startShelf();\n  await findOwner();\n  if (owner === null) {",
    "  if (owner === null) {",
  ),
  shelf("Merken: «Zurück» zeigt den alten Stand", 'globalThis.addEventListener?.("pageshow"', 'globalThis.addEventListener?.("pagehide"'),
  shelf("Merken: das andere Fenster bleibt unbemerkt", "event.key === PLACE && owner === null && again()", "false"),
  shelf("Merken: gesperrter Speicher", "    locked = list;\n", ""),
  shelf("Merken: alles kommt herein", 'typeof ref === "string" && REF.test(ref)', 'typeof ref === "string"'),
  shelf("Merken: speichert unnötig", "if (together.length > before.length) await", "await"),
  shelf("Merken: Knopf ohne Titel", 't("merken.fuer", { wort: text.textContent, titel: title })', "text.textContent"),
  // ---- Bibliothek
  library("Bibliothek: alte Antwort überschreibt neue", "    if (mine !== round) return;\n", ""),
  library("Bibliothek: eine kurze Antwort steht nur da, wenn es keine Grafik gibt", ", answer };", ", answer: fits ? undefined : answer };"),
  library("Bibliothek: die kurze Antwort bleibt nach der Suche stehen", "    clear(short);\n", ""),
  library("Bibliothek: nahe Fragen fehlen", ": found.slice(0, NEAR);", ": [];"),
  library("Bibliothek: nahe Fragen gelten als Treffer", 'how: fits ? "fits" : "near"', 'how: "fits"'),
  library("Bibliothek: nahe Fragen ohne Ende", ": found.slice(0, NEAR);", ": found;"),
  library("Bibliothek: was kaum passt, gilt auch als Treffer", "found.filter(({ score }) => score >= found[0].score * SHARE)", "found"),
  library(
    "Bibliothek: fremde Stellen aus der Suche",
    "    .filter(({ name }) => cards.has(name));\n  const best = async",
    "    .filter(Boolean);\n  const best = async",
  ),
  library(
    "Bibliothek: findet sie nichts, ist die Seite leer",
    "const nothing = result.names !== null && !chosen.length && !otherKind;",
    "const nothing = false;",
  ),
  library("Bibliothek: jedes Wort zählt gleich viel", "Math.log(all.length / found.length)", "1"),
  library("Bibliothek: die Suche lädt schon beim Öffnen", 'input.addEventListener("focus", siteSearch, { once: true });', "siteSearch();"),
  library("Bibliothek: ohne Suche bleibt sie stehen", "  } catch {\n    return null;\n  }", "  } catch (error) {\n    throw error;\n  }"),
  library("Bibliothek: fremde Namen aus dem Link", '.split(","))].filter((name) => cards.has(name));', '.split(","))];'),
  library("Bibliothek: niemand sagt, dass die Suche fehlt", 'if (how === "words") return t("bibliothek.ohne_suche");', ""),
  library("Bibliothek: Karten bleiben bei den Treffern", '      section.querySelector("ul").append(...own);\n', ""),
  library(
    "Bibliothek: die Adresse merkt sich nichts",
    '    history.replaceState(null, "", text ?',
    '    if (false) history.replaceState(null, "", text ?',
  ),
  library("Bibliothek: Leeren nimmt auch Vorschläge", "items.filter((ref) => !mine.includes(ref))", "[]"),
  library("Bibliothek: Rückgängig fehlt", "run: () => change(undo)", "run: () => {}"),
  library(
    "Bibliothek: der Fokus fällt ins Leere",
    "if (!names.length && bar.contains(document.activeElement)) heading.focus({ preventScroll: true });",
    "",
  ),
  library("Bibliothek: Fokus nach «Alle Grafiken zeigen»", "    show();\n    heading.focus();\n", "    show();\n"),
  library("Bibliothek: die Leiste zählt fremde Verweise", 'ref.startsWith("fakt:") && cards.has(ref.slice(5))', "true"),
  library("Bibliothek: «Zurück» zeigt nicht alles", 'addEventListener("hashchange", () => fromAddress() && scrollTo({ top: 0 }));', ""),
  library("Bibliothek: Tastatur des Handys bleibt offen", 'if (matchMedia("(pointer: coarse)").matches) input.blur();', ""),
  library("Bibliothek: Umschalter ohne Nutzen", "return count > 0 && count < cards.size;", "return count > 0;"),
  library(
    "Bibliothek: die Art gilt nicht für Treffer",
    ".map((name) => cards.get(name)).filter(right);",
    ".map((name) => cards.get(name)).filter(Boolean);",
  ),
  library("Bibliothek: leeres Thema behält den Sprung", "      jump.hidden = section.hidden;\n", ""),
  // ---- drawChart und die Seite einer Grafik
  chart(
    "Grafik: Hinweis auf fremde Grafik fehlt",
    'card.author ? el("p", { class: "gf-source gf-foreign" }',
    'false ? el("p", { class: "gf-source gf-foreign" }',
  ),
  chart("Grafik: Quelle fehlt", "[originLine(card.sources, t), dateLine(card, t), card.note]", "[dateLine(card, t), card.note]"),
  chart("Grafik: ein fehlender Wert hält eine fremde Seite an", "    if (!author) throw error;\n", "    throw error;\n"),
  chart("Grafik: ein fehlender Wert bleibt bei uns unbemerkt", "    if (!author) throw error;\n", ""),
  chart("Grafik: Tag der Rechnung bei amtlichen Reihen", "isComputed && values.computed_at ?", "values.computed_at ?"),
  days("Grafik: Tage durcheinander", ".sort((a, b) => isoDay(a).localeCompare(isoDay(b)))", ""),
  chart("Grafik: Tasten tun nichts", "    show(years[Math.min(last, Math.max(0, target))]);\n", ""),
  chart("Grafik: Tab ist gefangen", "    if (target === undefined) return;\n", "    if (target === undefined) return event.preventDefault();\n"),
  chart("Grafik: Tabelle doppelt", "table.open && table.childElementCount === 1 && table.append", "table.open && table.append"),
  chart(
    "Grafik: HTML aus fremdem Text",
    'const title = el(`h${heading}`, { class: "gf-title" }, card.content.title);',
    'const title = el(`h${heading}`, { class: "gf-title" }); title.innerHTML = card.content.title;',
  ),
  page("Seite: Satz ohne Quelle", "originLine(fact.sources, t), ", ""),
  page("Seite: Fehler beim Bild bleibt still", '      announce(t("nehmen.bild_ging_nicht"));\n', ""),
  page("Seite: Knopf bleibt gesperrt", '      button.removeAttribute("aria-disabled");\n', ""),
  page("Seite: Knöpfe bleiben versteckt", "    button.hidden = false;\n", ""),
  // ---- Nach dem fremden Blick auf die Bilder
  plot("Neu: Geschätztes ist durchgezogen", "isMeasured(series, year) && !isGuessed(series, year)", "isMeasured(series, year)"),
  plot(
    "Neu: das Stück nach der Schätzung ist durchgezogen",
    "const solid = isSolid(series, piece[index][0]) && isSolid(series, point[0]);",
    "const solid = isSolid(series, point[0]);",
  ),
  plot("Neu: der helle Grund ist zu kurz", "width: end - start, height: scale.bottom", "width: (end - start) * 0.7, height: scale.bottom"),
  plot("Neu: die Worte zur Schätzung fehlen", "label(x, scale.top - size * 0.75, guess.short, size * 0.92),", ""),
  plot("Neu: Schätzung und Szenario überdecken sich", "Math.max(scale.left, taken) - size)", "scale.left)"),
  plot("Neu: die Linie zum Namen beginnt falsch", "        y1: wanted[index],\n", "        y1: spots[index],\n"),
  plot("Neu: die Linie endet vor der Fläche", "        y2: scale.y(low + value / 2),\n", "        y2: scale.top,\n"),
  plot("Neu: eine beendete Fläche steht am Rand", 'form === "stacked" ? main.filter((one) => !one.points.at(-1)[1] || !reaches(one)) : []', "[]"),
  plot(
    "Neu: der Wert des letzten Balkens steht über dem davor",
    'right = form === "bar" ? w + size * 0.8 : w / 2',
    "right = false ? w + size * 0.8 : w / 2",
  ),
  plot("Neu: ein Punkt ohne Wert bleibt stehen", "lost.push(head); // ein", "marks.push(dot); lost.push(head); // ein"),
  plot("Neu: verlorene Werte bleiben unbemerkt", "lost.push(head); // ein", "// ein"),
  plot(
    "Neu: die Vergleichslinie hat keinen Namen",
    "reaches(one) && !over.includes(one)",
    'one.role !== "quiet" && reaches(one) && !over.includes(one)',
  ),
  series("Neu: Behauptung «Fakt» gilt nach dem letzten Jahr", 'series.kind === "federal" ? "federal" : "computed"', 'series.kind ?? "computed"'),
  series("Neu: zwei Flächen in Grau gleich", '"#006540"', '"#2a7a4f"'),
  sentence("Neu: Amt bleibt abgekürzt", "text = text.replace(new RegExp(", "text.replace(new RegExp("),
  sentence("Neu: Amt steht zweimal ganz da", "\\\\b`)", '\\\\b`, "g")'),
  picture("Neu: der Absender ist nicht umbrochen", 'inner - textWidth(card.address, look.small, "strong") - look.small * 2', "inner * 2"),
  picture("Neu: wer das Bild gemacht hat, fehlt", "shapes.push(lines(maker, margin, foot, look.small));", ""),
  chart("Neu: beim Ablesen fehlt «geschätzt»", '(isGuessed(one, year) ? "estimated" : null)', "null"),
  chart("Neu: beim Ablesen fehlt «Szenario»", "if (shared) read.push(", "if (false) read.push("),
  chart("Neu: beim Ablesen gilt das Szenario für alle", "states.every((state) => state === states[0]) ? states[0] : null", "states.find(Boolean)"),

  // ---- Funde der drei Leser
  plot("Stapel: Gerechnetes sieht aus wie gemessen", '        return measured ? area : [area, shape("path", edge)];', "        return area;"),
  plot(
    "Stapel: Gerechnetes deckt alles zu",
    "          opacity: measured ? null : 0.45,\n          stroke: INK.ground",
    "          stroke: INK.ground",
  ),
  plot(
    "Stapel: füllt Lücken",
    "years.filter((year) => series.every((one) => !lasts(one, year) || valueAt(one, year) !== null))",
    "years.filter((year) => series.every((one) => !lasts(one, year) || true))",
  ),
  plot("Stapel: Name fehlt, wenn die Reihe früher endet", "(one) => !one.points.at(-1)[1] || !reaches(one)", "(one) => !one.points.at(-1)[1]"),
  plot("Stapel: deckt die Grenze zu", "      border, // über den Flächen, sonst deckten sie die Linie zu\n", ""),
  plot(
    "Punkt: ein gerechnetes Jahr sieht aus wie gemessen",
    '"stroke-dasharray": isSolid(series, piece[0][0]) ? null :',
    '"stroke-dasharray": true ? null :',
  ),
  plot("Balken: ein geschätztes Jahr sieht aus wie gemessen", "const measured = isSolid(one, year);", "const measured = isMeasured(one, year);"),
  plot("Grund: ragt links hinaus", "const at = boundary < from ? left : scale.x(boundary);", "const at = scale.x(boundary);"),
  plot("Grenze: steht links vom Bild", "boundary !== null && boundary >= from && boundary < to", "boundary !== null && boundary < to"),
  plot("Band: füllt Lücken", "return piecesOf(shared, form).map((piece) => {", "return [shared].map((piece) => {"),
  plot("Achse: lauter Nullen", "const high = most === low ? low + 1 : most;", "const high = most;"),
  plot("Fläche: keine Zahlen, kein Satz", "  const why = undrawable(shown, form);\n", "  const why = null;\n"),
  series("Stapel: Minuswerte werden gezeichnet", '? "minus" : null;', "? null : null;"),
  series(
    "Achse: kleine Werte haben alle dieselbe Zahl",
    "Math.max(0, -Math.floor(Math.log10(step) + 1e-9))",
    "Math.min(3, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)))",
  ),
  picture("Legende: ein langer Name läuft aus dem Bild", "wrapText(entry.label, width - size * 1.6, size)", "[entry.label]"),
  table("Tabelle: der eigene Name einer Reihe fehlt", "content.series[Number(key.slice(1)) - 1]?.label", "undefined"),
  table("Tabelle: leere Klammer", "one.unit ? `${one.label} (${one.unit})` : one.label", "`${one.label} (${one.unit})`"),
  chart(
    "Tabelle: ohne Einheit",
    "const heads = headingsOf(card.content, card.values, t);",
    'const heads = [t("tabelle.jahr"), ...card.content.series.map((one) => one.label)];',
  ),
  shelf("Merken: merkt nicht, dass sich anderswo jemand angemeldet hat", "  await startShelf();\n  await findOwner();\n", "  await startShelf();\n"),
  shelf("Merken: schweigt der Server, landet es im Browser", "  if (current.failed) throw current.failed;\n", ""),
  shelf("Merken: voller Speicher, für immer", "    locked = null;\n  } catch", "  } catch"),
  shelf("Merken: zwei Fenster zugleich", "(globalThis.navigator?.locks ? navigator.locks.request(PLACE, work) : work())", "work()"),
  shelf("Merken: eine alte Antwort überschreibt die neue", " || before !== changes) return;", ") return;"),
  shelf("Merken: die volle Liste schweigt", "    if (on && shelfItems().length >= MOST) return announce", "    if (false) return announce"),
  library(
    "Bibliothek: «Rückgängig» bringt die Liste einer anderen Person",
    "shelfOwner() === person ? [...before, ...items] : items",
    "[...before, ...items]",
  ),
  library(
    "Bibliothek: ein Sprung leert die Suche",
    'if (location.hash.length > 1 && !values.has("suche") && !values.has("gemerkt")) return false;',
    "",
  ),
  library("Bibliothek: «Einen Moment» bleibt stehen", "    clearTimeout(slow); // jener der letzten Suche.", "    // jener der letzten Suche."),
  library("Bibliothek: der Fokus geht verloren", "    if (focused) (", "    if (false) ("),
  library("Bibliothek: ein ganzes Buch im Link", '(values.get("suche") ?? "").trim().slice(0, LONGEST)', '(values.get("suche") ?? "").trim()'),
  library("Bibliothek: wartet ewig auf die Suche", "await inTime(siteSearch())", "await siteSearch()"),
  plot("Band: die Ränder haben keinen Namen", "const several = shown.length > 1 && form", "const several = main.length > 1 && form"),
  library(
    "Bibliothek: «Dazu haben wir nichts», obwohl eine andere Art passt",
    "const otherKind = Boolean(result.names?.length) &&",
    "const otherKind = false &&",
  ),
  library("Bibliothek: Entferntes gilt als Treffer einer anderen Art", ' && result.how !== "near";', ";"),
  library("Bibliothek: «Alle Arten zeigen» tut nichts", '() => kindSwitch.querySelector("button").click()', "() => {}"),
  plot("Punkte: ohne Farbe sehen alle Reihen gleich aus", "of main.entries()) one.sign = index;", "of main.entries()) one.sign = index * 0;"),
  plot("Punkte: die Marke verliert die Form", ": dotOf(one, spot,", ": dotOf({}, spot,"),
  plot("Stapel: die Achse geht bis 120 Prozent", ".toPrecision(6))];", ".toPrecision(9))];"),
  plot("Marke: 63,00 statt 63", "one.decimals > 1 && Number.isInteger(value) ? { decimals: 0 } : {}", "{}"),
  // ---- Eigene Grafiken: was der Server annimmt
  form("Server: ein eigener Name für eine amtliche Reihe geht durch", `return "label" in one ? "label" : `, "return "),
  form("Server: ein Lauf ohne Einstellung geht durch", `if (!("setting" in one)) return "setting";`, ""),
  form("Server: gestapelt geht alles", `form === "stacked" && series.some`, `form === "gestapelt" && series.some`),
  form("Server: ein Index auf Balken geht durch", `indexYear !== undefined && form !== "line"`, `indexYear === null && form !== "line"`),
  form("Server: zu viele Läufe gehen durch", "if (runs.size > MOST.runs) return", "if (runs.size > 99) return"),
  form("Server: auf Folien gelten die Regeln nicht", "const field = problemInRules(chart);", "const field = null;"),
  others("Notizen gehen an andere", `title: ["text", "source"],`, `title: ["text", "source", "notes"],`),
  // ---- Eigene Grafiken: Regeln und Werte
  own("Zwei Einheiten teilen sich eine Achse", "axesOf(content, offers).length > 1 && content.index_year === undefined", "false"),
  own("Der Beginn dreht die Richtung, und niemand sagt es", "Math.sign(chosen) === -Math.sign(whole)", "Math.sign(chosen) === 2"),
  own("Selbst getippte Zahlen fallen nicht auf", "!/^(?:1[89]|2[01])\\d\\d$/.test(number)", "number.length > 9"),
  state("Der Index beginnt nicht bei 100", "(100 * value) / base", "(99 * value) / base"),
  state("Ein Vielfaches von null", "if (base <= 0) throw", "if (false) throw"),
  state("Eine Stufe wird zur Schräge", "const whole = isStepped ? one : everyYear(one);", "const whole = one;"),
  state("Die Einheit des Modells stimmt nicht", "value === null ? null : value * size.times", "value === null ? null : value * size.times * 1.01"),
  state("Fehlt dem Modell ein Wert, steht eine Null da", "value === null ? null : value * size.times", "value * size.times"),
  state("Das falsche Szenario", `.runs[scenario].yearly`, `.runs.base.yearly`),
  state(
    "Eine Fassung legt nur den Ausschnitt ab",
    "return { ...found, series: kept(content, found.series) };",
    "return (await resolve(content)).values;",
  ),
  beside("Unter der Grafik fehlt, womit gerechnet ist", `if (plain.length) notes.push(t("eigen.geltendes_recht"));`, ""),
  beside("Nach 2040 fehlt der Hinweis", "content.x.to > last", "content.x.to > 9999"),
  beside("Die Auswahl steht nicht im Bild", "if (isPart) sentences.push", "if (false) sentences.push"),
  // ---- Folien
  slide(
    "Der Absender fehlt",
    `const maker = author ? t("folienbild.von", { name: author }) : t("folienbild.ohne_name");`,
    `const maker = t("folienbild.ohne_name");`,
  ),
  slide("Langes ragt hinaus", "if (tall <= height || size === sizes.at(-1))", "if (true)"),
  slide("Ein langes Wort ragt hinaus", "if (textWidth(word, size, face) <= width) return word;", "return word;"),
  slide("Ein Satz mit neuen Zahlen steht bei alten Werten", "if (isSame) return", "if (true) return"),
  slide("Eine fehlende Grafik nimmt den ganzen Vortrag mit", "if (!(error instanceof MissingSeries)) throw error;", "throw error;"),
  slide("Quellen fehlen auf der Folie mit Quellen", "if (y + one.height > foot.top) y = start();", "if (y + one.height > foot.top) break;"),
  office("PowerPoint verbindet fehlende Jahre", `displayBlanksAs: "gap"`, `displayBlanksAs: "span"`),
  office("In der Tabelle fehlt die Null", `value === null ? "" : cell.replace`, `!value ? "" : cell.replace`),
  office("Gerechnetes ist durchgezogen", "if (isDashed) next", "if (false) next"),
  office("Die Achse beginnt nicht bei null", "ticksFor(Math.min(0, ...numbers)", "ticksFor(Math.min(...numbers)"),
  office("Notizen gehen ungefragt mit", "if (withNotes && page.notes)", "if (page.notes)"),
  office("Eine Stufe gilt zu lange zurück", "start < year + 1", "start <= year"),
  // ---- Bedienung
  editor("Ein altes Bild bleibt stehen, wenn es keines geben darf", "      showBlock(reason);\n", ""),
  editor("Dieselbe Grösse nochmals legt zwei Linien aufeinander", `["base", "low", "high"].find((name) => !used.includes(name)) ?? "base"`, `"base"`),
  decks("Notizen stehen auf der Folie", 'clear(notes).append(line("notes"', 'clear(notes).append(line("text"'),
  decks("Schieben verliert eine Folie", "now.slides.splice(place, 0, ...now.slides.splice(from, 1));", "now.slides.splice(from, 1);"),
  show("Nach dem Drucken bleiben die Seiten liegen", "    sheet.remove();\n", ""),
  show("Das zweite Fenster bleibt offen", "speaker?.close();", ""),
  show("Das Szenario wechselt nur zum Schein", "pages.splice(place, 1, ...fresh);", ""),
  seen("Die Seite sagt nicht, von wem es ist", "t(`oeffentlich_von.${view.kind}`, { name: view.author.name })", `""`),
  // ---- Was das Gegenlesen fand
  state("Eine Marke zeigt nach dem Umordnen auf eine andere Reihe", "[id, `s${index + 1}`]", "[id, `s${content.series.length - index}`]"),
  state("Eine Marke nach dem Platz geht durch", "(name in names ? lookup(name, year) : null)", "lookup(name, year)"),
  state("Der eigene Name verdrängt, was die Linie misst", "label: `${size.alone}, ${name}`", "label: name"),
  state("Zwei Einheiten kommen durch die Freigabe", `if (reason) throw new MissingSeries(reason, "blocked");`, ""),
  state("Mitten im Jahr gilt der alte Satz", "start < year + 1", "start <= year"),
  beside("Dass der Wert am Jahresende gilt, steht nirgends", `notes.push(t("eigen.jahresende"))`, "notes.push()"),
  others("Eine liegen gebliebene Deutung geht mit", "opinion: _opinion, ...rest", "...rest"),
  slide("Ein veröffentlichter Vortrag bietet andere Szenarien an", "scenario: stored ? null : scenarioOf(slide)", "scenario: scenarioOf(slide)"),
  slide("Eine grosse Zahl gilt immer als Fakt", `isMeasured(series, year) && !isGuessed(series, year) ? "fact" : kindAfter(series)`, `"fact"`),
  slide("Ein Vorleseprogramm erfährt keine Werte", `box.kind === "chart" ? chartInWords(box, t) : []`, "[]"),
  office("Gerechnete Balken sind voll", "if (isLater) {", "if (false) {"),
  decks("Eine späte Folie verdrängt die gewählte", "place === stage && slide.id !== chosen", "false"),
  decks("Getippte Zahlen auf Folien bleiben unerwähnt", "} else showTyped();", "}"),
  seen("Zwei Einheiten auf einer Achse, öffentlich", `if (blockedBy(content, offers)) throw`, "if (false) throw"),
  office("In der Legende stehen Jahre statt Namen", "if (parts.length < 2 || isShared) return parts;", "if (parts.length < 2) return parts;"),
  office("Eine ganz gerechnete Reihe hat volle Balken", "if (isHatched) next", "if (false) next"),
  beside("In Grau weiss niemand, welcher Balken zu welcher Reihe gehört", `order ?? "eigen.gezeigt"`, `"eigen.gezeigt"`),
  show("Ein verbotenes zweites Fenster bleibt unbemerkt", `note.textContent = t("zeigen.kein_fenster");`, ""),
  page("Seite: ein alter Link sagt nichts", "dayNumber(then) < dayNumber(stand)", "false"),
  page("Seite: der Link nennt den Stand nicht", "stand ? `${address}#stand=${stand}` : address", "address"),
  library(
    "Bibliothek: bei Treffern lässt sich nicht sagen, dass keiner passt",
    "if (state.text) more.append",
    'if (result.how === "near" || nothing) more.append',
  ),
  // ---- Teilen und veröffentlichen
  sharing("Zu viele Zahlen fallen erst beim Freigeben auf", "JSON.stringify(series).length > LARGEST", "false"),
  sharing("Eine unfertige Folie lässt sich einreichen", "if (gaps.length)", "if (false)"),
  seen("Eine Fassung ohne Zahlen nimmt jene von heute", 'view.state === "shared_draft"', "!view.result"),
  seen("Zurückgezogenes trägt keinen Vermerk", 'view.state === "withdrawn" ? band', "false ? band"),
  links("Unter /folien steht auch eine Grafik", "!== kind) return null", "=== null) return null"),
  links("Der Link nennt die Person nicht", "${noun} von ${name}: ${title}", "${title}"),
  bench("Übernimmt ein anderes Fenster beim Laden, schreiben beide", "rules, onMade: hold.watch }", "rules }"),
  // ---- Freigeben im Team
  stored("Eine neue Quellenangabe gilt als neue Zahl", '"computed_at", "sources", "as_of"', '"computed_at"'),
  stored("Ein neuer Satz neben den Zahlen gilt als neue Zahl", '{ guide: "text", breaks: "short" }', "{}"),
  stored("Ein anderer Richtwert gilt nicht als neue Zahl", '"sources", "as_of"]);', '"sources", "as_of", "guide"]);'),
  link("Ein vorläufig abgeschalteter Link bietet einen Knopf an, den der Server ablehnt", 'doc.link.state === "paused"', "false"),
  office("Steuerzeichen machen die PowerPoint-Datei kaputt", "cleanAll({ pages: given,", "({ pages: given,"),
  drawing("Steuerzeichen machen das Bild kaputt", "cleanText(String(text))", "String(text)"),
  slide("U+000B eines alten Entwurfs wird erst nach dem Messen ein Umbruch", "cleanAll({ content: given,", "({ content: given,"),
  signs("Zwei Wörter kleben aneinander", 'text.replaceAll("\\v", "\\n")', "text"),
  body("Der Server speichert Steuerzeichen", "const clean = cleanAll(body);", "const clean = body;"),
  {
    ...body("Ein Text im Vorschlag geht mit Steuerzeichen zum Server", "cleanText(child.data)", "child.data"),
    file: "../web/static/js/plattform/arbeitsplatz/feld.js",
  },
  {
    ...signs("Der Zeiger springt beim Aufräumen", "clean(target.value.slice(0, target.selectionStart)).length", "target.selectionStart"),
    tests: ["tests/grafiken/werkstatt.test.js"],
  },
  pasted("Eingefügte Steuerzeichen bleiben im Feld", 'document.addEventListener("input", cleanField, true);', ""),
  stored("Eine neue Faktengrafik bleibt unbemerkt", 'kind === "proposal" ? "daten/plattform/modell.json"', 'kind ? "daten/plattform/modell.json"'),
  stored("Neue Faktendaten lassen Vorschläge neu rechnen", '[siteModel(), siteModel("chart")]', '[siteModel("chart"), siteModel("chart")]'),
  check("Eine andere Reihe unter derselben Kennung fällt nicht auf", "[ref, setting ?? null]", "[setting ?? null]"),
  check("Vertauschte Folien fallen nicht auf", 'other("reihenfolge", order(old.slides, now.slides), order(now.slides, old.slides));', ""),
  check("Die Deutung fehlt in der Liste für das Team", '{ field: "deutung", texts: [chart.opinion] },', ""),
  check("Text in geschweiften Klammern gilt als Zahl aus der Reihe", ": texts)),", ": texts.flatMap((text) => text.split(/\\{[^{}]+\\}/)))),"),
  check("Ein Name an der falschen Reihe fällt nicht auf", '[bild ?? "", field, nummer].join(" ")', '[bild ?? "", field].join(" ")'),
  check("Wartet derselbe Inhalt, heisst es zu Unrecht «noch nicht öffentlich»", "same(sorted(one), sorted(other))", "same(one, other)"),
  values("Ein Satz verschwindet im Bild, und niemand merkt es", "if (present(chart, { series }).isIncomplete)", "if (false)"),
  values("In einer Marke lässt sich rechnen", 'if (!onlyPlainMarks(content.statement ?? "")) throw', "if (false) throw"),
  approve("Die Nachkontrolle zeigt etwas anderes als die Seite", 'split("/")))?.result ?? null', 'split("/")))?.result_now ?? null'),
  approve("Bei Abgelehntem fehlt dem Team das Bild", "stored ?? (await own.valuesFor(details.content))", "stored"),
  shownAs("Eine Lücke im Bild fällt beim Zeichnen nicht auf", "return !pages.some(({ isIncomplete }) => isIncomplete);", "return true;"),
  check("Eine Folie mit einer Lücke lässt sich freigeben", "unfinished(content.slides, await loadOffers()).length", "false"),
  check("Eine andere Zahl fällt im Vergleich nicht auf", ".filter((one) => !isNear(one.before, one.after));", ".filter(() => false);"),
  check("Eine andere Einheit fällt im Vergleich nicht auf", " || old.unit !== now.unit", ""),
  check("Ein neuer Name versteckt eine andere Zahl", "isOther ? isOther(key) : old.label !== now.label", "old.label !== now.label"),
  check("Eine andere Einstellung gilt als dieselbe Reihe", "sorted([ref, setting ?? null, chart.index_year ?? null])", "[ref]"),
  approve("Das Team sieht beim Berichtigen nicht, welche Zahl anders ist", 'before ? numberTable(words, details, before, result) : ""', '""'),
  approve("Freigeben geht ohne eine Zahl", 'if (!result) throw new ResultError("missing");', ""),
  approve("Zahlen aus der Tabelle gelten als getippt", "return node === reading ? [] : [...node.children].flatMap(partsToMark);", "return [node];"),
  approve("Grafiken fehlen nach einem neuen Modell", "await resultOf(item.kind, item.input,", 'await resultOf("proposal", item.input,'),
  approve("Ein anderes Ergebnis verschwindet ohne Frage", 'details.kind !== "proposal" && checks.some', "false && checks.some"),
  shownAs("Ohne Namen sieht eine fremde Grafik aus wie von OpenAHV", "view.author.name ? view : {", "true ? view : {"),
  slides("Auf der Titelfolie steht ein Satzstück statt eines Namens", "...(isUnnamed ? []", "...(false ? []"),
  link("Ein gesperrter Stand bietet einen Link an", '["barred", "closed"].includes', '["closed"].includes'),
  link("Ein abgeschalteter Link lässt sich neu erstellen", '["barred", "closed"].includes', '["barred"].includes'),
  link(
    "Nach einem Verbergen durch das Team heisst es, der neue Link zeige nichts",
    'link ? [t("liest.verborgen_fassung"), t("liest.alle_link")] : ',
    "",
  ),
  kinds("Eine Meldung nennt jede Grafik «Vorschlag»", "`${PAGE[kind].slice(1)}:${code}", "`vorschlag:${code}"),
  submits("Der Knopf für den Einspruch bleibt nach der Frist stehen", "!until || until <= new Date().toISOString()", "!until"),
  submits("Das Fenster für den Einspruch liegt hinter dem Formular", "dialog?.close();", ""),
  kinds("Bei Grafiken steht «Vorschlag»", 'if (kind === "proposal") return t;', "return t;"),
  shared("Der geheime Schlüssel steht im Bild", 'address: siteAddress("/teilen") }', "address: location.href }"),
  ...[
    [
      "G/stand.js",
      "keiner Folie mehr",
      "Name und Zahlen eines Vorschlags bleiben im Vortrag liegen",
      "!isProposal(chart.series[Number(key.slice(1)) - 1])",
      "true",
    ],
    [
      "G/stand.js",
      "keiner Folie mehr",
      "Fehlt ein Vorschlag, heisst es nur, eine Reihe fehle",
      '["not_found", "gone"].includes(error.code) ? new',
      "false ? new",
    ],
    ["G/stand.js", "heissen auf der Folie verschieden", "Zwei Vorschläge heissen gleich", "name === undefined || same.length === 1", "true"],
    ["G/stand.js", "bei seiner Freigabe", "Ein alter Vortrag zeigt neue Zahlen", "view.result_now.computed_at <= stored.computed_at", "true"],
    ["G/stand.js", "in Monaten", "Ein Vorschlag steht in Prozent statt in Monaten", "value === null ? null : value * fund.times", "value"],
    ["G/stand.js", "Drehbuch", "Unter einem Vorschlag steht keine Quelle", 't("vorschlag.quelle", {', 't("vorschlag.reihe", {'],
    [
      "G/folienbau.js",
      "Szenario für alle Linien",
      "Nur das geltende Recht wechselt das Szenario",
      "isProposal(one) ? { ...one, scenario } : one",
      "one",
    ],
    ["G/folienbau.js", "Drehbuch", "Eine getippte Zahl steht ohne Hinweis da", "return numbers.length ?", "return false ?"],
    ["G/folienbau.js", "Drehbuch", "Auf der Titelfolie fehlt der Titel des Vortrags", "slide.title || deckTitle || t(", "slide.title || t("],
    ["G/folien.js", "während der Vortrag offen ist", "Die Datei zeigt, was beim Laden noch öffentlich war", "forgetProposals(); // Was", "// Was"],
    [
      "G/uebernehmen.js",
      "schon zu viele",
      "Der Server nimmt den Vortrag nicht mehr an, und niemand sagt es",
      "[...draft.content.slides, slide] }) > MOST.runs",
      "[] }) > MOST.runs",
    ],
    [
      "G/stand.js",
      "einem anderen Stand",
      "Zwei Stände des Modells liegen ohne ein Wort nebeneinander",
      "same.fingerprint !== today.fingerprint",
      "false",
    ],
    ["G/rand.js", "Zurückgezogen", "Dass ein Vorschlag zurückgezogen ist, steht nirgends", 'withdrawn && t("eigen', 'false && t("eigen'],
    [
      "G/uebernehmen.js",
      "Drehbuch",
      "Die Vorschläge stehen in einer anderen Reihenfolge",
      "for (const one of wanted) series",
      "for (const one of [...wanted].reverse()) series",
    ],
    [
      "G/uebernehmen.js",
      "Ohne Konto steht da",
      "Ohne Konto steht nicht da, was es braucht",
      "if (!place.querySelector('a[href^=\"/anmelden\"]')) return;",
      "return;",
    ],
    ["G/vortraege.js", "vorhandenen Vortrag", "Beim Neuladen kommt die Folie nochmals", 'history.replaceState(null, "", `#${target}`);', ""],
    ["G/folien.js", "Drehbuch", "Leere Folien gehen ohne ein Wort in die Datei", "(page.isEmpty || page.isIncomplete)", "false"],
    [
      "../web/static/js/plattform/vorschlaege/vergleich.js",
      "Drehbuch",
      "Vom Vergleich führt kein Weg in einen Vortrag",
      "const talk = computed.length",
      "const talk = false",
    ],
    [
      "../web/static/js/plattform/arbeitsplatz/liste.js",
      "vom Arbeitsplatz",
      "Der Arbeitsplatz zeigt die Vorträge zu früh",
      'kind === "proposal" && fromStage(3)',
      'kind === "proposal"',
    ],
    [
      "../web/static/js/plattform/arbeitsplatz/liste.js",
      "weist nicht auf sich selbst hin",
      "Auch die Liste der Vorträge führt zu den Vorträgen",
      'kind === "proposal" && fromStage(3)',
      "fromStage(3)",
    ],
    ["G/stand.js", "für eine Organisation", "Für wen eine Person spricht, fehlt auf der Folie", "name: organisation ? t(", "name: false ? t("],
    [
      "src/grafiken/pruefen.js",
      "Server: Ein Vorschlag",
      "Ein Vorschlag lässt sich stapeln",
      "!isFact(one) || factOf(one)",
      "isRun(one) || factOf(one)",
    ],
  ].map(([file, only, name, from, to]) => ({ ...at(file, "vorschlaege")(name, from, to), only })),
];

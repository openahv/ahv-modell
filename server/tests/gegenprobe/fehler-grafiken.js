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
  plot("Gerechnetes: durchgezogen", '"stroke-dasharray": measured ? null : `${(size * 0.5)', '"stroke-dasharray": true ? null : `${(size * 0.5)'),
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
  shelf("Merken: ein Klick vor der Antwort geht verloren", "  await startShelf();\n  if (owner === null) {", "  if (owner === null) {"),
  shelf("Merken: «Zurück» zeigt den alten Stand", 'globalThis.addEventListener?.("pageshow"', 'globalThis.addEventListener?.("pagehide"'),
  shelf("Merken: das andere Fenster bleibt unbemerkt", "event.key === PLACE && owner === null && again()", "false"),
  shelf("Merken: gesperrter Speicher", "    locked = list;\n", ""),
  shelf("Merken: alles kommt herein", 'typeof ref === "string" && REF.test(ref)', 'typeof ref === "string"'),
  shelf("Merken: speichert unnötig", "if (together.length > before.length) await", "await"),
  shelf("Merken: Knopf ohne Titel", 't("merken.fuer", { wort: text.textContent, titel: title })', "text.textContent"),
  // ---- Bibliothek
  library("Bibliothek: alte Antwort überschreibt neue", "    if (mine !== round) return;\n", ""),
  library("Bibliothek: nahe Fragen fehlen", ": found.slice(0, NEAR);", ": [];"),
  library("Bibliothek: nahe Fragen gelten als Treffer", 'how: fits ? "fits" : "near" }', 'how: "fits" }'),
  library("Bibliothek: nahe Fragen ohne Ende", ": found.slice(0, NEAR);", ": found;"),
  library("Bibliothek: was kaum passt, gilt auch als Treffer", "found.filter(({ score }) => score >= found[0].score * SHARE)", "found"),
  library(
    "Bibliothek: fremde Stellen aus der Suche",
    "    .filter(({ name }) => cards.has(name));\n  const fits",
    "    .filter(Boolean);\n  const fits",
  ),
  library(
    "Bibliothek: findet sie nichts, ist die Seite leer",
    "const nothing = result.names !== null && !chosen.length && !state.picked;",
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
  library("Bibliothek: Rückgängig fehlt", "run: () => change((items) => [...before, ...items])", "run: () => {}"),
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
  chart("Grafik: Tag der Rechnung bei amtlichen Reihen", "computed: isComputed && values.computed_at", "computed: values.computed_at"),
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
    "const solid = isSolid(piece[index]) && isSolid(point);",
    "const solid = isSolid(point);",
  ),
  plot("Neu: der helle Grund ist zu kurz", "width: end - start, height: scale.bottom", "width: (end - start) * 0.7, height: scale.bottom"),
  plot("Neu: die Worte zur Schätzung fehlen", "label(x, scale.top - size * 0.75, guess.short, size * 0.92),", ""),
  plot("Neu: Schätzung und Szenario überdecken sich", "Math.max(scale.left, taken) - size)", "scale.left)"),
  plot("Neu: die Linie zum Namen beginnt falsch", "        y1: wanted[index],\n", "        y1: spots[index],\n"),
  plot("Neu: die Linie endet vor der Fläche", "        y2: scale.y(low + value / 2),\n", "        y2: scale.top,\n"),
  plot("Neu: eine beendete Fläche steht am Rand", 'form === "stacked" ? main.filter((one) => !one.points.at(-1)[1]) : []', "[]"),
  plot(
    "Neu: der Wert des letzten Balkens steht über dem davor",
    'right = form === "bar" ? w + size * 0.8 : w / 2',
    "right = false ? w + size * 0.8 : w / 2",
  ),
  plot("Neu: ein Punkt ohne Wert bleibt stehen", "lost.push(head); // ein", "marks.push(dot); lost.push(head); // ein"),
  plot("Neu: verlorene Werte bleiben unbemerkt", "lost.push(head); // ein", "// ein"),
  plot("Neu: die Vergleichslinie hat keinen Namen", 'one.role !== "range" || form === "stacked"', 'one.role === "main" || form === "stacked"'),
  series("Neu: Behauptung «Fakt» gilt nach dem letzten Jahr", 'series.kind === "federal" ? "federal" : "computed"', 'series.kind ?? "computed"'),
  series("Neu: zwei Flächen in Grau gleich", '"#006540"', '"#2a7a4f"'),
  sentence("Neu: Amt bleibt abgekürzt", "text = text.replace(new RegExp(", "text.replace(new RegExp("),
  sentence("Neu: Amt steht zweimal ganz da", "\\\\b`)", '\\\\b`, "g")'),
  picture("Neu: der Absender ist nicht umbrochen", 'inner - textWidth(card.address, look.small, "strong") - look.small * 2', "inner * 2"),
  picture("Neu: wer das Bild gemacht hat, fehlt", "shapes.push(lines(maker, margin, foot, look.small));", ""),
  chart("Neu: beim Ablesen fehlt «geschätzt»", '(isGuessed(one, year) ? "estimated" : null)', "null"),
  chart("Neu: beim Ablesen fehlt «Szenario»", "if (shared) read.push(", "if (false) read.push("),
  chart("Neu: beim Ablesen gilt das Szenario für alle", "states.every((state) => state === states[0]) ? states[0] : null", "states.find(Boolean)"),
];

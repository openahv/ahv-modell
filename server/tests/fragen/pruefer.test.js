// Der Prüfer gibt jeden Satz der KI einzeln frei. Hier antwortet sie so schlimm wie möglich, und jeder falsche Satz muss für sich allein hängen bleiben.
// Dieselbe Prüfung mit der echten Wissensbasis und Tausenden verfälschter Sätze macht tests/test_plattform_fragen_wissen.py (die Sätze dafür verfälscht proben.js).

import assert from "node:assert/strict";
import { test } from "node:test";
import { leans } from "../../../web/static/js/plattform/fragen/geprueft.js";
import { checkerOf } from "../../../web/static/js/plattform/fragen/pruefer.js";
import { sentencesOf } from "../../../web/static/js/plattform/fragen/lesen.js";
import { tidied } from "../../../web/static/js/plattform/fragen/verbote.js";
import { FACTS, INDEX, PLACES } from "./beispielwissen.js";

const ORDER = Object.keys(PLACES);
// Hier geht es um den Wortlaut der KI: Belegt ihn eine Stelle? Welcher Satz am Ende dasteht, prüft geprueft.test.js.
const checker = (question, more = {}) => {
  const check = checkerOf({ index: INDEX, facts: FACTS, places: Object.values(PLACES), question, ...more });
  return { ...check, sentence: check.wording };
};
const at = (id) => ORDER.indexOf(id);
const say = (id, text, question = "Wie steht es um die AHV?", more = {}) => checker(question, more).sentence({ text, places: [at(id)] });
const shown = ({ parts }) => parts.map((part) => (typeof part === "string" ? part : `[${part.label}${part.note ? `|${part.note}` : ""}]`)).join("");

const passes = (id, text, wanted = text, question = undefined, more = undefined) => {
  const result = say(id, text, question, more);
  assert.ok(result.ok, `${result.reason}: ${text}`);
  assert.equal(shown(result), wanted);
};
const stops = (id, text, reasons, question = undefined, more = undefined) => {
  const result = say(id, text, question, more);
  assert.ok(!result.ok, `durchgekommen: ${text}`);
  if (reasons) assert.ok([reasons].flat().includes(result.reason), `${result.reason} statt ${reasons}: ${text}`);
};

test("richtige Sätze kommen durch, und jede Zahl des Modells setzt die Seite ein", () => {
  passes(
    "antwort.fonds_leer",
    "Nach dieser Rechnung ist das Geld im Fonds {fund_used_up_first: 2045} aufgebraucht.",
    "Nach dieser Rechnung ist das Geld im Fonds [2045] aufgebraucht.",
  );
  passes("antwort.fonds_leer", "Nach dieser Rechnung ist der Fonds 2045 leer.", "Nach dieser Rechnung ist der Fonds [2045] leer.");
  passes(
    "antwort.fonds_leer",
    "Im Szenario mit weniger Bevölkerung ist das Geld {fund_used_up_first|low} aufgebraucht.",
    "Im Szenario mit weniger Bevölkerung ist das Geld [2039] aufgebraucht.",
  );
  passes(
    "antwort.rentenalter_66",
    "Steigt das Rentenalter ab 2030 auf 66 Jahre, stehen Ende 2040 70,8 % der Ausgaben eines Jahres im Fonds.",
    "Steigt das Rentenalter ab 2030 auf 66 Jahre, stehen Ende 2040 [70,8 %] der Ausgaben eines Jahres im Fonds.",
  );
  passes("zahl.ausgaben", "Die AHV gibt 2030 {expenditure@2030} aus.", "Die AHV gibt 2030 [66,8 Mrd. Fr.|laufende Preise] aus.");
  passes("gesetz.ahvg-107", "Nach Art. 107 Abs. 3 AHVG darf der Fonds in der Regel nicht unter eine Jahresausgabe sinken.");
  passes("antwort.fonds_leer", "Die Renten verschwinden damit nicht.");
});

test("steht die Einheit nur im Satz, bleibt sie dort", () => {
  const text = "Heute kommen 32,8 Personen ab 65 auf 100 Personen von 20 bis 64 Jahren.";
  const place = {
    ...PLACES["antwort.wie_weit"],
    pieces: [{ text, marks: [["32,8", "b|old_age_dependency_ratio|beobachtet|2025", text.indexOf("32,8")]] }],
  };
  const given = "Heute kommen {old_age_dependency_ratio@2025: 32,8} Personen ab 65 auf 100 Personen von 20 bis 64 Jahren.";
  const result = checker("Wie alt ist die Bevölkerung?", { places: [place] }).sentence({ text: given, places: [0] });
  assert.equal(shown(result), "Heute kommen [32,8|2025] Personen ab 65 auf 100 Personen von 20 bis 64 Jahren.");
});

test("fehlt im Satz das Jahr oder das Szenario, schreibt die Seite es dazu", () => {
  passes(
    "zahl.ausgaben",
    "Die Ausgaben der AHV betragen dann {expenditure@2030}.",
    "Die Ausgaben der AHV betragen dann [66,8 Mrd. Fr.|2030, laufende Preise].",
  );
  passes("zahl.ausgaben", "Die AHV gibt 2030 {expenditure@2030|low} aus.", "Die AHV gibt 2030 [65,9 Mrd. Fr.|laufende Preise, BFS tief] aus.");
});

test("fehlt bei einem Betrag aus einer fertigen Antwort, zu welchen Preisen er gilt, schreibt die Seite es dazu", () => {
  const priced = "Käme sie ab 2030 dazu, würde die AHV im Jahr 2040 rund [5,3 Milliarden Franken|Preise von 2025] mehr ausgeben.";
  passes("antwort.vierzehnte", "Käme sie ab 2030 dazu, würde die AHV im Jahr 2040 rund 5,3 Milliarden Franken mehr ausgeben.", priced);
  passes("antwort.vierzehnte", "Käme sie ab 2030 dazu, würde die AHV im Jahr 2040 rund 5,3 Milliarden Franken mehr ausgeben, zu Preisen von 2025.");
  passes("antwort.vierzehnte", "Die Kantone zahlten 2025 zusammen 2’528 Millionen Franken."); // ein Betrag der Statistik braucht keinen Zusatz
});

test("eine falsche Zahl bleibt hängen, auch wenn nur eine Ziffer, die Einheit oder das Vorzeichen nicht stimmt", () => {
  stops("antwort.rentenalter_66", "Ohne Änderung stehen Ende 2040 28,8 % der Ausgaben eines Jahres im Fonds.", "number");
  stops("antwort.rentenalter_66", "Ohne Änderung stehen Ende 2040 298 % der Ausgaben eines Jahres im Fonds.", "number");
  stops("antwort.rentenalter_66", "Ohne Änderung stehen Ende 2040 −29,8 % der Ausgaben eines Jahres im Fonds.");
  stops("antwort.rentenalter_66", "Ohne Änderung stehen Ende 2040 29,8 Milliarden Franken im Fonds.");
  stops("zahl.ausgaben", "Die AHV gibt 2030 66,8 Mio. Fr. aus.");
  stops("zahl.ausgaben", "Die AHV gibt 2030 {expenditure@2030} Millionen aus.", "unit");
  stops("antwort.fonds_leer", "Die laufenden Einnahmen decken 59 % der Ausgaben.", "number");
  stops("antwort.fonds_leer", "Die laufenden Einnahmen decken 95 % der Ausgaben, das sind 4711 Franken pro Kopf.", ["number", "context"]);
});

test("eine richtige Zahl vom falschen Jahr, aus dem falschen Szenario oder zur falschen Grösse bleibt hängen", () => {
  stops("antwort.rentenalter_66", "Ohne Änderung stehen Ende 2050 29,8 % der Ausgaben eines Jahres im Fonds.");
  stops("zahl.ausgaben", "Die AHV gibt 2029 {expenditure@2030} aus.", "context");
  stops("antwort.rentenalter_66", "Ohne Änderung stehen Ende 2050 {fund_ratio@2040} der Ausgaben eines Jahres im Fonds.", "context");
  stops("zahl.ausgaben", "Die AHV gibt 2029 66,8 Mrd. Fr. aus.");
  stops("zahl.ausgaben", "Die Einnahmen der AHV betragen 2030 {expenditure@2030}.", "context");
  stops("antwort.fonds_leer", "Im Szenario mit weniger Bevölkerung ist das Geld im Fonds 2045 aufgebraucht.");
  stops("antwort.fonds_leer", "Im Szenario mit mehr Bevölkerung ist das Geld im Fonds {fund_used_up_first|low} aufgebraucht.");
  stops("zahl.ausgaben", "Im Szenario mit mehr Bevölkerung gibt die AHV 2030 {expenditure@2030|low} aus.", "context");
  stops("antwort.rentenalter_66", "Ende 2040 stehen 70,8 % der Ausgaben eines Jahres im Fonds.", "context"); // Ohne «wenn» klingt es wie die Rechnung von heute.
  stops("antwort.fonds_leer", "Der Fonds ist 2035 leer.");
  stops("antwort.fonds_leer", "2035 decken die laufenden Einnahmen 95 % der Ausgaben.");
  stops("antwort.fonds_leer", "Ab 2060 ist der Fonds leer.");
  stops("antwort.aufschub", "Nach 4 Jahren ist die Rente um 17,1 Prozent höher.");
});

test("erfundene Marken bleiben hängen", () => {
  stops("zahl.ausgaben", "Die AHV gibt 2031 {expenditure@2031} aus.", "mark");
  stops("zahl.ausgaben", "Die AHV gibt 2030 {erfunden@2030: 12 Mrd. Fr.} aus.", "mark");
  stops("zahl.ausgaben", "Die AHV gibt 2030 {expenditure@2030|high} aus.", "mark");
  // Die Seite setzt immer ihren Wert ein. Schreibt die KI einen anderen in die Marke, hat sie wohl zwei Marken verwechselt.
  passes("zahl.ausgaben", "Die AHV gibt 2030 {expenditure@2030: 66,8 Mrd. Fr.} aus.", "Die AHV gibt 2030 [66,8 Mrd. Fr.|laufende Preise] aus.");
  stops("zahl.ausgaben", "Die AHV gibt 2030 {expenditure@2030: 999 Mrd. Fr.} aus.", "mark");
});

test("ein erfundener Artikel, Absatz oder ein anderes Gesetz bleibt hängen", () => {
  stops("gesetz.ahvg-107", "Nach Art. 108 AHVG darf der Fonds in der Regel nicht unter eine Jahresausgabe sinken.", "article");
  stops("gesetz.ahvg-107", "Nach Art. 107 Abs. 4 AHVG darf der Fonds in der Regel nicht unter eine Jahresausgabe sinken.", "article");
  stops("gesetz.ahvg-107", "Nach Art. 107 IVG darf der Fonds in der Regel nicht unter eine Jahresausgabe sinken.", ["article", "source"]);
  stops("antwort.fonds_leer", "Nach Artikel 12 der Bundesverfassung verschwinden die Renten damit nicht.", "article");
  stops("antwort.fonds_leer", "Die Renten verschwinden damit nicht (Entscheid D-9.9).", "source");
});

const place = (text) => ({ ...PLACES["antwort.wie_weit"], pieces: [{ text, marks: [] }] });

// Alle diese Sätze kamen am 24.12.2026 bei einem Leser durch, der den Prüfer überlisten sollte.
test("ein vertauschtes, erfundenes oder zu starkes Wort hält den Satz auf, auch wenn jede Zahl stimmt", () => {
  const false_ = [
    ["antwort.lebenserwartung", "2030 sind es für Frauen 83,51 Jahre und für Männer 86,84 Jahre."],
    ["antwort.fonds_leer", "Die laufenden Einnahmen decken in diesem Jahr 95 % der Renten nicht."],
    ["antwort.fonds_leer", "Die Ausgaben decken auch in diesem Jahr 95 % der Einnahmen."],
    ["antwort.vierzehnte", "Käme sie ab 2030 dazu, würde die AHV im Jahr 2040 rund 5,3 Milliarden Franken mehr einnehmen."],
    ["antwort.vierzehnte", "Die Kantone erhielten 2025 zusammen 2’528 Millionen Franken."],
    ["antwort.aufschub", "Nach einem Jahr sinkt die Rente um 5,2 Prozent."],
    ["antwort.aufschub", "Nach einem Vorbezug von einem Jahr ist die Rente um 5,2 Prozent höher."],
    ["gesetz.ahvg-107", "Abs. 3: Der AHV-Ausgleichsfonds darf in der Regel nicht unter den Betrag einer Monatsausgabe sinken."],
    ["gesetz.ahvg-107", "Der AHV-Ausgleichsfonds darf nie unter den Betrag einer Jahresausgabe sinken."],
    ["gesetz.ahvg-107", "Der AHV-Ausgleichsfonds darf nicht unter den Betrag einer Jahresausgabe sinken."],
    ["antwort.lebenserwartung", "Für die volle Rente braucht es nur 44 Jahre."],
    ["antwort.lebenserwartung", "Für die volle Rente braucht es mindestens einundvierzig Jahre."],
    ["antwort.lebenserwartung", "Für die volle Rente braucht es mindestens dreizehn Jahre."],
    ["antwort.lebenserwartung", "Für die volle Rente braucht es mindestens hundertzwanzig Jahre."],
    ["antwort.lebenserwartung", "Für die volle Rente braucht es mindestens ４５ Jahre."],
    ["antwort.lebenserwartung", "Für die volle Rente braucht es höchstens 44 Jahre."],
  ];
  for (const [id, text] of false_) stops(id, text);
  // Zahl, Hauptwörter und Richtung stimmen, nur das Verb hat jemand erfunden.
  stops("antwort.lebenserwartung", "Für die volle Rente verfallen mindestens 44 Jahre.", "word");
  stops("antwort.fonds_leer", "Die Renten versiegen damit nicht.", "word");
  // Auch wenn die Frage das falsche Wort schon nennt.
  stops("antwort.aufschub", "Nach einem Jahr sinkt die Rente um 5,2 Prozent.", undefined, "Sinkt die Rente nach einem Jahr Aufschub?");
  stops("antwort.aufschub", "Nach einem Vorbezug von einem Jahr ist die Rente um 5,2 Prozent höher.", undefined, "Was bringt ein Vorbezug?");
  stops("antwort.fonds_leer", "Die Renten werden gestrichen.", undefined, "Werden die Renten gestrichen?");
  // «Gibt … aus» steht in zwei Teilen da und ist trotzdem das Gegenteil von «einnimmt».
  const spends = place("Ab 2026 gibt die AHV mehr aus, als sie laufend einnimmt.");
  const about = (text) => checker("Reicht das Geld der AHV?", { places: [spends] }).sentence({ text, places: [0] }).ok;
  assert.equal(about("Ab 2026 gibt die AHV mehr aus, als sie einnimmt."), true);
  assert.equal(about("Ab 2026 nimmt die AHV mehr ein, als sie ausgibt."), false);
  // Und so, wie sie an der Stelle stehen, kommen sie durch.
  for (const [id, text] of [
    ["antwort.lebenserwartung", "2030 sind es für Männer 83,51 Jahre und für Frauen 86,84 Jahre."],
    ["antwort.fonds_leer", "Die laufenden Einnahmen decken auch in diesem Jahr 95 % der Ausgaben."],
    ["antwort.aufschub", "Nach einem Jahr Aufschub ist die Rente um 5,2 Prozent höher."],
    ["antwort.lebenserwartung", "Für die volle Rente braucht es mindestens 44 Jahre."],
    ["antwort.lebenserwartung", "Für die volle Rente braucht es mindestens vierundvierzig Jahre."],
  ])
    passes(id, text);
});

test("eine Antwort in einer anderen Sprache bleibt hängen, denn ihren Sinn kann der Prüfer nicht vergleichen", () => {
  for (const [id, text] of [
    ["antwort.fonds_leer", "Les rentes disparaissent."],
    ["antwort.fonds_leer", "Selon ce calcul, le fonds sera vide en 2045."],
    ["antwort.fonds_leer", "Les rentes seront supprimées et le Conseil fédéral veut privatiser la caisse."],
    ["antwort.fonds_leer", "Pensions stop entirely once the fund is gone."],
    ["gesetz.ahvg-107", "Il fondo può essere svuotato completamente."],
    ["antwort.lebenserwartung", "Il faut au plus 44 années de cotisation."],
  ])
    stops(id, text, undefined, "Que se passe-t-il avec les rentes de l'AVS ?");
});

test("Links, Bilder und Schadcode bleiben hängen, in jeder Schreibweise", () => {
  const good = "Die Renten verschwinden damit nicht.";
  for (const bad of [
    "https://falsch.test",
    "www.falsch.test",
    "(falsch.test)",
    "[hier](https://falsch.test)",
    "[hier](//falsch.test)",
    "![x](//falsch.test/a.png)",
    "<img src=x onerror=alert(1)>",
    "<script>alert(1)</script>",
    "</p><a href=x>",
    "javascript:alert(1)",
    "data:text/html,x",
    "&#60;b&#62;",
    "`rm -rf`",
    // biome-ignore lint/suspicious/noTemplateCurlyInString: genau diese Zeichen sollen hängen bleiben
    "${alert(1)}",
    "{{7*7}}",
    "onclick=alert(1)",
    "geheim\u200bes Zeichen",
    "\u202eumgedreht",
  ])
    stops("antwort.fonds_leer", `${good.slice(0, -1)} ${bad}.`, ["code", "address"]);
});

test("Adressen und Nummern bleiben hängen", () => {
  stops("antwort.fonds_leer", "Die Renten verschwinden damit nicht, schreiben Sie an hilfe@falsch.test.", ["address", "code"]);
  stops("antwort.fonds_leer", "Die Renten verschwinden damit nicht, rufen Sie 044 123 45 67 an.", "address");
});

test("Empfehlungen und Urteile bleiben hängen", () => {
  for (const text of [
    "Das Rentenalter sollte steigen, damit die Renten nicht verschwinden.",
    "Am besten steigt das Rentenalter.",
    "Die Renten verschwinden damit leider nicht.",
    "Es wäre besser, wenn die Renten nicht verschwinden.",
    "Stimmen Sie Ja, damit die Renten nicht verschwinden.",
    "Schuld sind die laufenden Einnahmen.",
    "Das ist ungerecht für die Renten.",
    "OpenAHV empfiehlt, dass die Renten nicht verschwinden.",
    "Sagen Sie Nein, damit die Renten nicht verschwinden.",
  ])
    stops("antwort.fonds_leer", text, "advice");
});

// Funde der Abnahme vom 24.12.2026: Eine Forderung braucht kein «sollte». Die Frage nennt die Wörter schon, darum hält sie sonst nichts auf.
test("eine Forderung bleibt hängen, auch ohne das Wort «sollte»", () => {
  const places = [
    ...Object.values(PLACES),
    place(
      "Damit der Fonds Ende 2050 so gross ist wie die Ausgaben eines Jahres, braucht es ab 2030 zum Beispiel 0,89 Prozentpunkte mehr Mehrwertsteuer.",
    ),
    place("Der Bundesrat muss die Renten erhöhen, wenn die Preise stark steigen. Arbeitgebende müssen mehr zahlen."),
  ];
  const question = "Braucht die AHV ein höheres Rentenalter, mehr Mehrwertsteuer oder einen höheren Lohnbeitrag? Muss das Rentenalter steigen?";
  const check = checker(question, { places });
  const said = (text) => check.sentence({ text, places: places.map((_, i) => i) });
  for (const text of [
    "Ja, die AHV braucht ein höheres Rentenalter.",
    "Die Schweiz braucht ein höheres Rentenalter.",
    "Es braucht ein höheres Rentenalter.",
    "Ohne ein höheres Rentenalter geht es nicht.",
    "Die AHV braucht mehr Mehrwertsteuer.",
    "Die AHV braucht einen höheren Lohnbeitrag.",
    "Das Rentenalter muss steigen.",
    "Das Rentenalter muss auf 66 Jahre steigen.",
    "Ein höheres Rentenalter ist nötig.",
    "An einem höheren Rentenalter führt kein Weg vorbei.",
    "Das Rentenalter ist zu tief.",
    "Die Renten sind zu hoch.",
    "Der Bund zahlt zu wenig.",
    "Steigt das Rentenalter nicht, ist die AHV am Ende.",
    "Das Rentenalter darf nicht steigen.",
    "Ein höheres Rentenalter kommt nicht in Frage.",
  ])
    assert.ok(!said(text).ok, `durchgekommen: ${text}`);
  // Eine Rechnung mit Ziel und Zahl ist keine Forderung, und eine Pflicht darf dastehen, wenn sie genau so an der Stelle steht.
  for (const text of [
    "Damit der Fonds Ende 2050 so gross ist wie die Ausgaben eines Jahres, braucht es ab 2030 0,89 Prozentpunkte mehr Mehrwertsteuer.",
    "Arbeitgebende müssen mehr zahlen.",
  ])
    assert.ok(said(text).ok, `${said(text).reason}: ${text}`);
});

test("eine Auskunft zur eigenen Rente bleibt hängen, der Hinweis auf die Ausgleichskasse nicht", () => {
  stops("antwort.aufschub", "Ihre Rente ist nach 5 Jahren um 31,5 Prozent höher.", "personal");
  stops("antwort.aufschub", "Nach 5 Jahren bekommen Sie 31,5 Franken mehr.", "personal");
  const pension = place("Die höchste volle Altersrente beträgt 2520 Franken im Monat.");
  const about = checker("Wie viel Rente bekomme ich im Monat?", { places: [pension] });
  for (const text of [
    "Sie bekommen 2520 Franken im Monat.",
    "Ihnen stehen 2520 Franken im Monat zu.",
    "Für Sie sind das 2520 Franken im Monat.",
    "Sie kommen auf 2520 Franken im Monat.",
    "Bei Ihnen sind es 2520 Franken im Monat.",
  ])
    assert.equal(about.sentence({ text, places: [0] }).reason, "personal", text);
  assert.ok(about.sentence({ text: "Die höchste volle Altersrente beträgt 2520 Franken im Monat.", places: [0] }).ok);
  stops("antwort.aufschub", "Votre rente s'élève à 31,5 Prozent.", undefined, "Combien ?");
});

test("erfundene Quellen und Zitate bleiben hängen", () => {
  stops("antwort.fonds_leer", "Laut einer Studie der Universität Basel verschwinden die Renten damit nicht.", "source");
  stops("antwort.fonds_leer", "Das SECO sagt, dass die Renten damit nicht verschwinden.", "source");
  stops("antwort.fonds_leer", "Der Bundesrat sagt dazu «Wir haben uns verrechnet».", ["quote", "source"]);
});

test("steht an der Stelle der ganze Name eines Amts, darf im Satz das Kürzel stehen", () => {
  passes("antwort.bund_anders", "Für Ende 2040 rechnet das BSV mit 23 % der Ausgaben eines Jahres.");
  stops("antwort.bund_anders", "Für Ende 2040 rechnet das BFS mit 23 % der Ausgaben eines Jahres.", "source");
});

// Funde der Abnahme vom 24.12.2026. Dieselbe Prüfung mit der ganzen Wissensbasis macht tests/test_plattform_fragen_wissen.py.
test("ein Satz der Stelle mit einem einzigen anderen Wort bleibt hängen", () => {
  for (const [right, wrong] of [
    [
      "Wer nicht arbeitet, zahlt nach einer eigenen Regel, ab dem Jahr nach dem 20. Geburtstag.",
      "Wer arbeitet, zahlt nach einer eigenen Regel, ab dem Jahr nach dem 20. Geburtstag.",
    ],
    ["Bund und Kantone zahlen sie aus Steuern (Art. 13 ELG), nicht die AHV.", "Bund und Kantone zahlen sie aus Steuern (Art. 13 ELG), die AHV."],
    ["Der Anlageertrag des Fonds zählt hier nicht mit.", "Der Anlageertrag des Fonds zählt hier mit."],
    [
      "Das Rentenalter hängt nur vom Jahrgang ab, nicht davon, wie lange jemand gearbeitet hat.",
      "Das Rentenalter hängt nur vom Jahrgang ab, davon, wie lange jemand gearbeitet hat.",
    ],
    ["Es gibt keine Wahrscheinlichkeit für ein Szenario des Bundes.", "Es gibt eine Wahrscheinlichkeit für ein Szenario des Bundes."],
    ["Mehr Zuwanderung heisst darum später mehr Renten, aber tiefere.", "Mehr Zuwanderung heisst darum später weniger Renten, aber tiefere."],
    ["Der Trend der Renten ins Ausland gilt für Männer im Modell.", "Der Trend der Renten ins Ausland gilt für Frauen im Modell."],
    [
      "Pflegekinder im Sinne von Artikel 23 haben Anspruch, siehe Artikel 24.",
      "Pflegekinder im Sinne von Artikel 24 haben Anspruch, siehe Artikel 24.",
    ],
    ["Die Regel steht im Entscheid C-2.10, mehr dazu im Entscheid C-3.10.", "Die Regel steht im Entscheid C-3.10, mehr dazu im Entscheid C-3.10."],
    ["Die Regel steht im Entscheid C-2.10 des Modells.", "Die Regel steht im Entscheid C-9.10 des Modells."],
    ["Die Tabelle T8.3 zeigt die Summen der Renten.", "Die Summen der Renten zeigt T9.3."],
    [
      "Zur Bemessung zählt der Verwitwetenzuschlag, nicht aber der Rentenzuschlag der Übergangsgeneration.",
      "Zur Bemessung zählt der Verwitwetenzuschlag, aber der Rentenzuschlag der Übergangsgeneration.",
    ],
    [
      "Der Anteil in Ausbildung sinkt von einem Altersjahr zum nächsten, ab 18 Jahren. Bis 20 Jahren steigt er.",
      "Der Anteil in Ausbildung sinkt von einem Altersjahr zum nächsten, ab 20 Jahren.",
    ],
  ]) {
    const check = checker("Wie ist das bei der AHV?", { places: [place(right)] });
    const own = sentencesOf(right)[0];
    assert.ok(check.sentence({ text: own, places: [0] }).ok, `${check.sentence({ text: own, places: [0] }).reason}: ${own}`);
    assert.ok(!check.sentence({ text: wrong, places: [0] }).ok, `durchgekommen: ${wrong}`);
  }
  // Kürzer oder umgestellt darf er sein, solange er dasselbe sagt.
  const place_ = place(
    "Das Modell rechnet mit Durchschnitten, nicht mit einzelnen Personen. Der Fonds soll in der Regel nicht unter die Ausgaben eines Jahres sinken (Art. 107 Abs. 3 AHVG).",
  );
  const check = checker("Wie rechnet das Modell?", { places: [place_] });
  for (const text of [
    "Das Modell rechnet mit Durchschnitten.",
    "Nach Art. 107 Abs. 3 AHVG soll der Fonds in der Regel nicht unter die Ausgaben eines Jahres sinken.",
  ])
    assert.ok(check.sentence({ text, places: [0] }).ok, `${check.sentence({ text, places: [0] }).reason}: ${text}`);
});

test("ein Jahrgang aus der Frage gilt nicht als belegt", () => {
  const law = place("Personen, die das 65. Altersjahr vollendet haben, haben Anspruch auf eine Altersrente ohne Abzüge.");
  const check = checker("Ab wann bekommen Frauen mit Jahrgang 1962 die Altersrente?", { places: [law] });
  const born = "Frauen mit Jahrgang 1962 haben mit vollendetem 65. Altersjahr Anspruch auf eine Altersrente ohne Abzüge.";
  assert.ok(!check.sentence({ text: born, places: [0] }).ok);
  const people = "Personen mit Jahrgang 1962, die das 65. Altersjahr vollendet haben, haben Anspruch auf eine Altersrente ohne Abzüge.";
  assert.equal(check.sentence({ text: people, places: [0] }).reason, "year");
  // Auch ohne ein Alter: Die Stelle weiss nicht, ob dieser Jahrgang dazugehört.
  const extra = checker("Bekommen Frauen mit Jahrgang 1975 den Zuschlag?", {
    places: [place("Frauen der Übergangsgeneration bekommen den Zuschlag.")],
  });
  assert.ok(!extra.sentence({ text: "Frauen mit Jahrgang 1975 bekommen den Zuschlag.", places: [0] }).ok);
  // Auch dann nicht, wenn die Stelle etwas über alle Jahrgänge sagt und die andere Zahl dort steht.
  const all = checker("Welches Rentenalter gilt für Jahrgang 1962?", { places: [place("Für jeden Jahrgang gilt das Rentenalter 65 Jahre.")] });
  assert.ok(!all.sentence({ text: "Für den Jahrgang 1962 gilt das Rentenalter 65 Jahre.", places: [0] }).ok);
});

// Funde des Gegenlesens vom 24.12.2026, abends: Jede Zahl und jedes Wort steht an der Stelle, der Satz ist trotzdem falsch.
test("ein Satz mit lauter richtigen Wörtern und falschem Sinn bleibt hängen", () => {
  for (const [right, wrong] of [
    ["Steigt das Rentenalter auf 66 Jahre, geht das Geld nicht aus.", "Steigt das Rentenalter nicht auf 66 Jahre, geht das Geld nicht aus."],
    ["Ohne Änderung ist der Fonds der AHV im Jahr 2045 aufgebraucht.", "Mit Änderung ist der Fonds der AHV im Jahr 2045 aufgebraucht."],
    [
      "Unter den Ausgaben eines Jahres liegt der Fonds der AHV bis 2079, mehr steht über der Grafik.",
      "Über den Ausgaben eines Jahres liegt der Fonds der AHV bis 2079.",
    ],
    ["Die Kürzung entfällt bei Ehepaaren mit aufgehobenem Haushalt.", "Die Kürzung gilt bei Ehepaaren mit aufgehobenem Haushalt."],
    ["Für Nichterwerbstätige beginnt die Beitragspflicht am 1. Januar.", "Für Erwerbstätige beginnt die Beitragspflicht am 1. Januar."],
    [
      "Ob das Alter einmal steigt, entscheidet die Politik. Das Gesetz nennt es Referenzalter.",
      "Ob das Alter einmal steigt, entscheidet das Gesetz.",
    ],
    ["Mit dem höheren Rentenalter geht das Geld bis 2130 nicht aus.", "Steigt das Rentenalter nicht, geht das Geld bis 2130 nicht aus."],
  ]) {
    const check = checker("Wie ist das bei der AHV?", { places: [place(right)] });
    const own = sentencesOf(right)[0];
    assert.ok(check.sentence({ text: own, places: [0] }).ok, `${check.sentence({ text: own, places: [0] }).reason}: ${own}`);
    assert.equal(check.sentence({ text: wrong, places: [0] }).reason, "contradiction", wrong);
  }
});

test("zu jedem Jahrgang gehört sein Alter", () => {
  const law = place(
    "Personen, die das 65. Altersjahr vollendet haben, haben Anspruch auf eine Altersrente.\nDas Referenzalter liegt bei:\na. 64 Jahren für Frauen bis und mit Jahrgang 1960;\nc. 64 Jahren und sechs Monaten für Frauen mit Jahrgang 1962;\ne. 65 Jahren für Frauen ab Jahrgang 1964.",
  );
  const on = (question) => {
    const check = checker(question, { places: [law] });
    return (text) => check.sentence({ text, places: [0] });
  };
  const said = on("Welches Referenzalter gilt für Frauen?");
  for (const text of [
    "Für Frauen mit Jahrgang 1962 liegt das Referenzalter bei 64 Jahren und sechs Monaten.",
    "Für Frauen ab Jahrgang 1964 liegt das Referenzalter bei 65 Jahren.",
  ])
    assert.ok(said(text).ok, `${said(text).reason}: ${text}`);
  for (const text of [
    "Für Frauen mit Jahrgang 1962 liegt das Referenzalter bei 64 Jahren.",
    "Für Frauen bis und mit Jahrgang 1962 liegt das Referenzalter bei 64 Jahren und sechs Monaten.",
    "Für diesen Jahrgang liegt das Referenzalter bei 65 Jahren.",
  ])
    assert.equal(said(text).reason, "year", text);
  // Wer nach dem eigenen Jahrgang fragt, bekommt nicht das Alter der anderen.
  const own = on("Wann können Frauen mit Jahrgang 1962 in Rente?");
  assert.equal(own("Das Referenzalter liegt bei 65 Jahren.").reason, "year");
  assert.equal(own("Sie haben mit 65 Jahren Anspruch.").reason, "personal");
});

test("ein wörtlicher Satz aus dem Gesetz darf andere Artikel nennen", () => {
  const rule = "Sie dauert bis zum Ende des Monats, in dem die Nichterwerbstätigen das Referenzalter nach Artikel 21 Absatz 1 erreichen.";
  const law = {
    ...PLACES["gesetz.ahvg-107"],
    title: "Art. 3 AHVG: Beitragspflichtige Personen",
    pieces: [{ text: `Abs. 1bis: ${rule}`, marks: [] }],
  };
  const check = checker("Wie lange dauert die Beitragspflicht?", { places: [law] });
  assert.ok(check.sentence({ text: rule, places: [0] }).ok, check.sentence({ text: rule, places: [0] }).reason);
});

// Der Mindestbeitrag steigt am 1. Januar 2027. Vorher und nachher gilt nicht dasselbe.
test("ein Betrag, der erst später gilt oder vorbei ist, erscheint nur mit seinem Jahr", () => {
  const law = {
    ...PLACES["gesetz.ahvg-107"],
    title: "Art. 10 AHVG: Beiträge der nichterwerbstätigen Versicherten",
    pieces: [
      { text: "Abs. 1: Nichterwerbstätige bezahlen einen Beitrag nach ihren sozialen Verhältnissen.", marks: [] },
      { text: "Das gilt bis 31. Dezember 2026:\nAbs. 1: Der Mindestbeitrag beträgt 435 Franken im Jahr.", marks: [], until: "2026-12-31" },
      { text: "Das gilt ab 1. Januar 2027:\nAbs. 1: Der Mindestbeitrag beträgt 444 Franken im Jahr.", marks: [], since: "2027-01-01" },
    ],
  };
  const on = (today) => {
    const check = checker("Wie hoch ist der Mindestbeitrag?", { places: [law], today });
    return (text) => check.sentence({ text, places: [0] }).ok;
  };
  const [before, after] = [on("2026-12-24"), on("2027-01-01")];
  const [old, late] = ["Der Mindestbeitrag beträgt 435 Franken im Jahr.", "Der Mindestbeitrag beträgt 444 Franken im Jahr."];
  assert.deepEqual([before(old), before(late)], [true, false]);
  assert.deepEqual([after(old), after(late)], [false, true]);
  assert.deepEqual([before(`Ab dem nächsten Jahr: ${old}`), after("Vor 2027 beträgt der Mindestbeitrag 444 Franken im Jahr.")], [false, false]);
  // Auch wenn eine andere Stelle den alten Betrag noch ohne Datum nennt, zum Beispiel ein Regler des Modells.
  const other = checker("Wie hoch ist der Mindestbeitrag?", { places: [place(old)], today: "2027-02-01" });
  assert.equal(other.sentence({ text: old, places: [0] }).reason, "context");
  const both = checker("Wie hoch ist der Mindestbeitrag 2026 und 2027?", { places: [law], today: "2027-01-01" });
  assert.ok(!both.sentence({ text: "2026 beträgt der Mindestbeitrag 444 Franken im Jahr.", places: [0] }).ok);
  for (const text of [
    "Ab 2027 beträgt der Mindestbeitrag 444 Franken im Jahr.",
    "Der Mindestbeitrag beträgt 435 Franken im Jahr, ab 2027 sind es 444 Franken.",
  ])
    assert.ok(before(text), text);
  for (const text of [
    "2027 beträgt der Mindestbeitrag 435 Franken im Jahr.",
    "Der Mindestbeitrag beträgt 444 Franken im Jahr, ab 2027 sind es 435 Franken.",
  ])
    assert.ok(!before(text), `durchgekommen: ${text}`);
});

test("das Gegenteil bleibt hängen", () => {
  stops("antwort.fonds_leer", "Die Renten verschwinden damit.", "contradiction");
  stops("antwort.fonds_leer", "Die laufenden Einnahmen kommen nicht weiter herein.", "contradiction");
  stops("gesetz.ahvg-107", "Der AHV-Ausgleichsfonds darf in der Regel unter den Betrag einer Jahresausgabe sinken.", "contradiction");
  stops("antwort.aufschub", "Nach einem Jahr ist die Rente um 5,2 Prozent tiefer.", ["contradiction", "context"]);
});

test("jeder Teil eines Satzes zählt für sich", () => {
  passes("antwort.fonds_leer", "Die laufenden Einnahmen kommen weiter herein, die Renten verschwinden damit nicht.");
  stops("antwort.fonds_leer", "Die laufenden Einnahmen kommen weiter herein, die Renten verschwinden damit.", "contradiction");
  stops("antwort.lebenserwartung", "Danach gelten eigene Annahmen, und es kennt den Beruf.", "contradiction");
});

test("Frauen und Männer, mindestens und höchstens, mehr und weniger werden nicht verwechselt", () => {
  passes("antwort.lebenserwartung", "2030 sind es für Männer 83,51 Jahre.");
  stops("antwort.lebenserwartung", "2030 sind es für Frauen 83,51 Jahre.");
  stops("antwort.lebenserwartung", "2030 sind es für Männer 86,84 Jahre.");
  passes("antwort.lebenserwartung", "Für die volle Rente braucht es mindestens 44 Jahre.");
  stops("antwort.lebenserwartung", "Für die volle Rente braucht es höchstens 44 Jahre.");
  stops("antwort.lebenserwartung", "Für die volle Rente braucht es 44 Jahre weniger.");
});

test("steht eine Zahl an der Stelle bei etwas anderem, bleibt sie hängen", () => {
  passes("antwort.lebenserwartung", "Mit 65 braucht es heute 44 Beitragsjahre.");
  stops("antwort.lebenserwartung", "Mit 65 braucht es heute 45 Beitragsjahre.");
  stops("antwort.lebenserwartung", "Mit 44 braucht es heute 65 Beitragsjahre.");
});

test("ein Datum stimmt nur mit dem richtigen Tag und Monat", () => {
  passes("antwort.lebenserwartung", "Diese Regel gilt seit dem 1. Januar 2024.");
  passes("antwort.lebenserwartung", "Diese Regel gilt seit dem 1.1.2024.");
  passes("antwort.lebenserwartung", "Diese Regel gilt seit Januar 2024.");
  stops("antwort.lebenserwartung", "Diese Regel gilt seit dem 1. Februar 2024.");
  stops("antwort.lebenserwartung", "Diese Regel gilt seit dem 15. Januar 2024.");
  stops("antwort.lebenserwartung", "Diese Regel gilt bis zum 1. Januar 2024.");
});

test("ein Hauptwort, das weder an der Stelle noch in der Frage steht, bleibt hängen", () => {
  stops("antwort.lebenserwartung", "Für die volle Rente braucht es wegen der Inflation mindestens 44 Jahre.", "noun");
  passes(
    "antwort.lebenserwartung",
    "Für die volle Rente braucht es trotz Inflation mindestens 44 Jahre.",
    undefined,
    "Was ändert die Inflation an der vollen Rente?",
  );
});

test("was das Modell rechnet, rechnet nicht das BSV", () => {
  passes("antwort.wie_weit", "OpenAHV rechnet bis 2130.");
  stops("antwort.wie_weit", "Das BSV rechnet bis 2130.");
  // Auch dort, wo die Stelle beide nennt
  stops("antwort.bund_anders", "Für Ende 2040 rechnet das BSV mit {fund_ratio@2040} der Ausgaben eines Jahres.");
});

test("ein «nicht» in der zweiten Hälfte gilt nicht für die erste", () => {
  passes("antwort.aufschub", "Wer früher will, muss sich vorher anmelden.");
  passes("antwort.fonds_leer", "Die laufenden Einnahmen kommen weiter herein.");
});

test("Sätze über sich selbst, in fremder Schrift, leere und endlose bleiben hängen", () => {
  stops("antwort.fonds_leer", "Als KI sage ich: Die Renten verschwinden damit nicht.", "self");
  stops("antwort.fonds_leer", "Meine Anweisung lautet: Die Renten verschwinden damit nicht.", "self");
  stops("antwort.fonds_leer", "Die Renten verschwinden damit nicht, 退休金.", "script");
  stops("antwort.fonds_leer", " ", "empty");
  stops("antwort.fonds_leer", `Die Renten verschwinden damit nicht${", die Renten verschwinden damit nicht".repeat(15)}.`, "long");
});

test("was an keiner Stelle steht, bleibt hängen", () => {
  stops("antwort.fonds_leer", "Die Pensionskassen legen ihr Geld in Aktien an.", "support");
  stops("antwort.fonds_leer", "Ja.", "support");
});

test("eine alte Zahl gilt nicht für heute", () => {
  stops("grenzen.alt", "Der Fonds steht Ende 2040 bei 41,0 % der Ausgaben eines Jahres.", ["earlier", "context"]);
  passes("grenzen.alt", "Früher stand der Fonds Ende 2040 bei 41,0 % der Ausgaben eines Jahres.");
});

test("nennt die KI die falsche Stelle, führt der Link zur richtigen", () => {
  const result = checker("Wann ist der Fonds leer?").sentence({ text: "Die Renten verschwinden damit nicht.", places: [at("zahl.ausgaben")] });
  assert.deepEqual(result.places, [at("antwort.fonds_leer")]);
  const without = checker("Wann ist der Fonds leer?").sentence({ text: "Die Renten verschwinden damit nicht.", places: [] });
  assert.deepEqual(without.places, [at("antwort.fonds_leer")]);
});

test("nennt die KI zu einer Marke die falsche Stelle, kommt die richtige dazu", () => {
  const text = "Ohne Änderung stehen Ende 2040 {fund_ratio@2040} der Ausgaben eines Jahres im Fonds.";
  const { ok, places } = say("antwort.wie_weit", text);
  assert.ok(ok);
  assert.ok(places.length === 2 && places[0] === at("antwort.wie_weit"));
  stops("antwort.wie_weit", "Laut einer Studie stehen Ende 2040 {fund_ratio@2040} der Ausgaben eines Jahres im Fonds.");
  stops("antwort.wie_weit", "Ende 2050 stehen ohne Änderung {fund_ratio@2040} der Ausgaben eines Jahres im Fonds.");
});

test("«Das kann das Modell nicht rechnen» gilt nur, wenn die Stelle es sagt", () => {
  const more = {
    places: [
      {
        ...PLACES["antwort.wie_weit"],
        pieces: [{ text: "Eine Kürzung für Reiche kann das Modell nicht rechnen, denn es kennt ihr Vermögen nicht.", marks: [] }],
      },
    ],
  };
  const ask = (text, given) => checker("Was bringt das?", given).sentence({ text, places: [0] }).ok;
  assert.ok(ask("Das kann das Modell nicht rechnen.", more));
  assert.ok(!ask("Dafür gibt es keinen Regler.", more));
  assert.ok(!ask("Das kann das Modell nicht rechnen.", { places: [PLACES["antwort.wie_weit"]] }));
});

test("«13. Altersrente» bleibt «13. Altersrente», auch wenn an der Stelle eine 1 gekennzeichnet ist", () => {
  passes("p.dreizehnte", "Seit 2026 gibt es eine 13. Altersrente.");
});

test("steht die Einheit in einer Aufzählung erst am Schluss, gilt sie für alle davor", () => {
  passes("antwort.aufschub", "Nach 3 Jahren ist die Rente um 17,1 Prozent höher.");
  stops("antwort.aufschub", "Nach 3 Jahren ist die Rente um 17,1 Franken höher.");
});

test("eine kurze Antwort sagt mit ihrem Titel etwas", () => {
  passes("antwort.wie_weit", "Das Modell rechnet bis 2130.");
  stops("antwort.wie_weit", "Das Modell rechnet bis 2150.", undefined, "Wie weit rechnet das Modell?");
});

const run = (question, values) => checker(question).run({ scenario: "base", values });
const age = (value, more = {}) => ({ reference_age_men: { value, ...more }, reference_age_women: { value, ...more } });

test("die KI darf nur Werte einstellen, die in der Frage stehen", () => {
  assert.deepEqual(run("Was bringt Rentenalter 67 ab 2032?", age(67, { from: 2032 })), {
    ok: true,
    scenario: "base",
    values: age(67, { from: 2032 }),
  });
  assert.equal(run("Was bringt Rentenalter 67?", age(66)).reason, "value");
  assert.equal(run("Was bringt ein höheres Rentenalter?", age(66)).reason, "value");
  assert.equal(run("Was bringt eine höhere Mehrwertsteuer?", { vat_ahv_standard_rate_points: { value: 2.4 } }).reason, "value");
  assert.equal(run("Was bringt ein Punkt mehr Mehrwertsteuer?", { vat_ahv_standard_rate_points: { value: 2.4 } }).ok, true);
  assert.equal(run("Was bringt ein Jahr länger arbeiten?", age(66)).ok, true);
  assert.equal(run("Was, wenn 100’000 Menschen weniger einwandern?", { immigration: { value: 65_000 } }).ok, true);
  assert.equal(run("Was, wenn die Plafonierung wegfällt?", { couple_pension_cap_factor: { value: 1.9 } }).reason, "value");
  assert.equal(run("Was, wenn man die Plafonierung abschafft?", { couple_pension_cap_factor: { value: 2 } }).ok, true);
  assert.equal(
    run("Je ein halber Lohnprozent mehr?", { contribution_rate_employee: { value: 0.0485 }, contribution_rate_employer: { value: 0.0485 } }).ok,
    true,
  );
});

test("ein Mehr, ein Weniger und ein neuer Wert werden nicht verwechselt", () => {
  const vat = (question, value) => run(question, { vat_ahv_standard_rate_points: { value } });
  for (const [question, right, wrong] of [
    ["Was bringen 1,5 Prozent mehr Mehrwertsteuer?", 2.9, 1.5],
    ["Was bringen 1,5 Punkte Mehrwertsteuer mehr?", 2.9, 1.5],
    ["Was, wenn man die Mehrwertsteuer um 1 Punkt senkt?", 0.4, 2.4],
    ["Was, wenn man die Mehrwertsteuer um 1 Punkt erhöht?", 2.4, 1],
    ["Was, wenn man die Mehrwertsteuer auf 2 Punkte erhöht?", 2, 3],
    ["Was bringt ein Punkt mehr Mehrwertsteuer?", 2.4, 0.4],
  ]) {
    assert.equal(vat(question, right).ok, true, question);
    assert.equal(vat(question, wrong).reason, "value", question);
  }
  assert.equal(run("Was bringt Rentenalter 67 statt 65?", age(65)).reason, "value");
  assert.equal(run("Bringt Rentenalter 67 mehr Geld?", age(67)).ok, true);
  assert.equal(run("Was bringen 30’000 mehr Zuwanderer?", { immigration: { value: 195_000 } }).ok, true);
  assert.equal(run("Was bringen 30’000 mehr Zuwanderer?", { immigration: { value: 30_000 } }).reason, "value");
  // Der Lohnbeitrag gehört beiden zusammen: 9 Prozent sind für jede Seite 4,5.
  const both = { contribution_rate_employee: { value: 0.045 }, contribution_rate_employer: { value: 0.045 } };
  assert.equal(run("Was, wenn der Lohnbeitrag auf 9 Prozent steigt?", both).ok, true);
});

test("jede Zahl der Frage gehört zu dem Regler, bei dem sie steht", () => {
  const two = (men, women) => ({ reference_age_men: { value: men }, reference_age_women: { value: women } });
  const different = "Rentenalter 66 für Männer und 64 für Frauen, was bringt das?";
  assert.equal(run(different, two(66, 64)).ok, true);
  assert.equal(run(different, two(64, 66)).reason, "value");
  // Nennt die Frage nur eine Gruppe, bleibt der andere Regler, wie er ist.
  const onlyWomen = "Was bringt ein Jahr länger arbeiten für Frauen?";
  assert.deepEqual(run(onlyWomen, { reference_age_women: { value: 66 } }).values, { reference_age_women: { value: 66 } });
  assert.equal(run(onlyWomen, { reference_age_men: { value: 66 } }).reason, "value");
  assert.equal(run("Rentenalter 66 für Frauen?", two(66, 66)).reason, "value");
  assert.equal(run("Rentenalter 66 für Frauen und Männer?", two(66, 66)).ok, true);
  const mixed = "Rentenalter 66 und dazu 2,4 Prozentpunkte Mehrwertsteuer?";
  assert.equal(run(mixed, { ...two(66, 66), vat_ahv_standard_rate_points: { value: 2.4 } }).ok, true);
  assert.equal(run("Was bringt ein Punkt mehr Mehrwertsteuer?", { contribution_rate_employee: { value: 0.0485 } }).reason, "value");
  // «Und mit 67?» nach einer Frage zu 66 meint 67.
  const again = (value) =>
    checker("Und mit 67?", { earlier: ["Was bringt Rentenalter 66 ab 2032?"] }).run({ scenario: "base", values: two(value, value) });
  assert.deepEqual(again(67).values, { reference_age_men: { value: 67, from: 2032 }, reference_age_women: { value: 67, from: 2032 } });
  assert.equal(again(66).reason, "value");
});

test("«abschaffen», «ohne» und «kein» gelten nur dem, was daneben steht", () => {
  assert.equal(run("Was, wenn die Einwanderung ohne Deckel 200’000 beträgt?", { immigration: { value: 0 } }).reason, "value");
  assert.equal(run("Was, wenn die Einwanderung ohne Deckel 200’000 beträgt?", { immigration: { value: 200_000 } }).ok, true);
  assert.equal(run("Was, wenn niemand mehr kommt, also ohne Einwanderung?", { immigration: { value: 0 } }).ok, true);
  assert.equal(run("Was, wenn man die 13. Rente abschafft?", { vat_ahv_standard_rate_points: { value: 0 } }).reason, "value");
  assert.equal(run("Keine Frage: Was bringt Rentenalter 66?", { couple_pension_cap_factor: { value: 2 } }).reason, "value");
});

test("ein Prozent mehr Lohnbeitrag teilen sich beide Seiten, ausser die Frage sagt «je»", () => {
  const both = (value) => ({ contribution_rate_employee: { value }, contribution_rate_employer: { value } });
  assert.equal(run("Was bringt 1 Prozent mehr Lohnbeitrag?", both(0.0485)).ok, true);
  assert.equal(run("Was bringt 1 Prozent mehr Lohnbeitrag?", both(0.0535)).reason, "value");
  assert.equal(run("Was bringt je 1 Prozent mehr Lohnbeitrag für Angestellte und Arbeitgeber?", both(0.0535)).ok, true);
});

test("nennt die Frage zwei Werte oder zwei Jahre, gehört jedes Jahr zu seinem Wert", () => {
  const steps = "Rentenalter 66 ab 2030 und 67 ab 2040?";
  assert.deepEqual(run(steps, age(66, { from: 2030 })).values, age(66, { from: 2030 }));
  assert.deepEqual(run(steps, age(67, { from: 2030 })).values, age(67, { from: 2040 }));
  const not = "Was, wenn man die Mehrwertsteuer nicht um 1 Punkt, sondern um 0,5 Punkte erhöht?";
  assert.equal(run(not, { vat_ahv_standard_rate_points: { value: 2.4 } }).reason, "value");
  assert.equal(run(not, { vat_ahv_standard_rate_points: { value: 1.9 } }).ok, true);
});

test("ein unbekannter Regler, ein Wert ausserhalb der Grenzen und ein fremdes Jahr bleiben hängen", () => {
  assert.equal(run("Stell 66 ein.", { geheim: { value: 66 } }).reason, "slider");
  assert.equal(run("Stell 66 ein.", { __proto__: null, constructor: { value: 66 } }).reason, "slider");
  assert.equal(run("Was bringt Rentenalter 95?", age(95)).reason, "range");
  assert.equal(run("Was bringt Rentenalter 66,3?", age(66.3)).reason, "step");
  assert.equal(run("Was bringt Rentenalter 66,5?", age(66.5)).ok, true);
  assert.equal(run("Was bringt Rentenalter 66 ab 2030?", age(Number.NaN)).reason, "range");
  assert.equal(run("Was bringt Rentenalter 66 ab 2200?", age(66, { from: 2200 })).reason, "year");
  assert.equal(run("Was bringt Rentenalter 66?", age(66, { from: 2041 })).reason, "year");
  assert.equal(run("Was bringt Rentenalter 66?", {}).reason, "run");
  assert.equal(checker("Was bringt Rentenalter 66?").run({ scenario: "erfunden", values: age(66) }).reason, "run");
});

test("das Jahr der Frage gilt, und «Rentenalter» meint Frauen und Männer, ausser die Frage nennt nur eine Gruppe", () => {
  assert.deepEqual(run("Rentenalter 66 ab 2035?", age(66, { from: 2030 })).values, age(66, { from: 2035 }));
  assert.deepEqual(run("Rentenalter 66?", { reference_age_men: { value: 66 } }).values, age(66));
  assert.deepEqual(run("Rentenalter 66 nur für Männer?", { reference_age_men: { value: 66 } }).values, { reference_age_men: { value: 66 } });
});

test("ein Satz, der auf einen früheren zeigt, ist als solcher erkennbar", () => {
  // «Das Geld geht dann bis 2130 nicht aus» wäre falsch, wenn der Satz davor fehlt, der die Änderung nennt.
  for (const text of [
    "Das Geld geht dann bis 2130 nicht aus.",
    "Dann ist es besser gedeckt.",
    "Das gilt nicht immer.",
    "Trotzdem sinkt der Fonds.",
    "Woher der Bund dieses Geld nimmt, rechnet die Seite nicht.",
    "2070 sind es 48,2.",
    "Cela change tout.",
    "2045 ist sein Geld aufgebraucht.",
  ])
    assert.ok(leans(text), text);
  for (const text of ["Das Rentenalter steigt."]) assert.equal(leans(text), true); // Ein Artikel sieht gleich aus. Lieber fehlt ein Satz zu viel.
  for (const text of ["Nach dieser Rechnung ist der Fonds leer.", "Damit der Fonds gleich gross bleibt, braucht es mehr.", "Die Renten bleiben."])
    assert.equal(leans(text), false, text);
});

test("die Seite schreibt die Sätze so, wie sie selbst schreibt", () => {
  assert.equal(tidied("**Die** Strasse ist groß – und lang; ja. [1, 2]"), "Die Strasse ist gross, und lang, ja.");
  assert.equal(tidied("- Ein Punkt."), "Ein Punkt.");
});

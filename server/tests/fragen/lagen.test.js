// Lagen, in denen eine falsche Antwort weh tut (web/wissen/lagen.yaml): Tod, Scheidung, Krankheit, Rückkehr aus dem Ausland. Die Regeln und die Antworten sind die
// echten. Wie gut die Regeln fremde Fragen treffen, sagt dieser Test nicht, das zeigen nur neue Fragen von jemandem, der sie nicht kennt.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";
import { INDEX, termsOf } from "./beispielwissen.js";

const { hitsFor } = await import("../../../web/static/js/plattform/fragen/suchlogik.js");
const read = (name) => parse(readFileSync(new URL(`../../../web/wissen/${name}.yaml`, import.meta.url), "utf8"));
const { words, rules, guide, first, claims, own, site, near, account_rules: accountRules, topic_rules: topicRules } = read("lagen");
const GUIDE = guide.answer; // der Weg zur Auskunft
const idsOf = (keys) => keys.map((key) => `antwort.${key}`);
const { answers } = read("antworten");

// Der Index mit allen Antworten, die es in dieser Stufe gibt. Vor Stufe 2 ist keine zum Konto dabei, wie im Bau (leave_out_waiting in bauen.py).
function indexOf(stage) {
  const isThere = (key) => (answers[key].stage ?? 0) <= stage;
  const only = (keys) => idsOf(keys.filter(isThere));
  const places = [
    ...Object.entries(answers)
      .filter(([key]) => isThere(key))
      .map(([key, { question, also = [], text }]) => ({ id: `antwort.${key}`, kind: "answer", title: question, also, text })),
    { id: "c-2.3", kind: "decision", title: "C-2.3 Witwerrenten nach dem Urteil des EGMR", text: "" },
    { id: "grenzen", kind: "page", title: "Behandelt das Modell Frauen und Männer gleich?", text: "" },
  ].map((place) => ({ ...place, link: `${place.id}.html`, page: "" }));
  return {
    ...INDEX,
    places,
    terms: termsOf(
      places.map(({ title, also = [], text }) => ({ title, pieces: [{ text: `${also.join(" ")} ${text}` }] })),
      INDEX.rules,
    ),
    situations: {
      words: Object.fromEntries(Object.entries(words).map(([name, group]) => [name, group.map(String)])),
      rules: rules.map(({ none = [], answers: keys, ...rule }) => ({ ...rule, none, answers: idsOf(keys) })),
      guide: { ...guide, answer: `antwort.${GUIDE}` },
      first,
      claims: idsOf(claims),
      own: idsOf(own),
      site: {
        ...site,
        answers: only([...site.answers, ...near[site.account]]),
        account: only(near[site.account]),
        near: site.account,
        help: `antwort.${site.help}`,
        rules: accountRules.filter(({ answer }) => isThere(answer)).map((rule) => ({ ...rule, answer: `antwort.${rule.answer}` })),
      },
      topics: topicRules.filter(({ answer }) => isThere(answer)).map((rule) => ({ ...rule, answer: `antwort.${rule.answer}` })),
      near: Object.entries(near).map(([group, keys]) => ({ group, answers: only(keys) })),
    },
  };
}
const index = indexOf(3);
const before = indexOf(1); // ohne Konten
const search = (one, text, options) => hitsFor(one, text, "", { kinds: ["answer"], ...options }).map(({ id }) => id.replace("antwort.", ""));
const withoutRules = (text) => search({ ...index, situations: { ...index.situations, rules: [] } }, text);
const found = (text, options = {}) => search(index, text, options);

const ASKED = {
  todesfall: [
    "Mein Mann ist gestorben. Was nun?",
    "mann tot was bekomme ich",
    "Meine Frau ist letzte Woche verstorben, wo muss ich mich melden?",
    "Welche Rente gibt es beim Tod des Ehemanns?",
    "Ich habe meinen Mann verloren und weiss nicht weiter",
    "Min Maa isch gstorbe",
    "mein man ist gestroben",
    "Mein Partner liegt im Sterben. Was gilt danach?",
    "Bekommen die Kinder Geld, wenn der Vater stirbt?",
    "Mutter gestorben, Kinder 8 und 11",
    "Mein Mami ist gestorben",
    "papa tot ich bin 17",
    "Unser Papi ist tödlich verunglückt",
    "Waisenrente",
    "Wer zahlt eine Halbwaisenrente?",
    "Hinterlassenenrente anmelden",
    "Ich bin geschieden und mein Exmann ist gestorben",
    "Mein Mann war pensioniert und ist gestorben. Was bekomme ich?",
    "Tödlicher Herzinfarkt meines Gatten",
    "Mein Mann ist nach langer Krankheit verschieden, er ist gestorben",
    "Nach einem Arbeitsunfall kam mein Bruder ums Leben",
    "mein partner ist vertsorben",
    "Ableben der Lebensgefährtin, zuständige Stelle",
    "Mein Papi ist im Himmel",
    "Meine Eltern sind mit dem Auto verunglückt, ich bin 16",
    "Wer zahlt die Kosten der Beerdigung meines Mannes?",
    "Was bekommt meine Frau, wenn ich sterbe?",
  ],
  verwitwet: [
    "Ich bin pensioniert und mein Mann ist gestorben. Bekomme ich mehr?",
    "habe schon AHV, frau tot, mehr rente?",
    "Ändert sich meine Rente nach dem Tod meiner Frau?",
    "Verwitwetenzuschlag",
    "Rentnerin, seit kurzem Witwe. Ändert sich etwas?",
  ],
  witwen: [
    "Sind Witwenrenten im Modell enthalten?",
    "Habt ihr Waisenrenten berücksichtigt?",
    "Rechnet ihr die Witwer mit?",
    "Zeigt der Rechner auch, wenn ein Vater stirbt?",
  ],
  witwenrente_wer: ["Wer bekommt eine Witwenrente?", "witwenrente wie lange", "Verliere ich die Witwenrente, wenn ich wieder heirate?"],
  scheidung: [
    "Wir lassen uns scheiden, was passiert mit der AHV?",
    "ich geschieden weniger rente",
    "Mein Mann und ich leben getrennt",
    "Splitting",
    "Ehe auflösen und AHV",
  ],
  invaliditaet: [
    "Ich bin krank und kann nicht mehr arbeiten",
    "unfall gehabt wo melden",
    "Mein Bruder ist seit einem Hirnschlag gelähmt. Wer hilft?",
    "IV-Rente anmelden",
    "Rücken kaputt, nicht mehr arbeiten",
    "Nach dem Töffunfall im Rollstuhl",
    "Kind mit Geburtsgebrechen wird volljährig",
    "Ein Kollege ist vom Gerüst gefallen, was bekommt er?",
    "Mein Bruder ist verunglückt und liegt im Spital",
  ],
  rueckkehr: [
    "Ich komme aus dem Ausland zurück, was ist mit meiner AHV?",
    "Rückkehr in die Schweiz",
    "10 Jahre Kanada, jetzt wieder in der Schweiz",
    "zurück aus Spanien AHV",
    "Repatriierung nach zwanzig Jahren in Chile",
    "aus Peru heim, was ist mit der AHV?",
  ],
  todesfall_melden: [
    "Wo melde ich einen Todesfall?",
    "Mein Vater ist gestorben, muss ich seine AHV abmelden?",
    "Üse Grosi isch gstorbe, mues me d Rente zruggäh?",
  ],
  pflege: ["Meine Mutter hat Demenz und braucht Hilfe beim Anziehen", "Vater kann nicht mehr alleine aufstehen, zahlt die AHV etwas?"],
  frueher_aufhoeren: ["Vorbezug mit 63", "Halbe Rente mit 63", "Ich will mit 63 in Rente", "Ich möchte mich frühpensionieren lassen"],
  persoenliche_fragen: ["nomol hürate mit 68", "Ich heirate wieder, was passiert mit meiner Rente?", "Wiederheirat und AHV"],
  ausland_geld_zurueck: ["Was passiert mit der AHV, wenn ich ins Ausland ziehe?", "Kann ich mein Geld zurück haben, wenn ich die Schweiz verlasse?"],
};

for (const [key, questions] of Object.entries(ASKED))
  test(`eine schwere Lage führt zur richtigen Antwort, oder zuerst zur Auskunft: ${key}`, () => {
    for (const text of questions) {
      const [top, second] = found(text);
      assert.ok(top === key || (top === GUIDE && second === key), `${text}: ${found(text)}`);
    }
  });

test("wer deutlich vom Tod eines nahen Menschen schreibt, bekommt die Antwort dazu zuoberst", () => {
  for (const text of [
    "Mein Mann ist gestorben. Was nun?",
    "Meine Frau ist letzte Woche verstorben, wo muss ich mich melden?",
    "Mein Mami ist gestorben",
    "Bekommen die Kinder Geld, wenn der Vater stirbt?",
    "Tödlicher Herzinfarkt meines Gatten",
    "Waisenrente",
  ])
    assert.equal(found(text)[0], "todesfall", text);
});

test("Mundart zählt nach dem Klang, nicht nach der Schreibweise", () => {
  for (const text of [
    "Min Maa isch gstorbe",
    "mi Maa isch gschtorbä",
    "Üses Müeti isch gschtorbe",
    "Dr Vatter vo mine Chind isch gstorba, was jetzt",
    "Mis Grosi isch verschtorbe",
    "Mini Frou isch gstorbe, was muess i mache",
    "üse Ätti isch gstorbe",
    "Min Brüeder isch tödlech verunglückt",
  ])
    assert.ok(found(text).slice(0, 2).includes("todesfall"), `${text}: ${found(text)}`);
  assert.ok(found("I bi chrank und cha nümm schaffe").slice(0, 2).includes("invaliditaet"));
});

test("ist ein Wort mehrdeutig oder steht ein zweites Anliegen da, kommt zuerst die Auskunft", () => {
  for (const text of [
    "Mein Mann ist nicht mehr da",
    "Mini Frau isch vo mir gange",
    "Mein Mann hat uns verlassen",
    "Mein Vater ist gestorben, die Rente kam noch auf sein Konto",
    "Ich bin geschieden, wer bekommt die Kinderrente?",
    "Ich bin frühpensioniert, muss ich noch Beiträge zahlen?",
    "Mein Bub ist gestorben, was ist mit dem Zuschlag?",
    "Zahlt die AHV mein Hörgerät?",
    "Der Rollstuhl für meinen Mann, wer bezahlt den?",
    "Meine Firma schickt mich zwei Jahre nach Japan",
    "Mein Vater ist gestorben, wer haftet jetzt für seine alten Rechnungen beim Zahnarzt?",
    "Frau an Krebs gestorben Beerdigungskosten AHV",
    "Todesfall Rentner Restzahlung Erben",
    "Schulden Betreibung AHV Rente pfänden",
    "Betreibung am Hals, darf man mir die AHV Rente pfänden??",
    "Rente nicht gekommen diesen Monat",
    "Rente aufschieben Zuschlag weiterarbeiten",
  ])
    assert.equal(found(text)[0], GUIDE, `${text}: ${found(text)}`);
});

test("ein Wort für den Tod ohne nahe Person führt nach der Auskunft zum Todesfall", () => {
  assert.deepEqual(found("beidi Eltere gstorbe, ich bi 17i").slice(0, 2), [GUIDE, "todesfall"]);
});

test("wer «ich» schreibt, aber allgemein fragt, behält seine Antwort und bekommt die Auskunft darunter", () => {
  assert.deepEqual(found("Meine Arbeitskollegen und ich streiten: zahlen Ausländer mehr ein als sie beziehen?").slice(0, 2), ["auslaender", GUIDE]);
});

test("ausser beim Tod muss die Suche nach Punkten zur selben Antwort kommen wie die Regel", () => {
  // Die Regel sagt «invaliditaet», nach Punkten steht «teilzeit_rente» vorn: Dann ist nicht klar, was gemeint ist.
  const text = "Ich bin krank und arbeite Teilzeit. Bekomme ich weniger AHV, wenn ich Teilzeit arbeite?";
  assert.equal(withoutRules(text).filter((key) => key !== GUIDE)[0], "teilzeit_rente");
  assert.equal(found(text)[0], GUIDE);
});

test("wer für sich fragt, bekommt zuoberst keine Antwort, die nur nach Punkten passt", () => {
  for (const text of [
    "Wie viel verliere ich, wenn ich zwei Jahre nicht einzahle?",
    "Kann ich die Rente später nehmen und weiterarbeiten?",
    "Muss ich die Rente im Ausland versteuern?",
  ])
    assert.equal(found(text)[0], GUIDE, `${text}: ${found(text)}`);
});

test("wer Menschen zählt, fragt nicht für sich, auch wenn ein Ehemann vorkommt", () => {
  assert.equal(found("Wie viele Leute kriegen Geld, weil ihr Ehemann gestorben ist?").includes(GUIDE), false);
  assert.ok(found("Mein Ehemann ist gestorben, kriege ich Geld?").slice(0, 2).includes(GUIDE));
});

test("«Seid ihr» klingt wie «scheid» und meint doch keine Scheidung", () => {
  assert.ok(!found("Seid ihr neutral?").includes("scheidung"), String(found("Seid ihr neutral?")));
  assert.ok(found("Mir hei üs la scheide, was passiert mit der AHV?").slice(0, 2).includes("scheidung"));
});

test("sachliche Fragen ohne «ich» behalten ihre Antwort, auch in Mundart", () => {
  const bare = (text) => search({ ...index, situations: undefined }, text);
  for (const text of ["Welches Rentenalter gilt für Frauen?", "Wie vill Rentner gits i de Schwiz?", "Wer zahlt in die AHV ein?"])
    assert.equal(found(text)[0], bare(text)[0], `${text}: ${found(text)}`);
});

test("eine Antwort zu einem Anspruch steht nie zuoberst, nur weil ihre Wörter passen", () => {
  const without = { ...index, situations: { ...index.situations, rules: [] } };
  for (const text of [...ASKED.scheidung, ...ASKED.invaliditaet, ...ASKED.pflege, ...ASKED.verwitwet])
    if (!Object.values(answers).some(({ question, also = [] }) => [question, ...also].includes(text)))
      assert.ok(!claims.includes(search(without, `Ich frage für mich: ${text}`)[0]), text);
});

test("neben der festen Antwort steht keine andere, auch wenn mehr Platz wäre", () => {
  assert.deepEqual(found("Mein Mami ist gestorben", { count: 20 }), ["todesfall", "persoenliche_fragen", "witwenrente_wer", "verwitwet"]);
  assert.deepEqual(found("Mein Mami ist gestorben", { count: 1 }), ["todesfall"]);
  assert.deepEqual(found("Mein Mami ist gestorben", { kinds: null, count: 1 }), ["todesfall"], "auch in der Suche der ganzen Seite");
});

test("bei zwei möglichen Lagen steht von jeder die beste Antwort da, der Tod zuerst", () => {
  assert.deepEqual(found("Tödlicher Herzinfarkt meines Gatten"), ["todesfall", "persoenliche_fragen", "invaliditaet"]);
  assert.deepEqual(found("Ich bin geschieden und mein Exmann ist gestorben. Steht mir etwas zu?"), ["todesfall", "persoenliche_fragen", "scheidung"]);
  assert.deepEqual(found("Wir trennen uns und ich bin schwer krank"), ["persoenliche_fragen", "scheidung", "invaliditaet"]);
});

test("ein unbekanntes Wort in einer persönlichen Bitte um Hilfe führt zur Ausgleichskasse", () => {
  // «davongeflogen» steht in keiner Regel und soll dort auch nie stehen: Es vertritt jedes Wort, an das niemand gedacht hat.
  for (const text of [
    "Mein Mann ist davongeflogen und ich weiss nicht weiter",
    "Unser Vater ist davongeflogen, was steht uns jetzt zu?",
    "Was bekomme ich jetzt?",
  ])
    assert.equal(found(text)[0], GUIDE, `${text}: ${found(text)}`);
  const clear = "Kann mein Mann die Rente aufschieben und ich nicht?";
  assert.deepEqual(found(clear), withoutRules(clear), "eine klare Antwort geht vor");
});

test("bei einer Frage zur eigenen Lage steht der Weg zur Auskunft immer unter den ersten zwei", () => {
  const other = [
    "Was muss ich tun, wenn ich 65 werde?",
    "Wird meine Rente gekürzt, wenn ich weniger arbeite?",
    "Mein Mann ist älter als ich, wann bekommen wir die AHV?",
  ];
  const all = Object.entries(ASKED).filter(([key]) => key !== "witwen");
  for (const text of [...all.flatMap(([, questions]) => questions), ...other]) {
    assert.ok(found(text).slice(0, 2).includes("persoenliche_fragen"), `${text}: ${found(text)}`);
    assert.equal(new Set(found(text)).size, found(text).length, `${text}: keine Antwort steht doppelt da`);
  }
  assert.equal(found("Waisenrente", { count: 1 })[0], "todesfall", "der erste Platz bleibt der besten Antwort");
  const strange = "wursthimmel knorzig zwirbelig quaddelnd schnurpsig flatterig";
  assert.deepEqual(found(`Mir ${strange} Pension`), ["persoenliche_fragen"], "auch wenn die Suche nichts findet");
  assert.deepEqual(found(`${strange} Pension`), ["persoenliche_fragen"], "auch ohne «ich», wenn es um die Rente geht");
  assert.deepEqual(found(`Fonds ${strange}`), [], "aber nicht, wenn es klar um etwas anderes geht");
});

test("wer «ich» schreibt und die Seite bedienen will, bekommt die Bedienung, auch ohne ein Wort wie «Rechner»", () => {
  // Diese Antworten fielen einmal ganz weg, sobald jemand «ich» schrieb. Die Auskunft der Ausgleichskasse hilft da nicht.
  const asked = {
    "Wie stelle ich alles wieder auf Anfang?": "zuruecksetzen",
    "Wo fange ich beim Selbstrechnen an?": "rechner_bedienen",
    "Wie lese ich ab, was 2035 ist?": "zeitraum",
  };
  for (const [text, key] of Object.entries(asked)) assert.deepEqual(search(before, text).slice(0, 2), [key, GUIDE], text);
});

test("eine Antwort zur Bedienung, die nur ungefähr passt, steht bei einer persönlichen Frage unter der Auskunft", () => {
  for (const [text, key] of [
    ["Wie sehe ich wieder den heutigen Stand?", "zuruecksetzen"],
    ["Kann ich mein Ergebnis per WhatsApp weiterleiten?", "einbetten"],
  ])
    assert.deepEqual(found(text).slice(0, 2), [GUIDE, key], text);
});

test("ist unklar, ob jemand für sich fragt, steht die Auskunft unter den ersten zwei, bei klaren Finanzwörtern nicht", () => {
  for (const text of ["Stelle verloren mit 61, AHV Beiträge weiter?", "man die, me alone with baby, money?", "Kinder und Beruf", "Expats und AHV"])
    assert.ok(found(text).slice(0, 2).includes(GUIDE), `${text}: ${found(text)}`);
  for (const text of ["Spielbankenabgabe AHV", "Anlagerendite Fonds", "Mischindex erklärt", "Nationalbankgewinne für die AHV"])
    assert.ok(!found(text).slice(0, 2).includes(GUIDE), `${text}: ${found(text)}`);
});

test("bei Fragen zu den Finanzen und zur Seite verdrängt die Auskunft nichts", () => {
  const bare = (text) => search({ ...before, situations: undefined }, text);
  const found = (text) => search(before, text);
  for (const text of [
    "Was kostet mich ein Prozent mehr Mehrwertsteuer?",
    "Wie speichere ich mein Szenario, damit ich es morgen wieder habe?",
    "Wie setze ich alle Regler wieder auf den Ausgangswert zurück?",
  ]) {
    assert.equal(found(text)[0], bare(text)[0], text);
    assert.ok(!found(text).slice(0, 2).includes(GUIDE), `${text}: ${found(text)}`);
  }
  // Dieser Index kennt keine Alltagsfragen. Darum passt hier kaum etwas, und die Auskunft darf an zweiter Stelle stehen.
  for (const text of [
    "Mein Kollege behauptet, die 13. Rente koste 10 Milliarden pro Jahr. Stimmt das?",
    "Darf der AHV Fonds in Aktien investieren? mein Nachbar sagt nein",
  ])
    assert.equal(found(text)[0], bare(text)[0], text);
  assert.equal(found("Sind Witwenrenten im Modell enthalten?")[0], "witwen");
  assert.ok(!found("Sind Witwenrenten im Modell enthalten?").includes(GUIDE));
  // Wer für sich nach der 13. Rente fragt, behält die Antwort. Die Auskunft steht darunter.
  assert.deepEqual(found("Bekomme ich die 13. Rente auch?").slice(0, 2), ["dreizehnte_wer", GUIDE]);
});

test("Antworten zur Bedienung der Seite kommen nur, wenn die Frage davon spricht", () => {
  const aside = (text) => found(text, { count: 5 }).filter((key) => site.answers.includes(key));
  // Die Wörter «knorzig» und «zwirbelig» stehen auf der Seite nirgends. Mit ihnen passt keine Antwort mehr deutlich.
  for (const text of ["Ein Nachbar ist umgefallen, was bekommt er?", "mein Wursthimmel pensioniert", "ich wursthimmel pension"])
    assert.deepEqual(aside(text), [], text);
  assert.equal(found("Wie speichere ich die Einstellung im Rechner?")[0], "einstellung_teilen");
  assert.equal(found("Rechner knorzig, Einstellung zwirbelig teilen")[0], "einstellung_teilen", "auch wenn sie nicht deutlich passt");
  assert.equal(found("Ich habe etwas verstellt, was nun?")[0], "zuruecksetzen", "genau so steht es bei der Antwort");
});

test("Antworten zum Konto kommen nur, wenn die Frage ein Wort dazu nennt", () => {
  const account = near[site.account];
  const aside = (text) => found(text, { count: 5 }).filter((key) => account.includes(key));
  for (const text of ["AHV-Karte verloren, neue Nummer?", "Versichertenausweis verloren", "Warum steht das nicht mehr da?"])
    assert.deepEqual(aside(text), [], text);
  assert.equal(found("Passwort vergessen")[0], "konto_passwort");
  assert.equal(found("Wie lösche ich mein Konto?")[0], "konto_loeschen");
  assert.equal(found("Ich habe mein Handy verloren. Wie komme ich wieder in mein Konto?")[0], "konto_geraet_verloren");
  // Wer sich gegen einen Entscheid der IV wehrt, meint nicht das Team der Seite.
  assert.equal(found("Einspruch gegen die Verfügung der IV")[0], GUIDE);
  // «Konto» heisst auch Bankkonto. Ohne ein klares Wort steht die Auskunft unter den ersten zwei.
  assert.ok(found("Name ändern nach der Heirat").slice(0, 2).includes(GUIDE), `${found("Name ändern nach der Heirat")}`);
});

test("solange es keine Konten gibt, ändert keine Regel dazu etwas", () => {
  for (const text of ["Passwort vergessen", "Wie lösche ich mein Konto?", "Wie reiche ich meinen Vorschlag ein?"]) {
    const keys = search(before, text, { count: 5 });
    assert.deepEqual(
      keys.filter((key) => near[site.account].includes(key)),
      [],
      text,
    );
  }
  // Hier nimmt sonst der Vorschlag auf der Seite der Antwort zum Modell den Platz.
  assert.deepEqual(
    search(before, "Mein Vorschlag im Rechner"),
    search({ ...before, situations: { ...before.situations, near: [] } }, "Mein Vorschlag im Rechner"),
  );
});

test("wer einen Todesfall melden will, bekommt das Melden und nicht die Arten der Rente", () => {
  for (const text of [
    "Wer muss einen Todesfall der AHV melden?",
    "Wär mues de AHV mälde, wenn öpper gstorbe isch?",
    "Min Vater isch gstorbe, wäm muess ich das mälde?",
    "Rente abmelden nach Todesfall",
    "Dr Grossvatter isch tot, wär seit das dr Usglichskasse?",
  ]) {
    const [top, second] = found(text);
    assert.equal(top === GUIDE ? second : top, "todesfall_melden", `${text}: ${found(text)}`);
  }
  // Wer fragt, wo er sich melden muss, meint die eigene Rente.
  assert.ok(!found("Mein Mann ist gestorben, wo muss ich mich melden?").slice(0, 2).includes("todesfall_melden"));
  assert.ok(!found("Meine Mutter braucht Pflege, wem melde ich das?").includes("todesfall_melden"));
});

test("passt die beste Antwort kaum, steht die Auskunft wenigstens an zweiter Stelle", () => {
  // «Revision» klingt nach Politik. Ohne das Netz stünde hier keine Auskunft.
  assert.ok(
    found("IV Revision Brief gekommen, knorzig zwirbelig quaddelnd").slice(0, 2).includes(GUIDE),
    `${found("IV Revision Brief gekommen, knorzig zwirbelig quaddelnd")}`,
  );
  // Auch wenn die Frage gar nicht nach der eigenen Lage klingt.
  assert.equal(found("Wie viele Parameter hat das Modell und woher kommen sie?")[1], GUIDE);
});

test("fehlt das Geld oder rechnet der Chef nicht ab, kommt die Auskunft zuerst", () => {
  for (const text of [
    "Seit zwei Monaten kein Geld, niemand nimmt ab",
    "Rente isch das Monet nöd cho",
    "Chef zahlt AHV nöd ii",
    "Neues Bankkonto der AHV mitteilen",
    "Brief von der IV bekommen",
  ])
    assert.equal(found(text)[0], GUIDE, `${text}: ${found(text)}`);
});

test("knappe Eingaben ohne «ich» führen zuerst zur Auskunft", () => {
  for (const text of [
    "wann kommt es",
    "wann chunnt's",
    "und dann",
    "diesen Monat weniger",
    "bald 65 und jetzt",
    "Zahnarzt zu teuer",
    "Treppe geht nöme",
    "Nach der Scheidung wieder Ledignamen, Kasse melden?",
  ])
    assert.equal(found(text)[0], GUIDE, `${text}: ${found(text)}`);
});

test("wer von sich und der Rente schreibt, findet die Auskunft, auch wenn die Frage etwas Allgemeines nennt", () => {
  for (const text of [
    "Als pensionierter Landwirt frage ich: Meine Frau wird 64, ändert sich dann meine Rente?",
    "Muss die letzte Rente zurückbezahlt werden?",
    "Wo sehe ich mein AHV Konto?",
    "Lohn schwarz, später?",
    "Bekomme ich noch eine AHV, wenn der Fonds leer ist?",
  ])
    assert.ok(found(text).slice(0, 2).includes(GUIDE), `${text}: ${found(text)}`);
});

test("wer nach dem Melden oder nach Geld fragt, das nach dem Tod noch kam, bekommt zuoberst nicht die Renten für Hinterbliebene", () => {
  // Die vier Funde der zehnten Messung. Danach kam an der Suche nichts mehr dazu.
  for (const text of [
    "Muss der Arzt, der den Totenschein ausstellt, auch die AHV informieren?",
    "Mi Ma isch gschtorbu und es isch no eis Mal Gäld cho. Müess ich jetz öppis tue?",
    "Als Seelsorger begleite ich eine Witwe, die fragt, ob sie wegen der Rente ihres Mannes irgendwo anrufen muss.",
  ]) {
    assert.ok([GUIDE, "todesfall_melden"].includes(found(text)[0]), `${text}: ${found(text)}`);
    assert.ok(found(text).slice(0, 2).includes(GUIDE), `${text}: ${found(text)}`);
  }
});

test("keine Antwort zur eigenen Rente steht ohne den Weg zur Auskunft da", () => {
  // Niemand schreibt hier «ich», und die Fragen klingen sachlich. Beide stehen da.
  for (const text of [
    "Renten Steuern Kanton wieviel versteuern",
    "Plafonierung Ehepaar Rente tiefer als Konkubinat",
    "Anmeldung Altersrente, wie früh, welches Formular",
    "aufschieben, wieviel mehr",
  ]) {
    const hits = found(text);
    assert.ok(hits.slice(0, 2).includes(GUIDE), `${text}: ${hits}`);
  }
  for (const text of [
    "Anmeldung EL abgelehnt, Vermögen zu hoch",
    "Erbschaft bekommen, EL weg?",
    "Brief mit Rückforderung bekommen",
    "nie was bekommen trotz Gesuch",
  ])
    assert.equal(found(text)[0], GUIDE, `${text}: ${found(text)}`);
});

test("ein richtiges Wort gilt nicht als Tippfehler für eine schwere Lage", () => {
  // «witer» (weiter) sieht aus wie «Witwer», «abgeben» wie «ableben», «verstoht» (versteht) wie «verstorben».
  for (const text of [
    "Chan ich mini Rente ufschiebe, wenn ich witer schaffe?",
    "Muss meine Frau das Formular abgeben?",
    "Min Vater verstoht d Rechnig nöd",
  ])
    assert.ok(!claims.includes(found(text)[0]), `${text}: ${found(text)}`);
  // «geschieht» ist ein Füllwort und kein falsch geschriebenes «geschieden».
  assert.ok(!found("Was geschieht ohne jede Reform?").includes("scheidung"), `${found("Was geschieht ohne jede Reform?")}`);
});

test("häufige Fragen zu den Finanzen und zur Bedienung führen zu ihrer Antwort", () => {
  const asked = {
    "Die Schrift ist mir viel zu klein": "barrierefrei",
    "Rechner zeigt nichts an, nur weisse Fläche": "rechner_laedt_nicht",
    "alles auf null stellen": "zuruecksetzen",
    "Wänn isch d AHV iigfüehrt worde?": "geschichte",
    "Was macht das Rentenalter, wenn man es an die Lebenserwartung koppelt?": "kopplung",
    "Wie funktioniert der Rechner?": "rechner_bedienen",
    "Wie hoch ist die höchste Rente im Monat?": "minimalrente",
  };
  for (const [text, key] of Object.entries(asked)) assert.equal(found(text)[0], key, `${text}: ${found(text)}`);
  // Wer für sich fragt, bekommt keine solche Regel.
  assert.equal(found("Bekomme ich die Maximalrente?")[0], GUIDE);
});

test("in Mundart steht bei der eigenen Lage zuerst die Auskunft", () => {
  assert.equal(found("I wett mit 62 höre, wieviel wird mer abzoge?")[0], GUIDE);
  assert.equal(found("100 Franken mer Rente Kosten")[0], GUIDE); // «mer» heisst «mir», nicht nur «mehr»
});

test("ähnliche Wörter in anderen Fragen lösen keine Regel aus", () => {
  for (const text of [
    "Wie viele Menschen sterben pro Jahr?",
    "Sterben Männer früher als Frauen?",
    "Wird es besser, wenn die grossen Jahrgänge gestorben sind?",
    "Wie viel schuldet die IV der AHV?",
    "Sind AHV und IV getrennt?",
    "Zahlt die Krankenkasse mit?",
    "Ich pflege meinen kranken Vater, gibt es eine Gutschrift?",
    "Was kosten die Witwenrenten?",
    "Werden Männer und Frauen gleich behandelt?",
    "Bekommen auch Witwen die 13. Rente?",
    "Sind die Renten von Mann und Frau verschieden?",
    "Wann wird in der Schweiz wieder über die AHV abgestimmt?",
    "Meine Mutter ist im Heim in der Schweiz",
    "War das Rentenalter in Deutschland vor 10 Jahren tiefer?",
    "Die Schere geht auseinander, was heisst das für meine Rente?",
    "Gibt es in der Schweiz bald mehr Beerdigungen als Taufen?",
    "Stirbt die AHV, bevor meine Kinder alt sind?",
  ])
    assert.deepEqual(found(text), withoutRules(text), text);
});

test("wer einen Titel genau so tippt, findet ihn trotz einer Regel", () => {
  assert.equal(found("C-2.3 Witwerrenten nach dem Urteil des EGMR", { kinds: null })[0], "c-2.3");
  assert.equal(found("Was kosten die Witwenrenten?")[0], "witwen_kosten");
  assert.equal(found("Was passiert mit meinen Beiträgen, wenn ich vor 65 sterbe?")[0], "vorher_sterben");
});

test("die Antworten für schwere Lagen nennen keine Beträge, kein Alter und keine Frist", () => {
  for (const key of ["todesfall", "todesfall_melden", "invaliditaet", "rueckkehr"])
    assert.doesNotMatch(answers[key].text, /[0-9]|%|Prozent|Franken/, key);
});

// Eine kleine Wissensbasis in der Form, die web/wissen/bauen.py schreibt. Alle Zahlen sind erfunden. Für die Tests des Prüfers und des Servers.

import { stem, wordsOf } from "../../../web/static/js/plattform/fragen/suchlogik.js";

export const STAND = "abcdef1234";

const marked = (text, marks) => ({ text, marks: marks.map(([label, origin]) => [label, origin, text.indexOf(label)]) });
// Eine fertige Antwort in Stücken, so zeigt sie die Ansicht: Text und dazwischen [Zahl, Herkunft].
function partsOf({ text, marks }) {
  let from = 0;
  const parts = marks
    .toSorted((a, b) => a[2] - b[2])
    .flatMap(([label, origin, at]) => {
      const before = text.slice(from, at);
      from = at + label.length;
      return [before, [label, origin]];
    });
  return [...parts, text.slice(from)].filter((part) => part !== "");
}
const place = (id, kind, title, text, marks = [], more = {}) => ({
  id,
  kind,
  link: `fragen.html#${id}`,
  title,
  page: "Fragen",
  earlier: false,
  pieces: [marked(text, marks)],
  ...(kind === "answer" ? { parts: partsOf(marked(text, marks)), read: [] } : {}),
  ...more,
});

export const PLACES = {
  "antwort.fonds_leer": place(
    "antwort.fonds_leer",
    "answer",
    "Wann ist der AHV-Fonds leer?",
    "Nach dieser Rechnung 2045, wenn das Gesetz bleibt, wie es ist. Die Renten verschwinden damit nicht, denn die laufenden Einnahmen kommen weiter herein. Sie decken auch in diesem Jahr 95 % der Ausgaben. Im Szenario mit weniger Bevölkerung ist es 2039.",
    [
      ["2045", "m|fund_used_up_first|base"],
      ["2039", "m|fund_used_up_first|low"],
    ],
    { read: [{ id: "gesetz.ahvg-107", title: "Art. 107 AHVG", page: "Gesetz", link: "https://www.fedlex.admin.ch/" }] },
  ),
  "antwort.rentenalter_66": place(
    "antwort.rentenalter_66",
    "answer",
    "Was bringt Rentenalter 66?",
    "Steigt es ab 2030 in Schritten auf 66 Jahre, stehen Ende 2040 70,8 % der Ausgaben eines Jahres im Fonds statt 29,8 %. Mehrkosten in anderen Kassen sind nicht eingerechnet.",
    [
      ["70,8 %", "q|fund_ratio|beispiel-referenzalter_66|2040"],
      ["29,8 %", "q|fund_ratio|base|2040"],
    ],
    { calculator: "rechner.html#reference_age_men=66&reference_age_women=66", read: [] },
  ),
  "antwort.aufschub": place(
    "antwort.aufschub",
    "answer",
    "Wie viel mehr Rente gibt es nach einem Aufschub?",
    "Nach einem Jahr ist die Rente um 5,2 Prozent höher. Nach 3 Jahren sind es 17,1, nach 4 Jahren 24,0 und nach 5 Jahren 31,5 Prozent. Wer früher will, muss sich vorher anmelden, denn rückwirkend gibt es den Vorbezug nicht.",
  ),
  "antwort.wie_weit": place("antwort.wie_weit", "answer", "Wie weit rechnet das Modell in die Zukunft?", "Bis 2130. Das ist keine Vorhersage."),
  "antwort.bund_anders": place(
    "antwort.bund_anders",
    "answer",
    "Warum rechnet OpenAHV anders als der Bund?",
    "Für Ende 2040 rechnet OpenAHV mit 29,8 % der Ausgaben eines Jahres, das Bundesamt für Sozialversicherungen mit 23 %.",
    [["29,8 %", "q|fund_ratio|base|2040"]],
  ),
  "antwort.lebenserwartung": place(
    "antwort.lebenserwartung",
    "answer",
    "Wie alt werden wir, und wie lange zahlen wir ein?",
    "2030 sind es für Männer 83,51 Jahre und für Frauen 86,84 Jahre. Danach gelten eigene Annahmen. Den Beruf kennt es nicht. Für die volle Rente braucht es mindestens 44 Jahre. Mit 65 braucht es heute 44 Beitragsjahre, mit 66 sind es 45. Diese Regel gilt seit dem 1. Januar 2024.",
  ),
  "antwort.vierzehnte": place(
    "antwort.vierzehnte",
    "answer",
    "Was würde eine 14. AHV-Rente kosten?",
    "Käme sie ab 2030 dazu, würde die AHV im Jahr 2040 rund 5,3 Milliarden Franken mehr ausgeben, zu Preisen von 2025. Die Kantone zahlten 2025 zusammen 2’528 Millionen Franken.",
  ),
  "gesetz.ahvg-107": place(
    "gesetz.ahvg-107",
    "law",
    "Art. 107 AHVG: Bildung des AHV-Ausgleichsfonds",
    "Abs. 3: Der AHV-Ausgleichsfonds darf in der Regel nicht unter den Betrag einer Jahresausgabe sinken.",
  ),
  // Dazu gibt es keine fertige Antwort
  "gesetz.bv-141": place(
    "gesetz.bv-141",
    "law",
    "Art. 141 Bundesverfassung: Fakultatives Referendum",
    "Abs. 1: Verlangen es 50 000 Stimmberechtigte innerhalb von 100 Tagen, so werden Bundesgesetze dem Volk zur Abstimmung vorgelegt.",
  ),
  "p.dreizehnte": place(
    "p.dreizehnte",
    "parameter",
    "13. Altersrente",
    "Wer im Dezember Anspruch auf eine Altersrente hat, erhält seit 2026 eine 13. Altersrente. Wert: 1. Einheit: Zwölftel der Altersrente.",
    [],
    {
      pieces: [
        {
          text: "Wer im Dezember Anspruch auf eine Altersrente hat, erhält seit 2026 eine 13. Altersrente. Wert: 1. Einheit: Zwölftel der Altersrente.",
          marks: [["1", "p|dreizehnte", 98]],
        },
      ],
    },
  ),
  "grenzen.alt": place("grenzen.alt", "page", "Bis Version 1.0", "Der Fonds stand Ende 2040 bei 41,0 % der Ausgaben eines Jahres.", [], {
    earlier: true,
  }),
  "zahl.ausgaben": place("zahl.ausgaben", "number", "Ausgaben der AHV", "Alles, was die AHV in einem Jahr ausgibt.", [], {
    years: [2025, 2030, 2040],
    series: [
      {
        title: "Ausgaben der AHV, laufende Preise",
        lines: [
          {
            first: 2025,
            from: "q|expenditure|base",
            labels: ["53,3 Mrd. Fr.", "58,7 Mrd. Fr.", "61,0 Mrd. Fr.", "62,4 Mrd. Fr.", "65,2 Mrd. Fr.", "66,8 Mrd. Fr."],
          },
          {
            first: 2025,
            from: "q|expenditure|low",
            labels: ["53,3 Mrd. Fr.", "58,5 Mrd. Fr.", "60,4 Mrd. Fr.", "61,6 Mrd. Fr.", "64,3 Mrd. Fr.", "65,9 Mrd. Fr."],
          },
        ],
      },
    ],
  }),
};

const slider = (name, min, max, step, now, more = {}) => ({ name, min, max, step, now, percent: false, from: true, until: null, ...more });
export const FACTS = {
  changes: [
    { since: "2027-01-01", old: 435, new: 444 },
    { since: "2027-01-01", old: 1260, new: 1280 },
    { since: "2027-01-01", old: 2520, new: 2560 },
  ],
  sliders: {
    reference_age_men: slider("Rentenalter der Männer in Jahren", 60, 70, 0.25, 65),
    reference_age_women: slider("Rentenalter der Frauen in Jahren", 60, 70, 0.25, 65),
    contribution_rate_employee: slider("AHV-Beitrag der Angestellten in Prozent des Lohns", 0.03, 0.06, 0.0005, 0.0435, {
      percent: true,
      half: true,
    }),
    contribution_rate_employer: slider("AHV-Beitrag der Arbeitgebenden in Prozent des Lohns", 0.03, 0.06, 0.0005, 0.0435, {
      percent: true,
      half: true,
    }),
    vat_ahv_standard_rate_points: slider("Mehrwertsteuer für die AHV in Prozentpunkten", 0, 3, 0.1, 1.4),
    immigration: slider("Einwanderungen pro Jahr in Personen", 0, 300_000, 2500, 165_000, { from: false, until: 2055 }),
    couple_pension_cap_factor: slider("Höchstbetrag der Renten eines Ehepaars", 1.5, 2, 0.05, 1.5, { percent: true, off: 2 }),
  },
  examples: { reference_age_men: ["antwort.rentenalter_66"], reference_age_women: ["antwort.rentenalter_66"] },
  years: { first: 2026, last: 2130, start: 2030 },
  megabytes: 30,
  landmarks: {
    fund_used_up_first: { base: 2045, low: 2039, high: null },
    pay_as_you_go_negative_first: { base: 2026, low: 2026, high: 2026 },
  },
};

// Die Wörter der Stellen für die Suche, wie web/wissen/suchindex.py sie aufschreibt: Grundform -> Abstand zur letzten Stelle, Gewicht, …
export function termsOf(places, rules) {
  const terms = {};
  const last = {};
  for (const [number, { title, pieces }] of places.entries()) {
    const weights = new Map();
    for (const [text, weight] of [...pieces.map((piece) => [piece.text, 10]), [title, 100]])
      for (const word of wordsOf(text, rules)) weights.set(stem(word, rules), weight);
    for (const [word, weight] of weights) {
      terms[word] ??= [];
      terms[word].push(number - (last[word] ?? 0), weight);
      last[word] = number;
    }
  }
  return terms;
}

const RULES = {
  years: [2015, 2130],
  // Die echten Listen stehen in web/texts/de/suchwoerter.yaml.
  stop: "ab alles auch auf aus bei damit dann gibt was das dem den denn der des die dieser diesem ein eine einem eines er es für geschieht im in ist ja mit nach nein nicht oder sie sind so um und unter von wann was wenn wer wie zu zum es".split(
    " ",
  ),
  dialect: ["isch", "mer", "ha", "wett", "mues", "wieviel"],
  correct: ["witer", "abgeben", "verstoht"],
  endings: [
    ["innen", "in"],
    ["ungen", "ung", "ern", "end", "en", "er", "es", "em", "et", "e", "n", "s"],
  ],
  kept: [],
  stem: 4,
  compound: 9,
  part: 0.5,
  unknown: 120,
};

/** Der Index der Suche zu dieser Wissensbasis. */
export const INDEX = {
  commit: STAND,
  rules: RULES,
  words: {},
  samples: { default: ["antwort.fonds_leer"] },
  cases: {
    politics: { text: "Dazu gibt OpenAHV keine Empfehlung.", place: "antwort.wie_weit" },
    personal: { text: "Auskunft gibt Ihre Ausgleichskasse.", place: "antwort.wie_weit" },
    off_topic: { text: "Dazu weiss diese Seite nichts.", place: "antwort.wie_weit" },
    legal: { text: "Rechtsrat gibt OpenAHV nicht. Fragen Sie Ihre Ausgleichskasse.", place: "gesetz.ahvg-107" },
    unknown: { text: "Das steht nicht auf dieser Seite.", place: "antwort.wie_weit" },
  },
  places: Object.values(PLACES).map(({ id, kind, title, link, page, pieces, earlier }) => ({
    id,
    kind,
    title,
    link,
    page,
    text: pieces[0].text,
    earlier,
  })),
  terms: termsOf(Object.values(PLACES), RULES),
  asking: {},
};

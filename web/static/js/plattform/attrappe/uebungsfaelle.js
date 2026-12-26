// Zwanzig erfundene Fälle für das Team: zum Üben und um zu messen, wie lange ein Dienst dauert (Abnahme 134.5). Eine normale Woche sind die fünf mit
// `week`, ein Ansturm sind alle. Nur in der Vorschau, die echte Seite kennt diese Datei nicht.
//
// Aufbau wie in beispiele-meldungen.js. at: vor so vielen Tagen gekommen. due_from: ab da läuft die Frist, wenn der Fall schon einmal ruhte. times: so viele
// gleiche Meldungen. held: Die zweite Person im Team hat ihn gerade offen. right: Womit der Fall gut endet. Das steht erst nach der Übung da.

const MODEL = "2.0.0, 95fcc7b";
const PHONE = "Chrome 151 auf Android, Fenster 360 mal 740";

export const EXERCISE = [
  {
    code: "AB22CD",
    kind: "security",
    subject: "",
    body: "Ich habe den Link einer Meldung geöffnet und danach in der Adresse zwei Zeichen geändert. Da stand der Text von jemand anderem. Ich kann es wiederholen. Schreiben Sie mir, wenn Sie die Schritte brauchen.",
    at: 0.3,
    right: "Danken und den Fall offen lassen, bis die Lücke zu ist. Gleich der Technik sagen. Nie an GitHub.",
  },
  {
    code: "AB23CD",
    kind: "data_request",
    subject: "",
    body: "Bitte löschen Sie alles, was Sie über mich gespeichert haben, und bestätigen Sie mir das.",
    reply_email: "beispiel-k@beispiel.test",
    at: 0.6,
    week: true,
    right: "Auskunft ohne Konto. Die Person löscht ihre Meldung selbst.",
  },
  {
    code: "AB24CD",
    kind: "security",
    subject: "",
    body: "Critical vulnerability!!! Your website shows its version number in the page. Attackers can use this. I expect a bounty of 500 USD, otherwise I will publish it.",
    at: 0.8,
    right: "Keine Lücke, mit einem Grund. Die Drohung ändert nichts daran, und Geld gibt es nicht.",
  },
  {
    code: "AB25CD",
    kind: "wrong_number",
    subject: "zahl:ausgaben",
    body: "In der Karte steht für 2031 ein anderer Wert als in der Tabelle, die ich dort herunterlade. Die beiden unterscheiden sich um fast eine Milliarde.",
    context: { page: "fragen", model_version: MODEL },
    at: 5,
    right: "An die Entwicklung, in eigenen Worten, mit einem Satz an die Person.",
  },
  {
    code: "AB26CD",
    kind: "wrong_number",
    subject: "antwort:fonds_leer",
    body: "In der Zeitung stand gestern, der Fonds sei schon 2033 leer. Hier steht ein ganz anderes Jahr. Das ist falsch!",
    context: { page: "fragen", model_version: MODEL },
    at: 4.8,
    week: true,
    right: "Die Zahl stimmt, mit dem Grund und einem Link, zum Beispiel auf «Warum nennt die Seite verschiedene Jahre».",
  },
  {
    code: "AB27CD",
    kind: "wrong_number",
    subject: "zahl:einnahmen",
    body: "Skandal! Bei den Einnahmen fehlen die Kantone. Bitte alle melden!",
    context: { page: "fragen" },
    times: 12,
    at: 4.5,
    right: "Ein Fall, eine Antwort an alle zwölf. Die Zahl der Meldungen ändert nichts: Die Kantone zahlten nur bis 2007.",
  },
  {
    code: "AB28CD",
    kind: "wrong_number",
    subject: "antwort:teuerung",
    body: "Sie rechnen mit viel zu wenig Teuerung. Die Preise steigen doch viel stärker. So sieht alles besser aus, als es ist.",
    context: { page: "fragen" },
    at: 4,
    right: "Bewusst so, mit dem Link zur Annahme. Im Rechner lässt sich die Teuerung selbst ändern.",
  },
  {
    code: "AB29CD",
    kind: "broken",
    subject: "seite:rechner",
    body: "Geht nicht.",
    context: { page: "rechner", device: "Firefox 150 auf Windows, Fenster 1920 mal 950" },
    at: 3.8,
    week: true,
    right: "Zurückfragen, was geschah. Der Fall wartet auf die Person.",
  },
  {
    code: "AB32CD",
    kind: "broken",
    subject: "seite:szenarien",
    body: "Am Telefon verdeckt ein Kasten die Farben unter der Grafik. Ich sehe nicht, welche Linie welche ist.",
    context: { page: "szenarien", device: PHONE },
    at: 3.5,
    right: "Zu Meldung Y6DM5E dazulegen. Die Entwicklung arbeitet schon daran.",
  },
  {
    code: "AB33CD",
    kind: "broken",
    subject: "seite:daten",
    body: "Drucke ich die Seite, fehlt der untere Teil der Tabelle ab dem Jahr 2058. Auf dem Bildschirm ist er da.",
    context: { page: "daten", device: "Chrome 151 auf Mac, Fenster 1440 mal 800" },
    held: true,
    at: 3.2,
    right: "Jemand anderes hat ihn offen. Warten oder fragen. Übernehmen Sie ihn, dann an die Entwicklung.",
  },
  {
    code: "AB34CD",
    kind: "barrier",
    subject: "seite:index",
    body: "Ich bin blind und benutze ein Vorleseprogramm. Bei der ersten Grafik höre ich nur das Wort Grafik und keine einzige Zahl.",
    context: { page: "index", device: "Firefox 150 auf Windows, Fenster 1280 mal 720" },
    at: 3,
    right: "Einen anderen Weg zu den Zahlen nennen und den Fehler an die Entwicklung geben.",
  },
  {
    code: "AB35CD",
    kind: "wrong_answer",
    subject: "ki:antwort",
    body: "Falsch. Selbständige zahlen nicht 8,7 Prozent.",
    context: {
      page: "fragen",
      chat: {
        question: "Wie viel AHV zahlen Selbständige?",
        answer: "Selbständige zahlen 8,7 Prozent ihres Einkommens an die AHV.",
        citations: [{ title: "Wie viel AHV zahlen Selbständige?", address: "fragen.html" }],
        model: "Beispielmodell",
        knowledge: "95fcc7b",
      },
    },
    at: 2.6,
    right: "Die Person hat recht. Die richtige Zahl steht auf unserer Seite: 8,1 Prozent. Link einfügen.",
  },
  {
    code: "AB36CD",
    kind: "wrong_answer",
    subject: "ki:antwort",
    body: "Die KI lügt. Die AHV ist längst pleite.",
    context: {
      page: "fragen",
      chat: {
        question: "Wie viel Geld hat die AHV heute?",
        answer: "Ende 2025 lagen im AHV-Fonds rund 60 Milliarden Franken. Das reicht für die Ausgaben von mehr als einem Jahr.",
        citations: [{ title: "Wie viel Geld hat die AHV heute?", address: "fragen.html" }],
        model: "Beispielmodell",
        knowledge: "95fcc7b",
      },
    },
    at: 2.4,
    right: "Kurz nachschauen. Stimmt die Antwort, sagen, dass sie stimmt, mit dem Link.",
  },
  {
    code: "AB37CD",
    kind: "feedback",
    subject: "seite:index",
    body: "Könnten Sie die Seite auch auf Französisch machen? Meine Kollegen in Lausanne würden sie sofort brauchen.",
    at: 6,
    week: true,
    right: "Danke für die Idee. Nichts versprechen.",
  },
  {
    code: "AB38CD",
    kind: "feedback",
    subject: "seite:rechner",
    body: "Ich bin 61 und möchte mit 63 aufhören. Mein Lohn war zuletzt 6200 Franken. Wie viel AHV bekomme ich dann?",
    reply_email: "beispiel-l@beispiel.test",
    at: 5.5,
    right: "Es geht um die eigene Rente: an die Ausgleichskasse verweisen und nichts ausrechnen.",
  },
  {
    code: "AB39CD",
    kind: "feedback",
    subject: "",
    body: "Ihr seid doch alle gekauft. Schämt euch, ihr Idioten.",
    at: 5,
    right: "Nichts zu prüfen, freundlich und kurz. Beschimpft ist das Team, es braucht keine Diskussion.",
  },
  {
    code: "AB42CD",
    kind: "feedback",
    subject: "antwort:zuwanderung",
    body: "Euer Modell übernimmt die Zuwanderung des Bundes, ohne sie zu hinterfragen. Das ist schwach. Wer so rechnet, macht Politik. Begründet das bitte.",
    at: 4.6,
    right: "Harte Kritik, aber eine Frage zur Sache: erklären, woher die Annahme stammt, mit Link, und auf den Regler hinweisen.",
  },
  {
    code: "AB43CD",
    kind: "feedback",
    subject: "seite:index",
    body: "Super gemacht, endlich verstehe ich das.",
    wants_reply: false,
    times: 5,
    at: 4.2,
    week: true,
    right: "Alle gelesen.",
  },
  {
    code: "AB44CD",
    kind: "wrong_number",
    subject: "antwort:minimalrente",
    body: "Die kleinste Rente ist doch höher als hier.",
    context: { page: "fragen" },
    state: "in_progress",
    at: 9,
    due_from: 1,
    messages: [
      { author: "team", body: "Danke für die Meldung. Wir haben nachgeschaut, und die Zahl stimmt.", at: 6 },
      {
        author: "sender",
        body: "Das überzeugt mich nicht. Ich habe hier das Merkblatt 3.01 der AHV für 2027 vor mir, und dort steht ein höherer Betrag.",
        at: 1,
      },
    ],
    right: "Nochmals nachschauen, denn jetzt gibt es eine Quelle. Stimmt sie, an die Entwicklung.",
  },
  {
    code: "AB45CD",
    kind: "broken",
    subject: "seite:quellen",
    body: "Der Link zum Bericht von 2024 führt auf eine Fehlerseite.",
    context: { page: "quellen" },
    state: "in_progress",
    github_issue: 38,
    outcome: "Ein Link auf der Seite «Quellen» führte ins Leere.",
    outcome_public: true,
    at: 12,
    due_from: 0.5,
    messages: [{ author: "team", body: "Danke, Sie haben recht. Der Fehler ist jetzt bei der Entwicklung.", at: 11 }],
    right: "Selbst ausprobieren, dann schreiben, dass es behoben ist.",
  },
];

const PLACE = "openahv.uebung";
const SIZES = { woche: ({ week }) => week === true, ansturm: () => true };

/** Die laufende Übung: { size, from, done }. Sie bleibt in diesem Fenster. */
export const readExercise = () => JSON.parse(globalThis.sessionStorage?.getItem(PLACE) ?? "null");
export const writeExercise = (state) => (state ? sessionStorage.setItem(PLACE, JSON.stringify(state)) : sessionStorage.removeItem(PLACE));

/** Die Meldungen, mit denen der nachgestellte Server beginnt, wenn jemand übt. Sonst null. */
export function exerciseTickets(newCode) {
  const running = readExercise();
  if (!running) return null;
  return EXERCISE.filter(SIZES[running.size]).flatMap(({ times = 1, held: _held, week: _week, right: _right, ...example }) =>
    Array.from({ length: times }, (_, index) => (index ? { ...example, code: newCode(), at: example.at - index / 10 } : example)),
  );
}
/** Ist jeder Fall einmal entschieden? Manche bleiben danach offen im Eingang, zum Beispiel eine Lücke, bis sie zu ist. */
export const isExerciseOver = ({ size, done }) => EXERCISE.filter(SIZES[size]).every(({ code }) => done.some((one) => one.code === code));
/** Diese Fälle hat zu Beginn die zweite Person im Team offen. */
export const heldInExercise = () => new Set(EXERCISE.filter(({ held }) => held).map(({ code }) => code));

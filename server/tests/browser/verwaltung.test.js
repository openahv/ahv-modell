// Die Verwaltung, so wie das Team sie benutzt: ein Fall nach dem andern, Personen, Protokoll, Schalter. Der Server ist nachgestellt, gleich.test.js hält
// ihn dem echten gleich. Drei Dinge stehen im Mittelpunkt: Niemand sendet etwas Halbes, niemand entscheidet über Ungelesenes, und öffentlich wird nie ein
// Satz aus einer Meldung.

import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { openPage, preview, refuse, textsOf, until } from "../hilfe/seite.js";

const FILES = {
  "plattform/modell": { version: "2.0.0", commit: "a".repeat(40), data_as_of: "2025-12-31" },
  texte: { "groesse.fund_ratio": "Stand des Fonds", "lauf.base": "mittlerer Verlauf" },
  seite: { repo_url: "https://github.com/beispiel/modell", quellcode_oeffentlich: true },
  stand: { commit_short: "abc1234" },
  // Ein Index der Suche mit einer einzigen Stelle
  "wissen/index-abc1234": {
    commit: "abc1234",
    rules: { years: [2015, 2130], stop: ["was"], endings: [[], []], kept: [], stem: 4, compound: 10, part: 0.5, unknown: 100 },
    words: {},
    places: [
      {
        id: "antwort.teuerung",
        kind: "answer",
        page: "Fragen",
        title: "Was macht die Teuerung mit der AHV?",
        text: "Satz",
        link: "fragen.html#teuerung",
      },
    ],
    terms: { teuerung: [0, 100] },
    asking: {},
  },
};
const { answer, HANDLERS, Refusal } = await import("../../../web/static/js/plattform/attrappe.js");
const { closePanel } = await import("../../../web/static/js/plattform/bausteine.js");
const { browserInWords } = await import("../../../web/static/js/plattform/hilfe/anhang.js");
const { isOwnDevice } = await import("../../../web/static/js/plattform/verwaltung/oeffentlich.js");

const WORDS = textsOf("verwaltung");
let opened = [];
let isWide = false;
beforeEach(() => {
  opened = [];
  isWide = false;
  globalThis.open = (address) => opened.push(address);
  globalThis.matchMedia = () => ({ matches: isWide, addEventListener() {} });
});
afterEach(() => {
  closePanel();
  for (const dialog of document.querySelectorAll("dialog")) dialog.remove();
});

const TEAM = "beispiel-team";
const OTHER = "beispiel-team-2";
const admin = (hash = "", options = {}) => openPage("verwaltung", { who: TEAM, stage: 1, files: FILES, hash, ...options });

/** Was der nachgestellte Server zu einem Aufruf bekam. */
function received(t, id) {
  const bodies = [];
  const real = HANDLERS[id];
  t.mock.method(HANDLERS, id, (request) => {
    bodies.push(request.body);
    return real(request);
  });
  return bodies.filter.bind(bodies, (body) => body?.do !== "take");
}
/** Jemand anderes tut dazwischen etwas, zum Beispiel die zweite Person im Team oder wer gemeldet hat. */
async function meanwhile(who, method, path, body) {
  const before = preview.who;
  preview.be(who, { freshUntil: "2999-01-01T00:00:00.000Z" });
  const { status, body: content } = await answer(method, path, body, 1);
  assert.ok(status < 300, `${path}: ${status} ${JSON.stringify(content)}`);
  preview.be(before);
  return content;
}
/** Wartet, bis der Entscheid gemeldet ist und der nächste Fall dasteht. */
async function done(page, said = "Erledigt") {
  await page.says(said);
  await page.see("");
}
const inList = () => [...document.querySelectorAll(".v-case strong")].map((node) => node.textContent);
const buttons = () => [...document.querySelectorAll(".v-actions button")].map((node) => node.textContent);
const lastLog = async () => (await meanwhile(TEAM, "GET", "/admin/log", null)).items[0];

// ---- Eingang --------------------------------------------------------------------------------------------------------------------------------

test("der Eingang nennt Zahl und Minuten, und Dringendes steht zuoberst", async () => {
  const page = await admin();
  await page.see("6 Fälle, etwa");
  assert.deepEqual(inList(), [
    "Konto oder eigene Daten",
    "Zahl oder Aussage",
    "Funktioniert nicht",
    "Antwort der KI",
    "Rückmeldungen zum Lesen",
    "Rückmeldung",
  ]);
  await page.see("noch 11 Stunden");
  await page.see("3 Min., 2 Meldungen, ein Fall");
  assert.equal(document.querySelector(".v-nav a").textContent, "Eingang (6)");
});

test("nur das Team kommt hinein", async () => {
  for (const who of ["", "beispiel-g"]) {
    const page = await admin("", { who });
    page.hides("Eingang");
  }
});

test("auf dem Telefon steht zuerst die Liste da, am grossen Bildschirm gleich der erste freie Fall", async () => {
  const phone = await admin();
  await phone.see("6 Fälle");
  assert.equal(phone.address(), "/verwaltung");
  assert.equal(document.querySelector(".v-case-file") === null, true);
  isWide = true;
  const page = await admin();
  await page.see("Bitte sagen Sie mir, was Sie über mich gespeichert haben, und löschen Sie es danach.");
  assert.equal(page.address(), "/verwaltung#eingang/Z7RJ3X");
  assert.deepEqual(buttons(), ["Antworten"], "Eigene Daten gehören nie ins öffentliche GitHub");
});

test("nach dem Gerät fragt die Vorlage nur, wenn es nicht schon dasteht", async (t) => {
  const real = HANDLERS.getTicketCase;
  t.mock.method(HANDLERS, "getTicketCase", (request) => {
    const found = structuredClone(real(request));
    for (const report of found.details.reports) delete report.context.device;
    return found;
  });
  const page = await admin("#eingang/F9TB4M");
  await page.press("Antworten");
  await page.fill("Vorlage", "welches_geraet");
  assert.match(page.fieldOf("Antwort").value, /auf welchem Gerät/);
  await page.fill("Antwort", "");
});

test("nach dem Senden öffnet sich der nächste Fall, und die Zahl stimmt", async (t) => {
  const sent = received(t, "handleTicket");
  const page = await admin("#eingang/F9TB4M");
  await page.see("Die Regler lassen sich auf dem Handy nicht verschieben. Ich tippe darauf, und nichts geschieht.");
  await page.see("Safari 26 auf iPhone");
  assert.deepEqual(buttons(), ["Antworten", "An die Entwicklung", "Zu anderem Fall"], "höchstens drei Knöpfe");
  await page.press("Antworten");
  await page.fill("Vorlage", "welches_geraet");
  assert.match(page.fieldOf("Antwort").value, /^Danke für die Meldung\. Wir sehen das Problem noch nicht\./);
  assert.equal(page.fieldOf("Danach").value, "ask");
  await page.press("Frage senden und weiter");
  await done(page, "Frage gesendet, wir warten auf die Person: Funktioniert nicht");
  assert.deepEqual(
    sent().map(({ seen, ...rest }) => ({ ...rest, seen: typeof seen })),
    [{ do: "ask", message: WORDS["vorlage.was_geschah_text"], codes: ["F9TB4M"], seen: "string" }],
  );
  await page.see("Die 13. Altersrente gibt es schon seit Dezember 2026");
  assert.equal(page.address(), "/verwaltung#eingang/H5VQ2A");
  assert.equal(page.focus(), "Antwort der KI", "die Überschrift des neuen Falls, dort liest ein Vorleseprogramm weiter");
  assert.equal(document.querySelector(".v-nav a").textContent, "Eingang (5)");
});

test("eine offene Klammer geht nie hinaus, und die Lücke ist schon markiert", async (t) => {
  const sent = received(t, "handleTicket");
  const page = await admin("#eingang/T8WK3C");
  await page.press("Antworten");
  await page.fill("Vorlage", "stimmt");
  const input = page.fieldOf("Antwort");
  assert.equal(input.value.slice(input.selectionStart, input.selectionEnd), "[Grund]");
  await page.press("An alle 2 senden und weiter");
  await page.see("Bitte füllen Sie die eckigen Klammern aus.");
  assert.equal(page.isWrong("Antwort"), true);
  await page.fill("Antwort", input.value.replace("[Grund]", "Der Fonds wächst zuerst"));
  await page.press("An alle 2 senden und weiter");
  await page.see("Bitte füllen Sie die eckigen Klammern aus.");
  assert.deepEqual(sent(), []);
  await page.fill("Antwort", input.value.replace("[Link]", "https://openahv.ch/fragen"));
  await page.press("An alle 2 senden und weiter");
  await done(page);
  assert.equal(sent().length, 1);
  assert.equal(sent()[0].result, "explained");
  assert.deepEqual(sent()[0].codes, ["T8WK3C", "W2NC6J"], "genau jene, die hier stehen und einen Haken haben");
});

test("eine Stelle unserer Seite suchen und ihren Link dort einsetzen, wo die Klammer steht", async () => {
  const page = await admin("#eingang/T8WK3C");
  await page.press("Antworten");
  await page.fill("Vorlage", "bewusst");
  await page.fill("Dazu auf unserer Seite", "Teuerung");
  await page.press("Link einfügen: Was macht die Teuerung mit der AHV?");
  assert.match(page.fieldOf("Antwort").value, /stehen hier: https:\/\/openahv\.test\/fragen\.html#teuerung\./);
  await page.fill("Dazu auf unserer Seite", "Quittenbaum");
  await page.see("Dazu haben wir nichts gefunden.");
});

test("eine Vorlage löscht nie, was schon dasteht", async () => {
  const page = await admin("#eingang/T8WK3C");
  await page.press("Antworten");
  await page.fill("Antwort", "Mein eigener Satz.");
  await page.fill("Vorlage", "bewusst");
  assert.match(page.fieldOf("Antwort").value, /^Mein eigener Satz\.\n\nDanke für den Hinweis\./);
});

test("wer den Haken wegnimmt, nimmt diese Meldung aus", async (t) => {
  const sent = received(t, "handleTicket");
  const page = await admin("#eingang/T8WK3C");
  await page.see("2 Meldungen in einem Fall");
  await page.fill("Meldung W2NC6J", false);
  await page.press("Antworten");
  await page.fill("Antwort", "Danke, das schauen wir an.");
  await page.fill("Danach", "open");
  await page.press("Senden und weiter");
  await done(page, "Geantwortet, der Fall bleibt offen");
  assert.deepEqual(sent()[0].codes, ["T8WK3C"]);
  assert.equal(sent()[0].do, "answer");
});

test("ohne Text und ohne Meldung geht nichts hinaus", async (t) => {
  const sent = received(t, "handleTicket");
  const page = await admin("#eingang/T8WK3C");
  await page.press("Antworten");
  await page.press("An alle 2 senden");
  await page.see("Bitte schreiben Sie einen Satz an die Person.");
  await page.fill("Antwort", "Ihre Nummer 756.1234.5678.97 brauchen wir nicht.");
  await page.press("An alle 2 senden");
  await page.see("Darin steht eine AHV-Nummer.");
  await page.fill("Antwort", "Danke für Ihre Meldung.");
  await page.fill("Meldung W2NC6J", false);
  await page.fill("Meldung T8WK3C", false);
  await page.press("Senden und weiter");
  await page.see("Bitte wählen Sie mindestens eine Meldung.");
  assert.deepEqual(sent(), []);
});

test("schreibt die Person dazwischen, steht das Neue da, und der Text bleibt", async (t) => {
  const page = await admin("#eingang/F9TB4M");
  await page.press("Antworten");
  await page.fill("Antwort", "Danke, wir haben es behoben.");
  await page.fill("Danach", "fixed");
  await new Promise((resolve) => setTimeout(resolve, 5));
  await meanwhile("", "POST", "/tickets/F9TB4M/messages", { secret: "beispiel-F9TB4M", body: "Es geht wieder, danke." });
  const sent = received(t, "handleTicket");
  await page.press("Senden und weiter");
  await page.see("Inzwischen hat sich etwas geändert. Bitte schauen Sie nochmals, Ihr Text ist noch da.");
  await page.see("Es geht wieder, danke.");
  assert.equal(page.fieldOf("Antwort").value, "Danke, wir haben es behoben.");
  await page.press("Senden und weiter");
  await done(page);
  assert.equal(sent().length, 2);
});

test("eine Rückfrage bleibt eine Rückfrage, auch nach «Zurück»", async (t) => {
  const sent = received(t, "handleTicket");
  const page = await admin("#eingang/T8WK3C");
  await page.press("Antworten");
  await page.fill("Vorlage", "welche_zahl");
  await page.press("Zurück", 1);
  await page.press("Antworten");
  assert.equal(page.fieldOf("Danach").value, "ask");
  await page.press("Frage senden und weiter");
  await done(page, "Frage gesendet");
  assert.equal(sent()[0].do, "ask");
});

test("hat inzwischen jemand anderes den Fall, steht da, wer, und wie man ihn übernimmt", async () => {
  const page = await admin("#eingang/F9TB4M");
  await page.press("Antworten");
  await page.fill("Antwort", "Danke, wir schauen es an.");
  await meanwhile(OTHER, "POST", "/admin/tickets/F9TB4M", { do: "take", over: true });
  await page.press("Senden und weiter");
  await page.see("Beispielperson U hat diesen Fall gerade offen.");
  await page.press("Trotzdem übernehmen");
  await page.press("Antworten");
  assert.equal(page.fieldOf("Antwort").value, "Danke, wir schauen es an.");
  await page.press("Senden und weiter");
  await done(page);
});

test("wird die erste von zwei Meldungen zurückgezogen, bleibt der Text, und die andere zählt ohne Haken", async (t) => {
  const page = await admin("#eingang/T8WK3C");
  await page.fill("Meldung W2NC6J", false);
  await page.press("Antworten");
  await page.fill("Antwort", "Danke, die Zahl stimmt.");
  const real = HANDLERS.getTicketCase;
  t.mock.method(HANDLERS, "getTicketCase", (request) => {
    const found = structuredClone(real(request));
    if (!["T8WK3C", "W2NC6J"].includes(request.path.code)) return found;
    found.details.reports = found.details.reports.filter(({ code }) => code === "W2NC6J");
    return Object.assign(found, { ref: "W2NC6J", count: 1 });
  });
  const codes = [];
  const handle = HANDLERS.handleTicket;
  t.mock.method(HANDLERS, "handleTicket", (request) => {
    if (request.body.do === "take") return handle(request);
    codes.push(request.body.codes);
    if (codes.length === 1) throw new Refusal("conflict");
    return handle(request);
  });
  await page.press("Senden und weiter");
  await page.see("Inzwischen hat sich etwas geändert.");
  await page.press("Zurück", 1);
  await page.press("Antworten");
  assert.equal(page.fieldOf("Antwort").value, "Danke, die Zahl stimmt.", "der Fall heisst jetzt anders, der Text ist noch da");
  await page.press("Senden und weiter");
  await done(page);
  assert.deepEqual(codes, [["T8WK3C"], ["W2NC6J"]]);
});

test("auch aus einer Meldung ohne Haken geht kein Satz in «Was wurde daraus?»", async (t) => {
  const sent = received(t, "handleTicket");
  const page = await admin("#eingang/T8WK3C");
  await page.fill("Meldung W2NC6J", false);
  await page.press("Antworten");
  await page.fill("Antwort", "Danke, die Zahl stimmt.");
  await page.fill("Auch in «Was wurde daraus?» zeigen", true);
  await page.fill("Satz für alle", "Jemand fragte: Warum ist der Fonds 2050 so hoch?");
  await page.press("Senden und weiter");
  await page.see("Diese Worte stehen auch in der Meldung");
  assert.deepEqual(sent(), []);
  await page.fill("Satz für alle", "Die Zahl zum Stand 2050 stimmt.");
  await page.press("Senden und weiter");
  await done(page);
});

test("arbeitet die Entwicklung noch daran, verspricht die Auswahl nicht, dass sich der Fall von selbst schliesst", async (t) => {
  const real = HANDLERS.getTicketCase;
  t.mock.method(HANDLERS, "getTicketCase", (request) => {
    const found = structuredClone(real(request));
    Object.assign(found.details, { reason: "person_wrote", github_issue: 41 });
    return found;
  });
  const page = await admin("#eingang/F9TB4M");
  await page.press("Antworten");
  await page.see("Auf Antwort warten, die Entwicklung arbeitet weiter");
  page.hides("schliesst er nach 14 Tagen");
});

test("kommt beim Schreiben eine Meldung dazu, geht die Antwort nicht auch an sie", async (t) => {
  const page = await admin("#eingang/F9TB4M");
  await page.press("Antworten");
  await page.fill("Antwort", "Danke, wir schauen es an.");
  await new Promise((resolve) => setTimeout(resolve, 5));
  await meanwhile("", "POST", "/tickets", {
    client_key: "c".repeat(26),
    kind: "broken",
    subject: "seite:rechner",
    body: "Bei mir fehlt die Karte.",
    context: {},
  });
  const real = HANDLERS.handleTicket;
  const sent = [];
  t.mock.method(HANDLERS, "handleTicket", (request) => {
    if (request.body.do !== "take") sent.push(request.body);
    if (sent.length === 1 && request.body.do !== "take") throw new Refusal("conflict");
    return real(request);
  });
  await page.press("Senden und weiter");
  await page.see("Kam eine Meldung dazu, hat sie noch keinen Haken.");
  await page.see("Bei mir fehlt die Karte.");
  assert.deepEqual(buttons().at(0), "Senden und weiter", "nur eine hat einen Haken");
  await page.press("Senden und weiter");
  await done(page);
  assert.deepEqual(sent.at(-1).codes, ["F9TB4M"]);
});

test("nach einem Ansturm zeigt ein Knopf die weiteren Fälle", async () => {
  await admin();
  for (let i = 0; i < 50; i += 1)
    await meanwhile("", "POST", "/tickets", {
      client_key: `d${i}`.padEnd(26, "x"),
      kind: "wrong_number",
      subject: `seite:s${i}`,
      body: `Beobachtung ${i}`,
      context: {},
    });
  const page = await admin("", { keep: true });
  await page.see("56 Fälle, etwa");
  await page.see("Hier stehen die 50 dringendsten.");
  assert.equal(inList().length, 50);
  await page.press("Weitere Fälle zeigen");
  await until(() => inList().length === 56, "alle Fälle stehen da");
  assert.equal(document.querySelectorAll(".v-list > button").length, 0);
});

test("hat jemand den Fall offen, sieht man wer, und entscheidet erst nach dem Übernehmen", async () => {
  const page = await admin();
  await meanwhile(OTHER, "POST", "/admin/tickets/F9TB4M", { do: "take" });
  document.dispatchEvent(new Event("visibilitychange"));
  location.hash = "#eingang/F9TB4M";
  await page.see("Beispielperson U hat diesen Fall gerade offen.");
  assert.deepEqual(buttons(), []);
  await page.press("Trotzdem übernehmen");
  await page.vanishes("hat diesen Fall gerade offen");
  assert.equal(buttons().length, 3);
});

test("am grossen Bildschirm geht nie ein Fall auf, den jemand anderes offen hat", async () => {
  isWide = true;
  const real = HANDLERS.getInbox;
  HANDLERS.getInbox = (request) => {
    const inbox = structuredClone(real(request));
    if (request.member.id === TEAM) inbox.items[0].open_with = "Beispielperson U";
    return inbox;
  };
  try {
    const page = await admin();
    await page.see("offen bei Beispielperson U");
    assert.equal(page.address(), "/verwaltung#eingang/T8WK3C");
  } finally {
    HANDLERS.getInbox = real;
  }
});

test("was niemand beantwortet haben will, liest man zusammen und mit einem Klick", async (t) => {
  const sent = received(t, "handleTicket");
  const page = await admin("#eingang/J2XV8D");
  await page.see("3 Meldungen in einem Fall");
  await page.see("Die Schrift im Rechner ist mir zu klein.");
  assert.deepEqual(buttons(), ["Alle gelesen", "An die Entwicklung"]);
  await page.press("Alle gelesen");
  await done(page, "Erledigt: Rückmeldungen zum Lesen");
  assert.deepEqual(
    sent().map(({ seen: _seen, ...rest }) => rest),
    [{ do: "close", result: "no_action", codes: ["J2XV8D", "K9ME4T", "P3GA7W"] }],
  );
});

test("lehnt der Server ab, steht der Grund da, und nichts verschwindet", async (t) => {
  const page = await admin("#eingang/F9TB4M");
  await page.press("Antworten");
  await page.fill("Antwort", "Danke für die Meldung.");
  refuse(t, "handleTicket", "not_allowed");
  await page.press("Senden und weiter");
  await page.see("Darüber entscheidet eine andere Person im Team.");
  refuse(t, "handleTicket", "offline");
  await page.press("Senden und weiter");
  await page.see("Der Server antwortet gerade nicht.");
  assert.equal(page.fieldOf("Antwort").value, "Danke für die Meldung.");
});

test("ein begonnener Text überlebt den Blick in einen anderen Fall", async () => {
  const page = await admin("#eingang/F9TB4M");
  await page.press("Antworten");
  await page.fill("Antwort", "Angefangen und noch nicht fertig");
  location.hash = "#eingang/H5VQ2A";
  await page.see("Die 13. Altersrente gibt es schon");
  location.hash = "#eingang/F9TB4M";
  await page.see("Die Regler lassen sich");
  await page.press("Antworten");
  assert.equal(page.fieldOf("Antwort").value, "Angefangen und noch nicht fertig");
});

test("die Antwort der KI steht ganz da, mit Belegen, Modell und Stand", async () => {
  const page = await admin("#eingang/H5VQ2A");
  for (const words of ["Die 13. Altersrente gibt es ab 2027.", "Annahmen, annahmen.html", "Beispielmodell, 95fcc7b"]) await page.see(words);
});

// ---- Öffentliches ---------------------------------------------------------------------------------------------------------------------------

test("in «Was wurde daraus?» kommt nur ein eigener Satz", async (t) => {
  const sent = received(t, "handleTicket");
  const page = await admin("#eingang/F9TB4M");
  await page.press("Antworten");
  await page.fill("Antwort", "Danke, das ist behoben.");
  await page.fill("Danach", "fixed");
  await page.fill("Behoben in Version", "2.0.2");
  await page.fill("Auch in «Was wurde daraus?» zeigen", true);
  await page.press("Senden und weiter");
  await page.see("Bitte schreiben Sie den Satz für alle.");
  await page.fill("Satz für alle", "Die Regler lassen sich auf dem Handy nicht verschieben, jetzt geht es.");
  await page.press("Senden und weiter");
  await page.see("Diese Worte stehen auch in der Meldung: «Die Regler lassen sich auf».");
  await page.fill("Satz für alle", "Fragen an person@beispiel.test");
  await page.press("Senden und weiter");
  await page.see("Darin steht eine Mail, eine Telefonnummer oder eine AHV-Nummer.");
  assert.deepEqual(sent(), []);
  await page.fill("Satz für alle", "Auf Telefonen lässt sich der Rechner wieder bedienen.");
  await page.press("Senden und weiter");
  await done(page);
  const { seen: _seen, ...decision } = sent()[0];
  assert.deepEqual(decision, {
    do: "close",
    result: "fixed",
    message: "Danke, das ist behoben.",
    fixed_version: "2.0.2",
    outcome: "Auf Telefonen lässt sich der Rechner wieder bedienen.",
    outcome_public: true,
    codes: ["F9TB4M"],
  });
});

test("steht aus Versehen ein Name in der öffentlichen Liste, ist er mit drei Klicks weg", async (t) => {
  const sent = received(t, "handleTicket");
  const page = await admin("#eingang/M4XR7N");
  await page.see("abgeschlossen");
  assert.deepEqual(buttons(), ["Zeile in «Was wurde daraus?» ändern"]);
  await page.press("Zeile in «Was wurde daraus?» ändern");
  await page.fill("Satz für alle", "Die Grafik nennt jetzt Franken.");
  await page.press("Speichern");
  await page.says("Gespeichert. Auf der Seite steht es sofort so.");
  await page.see("Die Grafik nennt jetzt Franken.");
  await page.press("Zeile in «Was wurde daraus?» ändern");
  await page.fill("Auch in «Was wurde daraus?» zeigen", false);
  await page.press("Speichern");
  await until(() => sent().length === 2, "gespeichert");
  assert.deepEqual(sent(), [
    { do: "outcome", outcome: "Die Grafik nennt jetzt Franken.", outcome_public: true },
    { do: "outcome", outcome_public: false },
  ]);
});

test("was in einem Formular steht, überlebt «Zurück», auch der Titel für GitHub und der Satz für alle", async () => {
  const page = await admin("#eingang/F9TB4M");
  await page.press("An die Entwicklung");
  await page.fill("Titel", "Seite «rechner»: Regler gehen nicht");
  await page.fill("Mehr dazu", "Nur auf schmalen Bildschirmen.");
  await page.fill("Nummer oder Adresse", "57");
  await page.fill("In «Was wurde daraus?» als bekannt zeigen", true);
  await page.fill("Satz für alle", "Auf Telefonen fehlt der Rechner.");
  await page.press("Zurück", 1); // der erste führt zurück zur Liste
  await page.press("An die Entwicklung");
  for (const [name, value] of Object.entries({
    Titel: "Seite «rechner»: Regler gehen nicht",
    "Mehr dazu": "Nur auf schmalen Bildschirmen.",
    "Nummer oder Adresse": "57",
    "Satz für alle": "Auf Telefonen fehlt der Rechner.",
  }))
    assert.equal(page.fieldOf(name).value, value, name);
  assert.equal(page.fieldOf("In «Was wurde daraus?» als bekannt zeigen").checked, true);
  await page.press("Vermerken und weiter");
  await done(page, "Bei der Entwicklung"); // jetzt ist auch alles Gemerkte weg, der nächste Test beginnt leer
});

test("ins öffentliche GitHub geht vom Gerät nur, was unsere Seite so schreibt", async () => {
  await openPage("meldungen", { who: "", files: FILES });
  const page = await admin();
  await meanwhile("", "POST", "/tickets", {
    client_key: "b".repeat(26),
    kind: "broken",
    subject: "seite:fragen",
    body: "Die Suche antwortet nicht.",
    context: {
      device: "Beispielperson M, 079 123 45 67",
      model_version: "Beispielperson M",
      setting: { scenario: "base", values: { x: "Beispielperson M" } },
    },
  });
  const { items } = await meanwhile(TEAM, "GET", "/admin/inbox", null);
  location.hash = `#eingang/${items.find(({ title }) => title.startsWith("Die Suche antwortet")).ref}`;
  await page.see("Die Suche antwortet nicht.");
  await page.press("An die Entwicklung");
  await until(() => page.fieldOf("Titel").value, "die Stelle steht im Titel");
  await page.fill("Titel", "Seite «fragen»: leere Trefferliste");
  await page.press("Auf GitHub öffnen");
  const body = new URL(opened.at(-1)).searchParams.get("body");
  assert.match(body, /^Stelle: Seite «fragen»\nMeldung \w{6}$/);
});

test("was unsere Seite zum Gerät schreibt, erkennt die Prüfung vor GitHub wieder", () => {
  const agents = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36 Edg/150.0.0.0",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36 OPR/125.0.0.0",
    "Mozilla/5.0 (X11; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/150.0.0.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Linux; Android 16; SM-S931B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36",
    "Etwas ganz anderes",
    "",
  ];
  const words = textsOf("hilfe")["anhang.geraet_wert"];
  const written = agents.map((agent) => words.replace("{browser}", browserInWords(agent)).replace("{breite}", 1280).replace("{hoehe}", 800));
  assert.deepEqual(
    written.filter((text) => !isOwnDevice(text)),
    [],
  );
  assert.equal(written[3], "Safari 26 auf iPhone, Fenster 1280 mal 800");
  assert.equal(isOwnDevice("Safari 26 auf dem Telefon von Beispielperson M, Fenster 1280 mal 800"), false);
});

test("ist die Entwicklung fertig, steht die passende Vorlage zuoberst, aber niemand hat sie schon eingefüllt", async (t) => {
  const real = HANDLERS.getTicketCase;
  t.mock.method(HANDLERS, "getTicketCase", (request) => {
    const found = structuredClone(real(request));
    Object.assign(found.details, { reason: "issue_closed", github_issue: 41 });
    return found;
  });
  const page = await admin("#eingang/F9TB4M");
  await page.see("Der Eintrag 41 auf GitHub ist nicht mehr offen.");
  await page.press("Antworten");
  assert.equal(page.fieldOf("Vorlage").options[1].textContent, "Der Fehler ist behoben");
  assert.equal(page.fieldOf("Antwort").value, "");
});

test("GitHub öffnet sich erst mit eigenen Worten, und kein Wort der Meldung geht mit", async (t) => {
  const sent = received(t, "linkIssue");
  const page = await admin("#eingang/F9TB4M");
  await page.press("An die Entwicklung");
  await page.see("Gerät: Safari 26 auf iPhone, Fenster 375 mal 667");
  // Der Titel beginnt mit der Stelle. Sie allein sagt noch nicht, was nicht stimmt
  assert.equal(page.fieldOf("Titel").value, "Seite «rechner»: ");
  await page.press("Auf GitHub öffnen");
  await page.see("Bitte schreiben Sie hinter die Stelle, was nicht stimmt.");
  await page.fill("Titel", "Seite «rechner»: Regler auf dem Telefon");
  await page.fill("Mehr dazu", "Ich tippe darauf, und nichts geschieht. So steht es in der Meldung.");
  await page.see("Diese Worte stehen auch in der Meldung: «Ich tippe darauf und nichts»");
  await page.press("Auf GitHub öffnen");
  assert.deepEqual(opened, []);
  await page.fill("Mehr dazu", "Auf schmalen Bildschirmen reagieren die Schieber nicht auf Berührung.");
  await page.see("Kein Satz aus der Meldung");
  await page.press("Auf GitHub öffnen");
  assert.equal(opened.length, 1);
  const address = new URL(opened[0]);
  assert.equal(address.origin + address.pathname, "https://github.com/beispiel/modell/issues/new");
  assert.equal(address.searchParams.get("title"), "Seite «rechner»: Regler auf dem Telefon");
  assert.equal(
    address.searchParams.get("body"),
    [
      "Auf schmalen Bildschirmen reagieren die Schieber nicht auf Berührung.",
      "",
      "Stelle: Seite «rechner»",
      "Modell: 2.0.0, 95fcc7b",
      "Gerät: Safari 26 auf iPhone, Fenster 375 mal 667",
      "Meldung F9TB4M",
    ].join("\n"),
  );
  // Danach die Nummer. Eine ganze Adresse genügt
  await page.press("Vermerken und weiter");
  await page.see("Darin steht keine Nummer eines Eintrags.");
  await page.fill("Nummer oder Adresse", "https://github.com/beispiel/modell/issues/57");
  await page.press("Vermerken und weiter");
  await done(page, "Bei der Entwicklung");
  const { seen: _seen, ...decision } = sent()[0];
  assert.deepEqual(decision, { number: 57, message: WORDS["github.satz_vorgabe"], codes: ["F9TB4M"] });
});

test("was die Entwicklung schon hat, legt man mit zwei Klicks dazu", async (t) => {
  await openPage("meldungen", { who: "", files: FILES });
  const sent = received(t, "handleTicket");
  const page = await admin();
  await meanwhile("", "POST", "/tickets", {
    client_key: "a".repeat(26),
    kind: "broken", // gleiche Art und gleiche Stelle wie das, woran die Entwicklung schon arbeitet
    subject: "seite:szenarien",
    body: "Man kann die Legende nicht lesen.",
    context: {},
  });
  const { items } = await meanwhile(TEAM, "GET", "/admin/inbox", null);
  const { ref } = items.find(({ title }) => title.startsWith("Man kann die Legende"));
  location.hash = `#eingang/${ref}`;
  await page.see("Zur selben Stelle gab es schon");
  await page.see("Auf schmalen Bildschirmen überdeckt der Hinweis die Legende.");
  await page.press("Dazulegen");
  assert.match(page.fieldOf("Satz an die Person").value, /^Danke, das ist schon bekannt/);
  await page.press("Zusammenlegen");
  await done(page, "Zusammengelegt");
  assert.equal(sent()[0].do, "merge");
  assert.equal(sent()[0].into, "Y6DM5E");
});

test("zu einem anderen offenen Fall legen", async (t) => {
  const sent = received(t, "handleTicket");
  const page = await admin("#eingang/F9TB4M");
  await page.press("Zu anderem Fall");
  await page.press("Zusammenlegen");
  await page.see("Bitte wählen Sie einen Fall.");
  page.fieldOf("Zahl oder Aussage").click();
  await page.press("Zusammenlegen");
  await done(page, "Zusammengelegt");
  assert.equal(sent()[0].into, "T8WK3C");
  assert.equal("message" in sent()[0], false);
});

// ---- Kontakt, Personen, Protokoll -----------------------------------------------------------------------------------------------------------

test("den Kontakt gibt es nur mit einem Grund, und der steht im Protokoll", async () => {
  const page = await admin("#eingang/Z7RJ3X");
  page.hides("person@beispiel.test");
  await page.press("Kontakt anzeigen");
  await page.see("Das steht danach im Protokoll.");
  page.hides("person@beispiel.test");
  await page.press("Auskunft oder Löschen");
  await page.see("person@beispiel.test");
  await page.see("Kontokeines"); // sagt, welche Vorlage passt
  const { action, object, reason } = await lastLog();
  assert.deepEqual({ action, object, reason }, { action: "ticket.show_contact", object: "meldung:Z7RJ3X", reason: "Auskunft oder Löschen" });
});

test("jemanden sperren: suchen, Grund nennen, zweiter Faktor", async () => {
  const page = await admin("#finden", { fresh: true });
  await page.fill("Name einer Person oder Kennung", "beispielperson u");
  await page.press("Suchen");
  await page.press("Beispielperson U");
  await page.see("Private Entwürfe und Notizen sieht das Team nie.");
  await page.see("gestohlen? Zuerst «Konto sperren».");
  await page.press("Konto sperren");
  await page.see("Er geht wörtlich in die Mail an die Person");
  assert.equal(page.fieldOf("Grund, ohne Namen").maxLength, 400);
  await page.press("Konto sperren");
  await page.see("Bitte nennen Sie einen Grund.");
  await page.fill("Grund, ohne Namen", "Laptop gestohlen");
  await page.press("Konto sperren");
  await page.says("Gemacht. Es steht im Protokoll.");
  await page.see("gesperrt");
  await page.see("Sperre aufheben");
  await page.see("Hatte jemand Fremdes Zugang, setzen Sie zuerst den Zugang zurück.");
  page.hides("Überall abmelden");
  const { action, object, reason } = await lastLog();
  assert.deepEqual({ action, object, reason }, { action: "account.block", object: `konto:${OTHER}`, reason: "Laptop gestohlen" });
});

test("ohne frischen zweiten Faktor fragt die Seite danach und sperrt erst dann", async () => {
  const page = await admin(`#finden/${OTHER}`);
  await page.press("Konto sperren");
  await page.fill("Grund, ohne Namen", "Laptop gestohlen");
  await page.press("Konto sperren");
  await page.see("Sind Sie es?");
  assert.notEqual((await lastLog()).action, "account.block");
  await page.press("Mit Fingerabdruck, Gesicht oder PIN");
  await page.says("Gemacht. Es steht im Protokoll.");
  assert.equal((await lastLog()).action, "account.block");
});

test("über sich selbst entscheidet niemand", async () => {
  const page = await admin(`#finden/${TEAM}`);
  await page.see("Das sind Sie. Über sich selbst entscheidet niemand.");
  page.hides("Konto sperren");
});

test("sechs Zeichen sind eine Kennung oder ein Name", async () => {
  const page = await admin("#finden");
  await page.fill("Name einer Person", "meldung f9tb4m");
  await page.press("Suchen");
  await page.see("Die Regler lassen sich");
  assert.equal(page.address(), "/verwaltung#eingang/F9TB4M");
  const other = await admin("#finden");
  await other.fill("Name einer Person", "KRAMER");
  await other.press("Suchen");
  await other.see("Dazu haben wir nichts gefunden.");
});

test("das Protokoll nennt Handlung, Person und Grund in Worten", async () => {
  await admin("", { fresh: true });
  await meanwhile(TEAM, "POST", `/admin/people/${OTHER}`, { decision: "end_sessions", reason: "Gerät verloren" });
  await meanwhile(TEAM, "PUT", "/admin/settings/on_duty", { value: OTHER, reason: "Wochenwechsel" });
  const page = await admin("#protokoll", { keep: true });
  const rows = [...document.querySelectorAll("tbody tr")].map((row) => [...row.children].slice(1).map((cell) => cell.textContent));
  assert.deepEqual(rows.slice(0, 2), [
    ["Beispielperson T", "Einstellung geändert", "Dienst", "Beispielperson U, Wochenwechsel"],
    ["Beispielperson T", "überall abgemeldet", "Beispielperson U", "Gerät verloren"],
  ]);
  page.hides(OTHER);
});

test("die Anleitung für den Dienst ist von jedem Teil aus einen Klick weit weg", async () => {
  await admin("#protokoll");
  const link = await until(() => document.querySelector(".v-nav a[target=_blank]"), "Der Link fehlt");
  assert.equal(link.getAttribute("href"), `https://github.com/beispiel/modell/blob/${"a".repeat(40)}/server/betrieb/dienst.md`);
  assert.equal(link.textContent, "Anleitung");
});

// ---- Schalter, Stand, Einstellungen ---------------------------------------------------------------------------------------------------------

/** Der Stand, wie ihn der Server gleich meldet, mit einer Änderung. */
function statusWith(t, change) {
  const real = HANDLERS.getStatus;
  t.mock.method(HANDLERS, "getStatus", (request) => {
    const state = structuredClone(real(request));
    change(state);
    return state;
  });
}
const calm = (state) => {
  for (const limit of state.limits) limit.used = 0;
};

test("läuft alles, steht das in einem Satz da", async (t) => {
  statusWith(t, calm);
  const page = await admin("#schalter");
  await page.see("Ja, alles läuft. Die letzte Sicherung war");
  page.hides("Nicht ganz");
});

test("Einzelheiten stehen nur dort, wo etwas nicht stimmt", async (t) => {
  statusWith(t, (state) => {
    calm(state);
    Object.assign(state.limits[0], { name: "mail", used: 64, of: 80 });
    Object.assign(state.jobs[1], { name: "mails", state: "failed", last_error_at: "2027-05-31T10:00:00.000Z", last_error: "SMTP 421" });
    Object.assign(state.jobs[2], { name: "dringendes", state: "overdue", last_ok_at: "2027-05-30T10:00:00.000Z" });
    state.switches.chat = false;
  });
  const page = await admin("#schalter");
  await page.see("Nicht ganz. Das braucht Ihren Blick:");
  await page.see("«Mails verschicken» ging zuletzt schief, 31.05.2027, 12.00 Uhr: SMTP 421");
  await page.see("«Dringendes melden» lief zuletzt 30.05.2027, 12.00 Uhr und wäre längst wieder fällig.");
  await page.see("Mails mit einem Code: 64 von 80 sind verbraucht. Danach bekommt bis morgen niemand mehr einen Code.");
  await page.see("Ausgeschaltet: Fragen an die KI.");
  assert.equal(document.querySelectorAll(".v-status > ul > li").length, 3, "sonst nichts");
});

test("lief gar nichts, stehen die Zeitpläne still, und nicht jede Aufgabe einzeln", async (t) => {
  statusWith(t, (state) => {
    calm(state);
    for (const job of state.jobs) Object.assign(job, { state: "overdue", last_ok_at: "2027-05-28T08:00:00.000Z" });
  });
  const page = await admin("#schalter");
  await page.see("Seit 28.05.2027, 10.00 Uhr lief nichts mehr von selbst: keine Mails, keine Fristen, keine Sicherung.");
  assert.equal(document.querySelectorAll(".v-status > ul > li").length, 1);
});

test("steht ein Zeitplan still, ist es ein Satz und keine lange Liste", async (t) => {
  statusWith(t, (state) => {
    calm(state);
    for (const job of state.jobs) Object.assign(job, { state: "overdue", last_ok_at: null });
    state.jobs.push({ ...state.jobs[0], name: "mengen", state: "ok", last_ok_at: "2027-06-01T07:00:00.000Z" });
  });
  const page = await admin("#schalter");
  await page.see("4 Aufgaben, die von selbst laufen sollten, sind überfällig. Bitte sagen Sie es der Person, die die Technik betreut.");
  assert.equal(document.querySelectorAll(".v-status > ul > li").length, 1);
});

test("ein Schalter verlangt einen Grund und wirkt sofort", async (t) => {
  const sent = received(t, "setSwitch");
  const page = await admin("#schalter", { fresh: true });
  await page.press("Fragen an die KI: Ausschalten");
  await page.see("Fragen an die KI ausschalten?");
  await page.press("Ausschalten");
  await page.see("Bitte nennen Sie einen Grund.");
  await page.fill("Grund", "Falsche Antworten");
  await page.press("Ausschalten");
  await page.says("Umgelegt. Es wirkt sofort.");
  await page.see("Ausgeschaltet: Fragen an die KI.");
  assert.deepEqual(sent(), [{ on: false, reason: "Falsche Antworten" }]);
});

test("die Pause: alles aus, das Team kommt noch hinein und schaltet wieder ein", async () => {
  const page = await admin("#schalter", { fresh: true });
  await page.press("Jetzt pausieren");
  await page.see("Die ganze Plattform pausieren?");
  await page.fill("Grund", "Notfall");
  await page.press("Jetzt pausieren");
  await page.see("Die Plattform macht Pause");
  await page.press("Wieder einschalten");
  await page.see("Die Plattform wieder einschalten?");
  page.hides("gehen dann nicht"); // das gilt nur beim Ausschalten
  await page.fill("Grund", "Vorbei");
  await page.press("Wieder einschalten");
  await page.vanishes("Die Plattform macht Pause");
  await page.see("Jetzt pausieren");
});

test("wer die Anmeldung schliesst, liest, dass er selber draussen ist", async () => {
  const page = await admin("#schalter", { fresh: true });
  await page.press("Anmelden: Ausschalten");
  await page.fill("Grund", "Lücke gemeldet");
  await page.press("Ausschalten");
  await page.see("Die Anmeldung ist zu, und Sie sind draussen.");
});

test("Dienst, Ferien und Mengen: gespeichert wird nur, was sich ändert", async (t) => {
  const names = [];
  const real = HANDLERS.setSetting;
  t.mock.method(HANDLERS, "setSetting", (request) => {
    names.push([request.path.name, request.body.value, request.body.reason]);
    return real(request);
  });
  const page = await admin("#schalter");
  await page.fill("Vertretung", "");
  await page.press("Speichern", 0);
  await page.see("Bitte nennen Sie einen Grund.");
  assert.deepEqual(names, [], "ohne Grund geht nichts hinaus");
  await page.fill("Grund", "Wechsel");
  await page.press("Speichern", 0);
  await page.says("Gespeichert.");
  await page.fill("bis und mit", "2027-08-08");
  await page.press("Speichern", 1);
  await page.see("Bitte geben Sie beide Tage an.");
  assert.equal(page.isWrong("Das ganze Team ist weg ab"), true);
  await page.fill("Das ganze Team ist weg ab", "2027-08-09");
  await page.press("Speichern", 1);
  await page.see("Dieser Tag liegt vor dem ersten Ferientag.");
  await page.fill("Das ganze Team ist weg ab", "2027-07-20");
  await page.fill("Grund", "Sommer");
  await page.press("Speichern", 1);
  await page.see("Ferien löschen");
  await page.fill("Antworten der KI am Tag", "500");
  await page.fill("Grund", "Andrang");
  await page.press("Speichern", 2);
  await page.see("Das geht nicht. Bitte prüfen Sie den Wert.");
  assert.equal(page.isWrong("Antworten der KI am Tag"), true);
  await page.press("Ferien löschen");
  await page.vanishes("Ferien löschen");
  assert.deepEqual(names, [
    ["deputy", "", "Wechsel"],
    ["away_from", "2027-07-20", "Sommer"],
    ["away_until", "2027-08-08", "Sommer"],
    ["chat_per_day", "500", "Andrang"],
    ["away_from", "", "Ferien gelöscht"],
    ["away_until", "", "Ferien gelöscht"],
  ]);
});

// ---- Wenn etwas nicht da ist ----------------------------------------------------------------------------------------------------------------

test("ist alles erledigt, steht das da", async (t) => {
  const real = HANDLERS.getInbox;
  t.mock.method(HANDLERS, "getInbox", (request) => ({ ...real(request), items: [], total: 0, minutes: 0 }));
  const page = await admin();
  await page.see("Alles erledigt");
  assert.equal(document.querySelector(".v-nav a").textContent, "Eingang");
});

test("macht die Plattform Pause, führt der Eingang zum Schalter", async (t) => {
  refuse(t, "getInbox", "paused");
  const page = await admin();
  await page.see("Die Plattform macht Pause");
  await page.press("Team und Schalter", 1);
  await page.see("Läuft alles?");
});

test("fehlt der Server beim Öffnen, geht es danach weiter wie sonst", async (t) => {
  isWide = true;
  refuse(t, "getInbox", "offline");
  const page = await admin();
  await page.see("Der Server antwortet gerade nicht.");
  await page.press("Nochmals versuchen");
  await page.see("Bitte sagen Sie mir, was Sie über mich gespeichert haben");
});

test("eine erledigte Meldung lässt sich lesen, aber nicht nochmals entscheiden", async () => {
  const page = await admin("#eingang/M4XR7N");
  await page.see("abgeschlossen");
  await page.see("Danke, das stimmt. Die Grafik sagt jetzt «von 100 Franken».");
  assert.deepEqual(buttons(), ["Zeile in «Was wurde daraus?» ändern"]);
  page.hides("Trotzdem übernehmen");
});

// ---- Üben, nur in der Vorschau --------------------------------------------------------------------------------------------------------------

test("die Übung: fünf Fälle, eine Stoppuhr, und am Schluss Ihr Entscheid neben dem guten Ende", async () => {
  const first = await admin();
  await first.press("Eine Woche, 5 Fälle");
  assert.equal(await first.leaves(), "neu laden");
  const page = await admin("", { keep: true });
  await page.see("5 Fälle, etwa");
  await page.see("Übung: 0 erledigt in 0 Sek.");
  await page.press("Rückmeldungen zum Lesen");
  await page.see("5 Meldungen in einem Fall");
  await page.see("4 weitere mit demselben Text"); // fünfmal derselbe Satz steht einmal da, die anderen sind zugeklappt
  assert.equal(document.querySelectorAll(".v-reports > li > .v-words").length - document.querySelectorAll("details .v-words").length, 1);
  assert.equal(document.querySelectorAll('.v-reports input[type="checkbox"]:checked').length, 5);
  for (let left = 5; left > 0; left -= 1) {
    if (buttons().includes("Alle gelesen")) await page.press("Alle gelesen");
    else {
      await page.press("Antworten");
      await page.fill("Antwort", "Danke für Ihre Meldung.");
      await page.press("Senden und weiter");
    }
    await done(page);
  }
  await page.see("Fertig: 5 Fälle in ");
  const rows = [...document.querySelectorAll(".v-part tbody tr")].map((row) => [...row.children].map((cell) => cell.textContent));
  assert.equal(rows.length, 5);
  assert.deepEqual(
    [rows[0][0], rows[0][2], rows[0][3]],
    ["Super gemacht, endlich verstehe ich das.", "abgeschlossen: nichts zu tun, 5 Meldungen", "Alle gelesen."],
  );
  await page.press("Übung beenden");
  const after = await admin();
  await after.see("6 Fälle");
});

test("jeder Übungsfall hat ein gutes Ende und eine eigene Kennung, und eine Woche sind fünf", async () => {
  const { EXERCISE } = await import("../../../web/static/js/plattform/attrappe/uebungsfaelle.js");
  assert.equal(EXERCISE.length, 20);
  assert.equal(EXERCISE.filter(({ week }) => week).length, 5);
  assert.equal(new Set(EXERCISE.map(({ code }) => code)).size, 20);
  for (const { code, right } of EXERCISE) {
    assert.match(code, /^[2-9A-HJKMNP-TV-Z]{6}$/);
    assert.ok(right.length > 5, code);
  }
});

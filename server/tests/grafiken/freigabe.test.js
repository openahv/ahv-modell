// Einreichen, nachrechnen, freigeben und hinter dem geheimen Link zeigen: derselbe Weg wie bei einem Vorschlag, aber für Grafik und Vortrag. Mit dem
// nachgestellten Server und einem gespielten Rechner.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { openPage, preview, textsOf, until } from "../hilfe/seite.js";
import { FILES as FACTS, FUND } from "./zahlen.js";

const J = "../../../web/static/js/plattform/";
const { HANDLERS } = await import(`${J}attrappe.js`);
const { call } = await import(`${J}api.js`);
const { MODEL } = await import(`${J}beispiele.js`);
const { changesBetween, numberChanges, sentencesIn } = await import(`${J}grafiken/pruefung.js`);

const NUMBERS = [90.5, 0.25, 0];
// Für Grafiken und Vorträge gilt ein eigener Prüfwert: über das Modell und die Reihen der Faktengrafiken
const CHARTS_MODEL = { ...MODEL, fingerprint: "c".repeat(64) };
const FILES = {
  ...FACTS,
  "plattform/modell": MODEL,
  "plattform/modell-grafiken": CHARTS_MODEL,
  "recht/huerden": {},
  "recht/eichung": { cases: [{ scenario: "base", values: {} }], numbers: NUMBERS },
  "recht/regler": { levers: {}, assumptions: {} },
  unsicher: { assumptions: [] },
};
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
let calibrated = NUMBERS;
globalThis.Worker = class extends EventTarget {
  terminate() {}
  postMessage({ type, id }) {
    const data = type === "start" ? { type: "bereit" } : { type: "zusatz", id, answer: { ok: true, numbers: calibrated } };
    setImmediate(() => this.onmessage({ data }));
  }
};
beforeEach(() => {
  calibrated = NUMBERS;
});

const PERSON = "beispiel-g";
const CHART = { ...FUND, statement: "Ende 2040 sind es {r1@2040} Monate, nicht 24.", opinion: "Das sind 7 Milliarden zu wenig." };
const DECK = {
  format: 1,
  slides: [
    { id: "f1", layout: "title", title: "Anfang", text: "Ein Drittel, also 33 Prozent.", notes: "GEHEIM" },
    { id: "f2", layout: "chart", title: "Fonds", chart: FUND, notes: "GEHEIM" },
  ],
};
const PERSON_TITLE = { chart: "Reicht das Geld?", deck: "Mein Vortrag" };
const be = (who) => preview.be(who, { freshUntil: "2999-01-01T00:00:00.000Z" });
const raw = (key, values = {}) => [key, ...Object.values(values)].join(" "); // ein Satz als Name mit seinen Angaben
let count = 0;

/** Legt eine Grafik oder einen Vortrag an. */
async function make(kind, draft = kind === "chart" ? CHART : DECK) {
  be(PERSON);
  count += 1;
  const id = `freigabe-beispiel-${String(count).padStart(6, "0")}`;
  return call("POST", "/documents", { id, kind, title: PERSON_TITLE[kind], draft });
}
/** Reicht ein, wie es das Formular tut. */
async function submit({ id }, more = {}) {
  be(PERSON);
  const { revision } = await call("GET", `/documents/${id}`);
  const consent = { text_version: "2027-01" };
  return call("POST", `/documents/${id}/editions`, { revision, summary: "Kurz gesagt.", on_behalf: false, consent, license: "CC-BY-4.0", ...more });
}
const shown = () => {
  const place = document.createElement("div");
  document.querySelector("main").replaceChildren(place);
  return place;
};
const approval = () => import(`${J}vorschlaege/freigabe.js`);
const caseOf = async ({ code }, number = 1) => {
  be("beispiel-team");
  return call("GET", `/admin/editions/${code}/${number}`);
};
/** Eine Person reicht ein, danach öffnet das Team den Fall. */
async function openCase(kind, draft) {
  const page = await openPage("verwaltung", { who: "beispiel-team", fresh: true, files: FILES });
  const made = await make(kind, draft);
  await submit(made);
  const item = await caseOf(made);
  const place = shown();
  let done = 0;
  const { showApproval } = await approval();
  await showApproval(place, item, { onDone: () => (done += 1) });
  return { page, made, item, place, done: () => done };
}
/** Legt ein Ergebnis ab und gibt frei, ohne die Seite. change: So sieht es aus, wenn ein Browser einmal etwas Falsches ablegte. */
async function publish(made, change = () => {}) {
  const { details, ref } = await caseOf(made);
  const { computeValues } = await import(`${J}grafiken/stand.js`);
  const result = structuredClone(await computeValues(details.content));
  change(result);
  const body = { model_fingerprint: CHARTS_MODEL.fingerprint, basis: details.basis, calibration: NUMBERS, card: null, result };
  await call("PUT", `/admin/results/${ref}`, body);
  await call("POST", `/admin/editions/${ref}`, { decision: "approve" });
}
const publicOf = ({ code }) => call("GET", `/public/documents/${code}`);
const marked = (place) => [...place.querySelectorAll(".v-typed")].map((node) => node.textContent);

test("Grafik: lesen, rechnen, freigeben. Öffentlich sind genau die Zahlen, die das Team sah", async () => {
  const { page, made, place, done } = await openCase("chart");
  await page.see("Zahlen ablegen und freigeben");
  assert.ok(place.querySelector(".gf-plot svg") !== null, "Das Bild fehlt");
  await page.see("Ende 2040 sind es [Reihe 1 im Jahr 2040] Monate, nicht 24.");
  assert.deepEqual(marked(place).sort(), ["24", "7 Milliarden"], "Nur Getipptes ist umrandet, auch wenn dieselbe Zahl in der Tabelle steht");
  await page.see("2 umrandete Zahlen hat die Person selbst geschrieben");
  await page.press("Zahlen ablegen und freigeben");
  await page.says("Freigegeben");
  assert.equal(done(), 1);
  const { result, card, state } = await publicOf(made);
  const { computeValues } = await import(`${J}grafiken/stand.js`);
  assert.deepEqual([state, card, result.series], ["public", null, (await computeValues(CHART)).series]);
  assert.equal(result.model.fingerprint, CHARTS_MODEL.fingerprint);
});

test("Vortrag: Die Sätze auf den Folien stehen auch als Text da, Notizen nirgends", async () => {
  const { page, made, place } = await openCase("deck");
  await page.see("Zahlen ablegen und freigeben");
  assert.equal(place.querySelectorAll(".gd-pages svg").length, 2);
  await page.see("Folie 1");
  assert.deepEqual(marked(place), ["33 Prozent"]);
  assert.ok(!place.innerHTML.includes("GEHEIM"));
  await page.press("Zahlen ablegen und freigeben");
  await page.says("Freigegeben");
  const { result } = await publicOf(made);
  assert.deepEqual(Object.keys(result.series), ["f2.s1"]);
});

test("Rechnet der Browser nicht genau oder fehlt eine Zahl, geht freigeben nicht", async () => {
  calibrated = [90.6, 0.25, 0];
  const first = await openCase("chart");
  await first.page.see("Dieser Browser rechnet nicht genau genug");
  first.page.hides("Zahlen ablegen und freigeben");
  calibrated = NUMBERS;
  const number = { series: { id: "r1", ref: "fakt:menschen/alt" }, x: 1961 };
  const second = await openCase("deck", { format: 1, slides: [{ id: "f1", layout: "number", title: "Zahl", number }] });
  await second.page.see("Zu einer Reihe, einem Jahr oder einer Zahl im Satz gibt es keinen Wert.");
  second.page.hides("Zahlen ablegen und freigeben");
  second.page.hides("Reglern");
});

test("Der Unterschied zur Fassung davor: Wort für Wort, und eine andere Reihe unter derselben Kennung fällt auf", () => {
  const edition = (content, title = "Titel") => ({ title, summary: "Kurz.", content });
  const seen = (kind, before, after) =>
    changesBetween(raw, kind, before, after).map(({ place, field, nummer, is, folie }) =>
      [place === "worte" ? field : place, nummer, is, folie].filter(Boolean).join(" "),
    );
  assert.deepEqual(seen("chart", edition(CHART), edition(CHART)), []);
  const swapped = { ...CHART, series: [{ ...CHART.series[0], ref: "lauf:money" }] };
  assert.deepEqual(seen("chart", edition(CHART), edition(swapped)), ["bild other"]);
  const lever = { ...CHART, series: [{ ...CHART.series[0], setting: { scenario: "low", values: {} } }] };
  assert.deepEqual(seen("chart", edition(CHART), edition(lever)), ["bild other"]);
  assert.deepEqual(seen("chart", edition(CHART), edition({ ...CHART, opinion: "Anders." }, "Neu")), ["titel text", "deutung text"]);
  const [first, second] = DECK.slides;
  const extra = { id: "f3", layout: "text", title: "Schluss", points: ["Eins"] };
  assert.deepEqual(seen("deck", edition(DECK), edition({ format: 1, slides: [second, first] })), ["reihenfolge other"]);
  assert.deepEqual(seen("deck", edition(DECK), edition({ format: 1, slides: [first, extra] })), ["folie new 2", "folie gone 2"]);
  const other = { ...second, chart: "fakt:menschen" };
  assert.deepEqual(seen("deck", edition(DECK), edition({ format: 1, slides: [{ ...first, text: "Neu" }, other] })), [
    "text text 1",
    "titel text 2",
    "folie_bild other 2",
  ]);
  // Derselbe Text an einem anderen Ort sagt etwas anderes: Der Name gehört dann zur falschen Linie, die Worte stehen beim falschen Jahr
  const chart = (one, two, first = "", second = "Krise", more = {}) => ({
    ...FUND,
    series: [
      { ...FUND.series[0], label: one },
      { ...FUND.series[0], id: "r2", label: two },
    ],
    marks: [
      { id: "m1", x: 2030, text: first },
      { id: "m2", x: 2040, text: second },
    ],
    ...more,
  });
  const base = chart("Mit Reform", "");
  assert.deepEqual(seen("chart", edition(base), edition(chart("", "Mit Reform"))), ["reihe 1 text", "reihe 2 text"]);
  assert.deepEqual(seen("chart", edition(base), edition(chart("Mit Reform", "", "Krise", ""))), ["marke 1 text", "marke 2 text"]);
  const [low, high] = [{ statement: "Es reicht." }, { opinion: "Es reicht." }].map((more) => chart("Mit Reform", "", "", "Krise", more));
  assert.deepEqual(seen("chart", edition(low), edition(high)), ["satz text", "deutung text"]);
  const slide = (more) => ({ format: 1, slides: [{ id: "f1", layout: "text", title: "Titel", ...more }] });
  assert.deepEqual(seen("deck", edition(slide({ text: "Eins" })), edition(slide({ points: ["Eins"] }))), ["text text 1", "punkte text 1"]);
});

test("Was im Bild wörtlich steht, sieht das Team wörtlich, auch in geschweiften Klammern", async () => {
  const text = "Es fehlen {99 Milliarden Franken} bis {r1@2040}.";
  const { page, place } = await openCase("deck", { format: 1, slides: [{ id: "f1", layout: "text", title: "Schluss", text }] });
  await page.see("Zahlen ablegen und freigeben");
  assert.ok(place.querySelector(".gd-pages svg").textContent.replace(/\s/g, "").includes("{99Milliarden"), "So steht es auf der Folie");
  assert.ok(place.querySelector(".gw-sentences").textContent.includes(text));
  assert.ok(marked(place).includes("99 Milliarden"), marked(place).join(" | "));
});

test("Fehlt eine Zahl im Satz oder rechnet die Marke, geht freigeben nicht, und die Person erfährt es vor dem Einreichen", async () => {
  await openPage("verwaltung", { who: PERSON, files: FILES });
  const { computeValues } = await import(`${J}grafiken/stand.js`);
  const { obstacle } = await import(`${J}grafiken/teilen.js`);
  const { valuesFor } = await import(`${J}grafiken/pruefung.js`);
  const own = textsOf("werkstatt");
  const chart = (statement) => ({ ...FUND, statement });
  const deck = (statement) => ({ format: 1, slides: [{ id: "f1", layout: "chart", title: "Fonds", chart: chart(statement) }] });
  for (const [kind, build] of [
    ["chart", chart],
    ["deck", deck],
  ]) {
    assert.notEqual(await valuesFor(build("Es sind {r1@2040} Monate.")), null);
    assert.equal(await obstacle((key) => own[key], { kind, content: build("Es sind {r1@2040} Monate.") }), null);
    for (const mark of ["{r1@2099}", "{weg@2040}", "{r1@2040*9}", "{r1@2040|abs}"]) {
      const content = build(`Es sind ${mark} Monate.`);
      await assert.rejects(computeValues(content), { reason: "mark" }, mark);
      assert.equal(await valuesFor(content), null);
      assert.equal(await obstacle((key) => own[key], { kind, content }), own["weitergeben.fehlt"]);
    }
  }
});

test("Kein Satz der Person fehlt in der Liste für das Team", () => {
  const words = ["Titel", "Satz", "Marke", "Reihe", "Deutung"];
  const [title, statement, text, label, opinion] = words;
  const chart = { ...FUND, title, statement, opinion, marks: [{ id: "m1", x: 2040, text }], series: [{ ...FUND.series[0], label }] };
  assert.deepEqual(
    sentencesIn("chart", chart)[0].entries.flatMap(({ texts }) => texts),
    words,
  );
  const { opinion: _opinion, ...onSlide } = chart;
  const slides = [
    { id: "f1", layout: "two_charts", title: "A", charts: [onSlide, "fakt:menschen"] },
    { id: "f2", layout: "number", title: "B", text: "C", number: { series: { ...FUND.series[0], label: "D" }, x: 2040 } },
    { id: "f3", layout: "text", title: "E", points: ["F", "G"] },
    { id: "f4", layout: "sources" },
  ];
  assert.deepEqual(
    sentencesIn("deck", { format: 1, slides }).map(({ folie, entries }) => [folie, entries.flatMap(({ texts }) => texts).length]),
    [
      [1, 5],
      [2, 3],
      [3, 3],
    ],
  );
});

test("Nach einem neuen Modell rechnet das Team auch Grafiken und Vorträge neu", async (t) => {
  const page = await openPage("verwaltung", { who: "beispiel-team", fresh: true, files: FILES });
  const { showRecompute } = await approval();
  const kept = [];
  const gone = { ...FUND, series: [{ ...FUND.series[0], ref: "lauf:weg" }] };
  const queue = [
    ["AAAAAA", "chart", FUND],
    ["BBBBBB", "chart", gone],
    ["CCCCCC", "deck", { format: 1, slides: [DECK.slides[1]] }],
  ].map(([code, kind, input]) => ({ code, number: 1, kind, basis: "b".repeat(64), card_before: null, input }));
  const asked = new Set();
  t.mock.method(HANDLERS, "getComputeQueue", ({ query }) => {
    asked.add(query.model_fingerprint);
    return { items: queue.filter(({ code }) => !kept.some((one) => one.code === code)).slice(Number(query.cursor ?? 0)), next: null };
  });
  t.mock.method(HANDLERS, "saveResult", ({ path, body }) => {
    kept.push({ code: path.code, card: body.card, keys: Object.keys(body.result.series) });
    assert.deepEqual([body.model_fingerprint, body.result.model.fingerprint], [CHARTS_MODEL.fingerprint, CHARTS_MODEL.fingerprint]);
  });
  await showRecompute(shown());
  await page.see("3 Fassungen sind mit dem heutigen Modell noch nicht gerechnet.");
  await page.press("Jetzt rechnen");
  await page.see("2 gerechnet und abgelegt. 1 gingen nicht.");
  assert.deepEqual(kept, [
    { code: "AAAAAA", card: null, keys: ["s1"] },
    { code: "CCCCCC", card: null, keys: ["f2.s1"] },
  ]);
  await page.see("Vortrag");
  await page.see("noch nicht öffentlich");
  assert.deepEqual([...asked], [CHARTS_MODEL.fingerprint], "Der Prüfwert über Modell und Reihen, sonst fiele eine neue Faktengrafik nicht auf");
  await page.see("Zu einer Reihe, einem Jahr oder einer Zahl im Satz gibt es keinen Wert.");
});

test("Neu rechnen: Wartet derselbe Inhalt nochmals, vergleicht das Team mit dem, was öffentlich ist", async (t) => {
  const page = await openPage("verwaltung", { who: "beispiel-team", fresh: true, files: FILES });
  const made = await make("chart");
  await submit(made);
  await publish(made, ({ series }) => {
    series.s1.y[0] += 1;
  });
  const { content, ...rest } = await publicOf(made);
  assert.equal(rest.edition, 1);
  const mixed = Object.fromEntries(Object.entries(content).reverse()); // Die Reihenfolge der Felder zählt nicht
  const other = { ...content, x: { from: 2025, to: 2050 } };
  const kept = [];
  t.mock.method(HANDLERS, "saveResult", ({ path }) => {
    kept.push(path.number);
  });
  const { showRecompute } = await approval();
  for (const [input, outcome] of [
    [mixed, "neue Zahlen"],
    [other, "noch nicht öffentlich"],
  ]) {
    kept.length = 0;
    const entry = { code: made.code, number: 2, kind: "chart", basis: "b".repeat(64), card_before: null, input };
    t.mock.method(HANDLERS, "getComputeQueue", () => ({ items: kept.length ? [] : [entry], next: null }));
    await showRecompute(shown());
    await page.press("Jetzt rechnen");
    await page.see(outcome);
  }
});

test("Nachkontrolle: Das Team sieht die Zahlen, die öffentlich sind, und nicht jene von heute", async () => {
  const page = await openPage("verwaltung", { who: "beispiel-team", fresh: true, files: FILES });
  const made = await make("chart", { ...CHART, statement: "Es sind {r1@2025} Monate." });
  await submit(made);
  await publish(made, ({ series }) => {
    series.s1.y[0] = 77;
  });
  const item = { ...(await caseOf(made)), kind: "text_check" };
  const { showApproval } = await approval();
  await showApproval(shown(), item);
  await page.see("Es sind 77,0 Monate.");
  await page.see("Gelesen, in Ordnung");
  page.hides("Zahlen ablegen und freigeben");
});

test("Hat eine Folie eine Lücke, geht freigeben nicht, auch wenn alle anderen stimmen", async () => {
  const [title, chart] = DECK.slides;
  const gaps = [
    { id: "f3", layout: "chart", title: "Leer", chart: null },
    { id: "f3", layout: "chart", title: "Ohne Reihe", chart: { ...FUND, series: [] } },
    { id: "f3", layout: "two_charts", title: "Eine fehlt", charts: [FUND, null] },
    { id: "f3", layout: "number", title: "Ohne Zahl" },
  ];
  const { showResult, valuesFor } = await import(`${J}grafiken/pruefung.js`);
  for (const gap of gaps) {
    // Zwei Sicherungen: Beim Rechnen fällt es auf, auch wenn niemand das Bild sieht, und beim Zeichnen nochmals
    await openPage("verwaltung", { who: "beispiel-team", files: FILES });
    const details = { kind: "deck", title: "Titel", author: { name: "Beispielperson G" }, content: { format: 1, slides: [title, chart, gap] } };
    assert.equal(await valuesFor(details.content), null);
    const values = await valuesFor({ format: 1, slides: [title, chart] });
    assert.equal(await showResult(shown(), { ref: "K7M2QX/1", details }, values, raw), false);
    assert.equal(
      await showResult(shown(), { ref: "K7M2QX/1", details: { ...details, content: { format: 1, slides: [title, chart] } } }, values, raw),
      true,
    );
    const { page } = await openCase("deck", { format: 1, slides: [title, chart, gap] });
    await page.see("gibt es keinen Wert. So lässt sich das nicht freigeben.");
    page.hides("Zahlen ablegen und freigeben");
  }
});

test("Abgelehnt, verborgen, zurückgezogen, erschienen: Das Bild bleibt für das Team stehen, und es weiss, von wann die Zahlen sind", async () => {
  const page = await openPage("verwaltung", { who: "beispiel-team", fresh: true, files: FILES });
  const { showApproval } = await approval();
  const TODAY = "Die Zahlen hier sind von heute.";
  const states = {
    rejected: async (made) => call("POST", `/admin/editions/${made.code}/1`, { decision: "reject", rule: "respekt", reason: "Beispiel." }),
    hidden: async (made) => {
      await publish(made);
      await call("POST", `/admin/editions/${made.code}/1`, { decision: "hide", rule: "respekt", reason: "Beispiel." });
    },
    withdrawn: async (made) => {
      await publish(made);
      be(PERSON);
      await call("POST", `/documents/${made.id}/editions/1/withdraw`, { what: "published" });
    },
    public: publish,
  };
  for (const kind of ["chart", "deck"])
    for (const [state, decide] of Object.entries(states)) {
      const made = await make(kind);
      await submit(made);
      be("beispiel-team");
      await decide(made);
      const item = await caseOf(made);
      assert.deepEqual([item.details.state, item.kind], [state, "text_check"]);
      const place = shown();
      await showApproval(place, item);
      place.querySelector(".v-computed").remove(); // So macht es die Verwaltung, wenn eine Fassung nicht mehr wartet
      await until(() => place.querySelector(".gf-plot svg, .gd-pages svg"), `${kind} ${state}: Das Bild fehlt`);
      if (["rejected", "hidden"].includes(state)) await page.see(TODAY);
      else assert.ok(!place.textContent.includes(TODAY), `${kind} ${state}`);
    }
});

test("Berichtigen: gleiche Zahlen ändern nichts, andere ersetzt nur, wer den Grund sagt", async () => {
  const page = await openPage("verwaltung", { who: "beispiel-team", fresh: true, files: FILES });
  const made = await make("chart");
  await submit(made);
  await publish(made, ({ series }) => {
    series.s1.y[0] += 1;
  });
  const { showCorrection } = await approval();
  const again = async () => {
    await showCorrection(shown(), await caseOf(made));
    await page.press("Nochmals rechnen");
  };
  await again();
  await page.see("Eines von beiden ist falsch");
  await page.see("Diese Zahlen sind anders als vorher");
  await page.see("2025: 12,0 statt 13,0"); // die eine falsch abgelegte Zahl, mit altem und neuem Wert
  await page.press("Berichtigen");
  await page.see("Bitte schreiben Sie, warum die abgelegte Zahl falsch ist.");
  await page.fill("Warum ist die abgelegte Zahl falsch?", "Falsch gerechnet.");
  await page.press("Berichtigen");
  await page.says("Berichtigt.");
  const { corrected_at: when, result } = await publicOf(made);
  const { computeValues } = await import(`${J}grafiken/stand.js`);
  assert.ok(when);
  assert.deepEqual(result.series, (await computeValues(CHART)).series);
  await again();
  await page.see("Es kommen dieselben Zahlen heraus wie abgelegt.");
  await page.see("Jede Zahl ist gleich wie vorher.");
});

test("Der Vergleich nennt jede andere Zahl und sonst keine", () => {
  const values = (y, more = {}) => ({ series: { s1: { x: [2025, 2026, 2027], y, label: "Fonds", unit: "Monate", decimals: 1, ...more } } });
  const years = (one, other) => numberChanges(one, other).map(({ key, years: found }) => [key, ...found.map(({ x }) => x)]);
  assert.deepEqual(years(values([1, 2, null]), values([1, 2, null], { sources: ["Neu."], as_of: "1.1.2027" })), []);
  assert.deepEqual(years(values([1, 2, null]), values([1, 2 + 1e-12, null])), [], "Rundung im Rechner ist kein Unterschied");
  assert.deepEqual(years(values([1, 2, null]), values([1, 2.001, 0])), [["s1", 2026, 2027]]);
  assert.deepEqual(years(values([1, 2, 3]), values([1, 2, 3], { unit: "Jahre" })), [["s1"]]);
  assert.deepEqual(years({ series: {} }, values([1, 2, 3])), [["s1"]]);
});

test("Zwei Fassungen: Verglichen wird, was eine Reihe misst, gleich wie sie heisst und wo sie steht", async () => {
  await openPage("verwaltung", { who: "beispiel-team", files: FILES });
  const { numberTable, valuesFor } = await import(`${J}grafiken/pruefung.js`);
  const one = (id, ref, label, scenario = "base") => ({ id, ref, label, setting: { scenario, values: {} } });
  const chart = (...series) => ({ ...FUND, series });
  const deck = (...slides) => ({ format: 1, slides });
  const big = (x) => ({ id: "f9", layout: "number", title: "Zahl", number: { series: one("r1", "lauf:fund", ""), x } });
  const told = async (kind, before, after) =>
    numberTable(raw, { kind, content: after }, await valuesFor(before), await valuesFor(after), before).textContent.includes("pruefen.andere_reihe");
  const base = chart(one("r1", "lauf:fund", "Alt"));
  assert.equal(await told("chart", base, chart(one("r5", "lauf:fund", "Neu"))), false, "nur der Name ist anders");
  assert.equal(await told("chart", base, chart(one("r1", "lauf:fund", "Alt", "low"))), true, "dieselbe Kennung, andere Einstellung");
  assert.equal(await told("chart", base, { ...base, index_year: 2030 }), true, "neu als Index");
  const slide = (content) => ({ id: "f1", layout: "chart", title: "Fonds", chart: content });
  const both = (a, b) => ({ id: "f1", layout: "two_charts", title: "Fonds", charts: [a, b] });
  const [fact, other] = ["fakt:menschen", "fakt:kuchen"];
  assert.equal(await told("deck", deck(slide(base)), deck(slide(chart(one("r1", "lauf:fund", "Neu"))))), false);
  assert.equal(await told("deck", deck(both(base, fact)), deck(both(base, fact))), false);
  assert.equal(await told("deck", deck(both(base, fact)), deck(both(base, other))), true);
  assert.equal(await told("deck", deck(big(2030)), deck(big(2030))), false);
  assert.equal(await told("deck", deck(big(2030)), deck(big(2040))), true);
});

test("Eine zweite Fassung: Was sich seit der ersten geändert hat, steht Wort für Wort da, und bei den Zahlen auch", async () => {
  const page = await openPage("verwaltung", { who: "beispiel-team", fresh: true, files: FILES });
  const made = await make("chart");
  await submit(made);
  // Das alte Ergebnis hatte im Jahr 2028 eine andere Zahl. Das fällt auf, obwohl die Reihe jetzt anders heisst
  await publish(made, ({ series }) => {
    series.s1.y[3] += 1;
  });
  be(PERSON);
  const { revision } = await call("GET", `/documents/${made.id}`);
  const draft = {
    ...CHART,
    opinion: "Das sind 9 Milliarden zu wenig.",
    x: { from: 2025, to: 2050 },
    series: [{ ...CHART.series[0], label: "Mein Name" }],
  };
  await call("PUT", `/documents/${made.id}`, { title: "Reicht das Geld noch?", draft, revision });
  await submit(made, { change_note: "Anderer Zeitraum." });
  const item = await caseOf(made, 2);
  const { showApproval } = await approval();
  await showApproval(shown(), item);
  await page.see("Neu gegenüber Fassung 1");
  assert.deepEqual(
    [...document.querySelectorAll("main del, main ins")].map((node) => node.textContent.trim()),
    ["Geld?", "Geld noch?", "Mein Name", "7", "9"],
  );
  await page.see("Deutung");
  await page.see("Reihen, Zeitraum, Form oder Marken");
  await page.see("2028: 10,6 statt 11,6");
});

test("Einreichen: Bei Grafik und Vortrag steht nirgends «Vorschlag», und die Links führen an den richtigen Ort", async () => {
  const [own, consent] = [textsOf("werkstatt"), textsOf("konten")["einwilligung.publish"]];
  for (const [kind, path] of [
    ["chart", "/grafik"],
    ["deck", "/folien"],
  ]) {
    const page = await openPage("veroeffentlichen", { who: PERSON, files: FILES });
    const item = await make(kind);
    const { showShare, showSubmit } = await import(`${J}vorschlaege/einreichen.js`);
    const place = shown();
    const [share, form] = [place.appendChild(document.createElement("div")), place.appendChild(document.createElement("div"))];
    await Promise.all([showShare(share, item), showSubmit(form, item)]);
    await page.see(own["absenden.seite"]);
    const said = place.textContent.replace(consent, "");
    assert.ok(!/Vorschlag|Arbeitsplatz|Regler|Massnahme/.test(said), /.{0,40}(?:Vorschlag|Arbeitsplatz|Regler|Massnahme).{0,20}/.exec(said)?.[0]);
    await page.fill("Zusammenfassung in ein oder zwei Sätzen", "Kurz gesagt.");
    await page.fill(consent, true);
    await page.fill(own["absenden.lizenz"], true);
    await page.press("Einreichen");
    await page.see("Fassung 1 wartet auf das Team.");
    const { state } = (await call("GET", `/documents/${item.id}`)).editions[0];
    assert.equal(state, "waiting");
    // Nach der Freigabe führt «ansehen» zur Seite der Grafik und nicht zu einem Vorschlag
    await publish(item);
    be(PERSON);
    await showSubmit(form, item);
    await until(() => form.querySelector(`a[href="${path}/${item.code}/1"]`), "Der Link zur Fassung fehlt");
    assert.ok(form.querySelector('a[href^="/vorschlag"], a[href^="/arbeitsplatz"]') === null);
  }
});

test("Einspruch: Der Knopf steht nur, solange es geht, schliesst das Fenster darum herum und nennt die richtige Art", async (t) => {
  const received = [];
  const real = HANDLERS.createTicket;
  t.mock.method(HANDLERS, "createTicket", (request) => {
    received.push(request.body);
    return real(request);
  });
  const { openDialog } = await import(`${J}bausteine.js`);
  const { showSubmit } = await import(`${J}vorschlaege/einreichen.js`);
  const LABEL = textsOf("konten")["einspruch.erheben"];
  for (const [kind, name] of [
    ["chart", "grafik"],
    ["deck", "folien"],
  ]) {
    const page = await openPage("verwaltung", { who: PERSON, files: FILES });
    const item = await make(kind);
    await submit(item);
    await caseOf(item);
    await call("POST", `/admin/editions/${item.code}/1`, { decision: "reject", rule: "respekt", reason: "Beispiel." });
    be(PERSON);
    const form = document.createElement("div");
    const dialog = openDialog("Teilen und veröffentlichen", form, { keep: true });
    await showSubmit(form, item);
    await until(() => form.textContent.includes("Einspruch ist bis"), "Die Frist fehlt");
    [...form.querySelectorAll("button")].find((node) => node.textContent === LABEL).click();
    await page.see("Warum sind Sie nicht einverstanden?");
    assert.equal(dialog.open, false, "Das Fenster «Hilfe» läge sonst dahinter");
    await page.fill("Warum sind Sie nicht einverstanden?", "Das ist kein Vorwurf.");
    await page.press("Senden");
    await until(() => received.length, "Nichts gesendet");
    assert.deepEqual([received.at(-1).kind, received.at(-1).subject], ["appeal", `${name}:${item.code}/1`]);
    received.length = 0;
  }
  const page = await openPage("verwaltung", { who: PERSON, files: FILES });
  const item = await make("chart");
  await submit(item);
  await caseOf(item);
  await call("POST", `/admin/editions/${item.code}/1`, { decision: "reject", rule: "respekt", reason: "Beispiel." });
  be(PERSON);
  const read = HANDLERS.getDocument;
  for (const until of ["2020-01-01T00:00:00.000Z", null]) {
    t.mock.method(HANDLERS, "getDocument", (request) => {
      const doc = structuredClone(read(request));
      for (const edition of doc.editions) edition.can_object_until = until;
      return doc;
    });
    const form = shown();
    await showSubmit(form, item);
    await page.see("Grund: Beispiel.");
    assert.ok(!form.textContent.includes("Einspruch"), "Die Frist ist vorbei, oder es gibt noch keinen Entscheid");
  }
});

test("Meldet jemand eine veröffentlichte Grafik oder einen Vortrag, nennt die Stelle die richtige Art", async (t) => {
  const received = [];
  const real = HANDLERS.createTicket;
  t.mock.method(HANDLERS, "createTicket", (request) => {
    received.push(request.body.subject);
    return real(request);
  });
  for (const [kind, name] of [
    ["chart", "grafik"],
    ["deck", "folien"],
  ]) {
    await openPage("verwaltung", { who: PERSON, files: FILES });
    const item = await make(kind);
    await submit(item);
    await publish(item);
    be("");
    const page = await openPage("verwaltung", { files: FILES, keep: true });
    const { openPublished } = await import(`${J}grafiken/veroeffentlicht.js`);
    const { wordsFor } = await import(`${J}grafiken/werkbank.js`);
    const place = shown();
    place.before(document.createElement("h1"));
    await openPublished({ code: item.code, kind, edition: null }, { t: await wordsFor(kind), place });
    await page.press("Stimmt etwas nicht?");
    page.fieldOf("Gegen eine andere Regel").click();
    await page.fill("Was stimmt nicht?", "Zu hoch.");
    await page.press("Senden");
    await page.see("Danke, das hilft.");
    assert.equal(received.at(-1), `${name}:${item.code}/1`);
  }
});

test("Ohne Namen nach einem Widerruf: Nichts sieht aus wie von OpenAHV, und nirgends fehlt ein Wort", async () => {
  const NOBODY = "einer bestätigten Person";
  for (const [kind, foreign] of [
    ["chart", `Auswahl und Titel stammen von ${NOBODY}, nicht von OpenAHV`],
    ["deck", `Vortrag von ${NOBODY}, nicht von OpenAHV.`],
  ]) {
    await openPage("verwaltung", { who: PERSON, files: FILES });
    const item = await make(kind);
    await submit(item);
    await publish(item);
    be(PERSON);
    await call("DELETE", "/consents/publish");
    const { share_token: token } = await call("PUT", `/documents/${item.id}/share`, { on: true });
    const page = await openPage("teilen", { hash: `#${token}`, files: FILES, keep: true });
    await page.see(`${kind === "chart" ? "Grafik" : "Vortrag"} von ${NOBODY}, nicht von OpenAHV`);
    await until(() => document.querySelector(".gf-plot svg, .gd-pages svg"), "Das Bild fehlt");
    await page.see(foreign);
    const said = document.querySelector("main").textContent;
    assert.equal(/.{0,40}(?:\bvon\s*[,.]|in eigenem Namen|undefined).{0,20}/.exec(said)?.[0], undefined);
    page.hides("Interessenbindungen");
    if (kind === "chart") {
      await page.press("Vektorbild (SVG)");
      const text = await (await page.leaves()).text;
      assert.ok(text.includes(foreign), "Im Bild zum Mitnehmen steht nicht, dass es nicht von uns ist");
      assert.ok(!text.includes(">OpenAHV</"), "Im Bild steht unser Zeichen");
    } else {
      const pages = [...document.querySelectorAll(".gd-pages svg")];
      for (const one of pages) assert.ok(one.textContent.includes(foreign), "Einer Folie fehlt der Satz");
      const lines = [...pages[0].querySelectorAll("text")].map((node) => node.textContent.trim());
      assert.ok(!lines.includes(NOBODY), "Auf der Titelfolie steht das Satzstück allein");
    }
  }
});

test("Hinter dem geheimen Link stehen Grafik und Vortrag, ohne Notizen, und der Schlüssel steht in keinem Bild und in keiner Stelle", async (t) => {
  const received = [];
  const real = HANDLERS.createTicket;
  t.mock.method(HANDLERS, "createTicket", (request) => {
    received.push(request.body);
    return real(request);
  });
  for (const kind of ["chart", "deck"]) {
    await openPage("verwaltung", { who: PERSON, files: FILES });
    const item = await make(kind);
    const { share_token: token } = await call("PUT", `/documents/${item.id}/share`, { on: true });
    const page = await openPage("teilen", { hash: `#${token}`, files: FILES, keep: true });
    await page.see("Entwurf. Nur wer den Link hat, sieht ihn.");
    await page.see(PERSON_TITLE[kind]);
    await until(() => document.querySelector(".gf-plot svg, .gd-pages svg"), "Das Bild fehlt");
    assert.ok(!document.querySelector("main").innerHTML.includes(token), "Der Schlüssel steht auf der Seite");
    assert.ok(!document.querySelector("main").innerHTML.includes("GEHEIM"));
    await page.press("Stimmt etwas nicht?");
    page.fieldOf("Gegen eine andere Regel").click();
    await page.fill("Was stimmt nicht?", "Zu hoch.");
    await page.press("Senden");
    await page.see("Danke, das hilft.");
    const { share_token: sent, ...rest } = received.at(-1);
    assert.equal(sent ?? rest.context?.share_token, token, "Ohne den Schlüssel findet das Team den Entwurf nicht");
    if (rest.context) delete rest.context.share_token;
    assert.ok(!JSON.stringify(rest).includes(token), "Der Schlüssel steht in der Stelle");
    assert.ok(JSON.stringify(rest).includes(`entwurf:${item.code}`));
  }
});

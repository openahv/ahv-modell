// Eigene Grafiken: was der Server annimmt, was der Browser anbietet, und dass sich kein Bild so einstellen lässt, dass es täuscht.

import assert from "node:assert/strict";
import { before, test } from "node:test";
import { checkChart, checkDeck, MOST as SERVER_MOST, problemInChart, problemInDeck } from "../../src/grafiken/pruefen.js";
import { forOthers } from "../../src/grafiken/oeffentlich.js";
import { FORMS } from "../../src/rahmen/aufrufe.js";
import { problemsOf } from "../../src/rahmen/formen.js";
import { openPage } from "../hilfe/seite.js";
import { chart, FILES, FUND, setting } from "./zahlen.js";

const J = "../../../web/static/js/plattform/grafiken/";
const {
  axesOf,
  blockedBy,
  canStack,
  emptyChart,
  emptyDeck,
  flatSeries,
  LENGTH,
  MOST,
  newSlide,
  offersOf,
  turnedSeries,
  typedNumbers,
  typedOn,
  withoutNotes,
} = await import(`${J}regeln.js`);
const { MissingSeries, computeValues, present, resolve, resolveNumber, runOf, useKernel } = await import(`${J}stand.js`);
const { aroundOwn } = await import(`${J}rand.js`);
const { problemInChart: previewChart, problemInDeck: previewDeck } = await import(`${J}pruefen.js`);
const { chartFile } = await import(`${J}zeichnen.js`);
const { seriesOf } = await import(`${J}reihen.js`);
const { loadData } = await import("../../../web/static/js/plattform/daten.js");
const offers = offersOf(FILES["fakten/reihen"], { from: 2025, to: 2060 });
const LAYOUTS = ["title", "chart", "two_charts", "number", "text", "sources"];
const run = (ref, id = "r1", more = {}) => ({ id, ref: `lauf:${ref}`, setting: setting(), ...more });
const fact = (ref, id = "r1") => ({ id, ref: `fakt:${ref}` });
const deck = (...slides) => ({ format: 1, slides: slides.map((slide, index) => ({ id: `f${index + 1}`, title: "", ...slide })) });

before(() => openPage("grafik", { files: FILES })); // legt die Seite und die Dateien aus daten/ an

test("Server: nimmt an, was die Werkstatt anlegt", () => {
  assert.equal(problemInChart(emptyChart()), null);
  assert.equal(problemInDeck(emptyDeck()), null);
  assert.equal(problemInDeck({ format: 1, slides: LAYOUTS.map(newSlide) }), null);
  assert.equal(problemInChart(FUND), null);
  assert.equal(
    problemInChart(chart({ index_year: 2000, opinion: "Meine Sicht", statement: "2020 sind es {r1@2020}.", marks: [{ id: "p1", x: 2000 }] })),
    null,
  );
});

const WRONG = {
  "eine eigene Zahl": [chart({ series: [{ ...fact("menschen/alt"), values: [1, 2] }] }), "series.0.values"],
  "eine zweite Achse": [chart({ second_axis: true }), "second_axis"],
  "ein Beginn der Achse": [chart({ zoom: true }), "zoom"],
  "ein anderer Name für eine amtliche Reihe": [chart({ series: [{ ...fact("menschen/alt"), label: "Reiche" }] }), "series.0.label"],
  "eine Einstellung bei einer amtlichen Reihe": [chart({ series: [{ ...fact("menschen/alt"), setting: setting() }] }), "series.0.setting"],
  "ein Lauf ohne Einstellung": [chart({ series: [{ id: "r1", ref: "lauf:fund" }] }), "series.0.setting"],
  "ein erfundenes Szenario": [chart({ series: [run("fund", "r1", { setting: setting("best") })] }), "series.0.setting.scenario"],
  "eine Adresse statt eines Verweises": [chart({ series: [{ id: "r1", ref: "https://beispiel.test/x.json" }] }), "series.0.ref"],
  "ein Weg aus dem Ordner": [chart({ series: [{ id: "r1", ref: "fakt:../../konto/x" }] }), "series.0.ref"],
  "sieben Reihen": [chart({ series: Array.from({ length: 7 }, (_, index) => fact("menschen/alt", `r${index + 1}`)) }), "series"],
  "zweimal dieselbe Kennung": [chart({ series: [fact("menschen/alt"), fact("menschen/jung")] }), "series.1.id"],
  "das letzte Jahr vor dem ersten": [chart({ x: { from: 2020, to: 1990 } }), "x.to"],
  "gestapelt aus zwei Grafiken": [chart({ form: "stacked", series: [fact("kuchen/a"), fact("menschen/alt", "r2")] }), "form"],
  "gestapelt aus Läufen": [chart({ form: "stacked", series: [run("fund"), run("money", "r2")] }), "form"],
  "ein Index auf Balken": [chart({ form: "bar", index_year: 2000 }), "index_year"],
  "ein zu langer Satz": [chart({ statement: "x".repeat(241) }), "statement"],
};
for (const [name, [content, field]] of Object.entries(WRONG))
  test(`Server lehnt ab: ${name}`, () => {
    assert.equal(problemInChart(content), field);
    assert.throws(() => checkChart(content), { code: "invalid", field: `draft.${field}` });
    // Auf einer Folie gilt dasselbe, und die Antwort nennt die Folie.
    const slide = deck({ layout: "chart", chart: content });
    assert.throws(
      () => checkDeck(slide),
      ({ code, field: where }) => code === "invalid" && where.startsWith("draft.slides.0.chart"),
    ); // prettier-ignore
  });

test("Server: Folien mit Fehlern", () => {
  const many = Array.from({ length: 61 }, () => ({ layout: "text" }));
  assert.equal(problemInDeck(deck(...many)), "slides");
  assert.equal(problemInDeck({ format: 1, slides: [] }), "slides");
  assert.equal(
    problemInDeck({
      format: 1,
      slides: [
        { id: "f1", layout: "text" },
        { id: "f1", layout: "text" },
      ],
    }),
    "slides.1.id",
  ); // prettier-ignore
  assert.equal(problemInDeck(deck({ layout: "text", points: Array(8).fill("x") })), "slides.0.points");
  assert.equal(problemInDeck(deck({ layout: "video" })), "slides.0.layout");
  assert.equal(
    problemInDeck(deck({ layout: "number", number: { series: { id: "r1", ref: "lauf:fund" }, x: 2040 } })),
    "slides.0.number.series.setting",
  );
  // Jede Einstellung ist ein Lauf in jedem Browser, der die Folien öffnet. Dieselbe zählt nur einmal.
  const slides = (count, value) =>
    Array.from({ length: count }, (_, index) => ({
      layout: "chart",
      chart: chart({ series: [run("fund", "r1", { setting: setting("base", { a: value(index) }) })] }),
    })); // prettier-ignore
  assert.equal(problemInDeck(deck(...slides(13, (index) => index))), "slides.12");
  assert.equal(problemInDeck(deck(...slides(30, () => 1))), null);
});

test("Der nachgestellte Server prüft gleich", () => {
  const cases = [...Object.values(WRONG).map(([content]) => content), chart(), FUND, emptyChart(), {}];
  for (const content of cases) {
    assert.equal(previewChart(content, problemsOf, FORMS), problemInChart(content), JSON.stringify(content));
    const slides = deck({ layout: "chart", chart: content });
    assert.equal(previewDeck(slides, problemsOf, FORMS), problemInDeck(slides), JSON.stringify(slides));
  }
});

test("Browser und Server haben dieselben Grenzen", () => {
  assert.equal(MOST.runs, SERVER_MOST.runs);
  const long = (length) => "x".repeat(length);
  const fits = chart({ statement: long(LENGTH.statement), opinion: long(LENGTH.opinion), title: long(LENGTH.title) });
  fits.marks = Array.from({ length: MOST.marks }, (_, index) => ({ id: `p${index + 1}`, x: 2000, text: long(LENGTH.mark) }));
  fits.series = Array.from({ length: MOST.series }, (_, index) => run("fund", `r${index + 1}`, { label: long(LENGTH.label) }));
  assert.equal(problemInChart(fits), null);
  for (const [field, limit] of [
    ["statement", LENGTH.statement],
    ["opinion", LENGTH.opinion],
    ["title", LENGTH.title],
  ]) // prettier-ignore
    assert.equal(problemInChart({ ...fits, [field]: long(limit + 1) }), field);
  const slide = {
    layout: "text",
    title: long(LENGTH.title),
    text: long(LENGTH.text),
    notes: long(LENGTH.notes),
    source: long(LENGTH.source),
    points: Array(MOST.points).fill(long(LENGTH.point)),
  }; // prettier-ignore
  assert.equal(problemInDeck(deck(...Array(MOST.slides).fill(slide))), null);
  for (const field of ["title", "text", "notes", "source"])
    assert.equal(problemInDeck(deck({ ...slide, [field]: `${slide[field]}x` })), `slides.0.${field}`);
});

test("Zwei Einheiten kommen nie in ein Bild, ausser als Index", () => {
  const two = chart({ series: [fact("menschen/alt"), fact("satz/satz", "r2")] });
  assert.deepEqual(axesOf(two, offers), ["Millionen", "Prozent"]);
  assert.equal(blockedBy(two, offers), "axes");
  assert.equal(blockedBy({ ...two, index_year: 2000 }, offers), null);
  assert.equal(blockedBy({ ...two, index_year: 1940 }, offers), "index");
  assert.equal(blockedBy(emptyChart(), offers), "empty");
  assert.equal(canStack(chart({ series: [fact("kuchen/a"), fact("kuchen/b", "r2")] }), offers), true);
  assert.equal(canStack(chart({ series: [fact("menschen/alt"), fact("menschen/jung", "r2")] }), offers), false, "Teile eines Ganzen sind das nicht");
  assert.equal(blockedBy(chart({ form: "stacked", series: [fact("menschen/alt"), fact("menschen/jung", "r2")] }), offers), "stack");
});

test("Die Werte: Ausschnitt, Lücken, Stufen, Modell und Index", async () => {
  const plain = await resolve(chart({ x: { from: 1955, to: 1965 } }));
  assert.deepEqual(plain.values.series.s1.x, [1955, 1956, 1957, 1958, 1959, 1963, 1964, 1965], "Lücken bleiben Lücken");
  assert.equal(plain.whole.series.s1.x[0], 1950);
  assert.equal(plain.values.series.s1.label, "Menschen, alt");

  const steps = await resolve(chart({ series: [fact("satz/satz")] }));
  assert.equal(steps.content.form, "step", "Stufen bleiben Stufen");
  const beside = await resolve(chart({ x: { from: 1970, to: 2026 }, series: [fact("satz/satz"), fact("kuchen/a", "r2")] }));
  const { x, y } = beside.values.series.s1;
  assert.deepEqual(
    [y[x.indexOf(1974)], y[x.indexOf(1975)], y[x.indexOf(1976)], y[x.indexOf(2019)], y[x.indexOf(2020)], x.at(-1)],
    [4, 8.4, 8.4, 8.4, 8.7, 2026],
  );

  const fund = await resolve({ ...FUND, series: [run("fund"), run("fund", "r2", { setting: setting("low") })] });
  const money = await resolve({ ...FUND, series: [run("money")] });
  assert.equal(fund.values.series.s1.y[5], (100 - 5 * 4) * 0.12);
  assert.equal(fund.values.series.s2.y[5], (100 - 5 * 8) * 0.12);
  assert.equal(money.values.series.s1.y[0], null, "Was das Modell nicht sagt, ist keine Null");
  assert.deepEqual([fund.values.series.s1.short, fund.values.series.s2.short], ["Fonds, BFS Referenz", "Fonds, BFS tief"]);
  assert.equal(fund.values.series.s1.measured_to, 2025);

  const index = await resolve(chart({ index_year: 2000, series: [fact("menschen/alt"), fact("satz/satz", "r2")] }));
  for (const one of Object.values(index.values.series)) {
    assert.equal(one.y[one.x.indexOf(2000)], 100);
    assert.equal(one.unit, "");
  }
  assert.equal(index.values.series.s1.y.at(-1), (100 * 60) / 50);
  // 1950 ist die zweite Reihe null, davon gibt es kein Vielfaches.
  const reason = async (content) => {
    try {
      await resolve(content);
      return "geht";
    } catch (error) {
      assert.ok(error instanceof MissingSeries, String(error));
      return error.reason;
    }
  };
  assert.equal(await reason(chart({ index_year: 1950, x: { from: 1950, to: 2020 }, series: [fact("menschen/jung")] })), "base");
  assert.equal(await reason(chart({ index_year: 1961 })), "year", "1961 gibt es in dieser Reihe nicht");
  assert.equal(await reason(chart({ series: [fact("gibtesnicht/alt")] })), "gone");
  assert.equal(await reason(chart({ series: [fact("menschen/alt"), fact("satz/satz", "r2")] })), "blocked");
  await assert.rejects(resolve(chart({ series: [fact("menschen/niemand")] })), MissingSeries);
  await assert.rejects(resolve(chart({ series: [fact("gibtesnicht/alt")] })), MissingSeries);
  await assert.rejects(resolve(chart({ series: [run("erfunden")] })), MissingSeries);
});

test("Zahlen im Satz kommen aus den Reihen, und eine falsche Marke lässt nur den Satz weg", async () => {
  const good = await resolve(chart({ statement: "2020 sind es {r1@2020} Millionen, 1950 waren es {r1@1950}." }));
  assert.equal(good.content.statement, "2020 sind es 60,0\u00a0Millionen, 1950 waren es 100,0.");
  const bad = await resolve(chart({ statement: "1961 waren es {r1@1961}." }));
  assert.deepEqual([bad.content.statement, bad.isIncomplete, good.isIncomplete], ["", true, false]);
  assert.equal((await resolveNumber({ series: fact("menschen/alt"), x: 2020 })).value, 60);
  await assert.rejects(resolveNumber({ series: fact("menschen/alt"), x: 1961 }), MissingSeries);
});

test("Ein eigener Vorschlag rechnet mit dem Modell, je Einstellung einmal", async (t) => {
  const asked = [];
  useKernel(async () => ({
    async nebenbei(scenario, values) {
      asked.push([scenario, values]);
      if (values.kaputt) return { ok: false };
      return { ok: true, result: { yearly: { fund_ratio: FILES.laeufe.model.years.map(() => 50) } } };
    },
  }));
  t.after(() => useKernel(async () => assert.fail("kein Rechner")));
  const own = { setting: setting("low", { b: 1, a: 2 }), label: "mit meinem Vorschlag" };
  const drawn = await resolve({ ...FUND, series: [run("fund", "r1", own), run("fund", "r2", { setting: setting("low", { a: 2, b: 1 }) })] });
  assert.deepEqual(asked, [["low", { b: 1, a: 2 }]], "dieselbe Einstellung in anderer Reihenfolge rechnet nicht nochmals");
  assert.equal(drawn.values.series.s1.y[3], 6);
  assert.deepEqual(
    [drawn.values.series.s1.label, drawn.values.series.s2.short],
    ["Fonds in Monaten, mit meinem Vorschlag", "Fonds, eigene Einstellung"],
  );
  await assert.rejects(runOf(setting("base", { kaputt: 1 })), MissingSeries);
  asked.length = 0;
  await assert.rejects(runOf(setting("base", { kaputt: 1 })), MissingSeries);
  assert.equal(asked.length, 1, "Nach einem Fehler versucht es der nächste Aufruf nochmals");
});

test("Ein Beginn, der die Richtung dreht, steht im Bild", async () => {
  const about = { axis: "Millionen", author: "Beispielperson A", address: "openahv.test/grafik" };
  const late = chart({ x: { from: 1985, to: 2020 } });
  const turned = await resolve(late);
  assert.deepEqual(turnedSeries(turned.content, turned.whole), [0]);
  const { note, measure } = await aroundOwn(late, turned, about);
  assert.equal(note, "Menschen, alt: Von 1985 bis 2020 steigt der Wert, von 1950 bis 2020 sinkt er.");
  assert.equal(measure, "Gezeigt: Menschen, alt. Einheit: Millionen, 1985 bis 2020. Auswahl. Zahlen gibt es von 1950 bis 2020.");
  const all = chart({ x: { from: 1950, to: 2020 } });
  const whole = await resolve(all);
  assert.deepEqual(turnedSeries(whole.content, whole.whole), []);
  const calm = await aroundOwn(all, whole, about);
  assert.equal(calm.note, "");
  assert.ok(!calm.measure.includes("Auswahl"), "Wer alles zeigt, hat nichts ausgewählt");
});

test("Neben einer Rechnung steht, womit gerechnet ist", async () => {
  const content = { ...FUND, series: [run("fund"), run("fund", "r2", { label: "Bester Fall", setting: setting("high") })] };
  const around = await aroundOwn(content, await resolve(content), { axis: "Monate", author: "Beispielperson A", address: "x" });
  assert.equal(
    around.note,
    "Das Modell rechnet mit dem heutigen Recht. Fonds in Monaten, Bester Fall: gerechnet mit BFS hoch. Für die Jahre nach 2040 gibt es keine amtliche Rechnung.",
  );
  const near = { ...FUND, x: { from: 2025, to: 2040 } };
  assert.ok(!(await aroundOwn(near, await resolve(near), { axis: "Monate", author: "A", address: "x" })).note.includes("2040"));
});

test("Hinweise: kleine Reihen und selbst getippte Zahlen", async () => {
  const two = await resolve(chart({ series: [fact("menschen/alt"), fact("menschen/jung", "r2")] }));
  assert.deepEqual(flatSeries(two.content, two.whole), [1]);
  assert.deepEqual(typedNumbers("Seit 1990 sind es 3,5 Millionen, also {r1@2020} und 12’000 mehr als 2040."), ["3,5", "12’000"]);
  assert.deepEqual(typedNumbers("Kein Wort zu viel {2@2040}"), []);
  assert.deepEqual(typedNumbers("Es fehlen {99 Milliarden} oder {12}."), ["99", "12"], "In Klammern steht es wörtlich im Bild");
  assert.deepEqual(typedNumbers(undefined), []);
  assert.deepEqual(typedNumbers("Bern, 3.12.2026 und 25. Januar 2027: Was kostet die 13. Altersrente?"), [], "Ein Tag und ein Name sind keine Zahl");
  assert.deepEqual(typedNumbers("Es sind 1.5. Dann 13. Danach 2.5 Prozent."), ["1.5", "13", "2.5"]);
});

test("Getippte Zahlen auf einer Folie: überall dort, wo sie jemand liest, und nur dort", () => {
  const spare = { chart: { ...FUND, title: "Rest 77" }, points: ["Rest 77"] }; // von einer früheren Vorlage liegen geblieben
  assert.deepEqual(
    typedOn({ layout: "title", title: "", ...spare }, "Es fehlen 40 Milliarden"),
    ["40"],
    "Der Titel des Vortrags steht auf der Titelfolie",
  );
  assert.deepEqual(typedOn({ layout: "title", title: "Anfang", ...spare }, "Es fehlen 40 Milliarden"), []);
  assert.deepEqual(typedOn({ layout: "sources", title: "40 Belege", text: "Rest 77" }), ["40"]);
  assert.deepEqual(typedOn({ layout: "chart", chart: "fakt:menschen", title: "", text: "" }), [], "Ein Titel von uns ist geprüft");
  const own = { ...FUND, title: "Mit 5 Milliarden", statement: "Es sind {r1@2040}, also 5 oder 6.", marks: [{ id: "p1", x: 2040, text: "7" }] };
  assert.deepEqual(typedOn({ layout: "chart", chart: own }), ["5", "6", "7"]);
  assert.deepEqual(typedOn({ layout: "chart", chart: own, title: "Titel", text: "Satz" }), ["7"], "Was die Folie ersetzt, liest niemand");
  const named = (label) => ({
    layout: "number",
    number: { series: run("fund", "r1", { label, setting: setting("base", { alter: 66, satz: 8.7 }) }), x: 2040 },
  });
  assert.deepEqual(typedOn(named("Rentenalter 66 und 8,7 Prozent")), [], "Damit rechnet das Modell");
  assert.deepEqual(typedOn(named("spart 5 Milliarden")), ["5"]);
});

// Zwanzig Einstellungen, mit denen jemand eine Achse abschneiden möchte. Im Bild steht immer eine Null an der Achse, und Jahre haben gleiche Abstände.
const TRICKS = [
  ...[1950, 1985, 2000, 2015, 2019].map((from) => chart({ x: { from, to: 2020 } })),
  ...[1985, 2010, 2019].map((from) => chart({ form: "bar", x: { from, to: 2020 } })),
  ...[2000, 2012].map((from) =>
    chart({ form: "stacked", x: { from, to: 2020 }, series: [fact("kuchen/a"), fact("kuchen/b", "r2"), fact("kuchen/c", "r3")] }),
  ),
  chart({ form: "stacked", x: { from: 2005, to: 2020 }, series: [fact("kuchen/a"), fact("kuchen/b", "r2")] }),
  chart({ index_year: 2000 }),
  chart({ index_year: 2019, x: { from: 2018, to: 2020 } }),
  chart({ index_year: 1990, series: [fact("menschen/alt"), fact("satz/satz", "r2")] }),
  chart({ series: [fact("satz/satz")], x: { from: 2010, to: 2026 } }),
  chart({ series: [fact("satz/satz"), fact("kuchen/a", "r2")], x: { from: 2015, to: 2020 } }),
  chart({ series: [fact("aussicht/kommt")], x: { from: 2024, to: 2030 } }),
  FUND,
  { ...FUND, x: { from: 2025, to: 2030 } },
  { ...FUND, form: "bar", series: [run("money")] },
];
test("Zwanzig Einstellungen: keine Achse lässt sich abschneiden", async () => {
  assert.equal(TRICKS.length, 20);
  for (const [index, content] of TRICKS.entries()) {
    assert.equal(problemInChart(content), null, `${index}`);
    assert.equal(blockedBy(content, offers), null, `${index}`);
    const resolved = await resolve(content);
    const around = await aroundOwn(content, resolved, {
      axis: axesOf(content, offers)[0],
      author: "Beispielperson A",
      address: "openahv.test/grafik",
    });
    const picture = await (await chartFile({ ...resolved.content, title: "Titel" }, resolved.values, "svg", around)).text();
    assert.match(picture, />0(?:\u00a0%)?<\/text>/, `Bild ${index}: Die Null fehlt an der Achse`);
    // Was die Seite selbst dazuschreibt, steht in jedem Bild.
    for (const words of ["Beispielperson A, nicht von OpenAHV", "Gezeigt", "Quelle", "openahv.test/grafik", "Deutung von Beispielperson A"])
      assert.ok(picture.includes(words), `Bild ${index}: ${words}`);
  }
});

test("Eine veröffentlichte Fassung behält ihre Zahlen", async (t) => {
  const content = chart({ statement: "2020 sind es {r1@2020}." });
  const stored = structuredClone(await computeValues(content));
  assert.deepEqual(Object.keys(stored).sort(), ["computed_at", "model", "series"]);
  assert.equal(stored.series.s1.x[0], 1950, "Alle Jahre, sonst liesse sich später nicht sagen, ob der Beginn die Richtung dreht");
  const { s1 } = (await loadData("fakten/menschen")).values.series; // die Seite behält, was sie einmal geladen hat
  const before = s1.y;
  s1.y = before.map((value) => value * 2);
  t.after(() => {
    s1.y = before;
  });
  assert.equal((await resolve(content)).content.statement, "2020 sind es 120,0.");
  assert.equal(present(content, stored).content.statement, "2020 sind es 60,0.");
  assert.throws(() => present({ ...content, series: [fact("menschen/alt"), fact("menschen/jung", "r2")] }, stored), MissingSeries);
});

test("Bei Folien hat jede Reihe die Kennung ihrer Folie, eine grosse Zahl ein einziges Jahr", async () => {
  const content = deck(
    { layout: "chart", chart: "fakt:kuchen" },
    { layout: "two_charts", charts: [FUND, "fakt:menschen"] },
    { layout: "number", number: { series: fact("menschen/alt"), x: 2020 } },
    { layout: "chart", chart: null },
    { layout: "text", text: "Text", chart: FUND },
  );
  const { series } = await computeValues(content);
  assert.deepEqual(Object.keys(series), ["f1.s1", "f1.s2", "f1.s3", "f2.a.s1", "f2.b.s1", "f2.b.s2", "f3.s1"]);
  assert.deepEqual([series["f3.s1"].x, series["f3.s1"].y], [[2020], [60]]);
});

test("Notizen und liegen Gebliebenes sieht nie jemand anderes", () => {
  const secret = "GEHEIM";
  const content = deck(
    ...LAYOUTS.map((layout) => ({
      layout,
      title: "Titel",
      notes: secret,
      text: "Text",
      source: "Quelle",
      points: ["Punkt"],
      chart: { ...FUND, title: "Rest" },
      charts: [null, null],
      number: { series: run("fund"), x: 2040 },
    })),
  ); // prettier-ignore
  assert.equal(problemInDeck(content), null);
  const shown = forOthers("deck", content);
  assert.deepEqual(shown, withoutNotes(content), "Server und Browser lassen dasselbe weg");
  assert.ok(!JSON.stringify(shown).includes(secret));
  assert.deepEqual(
    shown.slides.map((slide) => Object.keys(slide).slice(3)),
    [["text", "source"], ["text", "source", "chart"], ["source", "charts"], ["text", "source", "number"], ["text", "source", "points"], ["source"]],
  ); // prettier-ignore
  assert.equal(problemInDeck(shown), null);
  assert.equal(content.slides[0].notes, secret, "Der Entwurf bleibt, wie er ist");
  assert.equal(forOthers("chart", FUND), FUND);
});

test("Eine Marke im Satz bleibt bei ihrer Reihe, auch wenn jemand umordnet oder entfernt", async () => {
  const [old, young] = [fact("menschen/alt", "r10"), fact("menschen/jung", "r20")];
  const statement = "2020: {r10@2020}";
  for (const series of [[old, young], [young, old], [old]]) // prettier-ignore
    assert.equal((await resolve(chart({ statement, series }))).content.statement, "2020: 60,0");
  const gone = await resolve(chart({ statement, series: [young] }));
  assert.deepEqual([gone.content.statement, gone.isIncomplete], ["", true], "Lieber kein Satz als die Zahl einer anderen Reihe");
  const byPlace = await resolve(chart({ statement: "2020: {1@2020}", series: [young] }));
  assert.deepEqual([byPlace.content.statement, byPlace.isIncomplete], ["", true], "Eine Marke nach dem Platz gibt es nicht");
});

test("Eine Grafik, die es so nicht geben darf, lässt sich nicht freigeben", async () => {
  const two = chart({ series: [fact("menschen/alt"), fact("satz/satz", "r2")] });
  await assert.rejects(computeValues(two), ({ reason }) => reason === "blocked");
  // In einem Vortrag fehlt nur diese Grafik.
  const { series } = await computeValues(deck({ layout: "chart", chart: two }, { layout: "chart", chart: chart() }));
  assert.deepEqual(Object.keys(series), ["f2.s1"]);
});

test("Ändert sich ein Satz mitten im Jahr, gilt der Wert am Jahresende, und die Seite sagt es", async () => {
  assert.equal((await resolveNumber({ series: fact("satz/satz"), x: 1975 })).value, 8.4);
  assert.equal((await resolveNumber({ series: fact("satz/satz"), x: 1974 })).value, 4);
  const content = chart({ x: { from: 1970, to: 2020 }, series: [fact("satz/satz"), fact("kuchen/a", "r2")] });
  const about = { axis: "Prozent", author: "A", address: "x" };
  assert.match((await aroundOwn(content, await resolve(content), about)).note, /gilt der Wert am Jahresende/);
  const alone = chart({ x: { from: 1970, to: 2020 }, series: [fact("satz/satz")] });
  assert.ok(!(await aroundOwn(alone, await resolve(alone), about)).note.includes("Jahresende"), "Als Stufe steht der Juli selbst da");
});

test("Eine Deutung in einer Grafik auf einer Folie geht nicht an andere", () => {
  const left = { ...FUND, opinion: "PRIVAT" };
  const content = deck({ layout: "chart", chart: left }, { layout: "two_charts", charts: [left, "fakt:menschen"] }, { layout: "chart", chart: null });
  const shown = forOthers("deck", content);
  assert.ok(!JSON.stringify(shown).includes("PRIVAT"));
  assert.deepEqual(shown, withoutNotes(content));
  assert.deepEqual([shown.slides[1].charts[1], shown.slides[2].chart], ["fakt:menschen", null]);
});

test("Bei Balken und Flächen steht im Bild, in welcher Reihenfolge sie stehen, und so sind sie gezeichnet", async () => {
  const about = { axis: "x", author: "A", address: "x" };
  // Wo die erste Form jeder Farbe beginnt, in der Reihenfolge der Reihen: die linke Kante eines Balkens, die obere einer Fläche.
  const drawn = async (content) => {
    const ready = await resolve(content);
    const around = await aroundOwn(content, ready, about);
    const svg = await (await chartFile(ready.content, ready.values, "svg", around)).text();
    const corners = seriesOf(ready.content, ready.values).map(({ colour }) => {
      const shape = [...svg.matchAll(/<(?:rect|path)[^>]*>/g)].map(([tag]) => tag).find((tag) => tag.includes(`fill="${colour}"`)) ?? "";
      const [, x, y] = /d="M([\d.]+),([\d.]+)/.exec(shape) ?? [null, / x="([\d.]+)"/.exec(shape)?.[1], / y="([\d.]+)"/.exec(shape)?.[1]];
      return { x: Number(x), y: Number(y) };
    });
    return { measure: around.measure, corners };
  };
  const pie = ["a", "b", "c"].map((name, index) => fact(`kuchen/${name}`, `r${index + 1}`));
  const stack = await drawn(chart({ form: "stacked", x: { from: 2000, to: 2020 }, series: pie }));
  assert.ok(stack.measure.startsWith("Gezeigt, von unten nach oben: Menschen, a · Menschen, b · Menschen, c."), stack.measure);
  assert.equal(stack.corners.length, 3);
  assert.ok(stack.corners[0].y > stack.corners[1].y && stack.corners[1].y > stack.corners[2].y, "Die erste Reihe liegt unten");
  const bars = await drawn(chart({ form: "bar", x: { from: 2018, to: 2020 }, series: pie }));
  assert.ok(bars.measure.startsWith("Gezeigt, je Jahr von links nach rechts: Menschen, a · "), bars.measure);
  assert.equal(bars.corners.length, 3);
  assert.ok(bars.corners[0].x < bars.corners[1].x && bars.corners[1].x < bars.corners[2].x, "Die erste Reihe steht links");
  const single = await drawn(chart({ form: "bar", x: { from: 2018, to: 2020 }, series: [pie[0]] }));
  assert.ok(single.measure.startsWith("Gezeigt: "), "Bei einer Reihe gibt es keine Reihenfolge");
});

test("Eine freigegebene Fassung enthält je Reihe nur, was in der Schnittstelle steht", async () => {
  const known = new Set(Object.keys(FORMS.ChartValues.properties.series.additionalProperties.properties));
  assert.ok(known.has("label") && known.size > 10);
  const contents = [
    chart({ x: { from: 1970, to: 2020 }, series: [fact("satz/satz"), fact("kuchen/a", "r2")] }),
    chart({ x: { from: 2010, to: 2060 }, series: [fact("aussicht/kommt")] }),
    { ...FUND, series: [run("fund"), run("fund", "r2", { setting: setting("low"), label: "Reform" })] },
  ];
  for (const content of contents)
    for (const [name, series] of Object.entries((await computeValues(content)).series))
      assert.deepEqual(
        Object.keys(series).filter((key) => !known.has(key)),
        [],
        name,
      );
});

test("Was niemand freigeben könnte, sagt die Werkstatt vor dem Einreichen", async () => {
  const { obstacle } = await import(`${J}teilen.js`);
  const said = (kind, content) => obstacle((key, values = {}) => [key, ...Object.values(values)].join(" "), { kind, content });
  assert.equal(await said("chart", chart()), null);
  assert.equal(await said("chart", emptyChart()), "weitergeben.unfertig");
  assert.equal(await said("chart", chart({ series: [fact("menschen/alt"), fact("satz/satz", "r2")] })), "weitergeben.unfertig");
  assert.equal(await said("chart", chart({ series: [fact("gibtesnicht/alt")] })), "weitergeben.fehlt");
  assert.equal(await said("deck", deck({ layout: "title" }, { layout: "chart", chart: chart() }, { layout: "text", points: [] })), null);
  const half = deck(
    { layout: "chart", chart: null },
    { layout: "two_charts", charts: ["fakt:menschen", emptyChart()] },
    { layout: "number", number: null },
  );
  assert.equal(await said("deck", half), "weitergeben.folien 1, 2, 3");
  assert.equal(await said("deck", deck({ layout: "number", number: { series: fact("menschen/alt"), x: 1961 } })), "weitergeben.fehlt");
  const long = { ...FUND, x: { from: 2025, to: 2060 }, series: Array.from({ length: 6 }, (_, index) => run("fund", `r${index + 1}`)) };
  const slides = Array.from({ length: 60 }, () => ({ layout: "two_charts", charts: [long, long] }));
  assert.equal(await said("deck", deck(...slides)), "weitergeben.zu_gross");
});

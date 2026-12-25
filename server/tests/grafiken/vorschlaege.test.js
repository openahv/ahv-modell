// Veröffentlichte Vorschläge auf Folien, der ganze Weg vom Vergleich bis zur Datei. Es antwortet der nachgestellte Server mit seinen Beispielen. Geprüft wird
// vor allem, dass niemand eine Zahl tippt, dass die Quelle dasteht und dass nichts bleibt, wenn ein Vorschlag nicht mehr öffentlich ist.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { problemInDeck } from "../../src/grafiken/pruefen.js";
import { openPage, until } from "../hilfe/seite.js";
import { load, run } from "./vortraege.js";
import { chart, FILES } from "./zahlen.js";

const J = "../../../web/static/js/plattform/";
const { HANDLERS, Refusal } = await import(`${J}attrappe.js`);
const { call } = await import(`${J}api.js`);
const { textsOf } = await import(`${J}texte.js`);
const { completed, computeValues, forgetProposals, resolveNumber } = await import(`${J}grafiken/stand.js`);
const { composeDeck, spokenText } = await import(`${J}grafiken/folienbau.js`);
const { offersOf } = await import(`${J}grafiken/regeln.js`);
const { addSlide, proposalSlide, wantedFrom } = await import(`${J}grafiken/uebernehmen.js`);
const { deckFile } = await import(`${J}grafiken/powerpoint.js`);
const { document } = globalThis;
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });

const WHO = "beispiel-g";
const [FIRST, SECOND] = ["K7M2QX/2", "R4TW8H/1"];
const TITLES = ["Die Kosten auf alle verteilen", "Länger arbeiten: 66, später 67"];
const ABOUT = { author: "Beispielperson G", address: "openahv.test/grafiken" };
const offers = offersOf(FILES["fakten/reihen"], { from: 2025, to: 2100 });
const stage = () => document.querySelector(".gd-stage svg")?.getAttribute("aria-label") ?? "";
const onStage = (text) => until(() => stage().includes(text), `Auf der Folie steht nie «${text}», sondern: ${stage().slice(0, 500)}`);
const open = (name, more = {}) => openPage(name, { who: WHO, files: FILES, ...more });
const deckWith = (...slides) => ({ format: 1, slides: slides.map((slide, index) => ({ ...slide, id: `f${index + 1}` })) });
const slideFor = async (...wanted) => proposalSlide(await textsOf("werkstatt"), wanted, offers);
const chartIn = (page) => page.boxes.find(({ kind }) => kind === "chart");
const fundOf = async (one, scenario = "base") => {
  const [code, edition] = one.split("/");
  return (await call("GET", `/public/documents/${code}?edition=${edition}`)).result.runs[scenario].yearly.fund_ratio;
};

/** Was der Server ab jetzt zu einer Fassung antwortet. `change` bekommt die echte Antwort. Pro Test nur einmal rufen. */
function answers(t, change) {
  const real = HANDLERS.getPublished;
  t.mock.method(HANDLERS, "getPublished", (request) => change(real(request)));
}
function watchSaves(t) {
  const saves = [];
  for (const name of ["createDocument", "saveDocument"]) {
    const real = HANDLERS[name];
    t.mock.method(HANDLERS, name, (request) => {
      saves.push(structuredClone(request.body));
      return real(request);
    });
  }
  return saves;
}

beforeEach(() => forgetProposals());

test("Drehbuch: zwei Vorschläge vergleichen, fünf Folien bauen, mitnehmen", async (t) => {
  const saves = watchSaves(t);
  const comparison = await open("vergleich", { hash: "#K7M2QX,R4TW8H" });
  await comparison.press("In einen Vortrag");
  const link = await comparison.leaves();
  assert.equal(link, `/folien#vorschlaege=${FIRST},${SECOND}`, "Mit gehen nur Kennung und Fassung");

  const page = await open("folien", { hash: link.slice("/folien".length) });
  for (const title of TITLES) await page.see(title);
  await page.press("Neuer Vortrag");
  await onStage("Wie lange reicht das Geld im AHV-Fonds?");
  const words = stage();
  const places = [
    "geltendes Recht",
    `«${TITLES[0]}» (Vorschlag K7M2QX von Beispielperson A)`,
    `«${TITLES[1]}» (Vorschlag R4TW8H von Beispielperson B)`,
  ].map((text) => words.indexOf(text));
  assert.ok(places[0] >= 0 && places[0] < places[1] && places[1] < places[2], `In der Reihenfolge des Vergleichs: ${places}\n${words}`);
  assert.match(
    words,
    /Beispielperson A, Vorschlag K7M2QX, Fassung 2 \(openahv\.test\/vorschlag\/K7M2QX\/2\), nicht von OpenAHV, gerechnet am \d+\.\d+\.\d{4} mit OpenAHV [\d.]+, Stand \w+\./,
  );
  assert.match(words, /Beispielperson B, Vorschlag R4TW8H, Fassung 1 \(openahv\.test\/vorschlag\/R4TW8H\/1\), nicht von OpenAHV/);
  assert.ok(!words.includes("Zahlen im Text ohne Quelle"));

  // Noch vier Folien: eine leere, eine mit getippter Zahl und eine mit allen Quellen. Die Titelfolie ist schon da
  await page.press("Neue Folie");
  await page.press("Text");
  await page.fill("Titel", "Es fehlen 13 Milliarden");
  await onStage("Zahlen im Text ohne Quelle: 13");
  await page.fill("Woher stammen diese Zahlen?", "Bundesrat, Botschaft 2030, Seite 7");
  await onStage("Quelle der Zahlen im Text, nach Angabe von Beispielperson G: Bundesrat, Botschaft 2030, Seite 7");
  assert.ok(!stage().includes("ohne Quelle"));
  await page.press("Neue Folie");
  await page.press("Eine Grafik");
  await page.press("Neue Folie");
  await page.press("Quellen");
  await onStage("Beispielperson B, Vorschlag R4TW8H");
  await onStage("Bundesrat, Botschaft 2030, Seite 7");
  await page.press("Für PowerPoint");
  await page.see("Diese Folien sind noch leer oder unvollständig: 1, 4.");
  await page.press("Schliessen");

  await until(() => saves.at(-1)?.draft.slides?.length === 5, "Es kommt nichts ins Konto", 15_000);
  const { draft } = saves.at(-1);
  assert.equal(problemInDeck(draft), null);
  const kept = JSON.stringify(draft);
  for (const foreign of [...TITLES, "Beispielperson", "fund_ratio"])
    assert.ok(!kept.includes(foreign), `Gespeichert ist nur ein Verweis, nicht «${foreign}»`);
  assert.deepEqual(
    draft.slides[1].chart.series.map(({ ref }) => ref),
    ["lauf:fund", `vorschlag:${FIRST}`, `vorschlag:${SECOND}`],
  );

  const pages = await composeDeck(draft, { ...ABOUT, title: "Zwei Wege" });
  const file = await deckFile(pages, { t: await textsOf("grafiken"), title: "Zwei Wege", author: ABOUT.author, load });
  const zip = await (await load()).JSZip.loadAsync(await file.arrayBuffer());
  const slide = async (number) =>
    (await zip.file(`ppt/slides/slide${number}.xml`).async("string")).replaceAll(/<[^>]+>/g, " ").replaceAll(/\s+/g, " ");
  assert.ok((await slide(1)).includes("Zwei Wege"), "Der Titel des Vortrags steht auf der Titelfolie");
  assert.ok((await slide(2)).includes("Vorschlag K7M2QX, Fassung 2 (openahv.test/vorschlag/K7M2QX/2), nicht von OpenAHV"), await slide(2));
  assert.ok((await slide(3)).includes("nach Angabe von Beispielperson G"));
});

test("Die Zahlen sind jene des Vorschlags, in Monaten, und jede Linie ist gleich gezeichnet", async () => {
  await open("folien");
  const [page] = await composeDeck(deckWith(await slideFor(FIRST, SECOND)), ABOUT);
  const { series } = chartIn(page).values;
  for (const [key, one] of [
    ["s2", FIRST],
    ["s3", SECOND],
  ]) {
    const wanted = await fundOf(one);
    assert.deepEqual(
      series[key].x,
      wanted.map((_, index) => 2025 + index),
    );
    assert.deepEqual(
      series[key].y,
      wanted.map((value) => value * 0.12),
    );
  }
  const same = ({ unit, decimals, kind, measured_to }) => ({ unit, decimals, kind, measured_to });
  assert.deepEqual(same(series.s2), same(series.s3));
  assert.deepEqual(same(series.s1), same(series.s2), "Auch das geltende Recht");
});

test("Beim Vorführen wechselt das Szenario für alle Linien zugleich", async () => {
  await open("folien");
  const content = deckWith(await slideFor(FIRST));
  const [before] = await composeDeck(content, ABOUT);
  assert.equal(before.scenario, "base");
  const [low] = await composeDeck(content, { ...ABOUT, scenarios: { f1: "low" } });
  const { series } = chartIn(low).values;
  assert.deepEqual(
    series.s2.y,
    (await fundOf(FIRST, "low")).map((value) => value * 0.12),
  );
  assert.match(series.s2.short, /BFS tief$/);
});

test("Zwei Vorschläge mit demselben Titel heissen auf der Folie verschieden, zwei namenlose Einstellungen auch", async (t) => {
  answers(t, (view) => ({ ...view, title: "Gleich" }));
  await open("folien");
  const [page] = await composeDeck(deckWith(await slideFor(FIRST, SECOND)), ABOUT);
  const { s2, s3 } = chartIn(page).values.series;
  assert.deepEqual([s2.short, s3.short], [`«Gleich» (${FIRST})`, `«Gleich» (${SECOND})`]);
  const own = [run("fund", "r1", "low"), run("fund", "r2", "low")];
  const [other] = await composeDeck(deckWith({ layout: "chart", chart: chart({ x: { from: 2025, to: 2050 }, series: own }) }), ABOUT);
  const names = Object.values(chartIn(other).values.series).map(({ short }) => short);
  assert.equal(new Set(names).size, 2, names.join(" | "));
});

test("Spricht die Person für eine Organisation, steht es in der Quelle", async (t) => {
  answers(t, (view) => ({ ...view, author: { ...view.author, speaks_for: "Beispielverband" } }));
  await open("folien");
  const text = spokenText((await composeDeck(deckWith(await slideFor(FIRST)), ABOUT))[0], await textsOf("grafiken"));
  assert.ok(text.includes("Beispielperson A (für Beispielverband), Vorschlag K7M2QX, Fassung 2"), text);
});

test("Ein langer Titel ist nur neben der Linie gekürzt", async (t) => {
  const title = `Ein Titel, der ${"immer noch weiter ".repeat(6)}geht`;
  answers(t, (view) => ({ ...view, title }));
  await open("folien");
  const [page] = await composeDeck(deckWith(await slideFor(FIRST)), ABOUT);
  assert.match(chartIn(page).values.series.s2.short, /^«Ein Titel, der .{10,30} …»$/);
  assert.ok(spokenText(page, await textsOf("grafiken")).includes(title));
});

for (const name of ["verborgen", "gelöscht"])
  test(`Ist ein Vorschlag ${name}, steht auf keiner Folie mehr etwas davon, auch nicht im veröffentlichten Vortrag`, async (t) => {
    let isGone = false;
    answers(t, (view) => {
      if (!isGone || view.code !== "K7M2QX") return view;
      if (name === "gelöscht") throw new Refusal("gone");
      return { code: view.code, kind: view.kind, state: "hidden", state_since: null, rule: null };
    });
    await open("folien");
    const number = { layout: "number", number: { series: { id: "r1", ref: `vorschlag:${FIRST}` }, x: 2050 } };
    const content = deckWith(await slideFor(FIRST, SECOND), await slideFor(SECOND), number);
    const stored = structuredClone(await computeValues(content));
    const kept = JSON.stringify(stored);
    assert.deepEqual(Object.keys(stored.series), ["f1.s1", "f2.s1"], "Abgelegt sind nur unsere eigenen Zahlen");
    for (const foreign of [...TITLES, "Beispielperson", "K7M2QX", "R4TW8H"]) assert.ok(!kept.includes(foreign), foreign);
    const words = await textsOf("grafiken");
    for (const page of await composeDeck(content, { ...ABOUT, stored })) assert.equal(page.isIncomplete, false);

    isGone = true;
    forgetProposals(); // als öffnete jemand die Seite neu
    for (const about of [ABOUT, { ...ABOUT, stored }]) {
      const pages = await composeDeck(content, about);
      const [first, second, third] = pages.map((page) => spokenText(page, words));
      for (const text of [first, third]) {
        assert.ok(text.includes("Ein Vorschlag auf dieser Folie ist nicht mehr öffentlich."), text);
        for (const foreign of [TITLES[0], "Beispielperson A", "K7M2QX", TITLES[1]]) assert.ok(!text.includes(foreign), `${foreign}: ${text}`);
      }
      assert.ok(second.includes(TITLES[1]), "Andere Folien bleiben");
      assert.deepEqual(
        pages.map(({ isIncomplete }) => isIncomplete),
        [true, false, true],
      );
    }
    await assert.rejects(computeValues(content), { reason: "proposal" }, "So gibt das Team nichts frei");
    const page = await open("folien", { hash: `#vorschlaege=${FIRST},${SECOND}` });
    await page.see("Der Vorschlag K7M2QX ist nicht mehr öffentlich.");
    page.hides("Neuer Vortrag");
    page.hides(TITLES[0]);
  });

test("Verschwindet ein Vorschlag, während der Vortrag offen ist, geht er nicht mehr in die Datei", async (t) => {
  let isGone = false;
  answers(t, (view) => (isGone ? { code: view.code, kind: view.kind, state: "hidden", state_since: null, rule: null } : view));
  const page = await open("folien", { hash: `#vorschlaege=${FIRST}` });
  await page.press("Neuer Vortrag");
  await onStage(TITLES[0]);
  isGone = true;
  await page.press("Für PowerPoint");
  await page.see("Diese Folien sind noch leer oder unvollständig: 1, 2.");
});

test("Hat der Vortrag schon zu viele verschiedene Vorschläge, kommt keiner mehr dazu, und die Seite sagt es", async () => {
  const page = await open("folien");
  const words = await textsOf("werkstatt");
  const five = (start) => Array.from({ length: 5 }, (_, index) => `K7M2QX/${start + index}`);
  const content = deckWith(await slideFor(...five(1)), await slideFor(...five(6)));
  const draft = { content, change: (work) => work({ draft: content }) };
  assert.equal(problemInDeck(content), null);
  assert.equal(addSlide(words, draft, await slideFor("R4TW8H/1", "R4TW8H/2")), null);
  await page.says("höchstens 12 verschiedene Vorschläge");
  assert.equal(content.slides.length, 2);
  const fits = { ...(await slideFor("R4TW8H/1")), id: "f3" };
  assert.equal(addSlide(words, draft, fits), "f3");
  assert.equal(problemInDeck(content), null);
});

test("Zurückgezogen, berichtigt oder überholt: Die Zahlen bleiben, und es steht daneben", async (t) => {
  answers(t, (view) => ({
    ...view,
    state: "withdrawn",
    state_since: "2027-05-04T09:00:00.000Z",
    newest: 3,
    corrected_at: "2027-04-01T09:00:00.000Z",
  }));
  await open("folien");
  const [page] = await composeDeck(deckWith(await slideFor(FIRST)), ABOUT);
  const text = spokenText(page, await textsOf("grafiken"));
  for (const words of [
    "K7M2QX ist seit 4.5.2027 zurückgezogen.",
    "Zahlen von K7M2QX berichtigt am 1.4.2027.",
    "Von K7M2QX gibt es die neuere Fassung 3.",
    TITLES[0],
  ])
    assert.ok(text.includes(words), `«${words}» fehlt: ${text}`);
});

test("Ein Vortrag zeigt die Zahlen, die der Vorschlag bei seiner Freigabe hatte", async (t) => {
  const changed = (result, time) => {
    const copy = structuredClone(result);
    copy.computed_at = time;
    copy.runs.base.yearly.fund_ratio = copy.runs.base.yearly.fund_ratio.map(() => 100);
    return copy;
  };
  answers(t, (view) => ({ ...view, result_now: view.result && changed(view.result, "2028-01-01T00:00:00.000Z"), same_with: null }));
  await open("folien");
  const { chart: content } = await slideFor(FIRST);
  const stored = { model: { version: "9.9.9" }, computed_at: "2027-06-01T00:00:00.000Z", series: {} };
  const y = async (about) => (await completed(content, about)).series.s2.y;
  assert.notEqual((await y(stored))[10], 12, "Neuere Zahlen kamen erst nach dem Vortrag");
  assert.equal((await y({ ...stored, computed_at: "2028-02-01T00:00:00.000Z" }))[10], 12);
  const { value } = await resolveNumber({ series: { id: "r1", ref: `vorschlag:${FIRST}` }, x: 2050 });
  assert.equal(value, 12, "Im Entwurf gelten die Zahlen von heute, wie im Vergleich");
});

test("Ist ein Vorschlag mit einem anderen Stand des Modells gerechnet als die Linie daneben, steht es auf der Folie", async (t) => {
  let same = null;
  answers(t, (view) => ({ ...view, same_with: same }));
  await open("folien");
  const words = await textsOf("grafiken");
  const content = deckWith(await slideFor(FIRST));
  const law = (await computeValues(content)).series;
  const said = async (stored = null) => {
    forgetProposals();
    return spokenText((await composeDeck(content, { ...ABOUT, stored }))[0], words).includes(
      "K7M2QX ist mit einem anderen Stand des Modells gerechnet.",
    );
  };
  assert.equal(await said(), true);
  same = FILES["plattform/modell"]; // Das heutige Modell ergibt dieselben Zahlen
  assert.equal(await said(), false);
  const today = { model: FILES["plattform/modell-grafiken"], series: law, computed_at: "2027-06-01T00:00:00.000Z" };
  assert.equal(await said(today), false);
  same = null;
  assert.equal(await said(today), true);
  assert.equal(await said({ ...today, model: { ...today.model, fingerprint: "d".repeat(64), commit: "d".repeat(40) } }), true);
});

test("Fünf Vorschläge mit den längsten Titeln haben Platz, nichts liegt übereinander", async (t) => {
  answers(t, (view) => ({ ...view, title: `${"Ein sehr langer Titel ".repeat(8)}${view.code}`.slice(-160), state: "withdrawn", newest: 9 }));
  await open("folien");
  const wanted = [FIRST, SECOND, "N9CF3P/1", "H6XV2D/1", "T3JQ7M/1"];
  const [page] = await composeDeck(deckWith(await slideFor(...wanted)), ABOUT);
  const box = chartIn(page);
  assert.ok(box.height > 250, `Für die Grafik bleiben ${box.height}`);
  assert.equal(Object.keys(box.values.series).length, 6);
  assert.equal(new Set(Object.values(box.values.series).map(({ short }) => short)).size, 6, "Auch gekürzt heissen alle verschieden");
  const lined = page.boxes.filter(({ isRight }) => !isRight).sort((a, b) => a.y - b.y);
  for (const [index, one] of lined.entries())
    assert.ok(one.y + (one.height ?? 0) <= (lined[index + 1]?.y ?? 720) + 1, `${index}: ${one.kind} ${one.y} ${one.height}`);
});

test("Ohne Leitung gilt kein Vorschlag als verborgen", async (t) => {
  answers(t, () => {
    throw new Refusal("offline");
  });
  await open("folien");
  await assert.rejects(composeDeck(deckWith(await slideFor(FIRST)), ABOUT), { code: "offline" });
});

test("In einen vorhandenen Vortrag: Die Folie kommt ans Ende, und beim Neuladen kommt keine zweite", async () => {
  await open("folien");
  const id = "a".repeat(30);
  const draft = { format: 1, slides: [{ id: "f1", layout: "title", title: "Schon da" }] };
  await call("POST", "/documents", { id, kind: "deck", title: "Mein Vortrag", draft });
  const page = await open("folien", { keep: true, hash: `#vorschlaege=${SECOND}` });
  await page.press("Mein Vortrag");
  await onStage(TITLES[1]);
  await page.says("Die Folie steht im Vortrag.");
  assert.equal(page.address(), `/folien#${id}`);
  const slides = [...document.querySelectorAll(".gd-slides li")];
  assert.equal(slides.length, 2);
  assert.equal(slides[0].dataset.slide, "f1");
});

test("Was die Adresse mitbringt, ist geprüft", () => {
  assert.deepEqual(wantedFrom("#vorschlaege=K7M2QX/2,k7m2qx/2,R4TW8H%2F1"), [FIRST, SECOND]);
  assert.deepEqual(wantedFrom("#vorschlaege=../../konto,K7M2QX,K7M2QX/0,<b>"), []);
  assert.deepEqual(wantedFrom("#neu"), []);
  const many = Array.from({ length: 9 }, (_, index) => `K7M2QX/${index + 1}`);
  assert.equal(wantedFrom(`#vorschlaege=${many.join(",")}`).length, 5, "Neben dem geltenden Recht haben fünf Platz");
});

test("Server: Ein Vorschlag ist ein Verweis ohne eigenen Namen und ohne Einstellung", async () => {
  await open("folien");
  const ok = await slideFor(FIRST);
  assert.equal(problemInDeck(deckWith(ok)), null);
  const withSeries = (more) => deckWith({ ...ok, chart: { ...ok.chart, series: [{ ...ok.chart.series[1], ...more }] } });
  assert.equal(problemInDeck(withSeries({ label: "Mein Name dafür" })), "slides.0.chart.series.0.label");
  assert.equal(problemInDeck(withSeries({ setting: { scenario: "base", values: {} } })), "slides.0.chart.series.0.setting");
  for (const ref of ["vorschlag:K7M2QX", "vorschlag:K7M2QX/0", "vorschlag:../x/1"])
    assert.equal(problemInDeck(withSeries({ ref })), "slides.0.chart");
  // Zwei Fassungen desselben Vorschlags, ohne das geltende Recht daneben: Auch sie sind zusammen kein Ganzes
  const twice = ["K7M2QX/1", FIRST].map((one, index) => ({ id: `r${index + 1}`, ref: `vorschlag:${one}` }));
  assert.equal(problemInDeck(deckWith({ ...ok, chart: { ...ok.chart, series: twice } })), null);
  assert.equal(problemInDeck(deckWith({ ...ok, chart: { ...ok.chart, series: twice, form: "stacked" } })), "slides.0.chart.form");
  const many = Array.from({ length: 13 }, (_, index) => ({
    ...ok,
    chart: { ...ok.chart, series: [{ id: "r1", ref: `vorschlag:K7M2QX/${index + 1}` }] },
  }));
  assert.equal(problemInDeck(deckWith(...many)), "slides.12", "Jeden Vorschlag holt der Browser einzeln, darum gibt es eine Grenze");
});

test("Ohne Konto steht da, was es braucht, ohne bestätigte Person auch", async (t) => {
  for (const [name, hash] of [
    ["folien", `#vorschlaege=${FIRST}`],
    ["grafik", ""],
  ]) {
    const page = await openPage(name, { files: FILES, hash });
    await page.see("Dafür braucht es ein Konto.");
    await page.see("auch für PowerPoint");
    assert.ok(document.querySelector('main a[href="/konto-erstellen"]') !== null);
    assert.equal(
      document.querySelector('main a[href^="/anmelden"]').getAttribute("href"),
      `/anmelden#weiter=${encodeURIComponent(`/${name}${hash}`)}`,
    );
  }
  const known = await open("folien");
  await known.see("Neuer Vortrag");
  known.hides("muss Ihre Person bestätigt sein");
  const { getSession } = HANDLERS;
  t.mock.method(HANDLERS, "getSession", (request) => {
    const answer = structuredClone(getSession(request));
    answer.member.can = ["save"];
    return answer;
  });
  const fresh = await open("folien");
  await fresh.see("Für einen geheimen Link und zum Veröffentlichen muss Ihre Person bestätigt sein.");
  await fresh.see("Neuer Vortrag");
});

test("Die Liste der eigenen Grafiken und Vorträge weist nicht auf sich selbst hin, das tut nur der Arbeitsplatz", async () => {
  for (const name of ["grafik", "folien"]) {
    await open(name);
    await until(() => document.querySelector("main a[href='#neu']"), `Die Liste auf /${name} erscheint nicht`);
    assert.equal(document.querySelectorAll('main a[href="/folien"]').length, 0, name);
  }
});

test("Der Weg vom Vergleich und vom Arbeitsplatz, beides erst ab Stufe 3", async () => {
  const talks = () => [...document.querySelectorAll('main a[href^="/folien"]')].map((node) => node.getAttribute("href"));
  for (const stage of [2, 3]) {
    const desk = await open("arbeitsplatz", { stage });
    await until(() => document.querySelector("main a[href='#neu']"), "Der Arbeitsplatz erscheint nicht");
    assert.deepEqual(talks(), stage === 3 ? ["/folien"] : []);
    desk.hides("undefined");
    const comparison = await open("vergleich", { stage, hash: "#K7M2QX,R4TW8H" });
    await comparison.see(TITLES[0]);
    assert.deepEqual(talks(), stage === 3 ? [`/folien#vorschlaege=${FIRST},${SECOND}`] : []);
  }
});

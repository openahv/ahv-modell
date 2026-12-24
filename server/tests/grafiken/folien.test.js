// Folien: zehn Testvorträge. Nichts ragt hinaus, nichts liegt übereinander, und in PowerPoint stehen dieselben Zahlen wie auf der Seite.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";
import vm from "node:vm";
import { problemInDeck } from "../../src/grafiken/pruefen.js";
import { openPage } from "../hilfe/seite.js";
import { chart, FILES, FUND, setting } from "./zahlen.js";

const J = "../../../web/static/js/plattform/grafiken/";
const { composeDeck, composeSlide, drawPage, PAGE, scenarioOf, spokenText } = await import(`${J}folienbau.js`);
const { toFile } = await import(`${J}knoten.js`);
const { computeValues } = await import(`${J}stand.js`);
const { textWidth } = await import(`${J}schrift.js`);
const { chartData, deckFile, patchChart, patchSheet } = await import(`${J}powerpoint.js`);
const { textsOf } = await import("../../../web/static/js/plattform/texte.js");
const { loadData } = await import("../../../web/static/js/plattform/daten.js");

const LIBRARY = new URL(`${J}fremd/pptxgen.bundle.js`, import.meta.url);
/** Lädt PptxGenJS wie ein Browser: als gewöhnliches Skript, das zwei Namen anlegt. */
let loaded = null;
async function load() {
  if (loaded) return loaded;
  const { window } = globalThis;
  delete globalThis.window;
  vm.runInThisContext(readFileSync(LIBRARY, "utf8"), { importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER });
  globalThis.window = window;
  loaded = { PptxGenJS: globalThis.PptxGenJS, JSZip: globalThis.JSZip };
  return loaded;
}

const ABOUT = { author: "Beispielperson A", address: "openahv.test/folien/K7M2QX" };
const fact = (ref, id = "r1") => ({ id, ref: `fakt:${ref}` });
const run = (ref, id, scenario = "base") => ({ id, ref: `lauf:${ref}`, setting: setting(scenario) });
const words = (count) => "Eine Zeile mit Donaudampfschifffahrtsgesellschaftskapitänen und mehr ".repeat(20).slice(0, count);
const three = { ...FUND, title: "Drei Szenarien", series: [run("fund", "r1"), run("fund", "r2", "low"), run("fund", "r3", "high")] };
const mixed = chart({
  title: "Gemessen und gerechnet",
  x: { from: 1950, to: 2060 },
  index_year: 2026,
  series: [fact("satz/satz"), fact("aussicht/kommt", "r2")],
}); // prettier-ignore
const DECKS = {
  titel: [{ layout: "title", title: "Was die AHV braucht", text: "Für die Gemeinde\nJanuar 2027", notes: "Alle begrüssen" }],
  leer: ["title", "chart", "two_charts", "number", "text", "sources"].map((layout) => ({ layout })),
  fakten: ["menschen", "satz", "kuchen", "aussicht"].map((name) => ({ layout: "chart", chart: `fakt:${name}`, title: `Zu ${name}` })),
  paare: [
    { layout: "two_charts", title: "Links und rechts", charts: ["fakt:kuchen", "fakt:menschen"] },
    { layout: "two_charts", title: "Halb leer", charts: [FUND, null] },
  ],
  eigene: [
    {
      layout: "chart",
      title: "",
      chart: { ...three, marks: [{ id: "p1", x: 2040, text: "Hier beginnt etwas" }], statement: "2040 sind es {1@2040} Monate." },
    },
    { layout: "chart", title: "Index", chart: { ...mixed, x: { from: 2000, to: 2026 } } },
    { layout: "chart", title: "Balken", chart: chart({ form: "bar", series: [fact("menschen/alt"), fact("menschen/jung", "r2")] }) },
    {
      layout: "chart",
      title: "Teile",
      chart: chart({ form: "stacked", x: { from: 2005, to: 2020 }, series: [fact("kuchen/a"), fact("kuchen/b", "r2")] }),
    },
  ],
  zahlen: [
    { layout: "number", title: "Gemessen", number: { series: fact("menschen/alt"), x: 2020 }, text: "Ein Satz dazu." },
    { layout: "number", title: "Gerechnet", number: { series: run("fund", "r1", "low"), x: 2040 } },
  ],
  text: [{ layout: "text", title: "Drei Dinge", text: "Zuerst das.", points: ["Eins", "", "Zwei ist länger als eins", "Drei"] }],
  lang: ["title", "chart", "two_charts", "number", "text", "sources"].map((layout) => ({
    layout,
    title: words(160),
    text: words(600),
    points: Array(7).fill(words(160)),
    notes: words(4000),
    chart: { ...three, title: words(160), statement: words(240) },
    charts: [three, { ...mixed, x: { from: 2000, to: 2026 }, title: words(160) }],
    number: { series: run("money", "r1"), x: 2050 },
  })),
  breit: [
    { layout: "text", title: "W".repeat(160), text: "W".repeat(600), points: Array(7).fill("W".repeat(160)) },
    { layout: "title", title: "W".repeat(160), text: "W".repeat(600) },
    {
      layout: "chart",
      title: "W".repeat(160),
      text: "W".repeat(600),
      chart: { ...three, series: Array.from({ length: 6 }, (_, index) => ({ ...run("fund", `r${index + 1}`), label: "W".repeat(60) })) },
    }, // prettier-ignore
  ],
  viele: Array.from({ length: 60 }, (_, index) => ({
    layout: index % 2 ? "text" : "chart",
    title: `Folie ${index + 1}`,
    chart: "fakt:menschen",
    points: ["Punkt"],
  })), // prettier-ignore
};
const deckOf = (slides) => ({ format: 1, slides: slides.map((slide, index) => ({ id: `f${index + 1}`, ...slide })) });
let t;
before(async () => {
  await openPage("grafik", { files: FILES });
  t = await textsOf("grafiken");
});

const overlaps = (a, b) => a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
/** Wo ein Text wirklich liegt: so breit wie seine längste Zeile, nicht wie der Platz, den er haben dürfte. */
function areaOf(box) {
  if (box.kind !== "text") return box;
  const width = Math.max(...box.lines.map((line) => textWidth(line, box.size, box.face)));
  return { ...box, x: box.isRight ? box.x + box.width - width : box.x, width, height: box.lines.length * box.size * 1.28 };
}

for (const [name, slides] of Object.entries(DECKS))
  test(`Vortrag «${name}»: gültig, nichts ragt hinaus, nichts liegt übereinander`, async () => {
    const content = deckOf(slides);
    assert.equal(problemInDeck(content), null);
    const pages = await composeDeck(content, ABOUT);
    assert.ok(pages.length >= slides.length);
    for (const [index, page] of pages.entries()) {
      const areas = page.boxes.map(areaOf);
      for (const [place, area] of areas.entries()) {
        const where = `Seite ${index + 1}, Teil ${place + 1} (${area.lines?.[0]?.slice(0, 30) ?? area.kind})`;
        assert.ok(area.x >= 0 && area.x + area.width <= PAGE.width, `${where} ragt seitlich hinaus`);
        assert.ok(area.y >= 0 && area.y + (area.height ?? 0) <= PAGE.height, `${where} ragt unten hinaus`);
        if (area.kind === "chart") assert.ok(area.height > 150, `${where}: Für die Grafik bleiben ${area.height}`);
        for (const other of areas.slice(place + 1))
          if (area.kind !== "line" && other.kind !== "line")
            assert.ok(!overlaps(area, other), `${where} liegt auf «${other.lines?.[0] ?? other.kind}»`);
      }
      const picture = toFile(drawPage(page, t));
      assert.ok(!/NaN|undefined|null/.test(picture), `Seite ${index + 1}`);
      assert.ok(spokenText(page).includes("Beispielperson A, nicht von OpenAHV"), "Auf jeder Folie steht, von wem sie ist");
      assert.ok(spokenText(page).includes(ABOUT.address));
      assert.ok(!picture.includes("Alle begrüssen"), "Notizen stehen nie auf der Folie");
    }
  });

test("Quellen und Etiketten stehen auf jeder Folie mit Zahlen", async () => {
  const pages = await composeDeck(deckOf([...DECKS.fakten, ...DECKS.eigene, ...DECKS.zahlen, { layout: "sources" }]), ABOUT);
  for (const page of pages.slice(0, -1)) assert.match(spokenText(page), /Quellen?: .*(?:Beispielamt|offenes Rechenmodell)/);
  const own = toFile(drawPage(pages[4], t));
  assert.ok(own.includes("Deutung von Beispielperson A") && own.includes("Rechnung ab 2026"));
  const [last] = pages.slice(-1);
  assert.ok(spokenText(last).includes("Beispielamt, Tabelle 1") && spokenText(last).includes("OpenAHV, offenes Rechenmodell"));
});

test("Viele Quellen geben mehrere Folien", async (test_) => {
  const people = await loadData("fakten/menschen"); // die Seite behält, was sie einmal geladen hat
  const kept = people.sources;
  const many = Array.from({ length: 40 }, (_, index) => `Beispielamt, Tabelle ${index + 1}, mit einem langen Titel, beispiel.test/${index + 1}.`);
  people.sources = many;
  test_.after(() => {
    people.sources = kept;
  });
  const pages = await composeDeck(deckOf([{ layout: "sources" }, { layout: "chart", chart: "fakt:menschen" }]), ABOUT);
  assert.ok(pages.length > 2);
  const listed = pages
    .filter(({ id }) => id === "f1")
    .map(spokenText)
    .join(" "); // prettier-ignore
  for (const source of many) assert.ok(listed.includes(source));
});

test("Szenario wechseln: nur wo das Modell rechnet, und nur auf dieser Folie", async () => {
  const content = deckOf([
    { layout: "chart", chart: FUND },
    { layout: "chart", chart: three },
    { layout: "chart", chart: "fakt:menschen" },
    { layout: "number", number: { series: run("fund", "r1", "low"), x: 2040 } },
  ]); // prettier-ignore
  assert.deepEqual(content.slides.map(scenarioOf), ["base", null, null, "low"]);
  const [page] = await composeSlide(content, "f1", { ...ABOUT, scenarios: { f1: "low" } });
  assert.ok(spokenText(page).includes("BFS tief") && !spokenText(page).includes("BFS Referenz"));
  const [number] = await composeSlide(content, "f4", { ...ABOUT, scenarios: { f4: "high" } });
  assert.ok(spokenText(number).includes("13,8\u00a0Monate"), spokenText(number));
  assert.equal(content.slides[0].chart.series[0].setting.scenario, "base", "Der Vortrag selbst bleibt, wie er ist");
});

test("Ein veröffentlichter Vortrag zeigt die Zahlen von damals", async (test_) => {
  const content = deckOf([
    { layout: "chart", chart: "fakt:kuchen" },
    { layout: "number", number: { series: fact("menschen/alt"), x: 2020 } },
    { layout: "chart", chart: FUND },
  ]); // prettier-ignore
  const stored = structuredClone(await computeValues(content));
  const same = await composeDeck(content, { ...ABOUT, stored });
  assert.ok(spokenText(same[0]).includes("So steht es um kuchen."));
  const series = (await loadData("fakten/kuchen")).values.series.s1;
  const people = (await loadData("fakten/menschen")).values.series.s1;
  const kept = [series.y, people.y];
  series.y = series.y.map((value) => value - 10);
  people.y = people.y.map((value) => value * 2);
  test_.after(() => {
    [series.y, people.y] = kept;
  });
  const pages = await composeDeck(content, { ...ABOUT, stored });
  assert.deepEqual(pages[0].boxes.find(({ kind }) => kind === "chart").values.series.s1.y, kept[0]);
  assert.ok(!spokenText(pages[0]).includes("So steht es um kuchen."), "Ein Satz mit neuen Zahlen passt nicht mehr dazu");
  assert.ok(spokenText(pages[1]).includes("60,0\u00a0Millionen"));
  assert.match(spokenText(pages[2]), /Gerechnet am/);
});

test("Gibt es eine Grafik nicht mehr, bleibt der Rest des Vortrags", async () => {
  const pages = await composeDeck(
    deckOf([
      { layout: "chart", chart: "fakt:verschwunden", title: "Weg" },
      { layout: "chart", chart: "fakt:menschen" },
    ]),
    ABOUT,
  ); // prettier-ignore
  assert.ok(spokenText(pages[0]).includes("Diese Zahlen gibt es auf der Seite nicht mehr."));
  assert.equal(pages[1].boxes.filter(({ kind }) => kind === "chart").length, 1);
});

// ---- PowerPoint ---------------------------------------------------------------------------------------------------------------------------------------------

test("PowerPoint: Stufen, Lücken und der Strich zwischen Gemessenem und Gerechnetem", async () => {
  const content = (name, more) => ({ ...FILES[`fakten/${name}`].content, ...more });
  const values = (name) => FILES[`fakten/${name}`].values;
  const steps = chartData(content("satz", { x: { from: 1970, to: 2026 } }), values("satz"), t);
  const at = (year) => steps.series[0].values[steps.years.indexOf(year)];
  assert.deepEqual([at(1970), at(1974), at(1975), at(2019), at(2020), at(2026)], [4, 4, 8.4, 8.4, 8.7, 8.7]);
  const people = chartData(content("menschen"), values("menschen"), t);
  assert.equal(people.years.length, 71, "Jedes Jahr hat seinen Platz, auch eines ohne Zahl");
  assert.deepEqual(
    people.years.filter((_, index) => people.series[0].values[index] === null),
    [1960, 1961, 1962],
  ); // prettier-ignore
  assert.equal(people.low, 0);
  const later = chartData(content("aussicht", { x: { from: 2020, to: 2030 } }), values("aussicht"), t);
  assert.deepEqual(
    later.series.map(({ name, isDashed }) => [name, isDashed]),
    [
      ["kommt", false],
      ["kommt, Szenario des Bundes", true],
    ],
  ); // prettier-ignore
  assert.deepEqual(
    later.series.map((one) => later.years.filter((_, index) => one.values[index] !== null)),
    [
      [2020, 2021, 2022, 2023, 2024, 2025],
      [2025, 2026, 2027, 2028, 2029, 2030],
    ],
  ); // prettier-ignore
  const parts = chartData(content("kuchen"), values("kuchen"), t);
  assert.deepEqual([parts.type, parts.isStacked, parts.low, parts.high], ["bar", true, 0, 100]);
});

test("PowerPoint: Nachbessern von Lücken, Nullen und Strichen", () => {
  const ser =
    '<c:ser><a:prstDash val="solid"/><a:round/></a:ln><c:symbol val="none"/><c:pt idx="0"><c:v>5</c:v></c:pt><c:pt idx="1"><c:v></c:v></c:pt></c:ser>';
  const [first, second] = patchChart(ser + ser, [
    { isDashed: false, hasDots: false },
    { isDashed: true, hasDots: true },
  ]).split(/(?<=<\/c:ser>)/); // prettier-ignore
  assert.ok(first.includes('"solid"') && first.includes('"none"') && !first.includes("<c:v></c:v>"));
  assert.ok(second.includes('"dash"') && second.includes('"circle"') && second.includes("<c:v>5</c:v>"));
  const sheet = '<c r="B2"><v></v></c><c r="C2"><v>7</v></c><c r="B3"><v></v></c>';
  assert.equal(patchSheet(sheet, [{ values: [0, null] }, { values: [7, null] }]), '<c r="B2"><v>0</v></c><c r="C2"><v>7</v></c>');
});

const DAY = /&#(\d+);|&(amp|lt|gt|quot|apos);/g;
const plain = (text) =>
  text.replace(DAY, (_, code, name) => (code ? String.fromCharCode(Number(code)) : { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[name])); // prettier-ignore
const textIn = (xml) => plain([...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(([, text]) => text).join(" "));
/** Liest eine Datei zurück: je Folie die Texte, je Grafik die Zahlen aus der Zeichnung und aus der Tabelle dahinter. */
async function readBack(blob) {
  const { JSZip } = await load();
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const read = (name) => zip.file(name).async("string");
  const names = Object.keys(zip.files);
  const numbered = (pattern) => names.filter((name) => pattern.test(name)).sort((a, b) => a.match(/(\d+)\.\w+$/)[1] - b.match(/(\d+)\.\w+$/)[1]); // prettier-ignore
  const slides = await Promise.all(numbered(/^ppt\/slides\/slide\d+\.xml$/).map(read));
  const charts = await Promise.all(numbered(/^ppt\/charts\/chart\d+\.xml$/).map(read));
  const books = await Promise.all(
    numbered(/^ppt\/embeddings\/.+\.xlsx$/).map(async (name) =>
      (await JSZip.loadAsync(await zip.file(name).async("uint8array"))).file("xl/worksheets/sheet1.xml").async("string"),
    ), // prettier-ignore
  );
  const notes = (await Promise.all(numbered(/^ppt\/notesSlides\/notesSlide\d+\.xml$/).map(read))).map(textIn).join(" ");
  return { slides, charts, books, notes, all: names };
}
const columnOf = (index) => (index < 26 ? "" : String.fromCharCode(64 + Math.floor(index / 26))) + String.fromCharCode(65 + (index % 26));

for (const [name, slides] of Object.entries(DECKS))
  test(`PowerPoint «${name}»: gleiche Texte, gleiche Zahlen, nichts ragt hinaus`, async () => {
    const pages = await composeDeck(deckOf(slides), ABOUT);
    const file = await readBack(await deckFile(pages, { t, title: name, author: "Beispielperson A", load }));
    assert.equal(file.slides.length, pages.length);
    const wanted = pages.flatMap(({ boxes }) => boxes.filter(({ kind }) => kind === "chart")).map((box) => chartData(box.content, box.values, t));
    assert.equal(file.charts.length, wanted.length);
    for (const [index, page] of pages.entries()) {
      const words_ = textIn(file.slides[index]).replace(/\s+/g, "");
      for (const { text } of page.boxes.filter(({ kind, text: one }) => kind === "text" && one))
        assert.ok(words_.includes(text.replace(/\s+/g, "")), text); // prettier-ignore
      for (const [, x, y, width, height] of file.slides[index].matchAll(/<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/g))
        assert.ok(
          +x >= 0 && +y >= 0 && +x + +width <= 12192000 + 9525 && +y + +height <= 6858000 + 9525,
          `Folie ${index + 1}: ${x} ${y} ${width} ${height}`,
        ); // prettier-ignore
    }
    for (const [index, { years, series, low, high }] of wanted.entries()) {
      const xml = file.charts[index];
      assert.match(xml, /<c:dispBlanksAs val="gap"\/>/, "Fehlende Jahre bleiben Lücken");
      assert.match(xml, new RegExp(`<c:max val="${high}"/>\\s*<c:min val="${low}"/>`));
      assert.ok(low <= 0, "Die Achse beginnt bei null oder darunter");
      const parts = [...xml.matchAll(/<c:ser>.*?<\/c:ser>/gs)].map(([part]) => part);
      assert.equal(parts.length, series.length);
      for (const [place, one] of series.entries()) {
        const found = Object.fromEntries(
          [...parts[place].split("<c:val>")[1].matchAll(/<c:pt idx="(\d+)"><c:v>([^<]+)<\/c:v>/g)].map(([, at, value]) => [years[at], Number(value)]),
        ); // prettier-ignore
        const expected = Object.fromEntries(years.flatMap((year, at) => (one.values[at] === null ? [] : [[year, one.values[at]]])));
        assert.deepEqual(found, expected, `${name}, Grafik ${index + 1}, ${one.name}`);
        const cells = Object.fromEntries(
          [...file.books[index].matchAll(new RegExp(`<c r="${columnOf(place + 1)}(\\d+)"><v>([^<]*)</v>`, "g"))].map(([, row, value]) => [
            years[row - 2],
            Number(value),
          ]),
        ); // prettier-ignore
        assert.deepEqual(cells, expected, `${name}, Tabelle ${index + 1}, ${one.name}`);
        assert.equal(parts[place].includes('<a:prstDash val="dash"/>'), one.isDashed);
      }
    }
    assert.equal(file.notes.includes("begrüssen"), false, "Notizen gehen nur auf Wunsch mit");
  });

test("PowerPoint: Notizen gehen nur mit, wenn die Person es ankreuzt", async () => {
  const pages = await composeDeck(deckOf(DECKS.titel), ABOUT);
  const file = await readBack(await deckFile(pages, { t, title: "Titel", author: "Beispielperson A", withNotes: true, load }));
  assert.ok(file.notes.includes("Alle begrüssen"));
});

test("Fremder Code ist genau der angegebene", () => {
  const about = readFileSync(new URL(`${J}fremd/LIESMICH.md`, import.meta.url), "utf8");
  assert.ok(about.includes(createHash("sha256").update(readFileSync(LIBRARY)).digest("hex")));
});

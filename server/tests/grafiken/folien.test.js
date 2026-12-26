// Folien: zehn Testvorträge. Nichts ragt hinaus, nichts liegt übereinander, und in PowerPoint stehen dieselben Zahlen wie auf der Seite.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";
import { problemInDeck } from "../../src/grafiken/pruefen.js";
import { openPage } from "../hilfe/seite.js";
import { DECKS, deckOf, fact, LIBRARY, load, run, three } from "./vortraege.js";
import { FILES, FUND } from "./zahlen.js";

const J = "../../../web/static/js/plattform/grafiken/";
const { composeDeck, composeSlide, drawPage, PAGE, scenarioOf, spokenText: spoken } = await import(`${J}folienbau.js`);
const { toFile } = await import(`${J}knoten.js`);
const { computeValues, present } = await import(`${J}stand.js`);
const { textWidth } = await import(`${J}schrift.js`);
const { chartData, deckFile, patchChart, patchSheet } = await import(`${J}powerpoint.js`);
const { textsOf } = await import("../../../web/static/js/plattform/texte.js");
const { loadData } = await import("../../../web/static/js/plattform/daten.js");

const spokenText = (page) => spoken(page, t);
const ABOUT = { author: "Beispielperson A", address: "openahv.test/folien/K7M2QX" };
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

test("Eine grosse Zahl sagt, ob sie gemessen ist, und ein Vorleseprogramm bekommt die Werte einer Grafik", async () => {
  const numbers = [
    [fact("aussicht/kommt"), 2020],
    [fact("aussicht/kommt"), 2050],
    [run("fund", "r1"), 2040],
  ]; // prettier-ignore
  const slides = numbers.map(([series, x]) => ({ layout: "number", title: "Zahl", number: { series, x } }));
  const pages = await composeDeck(deckOf([...slides, { layout: "chart", chart: "fakt:menschen" }]), ABOUT);
  const kinds = pages.slice(0, 3).map((page) => /(?:Fakt|Szenario des Bundes|Rechnung)(?=\. )/.exec(spokenText(page))?.[0]);
  assert.deepEqual(kinds, ["Fakt", "Szenario des Bundes", "Rechnung"]);
  assert.ok(toFile(drawPage(pages[1], t)).includes(">Szenario des Bundes</text>"));
  assert.ok(
    spokenText(pages[3]).includes("Menschen") === false &&
      spokenText(pages[3]).includes("alt: 100,0\u00a0Millionen im Jahr 1950, 60,0\u00a0Millionen im Jahr 2020"),
  ); // prettier-ignore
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
  assert.deepEqual(
    pages.map(({ scenario }) => scenario),
    [null, null, null],
    "Von damals gibt es nur ein Szenario, darum lässt es sich nicht wechseln",
  ); // prettier-ignore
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
  const bars = chartData(content("aussicht", { form: "bar", x: { from: 2024, to: 2027 } }), values("aussicht"), t);
  assert.ok(bars.isShared);
  const filled = bars.series.map(({ name, isHatched, values: list }) => [name, isHatched, list.map((value) => value !== null)]);
  assert.deepEqual(filled, [
    ["kommt", false, [true, true, false, false]],
    ["kommt, Szenario des Bundes", true, [false, false, true, true]],
  ]);
  const beside = { ...three, form: "bar", x: { from: 2025, to: 2027 } };
  const resolved = present(beside, await computeValues(beside));
  const pair = chartData(resolved.content, resolved.values, t);
  assert.deepEqual(
    [pair.isShared, pair.series[0].name, pair.series[0].isLater],
    [false, "Fonds, BFS Referenz, gerechnet ab 2026", [false, true, true]],
  );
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

// Was XML 1.0 nicht kennt. Ein einziges solches Zeichen, und PowerPoint öffnet die ganze Datei nicht mehr
const FORBIDDEN = /[^\P{Cc}\t\n\r]|[\p{Cs}\ufffe\uffff]/u;
/** Jeder Teil der Datei als Text, auch jene in den Tabellen hinter den Grafiken. Was kein gültiges UTF-8 ist, wirft. */
async function partsIn(bytes, JSZip, path = "") {
  const zip = await JSZip.loadAsync(bytes);
  const parts = await Promise.all(
    Object.values(zip.files)
      .filter(({ dir }) => !dir)
      .map(async (file) => {
        const inside = await file.async("uint8array");
        if (file.name.endsWith(".xlsx")) return partsIn(inside, JSZip, `${path}${file.name}/`);
        return /\.(?:xml|rels)$/.test(file.name) ? [[path + file.name, new TextDecoder("utf-8", { fatal: true }).decode(inside)]] : [];
      }),
  );
  return parts.flat();
}

test("Steuerzeichen und halbe Zeichen in einem alten Entwurf: Datei und Bild bleiben ganz, kein Wort klebt am andern", async () => {
  const own = (text) => `${text}\u000bdanach\u0000\u0001\u0008\u000c\u001f\ud83d\ufffe\uffff`;
  const chart = {
    ...three,
    title: own("Titel der Grafik"),
    statement: own("Satz"),
    opinion: own("Deutung"),
    series: three.series.map((one, index) => ({ ...one, label: own(`Reihe${index}`) })),
    marks: [{ id: "p1", x: 2040, text: own("Marke") }],
  };
  const content = deckOf([
    { layout: "title", title: own("Titel"), text: own("Text"), notes: own("Notiz") },
    { layout: "text", title: own("Titel"), text: own("Text"), points: [own("Punkt")], notes: own("Notiz") },
    { layout: "chart", title: own("Titel"), chart, notes: own("Notiz") },
    { layout: "number", title: own("Titel"), text: own("Text"), number: { series: run("fund", "r1"), x: 2040 } },
  ]);
  const author = own("Beispielperson A");
  const pages = await composeDeck(content, { ...ABOUT, author });
  // Beim Messen ist der Umbruch schon einer. Käme er erst in der Datei, hätte ein Text dort mehr Zeilen als berechnet und läge über dem nächsten
  const lines = pages.flatMap(({ boxes }) => boxes.flatMap((box) => box.lines ?? []));
  assert.ok(lines.includes("Titel") && lines.includes("danach"), lines.join(" | "));
  const { JSZip } = await load();
  const blob = await deckFile(pages, { t, title: own("Datei"), author, withNotes: true, load });
  const parts = await partsIn(await blob.arrayBuffer(), JSZip);
  for (const part of ["ppt/slides/slide3.xml", "ppt/notesSlides/notesSlide1.xml", "docProps/core.xml"])
    assert.ok(
      parts.some(([name]) => name === part),
      part,
    );
  assert.ok(parts.some(([name]) => /\.xlsx\/xl\/sharedStrings\.xml$/.test(name)));
  const pictures = pages.map((page, index) => [`Bild ${index + 1}`, toFile(drawPage(page, t))]);
  for (const [name, text] of [...parts, ...pictures]) {
    assert.ok(!FORBIDDEN.test(text), `${name}: ${JSON.stringify(FORBIDDEN.exec(text)?.[0])}`);
    assert.doesNotMatch(text, /\p{L}danach|\p{N}danach/u, name);
  }
  // Auch was erst nach dem Zusammenstellen dazukäme, bleibt draussen
  const late = pages.map((page) => ({
    ...page,
    notes: own("Spät"),
    boxes: page.boxes.map((box) => (box.text ? { ...box, text: own("Spät"), lines: [own("Spät")] } : box)),
  }));
  const again = await partsIn(await (await deckFile(late, { t, title: "Datei", author: "A", withNotes: true, load })).arrayBuffer(), JSZip);
  assert.deepEqual(
    [...again, ...late.map((page, index) => [`Bild ${index + 1}`, toFile(drawPage(page, t))])]
      .filter(([, text]) => FORBIDDEN.test(text))
      .map(([name]) => name),
    [],
  );
  const all = parts.map(([, text]) => text).join(" ");
  for (const word of ["Titel", "Text", "Notiz", "Punkt", "Reihe2", "Marke", "Datei"]) assert.ok(all.includes(word), word);
});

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
      // Hat eine einzige Reihe Balken mit eigener Form, zählt PowerPoint in der Legende alle Jahre auf.
      assert.ok(series.length > 1 || !xml.includes("<c:dPt>"), "In der Legende stehen Namen und nicht die Jahre");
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
        const hatched = [...parts[place].matchAll(/<c:dPt><c:idx val="(\d+)"\/>/g)].map(([, at]) => Number(at));
        assert.deepEqual(
          hatched,
          (one.isLater ?? []).flatMap((is, at) => (is ? [at] : [])),
          "Gerechnete Balken sind schraffiert",
        );
        assert.equal(parts[place].split("<c:invertIfNegative")[0].includes("<a:pattFill"), one.isHatched);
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

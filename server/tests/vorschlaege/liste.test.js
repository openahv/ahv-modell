// Liste, Karte, Profil, Vergleich und Regeln der Vorschläge, mit dem nachgestellten Server.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { openPage, textsOf, until } from "../hilfe/seite.js";

const attrappe = await import("../../../web/static/js/plattform/attrappe.js");
const { HANDLERS } = attrappe;
const { cardOf, showCards, summaryWords } = await import("../../../web/static/js/plattform/vorschlaege/karten.js");

const t = (key, values = {}) => ({ ...textsOf("gemeinsam"), ...textsOf("vorschlaege-liste") })[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
const LEVER = { measure: true, label: "Rentenalter (Jahre)", today: 65, unit: "Jahre", range: [60, 70] };
const FILES = {
  "recht/regler": {
    levers: {
      reference_age_men: { ...LEVER, label: "Rentenalter Männer" },
      vat_ahv_standard_rate_points: { ...LEVER, label: "Mehrwertsteuer (Punkte)" },
      contribution_rate_employee: { ...LEVER, label: "Lohnbeitrag" },
    },
    assumptions: {},
  },
};
const open = (name, more = {}) => openPage(name, { files: FILES, ...more });
const main = () => document.querySelector("main");
const cards = () => [...main().querySelectorAll(".v-liste > li")];
const order = () => cards().map((card) => card.dataset.code);
const lotOf = () => main().querySelector(".v-los").textContent;
const boxes = () => [...main().querySelectorAll(".v-waehlen input")];

beforeEach(() => sessionStorage.clear());

test("dieselbe Losnummer gibt nach dem Neuladen dieselbe Reihenfolge, «Neu mischen» eine andere Nummer", async () => {
  const page = await open("vorschlaege");
  await until(() => cards().length > 1, "keine Karten");
  const [before, lot] = [order(), lotOf()];
  assert.match(lot, /Los \d+/);
  assert.ok(!page.address().includes(sessionStorage.getItem("openahv.los")), "Die Losnummer steht in der Adresse");
  await open("vorschlaege", { keep: true });
  await until(() => cards().length > 1, "keine Karten");
  assert.deepEqual(order(), before);
  assert.equal(lotOf(), lot);
  await page.press(t("los.mischen"));
  await until(() => lotOf() !== lot, "Die Nummer bleibt");
  await until(() => cards().length > 1, "keine Karten nach dem Mischen");
});

test("Referenz, Zahlen und der Weg ins Recht stehen auf der Seite", async () => {
  const page = await open("vorschlaege");
  await page.see(t("recht.titel"));
  await page.see(t("recht.traeger"));
  await page.see(t("weg.constitution"));
  await page.see("Vorschlag von Beispielperson");
  assert.ok(cards().every((card) => card.querySelector(".p-payers") && card.querySelector(".v-fonds")));
});

test("Filter und Suche stehen nach dem «#» und bleiben beim Neuladen", async () => {
  const page = await open("vorschlaege");
  await page.press(t("filter.mehr"));
  await page.fill(t("filter.weg"), "constitution");
  await until(() => page.address().includes("weg=constitution") && cards().length >= 1, "Der Filter fehlt in der Adresse");
  const filtered = order();
  await page.fill(t("filter.suche"), "Beispielperson");
  await until(() => page.address().includes("suche=Beispielperson"), "Die Suche fehlt in der Adresse");
  const hash = page.address().slice(page.address().indexOf("#"));
  await open("vorschlaege", { keep: true, hash });
  await until(() => cards().length >= 1, "keine Karten");
  assert.equal(page.fieldOf(t("filter.suche")).value, "Beispielperson");
  assert.equal(page.fieldOf(t("filter.weg")).value, "constitution");
  assert.deepEqual(order(), filtered);
});

test("die Suche der Webseite führt mit «#suche=» hierher, der Regler aus der Adresse ist gewählt", async () => {
  const page = await open("vorschlaege", { hash: "#regler=vat_ahv_standard_rate_points" });
  await until(() => cards().length >= 1, "keine Karten");
  assert.equal(page.fieldOf(t("filter.regler")).value, "vat_ahv_standard_rate_points");
  await open("vorschlaege", { hash: "#suche=Ehepaare" });
  await until(() => cards().length === 1, "Die Suche grenzt nicht ein");
});

test("nichts gefunden: ein Satz und ein Knopf, der die Filter wegnimmt", async () => {
  const page = await open("vorschlaege", { hash: "#suche=gibtesnicht" });
  await page.see(t("liste.nichts"));
  await page.press(t("liste.filter_weg"));
  await until(() => cards().length > 1, "keine Karten");
  assert.equal(page.fieldOf(t("filter.suche")).value, "");
  assert.ok(!page.address().includes("#"));
});

test("vier Vorschläge auswählen, der fünfte geht nicht", async () => {
  const page = await open("vorschlaege");
  await until(() => boxes().length >= 5, "zu wenig Vorschläge");
  boxes()[0].click();
  await page.see(t("auswahl.eine"));
  assert.ok(main().querySelector('.v-auswahl a[href^="/vergleich"]').hidden);
  for (const box of boxes().slice(1, 4)) box.click();
  await page.see(t("auswahl.voll", { zahl: 4 }));
  assert.ok(boxes()[4].disabled);
  boxes()[4].click();
  assert.equal(boxes().filter((box) => box.checked).length, 4);
  const link = main().querySelector(".v-auswahl a");
  assert.match(link.getAttribute("href"), /^\/vergleich#[0-9A-Z]{6}(,[0-9A-Z]{6}){3}$/);
  await page.press(t("auswahl.leeren"));
  assert.ok(main().querySelector(".v-auswahl").hidden);
  assert.ok(!boxes()[4].disabled);
});

test("«Mehr zeigen» lädt mit Zeiger und Losnummer weiter", async (context) => {
  const real = HANDLERS.listPublished;
  const asked = [];
  context.mock.method(HANDLERS, "listPublished", (request) => {
    asked.push(request.query);
    const answer = real(request);
    return request.query.cursor
      ? { ...answer, items: answer.items.slice(2, 4), next: null }
      : { ...answer, items: answer.items.slice(0, 2), next: "20" };
  });
  const page = await open("vorschlaege");
  await until(() => cards().length === 2, "keine Karten");
  await page.press(t("liste.mehr"));
  await until(() => cards().length === 4, "nicht weitergeladen");
  assert.equal(asked[1].cursor, "20");
  assert.equal(String(asked[1].lot), sessionStorage.getItem("openahv.los"));
});

const item = {
  code: "K7M2QX",
  title: "Beispiel",
  summary: "Der Fonds reicht Ende 2050 für [[q fund_ratio alles 2050]] Monate, leer wird er [[m fund_used_up_first alles]].",
  author: { name: "Beispielperson A", handle: "beispielperson-a", headline: "", speaks_for: "" },
  more: [],
};
const card = {
  fund_months: { 2050: 12, 2070: null },
  fund_low_high: { 2050: [null, 20], 2070: [null, null] },
  who_pays: null,
  starts: 2072,
  latest_start: 2072,
  legal_path: ["law", "unclear"],
};
const say = (key, values) => t(key, values);

test("eine Marke in der Zusammenfassung wird zur Zahl des Modells", async () => {
  await openPage("muster-notizen", { files: FILES });
  const filled = { ...item, card, placeholders: { "q fund_ratio alles 2050": 100, "m fund_used_up_first alles": null } };
  const node = cardOf(filled, { t: say, scale: [0, 0], words: await summaryWords([filled]) });
  assert.match(node.querySelector(".v-summary").textContent, /für 12 Monate, leer wird er nie\./);
  // Ohne Ergebnis weiss niemand, ob das Jahr nie kommt
  const bare = { ...item, card: null, placeholders: { "q fund_ratio alles 2050": null, "m fund_used_up_first alles": null } };
  const empty = cardOf(bare, { t: say, scale: [0, 0], words: await summaryWords([bare]) });
  assert.ok(!empty.textContent.includes("nie"));
  assert.match(empty.querySelector(".v-summary").textContent, /nicht gerechnet Monate/);
});

test("fehlende Werte heissen «nicht gerechnet», nie 0, und ein Beginn nach 2070 steht da", () => {
  const node = cardOf({ ...item, summary: "Ohne Marke.", card }, { t: say, scale: [0, 0] });
  const [first, range] = [...node.querySelectorAll(".v-fonds tbody tr")];
  assert.equal(first.children[1].textContent, t("karte.nicht"));
  assert.match(range.children[0].textContent, /tief nicht gerechnet, hoch 20/);
  assert.match(node.textContent, /Wer zahlt mehr\? Nicht gerechnet\./);
  assert.match(node.textContent, /ein Gesetz, dazu ist eine Rechtsfrage offen/);
  assert.match(node.textContent, /erst ab 2072, also nach 2070/);
  const nothing = cardOf({ ...item, summary: "Ohne.", card: null }, { t: say, scale: [0, 0] });
  assert.ok([...nothing.querySelectorAll(".v-mitte")].every((cell) => cell.textContent === t("karte.nicht")));
});

test("rechnete eine Karte mit einer andern Fassung des Modells, steht es darauf, auch auf der Startseite", async (context) => {
  const real = HANDLERS.listPublished;
  context.mock.method(HANDLERS, "listPublished", (request) => {
    const answer = real(request);
    const [first] = answer.items;
    first.card = { ...first.card, model: { ...first.card.model, version: "1.9.0", fingerprint: "b".repeat(64) } };
    return answer;
  });
  const page = await open("vorschlaege");
  const said = t("karte.anderes_modell", { alt: "1.9.0", neu: "2.0.0" });
  await page.see(said);
  assert.equal(cards().filter((card) => card.textContent.includes(said)).length, 1);
  const host = document.createElement("div");
  assert.equal(await showCards(host), 3);
  assert.ok(host.textContent.includes(said));
});

test("ändert sich das Modell ohne neue Version, steht es trotzdem auf der Karte, ein neuer Bau allein nicht", async (context) => {
  const real = HANDLERS.listPublished;
  let change = { fingerprint: "b".repeat(64) };
  context.mock.method(HANDLERS, "listPublished", (request) => {
    const answer = real(request);
    const [first] = answer.items;
    first.card = { ...first.card, model: { ...first.card.model, ...change } };
    return answer;
  });
  const said = t("karte.frueherer_stand", { alt: "2.0.0" });
  const page = await open("vorschlaege");
  await page.see(said);
  change = { commit: "b".repeat(40) };
  const again = await open("vorschlaege");
  await again.see("Vorschlag von Beispielperson");
  again.hides(said);
});

test("Profil mit Interessen", async () => {
  const page = await open("person", { hash: "/beispielperson-d" });
  await page.see("Beispielperson D");
  await page.see("Verwaltungsrat, Stiftungsrat oder Vorstand: Beispiel-Pensionskasse, Stiftungsrat, bezahlt");
  await page.see(t("profil.bestaetigt_hinweis"));
  await until(() => cards().length >= 1, "keine Karte");
});

test("Profil ohne Interessen", async () => {
  const page = await open("person", { hash: "/beispielperson-a" });
  await page.see(t("profil.interessen_keine"));
});

test("ein verborgenes Profil zeigt nur einen Satz", async (context) => {
  context.mock.method(HANDLERS, "getPerson", () => ({ state: "hidden" }));
  const page = await open("person", { hash: "/beispielperson-a" });
  await page.see(t("profil.verborgen"));
  page.hides(t("profil.interessen"));
});

test("ein unbekanntes Profil sagt dasselbe wie die Fehlerseite", async () => {
  const page = await open("person", { hash: "/niemand-da" });
  await page.see(t("fehlt.titel"));
  const original = readFileSync(new URL("../../../web/texts/de/pages/404.md", import.meta.url), "utf8");
  assert.ok(original.includes(t("fehlt.titel")) && original.includes(t("fehlt.satz")));
});

const headers = () => [...main().querySelectorAll(".v-vergleich thead th")].map((th) => th.textContent);

test("Vergleich von zweien: geltendes Recht zuerst, gemeinsam und verschieden, einen wegnehmen", async () => {
  const page = await open("vergleich", { hash: "#K7M2QX,R4TW8H" });
  await until(() => headers().length === 4, "Die Tabelle fehlt");
  assert.match(headers()[1], /Geltendes Recht/);
  assert.match(headers()[2], /Vorschlag von Beispielperson A, nicht von OpenAHV/);
  await page.see(t("vergleich.rente"));
  await page.see("Franken im Monat");
  await page.see(t("gemeinsam.einzelne"));
  await page.see("ab 2030, die letzte Stufe 2036");
  page.hides("Anderes Modell");
  await page.see(t("vergleich.gleiches_modell"));
  page.hides(t("traeger.outside_cantons"));
  const remove = [...main().querySelectorAll(".v-vergleich thead button")][0];
  remove.click();
  await until(() => headers().length === 3, "Der Vorschlag bleibt stehen");
  await page.see(t("vergleich.zu_wenig"));
});

test("zahlen Bund und Kantone bei einem Topf auch neben der AHV, steht es im Vergleich, mit Null bei den andern", async (context) => {
  const real = HANDLERS.getPublished;
  context.mock.method(HANDLERS, "getPublished", (request) => {
    const answer = structuredClone(real(request));
    if (request.path.code !== "K7M2QX") return answer;
    answer.result.who_pays["2030_2050"].outside = { federal: -1.24, cantons: 0.31 };
    answer.result.who_pays["2051_2070"].outside = { federal: -2, cantons: 0.02 };
    return answer;
  });
  await open("vergleich", { hash: "#K7M2QX,R4TW8H" });
  await until(() => headers().length === 4, "Die Tabelle fehlt");
  const cells = (name) => {
    const row = [...main().querySelectorAll(".v-vergleich tbody tr")].find((one) => one.firstElementChild.textContent === t(name));
    return row && [...row.querySelectorAll("td")].map((cell) => [...cell.querySelectorAll(".p-number")].map((node) => node.textContent));
  };
  assert.deepEqual(cells("traeger.outside_federal")[1], ["−1,2", "−2,0"]);
  assert.equal(cells("traeger.outside_cantons")[1][0], "+0,3");
  assert.deepEqual(cells("traeger.outside_cantons")[0], cells("traeger.outside_cantons")[2], "geltendes Recht und der andere: null");
  assert.equal(cells("traeger.other"), undefined);
});

test("ändern alle denselben Regler, stehen die Werte da, denn dort steckt der Unterschied", async () => {
  await open("vergleich", { hash: "#Q5KB9T,R4TW8H" });
  await until(() => headers().length === 4, "Die Tabelle fehlt");
  const line = [...main().querySelectorAll(".v-gemeinsam li")].find((item) => item.textContent.startsWith("Rentenalter Männer"));
  assert.match(line.textContent, /66, schrittweise ab 2030 \(«Rentenalter 66 und etwas mehr Mehrwertsteuer»\)/);
  assert.match(line.textContent, /dann 67, schrittweise ab 2036 \(«Länger arbeiten: 66, später 67»\)/);
});

test("Vergleich mit einem, den es nicht gibt: Die andern stehen trotzdem da", async () => {
  const page = await open("vergleich", { hash: "#K7M2QX,ZZZZZZ,R4TW8H" });
  await page.see(t("vergleich.unbekannt", { code: "ZZZZZZ" }));
  await until(() => headers().length === 4, "Die Tabelle fehlt");
});

test("eine andere Fassung des Modells ist an genau ihrer Spalte markiert, ausser das heutige ergibt dieselben Zahlen", async (context) => {
  const real = HANDLERS.getPublished;
  const codes = ["K7M2QX", "R4TW8H"];
  let older = [];
  // Beide sind mit einem früheren Modell gerechnet. Nur bei denen in «older» ergibt das heutige nicht dasselbe
  context.mock.method(HANDLERS, "getPublished", (request) => {
    const answer = real(request);
    const today = answer.result.model;
    const result = { ...answer.result, model: { ...today, version: "9.9.9", fingerprint: "9".repeat(64) } };
    return { ...answer, result, result_now: null, same_with: older.includes(request.path.code) ? null : today };
  });
  for (const [name, differs] of [
    ["keine", [false, false]],
    ["erste", [true, false]],
    ["zweite", [false, true]],
    ["beide", [true, true]],
  ]) {
    older = codes.filter((_, index) => differs[index]);
    await open("vergleich", { hash: `#${codes.join(",")}` });
    await until(() => headers().length === 4, "Die Tabelle fehlt");
    assert.deepEqual(
      headers()
        .slice(2)
        .map((text) => text.includes("Anderes Modell: Fassung 9.9.9")),
      differs,
      `${name}: die Marke an der Spalte`,
    );
    const isMixed = older.length > 0;
    const says = (key) => main().textContent.includes(t(key));
    assert.deepEqual([says("vergleich.gemischt"), says("vergleich.gleiches_modell")], [isMixed, !isMixed], `${name}: der Satz darüber`);
  }
});

test("/regeln hat zu jeder Regel einen festen Anker und einen kurzen Namen", () => {
  const source = readFileSync(new URL("../../../web/texts/de/plattform/seiten/regeln.md", import.meta.url), "utf8");
  const names = textsOf("vorschlaege-liste");
  for (const id of ["respekt", "herabsetzung", "privat", "taeuschung", "werbung", "interessen", "gesetz"]) {
    assert.equal(source.split(`<li id="${id}">`).length, 2, id);
    assert.ok(names[`regel.${id}`], id);
  }
  assert.ok(!source.includes("style="));
  assert.ok(!source.includes("höchstens fünf"));
});

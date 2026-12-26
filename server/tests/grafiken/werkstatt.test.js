// Die Seiten «Eigene Grafiken» und «Vorträge», bedient wie von einem Menschen. Es antwortet der nachgestellte Server, die Zahlen sind erfunden.

import assert from "node:assert/strict";
import { test } from "node:test";
import { openPage, preview, textsOf, until } from "../hilfe/seite.js";
import { FILES, FUND } from "./zahlen.js";

const { HANDLERS } = await import("../../../web/static/js/plattform/attrappe.js");
const { computeValues } = await import("../../../web/static/js/plattform/grafiken/stand.js");
const { call } = await import("../../../web/static/js/plattform/api.js");
const OWN = textsOf("werkstatt");
const WHO = "beispiel-g";
const { document, window } = globalThis;
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
const open = (name, more = {}) => openPage(name, { who: WHO, files: FILES, ...more });
const pause = (time) => new Promise((resolve) => setTimeout(resolve, time));
const pictureText = () => document.querySelector(".gw-picture")?.textContent ?? "";
const drawn = (text) => until(() => pictureText().includes(text), `Im Bild steht nie «${text}», sondern: ${pictureText().slice(0, 300)}`);
const slidesNow = () => [...document.querySelectorAll(".gd-slides li")].map((node) => node.dataset.slide);
const stage = () => document.querySelector(".gd-stage svg")?.getAttribute("aria-label") ?? "";
const onStage = (text) => until(() => stage().includes(text), `Auf der Folie steht nie «${text}»`);
const pressKey = (key, more = {}) => document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more }));

/** Was der Server zuletzt bekam. */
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

test("Ohne Konto: eine Aufforderung und keine Werkstatt", async () => {
  for (const name of ["grafik", "folien"]) {
    const page = await openPage(name, { files: FILES });
    await page.see("Dafür braucht es ein Konto");
    assert.ok(document.querySelector(".gw-bar") === null);
  }
});

// Steht vor allen anderen, denn einmal geladen, bleibt eine Datei für alle folgenden Tests da.
test("Lädt eine Datei nicht, steht ein Satz da, und ein zweiter Versuch hilft", async () => {
  const files = { ...FILES };
  delete files["fakten/reihen"];
  const page = await open("grafik", { files });
  await page.see("Nochmals versuchen");
  files["fakten/reihen"] = FILES["fakten/reihen"];
  await page.press("Nochmals versuchen");
  await page.see("Neue Grafik");
});

test("Eine Grafik bauen: Reihe, Satz mit Zahl, Marke, Form", async (t) => {
  const saves = watchSaves(t);
  const page = await open("grafik");
  await page.press("Erste Grafik beginnen");
  await page.see("Wählen Sie zuerst eine Reihe");
  assert.equal(document.activeElement.getAttribute("aria-label"), "Titel der Grafik");
  await page.press("Reihe wählen");
  await page.see("Beispiele");
  await page.press("Menschen, alt");
  await drawn("Deutung von Beispielperson G");
  await drawn("1950 bis 2020.");
  await drawn("nicht von OpenAHV");
  const title = document.querySelector(".gw-title");
  title.value = "Weniger und dann mehr";
  title.dispatchEvent(new Event("input"));
  await drawn("Weniger und dann mehr");

  await page.fill("Von", "1985");
  await drawn("Von 1985 bis 2020 steigt der Wert, von 1950 bis 2020 sinkt er.");
  await page.see("in die andere Richtung");
  await page.press("Alle Jahre zeigen, 1950 bis 2020");
  await until(() => !pictureText().includes("sinkt"), "Der Hinweis bleibt stehen");

  await page.fill("Ein Satz unter dem Titel", "Heute sind es ");
  const field = page.fieldOf("Ein Satz unter dem Titel");
  field.setSelectionRange(field.value.length, field.value.length);
  await page.press("Zahl einsetzen");
  assert.match(field.value, /^Heute sind es \{r\d+@2020\}$/);
  await drawn("Heute sind es 60,0");
  await page.fill("Ein Satz unter dem Titel", "Heute sind es 61 Millionen");
  await page.see("Diese Zahlen haben Sie selbst getippt: 61.");

  await page.press("Jahr markieren");
  await until(() => document.querySelector(".gw-marks input"), "Keine Marke");
  await page.press("Balken");
  await until(() => document.querySelector(".gw-picture rect"), "Keine Balken");
  await until(() => saves.length > 0 && saves.at(-1).draft.form === "bar", "Es kommt nichts ins Konto", 15_000);
  const { title: kept, draft } = saves.at(-1);
  assert.equal(kept, "Weniger und dann mehr");
  assert.deepEqual(
    draft.series.map(({ ref }) => ref),
    ["fakt:menschen/alt"],
  ); // prettier-ignore
  assert.ok(!JSON.stringify(draft).includes("Beispielamt"), "Gespeichert ist ein Verweis und nie eine Zahl aus der Quelle");
  assert.deepEqual(
    draft.marks.map(({ x }) => x),
    [2020],
  ); // prettier-ignore
});

test("Verschiedene Einheiten: kein Bild, bis die Person den Index wählt", async () => {
  const page = await open("grafik", { hash: "#neu" });
  await page.press("Reihe wählen");
  await page.press("Menschen, alt");
  await drawn("Menschen, alt");
  await page.press("Noch eine Reihe");
  await page.see("Zuerst steht, was dieselbe Einheit hat: Millionen.");
  await page.press("Beitrag, in Prozent des Lohns");
  await page.see("Zwei Achsen in einem Bild führen leicht in die Irre");
  assert.ok(document.querySelector(".gw-picture svg") === null, "Es steht kein altes Bild mehr da");
  await page.press("Als Index zeigen");
  await drawn("Index, 1950 ist 100");
  await page.press("Entfernen: Beitrag, in Prozent des Lohns");
  await until(() => !pictureText().includes("Index"), "Der Index bleibt ohne Grund");
});

test("Das Modell: jede neue Reihe nimmt das nächste Szenario, und Zurück nimmt sie wieder weg", async () => {
  const page = await open("grafik", { hash: "#neu" });
  await page.press("Reihe wählen");
  await page.press("Fonds in Monaten");
  await drawn("Fonds in Monaten, BFS Referenz");
  await page.press("Noch eine Reihe");
  await page.press("Fonds in Monaten");
  await drawn("BFS tief");
  await drawn("Für die Jahre nach 2040 gibt es keine amtliche Rechnung.");
  document.activeElement?.blur?.();
  pressKey("z", { ctrlKey: true });
  await until(() => !pictureText().includes("BFS tief"), "Zurück nimmt die Reihe nicht weg");
  pressKey("y", { ctrlKey: true });
  await drawn("BFS tief");
});

test("Dateien: Bild und Tabelle tragen Quelle und Absender", async () => {
  const page = await open("grafik", { hash: "#neu" });
  await page.press("Reihe wählen");
  await page.press("Menschen, alt");
  await drawn("Menschen, alt");
  for (const [name, end] of [
    ["Vektorbild (SVG)", "svg"],
    ["Zahlen (CSV)", "csv"],
  ]) {
    await page.press(name);
    const file = await page.leaves();
    assert.equal(file.name, `openahv-grafik.${end}`);
    const text = await file.text;
    assert.ok(text.includes("Beispielperson G") && text.includes("Beispielamt"), end);
  }
});

test("Einen Vortrag bauen: Vorlagen, Reihenfolge, Notizen", async (t) => {
  const saves = watchSaves(t);
  const page = await open("folien");
  await page.press("Ersten Vortrag beginnen");
  await page.fill("Titel", "Was die AHV braucht");
  await page.fill("Notizen zum Sprechen", "Alle begrüssen");
  await onStage("Was die AHV braucht");
  assert.ok(!stage().includes("begrüssen"), "Notizen stehen nie auf der Folie");
  await page.press("Neue Folie");
  await page.press("Eine Grafik");
  await page.press("Faktengrafik");
  await page.press("Wie viele menschen?");
  await onStage("So steht es um menschen.");
  await page.press("Neue Folie");
  await page.press("Quellen");
  await onStage("Beispielamt, Tabelle 1");
  const [one, two, three] = slidesNow();
  await page.press("Nach vorne: 3.");
  assert.deepEqual(slidesNow(), [one, three, two]);
  await page.press("Nach hinten: 1.");
  assert.deepEqual(slidesNow(), [three, one, two]);
  await page.press("Entfernen: 1.");
  assert.deepEqual(slidesNow(), [one, two]);
  await page.says("Die Folie ist weg.");
  document.activeElement?.blur?.();
  pressKey("z", { ctrlKey: true });
  await until(() => slidesNow().length === 3, "Die Folie kommt nicht zurück");
  await until(() => saves.at(-1)?.draft.slides?.length === 3 && saves.at(-1).draft.slides[0].id === three, "Es kommt nichts ins Konto", 15_000);
  assert.equal(saves.at(-1).draft.slides[1].notes, "Alle begrüssen", "Im eigenen Entwurf bleiben die Notizen");
});

test("Eine Grafik nur für die Folie", async () => {
  const page = await open("folien", { hash: "#neu" });
  await page.press("Neue Folie");
  await page.press("Eine Grafik");
  await page.press("Neu bauen");
  await page.press("Schliessen");
  await onStage("Hier fehlt noch eine Grafik.");
  await page.see("Noch keine Grafik gewählt");
  await page.press("Neu bauen");
  await page.press("Reihe wählen");
  await page.press("Geld im Jahr");
  await drawn("Geld im Jahr");
  await page.fill("Titel dieser Grafik", "Das Geld");
  await drawn("Das Geld");
  await page.press("Schliessen");
  await onStage("Das Geld");
});

test("Vorführen: Tasten, Szenario, Sprechansicht, Ende", async (t) => {
  const page = await open("folien", { hash: "#neu" });
  await page.fill("Titel", "Anfang");
  await page.fill("Notizen zum Sprechen", "Langsam sprechen");
  await page.press("Neue Folie");
  await page.press("Eine grosse Zahl");
  await page.press("Zahl wählen");
  await page.press("Fonds in Monaten");
  await onStage("4,8\u00a0Monate");
  await page.press("1. Anfang");
  const popup = {
    document: document.implementation.createHTMLDocument(""),
    closed: false,
    focus() {},
    close: t.mock.fn(() => (popup.closed = true)),
  };
  globalThis.open = () => null;
  t.after(() => delete globalThis.open);
  await page.press("Vorführen");
  const show = await until(() => document.querySelector(".gd-show"), "Die Vorführung beginnt nicht");
  const seen = () => show.querySelector(".gd-screen svg").getAttribute("aria-label");
  const press = (name) => [...show.querySelectorAll("button")].find((node) => node.textContent === name).click();
  assert.ok(seen().includes("Anfang") && !show.textContent.includes("Langsam sprechen"), "Notizen sieht nur, wer spricht");
  press("Sprechansicht");
  const note = show.querySelector(".gd-note");
  assert.match(note.textContent, /zweite Fenster nicht erlaubt/, "Verbietet der Browser das Fenster, steht es sichtbar da");
  globalThis.open = () => popup;
  press("Sprechansicht");
  assert.equal(note.textContent, "");
  const speaker = () => popup.document.body.textContent;
  assert.ok(speaker().includes("Langsam sprechen") && speaker().includes("Folie 1 von 2"));
  pressKey("ArrowRight");
  assert.ok(seen().includes("4,8\u00a0Monate"));
  assert.ok(speaker().includes("Folie 2 von 2") && speaker().includes("Zu dieser Folie haben Sie nichts notiert."));
  pressKey("ArrowRight");
  assert.ok(seen().includes("4,8"), "Nach der letzten kommt nichts mehr");
  press("BFS hoch");
  await until(() => seen().includes("13,8\u00a0Monate"), "Das Szenario wechselt nicht");
  pressKey("Home");
  assert.ok(seen().includes("Anfang"));
  pressKey("Escape");
  assert.ok(document.querySelector(".gd-show") === null);
  assert.equal(popup.close.mock.callCount(), 1, "Das zweite Fenster geht mit zu");
  await onStage("Anfang");
  await page.press("2. Eine grosse Zahl");
  await onStage("4,8\u00a0Monate");
});

test("Drucken: jede Folie eine Seite, ohne Notizen", async () => {
  const page = await open("folien", { hash: "#neu" });
  await page.fill("Notizen zum Sprechen", "Nur für mich");
  await page.press("Neue Folie");
  await page.press("Text und Punkte");
  await page.fill("Punkte", "Eins\nZwei");
  await page.press("Als PDF drucken");
  assert.equal(await page.leaves(), "drucken");
  const sheet = document.querySelector(".gd-print");
  assert.equal(sheet.querySelectorAll("section > svg").length, 2);
  assert.ok(sheet.textContent.includes("Zwei") && !sheet.textContent.includes("Nur für mich"));
  window.dispatchEvent(new Event("afterprint"));
  await until(() => document.querySelector(".gd-print") === null, "Die Druckseiten bleiben liegen");
});

/** Legt ein veröffentlichtes Dokument an, so wie es nach einer Freigabe dastünde. */
async function publish(kind, content, { state = "public", ...more } = {}) {
  await openPage("grafik", { files: FILES });
  const result = structuredClone(await computeValues(content));
  const real = HANDLERS.getPublished;
  const answer = {
    code: "K7M2QX",
    kind,
    state,
    edition: 2,
    newest: null,
    title: "Mein Titel",
    summary: "Kurz gesagt.",
    author: { name: "Beispielperson A", handle: "", speaks_for: "", headline: "", verification: "", verified_until: null },
    content,
    result,
    published_at: "2027-03-02T09:00:00.000Z",
    ...more,
  }; // prettier-ignore
  // Von einer verborgenen Fassung sagt der Server nur, dass sie verborgen ist.
  const shown = state === "public" ? answer : { code: "K7M2QX", kind, state, state_since: "2027-03-03T09:00:00.000Z", rule: null };
  HANDLERS.getPublished = ({ path }) => (path.code === "K7M2QX" ? shown : real({ path }));
  return () => {
    HANDLERS.getPublished = real;
  };
}

test("Öffentliche Seiten: von wem es ist, die Zahlen von damals, nie eine Notiz", async (t) => {
  t.after(await publish("chart", { ...FUND, opinion: "So sehe ich das." }));
  const page = await openPage("grafik", { files: FILES, hash: "/K7M2QX" });
  await page.see("Grafik von Beispielperson A, nicht von OpenAHV");
  await page.see("So sehe ich das.");
  await page.see("Deutung von Beispielperson A");
  assert.equal(document.querySelector("main h1").textContent, "Mein Titel");
  assert.ok(document.querySelector(".gw-bar") === null, "Hier bearbeitet niemand etwas");
});

test("Öffentlicher Vortrag und verborgene Fassung", async (t) => {
  const slides = [
    { id: "f1", layout: "title", title: "Anfang", notes: "GEHEIM" },
    { id: "f2", layout: "chart", chart: FUND },
  ]; // prettier-ignore
  const stop = await publish("deck", { format: 1, slides });
  const page = await openPage("folien", { files: FILES, hash: "/k7m2qx/2" });
  await page.see("Vortrag von Beispielperson A, nicht von OpenAHV");
  await until(() => document.querySelectorAll(".gd-pages svg").length === 2, "Es fehlt eine Folie");
  page.hides("GEHEIM");
  assert.ok(!document.body.innerHTML.includes("GEHEIM"));
  stop();
  t.after(await publish("deck", { format: 1, slides }, { state: "hidden" }));
  const hidden = await openPage("folien", { files: FILES, hash: "/K7M2QX" });
  await hidden.see("Dieser Vortrag ist zurzeit verborgen.");
  hidden.hides("Anfang");
  const wrong = await openPage("grafik", { files: FILES, hash: "/K7M2QX" });
  await wrong.see("Unter diesem Code steht etwas anderes.");
});

test("Öffentliche Seite: Zustand, Interessen, Stellungnahme und Melden stehen dabei", async (t) => {
  const more = {
    edition: 1,
    newest: 2,
    state_since: "2027-03-05T09:00:00.000Z",
    corrected_at: "2027-03-04T09:00:00.000Z",
    interests: [{ group: "job", organisation: "Beispielverband", role: "Mitarbeit", paid: true, until: null }],
    statement: { text: "Die Zahl gilt nur bis 2040.", by: "Beispielperson B" },
  };
  t.after(await publish("chart", FUND, more));
  const real = HANDLERS.getPublished;
  HANDLERS.getPublished = (request) => {
    const view = real(request);
    return { ...view, state: "withdrawn", result_now: structuredClone(view.result) };
  };
  const page = await openPage("grafik", { files: FILES, hash: "/K7M2QX/1" });
  await page.see("Die Person hat das am 05.03.2027 zurückgezogen.");
  await page.see("Eine falsche Zahl wurde am 04.03.2027 berichtigt.");
  await page.see("Seit der Freigabe gibt es neuere Zahlen.");
  assert.equal(
    [...document.querySelectorAll("main a")].find((node) => node.textContent === "Zur neusten Fassung").getAttribute("href"),
    "/grafik/K7M2QX",
  );
  await page.see("Beispielverband");
  await page.see("Stellungnahme von Beispielperson B");
  await page.see("Die Zahl gilt nur bis 2040.");
  await page.press("Stimmt etwas nicht?");
  await page.see("Was stimmt nicht?");
});

test("Hinter dem geheimen Link: ein Entwurf mit den Zahlen von heute, ohne Notizen", async () => {
  await openPage("folien", { files: FILES });
  const { showView } = await import("../../../web/static/js/plattform/grafiken/veroeffentlicht.js");
  const { wordsFor } = await import("../../../web/static/js/plattform/grafiken/werkbank.js");
  const author = { name: "Beispielperson A", handle: "", speaks_for: "", headline: "", verification: "", verified_until: null };
  const draft = {
    code: "K7M2QX",
    state: "shared_draft",
    edition: null,
    newest: null,
    published_at: null,
    result: null,
    summary: "",
    interests: null,
  };
  const show = async (kind, content) => {
    const host = document.querySelector("main").appendChild(document.createElement("div"));
    await showView(host, { ...draft, kind, title: "Titel", author, content }, { t: await wordsFor(kind), address: "openahv.test/teilen" });
    return host;
  };
  const chart = await show("chart", FUND);
  assert.match(chart.textContent, /Entwurf\. Nur wer den Link hat, sieht ihn/);
  assert.ok(chart.querySelector(".gf-plot svg") !== null);
  assert.match(chart.textContent, /Dazu liegt keine Angabe vor/);
  assert.ok(!chart.textContent.includes("Link kopieren"), "Die Adresse einer Veröffentlichung gibt es noch nicht");
  const deck = await show("deck", { format: 1, slides: [{ id: "f2", layout: "chart", chart: FUND, notes: "GEHEIM" }] });
  assert.ok(!deck.innerHTML.includes("GEHEIM") && deck.querySelector(".gd-pages svg") !== null);
  assert.ok(!deck.innerHTML.includes("Diese Zahlen gibt es auf der Seite nicht mehr"));
});

test("Eine veröffentlichte Fassung ohne Zahlen nimmt nie jene von heute", async (t) => {
  t.after(await publish("chart", FUND));
  const real = HANDLERS.getPublished;
  HANDLERS.getPublished = (request) => ({ ...real(request), result: null });
  const page = await openPage("grafik", { files: FILES, hash: "/K7M2QX" });
  await page.see("Das lässt sich gerade nicht zeigen.");
  assert.ok(document.querySelector(".gf-plot svg") === null);
});

test("Teilen: erst wenn alles im Konto ist, dann wer es lesen kann", async () => {
  const page = await open("grafik", { hash: "#neu" });
  await page.press("Teilen");
  await page.says("Hier ist noch nichts zum Teilen.");
  const title = document.querySelector(".gw-title");
  title.value = "Meine Grafik";
  title.dispatchEvent(new Event("input", { bubbles: true }));
  await page.press("Teilen");
  await page.see("Teilen und veröffentlichen");
  await page.see("Wer kann das lesen?");
  await page.press("Geheimen Link erstellen");
  await until(() => [...document.querySelectorAll("dialog input")].some((node) => node.value.includes("/teilen#")), "Der geheime Link kommt nicht");
});

test("Übernimmt ein anderes Fenster, während dieses noch lädt, schreibt hier niemand mehr", async (t) => {
  await open("grafik");
  const id = "zwei-fenster-0000000001";
  const { code } = await call("POST", "/documents", { id, kind: "chart", title: "Zwei Fenster", draft: FUND });
  assert.ok(code);
  const real = HANDLERS.getDocument;
  let asked = false;
  let answer;
  const waits = new Promise((resolve) => (answer = resolve));
  t.mock.method(HANDLERS, "getDocument", async (request) => {
    if (request.path.id !== id) return real(request);
    asked = true;
    await waits;
    return real(request);
  });
  location.hash = `#${id}`;
  await until(() => asked, "Es lädt nicht");
  let leave;
  navigator.locks.request(`openahv.dokument.${id}`, { steal: true }, () => new Promise((resolve) => (leave = resolve))).catch(() => {});
  await pause(20);
  answer();
  await until(() => document.querySelector(".gw-title"), "Die Grafik öffnet sich nicht");
  await until(() => document.querySelector(".gw-title").readOnly, "Zwei Fenster schreiben in dieselbe Grafik");
  assert.ok(document.querySelector(".a-situation").textContent.includes(OWN["meine_grafiken.lage_anderswo_text"]));
  leave();
});

test("Ein gesperrtes Konto beginnt nichts Neues und liest, wo es seine Arbeit herunterladen kann", async () => {
  await openPage("grafik", { who: WHO, files: FILES, hash: "#neu" });
  const page = await openPage("grafik", { who: "beispiel-j", files: FILES });
  await page.see("Ihre Grafiken und Vorträge können Sie unter «Konto und Sicherheit» herunterladen.");
  page.hides("Neue Grafik");
  const talks = await openPage("folien", { who: "beispiel-j", files: FILES, hash: "#vorschlaege=K7M2QX/2" });
  await talks.see("Ihre Grafiken und Vorträge können Sie unter «Konto und Sicherheit» herunterladen.");
  talks.hides("In einen Vortrag übernehmen");
  talks.hides("Neuer Vortrag");
  await pause(0);
  assert.ok(preview.who !== WHO);
});

test("Kommt eine Folie zu spät, steht sie nie neben den Feldern einer anderen", async (t) => {
  const slow = Promise.withResolvers();
  t.after(() => slow.resolve(FILES["fakten/menschen"]));
  const list = [...FILES["fakten/verzeichnis"].facts, { name: "langsam", title: "Wie langsam?", statement: "", measure: "", group: "thema" }];
  const files = { ...FILES, "fakten/langsam": slow.promise };
  const { loadData } = await import("../../../web/static/js/plattform/daten.js");
  const known = await loadData("fakten/verzeichnis");
  const before = known.facts;
  known.facts = list;
  t.after(() => {
    known.facts = before;
  });
  const page = await open("folien", { hash: "#neu", files });
  await page.press("Neue Folie");
  await page.press("Eine Grafik");
  await page.press("Faktengrafik");
  await page.press("Wie langsam?");
  await pause(300);
  await page.press("1. Titelfolie");
  await page.fill("Titel", "Schon fertig");
  await onStage("Schon fertig");
  slow.resolve(FILES["fakten/menschen"]);
  await until(() => document.querySelectorAll(".gd-thumb svg").length === 2, "Die langsame Folie kommt nie in die Liste");
  await pause(50);
  assert.ok(stage().includes("Schon fertig"));
});

test("Selbst getippte Zahlen auf einer Folie nennt die Seite", async () => {
  const page = await open("folien", { hash: "#neu" });
  await page.fill("Titel", "Es fehlen 13 Milliarden bis 2040");
  await page.see("Selbst getippt: 13. Diese Zahlen prüft die Seite nicht.");
  await page.fill("Titel", "Es fehlt viel bis 2040");
  await page.vanishes("Selbst getippt");
});

test("Eine veröffentlichte Grafik mit zwei Einheiten zeigt lieber nichts", async (t) => {
  const series = [
    { id: "r1", ref: "fakt:menschen/alt" },
    { id: "r2", ref: "fakt:satz/satz" },
  ]; // prettier-ignore
  const one = { ...FUND, x: { from: 1990, to: 2020 }, series: [series[0]] };
  t.after(await publish("chart", one));
  const real = HANDLERS.getPublished;
  // Die Werte wären alle da. Nur stünden Millionen und Prozent auf derselben Achse.
  const { s1 } = (await computeValues({ ...one, series: [series[1]] })).series;
  HANDLERS.getPublished = (request) => {
    const view = structuredClone(real(request));
    view.result.series.s2 = structuredClone(s1);
    return { ...view, content: { ...one, series } };
  };
  const page = await openPage("grafik", { files: FILES, hash: "/K7M2QX" });
  await page.see("Das lässt sich gerade nicht zeigen.");
  assert.ok(document.querySelector(".gf-plot svg") === null);
});

test("Aus PowerPoint eingefügt: Der Umbruch in der Zeile bleibt einer, und der Zeiger bleibt, wo er war", async (t) => {
  const saves = watchSaves(t);
  const page = await open("folien", { hash: "#neu" });
  await page.fill("Notizen zum Sprechen", "Oben\u000bunten\u0001");
  const notes = document.querySelector('[data-key="notes"]');
  assert.equal(notes.value, "Oben\nunten");
  const title = document.querySelector('.gw-form [data-key="title"], [data-key="title"]');
  title.value = "\u0001Zwei\u000bZeilen und mehr";
  title.setSelectionRange(12, 12);
  title.dispatchEvent(new Event("input", { bubbles: true }));
  assert.deepEqual([title.value, title.selectionStart], ["Zwei Zeilen und mehr", 11]);
  await until(() => saves.at(-1)?.draft.slides[0].title === "Zwei Zeilen und mehr", "Gespeichert ist etwas anderes", 15_000);
  assert.equal(saves.at(-1).draft.slides[0].notes, "Oben\nunten");
});

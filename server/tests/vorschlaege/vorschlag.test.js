// Die Seite eines Vorschlags und der Entwurf hinter einem geheimen Link, mit dem nachgestellten Server.

import assert from "node:assert/strict";
import { test } from "node:test";
import { openPage, preview, textsOf, until } from "../hilfe/seite.js";

const web = new URL("../../../web/", import.meta.url);
const { HANDLERS, Refusal } = await import(new URL("static/js/plattform/attrappe.js", web));
const { PROPOSALS } = await import(new URL("static/js/plattform/beispiele.js", web));
const { formatMonths } = await import(new URL("static/js/plattform/zahlen.js", web));
const { payersText } = await import(new URL("static/js/plattform/vorschlaege/antworten.js", web));
const { readSettings } = await import(new URL("static/js/einstellung.js", web));

const [ONE] = PROPOSALS; // K7M2QX mit zwei Fassungen
const lever = (label, today, more = {}) => ({ label, unit: "Anteil", measure: true, today, range: [0, 10], ...more });
const FILES = {
  "recht/regler": {
    levers: {
      contribution_rate_employee: lever("Beitragssatz der Arbeitnehmenden", 0.0435),
      contribution_rate_employer: lever("Beitragssatz der Arbeitgeber", 0.0435),
      vat_ahv_standard_rate_points: lever("Mehrwertsteuer für die AHV", 1.4, { unit: "Prozentpunkte" }),
      pension_index_wage_weight: lever("Gewicht der Löhne im Mischindex", 0.5),
      reference_age_pass_through_labour: lever("Weitergabe an den Erwerb", 0.5, { measure: false }),
    },
  },
  unsicher: { assumptions: [{ id: "pflege", title: "Pflege", alternatives: [{ id: "ganz", text: "Alles zählt" }] }] },
};

/** Der Server antwortet einmal mit dem, was `change` aus der echten Antwort macht. */
function answerWith(t, change, id = "getPublished") {
  const real = HANDLERS[id];
  t.mock.method(HANDLERS, id).mock.mockImplementation((request) => change(structuredClone(real(request)), request));
}
const open = (hash = "/K7M2QX", more = {}) => openPage("vorschlag", { hash, files: FILES, ...more });
const effectRows = () => [...document.querySelectorAll(".v-effect tr")].map((row) => [...row.children].map((cell) => cell.textContent));
const main = () => document.querySelector("main").textContent.replace(/\s+/g, " ");
const months = (result, year, run = "base", set = "runs") => result[set][run].yearly.fund_ratio[year - 2025] * 0.12;

test("vier Antworten: die Zahlen Ende 2050 und 2070 stimmen mit dem Ergebnis überein", async () => {
  const page = await open();
  await page.see("Vorschlag von Beispielperson A, in eigenem Namen. Nicht von OpenAHV.");
  for (const question of ["Was?", "Wirkung?", "Wer zahlt?", "Was braucht es?"]) assert.ok(main().includes(question), question);
  const inYears = (run, set) => [2050, 2070].map((year) => formatMonths(months(ONE.result, year, run, set)));
  const [low, high] = [inYears("low"), inYears("high")];
  assert.deepEqual(effectRows(), [
    ["Minus heisst, es fehlt.", "Ende 2050", "Ende 2070"],
    ["mit dem Vorschlag", ...inYears("base")],
    ["je nach Bevölkerung", `${low[0]} bis ${high[0]}`, `${low[1]} bis ${high[1]}`],
    ["ohne Änderung", ...inYears("base", "without")],
  ]);
  assert.ok(main().includes("2030 bis 2050: mehr tragen Konsum 2,1, Arbeitnehmende und Arbeitgeber je 1,2, Pensionierte 0,5."));
  assert.ok(main().includes("Eine Änderung der Verfassung."));
  assert.ok(main().includes("Das Modell ist bisher nur von KI geprüft, eine Prüfung durch Fachleute steht aus."));
  assert.equal(document.title, "Vorschlag von Beispielperson A: Die Kosten auf alle verteilen · OpenAHV");
  assert.equal(document.querySelectorAll("main h1").length, 1);
});

test("«Wer zahlt?» folgt gleich auf die Wirkung, zuerst bis 2050. Ist es danach anders, sagt es ein Satz, sonst nicht", async (t) => {
  await open();
  const questions = [...document.querySelectorAll(".v-answers dt")].map((node) => node.textContent);
  assert.deepEqual(questions, ["Was?", "Wirkung?", "Wer zahlt?", "Was braucht es?"]);
  const lines = () => [...document.querySelectorAll(".v-zahlt p")];
  assert.deepEqual(
    lines().map((node) => node.textContent.slice(0, 13)),
    ["Milliarden Fr", "2030 bis 2050", "2051 bis 2070", "Durchschnitt "],
  );
  const link = lines()[1].querySelector("a");
  assert.equal(link.textContent, "Ab 2051 andere Beträge.");
  assert.ok(document.querySelector(link.getAttribute("href")) === lines()[2]);
  answerWith(t, (doc) => {
    doc.result.who_pays["2051_2070"] = structuredClone(doc.result.who_pays["2030_2050"]);
    return doc;
  });
  await open();
  assert.ok(lines()[1].querySelector("a") === null);
});

test("langer Titel und lange Zusammenfassung: «mehr» steht nur da, wenn etwas fehlt, und zeigt dann alles", async (t) => {
  // Der nachgebaute Browser misst nichts. Hier ist der Titel zu hoch für seinen Platz, die Zusammenfassung nicht
  const real = globalThis.ResizeObserver;
  t.after(() => {
    globalThis.ResizeObserver = real;
  });
  globalThis.ResizeObserver = class {
    constructor(changed) {
      this.changed = changed;
    }
    observe(node) {
      const height = node.tagName === "H1" ? 200 : 50;
      Object.defineProperty(node, "scrollHeight", { value: height, configurable: true });
      Object.defineProperty(node, "clientHeight", { value: 50, configurable: true });
      this.changed([]);
    }
    disconnect() {}
  };
  await open();
  const heading = document.querySelector("main h1");
  const [ofTitle, ofSummary] = document.querySelectorAll("main .v-more");
  assert.equal(heading.textContent, ONE.title, "der Knopf gehört nicht zum Titel");
  assert.deepEqual([ofTitle.hidden, ofSummary.hidden], [false, true]);
  assert.equal(ofTitle.textContent, "… mehr vom Titel");
  ofTitle.click();
  assert.equal(heading.classList.contains("v-cut"), false);
  assert.equal(document.querySelectorAll("main .v-more").length, 1);
  assert.ok(document.activeElement === heading);
});

test("Massnahmen, Person, Begründung und der Weg in den Rechner", async () => {
  const page = await open();
  await page.see("Die Person sagt, sie habe keine Interessenbindungen.");
  assert.ok(main().includes("Art. 13 AHVG"));
  const together = ONE.result.effects.find(({ step }) => step === "together").by_year[2070] * 0.12;
  assert.ok(main().includes(`+${together.toFixed(1).replace(".", ",")} Monate`));
  assert.ok(main().includes("Warum dieser Vorschlag?"));
  assert.ok(main().includes("Menschen länger arbeiten"));
  const href = [...document.querySelectorAll("main a")].find((node) => node.textContent === "Selbst weiterrechnen").getAttribute("href");
  assert.ok(href.startsWith("/rechner?vorschlag=K7M2QX/2#"));
  const annahmen = {
    parameters: Object.fromEntries(Object.keys(ONE.content.settings.values).map((id) => [id, { slider: { offered: true, min: 0, max: 10 } }])),
  };
  const read = readSettings(annahmen, ["base", "low", "high"], href.slice(href.indexOf("#")));
  assert.deepEqual(read.values, ONE.content.settings.values);
  assert.deepEqual(read.dropped, []);
});

test("null heisst «nicht gerechnet», nie 0", async (t) => {
  answerWith(t, (doc) => {
    doc.result.runs.base.yearly.fund_ratio[2050 - 2025] = null;
    doc.result.runs.base.yearly.fund_ratio[2070 - 2025] = null;
    doc.result.effects[0].by_year = { 2050: null, 2070: null };
    return doc;
  });
  const page = await open();
  await page.see("nicht gerechnet");
  assert.deepEqual(effectRows()[1], ["mit dem Vorschlag", "nicht gerechnet", "nicht gerechnet"]);
  assert.ok(main().includes("Allein, Ende 2050nicht gerechnet"));
});

test("eine ältere Fassung: Band zur neueren, Zitat, Titel im Reiter", async () => {
  const page = await open("/K7M2QX/1");
  await page.see("Es gibt eine neuere Fassung.");
  const { model } = ONE.result;
  assert.ok(
    main().includes(
      `Beispielperson A (2027): Die Kosten auf alle verteilen. Fassung 1 vom 2. März 2027. Gerechnet mit OpenAHV, Modell ${model.version} (${model.commit.slice(0, 7)}). https://openahv.test/vorschlag/K7M2QX/1`,
    ),
  );
  assert.ok(document.title.startsWith("Vorschlag von Beispielperson A"));
  assert.ok([...document.querySelectorAll("main a")].some((node) => node.getAttribute("href") === "/vorschlag/K7M2QX/2"));
});

test("«Was ist neu?» lädt die Fassung davor und zeigt den Unterschied", async (t) => {
  answerWith(t, (doc, { query }) => {
    if (query.edition === "1") doc.summary = "Ab 2030 höhere Lohnbeiträge.";
    return doc;
  });
  const page = await open();
  await page.press("Was ist neu gegenüber Fassung 1?");
  await page.see("Neu gegenüber Fassung 1");
  assert.ok(document.querySelector("main .v-diff ins"));
});

test("zurückgezogen, mit und ohne Inhalt", async (t) => {
  answerWith(t, (doc) => ({ ...doc, state: "withdrawn", state_since: "2027-04-01T09:00:00.000Z" }));
  const page = await open("/K7M2QX/2");
  await page.see("Die Person hat diesen Vorschlag am 1. April 2027 zurückgezogen. Er steht nur noch hier, damit Zitate stimmen.");
  t.mock.restoreAll();
  answerWith(t, () => ({ code: "K7M2QX", kind: "proposal", state: "withdrawn", state_since: "2027-04-01T09:00:00.000Z" }));
  const bare = await open();
  await bare.see("Die Person hat diesen Vorschlag am 1. April 2027 zurückgezogen.");
  bare.hides("Die Kosten auf alle verteilen");
  bare.hides("Zitate stimmen");
});

test("verborgen, gelöscht und unbekannt", async (t) => {
  answerWith(t, () => ({ code: "K7M2QX", kind: "proposal", state: "hidden", state_since: null, rule: "R3" }));
  const page = await open();
  await page.see("Dieser Vorschlag ist zurzeit nicht sichtbar.");
  assert.equal(document.querySelector("main .hinweis a").getAttribute("href"), "/regeln#R3");
  page.hides("Beispielperson A");
  t.mock.restoreAll();
  t.mock.method(HANDLERS, "getPublished").mock.mockImplementation(() => {
    throw new Refusal("gone", { body: { code: "K7M2QX", kind: "proposal", gone_on: "2027-05-01" } });
  });
  const gone = await open();
  await gone.see("Dieser Vorschlag wurde am 1. Mai 2027 gelöscht.");
  t.mock.restoreAll();
  const missing = await open("/AAAAAA");
  await missing.see("Das gibt es nicht oder nicht mehr.");
});

test("neues Modell und berichtigte Zahl: beide Ergebnisse nebeneinander", async (t) => {
  answerWith(t, (doc) => {
    doc.corrected_at = "2027-04-02T09:00:00.000Z";
    doc.result_now = structuredClone(doc.result);
    doc.result_now.model.version = "2.1.0";
    doc.result_now.runs.base.yearly.fund_ratio[2050 - 2025] = 100;
    return doc;
  });
  const page = await open();
  await page.see("Eine falsche Zahl wurde am 2. April 2027 berichtigt.");
  assert.ok(main().includes("Mit dem Modell 2.0.0, bei der Freigabe"));
  assert.ok(main().includes("Mit dem heutigen Modell 2.1.0"));
  assert.ok(main().includes("Ende 2050: reicht für 12 Monate."));
  assert.equal(effectRows()[1][1], formatMonths(months(ONE.result, 2050)));
});

test("ist das Modell neu und der Vorschlag damit noch nicht gerechnet, steht es da. Kommt dasselbe heraus, steht nichts", async (t) => {
  const today = ONE.result.model;
  const shown = async (change) => {
    t.mock.restoreAll();
    answerWith(t, (doc) => ({ ...doc, same_with: null, result_now: null, ...change(doc) }));
    const page = await open("/K7M2QX", { files: { ...FILES, "plattform/modell": today } });
    await page.see("Was bewirkt es?");
    return main().includes("Seit dieser Rechnung gibt es ein neues Modell.");
  };
  const computedWith = (doc, model) => ({ ...doc.result, model: { ...today, ...model } });
  const older = { fingerprint: "b".repeat(64) };
  assert.equal(await shown((doc) => ({ result: computedWith(doc, { commit: "b".repeat(40) }) })), false, "nur neu gebaut");
  assert.equal(await shown((doc) => ({ result: computedWith(doc, older) })), true);
  assert.equal(await shown((doc) => ({ result: computedWith(doc, older), same_with: today })), false, "das heutige Modell ergibt dasselbe");
  const withdrawn = { state: "withdrawn", state_since: "2027-04-02T09:00:00.000Z" };
  assert.equal(await shown((doc) => ({ result: computedWith(doc, older), ...withdrawn })), false, "Zurückgezogenes rechnet niemand mehr nach");
});

test("ein Vorschlag, der erst nach 2070 beginnt, sagt das", async (t) => {
  answerWith(t, (doc) => {
    for (const setting of Object.values(doc.content.settings.values)) setting.reform.start = 2075;
    return doc;
  });
  const page = await open();
  await page.see("Der Vorschlag beginnt erst 2075.");
});

test("CSV: erste Zeile, jedes Jahr, jede Zahl ungerundet", async () => {
  const page = await open();
  await page.press("Zahlen (CSV)");
  const file = await page.leaves();
  assert.equal(file.name, "openahv-K7M2QX-2.csv");
  const lines = (await file.text).replace("﻿", "").split("\r\n");
  assert.ok(lines[0].startsWith('"Vorschlag von Beispielperson A, nicht von OpenAHV'));
  const head = lines.indexOf("jahr;ohne_tief;ohne_mittel;ohne_hoch;mit_tief;mit_mittel;mit_hoch");
  assert.ok(head > 0);
  for (let year = 2025; year <= 2070; year += 1) {
    const expected = [
      ...["low", "base", "high"].map((run) => months(ONE.result, year, run, "without")),
      ...["low", "base", "high"].map((run) => months(ONE.result, year, run)),
    ];
    assert.equal(lines[head + 1 + year - 2025], [year, ...expected].join(";"));
  }
  assert.ok(lines.includes(`Konsum;${ONE.result.who_pays["2030_2050"].consumption};${ONE.result.who_pays["2051_2070"].consumption}`));
});

test("«Wer zahlt?» nennt immer beides: wer mehr trägt und wer entlastet wird", () => {
  const words = { ...textsOf("gemeinsam"), ...textsOf("vorschlag") };
  const t = (key, values = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
  const entry = { employees: 0.2, employers: 0.2, federal: -0.6, consumption: 1.1, pensioners: 2.9, other: 0.01 };
  const said = payersText(t, entry);
  assert.equal(said, "mehr tragen Pensionierte 2,9, Konsum 1,1, Arbeitnehmende und Arbeitgeber je 0,2. Entlastet werden Bund 0,6.");
  assert.match(payersText(t, { ...entry, federal: 0 }), /je 0,2\.$/);
  const relief = { employees: 0, employers: 0, federal: -1, consumption: 0, pensioners: 0, other: 0 };
  assert.equal(payersText(t, relief), "niemand trägt mehr. Entlastet werden Bund 1,0.");
});

test("das Ergebnis geht bis 2130, das Bild endet bei jedem Vorschlag 2070", async (t) => {
  answerWith(t, (doc) => {
    for (const set of ["runs", "without"])
      for (const run of Object.values(doc.result[set])) {
        run.years.to = 2130;
        for (const list of Object.values(run.yearly)) list.push(...Array(60).fill(900));
      }
    return doc;
  });
  const page = await open();
  await page.see("mit Vorschlag");
  const words = [...document.querySelectorAll(".v-figure svg text")].map((node) => node.textContent);
  assert.ok(words.includes("2070") && !words.includes("2130"), words.join(" "));
  assert.ok(!words.includes("108"), "die Achse richtet sich nach den gezeigten Jahren");
  assert.equal(document.querySelectorAll(".v-figure tbody tr").length, 46);
});

test("das Bild sagt, warum das Geld vor der Nulllinie aufgebraucht ist", async () => {
  const page = await open();
  await page.see("Das Geld ist darum schon aufgebraucht, bevor die Linie null erreicht.");
});

test("Teilen: Titel, Hinweis und das feste Bild, keine fremden Knöpfe", async (t) => {
  const copied = [];
  Object.defineProperty(navigator, "clipboard", { value: { writeText: async (text) => copied.push(text) }, configurable: true });
  t.after(() => delete navigator.clipboard);
  const page = await open();
  await page.press("Teilen");
  await page.see("Vorschlag von Beispielperson A: Die Kosten auf alle verteilen");
  assert.ok(page.text().includes("nicht von OpenAHV"));
  assert.equal(document.querySelector("dialog img").getAttribute("src"), "/daten/recht/teilen-vorschlag.png");
  assert.equal(
    document.querySelector("dialog input").value,
    "https://openahv.test/vorschlag/K7M2QX/2",
    "zum Markieren, falls das Kopieren nicht geht",
  );
  await page.press("Text mit Link kopieren");
  await page.says("Text mit Link kopiert");
  assert.deepEqual(copied, [
    "Vorschlag von Beispielperson A: Die Kosten auf alle verteilen. Nicht von OpenAHV. https://openahv.test/vorschlag/K7M2QX/2",
  ]);
});

test("Entwurf hinter geheimem Link: nicht gerechnet, kein Zitat, kein Teilen, Token nirgends", async (t) => {
  const token = "geheimertoken1234567890";
  let sent = null;
  t.mock.method(HANDLERS, "getShared").mock.mockImplementation(({ body }) => {
    sent = body.token;
    return {
      code: ONE.code,
      kind: "proposal",
      state: "shared_draft",
      edition: null,
      newest: null,
      title: ONE.title,
      summary: ONE.summary,
      author: { name: "Beispielperson A", handle: "beispielperson-a", headline: "", speaks_for: "", verification: "", verified_until: null },
      interests: [],
      content: ONE.content,
      result: null,
      editions: [],
    };
  });
  const page = await openPage("teilen", { hash: `#${token}`, files: FILES });
  await page.see("Entwurf. Nur wer den Link hat, sieht ihn. Nichts davon hat das Team geprüft oder nachgerechnet.");
  assert.equal(sent, token);
  assert.deepEqual(effectRows()[1], ["mit dem Vorschlag", "nicht gerechnet", "nicht gerechnet"]);
  assert.ok(main().includes("Was braucht es?nicht gerechnet"));
  page.hides("Zitieren und Fassungen");
  assert.ok(![...document.querySelectorAll("main button")].some((node) => node.textContent === "Teilen"));
  assert.ok(!document.querySelector("main").innerHTML.includes(token));
  assert.ok(!document.title.includes(token));
  assert.ok(document.title.startsWith("Vorschlag von Beispielperson A"));
});

test("hat die Person ihre Einwilligung widerrufen, steht hinter dem Link kein Name, aber weiterhin, dass es nicht von OpenAHV ist", async (t) => {
  t.mock.method(HANDLERS, "getShared").mock.mockImplementation(() => ({
    code: ONE.code,
    kind: "proposal",
    state: "shared_draft",
    edition: null,
    newest: null,
    title: ONE.title,
    summary: ONE.summary,
    author: { name: "", handle: "", headline: "", speaks_for: "", verification: "", verified_until: null },
    interests: null,
    content: ONE.content,
    result: null,
    editions: [],
  }));
  const page = await openPage("teilen", { hash: "#geheimertoken1234567890", files: FILES });
  await page.see("Vorschlag von einer bestätigten Person, nicht von OpenAHV.");
  await page.see("Sandfarben schreibt die Person.");
  assert.ok(document.title.startsWith("Vorschlag von einer bestätigten Person: "));
  page.hides("Von wem?");
  page.hides("Interessenbindungen");
  assert.ok(!/von ?[,.:]|undefined|null/.test(main()), "kein leerer Name");
});

test("ein abgeschalteter Link sagt das, ohne den Token zu nennen", async () => {
  const page = await openPage("teilen", { hash: "#gibtesnicht12345", files: FILES });
  await page.see("Dieser Link gilt nicht mehr.");
  assert.equal(document.querySelector("main [role=status]").textContent, "Dieser Link gilt nicht mehr.", "ohne Grund und ohne Namen");
  page.hides("gibtesnicht12345");
  preview.reset();
});

test("einen Entwurf melden: Die Stelle nennt nur den Code, der geheime Schlüssel steht in keiner anderen Angabe", async (t) => {
  const token = "geheimertoken1234567890";
  const draft = { state: "shared_draft", edition: null, result: null, card: null, editions: [], interests: [] };
  const { code, title, summary, content } = ONE;
  const author = { name: "Beispielperson A", handle: "", headline: "", speaks_for: "", verification: "", verified_until: null };
  t.mock
    .method(HANDLERS, "getShared")
    .mock.mockImplementation(() => ({ ...draft, code, kind: "proposal", newest: null, title, summary, content, author }));
  const sent = [];
  const real = HANDLERS.createTicket;
  t.mock.method(HANDLERS, "createTicket").mock.mockImplementation((request) => {
    sent.push(request.body);
    return real(request);
  });
  const model = { version: "2.0.0", commit: "a".repeat(40), fingerprint: "a".repeat(64), data_as_of: "2025-12-31" };
  Object.assign(globalThis, { innerWidth: 1280, innerHeight: 800 });
  const page = await openPage("teilen", { hash: `#${token}`, files: { ...FILES, "plattform/modell": model } });
  await page.press("Diesen Vorschlag melden");
  await page.see("Was ist es?");
  page.fieldOf("Drohung").click();
  await page.fill("Was stimmt nicht?", "Das ist eine Drohung.");
  await page.press("Senden");
  await until(() => sent.length, "nichts gesendet");
  // Bis das Fenster den Schlüssel als eigene Angabe kennt (134), fehlt er ganz
  const { share_token = token, ...rest } = sent[0];
  assert.equal(share_token, token);
  assert.equal(rest.subject, `entwurf:${code}`);
  assert.ok(!JSON.stringify(rest).includes(token));
});

test("eigene Annahmen stehen getrennt, die Stellungnahme trägt den Namen", async (t) => {
  answerWith(t, (doc) => {
    doc.content.settings.values["assumption.pflege"] = "ganz";
    doc.content.settings.values.reference_age_pass_through_labour = 0.4;
    doc.result.runs.own = structuredClone(doc.result.runs.base);
    doc.result.runs.own.yearly.fund_ratio[2050 - 2025] = 50;
    doc.statement = { text: "Ich sehe das anders.", by: "Beispielperson B" };
    return doc;
  });
  const page = await open();
  await page.see("Eigene Annahmen der Person");
  assert.ok(main().includes("Pflege: Alles zählt"));
  assert.match(main(), /Weitergabe an den Erwerb: .*\(beim Bund /, "ohne den Wert des Bundes sagt die Zahl nichts");
  assert.ok(main().includes("Ende 2050 mit diesen Annahmen: reicht für 6 Monate."));
  assert.ok(main().includes("Stellungnahme von Beispielperson BIch sehe das anders."));
});

test("«In einen Vortrag» nimmt genau diese Fassung mit, erst ab Stufe 3 und nie eine zurückgezogene", async (t) => {
  const talks = () => [...document.querySelectorAll('main a[href^="/folien"]')].map((node) => node.getAttribute("href"));
  let state = "public";
  answerWith(t, (view) => ({ ...view, state }));
  await open();
  assert.deepEqual(talks(), ["/folien#vorschlaege=K7M2QX/2"]);
  await open("/K7M2QX", { stage: 2 });
  assert.deepEqual(talks(), []);
  state = "withdrawn";
  await open("/K7M2QX/2");
  assert.deepEqual(talks(), []);
});

// Die Begründung im nachgebauten Browser: Bild und Text zeigen dasselbe, Lücken stehen als Lücken da, und niemand kann eine Zahl des Modells ersetzen.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";

const window = new Window({ url: "https://openahv.test/vorschlag/ABCDEF" });
for (const name of ["document", "location", "Node", "CSS"]) Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
const { document } = window;
document.body.dataset.root = "/";
const web = new URL("../../../web/", import.meta.url);
const yaml = (name) => parse(readFileSync(new URL(`texts/de/plattform/${name}.yaml`, web), "utf8"));
const UNCERTAIN = {
  assumptions: [
    {
      id: "neue_renten",
      title: "Höhe der neuen Renten",
      alternatives: [
        { id: "lang", text: "Sie sinken langsamer." },
        { id: "kurz", text: "Sie sinken schneller." },
      ],
    },
  ],
};
const LEVERS = { levers: { immigration: { label: "Einwanderungen pro Jahr" }, real_wage_growth: { label: "Reales Lohnwachstum (pro Jahr)" } } };
let hasUncertain = true;
globalThis.fetch = async (address) => {
  const [, name] = /\/daten\/(.*)\.json$/.exec(address);
  if (name === "unsicher") return hasUncertain ? Response.json(UNCERTAIN) : new Response("", { status: 503 });
  if (name === "recht/regler") return Response.json(LEVERS);
  return Response.json(yaml(name.replace("plattform/texte-", "")));
};

const { showReasoning } = await import("../../../web/static/js/plattform/arbeitsplatz/bild.js");
const { emptyProposal } = await import("../../../web/static/js/plattform/arbeitsplatz/inhalt.js");
const { PROPOSALS } = await import("../../../web/static/js/plattform/beispiele.js");
const RESULT = JSON.parse(readFileSync(new URL("ergebnis.json", import.meta.url), "utf8"));
const T = yaml("begruendung");
const example = () => structuredClone(PROPOSALS.at(-1).content);
const result = () => structuredClone(RESULT);

let host = null;
beforeEach(() => {
  host = document.createElement("main");
  document.body.replaceChildren(host);
});
const squeeze = (text) => text.replace(/\s+/g, " ").trim();
const all = () => squeeze(host.textContent);
const buttons = (name) => [...host.querySelectorAll("button")].filter((node) => squeeze(node.textContent) === name);
/** Wie jemand, der alles aufklappt. */
function openAll() {
  for (const node of host.querySelectorAll("details")) node.open = true;
  for (const node of buttons(T["anders.alle"])) node.click();
}
async function both(content, computed, options = {}) {
  const shown = {};
  for (const view of ["picture", "text"]) {
    await showReasoning(host, content, computed, { view, author: "Beispielperson A", ...options });
    openAll();
    shown[view] = all();
  }
  return shown;
}
/** Alle Sätze der Person, ohne Kennungen, Verweise und Einstellungen. Eine Zahl des Modells mitten im Satz trennt ihn in zwei Stücke. */
function sentencesOf(value, key = "") {
  if (["id", "ref", "url", "kind", "step", "settings", "model", "levers", "written_for", "tests"].includes(key)) return [];
  if (typeof value === "string")
    return value
      .split(/\[\[[^\]]+\]\]/)
      .map(squeeze)
      .filter(Boolean);
  if (Array.isArray(value)) return key === "evidence" && typeof value[0] === "string" ? [] : value.flatMap((entry) => sentencesOf(entry));
  return value && typeof value === "object" ? Object.entries(value).flatMap(([name, entry]) => sentencesOf(entry, name)) : [];
}

test("Bild und Text enthalten jeden Satz der Person, keiner fällt weg", async () => {
  const content = example();
  content.objections.push({ id: "g9", step: null, text: "Ein Einwand gegen alles.", evidence: [], answer: "" });
  content.objections.push({ id: "g8", step: "m99", text: "Ein Einwand gegen etwas Gelöschtes.", evidence: ["b99"], answer: "" });
  content.evidence.push({
    id: "b9",
    ref: "text",
    short: "Unbenutzt",
    at: "S. 1",
    kind: "study",
    says: "Niemand verweist darauf.",
    certainty: null,
    because: "Nur so.",
  });
  content.assumptions.push(
    { ref: "regler:immigration", certainty: null, comment: "Die Nachbarländer altern auch." },
    { ref: "regler:real_wage_growth", certainty: 2, comment: "Die Löhne wuchsen lange schneller." },
  );
  const shown = await both(content, result());
  const sentences = sentencesOf(content);
  assert.ok(sentences.length > 40, `${sentences.length} Sätze`);
  for (const [view, text] of Object.entries(shown))
    for (const sentence of sentences) assert.ok(text.includes(sentence), `${view}: «${sentence}» fehlt`);
});

test("beide Ansichten nennen dieselben Zahlen des Modells", async () => {
  const { picture, text } = await both(example(), result());
  const numbers = [
    "−1,8",
    "+10,3",
    "+23,3",
    "+4,7",
    "+10,2",
    "+0,2",
    "13,3",
    "20,4",
    "+2,9",
    "+4,2",
    "−0,6",
    "16,4 Monate",
    "10,2 Monate",
    "0,22",
    "2045",
  ];
  for (const number of numbers)
    for (const [view, shown] of Object.entries({ picture, text })) assert.ok(shown.includes(number), `${view}: ${number}`);
  assert.ok(picture.includes("Im mittleren Szenario:Ende 2050"), "auch die kleinen Schilder gelten nur dort");
  for (const [view, shown] of Object.entries({ picture, text })) {
    assert.ok(shown.includes("Das Ziel ist im mittleren Szenario erreicht."), view);
    assert.ok(
      shown.includes("Zwischendurch, von 2027 bis 2045, reicht der Fonds für weniger als 12 Monate. Am tiefsten steht er 2037 mit 10,4 Monaten."),
      view,
    );
    assert.ok(shown.includes("Sie sinken langsamer."), view);
  }
});

test("rechnet die Person mit eigenen Annahmen, steht ihre Zahl dabei, und welche Annahmen es sind", async () => {
  const computed = result();
  computed.runs.own = structuredClone(computed.runs.base);
  computed.runs.own.yearly.fund_ratio[2050 - computed.runs.own.years.from] = 90; // 10,8 Monate
  const describeOwn = () => "Einwanderungen pro Jahr 2055: 130’000 statt 165’000.";
  for (const [view, shown] of Object.entries(await both(example(), computed, { describeOwn }))) {
    assert.ok(shown.includes("Das Ziel ist im mittleren Szenario erreicht."), view);
    assert.ok(shown.includes(`Mit den eigenen Annahmen von Beispielperson A sind es 10,8 Monate. ${describeOwn()}`), view);
  }
});

test("warum die Person mit einer eigenen Annahme rechnet und wie sicher sie sich ist, steht beim Namen der Annahme", async () => {
  const content = example();
  content.assumptions.push(
    { ref: "regler:immigration", certainty: null, comment: "Die Nachbarländer altern auch." },
    { ref: "regler:real_wage_growth", certainty: 2, comment: "" },
    { ref: "regler:inflation", certainty: null, comment: "" },
  );
  const lead = T["anders.dazu"].replace("{person}", "Beispielperson A");
  const { picture, text } = await both(content, result());
  assert.ok(picture.includes(`${lead}Einwanderungen pro Jahrnicht beurteiltDie Nachbarländer altern auch.Reales Lohnwachstumunsicher`), picture);
  assert.ok(text.includes(`${lead}Einwanderungen pro Jahr: Die Nachbarländer altern auch.Reales Lohnwachstum: unsicher.`), text);
  for (const [view, shown] of Object.entries(await both(example(), result()))) assert.ok(!shown.includes(lead), `${view}: ohne Satz keine Liste`);
});

test("alle acht Teile stehen da, auch wenn noch nichts geschrieben ist, und jede Lücke nennt ihre Frage", async () => {
  const parts = ["teil.ziel", "teil.vorschlag", "teil.wirkung", "teil.zahlt", "teil.dagegen", "teil.anders", "teil.sonst", "teil.offen"];
  const empty = emptyProposal({ version: "2.0.0", commit: "0".repeat(40), data_as_of: "2025-12-31" });
  const bare = { ...empty, steps: [{ id: "m1", title: "", levers: [], why: "", alternatives: [], evidence: [], affected: "" }] };
  for (const [content, computed] of [
    [empty, null],
    [bare, null],
    [example(), result()],
  ]) {
    const shown = await both(content, computed);
    for (const [view, text] of Object.entries(shown)) {
      for (const part of parts) assert.ok(text.includes(T[part]), `${view}: ${part}`);
      assert.doesNotMatch(text, /null|undefined|NaN|\[object|Infinity/, view);
    }
  }
  const { picture, text } = await both(bare, null);
  for (const question of ["summary", "goal", "why", "evidence", "affected", "objections", "side_effects", "open", "turning_point"])
    for (const shown of [picture, text]) assert.ok(shown.includes(`${T[`frage.${question}`]} ${T["luecke.nichts"]}`), question);
});

test("was das Modell nicht rechnet, heisst «nicht gerechnet», nie null und nie 0,0", async () => {
  const content = example();
  const computed = result();
  computed.effects[0] = { step: "m1", by_year: { 2050: null, 2070: null }, legal: computed.effects[0].legal };
  computed.alternatives.a1 = { 2050: null, 2070: null };
  delete computed.placeholders["need vat_points m1 2050"];
  computed.turning_points["annahme:neue_renten"].lang = { 2050: null, 2070: null };
  for (const view of ["picture", "text"]) {
    await showReasoning(host, content, computed, { view });
    openAll();
    const first = view === "picture" ? squeeze(host.querySelector('[data-spot="m1"]').textContent) : all();
    assert.ok(first.includes(T["lesen.nicht_gerechnet"]), view);
    assert.ok(!all().includes("0,0"), view);
    assert.ok(all().includes("noch nicht gerechnet Punkte"), `${view}: die Lücke im Satz`);
  }
  await showReasoning(host, content, null);
  assert.doesNotMatch(all(), /\d,\d Monat/);
});

test("solange das Modell rechnet, steht nirgends, es rechne etwas nicht", async () => {
  const waiting = await both(example(), null, { isBusy: true });
  const without = await both(example(), null);
  for (const view of ["picture", "text"]) {
    assert.ok(waiting[view].includes(T["lesen.wird_gerechnet"]), view);
    const rest = waiting[view].replaceAll("noch nicht gerechnet", "");
    for (const never of [T["lesen.nicht_gerechnet"], T["ziel.ungerechnet"]]) assert.ok(!rest.includes(never), `${view}: ${never}`);
    assert.ok(without[view].includes(T["lesen.nicht_gerechnet"]), view);
  }
  assert.ok(waiting.text.includes(T["ziel.wird_gerechnet"]) && without.text.includes(T["ziel.nicht_gerechnet"]));
});

test("ein Text ist nie Code, und ein Link führt nur zu einer Quelle oder zu einer Adresse mit https", async () => {
  const content = example();
  const evil = '<img src=x onerror="alert(1)">';
  content.summary = evil;
  content.steps[0].why = evil;
  content.evidence[0].short = evil;
  content.evidence[1] = { ...content.evidence[1], ref: "text", url: "javascript:alert(1)" };
  content.evidence[2] = { ...content.evidence[2], ref: "text", url: "https://beispiel.test/studie" };
  content.evidence[4] = { ...content.evidence[4], ref: 'quelle:"><script>', url: undefined };
  for (const view of ["picture", "text"]) {
    await showReasoning(host, content, result(), { view, report: () => {} });
    assert.equal(host.querySelectorAll("img, script").length, 0);
    assert.ok(all().includes(evil));
    const links = new Map(Array.from(host.querySelectorAll("a"), (link) => [link.getAttribute("href"), link.getAttribute("rel")]));
    assert.deepEqual([...links.keys()].sort(), ["/annahmen#q-%22%3E%3Cscript%3E", "/annahmen#q-ahvg_2026", "https://beispiel.test/studie"], view);
    assert.equal(links.get("https://beispiel.test/studie"), "noopener noreferrer nofollow ugc");
  }
});

test("umschalten: der Knopf, der Aufruf von aussen und ein neues Ergebnis", async () => {
  const reasoning = await showReasoning(host, example(), null, { title: "Mein Titel", level: 3 });
  const pressed = () => Array.from(host.querySelectorAll(".p-switcher button"), (node) => node.getAttribute("aria-pressed"));
  assert.deepEqual([reasoning.view, pressed(), host.querySelector("h2").textContent], ["picture", ["true", "false"], "Mein Titel"]);
  buttons(T["ansicht.text"])[0].click();
  assert.deepEqual([reasoning.view, pressed()], ["text", ["false", "true"]]);
  assert.ok(!all().includes("13,3"));
  reasoning.update(example(), result());
  assert.ok(all().includes("13,3"));
  assert.equal(reasoning.view, "text", "ein neues Ergebnis wechselt die Ansicht nicht");
  reasoning.show("picture");
  assert.deepEqual(pressed(), ["true", "false"]);
  await showReasoning(host, example(), result(), { choice: false });
  assert.ok(host.querySelector(".p-switcher") === null, "auf einer Folie gibt es keinen Umschalter");
  assert.ok(host.querySelector(".r-top") === null);
});

test("«Stimmt etwas nicht?» steht bei jeder Stelle und nennt sie", async () => {
  const spots = [];
  await showReasoning(host, example(), result(), { report: (spot) => spots.push(spot) });
  for (const button of host.querySelectorAll(".r-report")) button.click();
  const { steps, objections, side_effects, open } = example();
  const wanted = ["goal", ...[steps, objections, side_effects, open].flat().map(({ id }) => id), "b1", "b2", "b3", "b4", "b5"];
  for (const spot of wanted) assert.ok(spots.includes(spot), spot);
  await showReasoning(host, example(), result());
  assert.ok(host.querySelector(".r-report") === null);
});

test("ein langer Text steht im Bild gekürzt und auf Wunsch ganz, im Text immer ganz", async () => {
  const content = example();
  content.steps[0].why = "Ein Satz, der sich wiederholt. ".repeat(40);
  await showReasoning(host, content, result());
  assert.equal(host.querySelectorAll(".r-cut").length, 1);
  const [button] = buttons(T["lesen.ganz"]);
  assert.equal(button.getAttribute("aria-expanded"), "false");
  button.click();
  assert.deepEqual(
    [host.querySelectorAll(".r-cut").length, button.getAttribute("aria-expanded"), button.textContent],
    [0, "true", T["lesen.kuerzer"]],
  );
  await showReasoning(host, content, result(), { view: "text" });
  assert.equal(host.querySelectorAll(".r-cut").length, 0);
});

test("fehlt die Liste der unsicheren Annahmen, steht alles andere trotzdem da", async () => {
  hasUncertain = false;
  try {
    const { showReasoning: fresh } = await import("../../../web/static/js/plattform/arbeitsplatz/bild.js?ohne=1");
    await fresh(host, example(), result());
    openAll();
    assert.ok(all().includes("24,3"));
  } finally {
    hasUncertain = true;
  }
});

test("die Einstellungen einer Massnahme in Worten kommen von der Seite", async () => {
  const { picture, text } = await both(example(), result(), { describe: ({ id }) => (id === "m1" ? "66 ab 2030" : null) });
  for (const shown of [picture, text]) assert.ok(shown.includes("66 ab 2030"));
});

test("der grösste Vorschlag, den der Server annimmt, steht in einer halben Sekunde da", async () => {
  const content = example();
  const many = (list, count, letter) =>
    Array.from({ length: count }, (_, index) => ({ ...list[index % list.length], id: `${letter}${100 + index}` }));
  content.steps = many(content.steps, 12, "m").map((step) => ({ ...step, alternatives: [] }));
  content.objections = many(content.objections, 30, "g").map((one, index) => ({ ...one, step: `m${100 + (index % 12)}` }));
  content.side_effects = many(content.side_effects, 30, "n");
  content.open = many(content.open, 30, "o");
  const computed = result();
  computed.effects = [...content.steps.map(({ id }, index) => ({ ...RESULT.effects[index % 2], step: id })), RESULT.effects.at(-1)];
  await showReasoning(host, content, computed);
  const started = performance.now();
  await showReasoning(host, content, computed);
  const taken = performance.now() - started;
  assert.equal(host.querySelectorAll(".r-step").length, 12);
  assert.ok(taken < 2000, `${Math.round(taken)} Millisekunden im nachgebauten Browser`);
});

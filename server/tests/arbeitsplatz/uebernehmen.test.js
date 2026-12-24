// Varianten aus dem öffentlichen Rechner ins Konto holen, und was die Seite sagt, wenn das Modell neu ist. Beides im nachgebauten Browser.
// biome-ignore-all lint/suspicious/noThenProperty: «then» heisst in einer Einstellung «danach»

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { SAMPLE } from "./rechner.js";
import { call, callAll, G, isOpen, open, press, preview, T, until } from "./werkbank.js";

const { addSolution, changeSolution, solutions } = await import("../../../web/static/js/speicher.js");
const MEN = "reference_age_men";
const WOMEN = "reference_age_women";
const VAT = "vat_ahv_standard_rate_points";
const annahmen = { ...SAMPLE.annahmen, uncertain: SAMPLE.unsicher };

const box = () => document.querySelector(".a-variants");
const ticks = () => [...box().querySelectorAll('input[type="checkbox"]')];
const nameOf = (tick) => box().querySelector(`label[for="${tick.id}"] strong`).textContent;
const tick = (name) => {
  ticks()
    .find((one) => nameOf(one) === name)
    .click();
};
const send = () => box().querySelector('button[type="submit"]').click();
const rows = () => [...document.querySelectorAll("main .a-list > li > a")].map((node) => node.textContent);
const cards = () => callAll("/documents?kind=proposal");
const isListed = (count) => until(() => rows().length === count, `Es stehen nicht ${count} Vorschläge da`);
const save = (name, values, more = {}) => addSolution({ name, scenario: "base", values, version: "1.0.0", ...more });

beforeEach(() => localStorage.clear());

test("ohne Varianten im Browser steht nichts da, und mit Varianten geht ohne Klick nichts ans Konto", async () => {
  await open();
  await isListed(2);
  assert.ok(box() === null);
  save("Rentenalter 67", { [MEN]: 67, [WOMEN]: 67 });
  await open();
  await isListed(2);
  await until(box, "Die Varianten stehen nicht da");
  assert.equal(box().open, false, "wer schon Vorschläge hat, sieht eine einzige Zeile");
  assert.equal(box().querySelector("summary").textContent, T["varianten.titel"].replace("{zahl}", 1));
  assert.equal(ticks()[0].checked, false, "nichts ist vorher angekreuzt");
  send();
  assert.equal(box().querySelector(".p-error").textContent, T["varianten.nichts"]);
  assert.equal((await cards()).length, 2);
});

test("zwanzig Varianten übernehmen: Jede Einstellung ist nachher dieselbe, und im Rechner bleibt alles stehen", async () => {
  const wanted = [];
  const [other] = SAMPLE.unsicher.assumptions;
  for (let index = 0; index < 20; index += 1) {
    const men = { reform: { value: 65.5 + (index % 5) / 2, start: 2030 + (index % 4), per_year: 0.25 } };
    const values = [
      { [MEN]: men, [WOMEN]: men },
      { [MEN]: men, [VAT]: { reform: { value: 1 + index / 10, start: 2028 } } },
      {
        [VAT]: { reform: { value: 1, start: 2028, then: [{ value: 1.5 + index / 20, start: 2036 }] } },
        immigration: { support: 30_000 + index * 1000 },
      },
      { [`assumption.${other.id}`]: other.alternatives[0].id, contribution_rate_employee: 0.045 + index / 10_000 },
    ][index % 4];
    const scenario = index % 4 === 3 ? "base" : ["base", "low", "high"][index % 3];
    wanted.push(save(`Variante ${index + 1}`, values, { scenario }));
  }
  const before = JSON.stringify(solutions());
  await open();
  await isListed(2);
  await until(box, "Die Varianten stehen nicht da");
  press(box(), T["varianten.alle"]);
  send();
  await isListed(22);
  const { idOfSetting } = await import("../../../web/static/js/beschreibung.js"); // erst jetzt, denn beim Laden fragt sie die Seite nach dem Ordner
  for (const one of wanted) {
    const card = (await cards()).find(({ title }) => title === one.name);
    const { draft, status, share_token: link } = await call("GET", `/documents/${card.id}`);
    assert.deepEqual(draft.settings, { scenario: one.scenario, values: one.values }, one.name);
    assert.equal(idOfSetting(annahmen, draft.settings.scenario, draft.settings.values), idOfSetting(annahmen, one.scenario, one.values));
    assert.deepEqual([status, link], ["private", null]);
    const reforms = Object.keys(one.values).filter((id) => annahmen.parameters[id]?.slider.reform);
    assert.deepEqual(draft.steps.flatMap(({ levers }) => levers).sort(), reforms.sort(), "jede Reform gehört zu einer Massnahme");
  }
  assert.equal(JSON.stringify(solutions()), before);
  await until(() => box() === null, "Was übernommen ist, steht nochmals da");
  assert.match(document.body.textContent, new RegExp(T["varianten.genommen"].replace("{zahl}", 20)));
});

test("nur, was angekreuzt ist. Der eigene Text kommt als private Notiz mit, und eine geänderte Variante lässt sich nochmals holen", async () => {
  const one = save("Mit Text", { [VAT]: 2 }, { note: "Das habe ich im Rechner dazu geschrieben." });
  save("Ohne mich", { [VAT]: 1 });
  await open();
  await isListed(2);
  await until(box, "Die Varianten stehen nicht da");
  tick("Mit Text");
  send();
  await isListed(3);
  await until(() => ticks().length === 1, "Was übernommen ist, steht nochmals da");
  assert.deepEqual(ticks().map(nameOf), ["Ohne mich"]);
  const card = (await cards()).find(({ title }) => title === "Mit Text");
  const note = await until(async () => (await callAll("/notes")).find(({ document }) => document === card.id), "Die Notiz fehlt");
  assert.deepEqual([note.anchor, note.body], ["baustein:ganzes", one.note]);
  assert.ok(!JSON.stringify((await call("GET", `/documents/${card.id}`)).draft).includes(one.note), "im Vorschlag selbst steht der Text nicht");
  changeSolution(one.id, { values: { [VAT]: 2.5 } });
  await call("DELETE", `/documents/${card.id}`);
  await open("", { keep: true });
  await isListed(2);
  await until(box, "Die Varianten stehen nicht da");
  assert.deepEqual(ticks().map(nameOf).sort(), ["Mit Text", "Ohne mich"], "neu eingestellt ist es eine andere");
  changeSolution(one.id, { values: { [VAT]: 2 } });
  await open("", { keep: true });
  await isListed(2);
  await until(box, "Die Varianten stehen nicht da");
  assert.deepEqual(ticks().map(nameOf), ["Ohne mich"], "was im Papierkorb liegt, ist weggelegt und nicht vergessen");
});

test("was das heutige Modell nicht kennt, fehlt im Vorschlag, und die Seite sagt es vorher", async () => {
  save("Von früher", { [VAT]: 2, gibt_es_nicht_mehr: 3 }, { scenario: "low" });
  await open();
  await isListed(2);
  await until(box, "Die Varianten stehen nicht da");
  box().open = true;
  await until(() => box().querySelector("label .p-hint").textContent, "Was eingestellt ist, steht nicht da");
  const words = box().querySelector("label .p-hint").textContent;
  assert.ok(words.startsWith("BFS tief") && words.includes(T["varianten.fehlt_eine"]), words);
  tick("Von früher");
  send();
  await isListed(3);
  const card = (await cards()).find(({ title }) => title === "Von früher");
  assert.deepEqual((await call("GET", `/documents/${card.id}`)).draft.settings.values, { [VAT]: 2 });
});

test("ist das Konto voll, sagt es die Seite, und nichts bleibt halb liegen", async () => {
  save("Zu viel", { [VAT]: 2 });
  await open();
  await isListed(2);
  await until(box, "Die Varianten stehen nicht da");
  const { draft } = await call("GET", `/documents/${G}`);
  for (let index = 0; index < 198; index += 1)
    await call("POST", "/documents", { id: `fuellung-${String(index).padStart(20, "0")}`, kind: "proposal", title: "Füllung", draft });
  tick("Zu viel");
  send();
  await until(() => box().querySelector(".p-error").textContent, "Die Seite sagt nicht, dass es nicht geht");
  assert.equal(box().querySelector(".p-error").textContent, T["varianten.konto_voll"]);
  assert.equal(ticks()[0].checked, true, "das Häkchen bleibt");
  assert.deepEqual(
    Object.keys(sessionStorage).filter((key) => key.startsWith("openahv.vorschau.geraet.")),
    [],
  ); // prettier-ignore
  assert.ok(!(await cards()).some(({ title }) => title === "Zu viel"));
});

test("bricht die Leitung beim Übernehmen ab, liegt es auf dem Gerät und folgt von selbst", async () => {
  save("Unterwegs", { [VAT]: 2 });
  await open();
  await isListed(2);
  await until(box, "Die Varianten stehen nicht da");
  tick("Unterwegs");
  box().open = true;
  await until(() => box().querySelector("label .p-hint").textContent, "Die Regler laden nicht");
  preview.break("offline");
  send();
  await until(() => rows().includes("Unterwegs"), "Der Vorschlag steht nicht in der Liste");
  assert.match(document.body.textContent, new RegExp(T["liste.nur_hier"]));
  assert.ok(document.body.textContent.includes(T["varianten.wartet"]), "die Seite sagt nicht «im Konto», bevor es dort ist");
  preview.break("");
  window.dispatchEvent(new window.Event("online"));
  await until(async () => (await cards()).some(({ title }) => title === "Unterwegs"), "Der Vorschlag kommt nie im Konto an");
});

// ---- Neues Modell -------------------------------------------------------------------------------------------------------------------------------------

const news = () => [...document.querySelectorAll(".a-news:not([hidden])")];

test("das Modell ist neu: Die Seite sagt, was der Vorschlag neu ergibt, und weggeklickt bleibt es auch auf dem zweiten Gerät weg", async () => {
  await open(`#${G}`);
  await isOpen();
  const [line] = await until(() => news().length && news(), "Der Hinweis fehlt");
  assert.ok(line.textContent.startsWith(T["neues.modell"]));
  const { editions } = await call("GET", `/documents/${G}`);
  const { card, card_now: now } = editions.at(-1);
  assert.notEqual(card.fund_months["2050"], now.fund_months["2050"]);
  const { formatMonths } = await import("../../../web/static/js/plattform/zahlen.js");
  const sentence = T["neues.monate"]
    .replace("{jahr}", 2050)
    .replace("{neu}", formatMonths(now.fund_months["2050"]))
    .replace("{alt}", formatMonths(card.fund_months["2050"])); // prettier-ignore
  assert.ok(line.textContent.includes(sentence), line.textContent);
  await open();
  await isListed(2);
  await until(() => news().length === 1, "In der Liste fehlt der Hinweis");
  assert.equal(news()[0].closest("li").querySelector("a").getAttribute("href"), `#${G}`, "er steht beim richtigen Vorschlag");
  press(news()[0], T["neues.verstanden"]);
  await until(() => news().length === 0, "Der Hinweis bleibt stehen");
  assert.equal(document.activeElement.getAttribute("href"), `#${G}`, "der Fokus bleibt in der Zeile");
  await open(`#${G}`, { keep: true });
  await isOpen();
  assert.equal(news().length, 0);
});

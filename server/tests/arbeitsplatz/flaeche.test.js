// Die Arbeitsfläche im nachgebauten Browser: links stellen, in der Mitte sehen, rechts aufschreiben, warum. Der Rechner ist gespielt (rechner.js). Er hebt den
// Fonds je Regler um eine bekannte Zahl, darum lässt sich bei jeder Zahl auf der Seite nachrechnen, zu welcher Einstellung sie gehört.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { liftOf, SAMPLE } from "./rechner.js";
import { call, callAll, column, field, FIRST, G, hit, inHead, machine, N, open, pause, press, screen, T, type, until } from "./werkbank.js";

const { formatNumber } = await import("../../../web/static/js/format.js");
const VAT = "vat_ahv_standard_rate_points";
const MEN = "reference_age_men";
const { base } = SAMPLE.laeufe.runs;

const box = (id) => document.querySelector(`.w-lever[data-lever="${id}"]`);
const boxes = () => [...document.querySelectorAll(".w-used .w-lever")].map((node) => node.dataset.lever);
const steps = () => [...document.querySelectorAll(".w-used .w-step")].map((node) => node.textContent);
const tile = (name) => document.querySelector(`[data-tile="${name}"]`);
const value = (name = "ziel") => tile(name).querySelector(".w-value").firstChild.textContent;
const see = () => document.querySelector(".w-see");
const why = () => document.querySelector(".w-why-step");
const names = () => [...document.querySelectorAll(".w-plot svg text")].map((node) => node.textContent);
/** Was bei dieser Einstellung Ende 2050 auf der Seite stehen muss. */
const monthsWith = (values, run = base) => T["sehen.monate"].replace("{zahl}", formatNumber((run.yearly.fund_ratio[25] + liftOf(values)) * 0.12, 1));
const inAccount = async (id = G) => (await call("GET", `/documents/${id}`)).draft;

async function openDesk(id = G) {
  const page = await open(`#${id}`);
  await until(() => document.querySelector(".w-desk"), "Die Regler laden nicht");
  return page;
}
const isDone = () => until(() => !document.querySelector(".w-wait") && !see().classList.contains("w-old"), "Das Modell antwortet nicht");
const isSaved = () => until(() => document.querySelector(".a-saved").textContent === T["stand.gespeichert"], "Es wird nicht gespeichert");
const openLever = (id) => box(id).querySelector("summary").click();
const rangeOf = (id) => box(id).querySelector('input[type="range"]');
function drag(id, to) {
  rangeOf(id).value = String(to);
  rangeOf(id).dispatchEvent(new Event("input", { bubbles: true }));
}
const release = (id) => rangeOf(id).dispatchEvent(new Event("change", { bubbles: true }));
/** Ein Regler aus der Liste. @param {string} name Anfang seines Namens */
const take = (name) => [...document.querySelectorAll(".w-row")].find((node) => node.textContent.startsWith(name)).click();
const numberOf = async (id) => (await inAccount()).settings.values[id];

test("Regler, Grafik und Begründung stehen nebeneinander, und die Zahlen gehören zu diesem Vorschlag", async () => {
  await openDesk();
  await isDone();
  const { settings, steps: wanted } = await inAccount();
  assert.deepEqual(
    steps(),
    wanted.map(({ title }) => title),
  );
  assert.deepEqual(boxes(), [MEN, VAT], "das Paar ist eine einzige Karte");
  assert.equal(value(), monthsWith(settings.values));
  assert.ok(tile("ziel").textContent.includes(T["sehen.ziel"].replace("{jahr}", 2050).replace("{monate}", 12)));
  assert.ok(names().includes(T["sehen.vorschlag"]) && names().includes(T["sehen.ohne_aenderung"]) && names().includes(T["sehen.ziel_kurz"]));
  assert.equal(column().querySelector("h2").textContent, T["spalte.ziel"]);
  assert.ok(column().contains(field("goal.text")));
});

test("neben jedem Strich der Grafik steht genau sein Wert, auch bei Schritten von 2,5 und wenn alles null ist", async (context) => {
  await openDesk(); // die Seite lädt die Läufe einmal und behält sie, darum gelten die Zahlen an beiden Orten
  const { laeufe } = await import("../../../web/static/js/kern.js");
  const { quantities, runs } = SAMPLE.laeufe;
  const money = Object.keys(quantities).find((name) => quantities[name].unit === "chf_million");
  const kept = [...Object.values(runs), ...Object.values(laeufe.runs)].map((run) => [run.yearly, run.yearly[money]]);
  const setAll = (change) => {
    for (const [yearly, values] of kept) yearly[money] = change(values);
  };
  context.after(() => setAll((values) => values));
  const labels = () => [...document.querySelectorAll('.w-plot svg text[text-anchor="end"]')].map((node) => node.textContent);
  for (const [value, expected] of [
    [12000, ["0,0", "2,5", "5,0", "7,5", "10,0", "12,5"]], // 12 Milliarden Franken
    [0, ["0,0", "0,2", "0,4", "0,6", "0,8", "1,0"]],
  ]) {
    setAll((values) => values.map(() => value));
    await openDesk();
    await isDone();
    const choice = document.querySelector(`.w-see select[aria-label="${T["sehen.groesse"]}"]`);
    choice.value = money;
    choice.dispatchEvent(new Event("change", { bubbles: true }));
    assert.deepEqual(labels(), expected);
  }
});

test("ein geöffneter Regler kommt in der Spalte so zu liegen, dass sein Schieber zu sehen ist, und was schon ganz zu sehen ist, springt nicht", async (t) => {
  await openDesk();
  await isDone();
  const left = document.querySelector(".w-left");
  const place = { top: 0, slider: 0 };
  t.mock.method(window.Element.prototype, "getBoundingClientRect", function () {
    if (this === left) return { top: 60, bottom: 790 };
    if (this.matches('input[type="range"]')) return { top: place.slider - 40, bottom: place.slider };
    return { top: place.top, bottom: place.slider + 500 };
  });
  let asked = [];
  left.scrollTo = (wanted) => asked.push(wanted.top);
  const levers = [...document.querySelectorAll(".w-used .w-lever")];
  for (const [index, [what, top, slider, expected]] of [
    ["unter dem Rand: Der Kopf kommt zuoberst", 228, 930, [168]],
    ["über dem Rand, weil darüber eine Karte zuging: Der Kopf kommt zuoberst", -49, 653, [-109]],
    ["eine Karte, die nicht ganz Platz hat: Der Schieber zählt", 335, 1118, [336]],
    ["schon ganz zu sehen: nichts", 137, 700, []],
  ].entries()) {
    Object.assign(place, { top, slider });
    asked = [];
    const lever = levers[index % 2];
    lever.querySelector("summary").click();
    await until(() => lever.querySelector("details").open && !levers[(index + 1) % 2].querySelector("details").open, "Er geht nicht auf");
    await pause();
    assert.deepEqual(asked, expected, what);
  }
});

test("auf dem Handy rollt die ganze Seite, und ein Regler aus der Liste kommt unter der Grafik zu liegen, die oben stehen bleibt", async (t) => {
  Object.assign(screen, { isWide: false, isPhone: true });
  await openDesk();
  await isDone();
  for (const [name, height] of [
    [".a-head", 97],
    [".w-frame", 205],
  ]) {
    const node = document.querySelector(name);
    node.style.position = "sticky";
    Object.defineProperty(node, "offsetHeight", { value: height });
  }
  const place = {};
  t.mock.method(window.Element.prototype, "getBoundingClientRect", function () {
    return this.matches('input[type="range"]') ? { bottom: place.slider } : { top: place.top };
  });
  const asked = [];
  Object.assign(document.scrollingElement, { scrollTop: 900, scrollTo: ({ top }) => asked.push(top) });
  for (const [name, top, slider, expected] of [
    ["Einwanderungen", -492, -100, 900 - 492 - 302], // der Kopf kommt gleich unter die Grafik
    ["Kapital der AHV", 350, 1100, 900 + 300 + 8], // hat nicht beides Platz, zählt der Schieber
  ]) {
    Object.assign(place, { top, slider });
    asked.length = 0;
    take(name);
    await pause();
    assert.deepEqual([...new Set(asked)], [expected], name);
  }
  Object.assign(place, { top: 400, slider: 700 });
  asked.length = 0;
  take("Einwanderungen");
  await pause();
  assert.deepEqual(asked, [], "Was schon frei zu sehen ist, springt nicht");
});

test("eine Auswahl steuert alle drei Spalten", async () => {
  await openDesk();
  openLever(MEN);
  await pause();
  assert.ok(box(MEN).classList.contains("w-selected"));
  assert.equal(column().querySelector("h2").textContent, T["spalte.warum"]);
  assert.ok(field("m1.why") && field("m2.why") === null, "rechts steht nur diese Massnahme");
  assert.equal(document.querySelector(".w-papers h3").textContent, N["notizen.hier"].replace("{ort}", T["paar.referenzalter"]));
  assert.ok(
    document.querySelector(".w-papers").textContent.includes("Mit 67 ginge es auch ohne Mehrwertsteuer."),
    "die Notiz zum Regler liegt daneben",
  );
  openLever(VAT);
  await pause();
  assert.equal(box(MEN).querySelector("details").open, false, "offen ist immer nur eine Karte");
  assert.ok(field("m2.why") && field("m1.why") === null);
  document.querySelector('.w-step[data-step="m1"]').click();
  assert.ok(field("m1.why"));
});

test("ziehen: Die Grafik geht mit, in den Vorschlag kommt der Wert beim Loslassen, und «Zurück» nimmt den ganzen Zug zurück", async () => {
  await openDesk();
  await isDone();
  const before = await inAccount();
  openLever(VAT);
  for (const to of [2, 2.4, 2.8]) {
    drag(VAT, to);
    const shown = monthsWith({ ...before.settings.values, [VAT]: to });
    await until(() => value() === shown, `Bei ${to} geht die Zahl nicht mit`);
  }
  assert.equal(inHead("Zurücknehmen").disabled, true, "solange jemand zieht, ist nichts geändert");
  release(VAT);
  assert.equal(inHead("Zurücknehmen").disabled, false);
  await isSaved();
  const { settings } = await inAccount();
  assert.equal(settings.values[VAT].reform.value, 2.8);
  await isDone();
  assert.equal(value(), monthsWith(settings.values));
  hit("z", { ctrlKey: true, target: document.body });
  await isDone();
  assert.equal(value(), monthsWith(before.settings.values));
  await isSaved();
  assert.deepEqual((await inAccount()).settings, before.settings);
  assert.equal(inHead("Zurücknehmen").disabled, true, "es war ein einziger Schritt");
});

test("die Nachbarwerte des offenen Reglers sind schon gerechnet: Beim Ziehen steht das genaue Ergebnis gleich da, bei jeder Art von Karte", async () => {
  await openDesk();
  await isDone();
  for (const [id, to, name] of [
    [VAT, 2.5],
    [MEN, 68],
    ["immigration", 150_000, "Einwanderungen"],
    ["fund_start", 70_000, "Kapital der AHV"],
  ]) {
    if (name) take(name);
    else openLever(id);
    await until(() => box(id)?.querySelector("details").open, `${id} geht nicht auf`);
    const before = machine.asked.length;
    await until(() => machine.isIdle(), "Das Modell rechnet nicht im Voraus");
    drag(id, to);
    assert.ok(!see().classList.contains("w-old"), `${id}: die Zahl gilt sofort`);
    assert.equal(machine.asked.length, before, `${id}: beim Ziehen fragt niemand das Modell`);
    release(id);
    await isDone();
    await isSaved();
    assert.equal(value(), monthsWith((await inAccount()).settings.values), id);
  }
});

test("solange das Modell rechnet, steht nie eine alte Zahl als fertig da", async () => {
  await openDesk();
  await isDone();
  const old = value();
  openLever(VAT);
  machine.hold();
  drag(VAT, 3);
  release(VAT);
  await until(() => see().classList.contains("w-old"), "Die alte Zahl sieht aus wie eine fertige");
  assert.equal(value(), old, "sie steht noch da, aber blass");
  assert.ok(tile("ziel").querySelector(".w-value").textContent.endsWith(T["sehen.wartet"]), "und ein Vorleseprogramm sagt es dazu");
  assert.ok(document.querySelector(".w-plot svg").getAttribute("aria-label").startsWith(T["sehen.wartet"]));
  const { reform } = await until(() => numberOf(VAT).then((now) => now.reform.value === 3 && now), "Es wird nicht gespeichert");
  machine.release();
  await isDone();
  const { settings } = await inAccount();
  assert.equal(value(), monthsWith(settings.values));
  assert.equal(reform.value, 3);
});

test("wer mit der Tastatur arbeitet, bleibt, wo er ist: beim Szenario, beim Zeitraum, bei der Ansicht und in der Liste der Regler", async () => {
  await openDesk();
  await isDone();
  const pressed = (node, label) => [...node.querySelectorAll("button")].find((one) => one.textContent === label);
  const stays = async (button, what) => {
    button.focus();
    button.click();
    await isDone();
    assert.ok(document.activeElement === button && button.isConnected, what);
    assert.equal(button.getAttribute("aria-pressed"), "true", what);
  };
  await stays(pressed(document.querySelector(".w-left"), "BFS tief"), "Szenario");
  await stays(pressed(document.querySelector(".w-ranges"), "2040"), "Zeitraum");
  const row = [...document.querySelectorAll(".w-more .w-row")].find((node) => node.textContent.startsWith("Einwanderungen"));
  openLever(VAT);
  machine.hold();
  drag(VAT, 2.6);
  release(VAT);
  row.focus();
  machine.release();
  await isDone();
  assert.ok(document.activeElement === row && row.isConnected, "die Liste der Regler");
  await isSaved();
  const view = pressed(document.querySelector(".a-head"), T["darstellung.bild"]);
  view.focus();
  view.click();
  await until(() => view.getAttribute("aria-pressed") === "true", "Die Ansicht wechselt nicht");
  assert.ok(view.isConnected && document.activeElement !== document.body, "die Ansicht");
});

test("fehlt nur ein Rest zum Ziel, steht nie da, es fehlten null", async () => {
  await openDesk();
  await isDone();
  const { settings, goal } = await inAccount();
  const now = base.yearly.fund_ratio[25] + liftOf(settings.values);
  for (const [min, says] of [
    [now + 0.2, T["sehen.fehlt_wenig"]],
    [now + 50, T["sehen.fehlen"].replace("{zahl}", "6,0")],
    [now, T["sehen.erreicht"]],
  ]) {
    const { revision, title, draft } = await call("GET", `/documents/${G}`);
    draft.goal = { ...goal, tests: [{ ...goal.tests[0], min }] };
    await call("PUT", `/documents/${G}`, { revision, title, draft });
    document.dispatchEvent(new Event("visibilitychange")); // zurück vom Handy
    await until(() => tile("ziel").textContent.includes(says), `Es steht da: ${tile("ziel").textContent}, gesucht: ${says}`);
  }
});

test("solange das Modell noch nie gerechnet hat, steht an der Stelle der Zahl nichts, und nicht die Zahl ohne den Vorschlag", async () => {
  machine.hold();
  await openDesk();
  assert.ok(tile("ziel").querySelector(".w-wait"), "da steht noch keine Zahl");
  assert.ok(!value().includes(monthsWith({})));
  machine.release();
  await isDone();
  assert.equal(value(), monthsWith((await inAccount()).settings.values));
});

test("ein neuer Regler: gesucht mit einem Alltagswort, gestellt, und seine Massnahme steht rechts zum Begründen da", async () => {
  await openDesk(FIRST);
  assert.deepEqual([steps(), boxes()], [[], []]);
  assert.ok(document.querySelector(".w-used").textContent.includes(T["stellen.leer"]));
  hit("r", { target: document.body });
  const search = document.activeElement;
  assert.equal(search.getAttribute("aria-label"), T["stellen.suche"]);
  let found = null;
  for (const words of [T["paar.referenzalter"], "Referenzalter Frauen", "rentenalter"]) {
    search.value = words;
    search.dispatchEvent(new Event("input", { bubbles: true }));
    found = await until(() => document.querySelector(".w-found button"), `«${words}» findet nichts`);
    assert.ok(found.textContent.startsWith(T["paar.referenzalter"]), words);
  }
  found.click();
  await pause();
  assert.ok(box(MEN).querySelector("details").open);
  assert.ok(why().textContent.includes(T["warum.unberuehrt"]), "noch ist nichts verstellt");
  assert.deepEqual((await inAccount(FIRST)).settings.values, {});
  drag(MEN, 66);
  release(MEN);
  await pause();
  assert.deepEqual([steps(), boxes()], [[T["paar.referenzalter"]], [MEN]]);
  const [id] = [...document.querySelectorAll(".w-step")].map((node) => node.dataset.step);
  assert.ok(field(`${id}.why`), "rechts lässt sich gleich schreiben, warum");
  type(field(`${id}.why`), "Wir leben länger.");
  await isSaved();
  const { settings, steps: saved } = await inAccount(FIRST);
  assert.deepEqual(Object.keys(settings.values).sort(), [MEN, "reference_age_women"], "gespeichert sind zwei Werte");
  assert.deepEqual(saved[0].written_for, settings.values);
});

test("wer einen Regler nur ansieht, nimmt nichts mit, und wer ihn ohne ein Wort zurückstellt, auch nicht", async () => {
  await openDesk(FIRST);
  take("Mehrwertsteuer");
  await pause();
  assert.deepEqual(boxes(), [VAT]);
  take(T["paar.lohnbeitrag"]);
  await pause();
  assert.deepEqual(boxes(), ["contribution_rate_employee"]);
  drag("contribution_rate_employee", 0.05);
  release("contribution_rate_employee");
  await pause();
  assert.equal(steps().length, 1);
  [...box("contribution_rate_employee").querySelectorAll("button")].find((node) => node.textContent.startsWith("Heutiges Gesetz")).click();
  await pause();
  assert.deepEqual(steps(), []);
  await isSaved();
  assert.deepEqual((await inAccount(FIRST)).settings.values, {});
});

test("ein Paar lässt sich trennen und wieder verbinden", async () => {
  await openDesk();
  openLever(MEN);
  press(box(MEN), T["stellen.trennen"]);
  await pause();
  assert.deepEqual(boxes().slice(0, 2), [MEN, "reference_age_women"]);
  drag(MEN, 67);
  release(MEN);
  await isSaved();
  const { settings } = await inAccount();
  assert.deepEqual([settings.values[MEN].reform.value, settings.values.reference_age_women.reform.value], [67, 66]);
  press(box(MEN), T["stellen.koppeln"]);
  await isSaved();
  assert.equal((await numberOf("reference_age_women")).reform.value, 67, "wieder zusammen gilt der Wert des ersten");
  assert.deepEqual(boxes(), [MEN, VAT]);
});

test("ein Jahr der Grafik mit der Tastatur wählen, dort etwas notieren, und die Fahne führt wieder hin", async () => {
  await openDesk();
  await isDone();
  const chart = () => document.querySelector(".w-plot svg");
  chart().focus();
  hit("ArrowRight", { target: chart() });
  hit("ArrowRight", { target: chart() });
  const { settings } = await inAccount();
  const at = formatNumber((base.yearly.fund_ratio[26] + liftOf(settings.values)) * 0.12, 1);
  assert.ok(document.querySelector(".w-read").textContent.includes(`2051 ${T["sehen.vorschlag"]}: ${at} Monate`));
  hit("Enter", { target: chart() });
  type(document.activeElement, "Hier wird es knapp.");
  document.activeElement.blur();
  const note = await until(async () => (await callAll("/notes")).find(({ body }) => body === "Hier wird es knapp."), "Sie kommt nicht im Konto an");
  assert.deepEqual(
    [note.anchor, note.anchor_label, note.document, note.seen.words],
    ["jahr:fund_ratio@2051", "AHV-Fonds, Jahr 2051", G, `${at} Monate`],
  );
  openLever(MEN);
  const flag = await until(() => document.querySelector('.w-flag[data-year="2051"]'), "In der Grafik fehlt die Fahne");
  assert.equal(flag.getAttribute("aria-label"), T["sehen.notiz_jahr"].replace("{jahr}", 2051));
  hit("Enter", { target: flag });
  assert.ok(document.querySelector(".w-papers").textContent.includes("Hier wird es knapp."));
  assert.ok(field("m1.why"), "die Begründung daneben bleibt stehen");
});

test("ändert sich ein Wert, sagt die Notiz dazu, was damals galt", async () => {
  await openDesk();
  await isDone();
  openLever(VAT);
  box(VAT).querySelector(".r-note").click();
  type(document.activeElement, "Damit reicht es.");
  document.activeElement.blur();
  machine.hold(); // was dort eingestellt ist, weiss die Seite auch, solange das Modell noch rechnet
  drag(VAT, 2.5);
  release(VAT);
  const paper = () => [...document.querySelectorAll(".w-papers .n-paper")].find((node) => node.textContent.includes("Damit reicht es."));
  const words = await until(() => paper().querySelector(".n-news")?.textContent, "Die Notiz merkt es nicht");
  assert.ok(words.includes("1,7") && words.includes("2,5"));
  machine.release();
  await isDone();
});

test("der Text zu einer Massnahme sagt, für welchen Wert er geschrieben ist, bis die Person ihn bestätigt", async () => {
  await openDesk();
  openLever(MEN);
  await pause();
  assert.ok(document.querySelector(".w-stale") === null, "nur die Zahl zählt, wenn der Text nur sie nennt");
  drag(MEN, 67);
  release(MEN);
  const stale = await until(() => document.querySelector(".w-stale"), "Vom anderen Wert steht nichts da");
  assert.ok(stale.textContent.startsWith("Geschrieben für 66. Jetzt 67"));
  press(stale, T["warum.stimmt"]);
  await until(() => document.querySelector(".w-stale") === null, "Bestätigen ändert nichts");
  await isSaved();
  const [step] = (await inAccount()).steps;
  assert.equal(step.written_for[MEN].reform.value, 67);
});

test("eine eigene Annahme ist keine Massnahme: Sie steht für sich, die Seite sagt, womit die Grafik rechnet, und «BFS tief» nimmt weg, was nicht passt", async () => {
  await openDesk();
  await isDone();
  const own = document.querySelector(".w-own");
  assert.equal(own.hidden, true);
  take("Einwanderungen");
  await pause();
  assert.equal(column().querySelector("h2").textContent, T["spalte.modell"]);
  drag("immigration", 150_000);
  release("immigration");
  await isDone();
  assert.equal(column().querySelector("h2").textContent, T["spalte.eigene"]);
  assert.equal(steps().length, 2, "daraus wird keine Massnahme");
  assert.equal(own.textContent, T["sehen.eigene_annahmen"]);
  assert.match(column().textContent, /150’000 statt \d/, "rechts steht, womit die Person statt des Bundes rechnet");
  const card = document.querySelector("#u-pflege");
  card.closest(".annahmen").open = true;
  card.open = true;
  card.querySelectorAll(".annahme-wahl")[1].click();
  await isDone();
  assert.ok([...document.querySelectorAll(".w-used .w-row")].some((node) => node.dataset.lever === "annahme:pflege"));
  await isSaved();
  const { settings } = await inAccount();
  press(document.querySelector(".w-left"), "BFS tief");
  await isDone();
  await isSaved();
  const after = (await inAccount()).settings;
  assert.equal(after.scenario, "low");
  assert.equal(value(), monthsWith(after.values, SAMPLE.laeufe.runs.low));
  assert.equal(Object.keys(after.values).length <= Object.keys(settings.values).length, true);
});

test("damit kann das Modell nicht rechnen: Die Seite sagt warum, und es gilt wieder das Letzte, das ging", async () => {
  await openDesk();
  await isDone();
  const [before, good] = [value(), await inAccount()];
  machine.refuse = (values) => values[VAT]?.reform?.value === 3;
  openLever(VAT);
  drag(VAT, 3);
  release(VAT);
  const trouble = await until(() => document.querySelector(".w-middle > .a-situation:not([hidden])"), "Die Seite sagt nichts");
  assert.ok(trouble.textContent.includes(T["sehen.geht_nicht"]));
  assert.equal(value(), before);
  await isSaved();
  assert.deepEqual((await inAccount()).settings, good.settings);
  drag(VAT, 2);
  release(VAT);
  await isDone();
  assert.equal(trouble.hidden, true);
});

test("den jetzigen Stand als anderen Weg merken, dann weiter probieren", async () => {
  await openDesk();
  openLever(VAT);
  await pause();
  const { settings } = await inAccount();
  press(column(), T["warum.weiterer_weg"]);
  drag(VAT, 2.5);
  release(VAT);
  await isSaved();
  const { alternatives } = (await inAccount()).steps[1];
  assert.deepEqual(alternatives.at(-1).settings, settings);
  assert.ok(alternatives.at(-1).text.includes("1,7"));
});

test("ein Regler wechselt die Massnahme", async () => {
  await openDesk();
  openLever(VAT);
  await pause();
  const choice = document.querySelector(".w-belongs select");
  assert.equal(choice.value, "m2");
  choice.value = "m1";
  choice.dispatchEvent(new Event("change", { bubbles: true }));
  await isSaved();
  const [first, second] = (await inAccount()).steps;
  assert.deepEqual([first.levers, second.levers], [[MEN, "reference_age_women", VAT], []]);
  assert.equal(second.id, "m2", "die alte Massnahme hat einen Text und bleibt");
  assert.ok(field("m1.why"), "die Auswahl geht mit");
});

test("dasselbe als Tabelle: jedes Jahr der Grafik, mit und ohne den Vorschlag", async () => {
  await openDesk();
  await isDone();
  const table = document.querySelector(".w-table");
  table.open = true;
  table.dispatchEvent(new Event("toggle"));
  const rows = [...table.querySelectorAll("tbody tr")].map((row) => [...row.children].map((cell) => cell.textContent));
  assert.equal(rows.length, 46);
  assert.equal(rows[25][0], "2050");
  assert.equal(rows[25][1], value());
  assert.equal(rows[25][2], monthsWith({}));
});

test("wer noch nichts verstellt hat, liest in der Tabelle eine einzige Reihe", async () => {
  await openDesk(FIRST);
  await isDone();
  const table = document.querySelector(".w-table");
  table.open = true;
  table.dispatchEvent(new Event("toggle"));
  const row = [...table.querySelectorAll("tbody tr")][25];
  assert.deepEqual(
    [...row.children].map((cell) => cell.textContent),
    ["2050", monthsWith({})],
  );
});

test("andere Grössen in derselben Grafik, und die Notiz gehört zu ihnen", async () => {
  await openDesk();
  await isDone();
  const choice = document.querySelector(".w-chart-head select");
  choice.value = "expenditure";
  choice.dispatchEvent(new Event("change", { bubbles: true }));
  assert.ok(!names().includes(T["sehen.ziel_kurz"]) && !names().includes(T["sehen.richtwert"]));
  document.querySelector(".w-note").click();
  type(document.activeElement, "Zur Ausgabe.");
  const note = await until(async () => (await callAll("/notes")).find(({ body }) => body === "Zur Ausgabe."), "Sie kommt nicht im Konto an");
  assert.equal(note.anchor, "grafik:expenditure");
});

test("auf dem Handy steht die Grafik zuerst, und «Warum so?» geht darüber auf", async () => {
  screen.isWide = false;
  await openDesk();
  assert.ok(column() === null);
  openLever(MEN);
  press(box(MEN), T["stellen.warum"]);
  await pause();
  assert.ok(document.querySelector(".p-panel").contains(field("m1.why")));
  type(field("m1.why"), " Vom Handy.");
  document.querySelector(".p-panel button").click();
  await isSaved();
  assert.ok((await inAccount()).steps[0].why.endsWith(" Vom Handy."));
});

test("auf dem Handy hat jeder Teil neben den Reglern seinen Platz in der Reihe, keiner springt nach oben", async () => {
  const css = readFileSync(new URL("../../../web/static/css/plattform/flaeche.css", import.meta.url), "utf8");
  const phone = css.slice(css.indexOf("@media (max-width: 47.99rem) {"));
  const rules = [...phone.matchAll(/^ {2}([^{}]+) \{ ([^}]*) \}/gm)];
  const placed = rules.filter(([, , rule]) => rule.includes("order:")).map(([, selector]) => selector);
  const open = rules.filter(([, , rule]) => rule.includes("display: contents")).map(([, selector]) => selector);
  await openDesk();
  const lost = [];
  const visit = (node) => {
    for (const one of node.children) {
      if (open.some((selector) => one.matches(selector))) visit(one);
      else if (!one.matches(".nur-vorlesen") && !placed.some((selector) => one.matches(selector))) lost.push(one.className || one.localName);
    }
  };
  visit(document.querySelector(".w-desk"));
  assert.ok(placed.length > 4 && open.length > 1);
  assert.deepEqual(lost, []);
});

test("Quellen und Entscheide gehen in einem neuen Fenster auf, sonst lädt das Modell nachher wieder", async () => {
  await openDesk();
  const inWindow = document.createElement("dialog");
  inWindow.id = "woher";
  inWindow.innerHTML = '<a href="/annahmen.html">Annahmen</a>';
  document.body.append(inWindow);
  take("Einwanderungen");
  await pause();
  const origin = box("immigration").querySelector(".karte-herkunft");
  origin.open = true;
  origin.dispatchEvent(new Event("toggle"));
  await until(() => origin.querySelector("a"), "Die Karte nennt keine Quelle");
  const stay = (event) => event.preventDefault(); // der nachgebaute Browser geht sonst wirklich hin
  document.addEventListener("click", stay);
  for (const place of [".weiterrechnen", ".karte-herkunft", "#woher"]) {
    const link = [...document.querySelectorAll(`${place} a[href]`)].at(-1);
    link.click();
    assert.equal(link.target, "_blank", place);
  }
  document.removeEventListener("click", stay);
});

test("wer nur lesen darf, verstellt nichts, und der Kasten zeigt ihm trotzdem die richtige Zeile", async () => {
  await openDesk();
  await call("DELETE", `/documents/${G}`);
  type(field("goal.text"), "!");
  await until(() => document.querySelector(".w-set").disabled, "Die Regler sehen aus, als liessen sie sich stellen");
  const { label } = SAMPLE.annahmen.parameters.immigration_after_2055;
  document.querySelector(`.weiterrechnen button[aria-label^="${label}"]`).click();
  const { activeElement: row } = document;
  assert.ok(row.matches(".w-here") && row.querySelector(".regler-jahr").value === "2130");
});

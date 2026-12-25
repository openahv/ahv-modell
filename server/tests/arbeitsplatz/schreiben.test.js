// Schreiben im Bild der Begründung: Jeder Satz der Person ist ein Feld, keine Zahl des Modells ist eines. Was jemand tippt oder drückt, steht sofort im Dokument,
// lässt sich zurücknehmen, und das Bild zeigt danach genau den Inhalt.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, mock, test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";
import { problemInProposal } from "../../src/dokumente/vorschlag.js";

const window = new Window({ url: "https://openahv.test/arbeitsplatz" });
for (const name of ["document", "location", "Node", "CSS", "Event"])
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
globalThis.getSelection = () => window.getSelection();
const { document } = window;
document.body.dataset.root = "/";
const web = new URL("../../../web/", import.meta.url);
const yaml = (name) => parse(readFileSync(new URL(`texts/de/plattform/${name}.yaml`, web), "utf8"));
const SEARCH = {
  kinds: { quelle: "Quellen", entscheid: "Entscheide", annahme: "Annahmen" },
  words: {},
  entries: [
    { a: "quelle", t: "Bundesgesetz über die AHV (AHVG, SR 831.10)", u: "annahmen.html#q-ahvg", s: "Bund", k: "bundesgesetz uber die ahv" },
    { a: "entscheid", t: "C-1.4 Wirkung auf die AHV", u: "entscheide/C-1.html#c-1-4", s: "Wie gross?", k: "wirkung auf die ahv" },
    { a: "annahme", t: "Eine Annahme der AHV", u: "annahmen.html#p-x", s: "", k: "eine annahme der ahv" },
  ],
};
globalThis.fetch = async (address) => {
  const [, name] = /\/daten\/(.*)\.json$/.exec(address);
  if (name === "unsicher") return Response.json({ assumptions: [] });
  if (name === "suche") return Response.json(SEARCH);
  return Response.json(yaml(name.replace("plattform/texte-", "")));
};

const modules = "../../../web/static/js/plattform/";
const { showReasoning } = await import(`${modules}arbeitsplatz/bild.js`);
const { emptyProposal, LENGTH } = await import(`${modules}arbeitsplatz/inhalt.js`);
const { newDraft } = await import(`${modules}arbeitsplatz/speichern.js`);
const { openDevice } = await import(`${modules}arbeitsplatz/geraet.js`);
const { PROPOSALS } = await import(`${modules}beispiele.js`);
const RESULT = JSON.parse(readFileSync(new URL("ergebnis.json", import.meta.url), "utf8"));
const T = { ...yaml("begruendung"), ...yaml("arbeitsplatz") };
const MODEL = { version: "2.0.0", commit: "0".repeat(40), data_as_of: "2025-12-31" };

// Die Uhr steht still. Sonst entschiede das Tempo des Computers, was ein einziger Schritt zum Zurücknehmen ist.
mock.timers.enable({ apis: ["Date"], now: Date.now() });

let host = null;
let draft = null;
let shown = null;
const example = () => structuredClone(PROPOSALS.at(-1).content);
async function write(content, { view = "picture", result = structuredClone(RESULT) } = {}) {
  const device = await openDevice("p1", { own: false });
  draft = newDraft("proposal", { title: "Beispiel", draft: content }, { device, ask: () => new Promise(() => {}) });
  shown = await showReasoning(host, draft.content, result, { view, edit: draft });
  return draft;
}
// Der nachgebaute Browser räumt erst auf, wenn er zwischen zwei Aufgaben dazu kommt. Ohne diese Pause brauchte die letzte Prüfung über 2 GB.
const pause = () => new Promise((resolve) => setImmediate(resolve));
beforeEach(async () => {
  shown?.stop();
  await pause();
  host = document.createElement("main");
  document.body.replaceChildren(host);
});

const fields = () => [...host.querySelectorAll("[data-key]")];
const field = (place) => fields().find((node) => node.dataset.key === place) ?? null;
const button = (task) => [...host.querySelectorAll("[data-do]")].find((node) => node.dataset.do === task) ?? null;
const press = (task) => {
  const node = button(task);
  assert.ok(node, `Kein Knopf «${task}»`);
  node.focus();
  node.click();
};
/** Klickt wie eine Maus: Taste unten, der Fokus wechselt, Taste oben, Klick. Dazwischen darf im Bild nichts verrutschen. */
async function clickAway(node) {
  const before = host.innerHTML;
  const fire = (name) => node.dispatchEvent(new window.MouseEvent(name, { bubbles: true, cancelable: true }));
  fire("mousedown");
  leave();
  node.focus();
  await pause();
  assert.equal(host.innerHTML, before, "der Knopf ist nicht mehr dort, wo die Maus ihn drückte");
  fire("mouseup");
  node.click();
}
const here = () => document.activeElement?.dataset?.key ?? null;
const leave = () => document.activeElement?.blur?.();
/** Tippt ans Ende des Feldes, wie ein Browser: zuerst die Ankündigung, dann der Text, dann die Meldung. Gibt false zurück, wenn die Seite es nicht zuliess. */
function type(node, text, inputType = "insertText") {
  if (document.activeElement !== node) node.focus();
  const event = new window.InputEvent("beforeinput", { data: text, inputType, bubbles: true, cancelable: true });
  if (!node.dispatchEvent(event)) return false;
  if (node.lastChild?.nodeType === 3) node.lastChild.data += text;
  else node.append(document.createTextNode(text));
  node.dispatchEvent(new window.InputEvent("input", { bubbles: true }));
  return true;
}
/** Leert ein Feld wie Alles markieren und Löschen. Ein Browser lässt dabei oft ein <br> stehen. */
function empty(node) {
  node.focus();
  node.replaceChildren(document.createElement("br"));
  node.dispatchEvent(new window.InputEvent("input", { bubbles: true }));
}
const dialog = () => [...document.querySelectorAll("dialog[open]")].at(-1) ?? null;
const inDialog = (label) => [...dialog().querySelectorAll("button")].find((node) => node.textContent.trim().startsWith(label));
const until = async (check) => {
  for (let count = 0; count < 500; count += 1) {
    const found = check();
    if (found) return found;
    await pause();
  }
  return assert.fail("Das geschieht nie");
};

/** Jeder Ort, an dem in diesem Inhalt ein Text der Person steht oder stehen könnte. */
const placesOf = (content) => [
  "summary",
  "turning_point",
  "goal.text",
  "goal.why",
  ...["steps", "evidence", "side_effects", "objections", "open"].flatMap((kind) =>
    content[kind].flatMap(({ id }) =>
      Object.keys(LENGTH[kind])
        .filter((name) => name !== "url")
        .map((name) => `${id}.${name}`),
    ),
  ),
  ...content.steps.flatMap(({ alternatives }) => alternatives.flatMap(({ id }) => [`${id}.text`, `${id}.why_not`])),
]; // prettier-ignore

test("im Bild ist jeder Text der Person ein Feld, und jedes Feld ist ein Text der Person", async () => {
  await write(example());
  const places = new Set(placesOf(draft.content));
  const found = new Set(fields().map((node) => node.dataset.key));
  assert.deepEqual(
    [...places].filter((place) => !found.has(place)),
    [],
    "ohne Feld",
  ); // prettier-ignore
  const others = [...found].filter((place) => !places.has(place));
  assert.ok(
    others.every((place) => /^\+(objections|side_effects|open)(:m\d+)?\.text$|^(annahme|szenario|regler):[a-z_]+\.comment$/.test(place)),
    others.join(", "),
  );
  for (const node of fields()) assert.ok(node.getAttribute("aria-label").length > 3 && node.getAttribute("role") === "textbox", node.dataset.key);
});

test("in den neun Fragen kommt jeder Text der Person mindestens einmal vor", async () => {
  await write(example(), { view: "questions" });
  const found = new Set();
  const names = [...host.querySelectorAll("nav [data-do]")].map((node) => node.dataset.do);
  assert.equal(names.length, 9);
  for (const name of names) {
    press(name);
    for (const node of fields()) found.add(node.dataset.key);
    assert.doesNotMatch(host.textContent, /null|undefined|NaN|\[object/, name);
  }
  // Den Titel einer Massnahme schreibt, wer sie anlegt. Belege ohne Massnahme und ohne Ziel stehen im Bild
  const missing = placesOf(draft.content).filter((place) => !found.has(place) && !/^m\d+\.title$/.test(place));
  assert.deepEqual(missing, []);
});

test("tippen: Es steht sofort im Dokument, das Feld bleibt dasselbe, und Strg Z nimmt es ganz zurück", async () => {
  await write(example());
  const node = field("m1.why");
  const before = draft.content.steps[0].why;
  for (const letter of " Und das ist gut.") type(node, letter);
  assert.equal(draft.content.steps[0].why, `${before} Und das ist gut.`);
  assert.ok(field("m1.why") === node && document.activeElement === node);
  const key = new window.KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true, cancelable: true });
  node.dispatchEvent(key);
  assert.ok(key.defaultPrevented, "sonst nähme der Browser im Feld noch etwas anderes zurück");
  assert.equal(draft.content.steps[0].why, before);
  assert.equal(field("m1.why").textContent, before);
  assert.equal(here(), "m1.why");
  node.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Z", ctrlKey: true, shiftKey: true, bubbles: true }));
  assert.equal(draft.content.steps[0].why, `${before} Und das ist gut.`);
});

test("der erste Buchstabe legt den Einwand an, und wer nichts schreibt, hinterlässt nichts", async () => {
  await write(example());
  const count = draft.content.objections.length;
  const node = field("+objections.text");
  node.focus();
  leave();
  assert.equal(draft.content.objections.length, count);
  assert.equal(draft.canUndo, false);
  type(node, "E");
  type(document.activeElement, "s kommt zu spät.");
  const added = draft.content.objections.at(-1);
  assert.deepEqual([added.text, added.step], ["Es kommt zu spät.", null]);
  assert.ok(document.activeElement === node, "die Schreibmarke blieb im selben Feld");
  assert.ok(button(`remove ${added.id}`), "die Knöpfe zum neuen Einwand stehen schon da");
  shown.undo();
  assert.equal(draft.content.objections.length, count);
  assert.equal(draft.canUndo, false, "alles zusammen war ein Schritt");

  press("add open");
  const id = draft.content.open.at(-1).id;
  assert.equal(here(), `${id}.text`);
  leave();
  assert.ok(!draft.content.open.some((one) => one.id === id));
  assert.equal(draft.canUndo, false, "ein leerer Platz ist kein Schritt");

  press("add objections m1");
  const other = draft.content.objections.at(-1);
  assert.equal(other.step, "m1");
  type(document.activeElement, "Anders.");
  leave();
  assert.ok(draft.content.objections.some((one) => one.id === other.id));
});

test("ein leeres Feld zeigt wieder seine Frage, auch wenn der Browser einen Umbruch stehen liess", async () => {
  await write(example());
  const node = field("g1.answer");
  empty(node);
  assert.equal(node.childNodes.length, 0);
  assert.equal(draft.content.objections[0].answer, "");
  assert.equal(node.getAttribute("data-question"), T["frage.answer"]);
  type(node, "Neu  \n\n");
  leave();
  assert.equal(draft.content.objections[0].answer, "Neu", "Leerzeichen und Zeilen am Schluss sind kein Text");
  assert.equal(field("g1.answer").textContent, "Neu");
});

test("eine Zahl des Modells steht fest im Satz: Sie lässt sich löschen, aber nicht überschreiben", async () => {
  await write(example());
  const node = field("m2.why");
  const [mark] = node.querySelectorAll("[data-mark]");
  assert.equal(mark.getAttribute("contenteditable"), "false");
  assert.equal(mark.textContent, "0,22");
  mark.textContent = "99";
  type(node, " Neu.");
  assert.match(draft.content.steps[1].why, /noch \[\[need vat_points m1 2050\]\] Punkte.* Neu\.$/, "gespeichert wird die Marke, nie die Zahl");
  leave();
  shown.update(draft.content, structuredClone(RESULT));
  assert.equal(field("m2.why").querySelector("[data-mark]").textContent, "0,22");
  // Nirgends steht ein Feld in dem, was das Modell rechnet. Einzige Ausnahme sind die sandfarbenen Kästen darin
  const wrong = [...host.querySelectorAll(".r-model [data-key], .r-fall [data-key], .r-pay [data-key]")].filter((one) => !one.closest(".r-affected"));
  assert.equal(wrong.length, 0);
  assert.equal(host.querySelectorAll("input, textarea").length, 0);
});

test("ein volles Feld nimmt nichts mehr an und sagt es", async () => {
  const content = example();
  content.summary = "x".repeat(LENGTH.summary - 3);
  await write(content);
  assert.equal(type(field("summary"), "abc"), true);
  assert.equal(type(field("summary"), "d"), false);
  assert.equal(draft.content.summary.length, LENGTH.summary);
  assert.ok(document.querySelector(".p-toast").textContent.includes(T["schreiben.voll"].replace("{zahl}", LENGTH.summary)));
  // Beim Zusammensetzen eines Buchstabens lässt sich nichts verhindern. Gespeichert wird trotzdem nie zu viel
  field("summary").lastChild.data += "é";
  field("summary").dispatchEvent(new window.InputEvent("input", { bubbles: true }));
  assert.equal(draft.content.summary.length, LENGTH.summary);
  type(field("m1.title"), "\n", "insertParagraph");
  assert.doesNotMatch(draft.content.steps[0].title, /\n/, "ein Titel hat eine Zeile");
  const place = "+objections.text";
  assert.equal(type(field(place), "y".repeat(LENGTH.objections.text + 1)), false);
  assert.ok(field(place));
});

test("aus einem Feld heraus auf einen Knopf darunter klicken: Bis der Klick da ist, verrutscht nichts, danach ist aufgeräumt", async () => {
  await write(example());
  const helper = () => host.querySelector(".r-number-button");
  const { id } = draft.content.evidence.find(({ certainty }) => certainty !== 1);
  type(field(`${id}.says`), " ");
  assert.ok(helper());
  await clickAway(button(`rate ${id} 1`));
  assert.equal(draft.content.evidence.find((entry) => entry.id === id).certainty, 1);
  await until(() => !helper());
  assert.ok(!draft.content.evidence.find((entry) => entry.id === id).says.endsWith(" "), "das Leerzeichen am Schluss ist kein Text");

  const count = draft.content.open.length;
  press("add open");
  assert.equal(draft.content.open.length, count + 1);
  const isMain = draft.content.objections.find((entry) => entry.id === "g2").main;
  await clickAway(button("main g2"));
  assert.notEqual(draft.content.objections.find((entry) => entry.id === "g2").main, isMain);
  await until(() => draft.content.open.length === count);
});

test("aus einem Feld heraus auf «Zurück» klicken: Danach geht «Vor», das Aufräumen kommt nicht dazwischen", async () => {
  await write(example());
  const node = field("goal.why");
  type(node, " Hallo ");
  const before = draft.content.goal.why;
  draft.change(
    (now) => {
      now.draft.turning_point = "Etwas anderes.";
    },
    { key: "turning_point" },
  );
  type(node, "Welt ");
  const after = draft.content.goal.why;
  const back = document.body.appendChild(document.createElement("button"));
  back.addEventListener("click", () => shown.undo());
  await clickAway(back);
  await pause();
  await pause();
  assert.equal(draft.content.goal.why, before);
  draft.redo();
  assert.equal(draft.content.goal.why, after);
});

test("weglegen nimmt den Fokus nicht mit, und «Rückgängig» holt alles wieder", async () => {
  await write(example());
  const before = structuredClone(draft.content);
  press("remove g1");
  assert.ok(!draft.content.objections.some(({ id }) => id === "g1"));
  assert.equal(document.activeElement.dataset.do, "add objections m1");
  [...document.querySelectorAll(".p-toast button")].at(-1).click();
  assert.deepEqual(draft.content, before);
  assert.ok(field("g1.text"));
});

test("umordnen, belegen, beurteilen, zuordnen: Jeder Knopf tut, was er sagt", async () => {
  await write(example());
  press("down m1");
  assert.deepEqual(
    draft.content.steps.map(({ id }) => id),
    ["m2", "m1"],
  );
  assert.deepEqual(
    [...host.querySelectorAll(".r-step")].map((node) => node.dataset.spot),
    ["m2", "m1"],
  );
  assert.equal(document.activeElement.dataset.do, "down m1", "der Fokus wandert mit");
  const evidence = draft.content.steps[0].evidence[0];
  const known = () => draft.content.evidence.find(({ id }) => id === evidence);
  press(`rate ${evidence} 2`);
  assert.equal(known().certainty, 2);
  assert.equal(button(`rate ${evidence} 2`).getAttribute("aria-pressed"), "true");
  press(`rate ${evidence} 2`);
  assert.equal(known().certainty, null);
  press("main g2");
  assert.deepEqual(
    draft.content.objections.filter(({ main }) => main).map(({ id }) => id),
    ["g2"],
  ); // prettier-ignore
  const ref = draft.content.assumptions[0].ref;
  const level = draft.content.assumptions[0].certainty;
  press(`judge ${ref}`);
  assert.equal(draft.content.assumptions[0].certainty, level === 4 ? null : level + 1);
  const choice = host.querySelector("select[data-assign]");
  choice.value = "m2";
  choice.dispatchEvent(new window.Event("change", { bubbles: true }));
  assert.equal(draft.content.side_effects.find(({ id }) => id === choice.dataset.assign).step, "m2");
  choice.value = "";
  choice.dispatchEvent(new window.Event("change", { bubbles: true }));
  assert.equal(draft.content.side_effects.find(({ id }) => id === choice.dataset.assign).step, null);
  assert.equal(host.querySelector(`select[data-assign=${choice.dataset.assign}]`).value, "");
});

test("eine Massnahme mit Reglern lässt sich hier nicht weglegen, eine in Worten schon", async () => {
  await write(example());
  assert.ok(button("remove m1") === null);
  press("add steps");
  const { id } = draft.content.steps.at(-1);
  type(document.activeElement, "Mehr Kontrolle");
  assert.equal(draft.content.steps.at(-1).title, "Mehr Kontrolle");
  press(`remove ${id}`);
  assert.equal(draft.content.steps.length, 2);
});

test("das Ziel: ein Vorschlag mit einem Klick, eigene Zahlen im Fenster", async () => {
  const content = example();
  content.goal.tests = [];
  await write(content);
  press("goal fund");
  assert.deepEqual(draft.content.goal.tests, [{ quantity: "fund_ratio", year: 2050, min: 100 }]);
  press("goal edit");
  const [year, months] = dialog().querySelectorAll("input");
  assert.deepEqual([year.value, months.value], ["2050", "12"]);
  for (const [input, value] of [
    [year, "2045"],
    [months, "9"],
  ]) {
    input.value = value;
    input.dispatchEvent(new window.Event("change", { bubbles: true }));
  }
  assert.deepEqual(draft.content.goal.tests, [{ quantity: "fund_ratio", year: 2050, min: 100 }], "noch nichts übernommen");
  inDialog(T["ziel.nie_dazu"]).click();
  inDialog(T["ziel.fertig"]).click();
  assert.deepEqual(draft.content.goal.tests, [
    { quantity: "fund_ratio", year: 2045, min: 75 },
    { landmark: "fund_used_up_first", never_until: 2130 },
  ]);
  assert.equal(problemInProposal(draft.content), null);
  shown.undo();
  assert.equal(draft.content.goal.tests.length, 1);
});

test("ein Beleg: aus der Liste von OpenAHV, aus dem Vorschlag oder ein eigener", async () => {
  await write(example());
  press("evidence m1");
  const search = await until(() => dialog()?.querySelector("input[type=search]"));
  search.value = "ahv";
  search.dispatchEvent(new window.Event("input", { bubbles: true }));
  const hits = await until(() => (dialog().querySelectorAll(".r-choices li").length ? [...dialog().querySelectorAll(".r-choices li button")] : null));
  assert.equal(hits.length, 2, "Annahmen sind keine Belege");
  hits[0].click();
  const law = draft.content.evidence.at(-1);
  assert.deepEqual([law.ref, law.kind, draft.content.steps[0].evidence.at(-1)], ["quelle:ahvg", "law", law.id]);
  assert.equal(here(), `${law.id}.says`, "weiter geht es bei «Was steht dort?»");

  press("evidence goal");
  await until(() => dialog());
  inDialog(T["beleg.schon_da"]).click();
  [...dialog().querySelectorAll(".r-choices li button")].at(-1).click();
  assert.equal(draft.content.goal.evidence.at(-1), law.id);
  assert.equal(draft.content.evidence.filter(({ ref }) => ref === "quelle:ahvg").length, 1, "derselbe Beleg, nicht eine Kopie");

  press("evidence g1");
  await until(() => dialog());
  inDialog(T["beleg.eigener"]).click();
  const [name, link] = dialog().querySelectorAll("input");
  name.value = "Studie";
  link.value = "javascript:alert(1)";
  inDialog(T["beleg.nehmen"]).click();
  assert.ok(dialog(), "ein Link, der nicht mit https beginnt, geht nicht");
  link.value = "https://beispiel.test/studie.pdf";
  inDialog(T["beleg.nehmen"]).click();
  assert.deepEqual([draft.content.evidence.at(-1).url, draft.content.evidence.at(-1).short], ["https://beispiel.test/studie.pdf", "Studie"]);
  assert.equal(problemInProposal(draft.content), null);
});

test("eine Zahl des Modells einfügen: dort, wo zuletzt geschrieben wurde", async () => {
  await write(example());
  const node = field("g2.answer");
  type(node, "Das sind ");
  document.querySelector("[data-do=number]").click();
  const [what, run] = dialog().querySelectorAll("select");
  assert.ok(dialog().textContent.includes("Heute steht dort: 13,3 Monate"), dialog().textContent);
  run.value = "ohne";
  run.dispatchEvent(new window.Event("input", { bubbles: true }));
  what.value = "leer";
  what.dispatchEvent(new window.Event("input", { bubbles: true }));
  assert.ok(dialog().textContent.includes("2045"));
  inDialog(T["zahl.einfuegen"]).click();
  assert.match(draft.content.objections[1].answer, /^Das sind \[\[m fund_used_up_first ohne\]\]/);
  assert.equal(problemInProposal(draft.content), null);
  leave();
  assert.equal(field("g2.answer").querySelector("[data-mark]").textContent, "2045");
});

test("was ein anderes Gerät schreibt, erscheint, ohne das Feld anzufassen, in dem jemand gerade ist", async () => {
  await write(example());
  const node = field("m1.why");
  type(node, " Meins.");
  draft.change((now) => {
    now.draft.objections[0].text = "Vom anderen Gerät.";
  });
  assert.equal(field("g1.text").textContent, "Vom anderen Gerät.");
  assert.ok(document.activeElement === node && field("m1.why") === node);
  assert.match(node.textContent, / Meins\.$/);
});

test("ein leerer Vorschlag: alles lässt sich von hier aus füllen, auch ohne Ergebnis", async () => {
  await write(emptyProposal(MODEL), { result: null });
  type(field("goal.text"), "Der Fonds bleibt gefüllt.");
  press("add steps");
  type(document.activeElement, "Rentenalter 66");
  const { id } = draft.content.steps[0];
  type(field(`${id}.why`), "Weil wir länger leben.");
  type(field(`+objections:${id}.text`), "Schwere Arbeit.");
  type(field("+side_effects.text"), "Mehr Kosten bei der IV.");
  type(field("+open.text"), "Wie viele arbeiten länger?");
  type(field("turning_point"), "Wenn die Löhne stark steigen.");
  type(field("summary"), "Alle arbeiten ein Jahr länger.");
  leave();
  const { goal, steps, objections, side_effects, open, turning_point, summary } = draft.content;
  assert.deepEqual(
    [goal.text, steps[0].title, steps[0].why, objections[0].text, objections[0].step, side_effects[0].text, open[0].text, turning_point, summary],
    [
      "Der Fonds bleibt gefüllt.",
      "Rentenalter 66",
      "Weil wir länger leben.",
      "Schwere Arbeit.",
      id,
      "Mehr Kosten bei der IV.",
      "Wie viele arbeiten länger?",
      "Wenn die Löhne stark steigen.",
      "Alle arbeiten ein Jahr länger.",
    ],
  );
  assert.equal(problemInProposal(draft.content), null);
});

test("«Später» geht weiter und merkt es sich, der Fokus steht bei der neuen Frage", async () => {
  const content = example();
  content.goal.text = "";
  await write(content, { view: "questions" });
  press("later goal");
  assert.equal(document.activeElement.textContent, T["gross.why"]);
  assert.ok(button("question goal").textContent.includes(T["stand.spaeter"]));
  assert.ok(button("question why").textContent.includes(T["stand.da"]));
  press("view picture");
  assert.equal(shown.view, "picture");
});

test("zweihundert zufällige Handgriffe: immer gültig, das Bild zeigt genau den Inhalt, und zurück führt der Weg bis an den Anfang", async () => {
  let seed = 11;
  const random = (limit) => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % limit;
  };
  const pick = (list) => list[random(list.length)];
  /** Dasselbe Bild, ganz neu gezeichnet. */
  async function freshView() {
    const still = { content: draft.content, subscribe: () => () => {} };
    const other = document.createElement("div");
    const one = await showReasoning(other, draft.content, structuredClone(RESULT), { view: shown.view, edit: still });
    one.stop();
    return other.querySelector(`.r-view-${shown.view}`);
  }
  /** Die erste Stelle, an der sich zwei Bäume unterscheiden, zum Lesen im Fehler. */
  function differenceOf(one, other) {
    if (one.isEqualNode(other)) return null;
    for (const [index, child] of [...one.childNodes].entries()) {
      const inner = other.childNodes[index] && differenceOf(child, other.childNodes[index]);
      if (inner) return inner;
    }
    return `${(one.outerHTML ?? one.data).slice(0, 400)} | ${(other.outerHTML ?? other.data).slice(0, 400)}`;
  }
  for (const start of [example(), emptyProposal(MODEL)]) {
    await write(start);
    const first = structuredClone(draft.content);
    let steps = 0;
    for (let round = 0; round < 100; round += 1) {
      const what = random(10);
      if (what < 4) type(pick(fields()), pick(["Text", " und mehr", ".", "\n", "é"]));
      else if (what < 5) empty(pick(fields()));
      else if (what < 6) pick([shown.undo, shown.redo])();
      else {
        const buttons = [...host.querySelectorAll("[data-do]")].filter(
          (node) => !node.disabled && !/^(evidence|goal edit|number|view|cases)/.test(node.dataset.do),
        );
        const node = pick(buttons);
        node.focus();
        node.click();
      }
      steps += 1;
      await pause();
      assert.equal(problemInProposal(draft.content), null, `Schritt ${steps}`);
      if (round % 10 === 9) {
        leave();
        const wanted = await freshView();
        const now = host.querySelector(`.r-view-${shown.view}`).cloneNode(true);
        for (const extra of now.querySelectorAll("[data-extra]")) extra.remove();
        for (const one of [now, wanted]) {
          one.normalize(); // ein leerer Textknoten ist nichts
          one.removeAttribute("tabindex");
        }
        for (const one of [...now.querySelectorAll("details"), ...wanted.querySelectorAll("details")]) one.open = false;
        if (!now.isEqualNode(wanted))
          assert.fail(`Nach ${steps} Schritten zeigt das Bild etwas anderes als der Inhalt: ${differenceOf(now, wanted)}`);
      }
    }
    leave();
    while (draft.canUndo) {
      shown.undo();
      await pause();
    }
    assert.deepEqual(draft.content, first);
  }
});

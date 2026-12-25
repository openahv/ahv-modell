// Private Notizen am Arbeitsplatz, im nachgebauten Browser und mit echten Klicks: ein Blatt entsteht beim Schreiben, hängt an seinem Ort, findet ihn wieder
// und sagt, was sich dort geändert hat.

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  call,
  callAll,
  column,
  field,
  FIRST,
  G,
  inHead,
  MODEL,
  N,
  open as openPage,
  pause,
  press,
  preview,
  screen,
  T,
  type,
  until,
} from "./werkbank.js";

let page = null;
async function open(options) {
  page = await openPage(`#${G}/bild`, options);
  await until(() => document.querySelector(".r-objection .r-note"), "Der Vorschlag öffnet sich nicht");
}

const papers = () => [...column().querySelectorAll(".n-list .n-text")].map((node) => node.textContent);
const fresh = () => [...column().querySelectorAll("[data-key]")].find((node) => node.dataset.key === "+");
const paperWith = (text) => [...column().querySelectorAll(".n-paper")].find((node) => node.textContent.includes(text));
const mark = (spot) => document.querySelector(`[data-do="note ${spot}"]`);
const inAccount = () => callAll("/notes");

test("eine Notiz zu einem Einwand: Sie entsteht beim Schreiben, die Marke wird gelb, und nach dem Neuladen ist sie noch da", async () => {
  await open();
  const spot = document.querySelector(".r-objection").dataset.spot;
  assert.equal(mark(spot).classList.contains("r-has-note"), false);
  mark(spot).click();
  assert.ok(document.activeElement === fresh(), "der Fokus steht im leeren Blatt");
  type(fresh(), "N");
  await pause();
  assert.ok(
    document.activeElement.dataset.key !== "+" && document.activeElement.textContent === "N",
    "beim ersten Buchstaben bleibt die Schreibmarke",
  );
  type(document.activeElement, "achfragen");
  document.activeElement.blur();
  assert.equal(papers()[0], "Nachfragen");
  assert.equal(fresh().textContent, "", "darüber liegt wieder ein leeres Blatt");
  assert.ok(mark(spot).classList.contains("r-has-note"));
  await until(async () => (await inAccount()).some(({ body }) => body === "Nachfragen"), "Die Notiz kommt nie im Konto an");
  const note = (await inAccount()).find(({ body }) => body === "Nachfragen");
  assert.deepEqual([note.anchor, note.document, note.model.commit], [`baustein:${spot}`, G, MODEL.commit]);
  assert.ok(note.anchor_label.startsWith("Einwand: "));
});

test("löschen lässt sich zurücknehmen, mit der Meldung und mit Strg Z", async () => {
  await open();
  inHead("Notizen, 2 zu diesem Vorschlag").click();
  const text = "Mit 67 ginge es auch ohne Mehrwertsteuer. Nochmals prüfen.";
  press(paperWith(text), N["blatt.loeschen"]);
  assert.equal(paperWith(text), undefined);
  await page.says(N["blatt.geloescht"]);
  document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true, cancelable: true }));
  assert.ok(paperWith(text));
  await pause();
  press(paperWith(text), N["blatt.loeschen"]);
  await until(async () => !(await inAccount()).some(({ body }) => body === text), "Sie bleibt im Konto");
  document.querySelector(".p-toast button").click();
  await until(async () => (await inAccount()).some(({ body }) => body === text), "Sie kommt nicht zurück");
});

test("aus einer leer geschriebenen Notiz in ein anderes Feld klicken: Sie verschwindet erst nach dem Klick, und der Fokus bleibt im neuen Feld", async () => {
  await open();
  mark("goal").click();
  const node = [...column().querySelectorAll("[data-key]")].find((one) => one.textContent.startsWith("Ohne Änderung ist hier"));
  node.focus();
  node.replaceChildren();
  node.dispatchEvent(new Event("input", { bubbles: true }));
  const next = field("goal.text");
  assert.ok(!column().contains(next));
  const fire = (name) => next.dispatchEvent(new window.MouseEvent(name, { bubbles: true, cancelable: true }));
  fire("mousedown");
  node.dispatchEvent(new window.FocusEvent("focusout", { bubbles: true, relatedTarget: next })); // so meldet es ein Browser
  next.focus();
  await pause();
  assert.ok(node.isConnected, "solange die Taste unten ist, verrutscht nichts");
  fire("mouseup");
  next.click();
  await until(() => !node.isConnected);
  assert.ok(document.activeElement === next, "niemand nimmt der Person das Feld weg, in das sie geklickt hat");
});

test("ein leeres Blatt hinterlässt nichts, und wer eine Notiz leer schreibt, löscht sie", async () => {
  await open();
  mark("goal").click();
  type(fresh(), "x");
  await pause();
  document.activeElement.replaceChildren();
  document.activeElement.dispatchEvent(new Event("input", { bubbles: true }));
  document.activeElement.blur();
  assert.equal(mark("goal").classList.contains("r-has-note"), false);
  const node = [...column().querySelectorAll("[data-key]")].find((one) => one.textContent.startsWith("Ohne Änderung ist hier"));
  node.focus();
  node.replaceChildren();
  node.dispatchEvent(new Event("input", { bubbles: true }));
  await pause();
  node.blur();
  assert.equal(papers().length, 1);
  document.querySelector(".p-toast button").click();
  const text = "Ohne Änderung ist hier das Geld aufgebraucht.";
  assert.ok(papers().includes(text), "der Text von vorhin ist wieder da");
  await until(() => document.querySelector(".a-saved").textContent === T["stand.gespeichert"], "Es ist nie gespeichert");
  assert.equal((await inAccount()).filter(({ body }) => body === text).length, 1);
});

test("der Ort fehlt oder heisst neu: Die Notiz bleibt und sagt es, und sie rutscht nirgends hin", async () => {
  preview.reset();
  await open();
  const note = (anchor, body, more = {}) =>
    call("PUT", `/notes/${crypto.randomUUID()}`, {
      anchor,
      anchor_label: body,
      body,
      model: { version: "1.0.0", commit: "1".repeat(40) },
      revision: 0,
      ...more,
    });
  await note("quelle:alt", "Umgezogene Quelle");
  await note("quelle:weg", "Verschwundene Quelle");
  await note("regler:gibt_es_nicht", "Verschwundener Regler");
  await note("baustein:g99999", "Weggelegter Einwand", { document: G });
  const quote = (text) => ({ anchor_detail: { quote: text, before: "", after: "" } });
  await note("text:index#erster", "Alter Satz", quote("Ohne Reform ist der AHV-Fonds 2049 leer."));
  await note("text:index#erster", "Gleicher Satz", quote("Ohne Reform ist das Geld im AHV-Fonds 2045 aufgebraucht."));
  await note("text:index#dritter", "Verschwundener Abschnitt", quote("Es war einmal."));
  await open({ keep: true });
  (await until(() => inHead("Notizen, 3 zu diesem Vorschlag"), "Die Zahl im Kopf stimmt nicht")).click();
  press(column(), N["notizen.alle"].replace("{zahl}", "10"));
  const says = (body) => paperWith(body).querySelector(".n-news")?.textContent ?? "";
  await until(() => says("Alter Satz"), "Von der Änderung steht nichts da");
  assert.equal(says("Umgezogene Quelle"), "");
  assert.equal(says("Gleicher Satz"), "");
  for (const body of ["Verschwundene Quelle", "Verschwundener Regler", "Weggelegter Einwand", "Verschwundener Abschnitt"])
    assert.equal(says(body), N["seither.ort_weg"], body);
  assert.ok(says("Alter Satz").includes("Heute: «Ohne Reform ist das Geld im AHV-Fonds 2045 aufgebraucht.»"));
  press(paperWith("Alter Satz"), N["seither.passt"]);
  await until(() => says("Alter Satz") === "", "«Passt noch» ändert nichts");
  const saved = await until(async () => (await inAccount()).find(({ body, revision }) => body === "Alter Satz" && revision > 1), "Es kommt nicht an");
  assert.equal(saved.anchor_detail.quote, "Ohne Reform ist das Geld im AHV-Fonds 2045 aufgebraucht.");
});
test("zum Ort springen: ein Teil dieses Vorschlags, ein anderer Vorschlag, eine Quelle", async () => {
  await open();
  mark("m1").click();
  type(fresh(), "Zum Schritt");
  document.activeElement.blur();
  await pause();
  inHead("Notizen").click();
  paperWith("Zum Schritt").querySelector(".n-place").click();
  assert.equal(document.activeElement.dataset.key, "m1.title");
  press(column(), N["notizen.alle"].replace("{zahl}", "4"));
  paperWith("Warum der Satz bei der Kürzung").querySelector(".n-place").click();
  await until(() => column().textContent.includes("Beim Bezug kommt es ganz an."), "Der Entscheid geht nicht daneben auf");
});

test("beim Ziel steht nur, was zu diesem Vorschlag gehört, nie die Notiz zum Ziel eines anderen Vorschlags", async () => {
  await open();
  const model = { version: MODEL.version, commit: MODEL.commit };
  for (const [body, document] of [
    ["Zum anderen Ziel", FIRST],
    ["Zu diesem Ziel", G],
  ])
    await call("PUT", `/notes/${crypto.randomUUID()}`, { anchor: "baustein:goal", anchor_label: "Ziel", body, document, model, revision: 0 });
  await open({ keep: true });
  mark("goal").click();
  const here = () => [...column().querySelectorAll(".n-here .n-list .n-text")].map((node) => node.textContent);
  await until(() => here().length, "Die Notiz fehlt");
  assert.deepEqual(here(), ["Zu diesem Ziel"]);
  assert.equal(mark("goal").getAttribute("aria-label").includes("2"), false, "auch die Marke zählt nur die eigene");
});

test("ein volles Blatt nimmt nichts mehr an und sagt, wie viel Platz hat", async () => {
  await open();
  mark("goal").click();
  type(fresh(), "x".repeat(4000));
  await pause();
  const more = new window.InputEvent("beforeinput", { inputType: "insertText", data: "y", bubbles: true, cancelable: true });
  document.activeElement.dispatchEvent(more);
  assert.equal(more.defaultPrevented, true);
  await page.says(N["blatt.voll"].replace("{zahl}", "4000"));
});

test("hat eine Notiz im Konto keinen Platz mehr, steht bei den Notizen, wo sie liegt und was hilft", async (t) => {
  await open();
  const { HANDLERS, Refusal } = await import("../../../web/static/js/plattform/attrappe.js");
  const { mock } = t.mock.method(HANDLERS, "saveNote", () => {
    throw new Refusal("too_large", { field: "space" });
  });
  mark("goal").click();
  type(fresh(), "Kein Platz");
  const hint = () => column().querySelector(".n-notes .hinweis")?.textContent ?? "";
  await until(() => hint().startsWith(N["konto_voll.platz"]), "Der Hinweis fehlt");
  // Vom vorigen Test ist hier noch ein Fenster offen. Dann sichert nur jenes auf dem Gerät
  assert.ok(hint().endsWith(N["konto_voll.geraet"]) || hint().endsWith(N["konto_voll.fenster"]), hint());
  assert.ok(papers().includes("Kein Platz") || document.activeElement.textContent === "Kein Platz", "der Text steht noch da");
  mock.restore();
  type(document.activeElement, ".");
  await until(() => hint() === "", "Der Hinweis bleibt stehen, obwohl die Notiz im Konto ist");
});

test("in die Begründung: Aus einer Notiz wird ein Einwand oder ein Grund, und sie selbst bleibt privat", async () => {
  await open();
  inHead("Notizen").click();
  const text = "Ohne Änderung ist hier das Geld aufgebraucht.";
  press(paperWith(text), N["blatt.begruendung"]);
  const dialog = () => document.querySelector("dialog[open]");
  [...dialog().querySelectorAll("button")].find((node) => node.textContent === T["stelle.objections"]).click();
  assert.ok(dialog() === null);
  assert.equal(document.activeElement.textContent, text);
  assert.ok(document.activeElement.closest(".r-objection"));
  assert.ok(paperWith(text), "die Notiz ist noch da");
  await pause();
  press(paperWith(text), N["blatt.begruendung"]);
  const [why] = [...dialog().querySelectorAll("button")].filter((node) => node.textContent.includes(T["stelle.why"]));
  why.click();
  const field = [...document.querySelectorAll("[data-key]")].find((node) => node.dataset.key === "m1.why");
  assert.ok(field.textContent.endsWith(`\n${text}`) && field.textContent.length > text.length + 10, "der bisherige Text bleibt davor");
});

test("auf dem Handy liegt die Liste über der Arbeit und macht Platz, sobald jemand zum Ort will", async () => {
  screen.isWide = false;
  await open();
  mark("m1").click();
  assert.ok(document.querySelector(".p-panel") && document.querySelector(".a-column").hidden);
  type(fresh(), "Unterwegs notiert");
  document.activeElement.blur();
  await pause();
  document.querySelector('.p-panel [aria-label="Schliessen"]').click();
  assert.ok(document.querySelector(".p-panel") === null);
  inHead("Notizen").click();
  paperWith("Unterwegs notiert").querySelector(".n-place").click();
  assert.ok(document.querySelector(".p-panel") === null);
  assert.equal(document.activeElement.dataset.key, "m1.title");
});

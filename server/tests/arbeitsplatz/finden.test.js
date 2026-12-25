// Suchen mit Strg K, nachlesen neben der Arbeit und die Tastenkürzel, im nachgebauten Browser.

import assert from "node:assert/strict";
import { test } from "node:test";
import { asked, callAll, column, field, G, head, hit, isOpen, open, pause, press, preview, screen, T, N, type, until } from "./werkbank.js";

const dialog = () => document.querySelector("dialog[open]");
const input = () => dialog().querySelector("input");
const hits = () => [...dialog().querySelectorAll('[role="option"]')].map((node) => node.querySelector(".f-title").textContent);
const kinds = () => [...dialog().querySelectorAll('[role="group"]')].map((node) => node.getAttribute("aria-label"));
const chosen = () => dialog().querySelector('[aria-selected="true"] .f-title')?.textContent;
/** Öffnet das Feld und wartet, bis auch das Verzeichnis der ganzen Seite darin ist. */
async function find(words) {
  assert.ok(hit("k", { ctrlKey: true }), "Strg K gehört dem Arbeitsplatz");
  search("c-1.4 wirkung");
  await until(() => hits().includes("C-1.4 Wirkung"), "Das Verzeichnis lädt nicht");
  search(words);
}
function search(words) {
  input().value = words;
  input().dispatchEvent(new Event("input", { bubbles: true }));
}
async function openG() {
  const page = await open(`#${G}/bild`);
  await isOpen();
  await until(() => document.querySelector(".w-desk"), "Die Regler laden nicht");
  return page;
}

test("Strg K findet Notizen, Teile der Begründung, Quellen und Entscheide, das Eigene zuerst", async () => {
  await openG();
  await find("rentenalter");
  assert.deepEqual(kinds(), [T["finden.regler"], T["finden.notiz"], T["finden.begruendung"], T["finden.entscheid"], T["finden.seite"]]);
  assert.ok(hits().includes("C-1.4 Wirkung") && hits().includes("Referenzalter Männer"), "auch über das Alltagswort");
  search("referenzalter frauen");
  assert.deepEqual([kinds()[0], hits()[0]], [T["finden.regler"], T["paar.referenzalter"]], "der Regler heisst hier wie auf seiner Zeile");
  search("FINANZperspektiven bsv");
  assert.deepEqual(hits(), ["Finanzperspektiven des Bundes"], "gross, klein und in jeder Reihenfolge");
  search("xyzxyz");
  assert.deepEqual(hits(), []);
  assert.ok(dialog().textContent.includes(T["finden.nichts"]));
});

test("wer ein Jahr eintippt, liest, was dann ist, und Enter führt in der Grafik dorthin", async () => {
  await openG();
  await find("2050");
  assert.equal(kinds()[0], T["finden.jahr"]);
  await until(() => {
    search("2050");
    return /Monate/.test(dialog().querySelector(".f-hint")?.textContent);
  }, "Der Wert fehlt");
  hit("Enter", { target: input() });
  await until(() => document.querySelector(".w-read").textContent.startsWith("2050"), "Das Jahr ist nicht gewählt");
  assert.ok(document.querySelector(".w-plot").contains(document.activeElement), "Enter notiert dort etwas, die Pfeile gehen weiter");
  await find("1999");
  assert.ok(!kinds().includes(T["finden.jahr"]), "dieses Jahr gibt es in der Grafik nicht");
});

test("was jemand sucht, geht nicht an den Server und in keine Adresse", async (t) => {
  await openG();
  const calls = [];
  const { HANDLERS } = await import("../../../web/static/js/plattform/attrappe.js");
  for (const name of Object.keys(HANDLERS)) {
    const real = HANDLERS[name];
    t.mock.method(HANDLERS, name, (request) => {
      calls.push(JSON.stringify([name, request.path, request.query, request.body]));
      return real(request);
    });
  }
  await find("geheimwort");
  hit("Enter", { target: input() });
  await pause();
  assert.ok(!calls.some((line) => line.includes("geheimwort")) && !asked.some((path) => path.includes("geheimwort")));
  assert.ok(!location.href.includes("geheimwort"));
});

test("mit den Pfeilen wählen, mit Enter hinspringen: ein Teil der Begründung bekommt den Fokus", async () => {
  await openG();
  await find("schwer arbeitet");
  assert.equal(hits().length, 1);
  const [name] = hits();
  assert.equal(chosen(), name);
  search("rentenalter");
  const all = hits();
  hit("ArrowDown", { target: input() });
  assert.equal(chosen(), all[1]);
  hit("ArrowUp", { target: input() });
  hit("ArrowUp", { target: input() });
  assert.equal(chosen(), all.at(-1), "am Anfang geht es am Ende weiter");
  search("schwer arbeitet");
  assert.ok(hit("Enter", { target: input() }));
  assert.ok(dialog() === null);
  assert.ok(document.activeElement.closest(".r-objection")?.textContent.includes("Wer schwer arbeitet"));
});

test("eine Notiz geht in der Liste auf, und die Schreibmarke steht darin", async () => {
  await openG();
  await find("mit 67 ginge");
  hit("Enter", { target: input() });
  assert.ok(column().textContent.includes("Mit 67 ginge es auch ohne Mehrwertsteuer."));
  assert.ok(document.activeElement.textContent.startsWith("Mit 67 ginge es"));
});

test("ein Befehl läuft, zum Beispiel «Als Text ansehen» oder «Neuer Vorschlag»", async () => {
  await openG();
  await find("als text");
  hit("Enter", { target: input() });
  await until(() => location.hash.endsWith("/text"), "Die Ansicht wechselt nicht");
  await find("neuer vorschlag");
  assert.equal(chosen(), T["finden.neu"]);
  hit("Enter", { target: input() });
  await until(() => head()?.querySelector("input")?.value === "", "Es gibt keinen neuen Vorschlag");
});

test("in der Liste der Vorschläge sucht dasselbe Feld, auch über den Knopf im Kopf der Seite", async () => {
  await open();
  await until(() => document.querySelectorAll(".a-list li").length === 2, "Die Liste kommt nicht");
  document.querySelector("#suche-auf").click();
  assert.equal(document.querySelectorAll("dialog[open]").length, 1);
  await until(() => hits().includes("Erste Idee, noch nichts gerechnet"), "Die eigenen Vorschläge fehlen");
  search("etwas mehr");
  assert.deepEqual(kinds(), [T["finden.vorschlag"]]);
  hit("Enter", { target: input() });
  await isOpen();
  assert.ok(location.hash.startsWith(`#${G}`));
});

test("ohne Leitung findet es das Eigene weiter", async () => {
  await openG();
  preview.break("offline");
  hit("k", { ctrlKey: true });
  await pause();
  search("mit 67 ginge");
  assert.deepEqual(kinds(), [T["finden.notiz"]]);
});

// ---- Nachlesen ----------------------------------------------------------------------------------------------------------------------------------------

const text = () => column().querySelector(".l-text");
async function read(title) {
  await find(title);
  [...dialog().querySelectorAll('[role="option"]')].find((node) => node.querySelector(".f-title").textContent === title).click();
  await until(() => text()?.textContent.trim() && !text().querySelector(".p-wait"), "Der Text kommt nicht");
}

test("ein Entscheid geht neben der Arbeit auf: nur er, ohne Knöpfe und Skripte, und seine Links öffnen ein neues Fenster", async () => {
  await openG();
  await read("C-1.4 Wirkung");
  assert.equal(column().querySelector("h2").textContent, "C-1.4 Wirkung");
  assert.ok(text().textContent.includes("Der Vorbezug bleibt ab 63 Jahren."), "auch der Unterabschnitt gehört dazu");
  assert.ok(!text().textContent.includes("Das gehört nicht dazu"));
  assert.ok(text().querySelector("script, button, [id]") === null);
  const link = text().querySelector("a");
  assert.deepEqual([link.href, link.target, link.rel], ["https://openahv.test/annahmen.html#q-bsv_fp", "_blank", "noopener"]);
});

test("eine Quelle: Herausgeber, Fundstelle und Link zum Original, aber nie ein Link, der etwas ausführt", async () => {
  await openG();
  await read("Finanzperspektiven des Bundes");
  assert.ok(text().textContent.includes("BSV") && text().textContent.includes("S. 4") && text().textContent.includes("23.12.2026"));
  assert.equal(text().querySelector("a").getAttribute("href"), "https://example.test/fp.pdf");
  const { contentAt } = await import("../../../web/static/js/plattform/arbeitsplatz/lesen.js");
  const nodes = await contentAt((key) => T[key] ?? key, { anchor: "quelle:schlecht", address: "annahmen.html#q-schlecht" });
  assert.ok(!nodes.filter(Boolean).some((node) => node.querySelector("a")), "nur https wird zu einem Link");
});

test("lädt es nicht, steht das da, und der Weg zur ganzen Seite bleibt", async () => {
  await openG();
  const { contentAt } = await import("../../../web/static/js/plattform/arbeitsplatz/lesen.js");
  assert.equal(await contentAt((key) => T[key] ?? key, { anchor: "entscheid:Z-9.9", address: "entscheide/Z-9.html#z-9-9" }), null);
  await read("Start: Erster");
  assert.ok(text().textContent.includes("Ohne Reform ist das Geld im AHV-Fonds 2045 aufgebraucht."));
  assert.ok(!text().textContent.includes("Etwas ganz anderes"));
});

test("als Beleg nehmen: Er hängt danach am gewählten Einwand und zeigt auf dieselbe Stelle", async () => {
  await openG();
  await read("C-1.4 Wirkung");
  press(column(), T["lesen.als_beleg"]);
  const [choice] = [...dialog().querySelectorAll("li button")].filter((node) => node.textContent.startsWith("Einwand: Wer schwer arbeitet"));
  choice.click();
  assert.ok(dialog() === null);
  await until(() => head().querySelector(".a-saved").textContent === T["stand.gespeichert"], "Es wird nicht gespeichert");
  const { draft } = await (await import("../../../web/static/js/plattform/api.js")).call("GET", `/documents/${G}`);
  const made = draft.evidence.find(({ ref }) => ref === "entscheid:C-1.4");
  assert.deepEqual([made.short, made.kind], ["C-1.4 Wirkung", "model"]);
  assert.ok(draft.objections.find(({ text: body }) => body.startsWith("Wer schwer arbeitet")).evidence.includes(made.id));
});

test("eine Notiz zu dem, was man liest: Das Blatt kommt erst auf Wunsch, und sie hängt an der Quelle", async () => {
  await openG();
  await read("Finanzperspektiven des Bundes");
  const papers = () => column().querySelector(".l-notes");
  assert.equal(papers().hidden, true);
  press(column(), T["lesen.notiz"]);
  assert.equal(papers().hidden, false);
  type(document.activeElement, "Stimmt das noch?");
  document.activeElement.blur();
  const note = await until(async () => (await callAll("/notes")).find(({ body }) => body === "Stimmt das noch?"), "Sie kommt nicht im Konto an");
  assert.deepEqual([note.anchor, note.anchor_label, note.document], ["quelle:bsv_fp", "Finanzperspektiven des Bundes", G]);
  column().querySelector(`[aria-label="${T["spalte.schliessen"]}"]`).click();
  await read("Finanzperspektiven des Bundes");
  assert.equal(papers().hidden, false, "beim nächsten Mal steht sie gleich da");
  assert.ok(papers().textContent.includes("Stimmt das noch?"));
});

test("eine Notiz zu einem markierten Satz merkt sich den Satz", async () => {
  await openG();
  await read("C-1.4 Wirkung");
  const range = document.createRange();
  range.selectNodeContents([...text().querySelectorAll("p")].find((node) => node.textContent.startsWith("Beim Bezug")));
  const selection = document.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  document.dispatchEvent(new Event("selectionchange"));
  const bubble = await until(() => document.querySelector(".n-bubble"), "Der Knopf neben dem Satz fehlt");
  bubble.click();
  type(document.activeElement, "Hier nachfragen");
  document.activeElement.blur();
  const note = await until(async () => (await callAll("/notes")).find(({ body }) => body === "Hier nachfragen"), "Sie kommt nicht im Konto an");
  assert.equal(note.anchor_detail.quote, "Beim Bezug kommt es ganz an.");
  selection.removeAllRanges();
});

test("auf dem Handy geht dasselbe im Fenster darüber auf", async () => {
  screen.isWide = false;
  await openG();
  await read("C-1.4 Wirkung");
  assert.ok(document.querySelector(".p-panel .l-text"));
});

// ---- Tasten --------------------------------------------------------------------------------------------------------------------------------------------

test("einzelne Buchstaben gelten nie beim Schreiben, und sie lassen sich abschalten", async () => {
  await openG();
  document.activeElement?.blur?.();
  assert.ok(hit("n", { target: document.body }));
  assert.equal(column().querySelector("h2").textContent, N["notizen.titel"]);
  column().querySelector(`[aria-label="${T["spalte.schliessen"]}"]`).click();
  assert.equal(hit("n", { target: field("goal.text") }), false, "im Feld ist es ein Buchstabe");
  assert.ok(column() === null);
  assert.ok(hit("?", { target: document.body }));
  const box = dialog().querySelector('input[type="checkbox"]');
  assert.equal(box.checked, true);
  box.checked = false;
  box.dispatchEvent(new Event("change", { bubbles: true }));
  dialog().close();
  assert.equal(hit("n", { target: document.body }), false);
  assert.ok(column() === null);
  assert.ok(hit("k", { ctrlKey: true, target: document.body }), "mit Strg gilt es weiter");
  dialog().close();
  sessionStorage.removeItem("openahv.kuerzel");
  localStorage.removeItem("openahv.kuerzel");
});

test("ist schon ein Fenster offen, öffnet Strg K kein zweites", async () => {
  await openG();
  hit("k", { ctrlKey: true });
  hit("k", { ctrlKey: true });
  assert.equal(document.querySelectorAll("dialog[open]").length, 1);
});

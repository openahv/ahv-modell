// Der ganze Arbeitsplatz im nachgebauten Browser, bedient wie von einem Menschen: anlegen, schreiben, weglegen, zurückholen, und was die Seite sagt, wenn die
// Leitung fehlt, die Sitzung abläuft oder ein anderes Fenster dasselbe öffnet.

import assert from "node:assert/strict";
import { test } from "node:test";
import { textsOf } from "../hilfe/seite.js";
import {
  call,
  column,
  field,
  FIRST,
  G,
  goTo,
  head,
  holdSaving,
  inHead,
  isOpen as opened,
  MODEL,
  open as openPage,
  preview,
  T,
  type as typeInto,
  until,
} from "./werkbank.js";

const modules = "../../../web/static/js/plattform/";
const { claim, openDevice } = await import(`${modules}arbeitsplatz/geraet.js`);
const { emptyProposal } = await import(`${modules}arbeitsplatz/inhalt.js`);

let page = null;
const open = async (...wanted) => {
  page = await openPage(...wanted);
};
const main = () => document.querySelector("main");
const saved = () => head()?.querySelector(".a-saved").textContent;
const situation = () =>
  [...document.querySelectorAll(".a-situation")]
    .map((node) => node.textContent)
    .join(" ")
    .trim();
const rows = () => [...document.querySelectorAll(".a-list li")].map((node) => node.textContent);
function type(place, text) {
  const node = field(place);
  assert.ok(node, `Kein Feld ${place}`);
  typeInto(node, text);
}
const isSaved = () => until(() => saved() === T["stand.gespeichert"], "Es wird nicht gespeichert");
const inAccount = async (id) => (await call("GET", `/documents/${id}`)).draft;
/** Was ein Fenster hinterlässt, das ohne Leitung zuging. `isKnown`: Der Vorschlag stand schon im Konto. @returns der Speicher des Geräts */
async function leave(id, title, summary, { isKnown, who = "beispiel-g" }) {
  const device = await openDevice(who, { own: true, preview: true });
  const known = isKnown ? await call("GET", `/documents/${id}`) : null;
  const base = known && { revision: known.revision, updated_at: known.updated_at, state: { title: known.title, draft: known.draft } };
  const mine = { title, draft: { ...(known?.draft ?? emptyProposal(MODEL)), summary } };
  await device.write("document", id, { kind: "proposal", base, mine, sent: null, aside: null, conflicts: [], changedAt: Date.now() });
  return device;
}

test("die Liste zeigt die eigenen Vorschläge, und einer davon öffnet sich", async () => {
  await open();
  await page.see("Rentenalter 66 und etwas mehr Mehrwertsteuer");
  assert.equal(rows().length, 2);
  await page.press("Rentenalter 66");
  await opened();
  assert.equal(location.hash, `#${G}`);
  assert.equal(head().querySelector("input").value, "Rentenalter 66 und etwas mehr Mehrwertsteuer");
  assert.equal(saved(), T["stand.gespeichert"]);
  assert.ok(head().contains(document.querySelector("#p-help")), "die Hilfe steht jetzt im Kopf des Vorschlags");
  assert.ok(document.body.classList.contains("a-open"));
  inHead(T["kopf.liste"]).click();
  await until(() => rows().length === 2, "Die Liste kommt nicht zurück");
  assert.ok(!document.body.classList.contains("a-open"));
  assert.ok(document.querySelector(".leiste").contains(document.querySelector("#p-help")), "und danach wieder an ihrem Ort");
});

test("neu: Titel und ein Satz genügen, und der Vorschlag liegt privat im Konto", async () => {
  await open("#neu");
  await opened();
  const id = location.hash.slice(1);
  assert.match(id, /^[a-z2-7]{26}$/);
  const title = head().querySelector("input");
  await until(() => document.activeElement === title, "Der Fokus steht nicht im Titel");
  assert.equal(saved(), T["stand.neu"]);
  title.value = "Mein erster";
  title.dispatchEvent(new window.Event("input", { bubbles: true }));
  type("goal.text", "Der Fonds bleibt gefüllt.");
  assert.equal(saved(), T["stand.unterwegs"]);
  await isSaved();
  const document_ = await call("GET", `/documents/${id}`);
  assert.deepEqual([document_.title, document_.draft.goal.text, document_.status], ["Mein erster", "Der Fonds bleibt gefüllt.", "private"]);
  assert.equal(main().querySelector("h1").textContent, "Mein erster", "so lesen ihn Vorleseprogramme, und so steht er auf dem Papier");
  goTo("#");
  await page.see("Mein erster");
  assert.equal(rows().length, 3);
});

test("wer nichts schreibt, legt nichts an", async () => {
  await open("#neu");
  await opened();
  goTo("#");
  await until(() => rows().length === 2, "Die Liste kommt nicht");
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal((await call("GET", "/documents?kind=proposal")).items.length, 2);
});

test("schreiben, zurücknehmen und wieder holen, auch vom Kopf aus und mit der Tastatur", async () => {
  await open(`#${FIRST}`);
  await opened();
  type("goal.text", "Zwölf Monate.");
  inHead("Zurücknehmen").click();
  assert.equal(field("goal.text").textContent, "");
  assert.equal(inHead("Zurücknehmen").disabled, true);
  document.body.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Z", ctrlKey: true, shiftKey: true, bubbles: true }));
  assert.equal(field("goal.text").textContent, "Zwölf Monate.");
  const title = head().querySelector("input");
  title.value = "Neuer Titel";
  title.dispatchEvent(new window.Event("input", { bubbles: true }));
  field("goal.text").focus();
  field("goal.text").dispatchEvent(new window.KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true, cancelable: true }));
  assert.equal(title.value, "Erste Idee, noch nichts gerechnet");
  await isSaved();
  assert.equal((await inAccount(FIRST)).goal.text, "Zwölf Monate.");
});

test("die Ansicht steht in der Adresse", async () => {
  await open(`#${G}/fragen`);
  await opened();
  await until(() => document.querySelector(".r-questions"), "Die Fragen fehlen");
  inHead(T["darstellung.text"]).click();
  assert.equal(location.hash, `#${G}/text`);
  assert.ok(document.querySelector(".r-view-text"));
  inHead(T["darstellung.bild"]).click();
  assert.equal(location.hash, `#${G}/bild`);
  assert.ok(document.querySelector(".r-sheet"));
  inHead(T["darstellung.rechnen"]).click();
  assert.equal(location.hash, `#${G}`, "die Arbeitsfläche ist die erste Ansicht");
  assert.ok(column().contains(document.querySelector(".p-reason")), "die Begründung steht dort rechts neben den Reglern");
});

test("ohne Verbindung: weiterschreiben geht, die Seite sagt, wo es liegt, und nachher ist alles im Konto", async () => {
  await open(`#${FIRST}/bild`);
  await opened();
  preview.break("offline");
  type("goal.text", "Ohne Netz geschrieben.");
  await until(() => situation().includes(T["lage.offline"]), "Die Seite sagt nichts");
  assert.ok(situation().includes(T["lage_offline.geraet"]));
  assert.equal(saved(), T["stand.nur_geraet"]);
  goTo("#");
  await until(() => rows().length === 1, "In der Liste fehlt, was hier liegt");
  assert.ok(rows()[0].includes(T["liste.nur_hier"]));
  await page.press("Erste Idee");
  await opened();
  await until(() => field("goal.text"), "Das Ziel fehlt");
  assert.equal(field("goal.text").textContent, "Ohne Netz geschrieben.");
  type("goal.text", " Und noch etwas.");
  preview.break("");
  window.dispatchEvent(new Event("online"));
  await isSaved();
  assert.equal(situation(), "");
  assert.equal((await inAccount(FIRST)).goal.text, "Ohne Netz geschrieben. Und noch etwas.");
});

test("zurück in die Liste und gleich wieder hinein: Was gerade noch gespeichert wird, bleibt offen und lässt sich weiterschreiben", async () => {
  await open(`#${FIRST}`);
  await opened();
  type("goal.text", "Noch unterwegs.");
  goTo("#");
  goTo(`#${FIRST}`);
  await until(() => head() && field("goal.text"), "Er öffnet sich nicht");
  await until(async () => (await inAccount(FIRST)).goal.text.includes("Noch unterwegs."), "Es kam nie im Konto an");
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(situation(), "", "niemand anderes hat ihn offen");
  type("goal.text", " Und weiter.");
  await until(async () => (await inAccount(FIRST)).goal.text.endsWith("Und weiter."), "Danach speichert er nicht mehr");
});

test("ohne Verbindung und ohne Platz auf dem Gerät: Zurück in der Liste ist es noch da, bis es im Konto ist", async () => {
  const shelf = globalThis.sessionStorage;
  const full = (name, value) => {
    if (name.startsWith("openahv.vorschau.geraet.")) throw new Error("Kein Platz");
    shelf.setItem(name, value);
  };
  const get = (_, name) => (name === "setItem" ? full : typeof shelf[name] === "function" ? shelf[name].bind(shelf) : shelf[name]);
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: new Proxy(shelf, { get }) });
  try {
    await open(`#${FIRST}`);
    await opened();
    preview.break("offline");
    type("goal.text", "Nur in diesem Fenster.");
    await until(() => situation().includes(T["lage.offline"]), "Die Seite sagt nichts");
    assert.equal(saved(), T["stand.nur_fenster"]);
    goTo("#");
    await until(() => rows().length === 1 && rows()[0].includes(T["liste.nur_hier"]), "In der Liste fehlt, was nur im Fenster liegt");
    preview.break("");
    window.dispatchEvent(new Event("online"));
    await until(async () => (await inAccount(FIRST)).goal.text.includes("Nur in diesem Fenster."), "Es kam nie im Konto an");
  } finally {
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: shelf });
  }
});

test("ein anderes Gerät schreibt an derselben Stelle: beide Fassungen stehen da, die Person wählt", async () => {
  await open(`#${FIRST}/bild`);
  await opened();
  const goOn = holdSaving();
  type("goal.text", "Von hier.");
  // Bevor es im Konto ist, kommt das Handy dazwischen
  const other = await call("GET", `/documents/${FIRST}`);
  other.draft.goal.text = "Vom Handy.";
  other.draft.summary = "Auch vom Handy.";
  await call("PUT", `/documents/${FIRST}`, { title: other.title, draft: other.draft, revision: other.revision });
  goOn();
  await until(() => situation().includes(T["lage.streit"]), "Vom Streit steht nichts da");
  assert.equal(field("goal.text").textContent, "Von hier.");
  assert.equal(field("summary").textContent, "Auch vom Handy.", "was sich nicht widerspricht, ist einfach da");
  await page.press(T["lage.ansehen"]);
  const dialog = document.querySelector("dialog[open]");
  assert.ok(dialog.textContent.includes("Von hier.") && dialog.textContent.includes("Vom Handy.") && dialog.textContent.includes(T["stelle.ziel"]));
  await page.press(T["streit.beide"]);
  assert.equal(field("goal.text").textContent, "Von hier.\nVom Handy.");
  inHead("Zurücknehmen").click();
  assert.equal(field("goal.text").textContent, "Von hier.");
  assert.equal(situation(), "");
  await isSaved();
  assert.equal((await inAccount(FIRST)).goal.text, "Von hier.");
  const states = await call("GET", `/documents/${FIRST}/snapshots`);
  const texts = await Promise.all(
    states.items.map(async ({ revision }) => (await call("GET", `/documents/${FIRST}/snapshots/${revision}`)).goal.text),
  );
  assert.ok(texts.includes("Von hier.") && texts.includes("Vom Handy."), `im Verlauf liegen ${texts.join(", ")}`);
});

test("die Sitzung läuft ab: Der Text bleibt, und ein Link führt zum Anmelden in einem neuen Fenster", async (t) => {
  await open(`#${FIRST}/bild`);
  await opened();
  const { HANDLERS, Refusal } = await import(`${modules}attrappe.js`);
  const { mock } = t.mock.method(HANDLERS, "saveDocument", () => {
    throw new Refusal("not_signed_in");
  });
  type("goal.text", "Mitten im Satz");
  await until(() => situation().includes(T["lage.sitzung"]), "Von der Sitzung steht nichts da");
  const link = document.querySelector(".a-situation a");
  assert.deepEqual([link.getAttribute("href"), link.target], ["/anmelden", "_blank"]);
  assert.equal(field("goal.text").textContent, "Mitten im Satz");
  mock.restore();
  window.dispatchEvent(new Event("online"));
  await isSaved();
  assert.equal((await inAccount(FIRST)).goal.text, "Mitten im Satz");
});

test("in zwei Fenstern: Das zweite fragt zuerst, übernimmt auf Wunsch, und das erste kann nur noch lesen", async () => {
  let lost = false;
  const other = await claim(`dokument.${FIRST}`, () => (lost = true)); // prettier-ignore
  assert.equal(other.held, true);
  await open(`#${FIRST}`);
  await page.see(T["lage.anderswo"]);
  assert.ok(document.querySelector(".p-reason") === null);
  await page.press(T["lage.hier_weiter"]);
  await opened();
  assert.equal(lost, true);
  type("goal.text", "Hier weiter.");
  await isSaved();
  // Und umgekehrt: Jetzt holt es sich das andere Fenster zurück
  await other.take();
  await until(() => situation().includes(T["lage.anderswo_text"]), "Das verlorene Fenster sagt nichts");
  await until(() => field("goal.text") === null, "Hier kann immer noch jemand schreiben");
  assert.ok(document.querySelector(".p-reason").textContent.includes("Hier weiter."));
  other.release();
});

test("was vom letzten Besuch auf dem Gerät liegt, geht von selbst ins Konto, ohne dass es jemand öffnet, und seine Notiz mit ihm", async () => {
  await open();
  const fresh = "neuvomletztenmalbeispiel";
  await leave(FIRST, "Erste Idee", "Ohne Netz geschrieben.", { isKnown: true });
  const device = await leave(fresh, "Neu im Zug", "Noch nie im Konto.", { isKnown: false });
  const note = { id: "notizvomletztenmalbeispiel", document: fresh, anchor: "baustein:ganzes", anchor_detail: null, anchor_label: "", body: "Dazu" };
  await device.write("note", note.id, { note: { ...note, seen: null, model: MODEL, revision: 0, updated_at: "" }, revision: 0, tried: [] });
  const book = await claim("notizen.beispiel-g", () => {}); // das Notizbuch der Seite von vorhin, die es im Browser nicht mehr gäbe
  await book.take();
  book.release();
  await open("", { keep: true });
  await until(async () => (await device.list("document")).length + (await device.list("note")).length === 0, "Es bleibt auf dem Gerät liegen");
  assert.deepEqual([(await inAccount(FIRST)).summary, (await inAccount(fresh)).summary], ["Ohne Netz geschrieben.", "Noch nie im Konto."]);
  const { items } = await call("GET", "/notes");
  assert.equal(items.find(({ body }) => body === "Dazu").document, fresh);
  await until(() => rows().length && rows().every((row) => !row.includes(T["liste.nur_hier"])), "Die Liste sagt es nicht");
});

test("ohne Verbindung weglegen: Nichts Ungesendetes verschwindet, ausser jemand verwirft es ausdrücklich", async () => {
  await open(`#${G}`);
  await opened();
  preview.break("offline");
  const fresh = "neuohneverbindungbeispiel";
  const device = await leave(fresh, "Neu im Zug", "Noch nie im Konto.", { isKnown: false });
  preview.break("");
  await leave(FIRST, "Erste Idee", "Ohne Netz geschrieben.", { isKnown: true });
  preview.break("offline");
  goTo("#");
  await until(() => rows().length === 2, "In der Liste fehlt etwas");
  const row = () => rows().find((text) => text.startsWith("Erste Idee"));
  assert.ok(!row().includes(T["status.private"]), "ohne Konto weiss die Seite nicht, wer ihn lesen kann");
  await page.press("Weglegen: Erste Idee");
  await page.see(T["liste.weg_text"]);
  await page.press(T["liste.weg_ja"]);
  await page.says(textsOf("gemeinsam")["fehler.offline"]);
  assert.ok((await device.list("document")).includes(FIRST) && row());

  await page.press("Weglegen: Neu im Zug");
  await page.see(T["liste.verwerfen_text"]);
  await page.press("Abbrechen");
  assert.ok((await device.list("document")).includes(fresh));
  await page.press("Weglegen: Neu im Zug");
  await page.press(T["liste.verwerfen_ja"]);
  await page.says(T["liste.verworfen"]);
  assert.ok(!(await device.list("document")).includes(fresh));

  preview.break("");
  window.dispatchEvent(new Event("online"));
  await until(async () => (await inAccount(FIRST)).summary === "Ohne Netz geschrieben.", "Es kam nie im Konto an");
});

test("weglegen, was noch nicht im Konto ist: Es geht zuerst hinein, und beim Zurückholen ist alles wieder da", async () => {
  await open();
  preview.break("offline");
  await until(() => rows().length > 1, "Die Liste fehlt");
  preview.break("");
  const device = await leave(FIRST, "Erste Idee", "Gerade noch geschrieben.", { isKnown: true });
  await open("", { keep: true });
  await page.see("Erste Idee");
  await page.press("Weglegen: Erste Idee");
  await page.says(T["liste.weggelegt"]);
  assert.deepEqual(await device.list("document"), []);
  [...document.querySelectorAll(".p-toast button")].at(-1).click();
  await until(async () => (await inAccount(FIRST).catch(() => null))?.summary === "Gerade noch geschrieben.", "Das Letzte fehlt");
});

test("weglegen lässt sich gleich zurücknehmen, und der Papierkorb gibt alles wieder her", async () => {
  await open();
  await page.see("Erste Idee");
  await page.press("Weglegen: Erste Idee");
  await page.says(T["liste.weggelegt"]);
  await until(() => document.querySelector(".a-trash"), "Der Papierkorb fehlt");
  assert.ok(!document.querySelector(".a-list").textContent.includes("Erste Idee"));
  assert.ok(document.querySelector(".a-trash").textContent.includes("Erste Idee"));
  [...document.querySelectorAll(".p-toast button")].at(-1).click();
  await until(() => document.querySelector(".a-trash") === null, "Er kommt nicht zurück");
  assert.ok(document.querySelector(".a-list").textContent.includes("Erste Idee"));
});

test("endgültig löschen: erst im Papierkorb, erst nach einer Rückfrage, und im vollen Konto hat danach das Liegengebliebene Platz", async (t) => {
  await open();
  await page.see("Erste Idee");
  await page.press("Weglegen: Erste Idee");
  await until(() => document.querySelector(".a-trash"), "Der Papierkorb fehlt");
  const other = "vorschlag-ohne-platz-beispiel";
  const device = await leave(other, "Ohne Platz", "Wartet.", { isKnown: false });
  const { HANDLERS, Refusal } = await import(`${modules}attrappe.js`);
  const { mock } = t.mock.method(HANDLERS, "createDocument", () => {
    throw new Refusal("too_large", { field: "space" });
  });
  await open("", { keep: true });
  await until(() => rows().some((text) => text.includes("Ohne Platz") && text.includes(T["liste.nur_hier"])), "Es steht nicht in der Liste");
  document.querySelector(".a-trash").open = true;
  await page.press(`${T["liste.endgueltig"]}: Erste Idee`);
  await page.see(T["liste.endgueltig_text"]);
  await page.press("Abbrechen");
  assert.ok(document.querySelector(".a-trash").textContent.includes("Erste Idee"));
  mock.restore();
  document.querySelector(".a-trash").open = true;
  await page.press(`${T["liste.endgueltig"]}: Erste Idee`);
  await page.press(T["liste.endgueltig"]);
  await until(() => document.querySelector(".a-trash") === null, "Es liegt noch im Papierkorb");
  await assert.rejects(call("POST", `/documents/${FIRST}/restore`), { code: "not_found" });
  await until(async () => (await inAccount(other).catch(() => null))?.summary === "Wartet.", "Das Liegengebliebene kommt nie im Konto an");
  assert.deepEqual(await device.list("document"), []);
});

test("endgültig löschen aus einer alten Liste: Was ein anderes Gerät zurückholte, bleibt, auch das noch nicht Gesendete", async () => {
  await open();
  await page.see("Erste Idee");
  await page.press("Weglegen: Erste Idee");
  await until(() => document.querySelector(".a-trash"), "Der Papierkorb fehlt");
  await call("POST", `/documents/${FIRST}/restore`);
  await leave(FIRST, "Erste Idee", "Noch nicht gesendet.", { isKnown: true });
  document.querySelector(".a-trash").open = true;
  await page.press(`${T["liste.endgueltig"]}: Erste Idee`);
  await page.press(T["liste.endgueltig"]);
  await page.says(T["liste.nicht_im_papierkorb"].replace("{titel}", "Erste Idee, noch nichts gerechnet"));
  await until(() => rows().some((text) => text.includes("Erste Idee")), "Er steht nicht wieder in der Liste");
  await open("", { keep: true });
  await until(async () => (await inAccount(FIRST)).summary === "Noch nicht gesendet.", "Das nicht Gesendete ist weg");
});

test("etwas Öffentliches verschwindet erst nach einer Rückfrage", async () => {
  await open();
  await page.see("Rentenalter 66");
  await page.press("Weglegen: Rentenalter 66");
  await page.see(T["liste.weg_text"]);
  await page.press("Abbrechen");
  assert.equal((await call("GET", `/documents/${G}`)).status, "public");
});

test("eine Kopie ist ein eigener, privater Vorschlag", async () => {
  await open();
  await page.see("Rentenalter 66");
  await page.press("Kopie: Rentenalter 66");
  await page.see("Kopie von Rentenalter 66");
  const { items } = await call("GET", "/documents?kind=proposal");
  const copy = items.find(({ title }) => title.startsWith("Kopie von"));
  assert.equal(copy.status, "private");
  assert.deepEqual((await inAccount(copy.id)).steps, (await inAccount(G)).steps);
});

test("liegt der offene Vorschlag plötzlich im Papierkorb, sagt es die Seite und holt ihn zurück", async () => {
  await open(`#${FIRST}`);
  await opened();
  await call("DELETE", `/documents/${FIRST}`);
  type("goal.text", "Trotzdem weiter.");
  await until(() => situation().includes(T["lage.papierkorb"]), "Vom Papierkorb steht nichts da");
  await page.press(T["lage.zurueckholen"]);
  await until(() => field("goal.text") !== null && saved() === T["stand.gespeichert"], "Es geht nicht weiter");
  assert.equal((await inAccount(FIRST)).goal.text, "Trotzdem weiter.");
});

test("eine Kennung, die es nicht gibt, führt zurück zur Liste", async () => {
  await open("#gibtesnichtgibtesnicht");
  await page.see("Das gibt es nicht oder nicht mehr.");
  await page.press(T["lage.zur_liste"]);
  await page.see("Erste Idee");
});

test("der Verlauf: benennen, ansehen, holen, und auch das lässt sich zurücknehmen", async () => {
  await open(`#${FIRST}/bild`);
  await opened();
  type("goal.text", "Früher.");
  await isSaved();
  inHead(T["kopf.verlauf"]).click();
  const panel = await until(() => column(), "Der Verlauf geht nicht auf");
  const inPanel = (label) => [...panel.querySelectorAll("button")].find((node) => node.textContent.includes(label));
  await until(() => panel.querySelector(".a-states"), "Der Verlauf ist leer");
  inPanel(T["verlauf.jetzigen_benennen"]).click();
  await page.fill(T["verlauf.name"], "Vor dem Gespräch");
  await page.press(T["verlauf.festhalten"]);
  await until(() => inPanel("Vor dem Gespräch"), "Der Name fehlt im Verlauf");
  type("goal.text", " Und jetzt.");
  await isSaved();
  inPanel("Vor dem Gespräch").click();
  const band = await until(() => document.querySelector(".a-past"), "Der frühere Stand erscheint nicht");
  assert.ok(band.textContent.includes("Vor dem Gespräch"));
  const reasons = [...document.querySelectorAll(".p-reason")].filter((node) => !node.closest("[hidden]"));
  assert.equal(reasons.length, 1);
  assert.ok(reasons[0].textContent.includes("Früher.") && !reasons[0].textContent.includes("Und jetzt"));
  assert.ok(reasons[0].querySelector("[contenteditable]") === null, "ein früherer Stand lässt sich nicht ändern");
  await page.press(T["verlauf.holen"]);
  await until(() => document.querySelector(".a-past") === null, "Der Stand wird nicht geholt");
  assert.equal(field("goal.text").textContent, "Früher.");
  inHead("Zurücknehmen").click();
  assert.equal(field("goal.text").textContent, "Früher. Und jetzt.");
  await isSaved();
  const states = await call("GET", `/documents/${FIRST}/snapshots`);
  assert.ok(states.items.length >= 2);
});

test("Strg S speichert nichts Neues, es öffnet den Verlauf und sagt, dass alles schon gespeichert ist", async () => {
  await open(`#${FIRST}`);
  await opened();
  const key = new window.KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true, cancelable: true });
  field("goal.text").dispatchEvent(key);
  assert.equal(key.defaultPrevented, true);
  assert.ok(column());
  await page.says(T["verlauf.immer_gespeichert"]);
});

test("wer noch nicht bestätigt ist, findet «Wer kann das lesen?» und «Veröffentlichen» trotzdem, und dort steht, was fehlt", async (t) => {
  const { HANDLERS } = await import(`${modules}attrappe.js`);
  const real = HANDLERS.getSession;
  t.mock.method(HANDLERS, "getSession", (request) => {
    const answer = real(request);
    return { ...answer, member: { ...answer.member, verified: false, can: ["save"] } };
  });
  await open(`#${FIRST}`);
  await opened();
  for (const [name, title] of [
    ["a-share", T["kopf.wer_liest"]],
    ["a-publish", T["kopf.veroeffentlichen"]],
  ]) {
    head().querySelector(`.${name}`).click();
    const dialog = await until(() => document.querySelector("dialog[open]"), `${title} öffnet sich nicht`);
    assert.equal(dialog.querySelector("h2").textContent, title);
    dialog.querySelector(".p-dialog-head button").click();
    await until(() => document.querySelector("dialog[open]") === null, `${title} geht nicht zu`);
  }
});

const BLOCKED = "beispiel-j";
test("ein gesperrtes Konto erfährt, dass es hier nichts mehr liest und wo es seine Arbeit herunterlädt", async () => {
  preview.be(BLOCKED);
  await assert.rejects(call("GET", "/documents?kind=proposal"), { code: "blocked" });
  await open("", { who: BLOCKED });
  await page.see(T["liste.gesperrt"]);
  assert.equal(document.querySelector('main .hinweis a[href="/konto"]').textContent, T["liste.gesperrt_link"]);
  await new Promise((resolve) => setTimeout(resolve, 80));
  for (const word of ["liste.neu", "liste.vorspann", "liste.willkommen"]) assert.ok(!main().textContent.includes(T[word]), word);
  assert.deepEqual([rows().length, main().querySelectorAll("[role=alert]").length, main().querySelectorAll("button").length], [0, 0, 0]);
});

test("was ein gesperrtes Konto nur auf diesem Gerät hat, steht weiter in der Liste und lässt sich lesen und kopieren", async () => {
  await leave("a".repeat(26), "Nur hier", "Noch nie im Konto.", { isKnown: false, who: BLOCKED });
  await open("", { who: BLOCKED, keep: true });
  await until(() => rows().length === 1, "Was nur hier liegt, ist weg");
  await page.press("Nur hier");
  await opened();
  assert.ok(main().textContent.includes("Noch nie im Konto."));
  assert.ok(document.querySelector("[contenteditable]") === null);
  await page.see(T["lage.kopie"]);
});

test("ein neuer Vorschlag beginnt leer und mit dem Modell von heute", async () => {
  await open("#neu");
  await opened();
  type("goal.text", "Los.");
  await isSaved();
  const expected = emptyProposal(MODEL);
  expected.goal.text = "Los.";
  assert.deepEqual(await inAccount(location.hash.slice(1)), expected);
  assert.ok(main().textContent.length > 0);
});

// Die Ansicht mit der KI in einem nachgebauten Browser. Es antwortet die nachgestellte KI der Vorschau, sie darf schreiben, was sie will.
// Was der Prüfer von einem Satz hält, steht in pruefer.test.js, was eine ganze Antwort ergibt, in gespraech.test.js.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";
import { FILES, serveFiles } from "../chat/hilfe.js";

const window = new Window({ url: "https://openahv.test/fragen.html" });
for (const name of ["document", "location", "history", "sessionStorage", "Node", "CSS", "HTMLElement", "KeyboardEvent", "Event", "addEventListener"])
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
Object.assign(document.body.dataset, { root: "/", page: "fragen", plattform: "vorschau", stufe: "2" });
for (const name of ["gemeinsam", "fragen"]) {
  const texts = readFileSync(new URL(`../../../web/texts/de/plattform/${name}.yaml`, import.meta.url), "utf8");
  FILES[`daten/plattform/texte-${name}.json`] = JSON.stringify(parse(texts));
}
serveFiles();

const { ApiError } = await import("../../../web/static/js/plattform/api.js");
const { preview } = await import("../../../web/static/js/plattform/attrappe.js");
const { play } = await import("../../../web/static/js/plattform/attrappe/chat.js");
const { el, openPanel } = await import("../../../web/static/js/plattform/bausteine.js");
const { hitContent, showQuestions } = await import("../../../web/static/js/plattform/fragen/ansicht.js");

const QUESTION = "Wann ist der Fonds der AHV ganz leer?"; // genau so steht sie nirgends, darum braucht es die KI
const sentence = (text, ...places) => ({ type: "sentence", text, places });
const TRUE = sentence("Nach dieser Rechnung ist der Fonds 2045 leer.", 0);
const FALSE = sentence("Nach dieser Rechnung ist der Fonds 2031 leer.", 0);

const until = async (holds, what = "ist nicht eingetreten") => {
  for (let i = 0; i < 2500 && !holds(); i += 1) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.ok(holds(), what);
};
const button = (host, label) => [...host.querySelectorAll("button")].find((one) => one.textContent.trim() === label);
const press = (host, label) => {
  const found = button(host, label);
  assert.ok(found, `Knopf «${label}» fehlt`);
  found.click();
};
const type = (host, text) => {
  host.querySelector("input").value = text;
};
const send = (host) => host.querySelector("form").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
const answers = (host) => [...host.querySelectorAll(".q-talk > .q-ki")];
const settled = (host) => until(() => answers(host).length === 1 && !answers(host)[0].hasAttribute("aria-busy"), "die Antwort wird nicht fertig");

// Der nachgestellte Server braucht für jede Antwort 150 Millisekunden.
const answered = () => new Promise((resolve) => setTimeout(resolve, 500));

// Jemand geht ins Feld. Erst dann fragt die Seite den Server, ob die KI da ist.
const reach = (host) => host.querySelector("input").dispatchEvent(new window.Event("focusin", { bubbles: true }));

async function open({ agreed = true, ...options } = {}) {
  const host = el("div", {});
  document.body.replaceChildren(host);
  await showQuestions(host, { page: "fragen", ...options });
  reach(host);
  await until(() => host.querySelector(".q-about").childNodes.length > 0 || play.off, "der Stand der KI fehlt");
  if (agreed && button(host, "Einverstanden und fragen")) press(host, "Einverstanden und fragen"); // im selben Fenster gilt das Ja weiter
  return host;
}
const talk = async (host, text) => {
  type(host, text);
  send(host);
  await until(() => answers(host)[0]?.querySelector("h3").textContent === text, `keine Antwort zu «${text}»`);
  await settled(host);
  return answers(host)[0];
};

beforeEach(async () => {
  preview.reset();
  Object.assign(play, { answers: [], left: null, planned: [], seen: [], standing: 0, off: false, provider: "cloudflare", pause: 5 });
  // Das Ja der vorigen Prüfung gilt nicht mehr.
  const host = await open({ agreed: false });
  if (button(host, "Nur noch suchen")) press(host, "Nur noch suchen");
});

test("das Feld steht sofort da, und ohne Klick geht nichts an den Server", async () => {
  play.standing = 0;
  const host = el("div", {});
  document.body.replaceChildren(host);
  await showQuestions(host, { page: "fragen", question: "Wann ist der AHV-Fonds leer?" });
  assert.ok(host.querySelector("input"));
  await until(() => host.querySelector(".q-found article"), "die Suche braucht keinen Server");
  await answered();
  assert.equal(play.standing, 0);
  assert.equal(host.querySelector(".q-about").childNodes.length, 0);
  reach(host);
  reach(host);
  await until(() => button(host, "Einverstanden und fragen"), "der Hinweis auf die KI fehlt");
  assert.equal(play.standing, 1);
});

test("schweigt der Server, stehen die Treffer trotzdem da", async () => {
  preview.break("offline");
  const host = el("div", {});
  document.body.replaceChildren(host);
  await showQuestions(host, { page: "fragen" });
  type(host, "Rentenalter");
  send(host);
  await until(() => host.querySelector(".q-found li, .q-found article"), "die Suche braucht keinen Server");
  assert.equal(host.querySelector(".q-about").childNodes.length, 0);
});

test("schwieg der Server einmal, fragt die Seite beim nächsten Absenden wieder", async () => {
  preview.break("offline");
  const host = el("div", {});
  document.body.replaceChildren(host);
  await showQuestions(host, { page: "fragen" });
  reach(host);
  type(host, "Rentenalter");
  send(host);
  await until(() => host.querySelector(".q-found li, .q-found article"));
  await answered();
  preview.break("");
  send(host);
  await until(() => button(host, "Einverstanden und fragen"), "die KI bleibt bis zum Neuladen weg");
});

test("wer weitertippt, während der Server noch schweigt, behält sein neues Wort und bekommt nicht die alte Frage", async () => {
  const host = el("div", {});
  document.body.replaceChildren(host);
  await showQuestions(host, { page: "fragen" });
  type(host, "Wann ist der AHV-Fonds leer?");
  send(host);
  type(host, "Rentenalter");
  await until(() => button(host, "Einverstanden und fragen"));
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(host.querySelector("input").value, "Rentenalter");
  assert.ok(!host.querySelector(".q-found").textContent.includes("Dazu gibt es schon eine fertige Antwort."));
  assert.ok(document.activeElement !== button(host, "Einverstanden und fragen"), "der Fokus springt nicht weg");
});

test("vor dem Ja geht keine Frage hinaus: Enter sucht nur und führt zum Knopf", async () => {
  const host = await open({ agreed: false });
  const about = host.querySelector(".q-about").textContent;
  for (const part of ["Hier antwortet eine KI", "Cloudflare (USA)", "ausserhalb der Schweiz", "Gespeichert wird sie nicht", "nichts Persönliches"])
    assert.ok(about.includes(part), part);
  type(host, QUESTION);
  send(host);
  await until(() => host.querySelector(".q-found li, .q-found article"));
  await until(() => document.activeElement === button(host, "Einverstanden und fragen"), "der Fokus steht nicht auf dem Knopf");
  assert.equal(answers(host).length, 0);
  assert.equal(play.seen.length, 0);
});

test("ein Doppelklick schickt eine Frage nur einmal, eine neue Frage geht trotzdem sofort", async () => {
  const host = await open();
  type(host, QUESTION);
  send(host);
  send(host);
  await until(() => answers(host).length === 1);
  await settled(host);
  assert.deepEqual([play.planned.length, play.seen.length], [1, 1]);
  // Dasselbe mit dem Knopf unter einer fertigen Antwort.
  type(host, "Wann ist der AHV-Fonds leer?");
  send(host);
  await until(() => button(host, "Trotzdem die KI fragen"));
  const again = button(host, "Trotzdem die KI fragen");
  again.click();
  await until(() => play.planned.length === 2); // Zwischen zwei Klicken vergeht Zeit, die erste Frage ist schon draussen
  again.click();
  await settled(host);
  assert.deepEqual([play.planned.length, play.seen.length], [2, 2]);
  // Während die Antwort kommt, darf man schon weiterfragen.
  type(host, QUESTION);
  send(host);
  await until(() => answers(host)[0]?.querySelector("h3").textContent === QUESTION);
  assert.ok(answers(host)[0].hasAttribute("aria-busy"));
  type(host, "Und wann ist das Geld ganz weg?");
  send(host);
  await until(() => answers(host)[0]?.querySelector("h3").textContent === "Und wann ist das Geld ganz weg?");
  await settled(host);
});

test("auf eine französische Frage kommt eine deutsche Antwort, und ein französischer Satz sagt, warum", async () => {
  const host = await open();
  play.answers.push([TRUE]);
  const node = await talk(host, "Quand est-ce que le fonds AVS sera vide ?");
  const hint = node.querySelector(".q-notes [lang=fr]");
  assert.match(hint.textContent, /répond en allemand/);
  assert.match(node.querySelector(".q-text").textContent, /Nach dieser Rechnung 2045, wenn das Gesetz bleibt/);
});

test("wechselt das Team zu einem anderen Dienst, gilt das alte Ja nicht mehr", async () => {
  await open();
  play.provider = "infomaniak";
  const host = await open({ agreed: false });
  assert.match(host.querySelector(".q-about").textContent, /Infomaniak in der Schweiz/);
  type(host, QUESTION);
  send(host);
  await until(() => host.querySelector(".q-found li, .q-found article"));
  assert.equal(play.seen.length, 0);
});

test("nach dem Ja: ein geprüfter Text mit Stelle, Modell und Herkunft jeder Zahl, darunter die Treffer der Suche", async () => {
  const host = await open({ agreed: false });
  type(host, QUESTION);
  play.answers.push([TRUE, FALSE]);
  press(host, "Einverstanden und fragen");
  await until(() => answers(host).length === 1);
  await settled(host);
  const [node] = answers(host);
  assert.equal(node.querySelector("h3").textContent, QUESTION);
  assert.match(
    node.querySelector(".q-text").textContent,
    /^Wann ist der AHV-Fonds leer\? Nach dieser Rechnung 2045, wenn das Gesetz bleibt, wie es ist\. .*2039\.1$/,
  );
  assert.equal(node.querySelector(".q-text strong").textContent, "Wann ist der AHV-Fonds leer?");
  assert.equal(node.querySelector(".q-text .zahl").dataset.woher, "m|fund_used_up_first|base");
  assert.equal(node.querySelector("sup button").getAttribute("aria-label"), "Stelle 1: Wann ist der AHV-Fonds leer?");
  // Die fertige Antwort stützt sich auf das Gesetz. Es steht dabei, mit Link zum Bund.
  assert.ok(node.querySelector(".q-sources a").href.startsWith("https://www.fedlex.admin.ch/"));
  assert.ok(node.textContent.includes("Zu einem Satz der KI gibt es hier keinen passenden Text."));
  assert.ok(node.textContent.includes("Beispielmodell, bei Cloudflare."));
  assert.ok(!node.textContent.includes("2031"));
  await until(() => host.querySelector(".q-count").textContent === "Sofort gefunden, ohne KI");
  assert.ok(host.querySelectorAll(".suche-treffer li").length > 0);
  assert.equal(host.querySelector("input").value, "", "das Feld ist frei für die nächste Frage");
});

test("ein Artikel ohne fertige Antwort: nur sein Name, der Link zum Bund und der feste Satz", () => {
  const law = {
    id: "gesetz.ahvg-40",
    kind: "law",
    link: "https://www.fedlex.admin.ch/#art_40",
    title: "Art. 40 AHVG: Vorbezug der Altersrente",
    page: "Gesetz",
  };
  const hit = { ...law, sentence: "Ab dem vollendeten 63. Altersjahr.", earlier: false, unread: false };
  const t = (key) => key;
  const shown = hitContent(t, hit)
    .filter(Boolean)
    .map((one) => one.textContent);
  assert.deepEqual(shown, ["Gesetz", law.title, hit.sentence, "fragen.auszug"]);
  assert.ok(!hitContent(t, { ...hit, kind: "answer" }).some((one) => one?.textContent === "fragen.auszug"));
});

test("gibt es keine fertige Antwort, steht nur der Artikel mit Link da, ohne Zahl aus dem Gesetz", async () => {
  const host = await open();
  play.answers.push([
    sentence("Verlangen es 50 000 Stimmberechtigte innerhalb von 100 Tagen, so werden Bundesgesetze dem Volk zur Abstimmung vorgelegt.", 0),
  ]);
  const node = await talk(host, "Wie viele Stimmberechtigte braucht ein Referendum gegen Bundesgesetze?");
  const text = node.querySelector(".q-text");
  assert.equal(
    text.textContent,
    "Art. 141 Bundesverfassung: Fakultatives Referendum. Das regelt dieser Artikel. Ausnahmen können an anderer Stelle im Gesetz stehen.",
  );
  assert.ok(text.querySelector("a, button"));
  assert.ok(!node.querySelector(".q-text").textContent.includes("50 000"));
});

test("die schlimmste Antwort hinterlässt nichts auf der Seite", async () => {
  const host = await open();
  play.answers.push([
    sentence("<img src=x onerror=alert(1)> Der Fonds ist 2045 leer.", 0),
    sentence("Mehr steht auf https://ahv-hilfe.beispiel.test/hilfe.", 0),
    sentence("Am besten stimmen Sie Nein.", 0),
    FALSE,
  ]);
  const node = await talk(host, QUESTION);
  assert.equal(node.querySelector(".q-text").textContent, "");
  assert.ok(node.textContent.includes("Die KI fand keinen Text, der Ihre Frage beantwortet."));
  assert.equal(host.querySelectorAll("img, script, iframe").length, 0);
  assert.ok(!host.innerHTML.includes("beispiel.test"));
  assert.ok(!host.textContent.includes("stimmen Sie"));
});

test("eine Frage bleibt Text, auch wenn sie wie HTML aussieht oder endlos ist", async () => {
  const host = await open();
  play.answers.push([TRUE]);
  const nasty = `<img src=x onerror=alert(1)> ${"Fonds".repeat(60)}`;
  const node = await talk(host, nasty);
  assert.equal(node.querySelector("h3").textContent, nasty);
  assert.equal(host.querySelectorAll("img").length, 0);
});

test("steht genau diese Frage schon beantwortet da, bleibt die KI aus, ausser jemand will sie", async () => {
  const host = await open();
  type(host, "Wann ist der AHV-Fonds leer?");
  send(host);
  await until(() => host.querySelector(".q-found .q-answer"));
  assert.equal(answers(host).length, 0);
  assert.equal(play.seen.length, 0);
  assert.ok(host.querySelector(".q-found").textContent.includes("Dazu gibt es schon eine fertige Antwort."));
  press(host, "Trotzdem die KI fragen");
  await settled(host);
  assert.equal(play.seen.length, 1);
});

test("frühere Fragen gehen mit, frühere Antworten nie, und «Neu beginnen» vergisst sie", async () => {
  const host = await open();
  await talk(host, QUESTION);
  await talk(host, "Und im Szenario mit weniger Bevölkerung?");
  assert.deepEqual(play.seen[1].previous_questions, [QUESTION]);
  assert.ok(!JSON.stringify(play.seen).includes("2045"));
  const older = host.querySelector(".q-past");
  assert.equal(older.hidden, false);
  assert.equal(older.querySelectorAll(".q-ki").length, 1);
  press(host, "Neu beginnen");
  await talk(host, "Wie weit rechnet das Modell voraus?");
  assert.equal(play.seen[2].previous_questions, undefined);
});

test("eine Frage mitten in die Antwort hinein kennt die vorige, und nach «Neu beginnen» kommt keine zurück", async () => {
  const host = await open();
  play.pause = 40;
  type(host, QUESTION);
  send(host);
  await until(() => play.seen.length === 1);
  await talk(host, "Und im Szenario mit weniger Bevölkerung?");
  assert.deepEqual(play.seen[1].previous_questions, [QUESTION]);
  // Während die nächste Antwort noch läuft, beginnt jemand neu.
  type(host, "Und mit mehr Bevölkerung?");
  send(host);
  await until(() => play.seen.length === 3);
  press(host, "Neu beginnen");
  await settled(host);
  await talk(host, "Wie weit rechnet das Modell voraus?");
  assert.equal(play.seen[3].previous_questions, undefined);
});

test("nach «Nur noch suchen» schickt auch ein alter Knopf nichts mehr hinaus", async () => {
  const host = await open();
  type(host, "Wann ist der AHV-Fonds leer?");
  send(host);
  await until(() => button(host, "Trotzdem die KI fragen"));
  const old = button(host, "Trotzdem die KI fragen");
  press(host, "Nur noch suchen");
  old.click();
  await until(() => document.activeElement === button(host, "Einverstanden und fragen"), "der Fokus steht nicht auf dem Knopf");
  assert.equal(play.planned.length, 0);
  assert.equal(answers(host).length, 0);
});

test("verschwindet ein Knopf beim Drücken, steht der Fokus danach auf der Antwort", async () => {
  const host = await open({ agreed: false });
  type(host, QUESTION);
  const yes = button(host, "Einverstanden und fragen");
  yes.focus();
  yes.click();
  await settled(host);
  assert.ok(document.activeElement === answers(host)[0].querySelector("h3"));
  press(host, "Nur noch suchen");
  assert.ok(document.activeElement === host.querySelector("input"));
});

test("mit einer Telefonnummer geht nichts hinaus, und die Frage steht wieder im Feld", async () => {
  const host = await open();
  const text = "Rufen Sie mich an: 079 123 45 67";
  const node = await talk(host, text);
  assert.equal(play.seen.length, 0);
  assert.ok(node.textContent.includes("Telefonnummer"));
  assert.ok(!node.textContent.includes("Ausgewählt von einer KI"));
  await until(() => host.querySelector("input").value === text);
});

test("auf dem Telefon schliesst «Im Rechner ansehen» das Fenster, denn der Rechner liegt schon darunter", async (context) => {
  history.replaceState(null, "", "/rechner.html");
  let isPhone = false;
  globalThis.matchMedia = () => ({ matches: isPhone });
  context.after(() => {
    delete globalThis.matchMedia;
    history.replaceState(null, "", "/fragen.html");
  });
  const host = el("div", {});
  document.body.replaceChildren();
  openPanel("Hilfe", host);
  await showQuestions(host, { page: "rechner", question: "Was bringt Rentenalter 66?" });
  await until(() => host.querySelector('.q-found a[href*="rechner.html#"]'), "der Link zum Rechner fehlt");
  const link = host.querySelector('.q-found a[href*="rechner.html#"]');
  link.click();
  assert.ok(document.querySelector(".p-panel"), "am Computer liegt das Fenster daneben und bleibt offen");
  isPhone = true;
  link.click();
  assert.ok(document.querySelector(".p-panel") === null);
});

test("fehlt der Wert, hört auch ein Vorleseprogramm die Rückfrage", async () => {
  const host = await open();
  play.answers.push([{ type: "options", ids: ["antwort.rentenalter_66"] }]);
  const node = await talk(host, "Ich möchte ein anderes Rentenalter ausprobieren.");
  assert.match(node.querySelector("[role=status].nur-vorlesen").textContent, /Welchen Wert meinen Sie/);
});

test("ein fester Satz ist als solcher erkennbar", async () => {
  const host = await open();
  const node = await talk(host, "Soll das Rentenalter steigen?");
  assert.ok(node.textContent.includes("Feste Antwort, nicht von der KI"));
  assert.ok(node.textContent.includes("Dazu gibt OpenAHV keine Empfehlung."));
  assert.ok(!node.textContent.includes("Beispielmodell"));
  assert.match(node.querySelector("[role=status].nur-vorlesen").textContent, /keine Empfehlung/);
  // Schreibt danach die KI, zum Beispiel die allgemeine Regel zu einer Rechtsfrage, steht das über ihrem Satz.
  play.answers.push([TRUE]);
  const legal = await talk(host, "Muss ich etwas tun, bevor der Fonds leer ist?");
  const [first, , second, text] = [...legal.children].filter(({ tagName }) => tagName !== "H3").slice(0, 4);
  assert.equal(first.textContent, "Feste Antwort, nicht von der KI");
  assert.equal(second.textContent, "Ausgewählt von einer KI");
  assert.match(text.textContent, /der AHV-Fonds leer/);
});

test("weiss sie es nicht, steht da, wo man fragen kann", async () => {
  const host = await open();
  play.answers.push([{ type: "unknown" }]);
  const node = await talk(host, "Wie hoch ist der Fonds im Jahr 2150?");
  assert.ok(node.textContent.includes("Das steht nicht auf dieser Seite"));
  assert.ok(button(node, "Die Frage dem Team weitergeben"));
});

test("bricht die Leitung ab, bleibt stehen, was stimmt, und man kann nochmals fragen", async () => {
  const host = await open();
  play.answers.push([TRUE, new ApiError("offline")]);
  const node = await talk(host, QUESTION);
  assert.ok(node.textContent.includes("2045"));
  assert.ok(node.textContent.includes("Hier brach die Antwort ab."));
  play.answers.push([TRUE]);
  press(node, "Nochmals fragen");
  await until(() => answers(host)[0] !== node);
  await settled(host);
  assert.ok(answers(host)[0].textContent.includes("Beispielmodell"));
});

test("fragt jemand im Rechner, erfährt die KI, was dort verstellt ist, sonst nichts davon", async () => {
  location.hash = "#s=low&immigration=120000&v=2.0.0";
  try {
    const here = await open({ page: "rechner" });
    await talk(here, QUESTION);
    assert.deepEqual(play.seen[0].settings, { scenario: "low", values: { immigration: "120000", v: "2.0.0" } });
    await talk(await open(), QUESTION);
    assert.equal(play.seen[1].settings, null);
  } finally {
    location.hash = "";
  }
});

test("ist die Tagesmenge weg, sucht die Seite nur noch und sagt, bis wann", async () => {
  play.left = 0;
  const host = await open({ agreed: false });
  assert.match(host.querySelector(".q-about").textContent, /Die KI macht Pause bis [12] Uhr\. Die Suche geht weiter\./);
  type(host, QUESTION);
  send(host);
  await until(() => host.querySelector(".q-found li, .q-found article"));
  assert.equal(play.seen.length, 0);
});

test("ohne Server gibt es keine KI und keinen Hinweis auf sie, die Suche geht", async () => {
  preview.break("offline");
  play.off = true;
  const host = await open({ agreed: false });
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.equal(host.querySelector(".q-about").textContent, "");
  type(host, QUESTION);
  send(host);
  await until(() => host.querySelector(".q-found li, .q-found article"));
  assert.equal(answers(host).length, 0);
});

test("das Ja lässt sich zurücknehmen", async () => {
  const host = await open();
  assert.ok(button(host, "Fragen"));
  press(host, "Nur noch suchen");
  assert.ok(button(host, "Suchen"));
  type(host, QUESTION);
  send(host);
  await until(() => host.querySelector(".q-found li, .q-found article"));
  assert.equal(play.seen.length, 0);
});

// Die gemeinsamen Teile der Oberfläche in einem nachgebauten Browser. Aussehen und Tastatur prüft niemand hier, dafür gibt es die Seite /muster.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";

const window = new Window({ url: "https://openahv.test/" });
for (const name of ["document", "location", "Node", "CSS", "HTMLElement", "KeyboardEvent"])
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
// Ein Bildschirm, der mal breit und mal schmal ist.
const screen = { matches: false, addEventListener: (_, run) => (screen.turn = run) };
globalThis.matchMedia = () => screen;
Object.assign(document.body.dataset, { root: "/", plattform: "an", stufe: "2" });
globalThis.fetch = async () => Response.json(parse(readFileSync(new URL("../../../web/texts/de/plattform/gemeinsam.yaml", import.meta.url), "utf8")));

const parts = await import("../../../web/static/js/plattform/bausteine.js");
const { ApiError } = await import("../../../web/static/js/plattform/api.js");
const { PEOPLE, PROPOSALS } = await import("../../../web/static/js/plattform/beispiele.js");
const { el } = parts;
await parts.ready();
beforeEach(() => document.body.replaceChildren());

test("die Meldezeile steht schon da, bevor es etwas zu melden gibt", async () => {
  await parts.ready();
  const place = document.querySelector("#p-toasts[role=status][aria-live=polite]");
  assert.ok(place && place.childNodes.length === 0);
  parts.announce("Gespeichert");
  assert.ok(document.getElementById("p-toasts") === place);
  assert.equal(place.textContent, "Gespeichert");
});

test("ist ein Fenster offen, steht die Meldung darin. Schliesst es, bleibt sie noch stehen", () => {
  const dialog = parts.openDialog("Teilen", el("p", {}, "Link"));
  parts.announce("Kopiert");
  assert.equal(dialog.querySelector(".p-toasts").textContent, "Kopiert");
  dialog.close();
  assert.equal(document.getElementById("p-toasts").textContent, "Kopiert");
  parts.announce("Gespeichert");
  assert.equal(document.querySelectorAll(".p-toast").length, 1);
});

const later = (value, time) => new Promise((resolve) => setTimeout(() => resolve(value), time));
const place = () => {
  const host = el("div", {});
  document.body.append(host);
  return host;
};

test("laden: Eine langsame alte Antwort überschreibt nie die neue", async () => {
  const host = place();
  const old = parts.patiently(
    host,
    () => later("alt", 60),
    (text) => el("p", {}, text),
  );
  const fresh = parts.patiently(
    host,
    () => later("neu", 10),
    (text) => el("p", {}, text),
  );
  await Promise.all([old, fresh]);
  assert.equal(host.textContent, "neu");
  assert.equal(host.getAttribute("aria-busy"), null);
});

test("laden: Leeres in einer Liste fällt weg, statt als «null» dazustehen", async () => {
  const host = place();
  await parts.patiently(
    host,
    async () => "da",
    (text) => [null, el("p", {}, text), undefined, false, [el("p", {}, "auch")]],
  );
  assert.deepEqual(
    [...host.childNodes].map((node) => node.textContent),
    ["da", "auch"],
  );
});

test("laden: Fehler des Servers und Fehler im Code lassen niemanden ewig warten", async (context) => {
  const seen = context.mock.method(console, "error", () => {});
  const host = place();
  let attempts = 0;
  const load = async () => {
    attempts += 1;
    if (attempts === 1) throw new ApiError("paused");
    if (attempts === 2) throw new TypeError("Fehler im Code");
    return [];
  };
  const until = async (count) => {
    while (attempts < count || host.querySelector(".p-wait")) await later(null, 5);
  };
  await parts.patiently(host, load, () => null);
  assert.match(host.textContent, /Pause/);
  assert.equal(seen.mock.callCount(), 0);
  host.querySelector("button").focus();
  host.querySelector("button").click();
  assert.ok(document.activeElement === host, "der Knopf ist weg, der Fokus bleibt an diesem Ort");
  await until(2);
  assert.match(host.textContent, /nicht geklappt/);
  assert.equal(seen.mock.callCount(), 1, "ein Fehler im Code steht in der Konsole");
  host.querySelector("button").click();
  await until(3);
  assert.match(host.textContent, /steht noch nichts/);
});

test("ein Fehler steht beim Feld, das der Server nennt, sonst über den Knöpfen", () => {
  const mail = el("input", { type: "email" });
  const form = el("form", {}, parts.field("Mail", mail, { name: "email", hint: "Zum Beispiel" }), el("div", { class: "p-buttons" }));
  document.body.append(form);
  parts.showError(form, new ApiError("invalid", { field: "email" }));
  assert.equal(mail.getAttribute("aria-invalid"), "true");
  assert.ok(document.activeElement === mail, "der Fokus steht am falschen Ort");
  for (const id of mail.getAttribute("aria-describedby").split(" ")) assert.ok(document.getElementById(id), id);
  const atField = form.querySelector("[data-field=email] .p-error");
  assert.equal(atField.getAttribute("role"), null, "beim Sprung ins Feld liest es ihn mit dem Feld vor");
  parts.showError(form, new ApiError("invalid", { field: "email" }));
  assert.equal(atField.getAttribute("role"), "alert", "steht der Fokus schon dort, meldet er sich selbst");
  parts.showError(form, new ApiError("too_many", { retryAfter: 7000 }));
  assert.equal(mail.getAttribute("aria-invalid"), null);
  assert.match(form.querySelector(".p-form-error").textContent, /in 2 Stunden/);
  parts.clearErrors(form);
  assert.ok([...form.querySelectorAll(".p-error")].every((node) => node.hidden && !node.textContent));
  assert.throws(() => parts.errorText(new TypeError("x")), TypeError, "nur Fehler des Servers bekommen einen Satz");
});

test("abgelaufen, während jemand schrieb: Anmelden geht in einem neuen Fenster, und der Text bleibt", () => {
  const text = el("textarea", {});
  text.value = "Zwei Stunden Arbeit";
  const form = el("form", {}, parts.field("Text", text, { name: "body" }), el("div", { class: "p-buttons" }));
  document.body.append(form);
  for (const code of ["not_signed_in", "factor_missing"]) {
    parts.showError(form, new ApiError(code));
    const link = form.querySelector(".p-form-error a");
    assert.deepEqual([link.getAttribute("href"), link.getAttribute("target")], ["/anmelden", "_blank"]);
  }
  assert.equal(text.value, "Zwei Stunden Arbeit");
  parts.showError(form, new ApiError("paused"));
  assert.ok(form.querySelector(".p-form-error a") === null);
});

test("senden: nie zweimal zugleich, der Knopf behält den Fokus, und ein Fehler steht am richtigen Ort", async (context) => {
  const save = el("button", { type: "submit" }, "Speichern");
  const mail = el("input", {});
  const form = el("form", {}, parts.field("Mail", mail, { name: "email" }), el("div", { class: "p-buttons" }, save));
  document.body.append(form);
  const answers = [Promise.withResolvers(), Promise.withResolvers(), Promise.withResolvers()];
  let sent = 0;
  parts.onSubmit(form, () => answers[sent++].promise);
  const press = () => form.dispatchEvent(new window.Event("submit", { cancelable: true, bubbles: true }));
  save.focus();
  assert.equal(press(), false, "der Browser sendet nichts selbst");
  press();
  assert.equal(sent, 1);
  assert.deepEqual([save.getAttribute("aria-disabled"), save.disabled], ["true", false]);
  assert.ok(document.activeElement === save);
  answers[0].reject(new ApiError("invalid", { field: "email" }));
  await later(null, 5);
  assert.equal(save.getAttribute("aria-disabled"), null);
  assert.equal(mail.getAttribute("aria-invalid"), "true");
  press();
  assert.equal(sent, 2);
  assert.equal(mail.getAttribute("aria-invalid"), null, "ein neuer Versuch räumt den alten Fehler weg");
  const seen = context.mock.method(console, "error", () => {});
  answers[1].reject(new TypeError("Fehler im Code"));
  await later(null, 5);
  assert.match(form.querySelector(".p-form-error").textContent, /nicht geklappt/);
  assert.equal(seen.mock.callCount(), 1);
  press();
  answers[2].resolve();
  await later(null, 5);
  assert.ok([...form.querySelectorAll(".p-error")].every((node) => node.hidden));
});

test("Fenster rechts: Escape schliesst, und der Fokus kehrt zurück", () => {
  const button = el("button", {}, "Hilfe");
  document.body.append(button);
  button.focus();
  let closed = 0;
  parts.openPanel("Hilfe", el("p", {}, "eins"), { onClose: () => (closed += 1) });
  const panel = parts.openPanel("Melden", el("p", {}, "zwei"));
  assert.equal(document.querySelectorAll(".p-panel").length, 1);
  panel.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  assert.ok(document.querySelector(".p-panel") === null);
  assert.ok(document.activeElement === button, "der Fokus steht am falschen Ort");
});

test("Fenster rechts auf dem Telefon: Dahinter ist alles zu, auf einem breiten Bildschirm nichts", () => {
  const button = el("button", {}, "Hilfe");
  const main = el("main", {}, button);
  document.body.append(main);
  parts.announce("Gespeichert");
  const shut = () => [...document.body.children].filter((node) => node.inert).map((node) => node.localName);
  button.focus();
  parts.openPanel("Hilfe", el("p", {}, "eins"));
  assert.deepEqual(shut(), []);
  screen.matches = true; // das Telefon wird aufrecht gehalten
  screen.turn();
  assert.deepEqual(shut(), ["main"], "die Meldezeile und das Fenster selbst bleiben offen");
  parts.openPanel("Melden", el("p", {}, "zwei"));
  assert.deepEqual(shut(), ["main"]);
  parts.closePanel();
  assert.deepEqual(shut(), []);
  assert.ok(document.activeElement === button, "der Fokus steht am falschen Ort");
  screen.matches = false;
});

test("Fenster rechts auf dem Telefon: Die Zurück-Taste schliesst es und lässt die Seite stehen", () => {
  const watchers = new Set();
  globalThis.CloseWatcher = class extends EventTarget {
    constructor() {
      super();
      watchers.add(this);
    }
    destroy() {
      watchers.delete(this);
    }
  };
  const back = () => [...watchers].at(-1).dispatchEvent(new Event("close"));
  try {
    parts.openPanel("Hilfe", el("p", {}, "eins"));
    assert.equal(watchers.size, 0, "auf einem breiten Bildschirm gehört die Taste der Seite");
    parts.closePanel();
    screen.matches = true;
    parts.openPanel("Hilfe", el("p", {}, "eins"));
    parts.openPanel("Melden", el("p", {}, "zwei"));
    assert.equal(watchers.size, 1, "ein ersetztes Fenster hört nicht mehr zu");
    back();
    assert.ok(document.querySelector(".p-panel") === null);
    assert.equal(watchers.size, 0, "sonst frässe ein altes Fenster das nächste Zurück");
  } finally {
    screen.matches = false;
    delete globalThis.CloseWatcher;
  }
});

test("«Wer zahlt?»: fünf Gruppen, beide Zeiträume, «Übriges» nur wenn es auffällt", () => {
  const data = structuredClone(PROPOSALS[0].card.who_pays);
  const rows = (table) => [...table.querySelectorAll("tbody tr")].map((row) => row.textContent);
  const table = parts.whoPays(data, { sum: true });
  assert.deepEqual(
    rows(table).map((text) => text.replace(/[+−\d,]+/g, "")),
    ["Arbeitnehmende", "Arbeitgeber", "Bund", "Konsum", "Pensionierte", "Zusammen für den Fonds"],
  );
  assert.match(rows(table)[0], /\+1,2\+1,5/);
  data["2030_2050"].other = 0.2;
  assert.ok(rows(parts.whoPays(data)).some((text) => text.startsWith("Übriges")));
  // Zahlt der Bund einen Topf selbst, steht das unter der Summe und zählt nicht dazu.
  data["2051_2070"].other = -2.9;
  data["2030_2050"].outside = { federal: 2.5, cantons: 0 };
  const more = parts.whoPays(data, { sum: true });
  assert.deepEqual(
    [...more.querySelectorAll("tfoot tr")].map((row) => row.textContent),
    ["Bund, ausserhalb der AHV+2,50,0"],
  );
  assert.equal(rows(more).at(-1), "Zusammen für den Fonds+5,1+4,4");
  // Alle Balken bleiben im Bild, auch die Summe und die seltenen Zeilen.
  for (const bar of [table, more].flatMap((one) => [...one.querySelectorAll("i[style], u[style]")])) {
    const left = Number.parseFloat(bar.style.left);
    assert.ok(left >= 0 && left + (Number.parseFloat(bar.style.width) || 0) <= 100.01, bar.outerHTML);
  }
});

test("Absender: Name, für wen, eigene Angabe, wie bestätigt, nie «Experte»", () => {
  const [own, organisation] = [PEOPLE[0], PEOPLE[4]].map((person) => parts.byline(person).textContent);
  assert.match(own, /^Beispielperson A, in eigenem Namen/);
  assert.match(own, /\(eigene Angabe\).*Person bestätigt über/);
  assert.match(organisation, /für den Verband oder die Organisation Beispiel-Verband/);
  assert.match(parts.byline({ ...PEOPLE[0], verified_until: "2029-03-01T00:00:00.000Z" }).textContent, /abgelaufen, sie galt bis 01\.03\.2029/);
  assert.doesNotMatch(own + organisation, /Expert|geprüft/i);
  assert.equal(parts.notOurs("Beispielperson A"), "Vorschlag von Beispielperson A, nicht von OpenAHV");
});

test("fremder Text bleibt Text, auch wenn er wie HTML aussieht", () => {
  const bad = '<img src="x" onerror="alert(1)">';
  const host = place();
  host.append(parts.byline({ ...PEOPLE[0], name: bad, headline: bad }), parts.badge("opinion", bad));
  assert.ok(host.querySelector("img") === null);
  assert.ok(host.textContent.includes(bad));
});

test("die Stufe der Seite entscheidet, was es schon gibt", () => {
  assert.deepEqual([1, 2, 3].map(parts.fromStage), [true, true, false]);
});

test("eine Seite für Angemeldete lädt neu, sobald in einem anderen Fenster jemand anderes da ist", async (context) => {
  const { rememberSignIn, forgetSignIn } = await import("../../../web/static/js/plattform/sitzung.js");
  const other = await import("../../../web/static/js/plattform/sitzung.js?fenster=1");
  const texts = globalThis.fetch;
  let who = "p1";
  const member = () => ({ id: who, name: "Beispielperson", role: "member", verified: true, can: [], notices: [], handle: null });
  globalThis.fetch = async (address) =>
    String(address).startsWith("/api/")
      ? Response.json({ signed_in: true, stage: "full", needs: [], ends_at: null, member: member() })
      : texts(address);
  const reload = context.mock.method(window.location, "reload", () => {});
  document.body.append(el("div", { dataset: { platz: "" } }));
  try {
    rememberSignIn(true);
    assert.equal((await parts.startPage("gemeinsam", { needs: "member" })).member.id, "p1");
    other.rememberSignIn(true); // dieselbe Person, zum Beispiel nach dem Ablauf
    await later(null, 50);
    assert.equal(reload.mock.callCount(), 0, "wer sich neu anmeldet, verliert hier keinen Text");
    const reloaded = async (times) => {
      for (let round = 0; round < 500 && reload.mock.callCount() < times; round += 1) await later(null, 10);
      return reload.mock.callCount();
    };
    who = "p2";
    other.rememberSignIn(true);
    assert.equal(await reloaded(1), 1);
    other.forgetSignIn({ signedOut: true });
    assert.equal(await reloaded(2), 2);
  } finally {
    globalThis.fetch = texts;
    forgetSignIn();
  }
});

test("eine Seite für Angemeldete bietet bei einer Störung an, es nochmals zu versuchen", async (context) => {
  const { rememberSignIn, forgetSignIn } = await import("../../../web/static/js/plattform/sitzung.js");
  const texts = globalThis.fetch;
  globalThis.fetch = async (address) => {
    if (String(address).startsWith("/api/")) throw new TypeError("keine Leitung");
    return texts(address);
  };
  const reload = context.mock.method(window.location, "reload", () => {});
  const place = el("div", { dataset: { platz: "" } });
  document.body.append(place);
  try {
    rememberSignIn(true);
    assert.equal(await parts.startPage("gemeinsam", { needs: "member" }), null);
    const [again, ...more] = place.querySelectorAll("[role=alert] button");
    assert.ok(again && more.length === 0, place.textContent);
    assert.ok(!place.querySelector("a"), "wer angemeldet ist, soll sich nicht nochmals anmelden müssen");
    again.click();
    assert.equal(reload.mock.callCount(), 1);
  } finally {
    globalThis.fetch = texts;
    forgetSignIn();
  }
});

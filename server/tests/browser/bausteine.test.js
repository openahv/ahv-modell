// Die gemeinsamen Teile der Oberfläche in einem nachgebauten Browser. Aussehen und Tastatur prüft niemand hier, dafür gibt es die Seite /muster.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";

const window = new Window({ url: "https://openahv.test/" });
for (const name of ["document", "location", "Node", "CSS", "HTMLElement", "KeyboardEvent"])
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
Object.assign(document.body.dataset, { root: "/", plattform: "an", stufe: "2" });
globalThis.fetch = async () => Response.json(parse(readFileSync(new URL("../../../web/texts/de/plattform/gemeinsam.yaml", import.meta.url), "utf8")));

const parts = await import("../../../web/static/js/plattform/bausteine.js");
const { ApiError } = await import("../../../web/static/js/plattform/api.js");
const { PEOPLE, PROPOSALS } = await import("../../../web/static/js/plattform/beispiele.js");
const { el } = parts;
await parts.ready();
beforeEach(() => document.body.replaceChildren());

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
  host.querySelector("button").click();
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
  assert.equal(document.activeElement, mail);
  for (const id of mail.getAttribute("aria-describedby").split(" ")) assert.ok(document.getElementById(id), id);
  parts.showError(form, new ApiError("too_many", { retryAfter: 7000 }));
  assert.equal(mail.getAttribute("aria-invalid"), null);
  assert.match(form.querySelector(".p-form-error").textContent, /in 2 Stunden/);
  parts.clearErrors(form);
  assert.ok([...form.querySelectorAll(".p-error")].every((node) => node.hidden && !node.textContent));
  assert.throws(() => parts.errorText(new TypeError("x")), TypeError, "nur Fehler des Servers bekommen einen Satz");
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
  assert.equal(document.querySelector(".p-panel"), null);
  assert.equal(document.activeElement, button);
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
  // Alle Balken bleiben im Bild, auch die Summe.
  for (const bar of table.querySelectorAll("i[style], u[style]")) {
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
  assert.equal(host.querySelector("img"), null);
  assert.ok(host.textContent.includes(bad));
});

test("die Stufe der Seite entscheidet, was es schon gibt", () => {
  assert.deepEqual([1, 2, 3].map(parts.fromStage), [true, true, false]);
});

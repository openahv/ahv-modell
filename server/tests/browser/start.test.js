// Die drei ausgelosten Vorschläge auf der Startseite. Genau eine Anfrage, ohne Konto, und ohne Antwort merkt niemand etwas (W-35).

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { parse } from "yaml";

const window = new Window({ url: "https://openahv.test/" });
for (const name of ["document", "location", "localStorage", "sessionStorage", "Node", "CSS"])
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
Object.assign(document.body.dataset, { page: "index", root: "/", plattform: "an", stufe: "3" });

const { PROPOSALS, PEOPLE } = await import("../../../web/static/js/plattform/beispiele.js");
const texts = parse(readFileSync(new URL("../../../web/texts/de/plattform/gemeinsam.yaml", import.meta.url), "utf8"));
const items = PROPOSALS.slice(0, 5).map((proposal, index) => ({
  code: proposal.code,
  kind: "proposal",
  title: proposal.content.title ?? "Beispiel",
  summary: "Beispiel",
  author: PEOPLE[index],
  card: proposal.card,
}));

let asked = [];
let answer = null;
globalThis.fetch = async (address, options) => {
  const url = new URL(address, location.href);
  if (url.pathname === "/daten/plattform/texte-gemeinsam.json") return Response.json(texts);
  asked.push(url);
  return answer(url, options);
};

// Der Abschnitt, wie er in web/texts/de/pages/index.md steht.
const source = readFileSync(new URL("../../../web/texts/de/pages/index.md", import.meta.url), "utf8");
const SECTION = /^@mit (<section id="p-cards".*<\/section>)/m.exec(source)[1];
beforeEach(() => {
  asked = [];
  document.body.innerHTML = SECTION;
});
let run = 0;
const openPage = () => import(`../../../web/static/js/plattform/start.js?lauf=${++run}`);
const settled = async (check, patience = 4000) => {
  const started = Date.now();
  while (!check() && Date.now() - started < patience) await new Promise((resolve) => setTimeout(resolve, 10));
};
const section = () => document.getElementById("p-cards");

test("drei Karten mit einer einzigen Anfrage, neu ausgelost erst auf Wunsch", async () => {
  answer = async () => Response.json({ items, next: null, lot: 1 });
  await openPage();
  await settled(() => !section().hidden);
  assert.equal(section().querySelectorAll("li.p-card").length, 3);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].searchParams.get("lot"), null);
  const again = document.getElementById("p-cards-again");
  again.click();
  again.click(); // wer zweimal klickt, bekommt trotzdem nur ein Los
  await settled(() => asked.length === 2);
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(asked.length, 2);
  const lot = Number(asked[1].searchParams.get("lot"));
  assert.ok(Number.isInteger(lot) && lot >= 1 && lot <= 9999, `Los ${lot}`);
});

test("ging «Neu auslosen» schief, bleiben die Karten stehen, und ein Satz sagt warum", async () => {
  answer = async () => Response.json({ items, next: null, lot: 1 });
  await openPage();
  await settled(() => !section().hidden);
  const before = document.getElementById("p-cards-place").innerHTML;
  answer = async () => Promise.reject(new TypeError("Failed to fetch"));
  document.getElementById("p-cards-again").click();
  await settled(() => document.querySelector(".p-toast"));
  assert.match(document.querySelector(".p-toast").textContent, /Server antwortet/);
  assert.equal(section().hidden, false);
  assert.equal(document.getElementById("p-cards-place").innerHTML, before);
});

test("kein Vorschlag oder kein Server: Der Abschnitt fehlt, sonst nichts", async () => {
  for (const reply of [
    async () => Response.json({ items: [], next: null, lot: 1 }),
    async () => Promise.reject(new TypeError("Failed to fetch")),
    async () => new Response("<!doctype html>", { headers: { "Content-Type": "text/html" } }),
  ]) {
    answer = reply;
    asked = [];
    await openPage();
    await settled(() => asked.length === 1);
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(section().hidden, true);
    assert.ok(document.querySelector(".p-toast") === null);
  }
});

test("schweigt der Server, gibt die Seite nach drei Sekunden auf", async () => {
  let aborted = null;
  answer = (_, { signal }) =>
    new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => {
        aborted = Date.now();
        reject(signal.reason);
      });
    });
  const started = Date.now();
  await openPage();
  await settled(() => aborted !== null);
  assert.ok(aborted - started < 3500, `${aborted - started} ms`);
  assert.equal(section().hidden, true);
});

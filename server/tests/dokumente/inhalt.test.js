// Der Browser hält dieselben Grenzen ein wie der Server. Sonst schreibt jemand etwas, das der Server nachher ablehnt.

import assert from "node:assert/strict";
import { test } from "node:test";
import * as browser from "../../../web/static/js/plattform/arbeitsplatz/inhalt.js";
import * as server from "../../src/dokumente/vorschlag.js";
import { FORMS } from "../../src/rahmen/aufrufe.js";
import { problemsOf } from "../../src/rahmen/formen.js";
import { proposal } from "./vorschlag-beispiel.js";

const MODEL = proposal().model;
const inBrowser = (content) => browser.problemInProposal(content, problemsOf, FORMS.ProposalContent);

test("dieselben Grenzen wie in der Schnittstelle und auf dem Server", () => {
  const { properties } = FORMS.ProposalContent;
  for (const list of ["steps", "evidence", "side_effects", "objections", "assumptions", "open"])
    assert.equal(browser.MOST[list], properties[list].maxItems, list);
  assert.equal(browser.MOST.tests, properties.goal.properties.tests.maxItems);
  for (const [name, most] of Object.entries(server.MOST)) assert.equal(browser.MOST[name], most, name);
});

test("beide finden an tausend verfälschten Vorschlägen dasselbe", () => {
  // Jeder Fall ändert eine zufällige Stelle. Die Zufallsfolge ist fest, damit ein Fund sich wiederholen lässt.
  let seed = 130;
  const random = (limit) => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % limit;
  };
  const VALUES = [null, "", 0, -1, 5, "x".repeat(5000), [], {}, "m1", "b1", true, "[[need vat_points m1 2050]]"];
  const nodes = (value) => (value !== null && typeof value === "object" ? [value, ...Object.values(value).flatMap(nodes)] : []);
  let refused = 0;
  for (let round = 0; round < 1000; round += 1) {
    const content = proposal();
    const places = nodes(content).filter((node) => Object.keys(node).length);
    const place = places[random(places.length)];
    const key = Object.keys(place)[random(Object.keys(place).length)];
    if (random(5) === 0) delete place[key];
    else if (Array.isArray(place) && random(3) === 0) place.push(structuredClone(place[key]));
    else place[key] = VALUES[random(VALUES.length)];
    const text = JSON.parse(JSON.stringify(content)); // ein Loch in einer Liste wird zu null, wie auf dem Weg zum Server
    const found = server.problemInProposal(text);
    assert.equal(inBrowser(text), found, JSON.stringify([round, key]));
    refused += found === null ? 0 : 1;
  }
  assert.ok(refused > 300 && refused < 950, String(refused));
});

test("ein leerer Vorschlag ist gültig, und Kennungen wiederholen sich nie", () => {
  const content = browser.emptyProposal(MODEL);
  assert.equal(inBrowser(content), null);
  const ids = new Set();
  for (let index = 0; index < browser.MOST.steps; index += 1) {
    const id = browser.newPartId("steps", content);
    assert.match(id, /^m\d{4,6}$/);
    ids.add(id);
    content.steps.push({ id, title: "", levers: [], why: "", alternatives: [], evidence: [], affected: "" });
    assert.equal(browser.roomFor("steps", content), index < browser.MOST.steps - 1);
  }
  assert.equal(ids.size, browser.MOST.steps);
  assert.equal(inBrowser(content), null);
  content.steps[0].alternatives = Array.from({ length: browser.MOST.alternatives }, (_, n) => ({
    id: `a${n}`,
    text: "",
    settings: null,
    why_not: "",
  }));
  assert.equal(browser.roomFor("alternatives", content), false);
});

test("Marken: Wörter der Person und Zahlen des Modells, in der richtigen Reihenfolge", () => {
  const text = "Fehlt [[need vat_points m1 2050]], ohne [[m fund_used_up_first ohne]]. [[quatsch]] [[q fund_ratio alles 2050]]";
  assert.deepEqual(browser.splitMarks(text), [
    { text: "Fehlt " },
    { mark: "need vat_points m1 2050", kind: "need", what: "vat_points", run: "m1", year: 2050 },
    { text: ", ohne " },
    { mark: "m fund_used_up_first ohne", kind: "m", what: "fund_used_up_first", run: "ohne", year: null },
    { text: ". [[quatsch]] " },
    { mark: "q fund_ratio alles 2050", kind: "q", what: "fund_ratio", run: "alles", year: 2050 },
  ]);
  assert.deepEqual(browser.splitMarks(""), []);
  assert.deepEqual(browser.splitMarks("nur Text"), [{ text: "nur Text" }]);
  assert.deepEqual(browser.marksOf(proposal({ summary: text })).length, 3);
  assert.equal(browser.needsOf(proposal({ summary: `${text} [[need vat_points m1 2051]]` })), 2);
});

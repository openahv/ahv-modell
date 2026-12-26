// Selbst weiterrechnen prüft auch uns: Dieselbe Einstellung gibt dieselbe Zahl. Sonst steht es da und lässt sich mit einem Klick melden.

import assert from "node:assert/strict";
import { test } from "node:test";
import { openPage, refuse } from "../hilfe/seite.js";

const { showComparison, compareWithStored, firstDifference, runsToCheck } = await import("../../../web/static/js/plattform/vorschlaege/abgleich.js");
const { HANDLERS } = await import("../../../web/static/js/plattform/attrappe.js");
const { MODEL, PROPOSALS } = await import("../../../web/static/js/plattform/beispiele.js");

const CODE = "K7M2QX";
const { runs } = PROPOSALS.find(({ code }) => code === CODE).result;
/** Die drei Läufe, wie sie der Browser rechnet. change ändert einen davon, sonst den mittleren. */
const runOf = (change = () => {}, name = "base") => {
  const { base, low, high } = structuredClone(runs);
  const mine = { base, low, high };
  change(mine[name]);
  return mine;
};
const at = (run, year) => year - run.years.from;
const offBy = (factor) => (run) => {
  run.yearly.fund_ratio[at(run, 2050)] *= factor;
};

async function shown(run, model = MODEL) {
  const page = await openPage("verwaltung", { files: { "plattform/modell": model } });
  const host = document.createElement("div");
  document.querySelector("main").replaceChildren(host);
  await showComparison(host, CODE, run);
  return page;
}

test("dieselben Zahlen: ein Satz, kein Knopf, auch bei winzigen Rundungen und mehr Reihen im Rechner", async () => {
  const page = await shown(
    runOf((run) => {
      offBy(1 + 1e-13)(run);
      run.yearly.anderes = [1, 2, 3];
    }),
  );
  await page.see("Ihr Browser kommt beim Fonds auf dieselben Zahlen");
  await page.see("rechnet er hier nicht nach");
  page.hides("Unterschied melden");
});

test("beginnt der Rechner in einem andern Jahr, vergleicht er trotzdem dieselben Jahre", async () => {
  const mine = runOf((one) => {
    one.years.from -= 2;
    for (const name of Object.keys(one.yearly)) one.yearly[name] = [1, 2, ...one.yearly[name]];
  });
  assert.equal((await compareWithStored(CODE, mine)).same, true);
  offBy(1.01)(mine.base);
  assert.deepEqual((await compareWithStored(CODE, mine)).difference.year, 2050);
});

test("eine andere Zahl mit demselben Modell: Es steht da, und ein Klick meldet genau das, was man lesen kann", async (t) => {
  const page = await shown(runOf(offBy(1.01)));
  await page.see("Hier stimmt etwas nicht.");
  await page.see("für den Fonds Ende 2050");
  const send = HANDLERS.createTicket;
  let sent = null;
  t.mock.method(HANDLERS, "createTicket", (asked) => {
    sent = asked.body;
    return send(asked);
  });
  await page.press("Unterschied melden");
  await page.see("Die Meldung ist angekommen, Nummer");
  page.hides("Unterschied melden");
  assert.equal(sent.kind, "wrong_number");
  assert.equal(sent.subject, `vorschlag:${CODE}/2`);
  assert.ok(document.querySelector("main details").textContent.includes(sent.body), "alles, was mitgeht, steht da");
  assert.ok(sent.body.includes(String(runs.base.yearly.fund_ratio[at(runs.base, 2050)])), "ungerundet, sonst hilft es niemandem");
  assert.equal(sent.with_account, undefined);
});

test("kommt die Antwort nicht an, meldet ein zweiter Klick dasselbe nochmals und nicht doppelt", async (t) => {
  const page = await shown(runOf(offBy(1.01)));
  const keys = [];
  refuse(t, "createTicket", "offline");
  const send = HANDLERS.createTicket;
  t.mock.method(HANDLERS, "createTicket", (asked) => {
    keys.push(asked.body.client_key);
    return send(asked);
  });
  await page.press("Unterschied melden");
  await page.see("Der Server antwortet gerade nicht");
  await page.press("Unterschied melden");
  await page.see("Die Meldung ist angekommen");
  assert.equal(new Set(keys).size, 1);
});

test("eine fehlende Zahl ist auch ein Unterschied", async () => {
  const { same, difference } = await compareWithStored(
    CODE,
    runOf((run) => {
      run.yearly.fund_ratio[at(run, 2050)] = null;
    }),
  );
  assert.deepEqual([same, difference.year, difference.here], [false, 2050, null]);
});

test("ein neueres Modell darf anders rechnen: Das steht da, und niemand muss etwas melden", async (t) => {
  t.mock.method(HANDLERS, "getPublished", () => {
    const { code, content, result, title } = structuredClone(PROPOSALS.find((one) => one.code === CODE));
    result.model = { ...result.model, version: "1.9.0", commit: "b".repeat(40), fingerprint: "b".repeat(64) };
    return { code, kind: "proposal", state: "public", title, content, result, result_now: null, edition: 1 };
  });
  const page = await shown(runOf(offBy(1.01)));
  await page.see("ist mit dem Modell 1.9.0 (bbbbbbb) gerechnet");
  page.hides("Unterschied melden");
});

test("liegt ein Ergebnis des heutigen Modells da, gilt dieses und nicht jenes von der Freigabe", async (t) => {
  t.mock.method(HANDLERS, "getPublished", () => {
    const { content, result, card } = structuredClone(PROPOSALS.find((one) => one.code === CODE));
    const [old, oldCard] = structuredClone([result, card]);
    old.model.fingerprint = "b".repeat(64);
    for (const run of Object.values(old.runs)) offBy(2)(run);
    oldCard.fund_months["2050"] *= 2;
    return { code: CODE, kind: "proposal", state: "public", content, result: old, card: oldCard, result_now: result, card_now: card, edition: 1 };
  });
  assert.equal((await compareWithStored(CODE, runOf())).same, true);
});

test("sieht man den Vorschlag nicht mehr, rechnet man weiter und liest, dass der Vergleich fehlt", async (t) => {
  refuse(t, "getPublished", "not_found");
  const page = await shown(runOf());
  await page.see("liess sich nicht prüfen");
  page.hides("Unterschied melden");
});

test("ausserhalb der Vorschau gilt dieselbe Genauigkeit wie bei der Eichung", () => {
  const kept = { years: { from: 2025 }, yearly: { fund_ratio: [100, 200] } };
  const run = (value) => ({ years: { from: 2025 }, yearly: { fund_ratio: [100, value] } });
  assert.equal(firstDifference(run(200 + 1e-8), kept), null);
  assert.equal(firstDifference(run(200 + 1e-6), kept).year, 2026);
});

test("ein Lauf ohne gemeinsame Reihe gilt nie als gleich", async () => {
  await assert.rejects(compareWithStored(CODE, { base: { years: { from: 2025 }, yearly: {} } }), TypeError);
});

/** Der Server liefert den Vorschlag mit einer Änderung an Inhalt, Karte oder Ergebnis. */
const published = (t, change) =>
  t.mock.method(HANDLERS, "getPublished", () => {
    const { content, result, card, title } = structuredClone(PROPOSALS.find((one) => one.code === CODE));
    const document = { code: CODE, kind: "proposal", state: "public", title, content, result, card, result_now: null, card_now: null, edition: 1 };
    change(document);
    return document;
  });
const found = async (mine = runOf()) => {
  const { same, difference } = await compareWithStored(CODE, mine);
  return difference ? [difference.run, difference.year] : same;
};

test("stimmt nur die Karte nicht, oder nur ein Verlauf, gilt nichts als gleich", async (t) => {
  assert.equal(await found(), true);
  for (const [change, expected] of [
    [({ card }) => (card.fund_months["2050"] += 1), ["base", 2050]],
    [({ card }) => (card.fund_low_high["2070"][0] += 1), ["low", 2070]],
    [({ card }) => (card.fund_low_high["2070"][1] = null), ["high", 2070]],
    [({ result }) => offBy(1.01)(result.runs.high), ["high", 2050]],
    [({ result }) => (result.runs.base.yearly.expenditure_2025_prices[at(result.runs.base, 2035)] *= 1.01), ["base", 2035]],
    [({ result }) => delete result.runs.low, ["low", 2050]],
    [({ result }) => result.runs.base.yearly.fund_ratio.splice(30), ["base", 2070]],
  ]) {
    published(t, change);
    assert.deepEqual(await found(), expected, String(change));
  }
});

test("verweigert das Modell einen Verlauf hier und dort, ist das kein Unterschied", async (t) => {
  published(t, ({ result, card }) => {
    delete result.runs.low;
    for (const year of ["2050", "2070"]) card.fund_low_high[year][0] = null;
  });
  assert.equal(await found({ ...runOf(), low: null }), true);
  assert.deepEqual(await found(), ["low", 2050]);
});

test("wählt die Person ein anderes Szenario oder eigene Annahmen, prüft der Browser ihren Lauf und die drei gemeinsamen", async (t) => {
  const known = { levers: { steuer: { measure: true }, topf: { measure: false } } };
  const names = (values, scenario = "low") =>
    runsToCheck(known, { scenario, values }).map(([name, based_on, used]) => [name, based_on, Object.keys(used)]);
  assert.deepEqual(names({ steuer: 1 }), [
    ["base", "base", ["steuer"]],
    ["low", "low", ["steuer"]],
    ["high", "high", ["steuer"]],
  ]);
  assert.deepEqual(names({ steuer: 1, topf: 2, "assumption.pflege": "ganz" })[0], ["own", "low", ["steuer", "topf", "assumption.pflege"]]);
  assert.equal(names({ steuer: 1, topf: 2 }).length, 4);
  // Eine eigene Annahme, die nichts ändert: Abgelegt ist dann nur der Lauf im Szenario der Person
  published(t, ({ content }) => (content.settings.scenario = "low"));
  assert.equal(await found({ own: structuredClone(runs.low), ...runOf() }), true);
  assert.deepEqual(await found({ own: structuredClone(runs.base), ...runOf() }), ["own", runs.low.years.from + 1]);
  published(t, ({ content, result }) => {
    content.settings.scenario = "low";
    result.runs.own = structuredClone(result.runs.low);
    offBy(1.5)(result.runs.own);
  });
  assert.deepEqual(await found({ own: structuredClone(runs.low), ...runOf() }), ["own", 2050]);
});

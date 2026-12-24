// Der Weg eines Ergebnisses durch den Browser und die Eichung auf dem Server, mit einem gespielten Rechner. Ob die Zahlen des Modells stimmen, prüft
// tests/test_plattform_vorschlaege_ergebnis.py.

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";
import { isCalibrated } from "../../src/ergebnisse/eichung.js";
import { newServer } from "../hilfe/server.js";

const MODEL = { version: "2.0.0", commit: "a".repeat(40), fingerprint: "a".repeat(64), data_as_of: "2025-12-31" };
const RULES = { stufen: { gesetz: {} } };
const CONTENT = { format: 1, settings: { scenario: "base", values: {} }, steps: [] };
const CASES = [
  { scenario: "base", values: { a: 1 } },
  { scenario: "low", values: { b: 2 } },
];
const NUMBERS = [90.5, 0.25, 0, -4121.651106046576, 2037];
const FILES = {
  "/daten/recht/huerden.json": RULES,
  "/daten/recht/eichung.json": { cases: CASES, numbers: NUMBERS },
  "/daten/plattform/modell.json": MODEL,
  "/daten/stand.json": { bytecode: true },
};
globalThis.document = { body: { dataset: { root: "/" } } };
const lost = new Set(); // Dateien, die gerade nicht ankommen
globalThis.fetch = async (address) => (address in FILES && !lost.has(address) ? Response.json(FILES[address]) : new Response("", { status: 404 }));

// Der Rechner im Hintergrund: lädt oder lädt nicht, und beantwortet jede Frage mit dem, was der Test vorgibt.
let workers = [];
let asked = [];
let loads = () => "bereit";
let model = () => ({ ok: true });
globalThis.Worker = class extends EventTarget {
  constructor() {
    super();
    workers.push(this);
  }
  terminate() {
    this.ended = true;
  }
  postMessage(message) {
    const say = (data) => setImmediate(() => this.onmessage({ data }));
    if (message.type === "start") say({ type: loads(), message: "kein Netz" });
    if (message.type !== "zusatz") return;
    asked.push(message);
    say({ type: "zusatz", id: message.id, answer: model(message.request, message.call) });
  }
};
const { Rechenkern } = await import("../../../web/static/js/rechenkern.js");

// Jeder Test beginnt wie eine frisch geöffnete Seite: Auch was ergebnis.js lädt, kommt neu.
let visit = 0;
registerHooks({
  resolve(name, context, next) {
    const found = next(name, context);
    const [same = ""] = /\?besuch=\d+$/.exec(context.parentURL) ?? [];
    return { ...found, url: found.url + same };
  },
});
const openPage = async () => {
  visit += 1;
  return import(`../../../web/static/js/plattform/vorschlaege/ergebnis.js?besuch=${visit}`);
};
beforeEach(() => {
  workers = [];
  asked = [];
  loads = () => "bereit";
  lost.clear();
});

const threeSteps = ({ step }) => (step === undefined ? { ok: true, card: { starts: 2030 }, result: { runs: {} } } : { ok: true, steps: 3 });
const inTwoParts = (numbers) => (request) => ({ ok: true, numbers: request.cases[0].scenario === "base" ? numbers.slice(0, 3) : numbers.slice(3) });
const either = (request, call) => (call === "calibration_json" ? inTwoParts(NUMBERS) : threeSteps)(request);
const caught = async (promise) => {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return assert.fail("kein Fehler");
};

test("jeder Lauf geht einzeln an den Rechner, erst am Schluss kommt das Ganze", async () => {
  const { computeResult } = await openPage();
  model = threeSteps;
  const shares = [];
  const { card, result } = await computeResult(CONTENT, { onProgress: (share) => shares.push(share) });
  assert.deepEqual(
    asked.map(({ module, call, request }) => [module, call, request.step]),
    [0, 1, 2, undefined].map((step) => ["web_result", "proposal_json", step]),
  );
  assert.ok(asked.every(({ request }) => request.content === CONTENT));
  assert.deepEqual(asked.at(-1).request.rules, RULES);
  assert.deepEqual(shares, [0, 0.25, 0.5, 0.75, 1]);
  assert.deepEqual(card, { starts: 2030, model: MODEL });
  assert.deepEqual([result.model, result.runs], [MODEL, {}]);
  assert.ok(Math.abs(Date.now() - Date.parse(result.computed_at)) < 60_000);
});

test("zwei Ergebnisse zur selben Zeit laden einen Rechner, nicht zwei", async () => {
  const { computeResult, calibrate } = await openPage();
  model = either;
  await Promise.all([computeResult(CONTENT), computeResult(CONTENT), calibrate()]);
  assert.equal(workers.length, 1);
});

test("hat die Seite schon einen Rechner, lädt kein zweiter", async () => {
  const { computeResult } = await openPage();
  model = threeSteps;
  const kernel = new Rechenkern(() => {});
  await kernel.start();
  await computeResult(CONTENT, { kernel });
  assert.equal(workers.length, 1);
  assert.equal(asked.length, 4);
});

// Wo die Seite abbrechen kann: zwischen zwei Läufen, während eines Laufs und während das Modell alles zusammensetzt.
for (const [where, shares, runs, stops] of [
  ["zwischen zwei Läufen", [0, 0.25, 0.5], 2, { share: 0.5 }],
  ["während eines Laufs", [0, 0.25], 2, { step: 1 }],
  ["ganz am Schluss", [0, 0.25, 0.5, 0.75], 4, { step: undefined }],
])
  test(`ein Abbruch ${where} wirkt sofort, und kein Lauf und kein Balken kommt mehr`, async () => {
    const { computeResult } = await openPage();
    const leaving = new AbortController();
    const seen = [];
    model = (request) => {
      if ("step" in stops && request.step === stops.step) leaving.abort();
      return threeSteps(request);
    };
    const onProgress = (share) => {
      seen.push(share);
      if (share === stops.share) leaving.abort();
    };
    assert.equal((await caught(computeResult(CONTENT, { signal: leaving.signal, onProgress }))).name, "AbortError");
    for (let turn = 0; turn < 20; turn += 1) await new Promise(setImmediate);
    assert.deepEqual([seen, asked.length], [shares, runs]);
  });

for (const [name, answer, more] of [
  [
    "mit den Reglern",
    { ok: false, problems: [{ code: "outside_range", parameter: "a" }] },
    { problems: [{ code: "outside_range", parameter: "a" }] },
  ],
  ["mit seinen Worten", { ok: false, message: "Die Beiträge reichen nicht" }, { explanation: "Die Beiträge reichen nicht" }],
])
  test(`lehnt das Modell die Einstellung ab, sagt der Fehler es ${name}`, async () => {
    const { computeResult } = await openPage();
    for (const refusal of [() => answer, ({ step }) => (step === undefined ? answer : { ok: true, steps: 1 })]) {
      model = refusal;
      const error = await caught(computeResult(CONTENT));
      assert.deepEqual([error.name, error.code, error.reason], ["ApiError", "unavailable", "refused"]);
      assert.deepEqual({ problems: error.problems, explanation: error.explanation }, { problems: [], explanation: "", ...more });
    }
  });

test("lädt der Rechner nicht, heisst es «offline», und der nächste Versuch gelingt", async () => {
  model = either;
  for (const breaks of [() => (loads = () => "fehler"), ...Object.keys(FILES).map((address) => () => lost.add(address))]) {
    const { computeResult, calibrate } = await openPage();
    breaks();
    const first = await Promise.allSettled([computeResult(CONTENT), calibrate()]);
    const codes = first.filter(({ status }) => status === "rejected").map(({ reason }) => reason.code);
    assert.ok(codes.length && codes.every((code) => code === "offline"), String(codes));
    loads = () => "bereit";
    lost.clear();
    const [{ card }, numbers] = await Promise.all([computeResult(CONTENT), calibrate()]);
    assert.deepEqual([card.starts, numbers], [2030, NUMBERS]);
  }
});

test("kommt das Modul für Vorschläge nicht an, heisst es «offline» und nicht «abgelehnt»", async () => {
  const { computeResult, calibrate } = await openPage();
  model = () => ({ ok: false, fault: "offline", message: "Failed to fetch" });
  for (const start of [() => computeResult(CONTENT), calibrate]) assert.equal((await caught(start())).code, "offline");
  model = either;
  assert.equal((await computeResult(CONTENT)).card.starts, 2030);
});

test("ein Fehler im Code ist keine Ablehnung des Modells", async () => {
  const { computeResult } = await openPage();
  model = () => ({ ok: false, fault: "failed", message: "KeyError" });
  const error = await caught(computeResult(CONTENT));
  assert.deepEqual([error.code, error.reason, error.problems], ["unavailable", "failed", []]);
});

test("stürzt der Rechner mitten in der Arbeit ab, wartet niemand ewig, und der nächste Aufruf lädt einen neuen", async () => {
  const { computeResult, calibrate } = await openPage();
  model = (request) => {
    workers[0].onmessage = () => {}; // er antwortet nie mehr
    workers[0].dispatchEvent(new Event("error"));
    return threeSteps(request);
  };
  const failed = await Promise.all([caught(computeResult(CONTENT)), caught(calibrate())]);
  assert.deepEqual(
    failed.map(({ reason }) => reason),
    ["failed", "failed"],
  );
  assert.equal(workers[0].ended, true);
  model = either;
  assert.equal((await computeResult(CONTENT)).card.starts, 2030);
  assert.equal(workers.length, 2);
});

test("bricht die Seite beim Laden ab, wartet niemand mehr", async () => {
  const { computeResult, calibrate } = await openPage();
  loads = () => "lädt noch"; // der Rechner meldet sich nie
  for (const start of [(options) => computeResult(CONTENT, options), calibrate]) {
    const leaving = new AbortController();
    const waiting = caught(start({ signal: leaving.signal }));
    setImmediate(() => leaving.abort());
    assert.equal((await waiting).name, "AbortError");
  }
  assert.deepEqual(asked, []);
});

test("die Eichung rechnet jeden Fall und gibt die Zahlen der Reihe nach", async () => {
  const { calibrate } = await openPage();
  model = inTwoParts(NUMBERS);
  assert.deepEqual(await calibrate(), NUMBERS);
  await calibrate();
  assert.deepEqual(
    asked.map(({ call, request }) => [call, request.cases]),
    [...CASES, ...CASES].map((one) => ["calibration_json", [one]]),
  );
});

// Eine Zahl um einen Teil von einer Milliarde verschoben. Unter eins zählt der Abstand selbst.
const shifted = (index, by) => NUMBERS.map((number, place) => (place === index ? number + by * Math.max(1, Math.abs(number)) : number));

test("Browser und Server lassen dieselbe kleine Abweichung zu und lehnen dieselbe grössere ab", async () => {
  const { calibrate } = await openPage();
  await newServer({ files: { "daten/recht/eichung.json": JSON.stringify(FILES["/daten/recht/eichung.json"]) } });
  const both = async (numbers) => {
    model = inTwoParts(numbers);
    const here = await calibrate().then(
      () => true,
      (error) => {
        assert.deepEqual([error.code, error.reason], ["unavailable", "miscalibrated"]);
        return false;
      },
    );
    return [here, await isCalibrated(numbers)];
  };
  for (const index of NUMBERS.keys())
    for (const sign of [1, -1]) {
      assert.deepEqual(await both(shifted(index, sign * 0.9e-9)), [true, true], `Zahl ${index}`);
      assert.deepEqual(await both(shifted(index, sign * 1.1e-9)), [false, false], `Zahl ${index}`);
    }
  assert.deepEqual(await both(NUMBERS.slice(0, -1)), [false, false]);
  assert.deepEqual(await both([...NUMBERS, 1]), [false, false]);
});

test("kennt der Server die Zahlen des Baus nicht, ist nichts geeicht", async () => {
  await newServer();
  assert.equal(await isCalibrated(NUMBERS), false);
  await newServer({ files: { "daten/recht/eichung.json": '{"cases": [], "numbers": []}' } });
  assert.equal(await isCalibrated([]), false);
});

// Die Einstellung eines Vorschlags ohne Bildschirm: ein Zug ist ein Schritt, eine alte Zahl gilt nie als fertig, Paare laufen zusammen, und jede Reform hat ihre
// Massnahme. Der Rechner ist gespielt, die Regler sind die echten aus dem Bau der Seite, soweit sie hier nötig sind.

import assert from "node:assert/strict";
import { test } from "node:test";

globalThis.document ??= { body: { dataset: { root: "/" } } };
const modules = "../../../web/static/js/plattform/arbeitsplatz/";
const { openSetting } = await import(`${modules}einstellen.js`);
const { setSettings, moveLevers, setText, add } = await import(`${modules}bearbeiten.js`);
const { emptyProposal } = await import(`${modules}inhalt.js`);

const MODEL = { version: "2.0.0", commit: "a".repeat(40), data_as_of: "2025-12-31" };
const PAIR = ["reference_age_men", "reference_age_women"];
const LAWS = [...PAIR, "vat_ahv_standard_rate_points", "contribution_rate_employee", "contribution_rate_employer"];
const NAMES = {
  reference_age_men: "Referenzalter der Männer",
  reference_age_women: "Referenzalter der Frauen",
  vat_ahv_standard_rate_points: "Mehrwertsteuer",
};
/** Dieselbe Form wie loadLevers(), klein und ohne Dateien. */
const levers = {
  annahmen: { parameters: Object.fromEntries([...LAWS, "immigration"].map((id) => [id, { slider: {} }])), uncertain: { assumptions: [] } },
  regler: { settings: {} },
  runs: { runs: { base: { name: "base" }, low: { name: "low" }, high: { name: "high" } } },
  isMeasure: (id) => LAWS.includes(id),
  cardOf: (id) => id,
  pairOf: (id) => (PAIR.includes(id) ? { lead: PAIR[0], partner: PAIR[1] } : null),
  partnerOf: (id) => (PAIR.includes(id) ? PAIR.find((one) => one !== id) : null),
  titleOf: (id, both = false) => (both && PAIR.includes(id) ? "Referenzalter, Frauen und Männer" : (NAMES[id] ?? id)),
  idOf: ({ scenario, values }) => JSON.stringify([scenario, Object.entries(values).sort()]),
};

/** Ein Vorschlag, der sich nur merkt, was in ihn geschrieben wurde. */
function newDraft() {
  let content = emptyProposal(MODEL);
  const steps = [];
  return {
    steps,
    get content() {
      return content;
    },
    set content(next) {
      content = next;
    },
    change(edit, { key }) {
      const next = structuredClone({ draft: content });
      edit(next);
      if (JSON.stringify(next.draft) === JSON.stringify(content)) return;
      content = next.draft;
      if (steps.at(-1) !== key) steps.push(key);
    },
  };
}

/** Ein Rechner, der erst antwortet, wenn die Prüfung es sagt. Das Ergebnis nennt die Einstellung, zu der es gehört. */
function newKernel({ refuses = () => false } = {}) {
  const waiting = [];
  const calls = [];
  const ask = (kind, scenario, values) =>
    new Promise((resolve) => {
      calls.push(kind);
      const given = structuredClone(values);
      waiting.push(() =>
        resolve(refuses(given) ? { ok: false, problems: [{ code: "sperrzone" }] } : { ok: true, ms: 1, result: { scenario, of: given } }),
      );
    });
  return {
    calls,
    waiting,
    rechnen: (scenario, values, need) => ask(need === false && calls.at(-1) !== "zug" ? "lauf" : "lauf", scenario, values),
    wirkung: async ({ step, groups }) => {
      calls.push("wirkung");
      return step === undefined ? { ok: true, effects: { groups } } : { ok: true, steps: Object.keys(groups).length };
    },
  };
}
const tick = () => new Promise((resolve) => setImmediate(resolve));
/** Beantwortet alles, was wartet, in der gewünschten Reihenfolge. */
async function answer(kernel, order = (list) => list) {
  for (const reply of order(kernel.waiting.splice(0))) reply();
  await tick();
}

function open(t, options = {}) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const draft = newDraft();
  const drawn = [];
  const moving = [];
  const setting = openSetting({
    draft,
    levers,
    model: MODEL,
    isWritable: () => options.isWritable !== false,
    onDraw: (what) => drawn.push(what),
    onMove: (is) => moving.push(is),
  });
  const kernel = newKernel(options);
  return { draft, setting, kernel, drawn, moving };
}
/** Was zu sehen ist: die Werte des Ergebnisses, wenn es als fertig gilt. */
const seen = (setting) => (setting.isCurrent ? (setting.state.result?.of ?? {}) : null);

test("ein Zug am Regler ist ein einziger Schritt, und beim Ziehen steht nichts im Vorschlag, bis die Person loslässt", async (t) => {
  const { draft, setting, kernel, moving } = open(t);
  setting.use(kernel);
  t.mock.timers.tick(1);
  for (const value of [1.5, 1.6, 1.7]) setting.change("vat_ahv_standard_rate_points", value, true);
  assert.deepEqual(draft.content.settings.values, {});
  setting.settle();
  assert.deepEqual(draft.content.settings.values, { vat_ahv_standard_rate_points: 1.7 });
  assert.deepEqual(draft.steps, ["regler:vat_ahv_standard_rate_points"]);
  assert.deepEqual(moving, [true, false]);
  setting.settle();
  assert.equal(moving.length, 2, "ein zweites Loslassen tut nichts mehr");
});

test("zwei schnelle Änderungen, fünfzigmal in jeder Reihenfolge der Antworten: Nie steht eine alte Zahl als fertig da", async (t) => {
  const { setting, kernel } = open(t);
  setting.use(kernel);
  let seed = 5;
  const random = (limit) => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % limit;
  };
  for (let round = 0; round < 50; round += 1) {
    const [first, second] = [random(20) / 10, 2 + random(20) / 10];
    setting.change("vat_ahv_standard_rate_points", first, random(2) === 1);
    if (random(2)) t.mock.timers.tick(150);
    setting.change("vat_ahv_standard_rate_points", second, random(2) === 1);
    if (random(2)) await answer(kernel, (list) => (random(2) ? list : list.reverse()));
    assert.ok(
      [null, second].includes(seen(setting)?.vat_ahv_standard_rate_points ?? null),
      `Runde ${round}: Als fertig steht ${JSON.stringify(seen(setting))} da`,
    );
    setting.settle();
    for (let again = 0; again < 4; again += 1) {
      t.mock.timers.tick(150);
      await answer(kernel);
    }
    assert.equal(seen(setting)?.vat_ahv_standard_rate_points, second, `Runde ${round}: Am Schluss gilt die letzte Änderung`);
  }
});

test("ein gekoppeltes Paar bewegt sich zusammen, getrennt jeder für sich, und gespeichert sind immer zwei Werte", async (t) => {
  const { draft, setting } = open(t);
  const both = { reform: { value: 66, start: 2030, per_year: 0.25 } };
  assert.equal(setting.isCoupled("reference_age_women"), true);
  setting.change("reference_age_men", both);
  assert.deepEqual(draft.content.settings.values, { reference_age_men: both, reference_age_women: both });
  assert.deepEqual(
    draft.content.steps.map(({ title, levers: ids }) => [title, ids]),
    [["Referenzalter, Frauen und Männer", PAIR]],
  );
  setting.couple("reference_age_women", false);
  setting.change("reference_age_women", 65.5);
  assert.deepEqual(draft.content.settings.values, { reference_age_men: both, reference_age_women: 65.5 });
  assert.equal(setting.isCoupled("reference_age_men"), false);
  setting.couple("reference_age_women", true);
  assert.deepEqual(draft.content.settings.values.reference_age_women, both, "wieder verbunden gilt der Wert des ersten");
  setting.change("reference_age_men", null);
  assert.deepEqual([draft.content.settings.values, draft.content.steps], [{}, []]);
});

test("kommt eine andere Einstellung in den Vorschlag, gilt sie, ausser jemand zieht gerade", async (t) => {
  const { draft, setting, kernel } = open(t);
  setting.use(kernel);
  t.mock.timers.tick(1);
  const outside = (value) => {
    draft.content = { ...draft.content, settings: { scenario: "low", values: { vat_ahv_standard_rate_points: value } } };
    setting.sync();
  };
  outside(3);
  assert.deepEqual([setting.state.scenario, setting.state.values], ["low", { vat_ahv_standard_rate_points: 3 }]);
  assert.equal(setting.isCurrent, false);
  t.mock.timers.tick(1);
  await answer(kernel);
  assert.deepEqual(seen(setting), { vat_ahv_standard_rate_points: 3 });
  setting.change("vat_ahv_standard_rate_points", 2, true);
  outside(4);
  assert.equal(setting.state.values.vat_ahv_standard_rate_points, 2, "wer zieht, behält seinen Regler");
});

test("kann das Modell nicht rechnen, gilt wieder die letzte gültige Einstellung, auch im Vorschlag, und die Seite weiss warum", async (t) => {
  const { draft, setting, kernel } = open(t, { refuses: ({ vat_ahv_standard_rate_points: value }) => value > 9 });
  setting.use(kernel);
  setting.change("vat_ahv_standard_rate_points", 2);
  t.mock.timers.tick(150);
  await answer(kernel);
  setting.change("vat_ahv_standard_rate_points", 10);
  t.mock.timers.tick(150);
  await answer(kernel);
  assert.deepEqual([setting.state.values, draft.content.settings.values], [{ vat_ahv_standard_rate_points: 2 }, { vat_ahv_standard_rate_points: 2 }]);
  assert.equal(setting.problem.problems[0].code, "sperrzone");
  assert.deepEqual(seen(setting), { vat_ahv_standard_rate_points: 2 });
});

test("nach dem Lauf rechnet das Modell jeden Regler allein, ein Paar als einen, und eine neue Änderung bricht ab", async (t) => {
  const { setting, kernel, drawn } = open(t);
  setting.use(kernel);
  setting.change("reference_age_men", 66);
  setting.change("vat_ahv_standard_rate_points", 2);
  t.mock.timers.tick(150);
  await answer(kernel);
  t.mock.timers.tick(400);
  for (let again = 0; again < 8; again += 1) await tick();
  assert.deepEqual(setting.state.effects.groups, { reference_age_men: PAIR, vat_ahv_standard_rate_points: ["vat_ahv_standard_rate_points"] });
  assert.equal(drawn.at(-1), "wirkung");
  setting.change("vat_ahv_standard_rate_points", 3);
  assert.equal(setting.state.effects, null);
});

test("wer nicht schreiben darf, verstellt nichts", (t) => {
  const { draft, setting } = open(t, { isWritable: false });
  setting.change("vat_ahv_standard_rate_points", 2);
  setting.setScenario("low");
  setting.setAssumptions({ "assumption.pflege": "ganz" });
  assert.deepEqual([setting.state.values, setting.state.scenario, draft.steps], [{}, "base", []]);
});

// ---- Regler und Massnahmen -----------------------------------------------------------------------------------------------------------------------------------

const set = (content, values, scenario = "base") => setSettings(content, { scenario, values, model: MODEL }, levers);

test("jede Reform hat ihre Massnahme, eine Annahme keine", () => {
  const content = emptyProposal(MODEL);
  set(content, { vat_ahv_standard_rate_points: 2, immigration: { support: 40_000 } });
  assert.deepEqual(
    content.steps.map(({ title, levers: ids }) => [title, ids]),
    [["Mehrwertsteuer", ["vat_ahv_standard_rate_points"]]],
  );
  const [{ id }] = content.steps;
  set(content, { vat_ahv_standard_rate_points: 3 });
  assert.equal(content.steps[0].id, id, "dieselbe Massnahme, nur ein anderer Wert");
});

test("zurückgestellt: Eine Massnahme ohne ein Wort verschwindet, eine mit Text oder Einwand bleibt", () => {
  for (const write of [
    null,
    (content, id) => setText(content, `${id}.why`, "Darum."),
    (content, id) => setText(content, `${id}.title`, "Mehr Geld aus dem Konsum"),
    (content, id) => add(content, "objections", { step: id, text: "Trifft alle." }),
  ]) {
    const content = emptyProposal(MODEL);
    set(content, { vat_ahv_standard_rate_points: 2 });
    write?.(content, content.steps[0].id);
    set(content, {});
    assert.equal(content.steps.length, write === null ? 0 : 1);
    if (write) assert.deepEqual(content.steps[0].levers, []);
  }
});

test("wofür das «Warum so?» geschrieben ist, merkt sich die Massnahme, und ohne Text nichts", () => {
  const content = emptyProposal(MODEL);
  set(content, { vat_ahv_standard_rate_points: 2 });
  const [{ id }] = content.steps;
  setText(content, `${id}.why`, "Genügt gerade.");
  set(content, { vat_ahv_standard_rate_points: 3 });
  assert.deepEqual(content.steps[0].written_for, { vat_ahv_standard_rate_points: 2 });
  setText(content, `${id}.why`, "");
  assert.equal("written_for" in content.steps[0], false);
});

test("einen Regler zu einer anderen Massnahme legen, oder in eine eigene", () => {
  const content = emptyProposal(MODEL);
  set(content, { reference_age_men: 66, reference_age_women: 66, vat_ahv_standard_rate_points: 2 });
  const [age, vat] = content.steps.map(({ id }) => id);
  assert.equal(moveLevers(content, ["vat_ahv_standard_rate_points"], age, levers.titleOf), age);
  assert.deepEqual(
    content.steps.map(({ id, levers: ids }) => [id, ids]),
    [[age, [...PAIR, "vat_ahv_standard_rate_points"]]],
    "die leere alte Massnahme ist weg",
  );
  const own = moveLevers(content, PAIR, null, levers.titleOf);
  assert.ok(own !== age && own !== vat);
  assert.deepEqual(content.steps.at(-1).title, "Referenzalter, Frauen und Männer");
});

test("sind schon zwölf Massnahmen da, zählt eine weitere Reform zu den übrigen, und nichts geht verloren", () => {
  const content = emptyProposal(MODEL);
  for (let index = 0; index < 12; index += 1) add(content, "steps", { title: `Nummer ${index}` });
  set(content, { vat_ahv_standard_rate_points: 2 });
  assert.equal(content.steps.length, 12);
  assert.deepEqual(content.settings.values, { vat_ahv_standard_rate_points: 2 });
});

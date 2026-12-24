// Die Einstellung eines Vorschlags ohne Bildschirm: ein Zug ist ein Schritt, eine alte Zahl gilt nie als fertig, Paare laufen zusammen, und jede Reform hat ihre
// Massnahme. Der Rechner ist gespielt, die Regler sind die echten aus dem Bau der Seite, soweit sie hier nötig sind.
// biome-ignore-all lint/suspicious/noThenProperty: «then» heisst in einer Einstellung «danach»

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
  annahmen: {
    parameters: Object.fromEntries([...LAWS, "immigration"].map((id) => [id, { slider: {}, values: { base: 1 } }])),
    uncertain: { assumptions: [] },
  },
  regler: { settings: {} },
  runs: {
    model: { first_projection_year: 2026, reform_start: 2030 },
    runs: { base: { name: "base" }, low: { name: "low" }, high: { name: "high" } },
  },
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
    rechnen: (scenario, values) => ask("lauf", scenario, values),
    ahead: (scenario, values) => ask("voraus", scenario, values),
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

function open(t, { sliders = {}, ...options } = {}) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const [id, { slider }] of Object.entries(levers.annahmen.parameters)) {
    for (const name of Object.keys(slider)) delete slider[name];
    Object.assign(slider, sliders[id]);
  }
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

test("kann das Modell in einem anderen Szenario nicht rechnen, kommen das alte Szenario und alle Regler zusammen zurück", async (t) => {
  let isBroken = false;
  const { draft, setting, kernel } = open(t, { refuses: () => isBroken });
  setting.use(kernel);
  setting.change("vat_ahv_standard_rate_points", 2);
  setting.change("immigration", 7);
  t.mock.timers.tick(150);
  await answer(kernel);
  const before = structuredClone(draft.content.settings);
  isBroken = true;
  setting.setScenario("low");
  t.mock.timers.tick(150);
  await answer(kernel);
  assert.deepEqual([setting.state.scenario, setting.state.values], ["base", before.values]);
  assert.deepEqual([draft.content.settings, setting.problem.isRestored], [before, true]);
});

test("rechnet das Modell schon den gespeicherten Vorschlag nicht, bleibt er, wie er ist", async (t) => {
  const { draft, setting, kernel } = open(t, { refuses: () => true });
  draft.content = { ...draft.content, settings: { scenario: "low", values: { vat_ahv_standard_rate_points: 2 } } };
  setting.sync();
  setting.use(kernel);
  t.mock.timers.tick(150);
  await answer(kernel);
  assert.deepEqual(draft.content.settings, { scenario: "low", values: { vat_ahv_standard_rate_points: 2 } });
  assert.deepEqual([draft.steps, setting.problem.isRestored, setting.isCurrent], [[], false, false]);
});

test("zwei verschiedene Werte eines Paars: Trifft der eine beim Ziehen den anderen, bleiben sie trotzdem getrennt", (t) => {
  const { draft, setting } = open(t);
  draft.content = { ...draft.content, settings: { scenario: "base", values: { reference_age_men: 67, reference_age_women: 66 } } };
  setting.sync();
  assert.equal(setting.isCoupled("reference_age_women"), false);
  for (const value of [66.5, 67, 68]) setting.change("reference_age_women", value, true);
  setting.settle();
  assert.deepEqual(draft.content.settings.values, { reference_age_men: 67, reference_age_women: 68 });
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

// ---- Im Voraus gerechnet ------------------------------------------------------------------------------------------------------------------------------------

const LAW = { min: 0, max: 3, step: 0.5, reform: true };
const reform = (value) => ({ reform: { value, start: 2030, per_year: null } });
/** Lässt das Modell alles rechnen, was es im Leerlauf rechnen will. */
async function idle(kernel) {
  for (let round = 0; round < 200 && kernel.waiting.length; round += 1) await answer(kernel);
}

test("der offene Regler: Das Modell rechnet jede Stellung im Voraus, und beim Ziehen steht sie sofort da, als fertiges Ergebnis", async (t) => {
  const { setting, kernel } = open(t, { sliders: { vat_ahv_standard_rate_points: LAW } });
  setting.use(kernel);
  setting.look("vat_ahv_standard_rate_points");
  t.mock.timers.tick(99);
  await tick();
  assert.deepEqual(kernel.calls, [], "wer eine Karte nur kurz öffnet, löst nichts aus");
  t.mock.timers.tick(200);
  await idle(kernel);
  assert.deepEqual(kernel.calls, Array(6).fill("voraus"), "sieben Stellungen, und die siebte ist das Szenario selbst");
  for (const value of [2, 2.5, 3, 0.5]) {
    setting.change("vat_ahv_standard_rate_points", reform(value), true);
    assert.deepEqual(seen(setting), { vat_ahv_standard_rate_points: reform(value) }, "ohne zu warten");
  }
  assert.ok(!kernel.calls.includes("lauf"), "beim Ziehen fragt niemand das Modell");
});

test("ein gekoppeltes Paar, eine zweite Stufe, ein Punkt einer Entwicklung, eine blosse Zahl: Das Vorausgerechnete passt zu dem, was die Karte schreibt", async (t) => {
  const stages = (value) => ({ reform: { value: 1, start: 2028, per_year: null, then: [{ value, start: 2036, per_year: null }] } });
  const near = (level) => ({ support: 100, near: { year: 2070, level } });
  const cases = [
    [PAIR[0], { min: 60, max: 70, step: 1, reform: true }, reform(66), reform(68), PAIR],
    ["vat_ahv_standard_rate_points", LAW, stages(1.5), stages(2.5)],
    ["immigration", { min: 0, max: 300, step: 10, support_year: 2055 }, near(90), near(150)],
    ["contribution_rate_employee", { min: 1, max: 9, step: 1 }, 4, 7],
  ];
  for (const [id, slider, before, after, ids = [id]] of cases) {
    const { setting, kernel } = open(t, { sliders: Object.fromEntries(ids.map((one) => [one, slider])) });
    setting.use(kernel);
    setting.change(id, before);
    t.mock.timers.tick(200);
    await idle(kernel);
    setting.look(id);
    t.mock.timers.tick(300);
    await idle(kernel);
    const count = kernel.calls.filter((call) => call === "lauf").length;
    setting.change(id, after, true);
    assert.deepEqual(seen(setting), Object.fromEntries(ids.map((one) => [one, after])), id);
    assert.equal(kernel.calls.filter((call) => call === "lauf").length, count, id);
    setting.stop();
    t.mock.timers.reset();
  }
});

test("ein feiner Regler: Bis das genaue Ergebnis da ist, steht das letzte auf dem Weg dorthin, als unfertig", async (t) => {
  const { setting, kernel, drawn } = open(t, { sliders: { immigration: { min: 0, max: 300_000, step: 1000 } } });
  setting.use(kernel);
  setting.change("immigration", 100_000);
  t.mock.timers.tick(200);
  await idle(kernel);
  setting.look("immigration");
  t.mock.timers.tick(300);
  await idle(kernel);
  assert.equal(kernel.calls.filter((call) => call === "voraus").length, 60, "nicht jede der 301 Stellungen, und die jetzige liegt schon da");
  drawn.length = 0;
  setting.change("immigration", 152_000, true);
  assert.deepEqual([drawn.includes("lauf"), setting.isCurrent, setting.state.result.of], [true, false, { immigration: 150_000 }]);
  setting.change("immigration", 149_000, true);
  assert.deepEqual(setting.state.result.of, { immigration: 150_000 }, "zurück um ein Weniges: 145'000 läge schon hinter dem Regler");
  await idle(kernel);
  assert.deepEqual(seen(setting), { immigration: 149_000 });
});

test("zuerst rechnet es gleich daneben, dann grob über den ganzen Regler, und in die Richtung, in die er sich bewegt", async (t) => {
  const { setting, kernel } = open(t, { sliders: { vat_ahv_standard_rate_points: { min: 0, max: 40, step: 1 } } });
  const asked = [];
  kernel.ahead = async (_scenario, values) => {
    asked.push(values.vat_ahv_standard_rate_points);
    await new Promise((resolve) => kernel.waiting.push(resolve));
    return { ok: true, result: { of: values } };
  };
  setting.use(kernel);
  setting.change("vat_ahv_standard_rate_points", 20);
  t.mock.timers.tick(200);
  await idle(kernel);
  setting.look("vat_ahv_standard_rate_points");
  t.mock.timers.tick(300);
  for (let round = 0; round < 8; round += 1) await answer(kernel);
  assert.deepEqual(asked.slice(0, 9), [19, 21, 18, 22, 12, 28, 4, 36, 16]);
  setting.change("vat_ahv_standard_rate_points", 21, true);
  await answer(kernel);
  await answer(kernel);
  assert.ok(
    asked.slice(-2).every((value) => value > 21),
    "jetzt geht es nach oben",
  );
});

/** Ein Rechner mit gestellter Uhr: Jeder Lauf dauert gleich lang, und zwischen den Schritten vergeht Zeit. */
function newClock(t, kernel, run) {
  let now = 0;
  const running = [];
  t.mock.method(performance, "now", () => now);
  const asked = [];
  for (const kind of ["ahead", "rechnen"]) {
    kernel[kind] = (_scenario, values) =>
      new Promise((resolve) => {
        asked.push([kind, structuredClone(values)]);
        const before = running.at(-1)?.at ?? now; // das Modell rechnet eins nach dem anderen
        running.push({ at: Math.max(before, now) + run, reply: () => resolve({ ok: true, ms: run, result: { of: structuredClone(values) } }) });
      });
  }
  return {
    asked,
    /** Lässt so viel Zeit vergehen, in Schritten von fünf Millisekunden. */
    async pass(ms) {
      for (const end = now + ms; now < end; ) {
        now += 5;
        t.mock.timers.tick(5);
        await tick();
        while (running.length && running[0].at <= now) {
          running.shift().reply();
          await tick();
        }
      }
    },
  };
}

test("fehlen beim Ziehen Stellungen, zielt der Lauf dorthin, wo der Regler sein wird, und die Linie folgt innert 200 Millisekunden", async (t) => {
  const { setting, kernel } = open(t, { sliders: { immigration: { min: 0, max: 300, step: 1 } } });
  const { asked, pass } = newClock(t, kernel, 280);
  setting.use(kernel);
  setting.change("immigration", 100);
  await pass(1000);
  setting.look("immigration");
  await pass(350); // sofort losgezogen, im Voraus ist noch fast nichts gerechnet
  asked.length = 0;
  const seenAt = [];
  let time = 0;
  for (let step = 1; step <= 40; step += 1) {
    setting.change("immigration", 100 + step, true);
    for (let part = 0; part < 8; part += 1) {
      seenAt.push({ time, level: setting.state.result.of.immigration, hand: 100 + step });
      await pass(10);
      time += 10;
    }
  }
  assert.ok(
    seenAt.every(({ level, hand }) => level <= hand),
    "die Linie läuft der Hand nie voraus",
  );
  const delays = Array.from({ length: 36 }, (_, index) => seenAt.find(({ level }) => level >= 101 + index).time - 80 * index);
  const inTime = delays.filter((delay) => delay <= 200).length / delays.length;
  assert.ok(inTime >= 0.75, `nur ${Math.round(100 * inTime)} Prozent, die Wartezeiten: ${delays.join(" ")}`);
  assert.ok(
    asked.every(([kind]) => kind === "ahead"),
    "kein Lauf für eine Stellung, an der die Hand schon vorbei ist",
  );
});

test("hält die Hand still, ohne loszulassen, kommt das genaue Ergebnis zu dieser Stellung", async (t) => {
  const { setting, kernel } = open(t, { sliders: { immigration: { min: 0, max: 300, step: 1 } } });
  const { pass } = newClock(t, kernel, 20);
  setting.use(kernel);
  setting.change("immigration", 100);
  await pass(500);
  setting.look("immigration");
  await pass(3000); // alle groben Stellungen liegen bereit
  // Kurz vor dem Anschlag zielt der Lauf auf 300, und das liegt schon bereit. Nur 298 fehlt, und danach meldet sich die Hand nicht mehr.
  for (const value of [270, 298]) {
    setting.change("immigration", value, true);
    await pass(5);
  }
  await pass(2000);
  assert.ok(setting.isMoving);
  assert.deepEqual(seen(setting), { immigration: 298 });
});

test("quer über den amtlichen Wert: Dort ist nichts eingestellt, und trotzdem gilt weiter, was bereitliegt, samt Jahr und Tempo", async (t) => {
  const { setting, kernel } = open(t, { sliders: Object.fromEntries(PAIR.map((id) => [id, { min: 0, max: 3, step: 0.25, reform: true }])) });
  const stage = (value) => ({ reform: { value, start: 2033, per_year: 0.25 } });
  const { asked, pass } = newClock(t, kernel, 100);
  setting.use(kernel);
  setting.change("immigration", 7); // sonst wären die Zahlen des Szenarios schon da
  setting.change(PAIR[0], stage(0.5));
  setting.look(PAIR[0]);
  await pass(3000);
  asked.length = 0;
  for (const value of [0.75, 1, 1.25, 1.5, 1, 0.75]) {
    const own = value === 1 ? {} : { [PAIR[0]]: stage(value), [PAIR[1]]: stage(value) }; // auf 1 schreibt die Karte nichts, so wie im Rechner
    setting.change(PAIR[0], own[PAIR[0]] ?? null, true);
    assert.deepEqual(seen(setting), { immigration: 7, ...own }, `bei ${value}`);
    await pass(20);
  }
  assert.deepEqual(asked, [], "beim Ziehen fragt niemand das Modell");
});

test("nichts mehr verstellt: Sofort gelten die Zahlen des Szenarios, und das letzte Ergebnis taucht auch beim Weiterziehen nicht wieder auf", async (t) => {
  const { setting, kernel } = open(t, { sliders: { vat_ahv_standard_rate_points: { min: 0, max: 3, step: 0.05, reform: true } } });
  const { pass } = newClock(t, kernel, 100);
  const shown = () => setting.state.result?.of.vat_ahv_standard_rate_points.reform.value ?? 1;
  setting.use(kernel);
  setting.change("vat_ahv_standard_rate_points", reform(0.5));
  await pass(1000);
  setting.change("vat_ahv_standard_rate_points", null);
  assert.deepEqual([setting.isCurrent, setting.state.result, setting.run.name], [true, null, "base"], "zurückgestellt");
  setting.change("assumption.pflege", "ganz");
  await pass(1000);
  setting.setAssumptions({});
  assert.deepEqual([setting.isCurrent, setting.state.result], [true, null], "die Annahme zurückgenommen");
  setting.change("vat_ahv_standard_rate_points", reform(0.5));
  await pass(1000);
  setting.look("vat_ahv_standard_rate_points");
  await pass(110);
  for (const value of [0.5, null, 2]) {
    setting.change("vat_ahv_standard_rate_points", value === null ? null : reform(value), true);
    await pass(value === 2 ? 400 : 5);
  }
  assert.equal(shown(), 2);
  setting.change("vat_ahv_standard_rate_points", reform(0.95), true);
  assert.ok(shown() >= 0.95, `die Linie springt von 2 auf ${shown()}, dort war die Hand noch gar nicht`);
});

test("ein Gesetz mit Verlauf: Eine Stufe auf dem amtlichen Wert ist nicht dasselbe wie keine, und keine erbt ihr Ergebnis", async (t) => {
  const { setting, kernel } = open(t, { sliders: { vat_ahv_standard_rate_points: LAW } });
  const { pass } = newClock(t, kernel, 100);
  setting.use(kernel);
  setting.change("immigration", 7);
  setting.change("vat_ahv_standard_rate_points", reform(1)); // der amtliche Wert, und die Karte schreibt ihn trotzdem
  await pass(1000);
  setting.look("vat_ahv_standard_rate_points");
  await pass(110);
  setting.change("vat_ahv_standard_rate_points", null, true);
  assert.equal(seen(setting), null, "noch hat das Modell das nicht gerechnet");
  await pass(1000);
  assert.deepEqual(seen(setting), { immigration: 7 });
});

test("kaum losgelassen, kommt die Antwort zur letzten Stellung: Sie steht sofort da, nicht erst nach dem vollen Lauf", async (t) => {
  const { setting, kernel } = open(t, { sliders: { immigration: { min: 0, max: 300, step: 1 } } });
  const { asked, pass } = newClock(t, kernel, 300);
  setting.use(kernel);
  setting.change("immigration", 100);
  setting.look("immigration");
  await pass(2000);
  setting.change("immigration", 133, true);
  await pass(400); // die Hand hält still, und das Modell rechnet 133
  setting.settle();
  asked.length = 0;
  await pass(200);
  assert.deepEqual(seen(setting), { immigration: 133 });
  assert.deepEqual(
    asked.map(([kind]) => kind),
    ["rechnen"],
    "der volle Lauf folgt trotzdem",
  );
});

test("eine Karte zu und wieder geöffnet: Was bereitlag, gilt noch", async (t) => {
  const { setting, kernel } = open(t, { sliders: { vat_ahv_standard_rate_points: LAW } });
  const { asked, pass } = newClock(t, kernel, 20);
  setting.use(kernel);
  setting.look("vat_ahv_standard_rate_points");
  await pass(1000);
  assert.equal(asked.length, 6);
  setting.look(null);
  setting.look("vat_ahv_standard_rate_points");
  await pass(1000);
  assert.equal(asked.length, 6);
});

test("zieht jemand etwas anderes in derselben Karte, zum Beispiel das Jahr, rechnet das Modell nur, was dasteht, und nichts im Voraus", async (t) => {
  const { setting, kernel } = open(t, { sliders: { vat_ahv_standard_rate_points: { ...LAW, max: 30 } } });
  const { asked, pass } = newClock(t, kernel, 200);
  const from = (start, value = 1) => ({ reform: { value, start, per_year: null } });
  setting.use(kernel);
  setting.change("vat_ahv_standard_rate_points", from(2030));
  setting.look("vat_ahv_standard_rate_points");
  await pass(700);
  asked.length = 0;
  for (let year = 2031; year <= 2036; year += 1) {
    setting.change("vat_ahv_standard_rate_points", from(year), true);
    await pass(250); // länger als ein Lauf, dazwischen wäre das Modell also frei
  }
  assert.deepEqual([...new Set(asked.slice(1).map(([kind]) => kind))], ["rechnen"]);
  await pass(600);
  assert.deepEqual(seen(setting), { vat_ahv_standard_rate_points: from(2036) });
  // Kaum losgelassen und gleich am Regler selbst gezogen: Der volle Lauf ist noch unterwegs, danach zielt wieder jeder Lauf voraus.
  setting.settle();
  await pass(130);
  asked.length = 0;
  for (const value of [20, 20.5, 21, 21.5, 22]) {
    setting.change("vat_ahv_standard_rate_points", from(2036, value), true);
    await pass(100);
  }
  assert.ok(asked.length > 0);
  assert.ok(asked.every(([kind]) => kind === "ahead"));
});

test("hundert zufällige Verläufe aus Ziehen, Loslassen, Jahr, anderem Regler, Zurück und Karte zu: Als fertig gilt nur, was genau zur Einstellung gehört", async (t) => {
  const LEVER = "vat_ahv_standard_rate_points";
  const law = (value, start) => (value === 1 ? null : { reform: { value, start, per_year: null } }); // auf 1 schreibt die Karte nichts
  for (let round = 1; round <= 100; round += 1) {
    let seed = round;
    const dice = (count) => {
      seed = (seed * 48271) % 2147483647;
      return seed % count;
    };
    const { setting, kernel, draft } = open(t, { sliders: { [LEVER]: { min: 0, max: 20, step: 0.5, reform: true } } });
    const { pass } = newClock(t, kernel, 20 + 40 * dice(8));
    const told = [];
    const check = () => {
      if (setting.isCurrent) assert.deepEqual(setting.state.result?.of ?? {}, setting.state.values, `Verlauf ${round}: ${told.join(", ")}`);
    };
    let [value, start] = [2, 2030];
    setting.use(kernel);
    setting.change(LEVER, law(value, start));
    setting.look(LEVER);
    for (let step = 0; step < 25; step += 1) {
      const before = structuredClone(draft.content);
      const what = ["ziehen", "ziehen", "ziehen", "ziehen", "Jahr", "loslassen", "anderer Regler", "zurückgestellt", "zurück", "Karte zu und auf"][
        dice(10)
      ];
      told.push(what);
      if (what === "ziehen") value = Math.min(20, Math.max(0, value + (dice(7) - 3) * 0.5));
      if (what === "Jahr") start = 2028 + dice(5);
      if (what === "ziehen" || what === "Jahr") setting.change(LEVER, law(value, start), true);
      if (what === "loslassen") setting.settle();
      if (what === "anderer Regler") {
        setting.settle();
        setting.change("immigration", dice(4) + 2);
      }
      if (what === "zurückgestellt") {
        value = 1;
        setting.change("immigration", null);
        setting.change(LEVER, null);
      }
      if (what === "zurück") {
        setting.settle();
        draft.content = before;
        setting.sync();
      }
      if (what === "Karte zu und auf") {
        setting.look(null);
        setting.look(LEVER);
      }
      check();
      for (let part = dice(6); part > 0; part -= 1) {
        await pass(30);
        check();
      }
    }
    setting.settle();
    await pass(4000);
    check();
    assert.ok(setting.isCurrent, `Verlauf ${round} kommt zur Ruhe`);
    setting.stop();
    t.mock.timers.reset();
    t.mock.restoreAll();
  }
});

test("ändert sich ein anderer Regler, gelten die Ergebnisse von vorher nicht mehr", async (t) => {
  const { setting, kernel } = open(t, { sliders: { vat_ahv_standard_rate_points: LAW, immigration: { min: 0, max: 10, step: 1 } } });
  setting.use(kernel);
  setting.look("vat_ahv_standard_rate_points");
  t.mock.timers.tick(300);
  await idle(kernel);
  setting.change("immigration", 7);
  t.mock.timers.tick(200);
  setting.change("vat_ahv_standard_rate_points", reform(2), true);
  assert.equal(seen(setting), null, "ohne die Einwanderung wäre es ein falsches Ergebnis");
  assert.equal(setting.state.result?.of.vat_ahv_standard_rate_points, undefined, "auch nicht als Zwischenbild");
  await idle(kernel);
  assert.deepEqual(seen(setting), { immigration: 7, vat_ahv_standard_rate_points: reform(2) });
});

test("wer auf eine Antwort wartet, geht vor", async (t) => {
  const { setting, kernel } = open(t, { sliders: { vat_ahv_standard_rate_points: LAW } });
  setting.use(kernel);
  setting.look("vat_ahv_standard_rate_points");
  t.mock.timers.tick(300);
  await answer(kernel);
  setting.change("immigration", 5); // etwas anderes, dessen Lauf jetzt ansteht
  t.mock.timers.tick(200);
  await answer(kernel, (list) => list.filter((_, index) => index === 0));
  assert.equal(kernel.calls.at(-1), "lauf");
  assert.equal(kernel.waiting.length, 0, "solange er läuft, kommt nichts dazu");
});

test("wer den Vorschlag verlässt, während das Modell vorausrechnet, löst nichts mehr aus", async (t) => {
  const { setting, kernel, moving } = open(t, { sliders: { vat_ahv_standard_rate_points: LAW } });
  setting.use(kernel);
  setting.look("vat_ahv_standard_rate_points");
  t.mock.timers.tick(300);
  assert.deepEqual(moving, [true]);
  setting.stop();
  await idle(kernel);
  assert.deepEqual([moving, kernel.calls], [[true], ["voraus"]]);
});

test("auf einem langsamen Gerät rechnet das Modell nur eine Weile voraus", async (t) => {
  const { setting, kernel } = open(t, { sliders: { vat_ahv_standard_rate_points: { min: 0, max: 40, step: 1 } } });
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const { ahead } = kernel;
  kernel.ahead = (...request) => {
    now += 2000; // jeder Lauf dauert zwei Sekunden
    return ahead(...request);
  };
  setting.use(kernel);
  setting.look("vat_ahv_standard_rate_points");
  t.mock.timers.tick(300);
  await idle(kernel);
  assert.equal(kernel.calls.filter((call) => call === "voraus").length, 5);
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

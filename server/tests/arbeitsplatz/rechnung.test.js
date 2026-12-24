// Rechnen im Hintergrund: Eine alte Zahl steht nie als fertig da, egal wie schnell jemand etwas ändert und in welcher Reihenfolge die Antworten kommen.

import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError } from "../../../web/static/js/plattform/api.js";
import { keyOf, startNumbers } from "../../../web/static/js/plattform/arbeitsplatz/rechnung.js";
import { proposal } from "../dokumente/vorschlag-beispiel.js";

let counter = 0;
/** Ein Vorschlag mit einem Wert, den es in keiner anderen Prüfung gibt. Sonst läge das Ergebnis schon bereit. */
function withValue(value = null) {
  counter += 1;
  const content = proposal();
  content.settings.values.probe = value ?? `wert-${counter}`;
  return content;
}
const answer = (content) => ({ card: { of: content.settings.values.probe }, result: { of: content.settings.values.probe } });
const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));
const until = async (check) => {
  for (let count = 0; count < 500; count += 1) {
    if (check()) return;
    await wait(2);
  }
  assert.fail("Das geschieht nie");
};
/** Ein Rechner, der so lange braucht, wie der Test will, und einen Abbruch erst merkt, wenn er fertig ist. */
const slowModel = (timeOf) => {
  const model = { runs: 0 };
  model.compute = async (content, { signal, onProgress }) => {
    model.runs += 1;
    onProgress(0.5);
    await wait(timeOf());
    if (signal.aborted && model.isPolite) throw signal.reason;
    return answer(content);
  };
  return model;
};

test("zwei schnelle Änderungen, fünfzigmal: Als fertig gilt nur die Zahl zum jetzigen Inhalt", async () => {
  let seed = 5;
  const random = (limit) => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % limit;
  };
  for (const isPolite of [true, false]) {
    const model = slowModel(() => random(9));
    model.isPolite = isPolite;
    let content = null;
    let checked = 0;
    const check = () => {
      const { result, isCurrent, isBusy, problem } = numbers.state;
      assert.ok(isCurrent !== isBusy && problem === null);
      if (isCurrent) assert.equal(result.of, content.settings.values.probe);
      checked += 1;
    };
    const numbers = startNumbers({ compute: model.compute, pause: 2, onChange: check });
    for (let round = 0; round < 50; round += 1) {
      for (const _ of [1, 2]) {
        content = withValue();
        numbers.want(content);
        check();
        assert.equal(numbers.state.isCurrent, false, "gleich nach der Änderung ist nichts fertig");
        await wait(random(6));
        check();
      }
      if (round % 5 === 4) await until(() => numbers.state.isCurrent);
    }
    await until(() => numbers.state.isCurrent);
    assert.ok(checked > 200);
    numbers.stop();
  }
});

test("ein überholter Lauf wird erst nach dem neuen fertig: Er verdrängt nichts, und wer weiterschreibt, stört den Lauf nicht", async () => {
  const waiting = [];
  const compute = (content) =>
    new Promise((resolve) => {
      waiting.push(() => resolve(answer(content)));
    });
  const numbers = startNumbers({ compute, pause: 0, onChange: () => {} });
  numbers.want(withValue());
  await until(() => waiting.length === 1);
  const content = withValue();
  numbers.want(content);
  await until(() => waiting.length === 2);
  numbers.want({ ...content, summary: "Während gerechnet wird, schreibt jemand weiter." });
  await wait(10);
  assert.equal(waiting.length, 2, "dafür beginnt niemand von vorn");
  waiting[1]();
  await until(() => numbers.state.isCurrent);
  waiting[0]();
  await wait(5);
  assert.equal(numbers.state.isCurrent, true);
  assert.equal(numbers.state.result.of, content.settings.values.probe);
});

test("nur ein Satz ist neu, oder die Reihenfolge: Dafür rechnet niemand", async () => {
  const model = slowModel(() => 0);
  const numbers = startNumbers({ compute: model.compute, pause: 0, onChange: () => {} });
  const content = withValue();
  content.steps.push({ ...structuredClone(content.steps[0]), id: "m2", levers: [], alternatives: [] });
  numbers.want(content);
  await until(() => numbers.state.isCurrent);
  const next = structuredClone(content);
  next.summary = "Ein anderer Satz.";
  next.steps.reverse();
  next.objections = [];
  const { settings } = next;
  next.settings = Object.fromEntries(Object.entries(settings).reverse());
  numbers.want(next);
  assert.equal(numbers.state.isCurrent, true);
  await wait(10);
  assert.equal(model.runs, 1);
  // Alles, wovon das Ergebnis abhängt, ändert den Schlüssel
  const changes = [
    (now) => (now.settings.scenario = "low"),
    (now) => now.steps[0].levers.pop(),
    (now) => (now.goal.tests = []),
    (now) => (now.summary = "Noch [[need vat_points m1 2049]] Punkte."),
    (now) => now.steps[0].alternatives.push({ id: "a77", text: "", settings: { scenario: "base", values: {} }, why_not: "" }),
  ];
  for (const [index, change] of changes.entries()) {
    const other = structuredClone(content);
    change(other);
    assert.notEqual(keyOf(other), keyOf(content), `Änderung ${index}`);
  }
});

test("zurück zum Stand von vorhin: Das Ergebnis liegt noch da", async () => {
  const model = slowModel(() => 0);
  const numbers = startNumbers({ compute: model.compute, pause: 0, onChange: () => {} });
  const [one, two] = [withValue(), withValue()];
  for (const content of [one, two]) {
    numbers.want(content);
    await until(() => numbers.state.isCurrent);
  }
  numbers.want(one);
  assert.equal(numbers.state.isCurrent, true);
  assert.equal(numbers.state.result.of, one.settings.values.probe);
  assert.equal(model.runs, 2);
});

test("ein Fehler steht da, bis es wieder geht, und das alte Ergebnis gilt nicht als neu", async () => {
  let fails = false;
  const compute = async (content) => {
    await wait(0);
    if (fails) throw new ApiError("offline");
    return answer(content);
  };
  const numbers = startNumbers({ compute, pause: 0, onChange: () => {} });
  numbers.want(withValue());
  await until(() => numbers.state.isCurrent);
  const before = numbers.state.result;
  fails = true;
  numbers.want(withValue());
  await until(() => numbers.state.problem !== null);
  assert.deepEqual([numbers.state.isCurrent, numbers.state.isBusy, numbers.state.problem.code], [false, false, "offline"]);
  assert.ok(numbers.state.result === before);
  fails = false;
  numbers.retry();
  assert.deepEqual([numbers.state.isBusy, numbers.state.problem], [true, null]);
  await until(() => numbers.state.isCurrent);
  assert.notEqual(numbers.state.result.of, before.of);
});

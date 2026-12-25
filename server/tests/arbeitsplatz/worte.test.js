// Die Worte des Arbeitsplatzes: wo das Neuste liegt, was gerade anders ist, wie eine Stelle heisst und wann etwas war.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";
import { proposal } from "../dokumente/vorschlag-beispiel.js";

const window = new Window({ url: "https://openahv.test/arbeitsplatz" });
for (const name of ["document", "location", "Node"]) Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
const modules = "../../../web/static/js/plattform/";
const { joined } = await import(`${modules}arbeitsplatz/liste.js`);
const { savedWords } = await import(`${modules}arbeitsplatz/kopf.js`);
const { SPACE } = await import(`${modules}attrappe/aufrufe.js`);
const { reasonOf, situationOf } = await import(`${modules}arbeitsplatz/lage.js`);
const { bothTexts } = await import(`${modules}arbeitsplatz/streit.js`);
const { nameOfPart, nameOfPath } = await import(`${modules}arbeitsplatz/namen.js`);
const { momentInWords } = await import(`${modules}arbeitsplatz/verlauf.js`);
const { merge, quietInProposal, wholeInProposal } = await import(`${modules}arbeitsplatz/zusammenfuehren.js`);
const { ApiError } = await import(`${modules}api.js`);

const read = (part) => parse(readFileSync(new URL(`../../../web/texts/de/plattform/${part}.yaml`, import.meta.url), "utf8"));
const TEXTS = { ...read("gemeinsam"), ...read("arbeitsplatz") };
const t = (key, values = {}) => {
  assert.ok(TEXTS[key] !== undefined, `Der Satz «${key}» fehlt`);
  return TEXTS[key].replace(/\{(\w+)\}/g, (_, name) => {
    assert.ok(values[name] !== undefined, `In «${key}» fehlt {${name}}`);
    return values[name];
  });
};
const state = (more) => ({
  place: "account",
  busy: false,
  problem: null,
  savedAt: "2027-01-05T10:00:00.000Z",
  gone: false,
  readOnly: false,
  ...more,
});

test("im Kopf steht immer, wo das Neuste liegt, und nie «Gespeichert», wenn es nicht im Konto ist", () => {
  const offline = new ApiError("offline");
  const cases = [
    [state({}), "stand.gespeichert"],
    [state({ savedAt: null }), "stand.neu"],
    [state({ place: "device", busy: true }), "stand.unterwegs"],
    [state({ place: "window", busy: true }), "stand.unterwegs"],
    [state({ place: "device", problem: offline }), "stand.nur_geraet"],
    [state({ place: "window", problem: offline }), "stand.nur_fenster"],
    [state({ gone: true }), "stand.papierkorb"],
    [state({ place: "device", readOnly: true }), "stand.anderswo"],
  ];
  for (const [now, key] of cases) {
    const { word, sentence, sign } = savedWords(t, now);
    assert.equal(word, t(key));
    assert.ok(sentence.length > 10);
    if (now.place !== "account") assert.notEqual(sign, "ok");
  }
});

test("jede Störung hat einen Satz und einen Knopf, der hilft, und es steht immer nur eine da", () => {
  const actions = { takeOver() {}, revive() {}, toList() {}, compare() {} };
  const draft = (more, conflicts = []) => ({ title: "Titel", content: {}, state: state(more), conflicts, resume() {} });
  assert.equal(situationOf(t, draft({}), actions), null);
  assert.equal(situationOf(t, draft({ place: "device", busy: true }), actions), null, "solange es unterwegs ist, stört nichts");
  const problems = ["offline", "unavailable", "paused", "too_many", "not_signed_in", "factor_missing"];
  for (const place of ["device", "window"])
    for (const code of problems) {
      const { title, text, actions: buttons } = situationOf(t, draft({ place, problem: new ApiError(code) }), actions);
      assert.ok(title && text && buttons.length, code);
      assert.equal(text.includes("diesem Gerät"), place === "device", `${code}: ${text}`);
      assert.equal(text.includes("Fenster"), place === "window", `${code}: ${text}`);
    }
  // Das Konto ist voll: wo der Text jetzt liegt, was man löschen kann, und ein Knopf, der dorthin führt. In den Sätzen stehen Zahlen aus der Schnittstelle
  assert.deepEqual([SPACE.confirmed / SPACE.new, SPACE.notes, t("voll.bestaetigen").includes("zehnmal")], [10, 1000, true]);
  for (const place of ["device", "window"])
    for (const [field, word] of [
      ["space", "Notizen"],
      ["documents", "200"],
      ["notes", "1000"],
    ]) {
      const problem = new ApiError("too_large", { field });
      const { title, text, actions: buttons } = situationOf(t, draft({ place, problem }), actions);
      assert.equal(title, t("lage.voll"));
      assert.ok(text.includes(word) && text.includes("Löschen Sie") === (field !== "documents"), text);
      assert.equal(text.includes("diesem Gerät"), place === "device", text);
      assert.equal(text.includes("Fenster"), place === "window", text);
      assert.ok(!text.includes(title), "der Titel steht nicht zweimal da");
      assert.ok(field !== "space" || reasonOf(t, problem).startsWith(title), "anderswo sagt der Satz selbst, dass das Konto voll ist");
      assert.deepEqual(
        buttons.map(({ label }) => label),
        [t("lage.versuchen"), t("lage.zur_liste")],
      );
    }
  const conflict = { path: ["title"], kept: "mine", other: "x" };
  assert.equal(situationOf(t, draft({}, [conflict]), actions).text, t("lage.streit_eine"));
  assert.equal(situationOf(t, draft({}, [conflict, conflict]), actions).text, t("lage.streit_mehrere", { zahl: 2 }));
  assert.equal(situationOf(t, draft({ gone: true, readOnly: true }, [conflict]), actions).name, "papierkorb");
});

test("jede Stelle, über die zwei Geräte streiten können, hat einen Namen", () => {
  const base = { title: "Titel", draft: proposal() };
  const [mine, theirs] = ["hier", "dort"].map((where) => {
    const state_ = structuredClone(base);
    // Ändert jeden Wert an jeder Stelle, auf beiden Geräten anders
    const walk = (node, key = "") => {
      for (const [name, value] of Object.entries(node)) {
        if (["id", "ref", "format"].includes(name) || key === "evidence_ids") continue;
        if (typeof value === "string") node[name] = `${value} ${where}`;
        else if (typeof value === "number") node[name] = value + (where === "hier" ? 1 : 2);
        else if (value && typeof value === "object") walk(value, name);
      }
    };
    walk(state_);
    return state_;
  });
  const { conflicts } = merge(base, mine, theirs, { whole: wholeInProposal, quiet: quietInProposal });
  assert.ok(conflicts.length > 25, `${conflicts.length} Streitfälle`);
  const names = conflicts.map(({ path }) => nameOfPath(t, mine.draft, path));
  const unknown = conflicts.filter((_, index) => names[index] === t("stelle.teil")).map(({ path }) => path.join("."));
  assert.deepEqual(unknown, []);
  assert.ok(
    names.some((name) => name.includes(": ")),
    "bei einer Massnahme steht ihr Titel davor",
  );
});

test("ein Teil heisst nach seiner Art und seinen ersten Wörtern, und einen, den es nicht gibt, behauptet niemand", () => {
  const content = proposal();
  content.objections = [
    { id: "g1", text: "Wer körperlich arbeitet, kann nicht so lange arbeiten, das zeigen viele Studien.", answer: "", evidence: [] },
  ];
  assert.equal(nameOfPart(t, content, "g1"), "Einwand: Wer körperlich arbeitet, kann nicht so lange arbeiten …");
  assert.equal(nameOfPart(t, content, "goal"), t("stelle.ziel"));
  assert.equal(nameOfPart(t, content, "summary"), t("stelle.summary"));
  assert.equal(nameOfPart(t, content, content.steps[0].id), `Massnahme: ${content.steps[0].title}`);
  assert.equal(nameOfPart(t, content, "g99"), null);
});

test("beide Texte untereinander gibt es nur, wo sie auch Platz haben", () => {
  const content = proposal();
  const step = content.steps[0].id;
  assert.equal(bothTexts(content, ["draft", "steps", step, "why"], "Eins.", "Zwei."), "Eins.\nZwei.");
  assert.equal(bothTexts(content, ["draft", "summary"], "x".repeat(300), "y".repeat(120)), null, "die Kurzfassung fasst 400 Zeichen");
  assert.equal(bothTexts(content, ["draft", "goal", "text"], "Eins.", "Zwei."), "Eins.\nZwei.");
  for (const path of [["title"], ["draft", "steps", step, "title"], ["draft", "steps", step]])
    assert.equal(bothTexts(content, path, "Eins", "Zwei"), null);
  assert.equal(bothTexts(content, ["draft", "summary"], "Eins", undefined), null);
});

test("heute, gestern und früher, in der Zeit der Schweiz", () => {
  const now = Date.parse("2027-01-05T10:00:00.000Z");
  assert.equal(momentInWords(t, "2027-01-05T08:05:00.000Z", now), "heute, 09.05 Uhr");
  assert.equal(momentInWords(t, "2027-01-04T23:30:00.000Z", now), "heute, 00.30 Uhr");
  assert.equal(momentInWords(t, "2027-01-04T15:41:00.000Z", now), "gestern, 16.41 Uhr");
  assert.equal(momentInWords(t, "2026-12-24T15:41:00.000Z", now), "24.12.2026, 16.41 Uhr");
});

test("die Liste legt übereinander, was im Konto steht und was hier noch wartet", () => {
  const cards = [
    { id: "eins", title: "Alt", status: "public", updated_at: "2027-01-01T00:00:00.000Z", changed_since_edition: true },
    { id: "zwei", title: "Zwei", status: "private", updated_at: "2027-01-01T00:00:00.000Z" },
  ];
  const waiting = [
    { id: "eins", title: "Neu hier", changedAt: 1, isNew: false },
    { id: "drei", title: "Nur hier", changedAt: Date.parse("2027-01-02T00:00:00.000Z"), isNew: true },
    { id: "vier", title: "Ohne Leitung", changedAt: 1, isNew: false },
  ];
  const list = joined(cards, waiting);
  assert.deepEqual(
    list.map(({ id, title, status, isWaiting, isNew }) => [id, title, status, isWaiting, isNew]),
    [
      ["drei", "Nur hier", "private", true, true],
      ["vier", "Ohne Leitung", null, true, false], // er steht im Konto, aber das Konto antwortet nicht
      ["eins", "Neu hier", "public", true, false],
      ["zwei", "Zwei", "private", false, false],
    ],
  );
  assert.equal(list[2].changed_since_edition, true);
});

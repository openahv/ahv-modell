// Was das Team beim Freigeben sieht und tut, mit dem nachgestellten Server und einem gespielten Rechner.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { openPage, refuse, until } from "../hilfe/seite.js";

const { allTyped, missing, personTexts, typedNumbers } = await import("../../../web/static/js/plattform/vorschlaege/getippt.js");
const { differences, wordChanges } = await import("../../../web/static/js/plattform/vorschlaege/unterschied.js");
const { call, preview } = await import("../../../web/static/js/plattform/attrappe.js").then(async ({ preview: one }) => ({
  preview: one,
  call: (await import("../../../web/static/js/plattform/api.js")).call,
}));
const { PROPOSALS, MODEL } = await import("../../../web/static/js/plattform/beispiele.js");

const NUMBERS = [90.5, 0.25, 0];
const LEVER = { range: [0, 100], unit: "Jahre", measure: true, today: 65 };
const FILES = {
  "recht/huerden": {},
  "recht/eichung": { cases: [{ scenario: "base", values: {} }], numbers: NUMBERS },
  "recht/regler": {
    levers: Object.fromEntries(
      PROPOSALS.flatMap(({ content }) => Object.keys(content.settings.values)).map((id) => [id, { ...LEVER, label: `Regler ${id} (genau)` }]),
    ),
    assumptions: {},
  },
  unsicher: { assumptions: [] },
  stand: { bytecode: true },
  "plattform/modell": MODEL,
  "plattform/modell-grafiken": { ...MODEL, fingerprint: "c".repeat(64) },
};

let answers = () => ({ ok: true });
let calibrated = NUMBERS; // was dieser Browser bei der Eichung rechnet
let hold = null; // Versprechen, auf das der Rechner vor jeder Antwort wartet
globalThis.Worker = class extends EventTarget {
  terminate() {}
  async postMessage({ type, id, call: name, request }) {
    if (type === "start") return setImmediate(() => this.onmessage({ data: { type: "bereit" } }));
    await hold;
    const answer = name === "calibration_json" ? { ok: true, numbers: calibrated } : answers(request);
    return setImmediate(() => this.onmessage({ data: { type: "zusatz", id, answer } }));
  }
};
const computed = (change = () => {}) => {
  const { card, result } = structuredClone(PROPOSALS[0]);
  change(card, result);
  return ({ step }) => (step === undefined ? { ok: true, card, result } : { ok: true, steps: 2 });
};
beforeEach(() => {
  answers = computed();
  calibrated = NUMBERS;
  hold = null;
});

/** Eine Person reicht ein, danach öffnet das Team den Fall. */
async function openCase({ change, summary = "Neu gesagt.", host = null } = {}) {
  const page = await openPage("verwaltung", { who: "beispiel-team", fresh: true, files: FILES });
  preview.be("beispiel-g", { freshUntil: "2999-01-01T00:00:00.000Z" });
  const [mine] = (await call("GET", "/documents")).items.filter(({ code }) => code === "Q5KB9T");
  const document = await call("GET", `/documents/${mine.id}`);
  change?.(document);
  const { revision } = await call("PUT", `/documents/${mine.id}`, { title: document.title, draft: document.draft, revision: document.revision });
  const edition = await call("POST", `/documents/${mine.id}/editions`, {
    revision,
    summary,
    change_note: "Mehr Mehrwertsteuer",
    on_behalf: false,
    consent: { text_version: "2027-01" },
    license: "CC-BY-4.0",
  });
  preview.be("beispiel-team", { freshUntil: "2999-01-01T00:00:00.000Z" });
  const item = (await call("GET", "/admin/inbox")).items.find(({ ref }) => ref === `Q5KB9T/${edition.number}`);
  const place = host ?? globalThis.document.createElement("div");
  globalThis.document.querySelector("main").replaceChildren(place);
  const { showApproval } = await import("../../../web/static/js/plattform/vorschlaege/freigabe.js");
  let done = 0;
  const shown = await showApproval(place, item, {
    onDone: () => {
      done += 1;
    },
  });
  return { page, item, place, shown, done: () => done, state: async () => (await call("GET", `/public/documents/Q5KB9T`)).edition };
}
const moreVat = (document) => {
  document.draft.settings.values.vat_ahv_standard_rate_points.reform.value = 1.8;
  document.draft.steps[0].why = "Das bringt 700 Millionen Franken.";
};

test("lesen, rechnen, freigeben: Danach ist die Fassung mit genau diesen Zahlen öffentlich", async () => {
  const { page, item, done, state } = await openCase({ change: moreVat });
  await page.see("Neu gegenüber Fassung 1");
  await page.see("Mehr Mehrwertsteuer");
  await page.see("umrandete Zahl");
  await page.press("Zahlen ablegen und freigeben");
  await page.says("Freigegeben");
  assert.equal(done(), 1);
  assert.equal(await state(), Number(item.ref.split("/")[1]));
});

test("solange der Browser rechnet, gibt es keinen Knopf zum Freigeben", async () => {
  let go;
  hold = new Promise((resolve) => {
    go = resolve;
  });
  const { page, place } = await openCase({ change: moreVat });
  assert.ok(place.querySelector("progress") !== null);
  page.hides("Zahlen ablegen und freigeben");
  go();
  await page.see("Zahlen ablegen und freigeben");
  assert.ok(place.querySelector("progress") === null);
});

test("rechnet der Browser nicht genau oder lehnt das Modell ab, sagt die Seite warum, und freigeben geht nicht", async () => {
  calibrated = [90.6, 0.25, 0];
  const first = await openCase({ change: moreVat });
  await first.page.see("Dieser Browser rechnet nicht genau genug");
  first.page.hides("Zahlen ablegen und freigeben");
  calibrated = NUMBERS;
  answers = () => ({ ok: false, problems: [{ code: "outside_range", parameter: "reference_age_men" }] });
  const second = await openCase({ change: moreVat });
  await second.page.see("Es liegt an «Regler reference_age_men»");
  second.page.hides("Zahlen ablegen und freigeben");
  answers = computed();
  await second.page.press("Nochmals rechnen");
  await second.page.see("Zahlen ablegen und freigeben");
});

test("lehnt der Server ab, steht der Grund da, und nichts gilt als erledigt", async (t) => {
  const { page, done } = await openCase({ change: moreVat });
  await page.see("Zahlen ablegen und freigeben");
  refuse(t, "decideEdition", "too_many");
  await page.press("Zahlen ablegen und freigeben");
  await page.see("andere haben früher eingereicht");
  assert.equal(done(), 0);
  await page.press("Zahlen ablegen und freigeben");
  await page.says("Freigegeben");
  assert.equal(done(), 1);
});

test("öffnet das Team den nächsten Fall am selben Platz, zeigt der vorige nichts mehr", async () => {
  let go;
  hold = new Promise((resolve) => {
    go = resolve;
  });
  const place = globalThis.document.createElement("div");
  const first = await openCase({ change: moreVat, host: place });
  const { showApproval } = await import("../../../web/static/js/plattform/vorschlaege/freigabe.js");
  await showApproval(place, { ...first.item, details: { ...first.item.details, title: "Ein anderer Fall" } });
  go();
  await until(() => place.querySelector("button.knopf"), "Der zweite Fall wird nicht fertig");
  assert.equal(place.querySelectorAll("button.knopf").length, 1);
  assert.ok(place.textContent.includes("Ein anderer Fall"));
});

test("Nachkontrolle: Nur der Text war neu, dann steht er Wort für Wort da, und es braucht keine Rechnung", async () => {
  const { page, place, item, done } = await openCase({
    change: (document) => {
      document.draft.turning_point = "Wenn die Löhne stärker steigen.";
    },
  });
  assert.equal(item.kind, "text_check");
  await page.see("Wenn die Löhne stärker steigen.");
  assert.ok(place.querySelector("ins") !== null);
  assert.ok(place.querySelector("progress") === null);
  await page.press("Gelesen, in Ordnung");
  await page.says("Nachkontrolle erledigt");
  assert.equal(done(), 1);
});

test("alle neu rechnen: Jeder Vorschlag wird abgelegt, und einer, der nicht geht, hält die andern nicht auf", async (t) => {
  const first = await openCase({ change: moreVat });
  first.shown.stop();
  const [item] = (await call("GET", `/admin/compute?model_fingerprint=${MODEL.fingerprint}`)).items;
  const queue = ["AAAAAA", "BBBBBB", "CCCCCC"].map((code) => ({ ...item, code, card_before: PROPOSALS[0].card }));
  const kept = [];
  const { HANDLERS } = await import("../../../web/static/js/plattform/attrappe.js");
  t.mock.method(HANDLERS, "getComputeQueue", ({ query }) => ({
    items: queue.filter(({ code }) => !kept.includes(code)).slice(Number(query.cursor ?? 0)),
    next: null,
  }));
  t.mock.method(HANDLERS, "saveResult", ({ path, body }) => {
    assert.deepEqual(body.calibration, NUMBERS);
    kept.push(path.code);
  });
  const good = computed((card) => {
    card.fund_months["2050"] = -20;
  });
  let runs = 0;
  answers = (request) => {
    if (request.step === 0) runs += 1;
    return runs === 2 ? { ok: false, problems: [{ code: "outside_range", parameter: "reference_age_men" }] } : good(request);
  };
  const { showRecompute } = await import("../../../web/static/js/plattform/vorschlaege/freigabe.js");
  await showRecompute(first.place);
  await first.page.see("3 Fassungen sind mit dem heutigen Modell noch nicht gerechnet.");
  await first.page.press("Jetzt rechnen");
  await first.page.see("2 gerechnet und abgelegt. 1 gingen nicht.");
  assert.deepEqual(kept, ["AAAAAA", "CCCCCC"]);
  await first.page.see("es fehlen 20 Monate statt");
  await first.page.see("Es liegt an «Regler reference_age_men»");
});

test("getippte Zahlen sind überall umrandet, auch in Antworten und Belegen, und unsere eigenen Sätze nicht", async () => {
  const { page, place } = await openCase({
    change: (document) => {
      moreVat(document);
      const { draft } = document;
      const objection = { id: "o901", step: null, text: "Zu teuer", evidence: [], answer: "Es bringt 12 Milliarden." };
      draft.objections = [...draft.objections, objection];
      if (draft.evidence.length) draft.evidence[0].because = "Die Studie zählt 340 Fälle.";
    },
  });
  await page.see("umrandete Zahl");
  const marked = [...place.querySelectorAll(".v-typed")].map((node) => node.textContent);
  assert.ok(marked.includes("12 Milliarden"), marked.join(" | "));
  assert.ok(
    marked.some((text) => text.startsWith("340")),
    marked.join(" | "),
  );
  page.hides("Alle Zahlen im Text stammen vom Modell");
});

test("steht ein Satz in der Anzeige nicht so da wie im Inhalt, zählt trotzdem der Inhalt", () => {
  const content = { goal: { text: "Es braucht 5 Milliarden" }, steps: [{ id: "m1", levers: ["x2"], why: "[[q fund_ratio alles 2050]] Prozent" }] };
  const texts = personTexts({ title: "Titel", summary: "", change_note: null, content });
  assert.deepEqual(allTyped(texts), ["5 Milliarden"]);
  assert.deepEqual(missing(["66", "5 Milliarden", "66"], ["66", "66", "66"]), ["5 Milliarden"]);
});

test("berichtigen: gleiche Zahlen ändern nichts, andere ersetzt nur, wer den Grund sagt", async () => {
  await openPage("verwaltung", { who: "beispiel-team", fresh: true, files: FILES });
  const { showCorrection } = await import("../../../web/static/js/plattform/vorschlaege/freigabe.js");
  const { code } = PROPOSALS[0];
  const read = () => call("GET", `/public/documents/${code}`);
  const { edition } = await read();
  const open = async () => {
    const place = globalThis.document.createElement("div");
    globalThis.document.querySelector("main").replaceChildren(place);
    await showCorrection(place, await call("GET", `/admin/editions/${code}/${edition}`));
  };
  const page = await openPage("verwaltung", { who: "beispiel-team", fresh: true, files: FILES });
  await open();
  await page.press("Nochmals rechnen");
  await page.see("Es gibt nichts zu berichtigen");
  await page.see("bisher abgelegt, mittlere");
  page.hides("Fassung davor");
  answers = computed((card) => {
    card.fund_months["2050"] = 3;
  });
  await open();
  await page.press("Nochmals rechnen");
  await page.see("Eines von beiden ist falsch");
  await page.press("Berichtigen");
  await page.see("Bitte schreiben Sie, warum");
  assert.equal((await read()).corrected_at, null);
  page.fill("Warum ist die abgelegte Zahl falsch?", "Rechenfehler im alten Browser");
  await page.press("Berichtigen");
  await page.see("Berichtigt. Auf der Seite steht jetzt das Datum dazu.");
  assert.notEqual((await read()).corrected_at, null);
});

test("getippte Zahlen: Beträge ja, Jahre, Artikel und Seiten nein", () => {
  const found = (text) => typedNumbers(text).map(([from, to]) => text.slice(from, to));
  assert.deepEqual(found("Das kostet 1,5 Milliarden, also 12’000 Franken je Kopf."), ["1,5 Milliarden", "12’000 Franken"]);
  assert.deepEqual(found("Ab 2030 gilt Art. 33ter Abs. 2 AHVG, siehe S. 12."), []);
  assert.deepEqual(found("Mit 66 Jahren reicht es."), ["66 Jahren"]);
  assert.deepEqual(found("Am 29. November 2026 und am 3.3.2024 stimmte das Volk ab, 12. Rang."), ["12"]);
  assert.deepEqual(found("AHV21 und CO2"), []);
  assert.deepEqual(found("Es sind 20 Prozent."), ["20 Prozent"]);
  assert.deepEqual(found("Zwischen 36 000 und 90\u202f000 Stellen, 2030 noch 1 200 000 Franken."), ["36 000", "90\u202f000", "1 200 000 Franken"]);
});

test("Unterschiede: Regler, Texte und Teile gehören über ihre Kennung zusammen, verschieben zählt nicht", () => {
  const { content } = structuredClone(PROPOSALS[0]);
  const before = { title: "A", summary: "S", content };
  assert.deepEqual(differences(before, structuredClone(before)), []);
  const moved = structuredClone(before);
  moved.content.steps.reverse();
  assert.deepEqual(differences(before, moved), []);
  const after = structuredClone(before);
  after.title = "B";
  after.content.steps[1].why = "Neu";
  after.content.settings.values.vat_ahv_standard_rate_points.reform.value = 2;
  after.content.steps.pop();
  const list = differences(before, after);
  assert.deepEqual(
    list.filter(({ kind }) => kind === "lever").map(({ path }) => path.at(-1)),
    ["vat_ahv_standard_rate_points"],
  );
  assert.ok(list.some(({ path, after: now }) => path.join(".") === "title" && now === "B"));
  assert.ok(list.some(({ path }) => path.join(".") === `steps.${content.steps[1].id}.why`));
  assert.ok(list.some(({ path, after: now }) => path[1] === content.steps.at(-1).id && now === ""));
});

test("Wort für Wort: Zusammengesetzt ergibt es immer beide Texte, auch bei langen", () => {
  const texts = ["", "Eins zwei drei", "Eins drei vier", "ganz anders", "Eins  zwei\ndrei", "Wort ".repeat(3000)];
  for (const before of texts)
    for (const after of texts) {
      const parts = wordChanges(before, after);
      const joined = (kinds) =>
        parts
          .filter(({ kind }) => kinds.includes(kind))
          .map(({ text }) => text)
          .join("");
      const words = (text) => text.split(/\s+/).filter(Boolean).join(" ");
      assert.equal(words(joined(["same", "new"])), words(after));
      assert.equal(words(joined(["same", "gone"])), words(before));
    }
  assert.deepEqual(wordChanges("Eins zwei drei", "Eins drei"), [
    { kind: "same", text: "Eins " },
    { kind: "gone", text: "zwei " },
    { kind: "same", text: "drei" },
  ]);
});

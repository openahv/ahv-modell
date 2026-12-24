import assert from "node:assert/strict";
import { test } from "node:test";
import { aiOf, fakeAi, readStream } from "../../src/plattform/ki.js";

const SMART = { provider: "cloudflare", model: "klug" };
const SMALL = { provider: "cloudflare", model: "klein" };
const OTHER = { provider: "infomaniak", model: "schweiz" };
const question = (more = {}) => ({
  models: [SMART, SMALL],
  instruction: "Antworte kurz.",
  messages: [{ role: "user", content: "Warum?" }],
  maxTokens: 200,
  ...more,
});
const nameOf = ({ provider, model }) => ({ provider, model });

async function read(answer) {
  let text = "";
  for await (const piece of answer.pieces) text += piece;
  return text;
}

test("das erste Modell antwortet, und die Antwort nennt es", async () => {
  const ai = fakeAi();
  ai.answers.push("Eine Antwort, die länger ist als ein Stück.");
  const answer = await ai.ask(question());
  assert.deepEqual(nameOf(answer), SMART);
  assert.equal(answer.usage, null);
  assert.equal(await read(answer), "Eine Antwort, die länger ist als ein Stück.");
  assert.deepEqual(answer.usage, { input: 100, output: 43 });
  assert.deepEqual(ai.requests, [{ model: "klug", instruction: "Antworte kurz.", messages: [{ role: "user", content: "Warum?" }], maxTokens: 200 }]);
});

test("fällt das erste aus, antwortet das nächste und steht mit seinem Namen da", async () => {
  const ai = fakeAi();
  ai.down.add("klug");
  assert.deepEqual(nameOf(await ai.ask(question())), SMALL);
  ai.down.add("klein");
  assert.deepEqual(nameOf(await ai.ask(question({ models: [SMART, SMALL, OTHER] }))), OTHER);
  await assert.rejects(ai.ask(question()), /antwortet nicht/);
});

test("schweigt ein Modell oder antwortet es leer, geht es nach der Frist weiter, und die alte Anfrage bricht ab", async () => {
  const signals = [];
  const ai = aiOf({
    async *cloudflare({ model, signal }) {
      signals.push(signal);
      if (model === "stumm") await new Promise((resolve) => signal.addEventListener("abort", resolve));
      if (model === "leer") return;
      yield "da";
    },
  });
  const models = ["stumm", "leer", "gut"].map((model) => ({ provider: "cloudflare", model }));
  const answer = await ai.ask(question({ models, patience: 20 }));
  assert.equal(answer.model, "gut");
  assert.deepEqual(
    signals.map((signal) => signal.aborted),
    [true, true, false],
  );
  assert.equal(await read(answer), "da");
});

test("nach dem ersten Wort wechselt das Modell nie mehr", async () => {
  const asked = [];
  const ai = aiOf({
    async *cloudflare({ model }) {
      asked.push(model);
      yield "Angefangen";
      throw new Error("abgebrochen");
    },
  });
  await assert.rejects(read(await ai.ask(question())), /antwortet nicht/);
  assert.deepEqual(asked, ["klug"]);
});

test("wer nicht mehr liest, bricht die Anfrage beim Anbieter ab", async () => {
  let stopped = null;
  const ai = aiOf({
    async *cloudflare({ signal }) {
      stopped = signal;
      for (;;) yield "weiter";
    },
  });
  const answer = await ai.ask(question());
  for await (const piece of answer.pieces) if (piece) break;
  assert.equal(stopped.aborted, true);
});

test("ein leeres Stück ist noch kein Wort: Das nächste Modell kommt dran, auch wenn endlos Leeres kommt", async () => {
  const ai = aiOf({
    async *cloudflare({ model, signal }) {
      if (model === "leer und kaputt") {
        yield "";
        throw new Error("weg");
      }
      while (model === "endlos leer" && !signal.aborted) {
        await new Promise((resolve) => setTimeout(resolve, 2));
        yield "";
      }
      yield "";
      yield "da";
      yield "";
      yield "!";
    },
  });
  const models = ["leer und kaputt", "endlos leer", "gut"].map((model) => ({ provider: "cloudflare", model }));
  const answer = await ai.ask(question({ models, patience: 30 }));
  assert.equal(answer.model, "gut");
  assert.equal(await read(answer), "da!");
});

// Ein Modell, das nach dem ersten Wort stehen bleibt und auf kein Zeichen hört
const stuck = (seen) =>
  aiOf({
    async *cloudflare({ model, signal }) {
      seen.push({ model, signal });
      if (model !== "stumm") yield "Angefangen";
      await new Promise(() => {});
    },
  });

// Ein Dienst, der diese Zeilen schickt, in Stücken, die mitten in einem Zeichen enden können
const streamOf = (lines, size = 7) => {
  const bytes = new TextEncoder().encode(lines.map((line) => `${line}\n\n`).join(""));
  let at = 0;
  return new ReadableStream({
    pull(controller) {
      if (at >= bytes.length) return controller.close();
      controller.enqueue(bytes.slice(at, at + size));
      at += size;
    },
  });
};
const chunk = (content, more = {}) => `data: ${JSON.stringify({ model: "m", choices: [{ delta: { content }, finish_reason: null, ...more }] })}`;
async function readLines(lines) {
  const found = { text: "", usage: null, named: "", error: null };
  try {
    const pieces = readStream(
      streamOf(lines),
      (usage) => Object.assign(found, { usage }),
      (named) => Object.assign(found, { named }),
    );
    for await (const piece of pieces) found.text += piece;
  } catch (error) {
    found.error = error.message;
  }
  return found;
}

test("liest einen Strom samt Umlauten, Verbrauch und Namen, und was das Modell laut denkt, gehört nicht dazu", async () => {
  const thinking = `data: ${JSON.stringify({ choices: [{ delta: { reasoning_content: "Hm" }, finish_reason: null }] })}`;
  const usage = `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 12, completion_tokens: 3 } })}`;
  const found = await readLines([thinking, chunk("Für "), chunk("März"), chunk("", { finish_reason: "stop" }), usage, "data: [DONE]"]);
  assert.deepEqual(found, { text: "Für März", usage: { input: 12, output: 3 }, named: "m", error: null });
  assert.equal((await readLines([chunk("Ja"), "data: [DONE]"])).error, null, "manche Dienste nennen keinen Grund");
});

test("eine abgeschnittene Antwort gilt nie als ganze", async () => {
  const cut = await readLines([chunk("Ja, ausser"), chunk("", { finish_reason: "length" }), "data: [DONE]"]);
  assert.deepEqual([cut.text, cut.error], ["Ja, ausser", "Die Antwort ist nicht zu Ende"]);
  assert.equal((await readLines([chunk("Ja, ausser")])).error, "Die Antwort ist nicht zu Ende", "die Leitung ging zu");
  assert.equal((await readLines([chunk("Ja."), chunk("", { finish_reason: "stop" })])).error, null, "zu Ende, auch ohne [DONE]");
});

test("bleibt ein Modell mitten im Satz stehen, endet die Antwort mit einem Fehler", async () => {
  const seen = [];
  const answer = await stuck(seen).ask(question({ silence: 20 }));
  await assert.rejects(read(answer), /Seit 20 Millisekunden/);
  assert.equal(seen[0].signal.aborted, true);
});

test("schliesst die Person das Fenster, endet die Anfrage sofort, und kein weiteres Modell wird gefragt", async () => {
  for (const model of ["mitten im Satz", "stumm"]) {
    const seen = [];
    const leave = new AbortController();
    const models = [{ provider: "cloudflare", model }, SMALL];
    const reading = stuck(seen)
      .ask(question({ models, signal: leave.signal }))
      .then(read);
    setTimeout(() => leave.abort(), 20);
    await assert.rejects(reading, { name: "AbortError" }, model);
    assert.deepEqual([seen.length, seen[0].signal.aborted], [1, true], model);
  }
  const gone = [];
  await assert.rejects(stuck(gone).ask(question({ signal: AbortSignal.abort() })), { name: "AbortError" });
  assert.equal(gone.length, 0);
});

test("geht die Person, bevor jemand das erste Stück abholt, hört auch der Anbieter auf", async () => {
  const seen = [];
  const leave = new AbortController();
  const answer = await stuck(seen).ask(question({ signal: leave.signal }));
  assert.deepEqual([answer.model, seen[0].signal.aborted], ["klug", false]);
  leave.abort();
  assert.equal(seen[0].signal.aborted, true);
});

test("der Anbieter räumt immer auf: Person weg, Antwort zu Ende, Modell zu langsam", async () => {
  const cleaned = [];
  const ai = aiOf({
    async *cloudflare({ model, signal }) {
      try {
        if (model === "langsam") await new Promise((resolve) => signal.addEventListener("abort", resolve));
        yield "eins";
        yield "zwei";
      } finally {
        cleaned.push(model);
      }
    },
  });
  const ask = (...names) => names.map((model) => ({ provider: "cloudflare", model }));
  const settled = () => new Promise((resolve) => setTimeout(resolve, 5));
  const leave = new AbortController();
  await ai.ask(question({ models: ask("weg"), signal: leave.signal }));
  await settled();
  assert.deepEqual(cleaned, [], "noch liest jemand");
  leave.abort();
  await settled();
  assert.deepEqual(cleaned, ["weg"]);
  const answer = await ai.ask(question({ models: ask("langsam", "ganz"), patience: 10 }));
  await settled();
  assert.deepEqual(cleaned, ["weg", "langsam"]);
  assert.equal(await read(answer), "einszwei");
  assert.deepEqual(cleaned, ["weg", "langsam", "ganz"]);
  const half = await ai.ask(question({ models: ask("halb") }));
  for await (const piece of half.pieces) if (piece) break;
  await settled();
  assert.equal(cleaned.at(-1), "halb");
});

test("vor jedem Versuch fragt der Aufruf, ob das Modell noch darf", async () => {
  const ai = fakeAi();
  const booked = [];
  const before = async (model) => {
    booked.push(model.model);
    return model.model !== "klug";
  };
  assert.deepEqual(nameOf(await ai.ask(question({ before }))), SMALL);
  assert.deepEqual(booked, ["klug", "klein"]);
  assert.equal(await ai.ask(question({ before: async () => false })), null, "darf keines, hilft die Suche");
  assert.equal(ai.requests.length, 1);
  await assert.rejects(
    ai.ask(question({ before: async () => Promise.reject(new Error("Zähler fehlt")) })),
    /Zähler fehlt/,
    "ohne Zähler keine Anfrage",
  );
  assert.equal(ai.requests.length, 1);
});

test("ein unbekannter Anbieter ist ein Fehler im Code, kein Ausfall", async () => {
  await assert.rejects(fakeAi().ask(question({ models: [SMART, { provider: "gibt-es-nicht", model: "x" }] })), TypeError);
});

// Was die KI kosten darf. Jede Grenze gilt auch, wenn viele gleichzeitig fragen, und fällt der Zähler aus, antwortet sie nicht.

import assert from "node:assert/strict";
import { test } from "node:test";
import { solvePuzzle } from "../../../web/static/js/plattform/raetsel.js";
import { DAILY_NEURONS, MODELS, mostNeurons, neurons, providerOf } from "../../src/chat/anbieter.js";
import { amounts } from "../../src/chat/index.js";
import { reserve } from "../../src/chat/mengen.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock, setClock } from "../../src/plattform/uhr.js";
import { counter, newChat } from "./hilfe.js";

const QUESTION = "Wann ist das Geld der AHV aufgebraucht?";
const EVENING = "2027-03-01T23:30:00.000Z"; // die ganze Tagesmenge ist offen
const setCounter = (name, value, period = "2027-03-01") => db.run("INSERT INTO counter (name, period, value) VALUES (?, ?, ?)", name, period, value);

test("ein Neuron zu viel ist eines zu viel: Preise wie bei Cloudflare, immer aufgerundet", () => {
  assert.equal(neurons(MODELS.deepseek, { input: 1_000_000, output: 0 }), 27_273);
  assert.equal(neurons(MODELS.deepseek, { input: 0, output: 1_000_000 }), 109_091);
  assert.equal(neurons(MODELS.gemma, { input: 1, output: 1 }), 1);
  assert.equal(neurons(MODELS.schweiz, { input: 5000, output: 500 }), 0);
  // Die Obergrenze zählt mehr Tokens, als der Text haben kann.
  assert.ok(mostNeurons(MODELS.deepseek, "x".repeat(12_000), 700) > neurons(MODELS.deepseek, { input: 12_000 / 3, output: 700 }));
});

test("vor jedem Aufruf bucht der Server den Höchstbetrag ab und berichtigt danach mit dem echten Verbrauch", async () => {
  const chat = await newChat({ now: EVENING });
  const seen = [];
  const { ask } = chat.ai;
  chat.ai.ask = async (request) => {
    const answer = await ask(request);
    seen.push(await counter("chat:neuronen"));
    return answer;
  };
  await chat.both(QUESTION, "Ja, das Geld im Fonds ist im Jahr {fund_used_up_first: 2045} aufgebraucht. [1]");
  const [plan, answer] = seen;
  assert.ok(plan > 5 && answer > 100, `${seen}`);
  // Die nachgestellte KI meldet 100 Tokens hinein und je Zeichen einen hinaus.
  const real = neurons(MODELS.gemma, { input: 100, output: "FALL: frage\nSPRACHE: de\nWÖRTER: AHV-Fonds".length });
  assert.equal(await counter("chat:neuronen"), real + neurons(MODELS.deepseek, { input: 100, output: 78 }));
  assert.equal(await counter("chat"), 1);
});

test("meldet der Dienst keinen Verbrauch oder geht die Person mittendrin, bleibt der Höchstbetrag gebucht", async () => {
  const chat = await newChat({ now: EVENING });
  chat.ai.down.add(MODELS.deepseek.model); // das erste Modell fällt aus, das zweite antwortet
  const { events } = await chat.both(QUESTION, "Ja. [1]");
  assert.equal(events.at(-1).model, "Gemma 4 26B");
  assert.ok((await counter("chat:neuronen")) > 100, "der Versuch beim ersten Modell zählt weiter");
});

test("fällt das kleine Modell aus, ordnet das kluge ein, und die KI antwortet weiter", async () => {
  const chat = await newChat({ now: EVENING });
  chat.ai.down.add(MODELS.gemma.model);
  const { events } = await chat.both(QUESTION, "Ja. [1]");
  assert.equal(events.at(-1).model, "DeepSeek V4.1 Flash");
  assert.deepEqual(
    chat.ai.requests.map(({ model }) => model),
    [MODELS.gemma.model, MODELS.deepseek.model, MODELS.deepseek.model],
  );
});

test("nennt sich das Modell anders, erscheint von seiner Antwort nichts", async () => {
  const chat = await newChat({ now: EVENING });
  chat.ai.answers.push("FALL: frage\nSPRACHE: de\nWÖRTER: AHV-Fonds");
  const { body } = await chat.plan(QUESTION);
  chat.ai.calledAs = "@cf/meta/ein-anderes-modell";
  const answer = await chat.ask(QUESTION, body.permit).catch((error) => ({ events: [], error }));
  assert.ok(!answer.events?.some(({ type }) => type === "sentence" || type === "done"));
  assert.equal(await counter("chat"), 0);
});

test("ab 7000 Neuronen antwortet das kleine Modell, ab 9500 keines mehr bis Mitternacht", async () => {
  const chat = await newChat({ now: EVENING });
  assert.deepEqual([(await chat.status()).stage, (await chat.status()).model], ["smart", "DeepSeek V4.1 Flash"]);
  await setCounter("chat:neuronen", 7000);
  assert.deepEqual([(await chat.status()).stage, (await chat.status()).model], ["small", "Gemma 4 26B"]);
  const { events } = await chat.both(QUESTION, "Ja. [1]");
  assert.equal(events.at(-1).model, "Gemma 4 26B");
  await db.run("UPDATE counter SET value = 9500 WHERE name = 'chat:neuronen'");
  const status = await chat.status();
  assert.deepEqual([status.available, status.stage, status.remaining, status.resets_at], [false, "search", 0, "2027-03-02T00:00:00.000Z"]);
  const asked = chat.ai.requests.length;
  const { status: code, body } = await chat.plan(QUESTION);
  assert.deepEqual([code, body.error.code, body.error.retry_after], [429, "too_many", 1800]);
  assert.equal(chat.ai.requests.length, asked);
  advanceClock({ minutes: 31 });
  assert.equal((await chat.status()).available, true);
});

test("knapp unter der Grenze reicht der Rest für keinen Aufruf mehr, auch wenn hundert gleichzeitig fragen", async () => {
  const chat = await newChat({ now: EVENING });
  await setCounter("chat:neuronen", DAILY_NEURONS - 40);
  await chat.status();
  chat.ai.reply = () => "FALL: frage\nSPRACHE: de\nWÖRTER: AHV-Fonds";
  const answers = await Promise.all(Array.from({ length: 100 }, (_, i) => chat.plan(QUESTION, {}, { address: `203.0.113.${i}` })));
  assert.ok(chat.ai.requests.length <= 3, `${chat.ai.requests.length} Aufrufe`);
  assert.ok(answers.filter(({ status }) => status === 200).length <= 3);
  assert.ok((await counter("chat:neuronen")) <= DAILY_NEURONS);
});

test("reicht der Rest nicht für den Höchstbetrag, wird das Modell nicht gefragt, und die Buchung geht zurück", async () => {
  await newChat({ now: EVENING });
  const [, small] = providerOf("cloudflare").writers;
  await setCounter("chat:neuronen", DAILY_NEURONS - 10);
  assert.equal(await reserve(small, "x".repeat(5000), 700), null);
  assert.equal(await counter("chat:neuronen"), DAILY_NEURONS - 10);
});

test("reicht die Menge für die Antwort nicht mehr, sagt es der Server vor dem Strom, und die Antwort zählt nicht", async () => {
  const chat = await newChat({ now: EVENING });
  chat.ai.answers.push("FALL: frage\nSPRACHE: de\nWÖRTER: AHV-Fonds");
  const { body } = await chat.plan(QUESTION);
  await db.run("UPDATE counter SET value = ? WHERE name = 'chat:neuronen'", DAILY_NEURONS - 5);
  const { status, body: answer } = await chat.ask(QUESTION, body.permit);
  assert.deepEqual([status, answer.error.code], [429, "too_many"]);
  assert.equal(chat.ai.requests.length, 1);
  assert.equal((await counter("chat")) ?? 0, 0);
  assert.equal(await counter("chat:neuronen"), DAILY_NEURONS - 5, "die Buchung ging zurück");
  assert.equal((await chat.status()).available, false, "und die Seite sagt es schon vor der nächsten Frage");
});

test("schrieb kein Modell auch nur ein Wort, zählt die Antwort nicht", async () => {
  const chat = await newChat({ now: EVENING });
  chat.ai.answers.push("FALL: frage\nSPRACHE: de\nWÖRTER: AHV-Fonds");
  const { body } = await chat.plan(QUESTION);
  chat.ai.fail = new Error("weg");
  const { events } = await chat.ask(QUESTION, body.permit).catch(() => ({ events: [] }));
  assert.ok(!events?.some(({ type }) => type === "done"));
  assert.equal(await counter("chat"), 0);
});

test("die Zahl der Antworten am Tag gilt, auch wenn hundert gleichzeitig fragen", async () => {
  const chat = await newChat({ now: EVENING, perDay: 3, provider: "infomaniak" });
  chat.ai.reply = ({ instruction }) => (instruction.startsWith("Du ordnest") ? "FALL: frage\nSPRACHE: de\nWÖRTER: x" : "Ja. [1]");
  const permits = [];
  for (let i = 0; i < 12; i += 1) {
    chat.newWindow();
    const { status, body } = await chat.plan(QUESTION, {}, { address: `198.51.100.${i}` });
    assert.equal(status, 200);
    permits.push(body.permit);
  }
  const answers = await Promise.all(permits.map((permit) => chat.ask(QUESTION, permit)));
  assert.equal(answers.filter(({ status }) => status === 200).length, 3);
  assert.equal(await counter("chat"), 3);
  assert.deepEqual([(await chat.status()).remaining, (await chat.status()).available], [0, false]);
});

test("wer nur einordnen lässt und nie die Antwort holt, stösst an eine Grenze für alle zusammen", async () => {
  const chat = await newChat({ now: EVENING, perDay: 3, provider: "infomaniak" });
  chat.ai.reply = ({ instruction }) => (instruction.startsWith("Du ordnest") ? "FALL: frage\nSPRACHE: de\nWÖRTER: x" : "Ja. [1]");
  const passes = [];
  for (let i = 0; i < 30; i += 1) passes.push((await chat.call("GET", "/chat/status")).body.day_pass);
  const plans = await Promise.all(
    passes.map((day_pass, i) => chat.call("POST", "/chat/plan", { question: QUESTION, day_pass }, { address: `198.51.100.${i}` })),
  );
  const planned = plans.filter(({ status }) => status === 200);
  assert.equal(planned.length, 12, "viermal so viele wie Antworten");
  assert.equal(chat.ai.requests.length, 12);
  const status = await chat.status();
  assert.deepEqual([status.available, status.remaining, status.resets_at], [false, 0, "2027-03-02T00:00:00.000Z"]);
  assert.equal((await chat.ask(QUESTION, planned[0].body.permit)).status, 200, "Wer schon eingeordnet ist, bekommt seine Antwort noch");
});

test("die Verwaltung sieht, wie viele Antworten von heute schon weg sind", async () => {
  const chat = await newChat({ now: EVENING, perDay: 10, provider: "infomaniak" });
  assert.deepEqual(await amounts(), [{ name: "chat", used: 0, of: 10 }]);
  await setCounter("chat", 8);
  assert.deepEqual(await amounts(), [{ name: "chat", used: 8, of: 10 }]);
  await setCounter("chat:eingeordnet", 40);
  assert.deepEqual(await amounts(), [{ name: "chat", used: 8, of: 8 }], "auch wenn nur das Einordnen aufgebraucht ist");
  await db.run("UPDATE switch SET is_on = 0 WHERE name = 'chat'");
  assert.deepEqual(await amounts(), []);
  assert.equal(chat.ai.requests.length, 0);
});

test("bei Cloudflare zählt für die Verwaltung auch, was die Neuronen noch hergeben", async () => {
  await newChat({ now: EVENING });
  await setCounter("chat", 20);
  await setCounter("chat:neuronen", 9400);
  const [{ used, of }] = await amounts();
  assert.ok(used === 20 && of < 25, `${used} von ${of}`);
});

test("die Menge verteilt sich über den Tag: Ein Ansturm am Morgen lässt für den Abend etwas übrig", async () => {
  const chat = await newChat({ now: "2027-03-01T07:10:00.000Z" });
  await setCounter("chat:neuronen", 3200);
  const morning = await chat.status();
  assert.deepEqual([morning.available, morning.stage], [false, "search"]);
  assert.ok(morning.resets_at > "2027-03-01T08:00:00" && morning.resets_at < "2027-03-01T12:00:00", morning.resets_at);
  assert.ok(morning.remaining > 0, "heute kommt noch etwas");
  setClock(morning.resets_at);
  assert.equal((await chat.status()).available, true);
  setClock("2027-03-01T23:59:00.000Z");
  assert.equal((await chat.status()).stage, "smart");
});

test("mitten in der Nacht sind ein paar Fragen sofort möglich", async () => {
  const chat = await newChat({ now: "2027-03-01T00:01:00.000Z" });
  await setCounter("chat:neuronen", 700);
  assert.equal((await chat.status()).stage, "smart");
});

test("nach ein paar Fragen verlangt derselbe Browser eine Rechenaufgabe, ohne Tagespass sofort", async () => {
  const chat = await newChat({ now: EVENING, perDay: 20 }); // 5 Prozent davon: eine Frage
  chat.ai.reply = () => "FALL: frage\nSPRACHE: de\nWÖRTER: x";
  assert.equal((await chat.plan(QUESTION)).status, 200);
  const second = await chat.plan(QUESTION);
  assert.deepEqual([second.status, second.body.error.code], [429, "task_needed"]);
  const task = await solvePuzzle(second.body.error.task);
  assert.equal((await chat.plan(QUESTION, { task })).status, 200);
  assert.equal((await chat.plan(QUESTION, { task })).body.error.code, "task_needed", "jede Lösung gilt einmal");
  for (const day_pass of ["", "2027-03-01.erfunden.aaaa", "x"])
    assert.equal((await chat.plan(QUESTION, { day_pass }, { address: "198.51.100.9" })).body.error.code, "task_needed");
  assert.equal(chat.ai.requests.length, 2);
});

test("der Tagespass von gestern gilt nicht mehr", async () => {
  const chat = await newChat({ now: EVENING, perDay: 20 });
  const { day_pass } = await chat.status();
  advanceClock({ hours: 1 });
  assert.equal((await chat.plan(QUESTION, { day_pass })).body.error.code, "task_needed");
});

test("ein Anschluss bekommt höchstens ein Viertel, die anderen fragen weiter", async () => {
  const chat = await newChat({ now: EVENING, perDay: 8 }); // ein Viertel: zwei Fragen
  chat.ai.reply = () => "FALL: frage\nSPRACHE: de\nWÖRTER: x";
  // Ab der zweiten Frage verlangt der Anschluss eine Rechenaufgabe, auch wenn jedes Mal ein neues Fenster fragt.
  const plan = async (address) => {
    chat.newWindow();
    const first = await chat.plan(QUESTION, {}, { address });
    if (first.body.error?.code !== "task_needed") return first;
    tasks += 1;
    return chat.plan(QUESTION, { task: await solvePuzzle(first.body.error.task) }, { address });
  };
  let tasks = 0;
  assert.equal((await plan("198.51.100.1")).status, 200);
  assert.equal(tasks, 0);
  assert.equal((await plan("198.51.100.1")).status, 200);
  assert.equal(tasks, 1);
  const third = await plan("198.51.100.1");
  assert.deepEqual([third.status, third.body.error.code, third.body.error.retry_after], [429, "too_many", 1800]);
  assert.equal((await plan("198.51.100.2")).status, 200);
  const names = (await db.all("SELECT name FROM counter")).map(({ name }) => name).join(" ");
  assert.ok(!names.includes("198.51"), "die Adresse steht nirgends");
});

test("fällt der Zähler aus, fragt der Server die KI nicht", async () => {
  const chat = await newChat({ now: EVENING });
  await chat.status();
  chat.ai.answers.push("FALL: frage\nSPRACHE: de\nWÖRTER: x");
  const { body } = await chat.plan(QUESTION);
  await db.run("ALTER TABLE counter RENAME TO weg");
  await assert.rejects(chat.plan(QUESTION));
  await assert.rejects(chat.ask(QUESTION, body.permit));
  assert.equal(chat.ai.requests.length, 1);
});

test("ausgeschaltet, ohne gewählten Dienst oder mit null Antworten am Tag gibt es nur die Suche", async () => {
  const off = await newChat({ isOn: false });
  assert.deepEqual(
    { ...(await off.status()), day_pass: "" },
    { available: false, remaining: null, resets_at: null, provider: "none", model: "", stage: "search", day_pass: "" },
  );
  assert.equal((await off.plan(QUESTION)).status, 503);
  const none = await newChat({ provider: "none" });
  assert.equal((await none.status()).available, false);
  assert.equal((await none.plan(QUESTION)).status, 503);
  const zero = await newChat({ perDay: 0 });
  assert.deepEqual([(await zero.status()).available, (await zero.plan(QUESTION)).status], [false, 429]);
  assert.equal(off.ai.requests.length + none.ai.requests.length + zero.ai.requests.length, 0);
});

test("ausserhalb von Tests ist kein Dienst freigegeben, bis ein Mensch ihn einträgt", async () => {
  const chat = await newChat({ strict: false });
  assert.equal((await chat.status()).provider, "none");
  assert.equal((await chat.plan(QUESTION)).status, 503);
  assert.equal(chat.ai.requests.length, 0);
});

test("beim Dienst in der Schweiz ordnet dasselbe Modell ein, das auch antwortet", async () => {
  const chat = await newChat({ provider: "infomaniak" });
  const { events } = await chat.both(QUESTION, "Ja. [1]");
  assert.deepEqual(events.at(-1), { type: "done", provider: "infomaniak", model: "Gemma 4 31B" });
  assert.ok(chat.ai.requests.every(({ model }) => model === "google/gemma-4-31b-it"));
  assert.equal(await counter("chat:neuronen"), null);
});

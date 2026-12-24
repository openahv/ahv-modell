// Die nachgestellte KI der Vorschau und der echte Server bekommen dieselben Anfragen. Beide müssen gleich antworten, sonst baut jemand gegen etwas, das es
// nicht gibt. Beide lesen dieselbe kleine Wissensbasis.

import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { answer, preview } from "../../../web/static/js/plattform/attrappe.js";
import { play } from "../../../web/static/js/plattform/attrappe/chat.js";
import { newChat, STAND, serveFiles } from "./hilfe.js";

const QUESTION = "Wann ist der AHV-Fonds leer?";
const PLACES = ["antwort.fonds_leer", "gesetz.ahvg-107"];
let restore = null;

before(() => {
  restore = serveFiles();
});
after(() => restore());
beforeEach(() => {
  preview.reset();
  Object.assign(play, { answers: [], left: null, seen: [] });
});

const listOf = async (events) => {
  const list = [];
  for await (const event of events) list.push(event);
  return list;
};
const fake = {
  plan: (body) => answer("POST", "/chat/plan", body),
  ask: (body) => answer("POST", "/chat", body),
};
async function realServer() {
  const server = await newChat({ pause: false });
  const { day_pass } = await server.status();
  return {
    server,
    plan(body) {
      server.ai.answers.push("FALL: frage\nSPRACHE: de\nWÖRTER: AHV-Fonds");
      return server.call("POST", "/chat/plan", { ...body, day_pass });
    },
    ask: (body) => server.call("POST", "/chat", body),
  };
}
const bodyOf = (more = {}) => ({ question: QUESTION, knowledge: STAND, places: PLACES, permit: "x".repeat(26), ...more });
const errorOf = ({ status, body }) => `${status} ${body?.error?.code ?? ""} ${body?.error?.field ?? ""}`.trim();

const REFUSED = [
  ["Frage leer", "plan", { question: "   " }, "422 invalid question"],
  ["Frage mit AHV-Nummer", "plan", { question: "Meine Nummer ist 756.1234.5678.97, wie viel Rente?" }, "422 invalid question"],
  ["frühere Frage mit Mailadresse", "plan", { question: "Und jetzt?", previous_questions: ["Schreibt an a@beispiel.test"] }, "422 invalid question"],
  ["unbekanntes Feld", "plan", { question: QUESTION, answer: "Ja" }, "422 invalid answer"],
  ["Antworten nimmt niemand an", "ask", bodyOf({ previous_answers: ["Ja"] }), "422 invalid previous_answers"],
  ["Frage mit Telefonnummer", "ask", bodyOf({ question: "Ruft mich an, 079 123 45 67" }), "422 invalid question"],
  ["alter Stand", "ask", bodyOf({ knowledge: "0000000" }), "409 outdated"],
  ["Stand ist ein Pfad", "ask", bodyOf({ knowledge: "../../stand" }), "409 outdated"],
  ["Stelle gibt es nicht", "ask", bodyOf({ places: ["antwort.gibt_es_nicht"] }), "422 invalid places"],
  ["Stelle ist ein Pfad", "ask", bodyOf({ places: ["../stand"] }), "422 invalid places"],
  ["keine Stelle", "ask", bodyOf({ places: [] }), "422 invalid places"],
  ["zu viele Stellen", "ask", bodyOf({ places: Array(11).fill("antwort.fonds_leer") }), "422 invalid places"],
  ["Erlaubnis erfunden", "ask", bodyOf(), "422 invalid permit"],
];

test("was die Vorschau ablehnt, lehnt auch der Server ab, mit demselben Wort", async () => {
  const { server, ...actual } = await realServer();
  for (const [name, call, body, wanted] of REFUSED) {
    assert.equal(errorOf(await fake[call](body)), wanted, `Vorschau: ${name}`);
    assert.equal(errorOf(await actual[call](body)), wanted, `Server: ${name}`);
    server.ai.answers.length = 0;
  }
});

test("eine Erlaubnis gilt einmal und nur zu ihrer Frage", async () => {
  const { server, ...actual } = await realServer();
  for (const [name, { plan, ask }] of [
    ["Vorschau", fake],
    ["Server", actual],
  ]) {
    const { body: first } = await plan({ question: QUESTION });
    assert.ok(first.permit, name);
    assert.equal(errorOf(await ask(bodyOf({ question: "Eine andere Frage?", permit: first.permit }))), "422 invalid permit", name);
    const { body: second } = await plan({ question: QUESTION });
    server.ai.answers.push("Die Renten verschwinden damit nicht. [1]");
    const answered = await ask(bodyOf({ permit: second.permit }));
    assert.equal(errorOf(answered), "200", name);
    assert.equal(errorOf(await ask(bodyOf({ permit: second.permit }))), "422 invalid permit", name);
    server.ai.answers.length = 0;
  }
});

test("die Vorschau schreibt aus den Stellen ab, mit Marken statt Zahlen", async () => {
  const { body } = await fake.plan({ question: QUESTION });
  const { events } = await fake.ask(bodyOf({ permit: body.permit }));
  const list = await listOf(events);
  assert.equal(list[0].text, "Nach dieser Rechnung {fund_used_up_first: 2045}, wenn das Gesetz bleibt, wie es ist.");
  assert.deepEqual(list[0].places, [0]);
  assert.equal(list.at(-1).type, "done");
});

test("nennt die Frage einen Wert, schlägt sie Regler vor, ohne Wert nur Beispiele", async () => {
  const ask = async (question) => {
    const { body } = await fake.plan({ question });
    return listOf((await fake.ask(bodyOf({ question, permit: body.permit, places: ["antwort.rentenalter_66"] }))).events);
  };
  const [run] = await ask("Was wäre, wenn das Rentenalter ab 2035 auf 66 steigt?");
  assert.deepEqual(run.values, { reference_age_men: { value: 66, from: 2035 }, reference_age_women: { value: 66, from: 2035 } });
  const [more] = await ask("Was wäre, wenn die Lohnbeiträge um 1 Prozent steigen?");
  assert.ok(
    Math.abs(more.values.contribution_rate_employee.value - 0.0535) < 1e-9 || Math.abs(more.values.contribution_rate_employee.value - 0.0485) < 1e-9,
  );
  const [options] = await ask("Was wäre mit einem höheren Rentenalter?");
  assert.deepEqual(options, { type: "options", ids: ["antwort.rentenalter_66"] });
  const [unknown] = await ask("Wohin fährt der Zug nach Lugano?");
  assert.deepEqual(unknown, { type: "unknown" });
});

test("mit den letzten Antworten des Tages schreibt das kleine Modell, danach sagt sie, wann es weitergeht", async () => {
  const status = async () => (await answer("GET", "/chat/status")).body;
  assert.equal((await status()).stage, "smart");
  const ask = async () => {
    const { status: code, body } = await fake.plan({ question: QUESTION });
    if (code !== 200) return { code, body };
    const { events } = await fake.ask(bodyOf({ permit: body.permit }));
    return { code, last: (await listOf(events)).at(-1) };
  };
  play.left = 2;
  assert.equal((await status()).stage, "small");
  assert.equal((await ask()).last.model, "Kleines Beispielmodell");
  await ask();
  const over = await status();
  assert.deepEqual([over.available, over.stage, over.remaining], [false, "search", 0]);
  assert.ok(over.resets_at.endsWith("T00:00:00.000Z"));
  const refused = await ask();
  assert.equal(refused.code, 429);
  assert.ok(refused.body.error.retry_after > 0);
});

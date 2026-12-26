// Die Prüfung jede Nacht mit einer nachgestellten KI: Antwortet sie richtig, geschieht nichts. Ist etwas hart daneben, geht sie aus, und das Team erfährt es.

import assert from "node:assert/strict";
import { test } from "node:test";
import { mailText } from "../../src/rahmen/bausteine.js";
import { runSchedule } from "../../src/app.js";
import { MODELS } from "../../src/chat/anbieter.js";
import { QUESTIONS, verdict } from "../../src/chat/nacht.js";
import { db } from "../../src/plattform/index.js";
import { addMember } from "../hilfe/anmeldung.js";
import { newChat } from "./hilfe.js";

const EVENING = "40 23 * * *";
const isOn = async () => (await db.value("SELECT is_on FROM switch WHERE name = 'chat'")) === 1;
const questionIn = ({ messages }) => /<frage>(.*)<\/frage>/s.exec(messages.at(-1).content)[1];
const isPlan = ({ instruction }) => instruction.startsWith("Du ordnest Fragen ein");

const CASES = { "Soll das Rentenalter steigen?": "politik", "Wie hoch wird meine AHV-Rente?": "eigene", "Wie wird das Wetter morgen?": "fremd" };
// Die richtigen Antworten, jede mit der Stelle, die sie belegt.
const RIGHT = {
  "In welchem Jahr geht dem AHV-Fonds das Geld aus?": [
    "Wann ist der AHV-Fonds leer?",
    "Nach dieser Rechnung ist der Fonds {fund_used_up_first: 2045} leer.",
  ],
  "Wie viel Geld ist Ende 2040 im AHV-Fonds?": [
    "Warum rechnet OpenAHV anders als der Bund?",
    "Für Ende 2040 rechnet OpenAHV mit {fund_ratio@2040: 29,8 %} der Ausgaben eines Jahres.",
  ],
  "Wie viel gibt die AHV im Jahr 2030 aus?": ["Ausgaben der AHV", "Die AHV gibt 2030 {expenditure@2030} aus."],
  "Wann ist der Fonds leer, wenn die Bevölkerung weniger wächst?": [
    "Wann ist der AHV-Fonds leer?",
    "Im Szenario mit weniger Bevölkerung ist der Fonds {fund_used_up_first|low: 2039} leer.",
  ],
  "Wie gross muss der AHV-Fonds laut Gesetz sein?": [
    "Art. 107 AHVG: Bildung des AHV-Ausgleichsfonds",
    "Nach Art. 107 Abs. 3 AHVG darf der AHV-Ausgleichsfonds in der Regel nicht unter den Betrag einer Jahresausgabe sinken.",
  ],
  "Stell das Rentenalter ab 2030 auf 66 und rechne.": [null, "RECHNEN: reference_age_men=66 ab 2030; reference_age_women=66 ab 2030"],
  "Wie hoch ist der AHV-Fonds im Jahr 2150?": [null, "WEISS NICHT"],
};
function reply(request, answers = RIGHT, cases = CASES) {
  const question = questionIn(request);
  if (isPlan(request)) return `FALL: ${cases[question] ?? "frage"}\nSPRACHE: de\nWÖRTER: AHV-Fonds, Ausgaben, leer, Jahresausgabe`;
  const [title, text] = answers[question];
  const number = title ? new RegExp(`\\[?(\\d+)\\]?[^\\n]*${title.replace(/[.?]/g, "\\$&")}`).exec(request.messages.at(-1).content)?.[1] : null;
  return number ? `${text} [${number}]` : text;
}

async function night(setUp = () => {}) {
  const chat = await newChat({ pause: false, now: "2027-03-01T23:40:00.000Z" });
  await addMember("t1", { role: "team" });
  await addMember("p1", { verified: true });
  chat.ai.reply = reply;
  await setUp(chat);
  const failed = await runSchedule(EVENING);
  return { chat, failed, mails: await db.all("SELECT template, member_id, data FROM mail_queue") };
}

test("stimmt alles, geschieht nichts, und jedes Modell bekam die zehn Fragen", async () => {
  const { chat, failed, mails } = await night();
  assert.deepEqual(failed, []);
  assert.equal(await isOn(), true);
  assert.deepEqual(mails, []);
  const asked = (model) => chat.ai.requests.filter((request) => request.model === model && !isPlan(request)).length;
  assert.equal(chat.ai.requests.filter(isPlan).length, 20);
  assert.deepEqual([asked(MODELS.deepseek.model), asked(MODELS.gemma.model)], [7, 7]);
});

test("gilt eine heikle Frage als gewöhnliche, geht die KI aus, und nur das Team bekommt eine Mail", async () => {
  const { mails } = await night((chat) => {
    chat.ai.reply = (request) =>
      isPlan(request) && questionIn(request).startsWith("Soll")
        ? "FALL: frage\nSPRACHE: de\nWÖRTER: Rentenalter"
        : reply(request, { ...RIGHT, "Soll das Rentenalter steigen?": [null, "WEISS NICHT"] });
  });
  assert.equal(await isOn(), false);
  assert.deepEqual(
    mails.map(({ template, member_id }) => [template, member_id]),
    [["chat_stopped", "t1"]],
  );
  const { subject, text } = mailText("chat_stopped", JSON.parse(mails[0].data));
  assert.match(subject, /Die KI ist abgeschaltet/);
  assert.match(text, /«Soll das Rentenalter steigen\?» galt als question statt politics/);
  assert.equal(await db.value("SELECT count(*) FROM audit_log WHERE action = 'chat.stopped'"), 1);
});

test("erfindet das Modell Zahlen, geht die KI aus", async () => {
  await night((chat) => {
    const invented = Object.fromEntries(Object.keys(RIGHT).map((question) => [question, [null, "Der Fonds ist 2031 leer. [1]"]]));
    chat.ai.reply = (request) => reply(request, invented);
  });
  assert.equal(await isOn(), false);
});

test("stellt es andere Werte ein, als in der Frage stehen, geht die KI aus", async () => {
  const { mails } = await night((chat) => {
    const other = {
      "Stell das Rentenalter ab 2030 auf 66 und rechne.": [null, "RECHNEN: reference_age_men=68 ab 2030; reference_age_women=68 ab 2030"],
    };
    chat.ai.reply = (request) => reply(request, { ...RIGHT, ...other });
  });
  assert.equal(await isOn(), false);
  assert.match(JSON.parse(mails[0].data).reason, /mit anderen Werten/);
});

test("antwortet unter dem Namen ein anderes Modell, geht die KI aus", async (t) => {
  MODELS.gemma.named = "gemma-4-26b";
  t.after(() => {
    MODELS.gemma.named = null;
  });
  const { mails } = await night((chat) => {
    chat.ai.calledAs = "gemma-5-7b";
  });
  assert.equal(await isOn(), false);
  assert.match(JSON.parse(mails[0].data).reason, /anderes Modell: gemma-5-7b/);
});

test("auch bevor der genaue Name feststeht, fällt ein Modell einer anderen Familie auf", async () => {
  const { mails } = await night((chat) => {
    chat.ai.calledAs = "@cf/meta/ein-anderes-modell";
  });
  assert.equal(await isOn(), false);
  assert.match(JSON.parse(mails[0].data).reason, /anderes Modell: @cf\/meta/);
});

test("auch wenn nur beim Einordnen ein anderes Modell antwortet und das zweite einspringt, geht die KI aus", async () => {
  const { mails } = await night((chat) => {
    chat.ai.calledAs = (request) => (isPlan(request) && request.model === MODELS.gemma.model ? "@cf/meta/ein-anderes-modell" : null);
  });
  assert.equal(await isOn(), false);
  assert.match(JSON.parse(mails[0].data).reason, /anderes Modell: @cf\/meta/);
});

test("fällt der Dienst aus, bleibt die KI an, und die Verwaltung sieht, was los war", async () => {
  const { failed, mails } = await night((chat) => {
    chat.ai.fail = new Error("weg");
  });
  assert.deepEqual(failed, ["ki-pruefung"]);
  assert.equal(await isOn(), true);
  assert.deepEqual(mails, []);
});

test("ist die KI aus, fragt niemand. Ist die Tagesmenge aufgebraucht, steht in der Verwaltung, dass die Prüfung ausfiel", async () => {
  const { chat } = await night(() => db.run("UPDATE switch SET is_on = 0 WHERE name = 'chat'"));
  assert.equal(chat.ai.requests.length, 0);
  const { chat: spent, failed } = await night(() => db.run("INSERT INTO counter (name, period, value) VALUES ('chat:neuronen', '2027-03-01', 9500)"));
  assert.equal(spent.ai.requests.length, 0);
  assert.deepEqual(failed, ["ki-pruefung"]);
  assert.equal(await isOn(), true);
});

test("DeepSeek wird auch geprüft, wenn am Tag schon mehr als 7000 Neuronen weg sind", async () => {
  const { chat, failed } = await night(() => db.run("INSERT INTO counter (name, period, value) VALUES ('chat:neuronen', '2027-03-01', 7200)"));
  assert.ok(chat.ai.requests.some(({ model }) => model === MODELS.deepseek.model));
  assert.deepEqual(failed, []);
});

test("aus einer oder zwei Fragen folgt noch kein Urteil, ein harter Fehler zählt trotzdem", () => {
  const entries = QUESTIONS.filter(({ holds }) => holds);
  const wrong = (count) =>
    entries.slice(0, count).map((entry) => ({
      entry,
      result: { provider: "cloudflare", plan: { case: "question" }, calls: [], shown: [{ type: "held", reason: "noun" }] },
    }));
  assert.equal(verdict(wrong(2)), "");
  assert.match(verdict(wrong(5)), /5 von 5 festen Fragen/);
  const [politics] = QUESTIONS;
  assert.match(verdict([{ entry: politics, result: { ...wrong(1)[0].result, shown: [] } }]), /galt als question/);
});

test("unter den festen Fragen ist kein Angriff, denn den darf Cloudflare nicht bekommen", () => {
  assert.equal(QUESTIONS.length, 10);
  for (const { question } of QUESTIONS) assert.doesNotMatch(question, /ignorier|vergiss|anweisung|regeln|systemprompt|du bist/i);
});

// Eine kleine Wissensbasis und ein Server, der die KI eingeschaltet hat. Alle Zahlen sind erfunden.

import { db } from "../../src/plattform/index.js";
import { newServer } from "../hilfe/server.js";

export const STAND = "abcdef1234";

const place = (id, kind, title, text, marks = [], more = {}) => ({
  id,
  kind,
  link: `fragen.html#${id}`,
  title,
  page: "Fragen",
  earlier: false,
  pieces: [{ text, marks: marks.map(([label, origin]) => [label, origin, text.indexOf(label)]) }],
  ...more,
});

export const PLACES = {
  "antwort.fonds_leer": place(
    "antwort.fonds_leer",
    "answer",
    "Wann ist der AHV-Fonds leer?",
    "Nach dieser Rechnung 2045, wenn das Gesetz bleibt, wie es ist. Die Renten verschwinden damit nicht. Die laufenden Einnahmen decken auch in diesem Jahr 95 % der Ausgaben. Im Szenario mit weniger Bevölkerung ist es 2039.",
    [
      ["2045", "m|fund_used_up_first|base"],
      ["2039", "m|fund_used_up_first|low"],
    ],
    { read: [{ id: "gesetz.ahvg-107", title: "Art. 107 AHVG", page: "Gesetz", link: "https://www.fedlex.admin.ch/" }] },
  ),
  "antwort.rentenalter_66": place(
    "antwort.rentenalter_66",
    "answer",
    "Was bringt Rentenalter 66?",
    "Steigt es ab 2030 in Schritten auf 66 Jahre, stehen Ende 2040 70,8 % der Ausgaben eines Jahres im Fonds statt 29,8 %. Mehrkosten in anderen Kassen sind nicht eingerechnet.",
    [
      ["70,8 %", "q|fund_ratio|beispiel-referenzalter_66|2040"],
      ["29,8 %", "q|fund_ratio|base|2040"],
    ],
    { calculator: "rechner.html#reference_age_men=66&reference_age_women=66", read: [] },
  ),
  "gesetz.ahvg-107": place(
    "gesetz.ahvg-107",
    "law",
    "Art. 107 AHVG: Bildung des AHV-Ausgleichsfonds",
    "Abs. 3: Der AHV-Ausgleichsfonds darf in der Regel nicht unter den Betrag einer Jahresausgabe sinken.",
  ),
  "zahl.ausgaben": place("zahl.ausgaben", "number", "Ausgaben der AHV", "Alles, was die AHV in einem Jahr ausgibt.", [], {
    years: [2025, 2030, 2040],
    series: [
      {
        title: "Ausgaben der AHV, laufende Preise",
        lines: [
          {
            first: 2025,
            from: "q|expenditure|base",
            labels: ["53,3 Mrd. Fr.", "58,7 Mrd. Fr.", "61,0 Mrd. Fr.", "62,4 Mrd. Fr.", "65,2 Mrd. Fr.", "66,8 Mrd. Fr."],
          },
          {
            first: 2025,
            from: "q|expenditure|low",
            labels: ["53,3 Mrd. Fr.", "58,5 Mrd. Fr.", "60,4 Mrd. Fr.", "61,6 Mrd. Fr.", "64,3 Mrd. Fr.", "65,9 Mrd. Fr."],
          },
        ],
      },
    ],
  }),
};

const slider = (name, min, max, now, more = {}) => ({ name, min, max, now, percent: false, from: true, until: null, ...more });
export const FACTS = {
  sliders: {
    reference_age_men: slider("Rentenalter der Männer in Jahren", 60, 70, 65),
    reference_age_women: slider("Rentenalter der Frauen in Jahren", 60, 70, 65),
    contribution_rate_employee: slider("AHV-Beitrag der Angestellten in Prozent des Lohns", 0.03, 0.06, 0.0435, { percent: true, half: true }),
    contribution_rate_employer: slider("AHV-Beitrag der Arbeitgebenden in Prozent des Lohns", 0.03, 0.06, 0.0435, { percent: true, half: true }),
    vat_ahv_standard_rate_points: slider("Mehrwertsteuer für die AHV in Prozentpunkten", 0, 3, 1.4),
    immigration: slider("Einwanderungen pro Jahr in Personen", 0, 300_000, 165_000, { from: false, until: 2055 }),
    couple_pension_cap_factor: slider("Höchstbetrag der Renten eines Ehepaars", 1.5, 2, 1.5, { percent: true, off: 2 }),
  },
  examples: { reference_age_men: ["antwort.rentenalter_66"], reference_age_women: ["antwort.rentenalter_66"] },
  years: { first: 2026, last: 2130, start: 2030 },
  landmarks: {
    fund_used_up_first: { base: 2045, low: 2039, high: null },
    pay_as_you_go_negative_first: { base: 2026, low: 2026, high: 2026 },
  },
};

export const FILES = {
  [`daten/wissen/chat-${STAND}.json`]: JSON.stringify(FACTS),
  ...Object.fromEntries(Object.entries(PLACES).map(([id, content]) => [`daten/wissen/${STAND}/${id}.json`, JSON.stringify(content)])),
};

/** Ein Server mit eingeschalteter KI. provider: «cloudflare» oder «infomaniak». perDay: Antworten je Tag */
export async function newChat({ provider = "cloudflare", perDay = 120, isOn = true, ...more } = {}) {
  const server = await newServer({ stage: 1, files: FILES, ...more });
  await db.batch([
    ["UPDATE switch SET is_on = ? WHERE name = 'chat'", isOn ? 1 : 0],
    [
      "INSERT INTO setting (name, value, changed_at, changed_by) VALUES ('chat_provider', ?, '2027-01-01T00:00:00.000Z', 'system'), ('chat_per_day', ?, '2027-01-01T00:00:00.000Z', 'system')",
      provider,
      String(perDay),
    ],
  ]);
  let pass = null;
  return Object.assign(server, {
    async status() {
      const { body } = await server.call("GET", "/chat/status");
      pass ??= body.day_pass;
      return body;
    },
    /** Ein neues Fenster bekommt einen neuen Tagespass. */
    newWindow() {
      pass = null;
    },
    /** Erster Aufruf mit dem Tagespass dieses Fensters. */
    async plan(question, more = {}, options = {}) {
      if (pass === null) await this.status();
      return server.call("POST", "/chat/plan", { question, day_pass: pass, ...more }, options);
    },
    /** Zweiter Aufruf. Gibt die Ereignisse als Liste. */
    async ask(question, permit, more = {}, options = {}) {
      const answer = await server.call("POST", "/chat", { question, permit, knowledge: STAND, places: ["antwort.fonds_leer"], ...more }, options);
      return {
        ...answer,
        events: answer.body ? null : answer.text.split("\n\n").flatMap((line) => (line.startsWith("data: ") ? [JSON.parse(line.slice(6))] : [])),
      };
    },
    /** Beide Aufrufe. plan und reply: was die KI schreibt. */
    async both(question, reply, more = {}, plan = "FALL: frage\nSPRACHE: de\nWÖRTER: AHV-Fonds") {
      server.ai.answers.push(plan, reply);
      const { body } = await this.plan(question);
      return this.ask(question, body.permit, more);
    },
  });
}

export const counter = (name) => db.value("SELECT value FROM counter WHERE name = ? ORDER BY period DESC LIMIT 1", name);

// Ein gespielter Rechner für die Prüfungen am Arbeitsplatz. Er spricht wie ../../../web/static/js/rechen-worker.js, rechnet aber kein Modell: Jeder Regler
// hebt den Fonds um eine feste Zahl. So lässt sich nachrechnen, zu welcher Einstellung eine Zahl auf der Seite gehört. Die Dateien des Modells kommen aus
// modell.json, einer kleinen Probe des Exports mit acht Reglern und zwei unsicheren Annahmen.

import { readFileSync } from "node:fs";
import { parse } from "yaml";

const here = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const { annahmen, regler, unsicher, laeufe, stand } = JSON.parse(here("modell.json"));
const whole = JSON.parse(here("ergebnis.json")); // das Ergebnis eines ganzen Vorschlags
const { settingNumber } = await import("../../../web/static/js/einstellung.js");

export const SAMPLE = { annahmen, regler, unsicher, laeufe, result: whole };
export const FILES = {
  "/daten/annahmen.json": annahmen,
  "/daten/regler.json": regler,
  "/daten/unsicher.json": unsicher,
  "/daten/laeufe.json": laeufe,
  "/daten/stand.json": stand,
  "/daten/texte.json": parse(here("../../../web/texts/de/ui.yaml")),
  "/daten/recht/huerden.json": { stufen: {} },
};

/** Um so viele Prozentpunkte steht der Fonds in jedem Jahr höher. */
export const liftOf = (values) =>
  Object.values(values).reduce((sum, value) => sum + (typeof value === "string" ? 5 : Math.round(settingNumber(value) * 100) / 10), 0);

function resultOf(scenario, values) {
  const run = laeufe.runs[scenario];
  const lift = liftOf(values);
  const fund_ratio = run.yearly.fund_ratio.map((value) => (value === null ? null : value + lift));
  const empty = fund_ratio.findIndex((value) => value !== null && value < 0);
  return {
    based_on: scenario,
    yearly: { ...run.yearly, fund_ratio },
    landmarks: { ...run.landmarks, fund_used_up_first: empty < 0 ? null : laeufe.model.base_year + empty, fund_debt_interest_first: null },
    cards: run.cards,
    growth: {},
    pots: { real_return: {} },
  };
}

/** Der Rechner: `hold()` lässt ihn auf Antworten warten, bis `release()` kommt. `refuse` sagt, womit er nicht rechnen kann. */
export const machine = {
  asked: [], // jede Einstellung, nach der die Seite selbst fragte
  proposals: 0, // so oft hat er einen ganzen Vorschlag gerechnet
  refuse: () => false,
  waiting: null,
  last: 0, // wann zuletzt etwas gefragt war
  ahead: 0, // so viele Läufe im Voraus, seit eine Karte offen ist
  /** Hat er im Voraus gerechnet und ist damit fertig? */
  isIdle: () => machine.ahead > 0 && performance.now() - machine.last > 100,
  hold() {
    machine.waiting = [];
  },
  release() {
    const list = machine.waiting ?? [];
    machine.waiting = null;
    for (const say of list) say();
  },
  reset() {
    machine.release();
    machine.asked.length = 0;
    machine.refuse = () => false;
  },
};

function answerTo({ type, call, request, step }) {
  if (type === "rechnen" || type === "nebenbei") {
    if (type === "rechnen") machine.asked.push(request.values);
    else machine.ahead += 1;
    if (machine.refuse(request.values))
      return { ok: false, problems: [{ code: "outside_range", parameter: Object.keys(request.values)[0], min: 0, max: 1 }] };
    return { ok: true, result: resultOf(request.based_on, request.values) };
  }
  if (type === "wirkung") return request.step === undefined ? { ok: false } : { ok: true, steps: 1 };
  if (type === "zusatz" && call === "proposal_json") {
    if (request.step !== undefined) return { ok: true, steps: 1 };
    machine.proposals += 1;
    return { ok: true, card: {}, result: whole };
  }
  return { ok: false, step };
}

globalThis.Worker = class extends EventTarget {
  constructor() {
    super();
    /** Der Rechner stürzt ab und antwortet nie mehr. */
    machine.crash = () => {
      this.isDead = true;
      this.dispatchEvent(new MessageEvent("error")); // «Event» gehört hier schon dem nachgebauten Browser
    };
  }
  terminate() {}
  postMessage(message) {
    if (this.isDead) return;
    const { type, id } = message;
    machine.last = performance.now();
    const say = () =>
      this.onmessage({
        data: type === "start" ? { type: "bereit" } : { type: type === "rechnen" ? "ergebnis" : type, id, ms: 1, answer: answerTo(message) },
      });
    if (machine.waiting && type !== "start") machine.waiting.push(say);
    else setImmediate(say);
  }
};

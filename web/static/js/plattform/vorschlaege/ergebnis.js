// Das Ergebnis eines Vorschlags. Es rechnet das Modell selbst, im Browser (src/ahv_model/web_result.py). Hier steht keine Formel.
//
//   const { card, result } = await computeResult(content, { signal, onProgress });
//   const numbers = await calibrate();                        vor jedem Ablegen (W-47)
//
// Der Rechner wiegt 31 MB und lädt erst mit dem ersten Aufruf. Hat die Seite schon einen, gibt sie ihn mit «kernel» mit, dann lädt kein zweiter.
// Jeder Lauf geht einzeln an ihn. Dazwischen bleibt er frei für die Regler, und nach einem Abbruch rechnet er höchstens noch einen Lauf fertig.

import { Rechenkern } from "../../rechenkern.js";
import { ApiError } from "../api.js";
import { loadData } from "../daten.js";
import { currentModel } from "../modell.js";

const MODULE = "web_result";
const TOLERANCE = 1e-9; // dieselbe Schwelle hat der Server (server/src/ergebnisse/eichung.js)

/**
 * Das Modell hat kein Ergebnis. Für alle, die nur ApiError kennen, heisst es «unavailable».
 * reason: «refused», das Modell lehnt die Einstellung ab. «miscalibrated», dieser Browser rechnet nicht genau
 */
export class ResultError extends ApiError {
  constructor(reason, { problems = [], message = "" } = {}) {
    super("unavailable");
    Object.assign(this, { reason, problems, explanation: message });
  }
}

const started = (kernel) => kernel.start().then(() => kernel);

let own = null; // Versprechen des Rechners dieser Seite, falls sie keinen mitgibt
function ownKernel() {
  if (!own) {
    own = loadData("stand").then((stand) => started(new Rechenkern(() => {}, stand.bytecode)));
    own.catch(() => {
      own = null; // der nächste Aufruf versucht es nochmals
    });
  }
  return own;
}

// Der gestartete Rechner und das Modell, zu dem er gehört.
async function ready(given) {
  try {
    const [model, kernel] = await Promise.all([currentModel(), given ? started(given) : ownKernel()]);
    return { model, ask: (call, request) => kernel.zusatz(MODULE, call, request) };
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError("offline");
  }
}

// Bricht die Seite ab, wartet niemand mehr, auch nicht auf das Laden. Ein begonnener Lauf rechnet fertig, der nächste beginnt nicht.
function unlessAborted(signal, work) {
  if (!signal) return work;
  const aborted = new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
  return Promise.race([work, aborted]);
}

function answerOf(answer) {
  if (!answer.ok) throw new ResultError("refused", answer);
  return answer;
}

/**
 * Rechnet einen Vorschlag: drei Szenarien, jede Massnahme für sich, «Wer zahlt?», den Weg ins Recht, andere Annahmen, andere Wege und den Wert
 * jedes Platzhalters im Text. Das sind rund dreissig Läufe.
 * @param {object} content Inhalt eines Vorschlags (Content, format 1)
 * @param {{ signal?: AbortSignal, onProgress?: (share: number) => void, kernel?: Rechenkern }} [options]
 *   onProgress: 0 bis 1. Solange der Rechner lädt, bleibt es bei 0. kernel: der Rechner, den die Seite schon hat
 * @returns {Promise<{ card: object, result: object }>} Formen Card und Result
 * @throws {ResultError} wenn das Modell die Einstellung ablehnt, mit problems oder explanation. ApiError «offline», wenn der Rechner nicht lädt
 */
export const computeResult = (content, { signal = null, onProgress = null, kernel = null } = {}) =>
  unlessAborted(signal, compute(content, { signal, onProgress, kernel }));

async function compute(content, { signal, onProgress, kernel }) {
  signal?.throwIfAborted();
  onProgress?.(0);
  const [rules, { model, ask }] = await Promise.all([loadData("recht/huerden"), ready(kernel)]);
  for (let step = 0, steps = 1; step < steps; step += 1) {
    signal?.throwIfAborted();
    steps = answerOf(await ask("proposal_json", { content, rules, step })).steps;
    onProgress?.((step + 1) / (steps + 1));
  }
  signal?.throwIfAborted();
  const { card, result } = answerOf(await ask("proposal_json", { content, rules }));
  onProgress?.(1);
  return { card: { ...card, model }, result: { model, ...result, computed_at: new Date().toISOString() } };
}

const isClose = (number, expected) => Math.abs(number - expected) <= TOLERANCE * Math.max(1, Math.abs(expected));

/**
 * Rechnet dieser Browser richtig? Drei Einstellungen, deren Ergebnis der Bau mitliefert, immer neu gerechnet.
 * @param {{ signal?: AbortSignal, kernel?: Rechenkern }} [options]
 * @returns {Promise<number[]>} die Zahlen für das Feld «calibration». Der Server vergleicht sie nochmals
 * @throws {ResultError} «miscalibrated», sobald eine Zahl relativ um mehr als 1e-9 abweicht
 */
export const calibrate = ({ signal = null, kernel = null } = {}) => unlessAborted(signal, compareWithBuild({ signal, kernel }));

async function compareWithBuild({ signal, kernel }) {
  signal?.throwIfAborted();
  const [expected, { ask }] = await Promise.all([loadData("recht/eichung"), ready(kernel)]);
  const numbers = [];
  for (const settings of expected.cases) {
    signal?.throwIfAborted();
    numbers.push(...answerOf(await ask("calibration_json", { cases: [settings] })).numbers);
  }
  const fits = numbers.length === expected.numbers.length && numbers.every((number, index) => isClose(number, expected.numbers[index]));
  if (!fits) throw new ResultError("miscalibrated");
  return numbers;
}

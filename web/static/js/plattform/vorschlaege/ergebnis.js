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
 * Es gibt kein Ergebnis. Für alle, die nur ApiError kennen, heisst es «unavailable».
 * reason: «refused», das Modell lehnt die Einstellung ab, der Grund steht in problems oder explanation. «miscalibrated», dieser Browser rechnet
 * nicht genau. «failed», unser Fehler, zum Beispiel weil dem Rechner der Speicher ausging. Dann hilft es, die Seite neu zu laden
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

// Stürzt der Rechner ab, antwortet er nie mehr. Ohne das hier wartete die Seite ewig. Der nächste Aufruf lädt einen neuen.
const crashes = new WeakMap(); // Rechner -> Versprechen, das bei einem Absturz scheitert
function crashOf(kernel) {
  if (!crashes.has(kernel)) {
    const crash = new Promise((_, reject) => kernel.worker.addEventListener("error", () => reject(new ResultError("failed")), { once: true }));
    crash.catch(async () => {
      if ((await own?.catch(() => null)) !== kernel) return;
      own = null;
      kernel.worker.terminate();
    });
    crashes.set(kernel, crash);
  }
  return crashes.get(kernel);
}

// Der gestartete Rechner und das Modell, zu dem er gehört.
async function ready(given) {
  try {
    const [model, kernel] = await Promise.all([currentModel(), given ? started(given) : ownKernel()]);
    const crash = crashOf(kernel);
    const ask = async (call, request) => answerOf(await Promise.race([kernel.zusatz(MODULE, call, request), crash]));
    return { model, ask };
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
  if (answer.fault === "offline") throw new ApiError("offline");
  if (!answer.ok) throw new ResultError(answer.fault ?? "refused", answer);
  return answer;
}

/**
 * Rechnet einen Vorschlag: drei Szenarien, jede Massnahme für sich, «Wer zahlt?», den Weg ins Recht, andere Annahmen, andere Wege und den Wert
 * jedes Platzhalters im Text. Das sind rund dreissig Läufe.
 * @param {object} content Inhalt eines Vorschlags (Content, format 1)
 * @param {{ signal?: AbortSignal, onProgress?: (share: number) => void, kernel?: Rechenkern }} [options]
 *   onProgress: 0 bis 1. Solange der Rechner lädt, bleibt es bei 0. kernel: der Rechner, den die Seite schon hat
 * @returns {Promise<{ card: object, result: object }>} Formen Card und Result
 * @throws {ResultError} wenn es kein Ergebnis gibt. ApiError «offline», wenn der Rechner nicht lädt
 */
export const computeResult = (content, { signal = null, onProgress = null, kernel = null } = {}) =>
  unlessAborted(signal, compute(content, { signal, onProgress, kernel }));

async function compute(content, { signal, onProgress, kernel }) {
  // Nach einem Abbruch meldet sich nichts mehr. Die Seite zeigt vielleicht schon den Balken der nächsten Rechnung.
  const report = (share) => {
    signal?.throwIfAborted();
    onProgress?.(share);
    signal?.throwIfAborted();
  };
  report(0);
  const [rules, { model, ask }] = await Promise.all([loadData("recht/huerden"), ready(kernel)]);
  signal?.throwIfAborted();
  for (let step = 0, steps = 1; step < steps; step += 1) {
    ({ steps } = await ask("proposal_json", { content, rules, step }));
    report((step + 1) / (steps + 1));
  }
  const { card, result } = await ask("proposal_json", { content, rules });
  report(1);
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
    numbers.push(...(await ask("calibration_json", { cases: [settings] })).numbers);
  }
  const fits = numbers.length === expected.numbers.length && numbers.every((number, index) => isClose(number, expected.numbers[index]));
  if (!fits) throw new ResultError("miscalibrated");
  return numbers;
}

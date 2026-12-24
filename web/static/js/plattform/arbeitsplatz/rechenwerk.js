// Der eine Rechner dieser Seite. Regler, Grafik und Begründung fragen denselben, sonst lüde der Browser das Modell zweimal (31 MB).

import { Rechenkern } from "../../rechenkern.js";
import { ApiError } from "../api.js";
import { computeResult } from "../vorschlaege/ergebnis.js";
import { loadLevers } from "./hebel.js";

const TOLERANCE = 1e-9; // grösste erlaubte Abweichung von den veröffentlichten Zahlen, wie in ../../rechner.js
const SHARES = { laufzeit: 0, pakete: 0.5, modell: 0.62, prueft: 0.69, selbsttest: 0.77 }; // Anteil an der Ladezeit bis zum Beginn jedes Schritts

let work = null; // Versprechen des gestarteten Rechners
let state = { phase: "aus", share: 0 };
const listeners = new Set();
function tell(next) {
  state = { ...state, ...next };
  for (const listener of listeners) listener(state);
}

/** @returns {{ phase: "aus" | "laedt" | "bereit" | "fehler", share: number }} share: 0 bis 1, wie weit er geladen ist */
export const kernelState = () => state;
export function onKernel(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Startet den Rechner, wenn er noch nicht läuft.
 * @returns {Promise<Rechenkern>} Scheitert es, wirft es ApiError «offline», und der nächste Aufruf lädt neu
 */
export function startKernel() {
  work ??= begin();
  return work;
}

/** Rechnet einen ganzen Vorschlag wie computeResult(), aber mit dem Rechner dieser Seite. */
export const compute = async (content, options = {}) => computeResult(content, { ...options, kernel: await startKernel() });

const NO_ANSWER = { superseded: true, ok: false, fault: "failed" };

class Kernel extends Rechenkern {
  /** Ein Lauf im Voraus (voraus.js). Er wartet wie nebenbei(), rechnet aber nur den Lauf selbst und nicht den Finanzierungsbedarf, der viele weitere kostet. */
  ahead(basedOn, values) {
    return new Promise((resolve) => {
      this.count += 1;
      this.tasks.set(this.count, resolve);
      this.worker.postMessage({ type: "nebenbei", id: this.count, request: { based_on: basedOn, values, need: false } });
    });
  }

  /** Der Rechner ist abgestürzt. Wer auf ihn wartet oder ihn noch fragt, erfährt gleich, dass nichts mehr kommt. Sonst wartete die Seite ewig. */
  end() {
    if (!this.worker) return;
    this.worker.terminate();
    this.worker.postMessage = () => this.giveUp();
    this.giveUp();
  }
  giveUp() {
    const slots = [this.running, this.waiting, this.fan, this.pace, this.file].filter(Boolean).map(({ resolve }) => resolve);
    const open = [...slots, ...this.tasks.values()];
    Object.assign(this, { running: null, waiting: null, fan: null, pace: null, file: null });
    this.tasks.clear();
    for (const resolve of open) resolve(NO_ANSWER);
  }
}

async function begin() {
  let kernel = null;
  tell({ phase: "laedt", share: 0 });
  try {
    const { stand, runs } = await loadLevers();
    kernel = new Kernel((step) => tell({ share: SHARES[step] }), stand.bytecode);
    await kernel.start();
    tell({ share: SHARES.selbsttest });
    if (!(await isExact(kernel, runs))) throw new Error("Der Rechner trifft die veröffentlichten Zahlen nicht");
    kernel.worker.addEventListener("error", () => lose(kernel), { once: true }); // abgestürzt, zum Beispiel ohne Speicher
    tell({ phase: "bereit", share: 1 });
    return kernel;
  } catch (error) {
    if (!(error instanceof ApiError)) globalThis.reportError?.(error);
    lose(kernel);
    throw error instanceof ApiError ? error : new ApiError("offline");
  }
}

function lose(kernel) {
  kernel?.end();
  work = null;
  tell({ phase: "fehler" });
}

/** Rechnet das Modell hier dasselbe wie beim Bau der Seite? */
async function isExact(kernel, { runs }) {
  const { ok, result } = await kernel.rechnen("base", {}, false);
  if (!ok) return false;
  return Object.entries(result.yearly).every(([column, values]) =>
    values.every((value, index) => {
      const expected = runs.base.yearly[column][index];
      return (
        value === expected || (value !== null && expected !== null && Math.abs(value - expected) <= TOLERANCE * Math.max(Math.abs(expected), 1e-9))
      );
    }),
  );
}

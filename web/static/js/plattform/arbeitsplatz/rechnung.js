// Rechnet einen Vorschlag, sobald jemand kurz innehält, und weiss immer, zu welchem Inhalt ein Ergebnis gehört.
//
//   const numbers = startNumbers({ onChange, onShare });
//   numbers.want(draft.content);                  nach jeder Änderung, auch nach jedem Buchstaben
//   numbers.state                                 { result, isCurrent, isBusy, problem }
//
// Eine alte Zahl steht nie als fertig da. Dafür sorgt ein Vergleich und keine Uhr: `isCurrent` ist nur wahr, wenn das Ergebnis genau zu diesen Einstellungen
// gehört. Ändert jemand etwas, während gerechnet wird, bricht der Lauf ab und zählt nicht mehr.

import { ApiError } from "../api.js";
import { computeResult } from "../vorschlaege/ergebnis.js";
import { marksOf } from "./inhalt.js";
import { textOf } from "./zusammenfuehren.js";

const PAUSE = 700; // Millisekunden ohne Änderung, bevor der lange Lauf beginnt
const MOST_KEPT = 12; // so viele Ergebnisse bleiben liegen. Damit ist «Zurück» sofort fertig
const kept = new Map();

/**
 * Alles, wovon das Ergebnis abhängt, und sonst nichts. Wer nur einen Satz ändert oder die Massnahmen umordnet, löst keine Rechnung aus.
 * @param {object} content Inhalt eines Vorschlags
 */
export function keyOf({ settings, steps, goal, ...rest }) {
  const parts = steps.map(({ id, levers, alternatives }) => ({
    id,
    levers,
    others: alternatives.map(({ id: other, settings: own }) => [other, own]),
  }));
  const byId = (a, b) => (a.id < b.id ? -1 : 1);
  return textOf([settings, parts.sort(byId), goal.tests, marksOf({ steps, goal, ...rest }).sort()]);
}

function keep(key, answer) {
  kept.delete(key);
  kept.set(key, answer);
  if (kept.size > MOST_KEPT) kept.delete(kept.keys().next().value);
}

/**
 * @param {{ onChange: () => void, onShare?: (share: number) => void, compute?: typeof computeResult, pause?: number }} setup
 *   onChange: Ergebnis oder Zustand sind neu. onShare: 0 bis 1, wie weit der Lauf ist
 */
export function startNumbers({ onChange, onShare = () => {}, compute = computeResult, pause = PAUSE }) {
  let wanted = null; // { key, content }: was dasteht
  let shown = null; // { key, card, result }: das letzte fertige Ergebnis
  let running = null; // AbortController des laufenden Laufs
  let timer = null;
  let problem = null;

  function drop() {
    running?.abort();
    running = null;
    clearTimeout(timer);
    timer = null;
  }

  async function run() {
    timer = null;
    const { key, content } = wanted;
    const mine = new AbortController();
    running = mine;
    const isOver = () => running !== mine;
    onShare(0);
    try {
      const { card, result } = await compute(content, { signal: mine.signal, onProgress: (share) => isOver() || onShare(share) });
      keep(key, { key, card, result });
      if (isOver()) return;
      shown = kept.get(key);
    } catch (error) {
      if (isOver()) return;
      if (!(error instanceof ApiError)) globalThis.reportError?.(error);
      problem = error instanceof ApiError ? error : new ApiError("unavailable");
    }
    running = null;
    onChange();
  }

  return {
    want(content) {
      const key = keyOf(content);
      if (key === wanted?.key) return;
      drop();
      wanted = { key, content };
      problem = null;
      if (kept.has(key)) {
        shown = kept.get(key);
        keep(key, shown);
      } else timer = setTimeout(run, shown === null ? 0 : pause);
      onChange();
    },
    get state() {
      const isCurrent = shown !== null && shown.key === wanted?.key;
      return {
        result: shown?.result ?? null,
        card: shown?.card ?? null,
        isCurrent,
        isBusy: wanted !== null && !isCurrent && problem === null,
        problem,
      };
    },
    /** Nach einem Fehler nochmals versuchen. */
    retry() {
      if (problem === null) return;
      problem = null;
      onChange();
      run();
    },
    stop: drop,
  };
}

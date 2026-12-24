// Rechnet die Nachbarwerte des geöffneten Reglers im Voraus, solange das Modell nichts anderes zu tun hat. Beim Ziehen steht das Ergebnis dann schon bereit,
// und die Linie folgt ohne Warten. Es ist immer ein ganzer Lauf des Modells mit genau einer Einstellung. Geschätzt oder gemittelt wird nie.
//
// Zuerst kommen die Stellungen gleich daneben, dann jede achte über den ganzen Regler, dann die dazwischen. Was noch fehlt, überbrückt beim Ziehen die letzte
// fertige Stellung auf dem Weg dorthin, bis das Modell die genaue gerechnet hat. Ein solches Zwischenbild gilt nie als fertig.

import { pointsOf, settingOfPoints, settingOfStages, stagesOf, startFlag } from "../../einstellung.js";

const MOST = 60; // so viele Stellungen eines Reglers liegen höchstens bereit
const BUDGET = 9000; // so viele Millisekunden rechnet das Modell höchstens dafür. Auf einem langsamen Gerät sind es darum weniger Stellungen
const PAUSE = 300; // wer Karten nur durchblättert, löst nichts aus
const BESIDE = 2; // so viele Stellungen auf jeder Seite kommen zuerst

/**
 * Was die Karte schreibt, wenn jemand den Regler auf diesen Wert zieht. Bei mehreren Stufen oder Punkten zieht er am letzten. Trifft es nicht zu, findet
 * niemand das Ergebnis, und das Modell rechnet wie sonst.
 * @param {object} levers aus loadLevers() @param {unknown} setting was jetzt eingestellt ist, oder undefined
 */
export function settingAt({ annahmen, runs }, id, setting, value) {
  const { slider } = annahmen.parameters[id];
  if (slider.reform) {
    const { first_projection_year: first, reform_start: start } = runs.model;
    const stages = setting === undefined ? [{ value, start, per_year: null }] : stagesOf(setting, first);
    return settingOfStages([...stages.slice(0, -1), { ...stages.at(-1), value }], first);
  }
  if (!slider.support_year) return value;
  const points = pointsOf(setting, slider.support_year);
  const last = points.at(-1) ?? { year: slider.support_year };
  return settingOfPoints([...points.slice(0, -1), { ...last, level: value }], slider.support_year, startFlag(setting));
}

/** Die Stellungen, die bereitliegen sollen, und ihr Abstand. Bei einem groben Regler sind es alle. */
export function positionsOf({ min, max, step }) {
  const count = Math.round((max - min) / step);
  const every = Math.ceil(count / MOST);
  const values = Array.from({ length: Math.floor(count / every) + 1 }, (_, index) => Number((min + index * every * step).toPrecision(12)));
  return { values, gap: every * step };
}

/**
 * @param {{ levers: object, now: () => { scenario: string, values: object }, together: (id: string) => string[], levelOf: (id: string) => number,
 *   isFree: () => boolean, onWork?: (isWorking: boolean) => void }} setup now: was eingestellt ist. together: Regler, die sich mit diesem bewegen. levelOf: wo
 *   er steht. isFree: Niemand wartet gerade auf eine andere Antwort. onWork: Das Modell rechnet jetzt im Voraus, oder es ist damit fertig
 */
export function createAhead({ levers, now, together, levelOf, isFree, onWork = () => {} }) {
  const results = new Map(); // Einstellung als Text -> { value, result }. result ist null, wenn das Modell damit nicht rechnen kann
  let kernel = null;
  let lever = null;
  let positions = { values: [], gap: 0 };
  let around = null; // der Regler und alles, was sonst noch eingestellt ist. Ändert sich das, gelten die Ergebnisse nicht mehr
  let spent = 0;
  let place = null; // wo der Regler zuletzt stand
  let direction = 0;
  let timer = null;
  let isRunning = false;

  function at(value) {
    const { scenario, values } = now();
    const next = { ...values };
    for (const id of together(lever)) next[id] = settingAt(levers, id, values[id], value);
    return { value, scenario, values: next, key: levers.idOf({ scenario, values: next }) };
  }
  function surroundings() {
    const { scenario, values } = now();
    const mine = together(lever);
    const others = Object.fromEntries(Object.entries(values).filter(([id]) => !mine.includes(id)));
    const shape = mine.map((id) => settingAt(levers, id, values[id], 0)); // zum Beispiel ab welchem Jahr
    return JSON.stringify([mine, shape, levers.idOf({ scenario, values: others })]);
  }

  /** Die nächste Stellung ohne Ergebnis, zuerst dorthin, wohin sich der Regler bewegt. */
  function next() {
    const rank = (value) => {
      const steps = Math.round((value - place) / positions.gap);
      const tier = Math.abs(steps) <= BESIDE ? 0 : steps % 8 === 0 ? 1 : steps % 4 === 0 ? 2 : steps % 2 === 0 ? 3 : 4;
      return tier * 1000 + (steps * direction < 0 ? 500 : 0) + Math.abs(steps);
    };
    for (const value of positions.values.toSorted((a, b) => rank(a) - rank(b))) {
      const wanted = at(value);
      if (!results.has(wanted.key)) return wanted;
    }
    return null;
  }

  async function run() {
    if (isRunning) return;
    isRunning = true;
    let isTold = false;
    while (kernel !== null && lever !== null && spent < BUDGET && isFree()) {
      const wanted = next();
      if (wanted === null) break;
      if (!isTold) onWork(true);
      isTold = true;
      const asked = around;
      const start = performance.now();
      const answer = await kernel.ahead(wanted.scenario, wanted.values);
      if (answer.superseded) kernel = null; // abgestürzt. use() bringt den nächsten
      if (asked !== around || kernel === null) continue;
      spent += performance.now() - start;
      results.set(wanted.key, { value: wanted.value, result: answer.ok ? answer.result : null });
    }
    isRunning = false;
    if (isTold) onWork(false);
  }

  /** Der Regler steht woanders, etwas anderes ist verstellt, oder das Modell ist wieder frei. */
  function wake() {
    if (lever === null) return;
    const today = surroundings();
    if (today !== around) {
      around = today;
      spent = 0;
      results.clear();
      place = null;
    }
    const value = levelOf(lever);
    direction = place === null ? 0 : Math.sign(value - place) || direction;
    place = value;
    if (timer === null) run();
  }
  return {
    /** Dieser Regler ist offen. @param {string | null} id */
    look(id) {
      const slider = levers.annahmen.parameters[id]?.slider;
      if (id === lever) return;
      lever = slider?.step ? id : null;
      if (lever === null) return;
      positions = positionsOf(slider);
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        wake();
      }, PAUSE);
    },
    wake,
    /** @returns {object | null} das Ergebnis zu genau dieser Einstellung, falls es schon da ist */
    get: (key) => results.get(key)?.result ?? null,
    /**
     * Die fertige Stellung, die dem Regler auf dem Weg dorthin am nächsten kommt, als Zwischenbild. Nie eine, an der er noch gar nicht vorbei ist.
     * @param {number} from wo die Linie gerade steht @returns {{ id: string, result: object, level: number } | null}
     */
    near(from) {
      let best = null;
      for (const [id, { value, result }] of results) {
        const isOnTheWay = value !== from && (value - from) * (value - place) <= 0;
        if (result !== null && isOnTheWay && (best === null || Math.abs(value - place) < Math.abs(best.level - place)))
          best = { id, result, level: value };
      }
      return best;
    },
    use(given) {
      kernel = given;
      wake();
    },
    stop() {
      lever = null;
      clearTimeout(timer);
      results.clear();
    },
  };
}

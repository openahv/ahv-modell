// Rechnet die Nachbarwerte des geöffneten Reglers im Voraus, solange das Modell nichts anderes zu tun hat. Beim Ziehen steht das Ergebnis dann schon bereit,
// und die Linie folgt ohne Warten. Es ist immer ein ganzer Lauf des Modells mit genau einer Einstellung. Geschätzt oder gemittelt wird nie.
//
// Zuerst kommen die Stellungen gleich daneben, dann jede achte über den ganzen Regler, dann die dazwischen. Was noch fehlt, überbrückt beim Ziehen die letzte
// fertige Stellung auf dem Weg dorthin, bis das Modell die genaue gerechnet hat. Ein solches Zwischenbild gilt nie als fertig.
//
// Fehlen beim Ziehen Stellungen, zielt der nächste Lauf dorthin, wo der Regler steht, wenn der Lauf fertig ist. Rechnete er die Stelle, an der die Hand beim
// Start war, käme die Linie immer einen Lauf zu spät.

import { scenarioNumber } from "../../beschreibung.js";
import { pointsOf, settingOfPoints, settingOfStages, stagesOf, startFlag } from "../../einstellung.js";

const MOST = 60; // so viele Stellungen eines Reglers liegen höchstens bereit
const BUDGET = 9000; // so viele Millisekunden rechnet das Modell höchstens dafür. Auf einem langsamen Gerät sind es darum weniger Stellungen
const PAUSE = 100; // wer Karten nur durchblättert, löst nichts aus
const BESIDE = 2; // so viele Stellungen auf jeder Seite kommen zuerst
const TRAIL = 250; // aus so vielen Millisekunden liest sich ab, wie schnell sich der Regler bewegt
const STILL = 1.2; // kommt der nächste Schritt etwas später als die letzten, steht die Hand wohl still
const FRAME = 16; // schneller aufeinander folgen zwei Schritte nicht, der Browser zeichnet sechzigmal in der Sekunde

/**
 * Was die Karte schreibt, wenn jemand den Regler auf diesen Wert zieht. Bei mehreren Stufen oder Punkten zieht er am letzten. Auf dem amtlichen Wert schreibt
 * sie nichts, dann ist es null. Trifft etwas davon nicht zu, findet niemand das Ergebnis, und das Modell rechnet wie sonst.
 * @param {object} levers aus loadLevers() @param {unknown} setting was jetzt eingestellt ist, oder undefined
 * @param {{ stage: { value: number, start: number, per_year: number | null }, official: number | null }} known stage: ab wann und wie schnell es gilt, wenn
 *   noch nichts eingestellt ist. official: der amtliche Wert
 */
export function settingAt({ annahmen, runs }, id, setting, value, { stage, official }) {
  const { reform: isLaw, support_year: year } = annahmen.parameters[id].slider;
  if (isLaw) {
    const { first_projection_year: first } = runs.model;
    const stages = setting === undefined ? [stage] : stagesOf(setting, first);
    if (stages.length === 1 && value === official) return null;
    return settingOfStages([...stages.slice(0, -1), { ...stages.at(-1), value }], first);
  }
  if (!year) return value === official ? null : value;
  const points = pointsOf(setting, year);
  const last = points.at(-1) ?? { year };
  const isQuiet = points.length <= 1 && last.year === year && value === official;
  return settingOfPoints(isQuiet ? [] : [...points.slice(0, -1), { ...last, level: value }], year, startFlag(setting));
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
 *   isFree: () => boolean, isMoving?: () => boolean, onWork?: (isWorking: boolean) => void, onResult?: () => void }} setup now: was eingestellt ist.
 *   together: Regler, die sich mit diesem bewegen. levelOf: wo er steht. isFree: Niemand wartet gerade auf eine andere Antwort. isMoving: Jemand zieht gerade.
 *   onWork: Das Modell rechnet jetzt im Voraus, oder es ist damit fertig. onResult: Eine Stellung mehr liegt bereit. resultNow: das Ergebnis zu genau dem,
 *   was dasteht, oder null
 */
export function createAhead({
  levers,
  now,
  together,
  levelOf,
  isFree,
  isMoving = () => false,
  onWork = () => {},
  onResult = () => {},
  resultNow = () => null,
}) {
  const results = new Map(); // Einstellung als Text -> { value, result }. result ist null, wenn das Modell damit nicht rechnen kann
  let kernel = null;
  let lever = null;
  let positions = { values: [], gap: 0 };
  let around = null; // der Regler und alles, was sonst noch eingestellt ist. Ändert sich das, gelten die Ergebnisse nicht mehr
  let spent = 0;
  let place = null; // wo der Regler zuletzt stand
  let direction = 0;
  let trail = []; // die letzten Schritte beim Ziehen
  let pace = TRAIL; // wie lange ein Lauf ungefähr dauert, gemessen an den letzten
  let isSteady = false; // beim letzten Schritt hat sich nur dieser Regler bewegt
  const stages = new Map(); // Regler -> seine einzige Stufe. Zieht jemand über den amtlichen Wert, ist kurz nichts eingestellt, und die Karte weiss sie noch
  let timer = null;
  let isRunning = false;

  function written(value, official) {
    const stage = stages.get(lever) ?? { value, start: levers.runs.model.reform_start, per_year: null };
    return settingAt(levers, lever, now().values[lever], value, { stage, official });
  }
  function at(value) {
    const { scenario, values } = now();
    const next = { ...values };
    const setting = written(value, scenarioNumber(levers.annahmen, lever, scenario));
    for (const id of together(lever)) {
      if (setting === null) delete next[id];
      else next[id] = setting;
    }
    return { value, scenario, values: next, key: levers.idOf({ scenario, values: next }) };
  }
  function surroundings() {
    const { scenario, values } = now();
    const mine = together(lever);
    const others = Object.fromEntries(Object.entries(values).filter(([id]) => !mine.includes(id)));
    const shape = written(0, null); // zum Beispiel ab welchem Jahr
    return JSON.stringify([mine, shape, levers.idOf({ scenario, values: others })]);
  }
  /** Merkt sich dasselbe wie die Karte beim Schreiben (writeStages in prognose.js). */
  function remember() {
    const setting = levers.annahmen.parameters[lever].slider.reform ? now().values[lever] : undefined;
    const [only, ...more] = stagesOf(setting, levers.runs.model.first_projection_year);
    if (only && more.length === 0) stages.set(lever, only);
  }

  /** Wo der Regler steht, wenn ein Lauf, der jetzt beginnt, fertig ist. Hält ihn die Hand still, ist das dort, wo er schon steht. */
  function aim() {
    const time = performance.now();
    const steps = trail.filter((one) => time - one.time < TRAIL);
    if (steps.length < 2) return place;
    const [from, last] = [steps[0], steps.at(-1)];
    const taken = Math.max(last.time - from.time, FRAME);
    if (time - last.time > (STILL * taken) / (steps.length - 1)) return place;
    const { min, max, step } = levers.annahmen.parameters[lever].slider;
    const target = Math.min(max, Math.max(min, place + ((place - from.value) / taken) * (time - last.time + pace)));
    return Number((min + Math.round((target - min) / step) * step).toPrecision(12));
  }

  /** Die nächste Stellung ohne Ergebnis, zuerst dorthin, wohin sich der Regler bewegt. */
  function next() {
    const rank = (value) => {
      const steps = Math.round((value - place) / positions.gap);
      const tier = Math.abs(steps) <= BESIDE ? 0 : steps % 8 === 0 ? 1 : steps % 4 === 0 ? 2 : steps % 2 === 0 ? 3 : 4;
      return tier * 1000 + (steps * direction < 0 ? 500 : 0) + Math.abs(steps);
    };
    const wishes = positions.values.toSorted((a, b) => rank(a) - rank(b));
    if (isMoving()) wishes.unshift(aim());
    if (isMoving()) wishes.push(place); // bei einem feinen Regler liegt genau diese Stellung vielleicht noch nicht bereit
    for (const value of wishes) {
      const wanted = at(value);
      const isPlain = Object.keys(wanted.values).length === 0; // die Zahlen des Szenarios liegen schon auf der Seite
      if (!isPlain && !results.has(wanted.key)) return wanted;
    }
    return null;
  }

  /** Darf der nächste Lauf beginnen? Zieht jemand etwas anderes als diesen Regler, wäre er beim nächsten Schritt schon veraltet. */
  const isWanted = () => kernel !== null && lever !== null && timer === null && isFree() && (isMoving() ? isSteady : spent < BUDGET);

  async function run() {
    if (isRunning) return;
    isRunning = true;
    let isTold = false;
    while (isWanted()) {
      const wanted = next();
      if (wanted === null) break;
      if (!isTold) onWork(true);
      isTold = true;
      const asked = around;
      const start = performance.now();
      const answer = await kernel.ahead(wanted.scenario, wanted.values);
      if (answer.superseded) kernel = null; // abgestürzt. use() bringt den nächsten
      if (asked !== around || kernel === null) continue;
      const taken = performance.now() - start;
      pace += (taken - pace) / 2;
      if (!isMoving()) spent += taken;
      results.set(wanted.key, { value: wanted.value, result: answer.ok ? answer.result : null });
      onResult();
    }
    isRunning = false;
    if (isTold) onWork(false);
  }

  /** Ist etwas anderes offen oder eingestellt als vorher, gilt nicht mehr, was bereitliegt. @returns {boolean} ob es noch gilt */
  function refresh() {
    const today = surroundings();
    if (today === around) return true;
    around = today;
    spent = 0;
    results.clear();
    place = null;
    trail = [];
    return false;
  }

  /** Der Regler steht woanders, etwas anderes ist verstellt, oder das Modell ist wieder frei. @param {boolean} [isMove] Eben hat jemand gezogen */
  function wake(isMove = false) {
    if (lever === null) return;
    if (isMove) remember();
    const isSame = refresh();
    if (isMove) isSteady = isSame;
    else if (!isMoving()) isSteady = true;
    const value = levelOf(lever);
    direction = place === null ? 0 : Math.sign(value - place) || direction;
    place = value;
    if (isMove) trail = [...trail.slice(1 - MOST), { value, time: performance.now() }];
    const here = at(place);
    const result = resultNow();
    if (result !== null && here.key === levers.idOf(now())) results.set(here.key, { value, result });
    run();
  }
  return {
    /** Dieser Regler ist offen. @param {string | null} id */
    look(id) {
      const slider = levers.annahmen.parameters[id]?.slider;
      if (id === lever) return;
      lever = slider?.step ? id : null;
      if (lever === null) return;
      positions = positionsOf(slider);
      refresh();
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
     * Kümmert sich dieser Teil beim Ziehen selbst um die nächste Stellung? Nur, wenn sich allein dieser Regler bewegt und die Karte genau das schreibt, was er
     * voraussagt. Sonst rechnet das Modell die jetzige Einstellung, wie im Rechner.
     * @param {string} key die jetzige Einstellung als Text
     */
    leads: (key) => kernel !== null && lever !== null && timer === null && isSteady && at(place).key === key,
    /**
     * Die fertige Stellung, die dem Regler auf dem Weg dorthin am nächsten kommt, als Zwischenbild. Nie eine, an der er noch gar nicht vorbei ist.
     * @param {number} from wo die Linie gerade steht @returns {{ id: string, result: object, level: number } | null}
     */
    near(from) {
      let best = null;
      for (const [id, { value, result }] of lever === null ? [] : results) {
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

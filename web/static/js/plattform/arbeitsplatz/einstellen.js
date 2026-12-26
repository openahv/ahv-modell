// Die Einstellung eines offenen Vorschlags: welche Regler verstellt sind und was das Modell dazu sagt. Diese Datei kennt keinen Bildschirm.
//
// Beim Ziehen rechnet das Modell mit, so schnell es kann. In den Vorschlag kommt der neue Wert erst beim Loslassen. Darum ist ein Zug am Regler ein einziger
// Schritt zum Zurücknehmen. Kommt eine Einstellung von anderswo, zum Beispiel mit «Zurück» oder vom anderen Gerät, übernimmt sie follow().
//
// Welche Antwort des Modells noch gilt, entscheidet ../../lauf.js, dieselbe Regel wie im öffentlichen Rechner.

import { scenarioNumber, settingGroups } from "../../beschreibung.js";
import { hasValue, isAssumption, settingId, settingNumber, unfitting } from "../../einstellung.js";
import { createRuns } from "../../lauf.js";
import { setSettings } from "./bearbeiten.js";
import { createAhead } from "./voraus.js";

const SOON = 120; // Millisekunden nach einer fertigen Änderung, bis der volle Lauf beginnt
const CALM = 400; // danach rechnet das Modell jeden Regler für sich allein
export const FUND = "fund_ratio";

/**
 * @param {{ draft: object, levers: Awaited<ReturnType<import("./hebel.js").loadLevers>>, model: object, isWritable: () => boolean, onDraw: (what: "zug" |
 *   "lauf" | "neu" | "wirkung") => void, onMove?: (isMoving: boolean) => void }} setup
 *   onDraw: «zug», ein Regler bewegt sich. «lauf», das Modell hat geantwortet. «neu», die Einstellung ist eine andere. «wirkung», die Wirkung je Regler ist da
 *   onMove: Solange jemand zieht oder das Modell dafür vorausrechnet, soll nichts anderes den Rechner besetzen
 */
export function openSetting({ draft, levers, model, isWritable, onDraw, onMove = () => {} }) {
  const { annahmen, regler } = levers;
  const state = {
    scenario: "base",
    values: {},
    result: null, // die Antwort des Modells, null ohne eigene Einstellung
    column: FUND,
    effects: null,
    effectsFailed: false,
    effectReal: true,
  };
  let kernel = null;
  let shown = null; // zu welcher Einstellung das Ergebnis gehört
  let problem = null; // warum das Modell die letzte Einstellung nicht rechnen konnte
  let lastKey = "regler"; // damit mehrere Schritte am selben Regler ein einziger zum Zurücknehmen sind
  let timer = null;
  let effectsTimer = null;
  let token = 0; // die Nummer der letzten Wirkung, eine ältere zählt nicht mehr
  let moves = 0; // die Schritte beim Ziehen, der Reihe nach
  let followed = 0; // der letzte Schritt, zu dem etwas auf dem Bildschirm steht. Eine spätere Antwort zu einem früheren zählt nicht mehr
  let asked = 0; // Läufe, auf die gerade jemand wartet
  let isAhead = false; // das Modell rechnet gerade im Voraus
  let isBusy = false; // was onMove zuletzt hörte
  let isShown = true;
  let opened = null; // der offene Regler
  let level = null; // zu welcher Stellung dieses Reglers die Linie gehört, die gerade dasteht
  let isClosed = false;
  const split = new Set(); // Paare, die getrennt sind, auch wenn beide gerade denselben Wert haben

  const idNow = () => levers.idOf(state);
  const isPlain = () => Object.keys(state.values).length === 0;
  /** Gehört das Ergebnis zu genau dem, was dasteht? Ohne eigene Einstellung gelten die Zahlen des Szenarios immer. */
  const isCurrent = () => isPlain() || (state.result !== null && shown === idNow());
  const runs = createRuns({
    core: () => kernel,
    now: () => ({ scenario: state.scenario, values: state.values, need: false }),
    idOf: (scenario, values) => levers.idOf({ scenario, values }),
  });

  // ---- Zwei Regler, ein Zug (W-12) ------------------------------------------------------------------------------------------------------------

  const sameValue = (a, b) => settingId("", { wert: state.values[a] ?? null }) === settingId("", { wert: state.values[b] ?? null });
  // Waren die zwei einmal verschieden, bleiben sie getrennt. Sonst spränge die Karte weg, sobald sich beide beim Ziehen im selben Wert treffen.
  const isCoupled = (id) => {
    const pair = levers.pairOf(id);
    if (pair === null) return false;
    if (!sameValue(pair.lead, pair.partner)) split.add(pair.lead);
    return !split.has(pair.lead);
  };
  const together = (id) => (isCoupled(id) ? [id, levers.partnerOf(id)] : [id]);

  const levelOf = (id) => (hasValue(state.values[id]) ? settingNumber(state.values[id]) : scenarioNumber(annahmen, id, state.scenario));
  const levelNow = () => (opened === null ? null : levelOf(opened));
  const ahead = createAhead({
    levers,
    now: () => state,
    together,
    levelOf,
    isFree: () => asked === 0,
    isMoving: runs.moving,
    onWork(isWorking) {
      isAhead = isWorking;
      tellMove();
    },
    onResult() {
      if (isCurrent()) return;
      if (runs.moving() || ahead.get(idNow())) showReady(); // nach dem Loslassen nur noch, was genau dazugehört
    },
    resultNow: () => (isCurrent() ? state.result : null),
  });
  const tellMove = () => {
    if (isClosed) return;
    const next = runs.moving() || isAhead;
    if (next !== isBusy) onMove(next);
    isBusy = next;
  };
  /** Wer auf eine Antwort wartet, geht vor. Danach rechnet das Modell wieder im Voraus. */
  async function first(run) {
    asked += 1;
    try {
      return await run();
    } finally {
      asked -= 1;
      ahead.wake();
    }
  }

  // ---- Verstellen ------------------------------------------------------------------------------------------------------------------------------

  /** Ist nichts mehr verstellt, gelten die Zahlen des Szenarios. Das letzte Ergebnis gehört dann zu nichts mehr, was dasteht. */
  function forget() {
    if (isPlain()) state.result = null;
  }
  function put(id, setting) {
    if (setting === null || setting === undefined) delete state.values[id];
    else state.values[id] = structuredClone(setting);
  }

  /** @param {boolean} [live] Der Regler ist noch in Bewegung, settle() macht nachher fertig */
  function change(id, setting, live = false) {
    if (!isWritable()) {
      onDraw("neu"); // der Griff springt zurück
      return;
    }
    const ids = together(id);
    for (const one of ids) put(one, setting);
    forget();
    lastKey = `regler:${levers.pairOf(id)?.lead ?? id}`;
    problem = null;
    if (live) {
      runs.move();
      tellMove();
      clearTimeout(timer);
      dropEffects();
      onDraw("zug");
      ahead.wake(true);
      follow();
    } else done(SOON);
  }

  /** Eine fertige Änderung: in den Vorschlag schreiben und nachrechnen. */
  function done(delay = 0) {
    runs.rest();
    tellMove();
    dropEffects();
    commit();
    onDraw("neu");
    later(delay);
  }
  function commit() {
    const { scenario, values } = state;
    draft.change(({ draft: content }) => setSettings(content, { scenario, values, model }, levers), { key: lastKey });
  }
  /** Der Regler steht still. Ein Zug, der wieder am Anfang endet, meldet sich beim Browser nicht, darum ruft die Seite das nach jedem Loslassen auf. */
  function settle() {
    if (runs.moving()) done();
  }

  function setScenario(scenario) {
    if (scenario === state.scenario || !isWritable()) return;
    for (const id of unfitting(annahmen, scenario, state.values)) delete state.values[id];
    state.scenario = scenario;
    state.result = null;
    lastKey = "szenario";
    done();
  }

  /** Alle unsicheren Annahmen auf einmal. Die Regler bleiben, wie sie sind. */
  function setAssumptions(values) {
    if (!isWritable()) return;
    for (const id of Object.keys(state.values)) if (isAssumption(id)) delete state.values[id];
    Object.assign(state.values, values);
    forget();
    lastKey = "annahmen";
    done();
  }

  // ---- Rechnen ---------------------------------------------------------------------------------------------------------------------------------

  function later(delay) {
    clearTimeout(timer);
    timer = setTimeout(calculate, delay);
  }

  // Während des Ziehens: nur der Lauf selbst, oder was schon im Voraus gerechnet ist. Kommt eine Antwort zu spät, zählt sie nicht mehr.
  function show(move, { result, id, level: at }) {
    if (isClosed || move < followed) return;
    followed = move;
    state.result = result;
    shown = id;
    level = at;
    onDraw("lauf");
  }
  /** Zeigt, was zur jetzigen Stellung bereitliegt, oder die fertige Stellung kurz davor. @returns {boolean} ob es genau die jetzige ist */
  function showReady() {
    const id = idNow();
    const known = isPlain() ? null : ahead.get(id);
    if (isPlain() || known) {
      show(moves, { result: known, id, level: levelNow() });
      return true;
    }
    const near = ahead.near(level);
    if (near) show(moves, near);
    return false;
  }
  async function follow() {
    if (kernel === null) return;
    moves += 1;
    const [move, here] = [moves, levelNow()];
    if (showReady() || ahead.leads(idNow())) return; // was noch fehlt, ist schon unterwegs, und onResult zeigt es
    const answer = await first(runs.live);
    if (answer !== null) show(move, { ...answer, level: here });
  }

  async function calculate() {
    if (kernel === null || isClosed) return;
    if (isPlain()) {
      runs.clear(); // die Zahlen des Szenarios liegen schon auf der Seite
      state.result = null;
      shown = idNow();
      onDraw("lauf");
      return;
    }
    const answer = await first(runs.full);
    if (answer === null || isClosed) return; // inzwischen steht etwas anderes da, dessen Lauf folgt
    if (answer.ok) state.result = answer.result;
    else if (!back(answer)) return onDraw("neu");
    shown = idNow();
    level = levelNow();
    onDraw(answer.ok ? "lauf" : "neu");
    effectsTimer = setTimeout(effects, CALM, token);
  }

  // Das Modell kann nicht mit allem rechnen. Dann gilt wieder die letzte Einstellung, mit der es ging, samt ihrem Szenario, und die Seite sagt, was nicht geht.
  // Gab es seit dem Öffnen noch keine, bleibt der Vorschlag, wie er ist. Nur Zahlen gibt es dann nicht.
  function back(answer) {
    const last = runs.lastValid();
    const isRestored = last.count > 0;
    problem = { ...answer, isRestored };
    if (isRestored) Object.assign(state, { scenario: last.scenario, values: { ...last.values }, result: last.result });
    else state.result = null;
    if (isRestored) commit();
    return isRestored;
  }

  // ---- Was jeder Regler allein bewirkt (Entscheid L-3.5) -------------------------------------------------------------------------------------------

  function dropEffects() {
    token += 1;
    clearTimeout(effectsTimer);
    state.effects = null;
    state.effectsFailed = false;
  }
  async function effects(mine) {
    const groups = settingGroups(annahmen, regler.settings, state.values);
    for (const lead of Object.keys(groups)) {
      const partner = levers.partnerOf(lead);
      if (levers.pairOf(lead)?.lead !== lead || !isCoupled(lead) || !groups[partner]) continue;
      groups[lead].push(...groups[partner]); // ein gekoppeltes Paar ist eine einzige Karte
      delete groups[partner];
    }
    const request = { based_on: state.scenario, values: { ...state.values }, groups, quantity: state.column };
    let answer = null;
    for (let step = 0, steps = 1; step < steps; step += 1) {
      answer = await kernel.wirkung({ ...request, step }); // ein Lauf je Schritt, dazwischen bleibt der Rechner frei
      if (mine !== token || isClosed) return;
      if (!answer.ok) break;
      ({ steps } = answer);
    }
    if (answer.ok) answer = await kernel.wirkung(request);
    if (mine !== token || isClosed) return;
    state.effects = answer.ok ? answer.effects : null;
    state.effectsFailed = !answer.ok;
    onDraw("wirkung");
  }

  // ---- Von aussen --------------------------------------------------------------------------------------------------------------------------------

  /** Der Vorschlag hat sich geändert. Steht darin eine andere Einstellung, gilt sie. Wer gerade zieht, behält seinen Regler. */
  function sync() {
    const { settings } = draft.content;
    if (runs.moving() || levers.idOf(settings) === idNow()) return;
    state.scenario = settings.scenario;
    state.values = structuredClone(settings.values);
    state.result = null;
    problem = null;
    dropEffects();
    onDraw("neu");
    later(0);
  }

  state.scenario = draft.content.settings.scenario;
  state.values = structuredClone(draft.content.settings.values);
  return {
    state,
    change,
    settle,
    setScenario,
    setAssumptions,
    sync,
    isCoupled,
    /** Trennt ein Paar oder verbindet es wieder. Beim Verbinden gilt der Wert des ersten. */
    couple(id, isOn) {
      const { lead, partner } = levers.pairOf(id);
      if (isOn && !sameValue(lead, partner)) change(partner, state.values[lead] ?? null);
      if (isOn) split.delete(lead);
      else split.add(lead);
      onDraw("neu");
    },
    get isCurrent() {
      return isCurrent();
    },
    get isMoving() {
      return runs.moving();
    },
    get problem() {
      return problem;
    },
    /** Der Lauf, der gerade zu zeigen ist, und derselbe ohne eigene Einstellung. */
    get run() {
      return state.result ?? levers.runs.runs[state.scenario];
    },
    get plain() {
      return levers.runs.runs[state.scenario];
    },
    isPlain,
    /** Ab jetzt antwortet das Modell. */
    use(given) {
      kernel = given;
      later(0);
      ahead.use(given);
    },
    /** Dieser Regler ist offen. Seine Nachbarwerte rechnet das Modell im Voraus. @param {string | null} id */
    look(id) {
      if (id !== opened) level = id === null ? null : levelOf(id);
      opened = id;
      ahead.look(isShown ? id : null);
    },
    /** Steht die Arbeitsfläche gerade da? In einer anderen Ansicht zieht niemand an einem Regler. */
    show(isOn) {
      isShown = isOn;
      ahead.look(isOn ? opened : null);
    },
    get kernel() {
      return kernel;
    },
    stop() {
      isClosed = true;
      ahead.stop();
      token += 1;
      clearTimeout(timer);
      clearTimeout(effectsTimer);
    },
  };
}

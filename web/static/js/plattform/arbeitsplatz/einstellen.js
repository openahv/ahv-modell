// Die Einstellung eines offenen Vorschlags: welche Regler verstellt sind und was das Modell dazu sagt. Diese Datei kennt keinen Bildschirm.
//
// Beim Ziehen rechnet das Modell mit, so schnell es kann. In den Vorschlag kommt der neue Wert erst beim Loslassen. Darum ist ein Zug am Regler ein einziger
// Schritt zum Zurücknehmen. Kommt eine Einstellung von anderswo, zum Beispiel mit «Zurück» oder vom anderen Gerät, übernimmt sie follow().
//
// Welche Antwort des Modells noch gilt, entscheidet ../../lauf.js, dieselbe Regel wie im öffentlichen Rechner.

import { settingGroups } from "../../beschreibung.js";
import { isAssumption, settingId, unfitting } from "../../einstellung.js";
import { createRuns } from "../../lauf.js";
import { setSettings } from "./bearbeiten.js";

const SOON = 120; // Millisekunden nach einer fertigen Änderung, bis der volle Lauf beginnt
const CALM = 400; // danach rechnet das Modell jeden Regler für sich allein
export const FUND = "fund_ratio";

/**
 * @param {{ draft: object, levers: Awaited<ReturnType<import("./hebel.js").loadLevers>>, model: object, isWritable: () => boolean, onDraw: (what: "zug" |
 *   "lauf" | "neu" | "wirkung") => void, onMove?: (isMoving: boolean) => void }} setup
 *   onDraw: «zug», ein Regler bewegt sich. «lauf», das Modell hat geantwortet. «neu», die Einstellung ist eine andere. «wirkung», die Wirkung je Regler ist da
 *   onMove: solange jemand zieht, soll nichts anderes den Rechner besetzen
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
  let isClosed = false;
  const split = new Set(); // Paare, die die Person getrennt hat, obwohl beide denselben Wert haben

  const idNow = () => levers.idOf(state);
  const isPlain = () => Object.keys(state.values).length === 0;
  const runs = createRuns({
    core: () => kernel,
    now: () => ({ scenario: state.scenario, values: state.values, need: false }),
    idOf: (scenario, values) => levers.idOf({ scenario, values }),
  });

  // ---- Zwei Regler, ein Zug (W-12) ------------------------------------------------------------------------------------------------------------

  const sameValue = (a, b) => settingId("", { wert: state.values[a] ?? null }) === settingId("", { wert: state.values[b] ?? null });
  const isCoupled = (id) => {
    const pair = levers.pairOf(id);
    return pair !== null && !split.has(pair.lead) && sameValue(pair.lead, pair.partner);
  };
  const together = (id) => (isCoupled(id) ? [id, levers.partnerOf(id)] : [id]);

  // ---- Verstellen ------------------------------------------------------------------------------------------------------------------------------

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
    lastKey = `regler:${levers.pairOf(id)?.lead ?? id}`;
    problem = null;
    if (live) {
      if (!runs.moving()) onMove(true);
      runs.move();
      clearTimeout(timer);
      dropEffects();
      onDraw("zug");
      follow();
    } else done(SOON);
  }

  /** Eine fertige Änderung: in den Vorschlag schreiben und nachrechnen. */
  function done(delay = 0) {
    runs.rest();
    onMove(false);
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
    lastKey = "annahmen";
    done();
  }

  // ---- Rechnen ---------------------------------------------------------------------------------------------------------------------------------

  function later(delay) {
    clearTimeout(timer);
    timer = setTimeout(calculate, delay);
  }

  // Während des Ziehens: nur der Lauf selbst. Kommt eine Antwort zu spät, zählt sie nicht mehr.
  async function follow() {
    if (kernel === null) return;
    const answer = isPlain() ? { result: null, id: idNow() } : await runs.live();
    if (answer === null || isClosed) return;
    state.result = answer.result;
    shown = answer.id;
    onDraw("lauf");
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
    const answer = await runs.full();
    if (answer === null || isClosed) return; // inzwischen steht etwas anderes da, dessen Lauf folgt
    if (answer.ok) state.result = answer.result;
    else back(answer);
    shown = idNow();
    onDraw(answer.ok ? "lauf" : "neu");
    effectsTimer = setTimeout(effects, CALM, token);
  }

  // Das Modell kann nicht mit allem rechnen. Dann gilt wieder die letzte Einstellung, mit der es ging, und die Seite sagt, was nicht geht.
  function back(answer) {
    const last = runs.lastValid();
    const isSame = last.scenario === state.scenario;
    state.values = isSame ? { ...last.values } : {};
    state.result = isSame ? last.result : null;
    commit();
    problem = answer;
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
      if (isOn) {
        split.delete(lead);
        if (sameValue(lead, partner)) onDraw("neu");
        else change(partner, state.values[lead] ?? null);
      } else {
        split.add(lead);
        onDraw("neu");
      }
    },
    /** Gehört das Ergebnis zu genau dem, was dasteht? Ohne eigene Einstellung gelten die Zahlen des Szenarios immer. */
    get isCurrent() {
      return isPlain() || (state.result !== null && shown === idNow());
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
    },
    get kernel() {
      return kernel;
    },
    stop() {
      isClosed = true;
      token += 1;
      clearTimeout(timer);
      clearTimeout(effectsTimer);
    },
  };
}

// Die linke Spalte des Arbeitsplatzes: oben, was in diesem Vorschlag verstellt ist, geordnet nach Massnahmen, darunter alle übrigen Regler zum Dazunehmen.
//
// Eine Karte ist dieselbe wie im öffentlichen Rechner (../../karten.js), mit demselben Verlauf und denselben Punkten und Stufen zum Ziehen. Hier kommt nur dazu,
// wohin sie gehört, ihre Notizen und bei einem Paar die Verbindung (W-12). Offen ist immer höchstens eine Karte. Sie ist die Auswahl, der auch die anderen zwei
// Spalten folgen.

import { officialText, scenarioNumber } from "../../beschreibung.js";
import { createCards } from "../../karten.js";
import { t as say, texts } from "../../kern.js";
import { fold, matches } from "../../suchlogik.js";
import { assumptionBehind, createUncertain, switchedOn } from "../../unsicher.js";
import { SHORT_RANGE, currentRange } from "../../zeitraum.js";
import { tableYears } from "../../zeitreihen.js";
import { clear, el, icon } from "../bausteine.js";
import { loadData } from "../daten.js";
import { swatch } from "./teile.js";
import { steadySwitcher } from "./umschalter.js";

const NARROW = "(max-width: 40rem)";
const PHONE = "(max-width: 47.99rem)"; // hier rollt die ganze Seite und nicht diese Spalte, wie in css/plattform/flaeche.css

/** Ordnet Knoten, ohne die zu bewegen, die schon richtig stehen. Muss eine Karte doch an einen anderen Platz, behält sie den Fokus. */
function arrange(host, nodes) {
  const { activeElement } = document;
  const wanted = new Set(nodes);
  nodes.forEach((node, index) => {
    while (host.children[index] && !wanted.has(host.children[index])) host.children[index].remove();
    if (host.children[index] !== node) host.insertBefore(node, host.children[index] ?? null);
  });
  while (host.children.length > nodes.length) host.lastElementChild.remove();
  if (document.activeElement !== activeElement && host.contains(activeElement)) activeElement.focus({ preventScroll: true });
}

function write(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

/**
 * @param {HTMLElement} host
 * @param {{ t: Function, draft: object, setting: ReturnType<import("./einstellen.js").openSetting>, levers: object, notesAt: (anchor: string) => number,
 *   onNote: (anchor: string) => void, onSelect: (spot: { step: string | null, lever: string | null }) => void, onWhy: () => void }} setup notesAt: wie viele
 *   Notizen dort hängen. onSelect: eine andere Karte oder Massnahme ist gewählt. onWhy: Auf einem schmalen Bildschirm geht «Warum so?» darüber auf
 */
export function showLevers(host, { t, draft, setting, levers, notesAt, onNote, onSelect, onWhy }) {
  const { annahmen, regler, runs } = levers;
  const { state } = setting;
  const pending = new Set(); // aus der Liste geholt, aber noch nicht verstellt
  let opened = null; // die offene Karte
  let aimed = null; // der Regler, zu dem jemand wollte. Er kann auf der Karte eines anderen stehen
  let selected = { step: null, lever: null };
  let everyday = {}; // Alltagswörter: «Rentenalter» findet auch «Referenzalter»

  // Ein einfacher Schieber meldet jeden Schritt wie eine fertige Eingabe. Solange ihn jemand hält, ist es hier eine Bewegung, und die Linie geht mit.
  let isSliding = false;
  const isRange = ({ target }) => target.type === "range";
  host.addEventListener(
    "input",
    (event) => {
      isSliding = isRange(event);
    },
    true,
  );
  host.addEventListener("input", () => {
    isSliding = false;
  });
  host.addEventListener("change", (event) => isRange(event) && setting.settle());

  // ---- Karten ----------------------------------------------------------------------------------------------------------------------------------------

  const ctx = {
    annahmen,
    state,
    withoutEffect: new Set(regler.without_effect),
    settings: regler.settings,
    scenarioValue: (id) => scenarioNumber(annahmen, id, state.scenario),
    change: (id, value, live = false) => setting.change(id, value, live || isSliding),
    settle: setting.settle,
    ready: () => setting.kernel !== null,
    effects: () => state.effects,
    effectOf: (id) => state.effects?.levers.find((lever) => lever.id === id) ?? null,
    effectsPending: () => !state.effects && !state.effectsFailed,
    effectReal: () => state.effectReal,
    // Die reale Rendite eines Topfs rechnet das Modell. Bis es das getan hat, steht nichts da.
    realReturn(pot) {
      if (state.result) return state.result.pots.real_return[pot];
      const isChanged = ["nominal_return", "inflation", "cost_rate"].some((part) => `${pot}_${part}` in state.values);
      return isChanged ? null : regler.real_returns[pot];
    },
    behind: (id) => assumptionBehind(annahmen, state.values, id)?.title ?? null,
    effectYears: (since) =>
      tableYears(
        currentRange(),
        since,
        { first: runs.model.first_projection_year, standard: { von: runs.model.base_year, bis: SHORT_RANGE } },
        matchMedia(NARROW).matches ? 4 : 5,
      ),
    async paceSupport(card, perYear, value) {
      const answer = await setting.kernel.tempo(state.scenario, card, perYear, value);
      return answer.ok ? answer.support : null;
    },
  };
  const single = createCards(ctx);
  const bothNames = Object.fromEntries(
    levers.cards.filter((id) => levers.pairOf(id)?.lead === id).map((id) => [id, { ...annahmen.parameters[id], label: levers.titleOf(id, true) }]),
  );
  const paired = createCards({ ...ctx, annahmen: { ...annahmen, parameters: { ...annahmen.parameters, ...bothNames } } });
  const isPaired = (id) => setting.isCoupled(id);
  /** Die Karte, die für einen Regler steht. Bei einem gekoppelten Paar ist es die des ersten. */
  const cardFor = (id) => {
    const card = levers.cardOf(id);
    return isPaired(card) ? levers.pairOf(card).lead : card;
  };

  const cards = new Map(); // «reference_age_men+» für die gekoppelte Karte -> { node, card, note, chain }
  function frameOf(id) {
    const key = `${id}${isPaired(id) ? "+" : ""}`;
    if (!cards.has(key)) cards.set(key, build(id));
    return cards.get(key);
  }
  function build(id) {
    const isBoth = isPaired(id);
    const card = (isBoth ? paired : single).build(id);
    if (isBoth) explainBoth(id, card.node);
    const note = el("button", { type: "button", class: "r-tool r-note" }, icon("note", 15));
    note.addEventListener("click", () => {
      openCard(id);
      onNote(`regler:${id}`);
    });
    const chain = levers.pairOf(id)
      ? el(
          "button",
          { type: "button", class: "w-chain", onclick: () => couple(id, !isBoth) },
          icon("link", 14),
          el("span", {}, t(isBoth ? "stellen.trennen" : "stellen.koppeln")),
        )
      : null;
    const why = el("button", { type: "button", class: "knopf-leise p-small w-why", onclick: onWhy }, t("stellen.warum"));
    const node = el("div", { class: "w-lever", dataset: { lever: id } }, card.node, note, el("div", { class: "w-lever-foot" }, chain, why));
    card.node.addEventListener("toggle", () => {
      // Führte die Suche zu einer Zeile dieser Karte, bleibt sie gemeint. Nach dem Trennen eines Paars gehört sie zur anderen Karte.
      if (card.node.open) openCard(opened === id && cardFor(aimed) === id ? aimed : id);
      else if (opened === id) {
        opened = null;
        draw();
      }
    });
    return { node, card, note };
  }
  /** Die Karte sagt bei manchen Reglern, sie stelle nur die eine Hälfte. Gekoppelt stimmt das nicht. */
  function explainBoth(id, node) {
    const key = `karte.heisst.${id}`;
    if (!(key in texts)) return;
    const alone = [...node.querySelectorAll("p")].find((one) => one.textContent === say(key));
    if (alone) alone.textContent = t("stellen.beide");
  }
  function couple(id, isOn) {
    setting.couple(id, isOn);
    selected = { step: null, lever: null }; // der Name der Auswahl ist jetzt ein anderer
    openCard(isOn ? levers.pairOf(id).lead : id, { focus: true });
  }

  /**
   * Die Zeile eines Reglers, der auf der Karte eines anderen steht, sonst null. Gilt sie gerade nicht, zum Beispiel weil der Bund die Einlagen zahlt, ist es die
   * erste ihrer Gruppe: Dort schaltet man sie ein.
   */
  function rowIn({ node }, id) {
    if (!levers.inside.includes(id)) return null;
    const year = String(annahmen.parameters[id].slider.support_year);
    const isRow = (one) => one.dataset.einstellung === id || one.querySelector(".regler-jahr")?.value === year;
    const row = [...node.querySelectorAll("[data-einstellung], .prognose-zeile")].find(isRow);
    return (row?.hidden ? row.parentElement.querySelector("[data-einstellung]:not([hidden])") : row) ?? null;
  }
  /** Öffnet eine Karte und schliesst die andere. Steht sie noch nicht im Vorschlag, kommt sie oben dazu. */
  function openCard(wanted, { focus = false } = {}) {
    const id = cardFor(wanted);
    if (!levers.cards.includes(id)) return false;
    const before = opened;
    opened = id;
    aimed = wanted;
    if (!isUsed(id)) pending.add(id);
    for (const other of [...pending]) if (other !== id) pending.delete(other); // wer weitergeht, ohne etwas zu verstellen, nimmt nichts mit
    if (before !== null && before !== id) for (const { node, card } of cards.values()) if (node.dataset.lever === before) card.node.open = false;
    const frame = frameOf(id);
    search.value = "";
    draw();
    if (!frame.card.node.open) frame.card.node.open = true;
    frame.card.draw();
    select({ step: stepOf(id), lever: id });
    const row = rowIn(frame, wanted);
    for (const old of host.querySelectorAll(".w-here")) old.classList.remove("w-here");
    row?.classList.add("w-here");
    bringUp(frame, row);
    const free = box.disabled ? null : row?.querySelector(":is(input, button):not(:disabled)");
    if (row && !free) row.tabIndex = -1; // Ist der Vorschlag gesperrt, lässt sich darin nichts wählen. Gezeigt wird die Zeile trotzdem.
    if (focus) (free ?? row ?? frame.card.node.querySelector("summary")).focus({ preventScroll: true });
    return true;
  }
  /** Der Teil des Bildschirms, in dem die Regler rollen. Auf dem Handy bleiben Kopf und Grafik darüber stehen und decken zu, was dort liegt. */
  function viewNow() {
    if (!globalThis.matchMedia?.(PHONE).matches) {
      const { top, bottom } = host.getBoundingClientRect();
      return { scroller: host, top, bottom };
    }
    const fixed = [...document.querySelectorAll(".a-head, .w-frame")].filter((one) => getComputedStyle(one).position === "sticky");
    return { scroller: document.scrollingElement, top: fixed.reduce((sum, one) => sum + one.offsetHeight, 0), bottom: innerHeight };
  }
  /**
   * Nach dem Öffnen ist der Schieber der Karte zu sehen, neben der Grafik und der Notiz, und wenn es Platz hat, auch ihr Kopf. Was schon ganz zu sehen ist,
   * bleibt, wo es ist. @param {Element | null} row Geht es um eine Zeile weiter unten, zählt sie statt des ersten Schiebers
   */
  function bringUp({ node, card }, row) {
    const view = viewNow();
    const slider = row ?? card.node.querySelector('input[type="range"]') ?? node;
    const above = node.getBoundingClientRect().top - view.top;
    const below = slider.getBoundingClientRect().bottom - view.bottom;
    if (above >= 0 && below <= 0) return;
    const isCalm = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    view.scroller.scrollTo?.({ top: view.scroller.scrollTop + Math.max(above, below + 8), behavior: isCalm ? "auto" : "smooth" });
  }
  const isUsed = (id) => Object.keys(draft.content.settings.values).some((one) => cardFor(one) === id);
  const stepOf = (id) => draft.content.steps.find((step) => step.levers.some((lever) => cardFor(lever) === id))?.id ?? null;
  function select(next) {
    if (next.step === selected.step && next.lever === selected.lever) return;
    selected = next;
    onSelect(selected);
    markSelected();
  }

  // ---- Was im Vorschlag steht ------------------------------------------------------------------------------------------------------------------------------

  const used = el("div", { class: "w-used" });
  const heads = new Map(); // Massnahme oder Gruppe -> Überschrift
  const count = el("span", { class: "p-hint" });
  function headOf(name, make) {
    if (!heads.has(name)) heads.set(name, make());
    return heads.get(name);
  }
  function stepHead(step, index) {
    const head = headOf(step.id, () => {
      const node = el("button", { type: "button", class: "w-step", dataset: { step: step.id } });
      node.addEventListener("click", () => select({ step: step.id, lever: null }));
      return node;
    });
    const words = step.title || t("stellen.ohne_titel");
    if (head.dataset.words !== `${index} ${words}`) {
      head.dataset.words = `${index} ${words}`;
      clear(head).append(swatch(index), el("span", {}, words));
    }
    return head;
  }
  /** Eine andere unsichere Annahme steht unten bei den Annahmen. Hier führt eine Zeile dorthin. */
  const assumptionRow = ({ id, title }) =>
    headOf(`annahme:${id}`, () =>
      el(
        "button",
        { type: "button", class: "w-row", dataset: { lever: `annahme:${id}` }, onclick: () => openAssumption(id) },
        el("span", {}, title),
        el("span", { class: "p-hint" }, t("stellen.andere_annahme")),
      ),
    );
  const groupHead = (name) => headOf(name, () => el("h3", { class: "w-group" }, t(`gruppe.${name}`)));

  function drawUsed() {
    const { content } = draft;
    const nodes = [];
    const placed = new Set();
    const put = (id) => {
      if (placed.has(id)) return;
      placed.add(id);
      nodes.push(frameOf(id).node);
    };
    content.steps.forEach((step, index) => {
      nodes.push(stepHead(step, index));
      for (const id of step.levers) if (id in content.settings.values || isUsed(cardFor(id))) put(cardFor(id));
    });
    const others = [
      ...new Set(
        Object.keys(content.settings.values)
          .filter((id) => !levers.isAssumption(id))
          .map(cardFor),
      ),
    ].filter((id) => !placed.has(id));
    const changed = switchedOn(annahmen, content.settings.values).map(({ assumption }) => assumptionRow(assumption));
    for (const [name, list, more] of [
      ["uebrige", others.filter(levers.isMeasure), []],
      ["annahmen", others.filter((id) => !levers.isMeasure(id)), changed],
    ]) {
      if (list.length || more.length) nodes.push(groupHead(name), ...list.map((id) => frameOf(id).node), ...more);
      for (const id of list) placed.add(id);
    }
    const fresh = [...pending].filter((id) => !placed.has(id));
    if (fresh.length) nodes.push(groupHead("neu"), ...fresh.map((id) => frameOf(id).node));
    if (!nodes.length) nodes.push(headOf("leer", () => el("p", { class: "p-empty" }, t("stellen.leer"))));
    arrange(used, nodes);
    // Mit dem ersten Zug an einer Reform entsteht ihre Massnahme. Die Auswahl gehört ab dann auch dazu.
    if (selected.lever !== null && levers.cards.includes(selected.lever)) select({ step: stepOf(selected.lever), lever: selected.lever });
    else if (selected.step !== null && !content.steps.some(({ id }) => id === selected.step)) select({ step: null, lever: null });
    for (const { node, card, note } of cards.values()) {
      if (!node.isConnected) continue;
      card.draw();
      const id = node.dataset.lever;
      const papers = notesAt(`regler:${id}`);
      const label = papers ? t("zettel.mehrere", { zahl: papers }) : t("zettel.dazu");
      note.classList.toggle("r-has-note", papers > 0);
      note.setAttribute("aria-label", `${label}: ${levers.nameOf(id)}`);
      note.title = label;
    }
    const { size: length } = new Set(Object.keys(content.settings.values).map((id) => (levers.isAssumption(id) ? id : cardFor(id))));
    count.textContent = length ? t(length === 1 ? "stellen.einer" : "stellen.geaendert", { zahl: length }) : "";
  }
  function markSelected() {
    for (const node of used.children) {
      const isOn = node.dataset.lever
        ? node.dataset.lever === selected.lever
        : node.dataset.step !== undefined && node.dataset.step === selected.step;
      node.classList.toggle("w-selected", isOn);
      if (node.dataset.step) node.setAttribute("aria-pressed", String(isOn));
    }
  }

  // ---- Alle anderen Regler ------------------------------------------------------------------------------------------------------------------------------

  /** Die Zeilen einer Liste. Jede bleibt dieselbe, solange die Seite offen ist: Antwortet das Modell, während jemand darin unterwegs ist, bleibt der Fokus. */
  function makeRows() {
    const made = new Map();
    function rowOf(id) {
      const pair = levers.pairOf(id);
      const isBoth = pair !== null && isPaired(id);
      if (isBoth && pair.lead !== id) return null;
      if (!made.has(id)) {
        const open = () => openCard(id, { focus: true });
        made.set(id, el("button", { type: "button", class: "w-row", onclick: open }, el("span", {}), el("span", { class: "p-hint" })));
      }
      const node = made.get(id);
      node.classList.toggle("w-in", levers.inside.includes(id) ? id in draft.content.settings.values : isUsed(cardFor(id)));
      write(node.firstElementChild, levers.titleOf(id, isBoth));
      write(node.lastElementChild, officialText(annahmen, id, state.scenario));
      return node;
    }
    return (ids) => ids.map(rowOf).filter(Boolean);
  }
  const found = el("div", { class: "w-found" });
  const told = el("p", { class: "nur-vorlesen", role: "status" }); // wie viele es sind, für Vorleseprogramme
  const nothing = el("p", { class: "p-empty" }, t("finden.nichts"));
  const foundRows = makeRows();
  const search = el("input", { type: "search", placeholder: t("stellen.suche"), "aria-label": t("stellen.suche"), autocomplete: "off" });
  let isLearning = false;
  async function learnWords() {
    if (isLearning) return;
    isLearning = true;
    const { words = null } = await loadData("suche").catch(() => ({}));
    if (words === null)
      isLearning = false; // ohne Netz sucht es nur nach dem genauen Wort, beim nächsten Mal versucht es es nochmals
    else everyday = words;
    drawFound();
  }
  search.addEventListener("focus", learnWords);
  search.addEventListener("input", () => {
    learnWords();
    drawFound();
  });
  search.addEventListener("keydown", (event) => {
    if (event.key === "Enter") found.querySelector("button")?.click();
    if (event.key === "Escape" && search.value) {
      event.preventDefault();
      search.value = "";
      drawFound();
    }
  });
  function drawFound() {
    const typed = search.value.trim();
    groups.hidden = typed !== "";
    const fits = (id) => matches(fold(levers.wordsOf(id, isPaired(id))), typed, everyday);
    const rows = typed ? foundRows([...levers.cards, ...levers.inside].filter(fits)) : [];
    arrange(found, typed && !rows.length ? [nothing] : rows);
    write(told, !typed ? "" : rows.length ? t("finden.anzahl", { zahl: rows.length }) : t("finden.nichts"));
  }
  const parts = levers.groups.map(({ id, ids }) => {
    const summary = el("summary", {}, id === "wichtig" ? t("stellen.oft") : say(`rechner.gruppe.${id}`));
    return { ids, summary, rows: makeRows(), node: el("details", { class: "w-more", open: id === "wichtig" }, summary) };
  });
  const groups = el(
    "div",
    {},
    parts.map(({ node }) => node),
  );
  function drawGroups() {
    for (const { node, summary, ids, rows } of parts) arrange(node, [summary, ...rows(ids)]);
  }

  // ---- Szenario und unsichere Annahmen ---------------------------------------------------------------------------------------------------------------------

  const scenario = steadySwitcher(
    runs.model.official.map((name) => [name, say(`lauf.${name}`)]),
    setting.setScenario,
    t("stellen.szenario"),
  );
  const uncertain = createUncertain({
    annahmen,
    state,
    set: (id, alternative) => setting.change(id, alternative),
    setAll: setting.setAssumptions,
    showCard: (id) => openCard(id, { focus: true }),
  });
  function openAssumption(name) {
    const part = uncertain.open(`u-${name}`);
    if (!part.id.startsWith("u-")) return false; // diese Annahme gibt es im heutigen Modell nicht mehr
    select({ step: null, lever: `annahme:${name}` });
    part.querySelector("summary").focus({ preventScroll: true });
    return true;
  }
  uncertain.node.addEventListener(
    "toggle",
    ({ target }) => {
      if (target.open && target.id.startsWith("u-")) select({ step: null, lever: `annahme:${target.id.slice(2)}` });
    },
    true,
  );

  // ---- Zusammen --------------------------------------------------------------------------------------------------------------------------------------------

  const box = el(
    "fieldset", // sperrt alles auf einmal, lesen und aufklappen geht trotzdem
    { class: "w-set" },
    el("section", { class: "w-box" }, el("h2", {}, t("stellen.titel"), count), used),
    el("section", { class: "w-box" }, el("h2", {}, t("stellen.dazu"), el("kbd", {}, "R")), search, told, found, groups),
    el("section", { class: "w-box" }, el("h2", {}, t("stellen.szenario")), scenario.node, el("p", { class: "p-hint" }, t("stellen.szenario_text"))),
    el("section", { class: "w-box w-uncertain" }, uncertain.node),
  );
  host.append(box);

  function draw() {
    setting.look(opened);
    drawUsed();
    markSelected();
    if (setting.isMoving) return; // beim Ziehen bewegen sich nur die Karten
    scenario.show(state.scenario);
    drawGroups();
    drawFound();
    uncertain.draw();
  }
  // Eine Bewegung endet mit dem Loslassen. Steht der Regler dann wieder genau dort, wo er war, meldet der Browser kein «change».
  const ends = ["pointerup", "pointercancel", "touchend"];
  const onEnd = () => setTimeout(setting.settle);
  for (const name of ends) addEventListener(name, onEnd);
  return {
    draw,
    allow(isWritable) {
      box.disabled = !isWritable;
    },
    /** Während jemand zieht: nur die offene Karte folgt. */
    drawOpen() {
      if (opened !== null) frameOf(opened).card.draw();
    },
    open: (id) => openCard(id, { focus: true }),
    openAssumption,
    select,
    get selected() {
      return selected;
    },
    focusSearch() {
      search.scrollIntoView?.({ block: "nearest" });
      search.focus();
    },
    stop() {
      for (const name of ends) removeEventListener(name, onEnd);
    },
  };
}

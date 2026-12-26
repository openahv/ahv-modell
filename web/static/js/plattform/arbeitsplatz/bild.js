// Die Begründung eines Vorschlags. Ein Inhalt, mehrere Ansichten: das Bild zum Verstehen, der Text zum Drucken und Vorlesen, am Arbeitsplatz die Fragen zum
// Schreiben. Weiss rechnet OpenAHV, sandfarben schreibt die Person.
//
//   const reasoning = await showReasoning(host, content, result, { author: "Beispielperson A" });
//   reasoning.show("text");        reasoning.update(content, result);
//
// Eine Lücke steht als Lücke da: «Dazu steht nichts» (W-15). Was das Modell nicht rechnet, heisst «nicht gerechnet», und niemand kann es überschreiben.
// Das Aussehen steht in css/plattform/begruendung.css. Die Seite nennt es im Kopf unter «style».

import { clear, el, ready, switcher } from "../bausteine.js";
import { loadData } from "../daten.js";
import { textsOf } from "../texte.js";
import { leversKnown } from "../vorschlaege/worte.js";
import { scaleOf } from "./balken.js";
import { below } from "./darunter.js";
import { sheet } from "./tafel.js";
import { showText } from "./text.js";
import { payersOf, readResult } from "./werte.js";

function showPicture(ctx) {
  const { t, values } = ctx;
  const { year, law, whole, rows } = values;
  const stops = [law.months[year], whole.months[year], values.target, ...rows.map((part) => part.to)].filter((value) => value !== null);
  ctx.x = scaleOf(stops, { left: 0.08, right: 0.42 });
  ctx.mostPaid = Math.max(0.1, ...rows.flatMap((part) => (part.whoPays ? payersOf(part.whoPays).flatMap((one) => one.values.map(Math.abs)) : [])));
  return [
    sheet(ctx),
    below(ctx),
    el(
      "p",
      { class: "p-hint r-foot" },
      t("fuss.stimmen", { name: ctx.author }),
      values.model ? ` ${t("fuss.modell", { version: values.model.version, stand: values.model.commit.slice(0, 7) })}` : null,
    ),
  ];
}

// Solange das Modell rechnet, heisst es nirgends, etwas sei nicht gerechnet.
const SOON = { "lesen.nicht_gerechnet": "lesen.wird_gerechnet", "ziel.nicht_gerechnet": "ziel.wird_gerechnet" };
const VIEWS = { picture: showPicture, text: showText };

/** Alles, was nur beim Schreiben nötig ist. Wer nur liest, lädt davon nichts. */
async function writing({ draft, root, redraw, follow, show, shown, t, notes, onView, onWay, desk }) {
  const [{ adaptKeepingFocus }, { startWriting }, { toolsFor }, choices, { showQuestions }, { showWhy }] = await Promise.all([
    import("./abgleich.js"),
    import("./schreiben.js"),
    import("./werkzeug.js"),
    import("./wahl.js"),
    import("./fragen.js"),
    import("./warum.js"),
  ]);
  const ask = (name) => {
    shown.question = name;
    redraw();
    root.querySelector(".r-question [tabindex]")?.focus({ preventScroll: true });
    root.scrollIntoView?.({ block: "nearest" });
  };
  const special = {
    evidence: (owner) => choices.chooseEvidence(write, t, draft.content, owner),
    goal(what) {
      const tests = { fund: [choices.fundTest()], never: [choices.neverTest()] }[what];
      if (tests) write.change((now) => Object.assign(now.goal, { tests }));
      else choices.chooseGoal(write, draft.content);
    },
    number: () => choices.chooseNumber(write, t, draft.content, shown.result),
    cases() {
      shown.isAllCases = true;
      redraw();
    },
    question: ask,
    later(name) {
      shown.later.add(name);
      root.querySelector(".r-question .knopf").click();
    },
    view: (name, spot) => (onView ? onView(name, spot) : show(name)),
    note: (spot) => notes.openAt(spot),
    way: (step) => onWay?.(step),
  };
  const write = await startWriting({ draft, root, follow, special, onLever: (lever, step) => desk?.()?.moveLever(lever, step) });
  return { ...toolsFor(write, t, notes), adapt: adaptKeepingFocus, core: write, showQuestions, showWhy };
}

/**
 * Zeigt die Begründung eines Vorschlags. Am Arbeitsplatz, auf der Seite eines Vorschlags und auf einer Folie ist es dasselbe Bild.
 * @param {HTMLElement} host
 * @param {object} content Inhalt eines Vorschlags, Form ProposalContent
 * @param {object | null} result Form Result. Null, solange nichts gerechnet ist
 * @param {{ view?: "picture" | "questions" | "text" | "why", title?: string, author?: string, report?: ((spot: string) => void) | null,
 *   describe?: ((step: object) => string | null) | null, describeOwn?: (() => string | null) | null, choice?: boolean, level?: number }} [options]
 *   report: Knopf «Stimmt etwas nicht?» an jeder Stelle, bekommt die Stelle, zum Beispiel «m1», «g48213» oder «goal»
 *   describe: die Einstellungen einer Massnahme in Worten, zum Beispiel «66 ab 2030, jedes Jahr drei Monate mehr»
 *   describeOwn: womit die Person anders rechnet als der Bund, in ganzen Sätzen
 *   choice: der Umschalter zwischen den Ansichten. Auf einer Folie fehlt er
 *   isCurrent: Gehört das Ergebnis zu genau diesem Inhalt? Sonst stehen die Zahlen grau da. isBusy: Es wird gerade neu gerechnet
 *   edit: ein offenes Dokument aus speichern.js. Dann ist jeder Satz im Bild ein Feld, und die Ansicht folgt dem Dokument von selbst
 *   notes: die privaten Notizen dazu aus zettel.js, nur zusammen mit `edit`
 *   desk: gibt, was die Regler dazu wissen, aus flaeche.js, oder null. onView: Jemand will zu einer anderen Ansicht. onWay: Der jetzige Stand soll als
 *   geprüfter Weg stehen bleiben
 *   level: die Stufe der Überschriften, damit sie unter die der Seite passen
 * @returns {Promise<{ view: string, show: (view: string) => void, update: (content: object, result: object | null, more?: { isCurrent?: boolean,
 *   isBusy?: boolean }) => void, select: (spot: { step: string | null, lever: string | null }) => void, undo: () => string | null, redo: () => string | null,
 *   goTo: (place: string) => void, stop: () => void }>} select: wozu die Ansicht «why» gehört. undo, redo und goTo nur mit `edit`. undo und redo sagen, wo
 *   die Änderung war
 */
export async function showReasoning(
  host,
  content,
  result,
  {
    view = "picture",
    title = "",
    author = "",
    report = null,
    describe = null,
    describeOwn = null,
    choice = true,
    level = 3,
    edit = null,
    notes = null,
    desk = null,
    onView = null,
    onWay = null,
    isCurrent = true,
    isBusy = false,
  } = {},
) {
  const [t, uncertain, known] = await Promise.all([
    textsOf("begruendung"),
    loadData("unsicher").catch(() => null),
    leversKnown().catch(() => ({ levers: {} })), // ohne die Liste steht die Kennung des Reglers da
    ready(),
  ]);
  const place = el("div", {});
  const views = { ...VIEWS };
  const shown = {
    content,
    result,
    view,
    isCurrent,
    isBusy,
    isAllCases: false,
    question: "goal",
    later: new Set(),
    spot: { step: null, lever: null },
  };
  let write = null;
  // Nimmt das Zeichnen ein Feld mit dem Fokus weg, meldet Chrome mittendrin «focusout», und das kann den Inhalt ändern. Dann kommt eine zweite Zeichnung
  // gleich nach der ersten, nie mitten in ihr.
  let isDrawing = false;
  let isWanted = false;
  const draw = () => {
    isWanted = true;
    if (isDrawing) return;
    isDrawing = true;
    try {
      while (isWanted) {
        isWanted = false;
        drawOnce();
      }
    } finally {
      isDrawing = false;
    }
  };
  const drawOnce = () => {
    if (edit) shown.content = edit.content;
    const values = readResult(shown.content, shown.result);
    const say = shown.isBusy ? (key, more) => t(SOON[key] ?? key, more) : t;
    const ctx = {
      ...shown,
      t: say,
      uncertain,
      known,
      report,
      describe,
      describeOwn,
      level,
      author: author || t("text.person"),
      values,
      desk: desk?.() ?? null,
    };
    if (shown.view !== "text") ctx.write = write;
    const nodes = [views[shown.view](ctx)].flat();
    const className = `r-view-${shown.view}${shown.isCurrent ? "" : " r-old"}`;
    if (shown.isBusy) place.setAttribute("aria-busy", "true");
    else place.removeAttribute("aria-busy");
    if (write && drawnView === shown.view)
      write.adapt(place, el("div", { class: className, tabindex: -1, "aria-busy": shown.isBusy ? "true" : null }, nodes));
    else clear(place).append(...nodes);
    place.className = className;
    drawn = shown.content;
    drawnView = shown.view;
  };
  let drawnView = null;
  let drawn = null; // der Inhalt, den das Bild gerade zeigt. Null: Seither hat jemand getippt
  const show = (next) => {
    shown.view = next in views ? next : "picture";
    choices?.querySelectorAll("button").forEach((button, index) => {
      button.setAttribute("aria-pressed", String(names[index] === shown.view));
    });
    draw();
  };
  const follow = () => {
    if (drawn !== edit.content) draw();
  };
  if (edit) {
    write = await writing({ draft: edit, root: place, redraw: draw, follow, show, shown, t, notes, onView, onWay, desk });
    views.questions = write.showQuestions;
    views.why = write.showWhy;
  }
  const names = ["picture", "questions", "text"].filter((name) => name in views);
  if (!(view in views)) shown.view = "picture";
  // Wer gerade tippt, sieht seinen Text schon. Alles andere ändert sich, sobald etwas Neues da ist.
  const stop = edit?.subscribe(() => {
    if (write.core.isTyping) drawn = null;
    else follow();
  });
  const choices = choice
    ? switcher(
        names.map((name) => [name, t(`ansicht.${name}`)]),
        shown.view,
        show,
        t("ansicht.name"),
      )
    : null;
  clear(host).append(
    el(
      "div",
      { class: "p-reason" },
      title || choice ? el("div", { class: "r-top" }, title ? el(`h${Math.max(1, level - 1)}`, {}, title) : null, choices) : null,
      place,
    ),
  );
  draw();
  return {
    get view() {
      return shown.view;
    },
    show,
    update(next, nextResult, { isCurrent: current = true, isBusy: busy = false } = {}) {
      Object.assign(shown, { content: next, result: nextResult, isCurrent: current, isBusy: busy });
      draw();
    },
    select(spot) {
      shown.spot = spot;
      if (shown.view === "why") draw();
    },
    undo: () => write?.core.undo() ?? null,
    redo: () => write?.core.redo() ?? null,
    goTo: (spot) => write?.core.goTo(spot),
    stop() {
      stop?.();
      write?.core.stop();
    },
  };
}

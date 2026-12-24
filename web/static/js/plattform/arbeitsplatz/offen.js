// Ein offener Vorschlag: Kopf, Lage, Ansicht, Verlauf und die Rechnung im Hintergrund. Hier läuft alles zusammen, gezeichnet und gerechnet wird anderswo.

import { announce, clear, el, openDialog } from "../bausteine.js";
import { showReasoning } from "./bild.js";
import { showHead } from "./kopf.js";
import { showSituation, situationOf } from "./lage.js";
import { startNumbers } from "./rechnung.js";
import { createColumn } from "./spalte.js";
import { compareVersions } from "./streit.js";
import { pastBand, showHistory } from "./verlauf.js";
import { startNotes } from "./zettel.js";

/** Wie die Ansichten in der Adresse heissen. */
export const VIEWS = { bild: "picture", fragen: "questions", text: "text" };

const FAR = { account: 0, device: 1, window: 2 }; // wie weit etwas noch vom Konto weg ist

/**
 * Zeigt ein offenes Dokument.
 * @param {{ t: Function, member: object, place: HTMLElement, draft: object, notebook: object, view: string, toList: () => void,
 *   onAddress: (view: string) => void, takeOver: () => void, openPlace: (note: object) => void, compute?: Function }} setup
 *   onAddress: Die Ansicht oder die Kennung ist neu. takeOver: hier weiterarbeiten, statt im anderen Fenster. openPlace: zum Ort einer Notiz, der nicht in
 *   diesem Vorschlag liegt
 * @returns {Promise<{ show: (view: string) => void, goTo: (spot: string) => void, focusTitle: () => void, leave: () => void }>}
 */
export async function showWork({ t, member, place, draft, notebook, view, toList, onAddress, takeOver, openPlace, compute }) {
  const situation = el("div", { class: "a-situation", role: "status", hidden: true });
  const stage = el("div", {});
  const past = el("div", { hidden: true });
  const side = el("aside", { class: "a-column", "aria-label": t("spalte.name"), hidden: true });
  const column = createColumn({ t, node: side });
  const progress = el("progress", { class: "a-progress", max: 1, "aria-label": t("rechnen.laeuft"), hidden: true });
  const trouble = el("div", { class: "a-situation", role: "status", hidden: true });
  let current = view in VIEWS ? view : "bild";
  let reasoning = null;
  let canWrite = null; // passt die Ansicht noch dazu, ob hier jemand schreiben darf?
  let history = null;
  let stopOld = () => {}; // Rechnung eines früheren Stands, den sich jemand gerade ansieht
  let closed = false;

  // Was die Person beim Öffnen durfte. Läuft ihre Sitzung ab, weiss die Seite nichts mehr davon, und das Feld darf ihr nicht unter den Händen zugehen.
  const may = (what) => member.can.includes(what);
  const isWritable = () => !draft.state.readOnly && !draft.state.gone && may("save");
  const numbers = startNumbers({
    compute,
    onChange: showNumbers,
    onShare: (share) => {
      progress.value = share;
    },
  });

  function showNumbers() {
    const { result, isBusy, isCurrent, problem } = numbers.state;
    progress.hidden = !isBusy;
    const refused = problem?.reason === "refused";
    const text = refused ? (problem.explanation ?? "") : t(problem?.code === "offline" ? "rechnen.offline" : "rechnen.gescheitert");
    showSituation(
      trouble,
      problem && {
        name: `rechnen_${problem.reason ?? problem.code}`,
        title: t(refused ? "rechnen.abgelehnt" : "rechnen.nicht"),
        text,
        actions: [{ label: t("rechnen.nochmals"), run: numbers.retry }],
      },
    );
    reasoning?.update(draft.content, result, { isCurrent, isBusy });
  }

  async function drawStage() {
    canWrite = isWritable();
    reasoning?.stop();
    reasoning = null;
    const { result, isCurrent, isBusy } = numbers.state;
    const fresh = await showReasoning(stage, draft.content, result, {
      view: VIEWS[current],
      author: member.name,
      choice: false,
      level: 2,
      edit: canWrite ? draft : null,
      notes,
      isCurrent,
      isBusy,
    });
    if (closed) {
      fresh.stop();
      return;
    }
    reasoning = fresh;
    showNumbers(); // vielleicht wurde inzwischen fertig gerechnet
  }

  const show = (next) => {
    if (!past.hidden) endLook();
    current = next in VIEWS ? next : "bild";
    head.show(current);
    reasoning?.show(VIEWS[current]);
    onAddress(current);
  };
  const turn = (way) => {
    if (!past.hidden) return;
    if (way === "undo" && undoNote) {
      const run = undoNote;
      undoNote = null;
      run();
      return;
    }
    // Der Titel steht im Kopf und nicht im Bild. War er die letzte Änderung, geht der Fokus dorthin.
    if (reasoning?.[way]() === "title") head.focusTitle();
  };

  /** Springt zu einem Teil. Wer gerade den Text oder die Fragen liest, landet im Bild, dort steht alles. */
  function goTo(spot) {
    if (reasoning?.view !== "picture") show("bild");
    reasoning?.goTo(spot);
  }

  // ---- Notizen ------------------------------------------------------------------------------------------------------------------------------

  let undoNote = null; // war das Letzte eine gelöschte Notiz, holt «Zurück» sie wieder
  const notes = await startNotes({
    t,
    draft,
    notebook,
    column,
    mayWrite: () => may("save"),
    goTo,
    openPlace,
    onRemove(undo) {
      undoNote = undo;
      head.draw();
    },
    onChange() {
      showNumbers();
      head.draw();
    },
  });
  /** Wo das Neuste liegt, vom Vorschlag und von den Notizen. Fehlt eines von beiden noch im Konto, sagt es der Kopf. */
  function stateNow() {
    const [own, others] = [draft.state, notebook.state];
    return FAR[others.place] > FAR[own.place] || (others.problem && !own.problem) ? { ...own, ...others } : own;
  }
  const resume = () => Promise.all([draft.resume(), notebook.resume()]);

  // ---- Verlauf ------------------------------------------------------------------------------------------------------------------------------

  function openHistory() {
    history = showHistory({ t, draft, column, onLook: look, onClose: () => (history = null) }); // prettier-ignore
  }

  async function look(state) {
    const content = await draft.stateAt(state.revision).catch(() => null);
    if (content === null) {
      announce(t("verlauf.ging_nicht"));
      return;
    }
    column.uncover(); // auf dem Handy liegt der Verlauf über der Seite
    const picture = el("div", {});
    const old = startNumbers({ compute, onChange: () => shown?.update(content, old.state.result, old.state) });
    const band = pastBand({
      t,
      draft,
      state,
      onBack: endLook,
      onTaken: () => {
        endLook();
        history?.refresh();
        announce(t("verlauf.geholt"), { label: t("meldung.rueckgaengig"), run: () => turn("undo") });
      },
    });
    stopOld();
    stopOld = old.stop;
    history?.mark(state.revision);
    clear(past).append(band, picture);
    past.hidden = false;
    stage.hidden = true;
    let shown = null;
    old.want(content);
    shown = await showReasoning(picture, content, old.state.result, { author: member.name, level: 2, ...old.state });
    shown.update(content, old.state.result, old.state);
    band.querySelector("[tabindex]").focus({ preventScroll: true });
    scrollTo({ top: 0 });
  }

  function endLook() {
    stopOld();
    past.hidden = true;
    clear(past);
    stage.hidden = false;
    history?.mark(null);
  }

  // ---- Teilen und veröffentlichen, beides von 131 ---------------------------------------------------------------------------------------------

  /** Der Server kennt nur, was bei ihm liegt. Zuerst geht darum alles ins Konto. */
  async function upToDate() {
    await draft.send();
    await draft.refresh();
    const isThere = draft.state.place === "account" && draft.card !== null;
    if (!isThere) announce(t(draft.revision === 0 && draft.state.problem === null ? "kopf.noch_leer" : "kopf.zuerst_speichern"));
    return isThere;
  }
  const item = () => ({ ...draft.card, title: draft.title, draft: draft.content, revision: draft.revision });
  const inDialog = (title, name) => async () => {
    if (!(await upToDate())) return;
    const parts = await import("../vorschlaege/einreichen.js");
    const host = el("div", {});
    const dialog = openDialog(title, host, { keep: true, onClose: () => draft.refresh() });
    await parts[name](host, item(), { onDone: () => dialog.close() });
  };

  const head = showHead({
    t,
    draft,
    stateNow,
    views: Object.keys(VIEWS),
    view: current,
    onView: show,
    onResume: resume,
    onUndo: () => turn("undo"),
    onRedo: () => turn("redo"),
    onHistory: openHistory,
    notes: {
      get count() {
        return notes.count;
      },
      get canUndo() {
        return undoNote !== null;
      },
      open: () => notes.open(),
    },
    onShare: may("share") ? inDialog(t("kopf.wer_liest"), "showShare") : null,
    onPublish: may("publish") ? inDialog(t("kopf.veroeffentlichen"), "showSubmit") : null,
  });

  // ---- Was sich ändert ----------------------------------------------------------------------------------------------------------------------

  const actions = {
    takeOver,
    toList,
    compare: () => compareVersions({ t, draft }),
    revive: () => draft.revive().catch(() => announce(t("kopf.zuerst_speichern"))),
  };
  let seen = draft.content;
  function follow() {
    if (seen !== draft.content) undoNote = null; // «Zurück» nimmt immer das Letzte zurück
    seen = draft.content;
    head.draw();
    document.title = `${draft.title || t("liste.ohne_titel")} · OpenAHV`;
    const { conflicts, title, content } = draft;
    showSituation(situation, situationOf(t, { state: stateNow(), conflicts, title, content, resume }, actions));
    if (reasoning && isWritable() !== canWrite) drawStage();
    else if (!canWrite) showNumbers();
    numbers.want(draft.content);
    onAddress(current);
  }
  const leaving = [draft.subscribe(follow), notebook.subscribe(follow), notes.stop];

  // Strg Z gilt auf der ganzen Seite gleich. In einem gewöhnlichen Feld, zum Beispiel in einem Fenster, nimmt es zurück, was dort steht.
  function onKey(event) {
    if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    const isOwnField = event.target.closest?.("dialog, input:not(.a-title), textarea, select");
    if (key === "s") {
      event.preventDefault();
      openHistory();
      announce(t("verlauf.immer_gespeichert"));
    } else if (!isOwnField && (key === "z" || key === "y")) {
      event.preventDefault();
      turn(key === "y" || event.shiftKey ? "redo" : "undo");
    }
  }
  document.addEventListener("keydown", onKey);

  document.body.classList.add("a-open");
  clear(place).append(el("div", { class: "a-desk" }, el("div", { class: "a-work" }, situation, trouble, progress, past, stage, head.foot), side));
  document.querySelector("main").before(head.node);
  follow();
  await drawStage();
  return {
    show,
    goTo,
    focusTitle: head.focusTitle,
    leave() {
      closed = true;
      for (const stop of leaving) stop();
      numbers.stop();
      stopOld();
      reasoning?.stop();
      document.removeEventListener("keydown", onKey);
      head.remove();
      column.close();
      document.body.classList.remove("a-open");
    },
  };
}

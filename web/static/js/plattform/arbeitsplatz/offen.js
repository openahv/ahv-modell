// Ein offener Vorschlag: Kopf, Lage, Ansicht, Verlauf und die Rechnung im Hintergrund. Hier läuft alles zusammen, gezeichnet und gerechnet wird anderswo.

import { ApiError } from "../api.js";
import { announce, clear, el, openDialog } from "../bausteine.js";
import { quoteFrom } from "./anker.js";
import * as edit from "./bearbeiten.js";
import { showReasoning } from "./bild.js";
import { FUND } from "./einstellen.js";
import { groupOf } from "./finden.js";
import { openDesk, WIDE } from "./flaeche.js";
import { showHead } from "./kopf.js";
import { downloadCopy, showSituation, situationOf } from "./lage.js";
import { showReading } from "./lesen.js";
import { offerNote } from "./markieren.js";
import { nameOfPart } from "./namen.js";
import { showNews } from "./neues.js";
import { startNumbers } from "./rechnung.js";
import { createColumn } from "./spalte.js";
import { compareVersions } from "./streit.js";
import { askName, pastBand, showHistory } from "./verlauf.js";
import { evidenceFrom } from "./wahl.js";
import { startNotes } from "./zettel.js";

/** Wie die Ansichten in der Adresse heissen. «rechnen» ist die Arbeitsfläche, dort steht die Begründung rechts und zeigt nur, was zur Auswahl gehört. */
export const VIEWS = { rechnen: "why", bild: "picture", fragen: "questions", text: "text" };

const FAR = { account: 0, device: 1, window: 2 }; // wie weit etwas noch vom Konto weg ist

/**
 * Zeigt ein offenes Dokument.
 * @param {{ t: Function, member: object, place: HTMLElement, draft: object, notebook: object, view: string, toList: () => void,
 *   onAddress: (view: string) => void, onTitle: (title: string) => void, takeOver: () => void, openPlace: (note: object) => void, compute?: Function }} setup
 *   onAddress: Die Ansicht oder die Kennung ist neu. onTitle: So heisst der Vorschlag jetzt. takeOver: hier weiterarbeiten, statt im anderen Fenster. openPlace: zum Ort einer Notiz, der nicht in
 *   diesem Vorschlag liegt
 * @returns {Promise<{ show: (view: string) => void, goTo: (spot: string) => void, read: (place: object) => void, notes: object, openNotes: () => void,
 *   parts: () => object, commands: () => [string, string, () => void][], focusTitle: () => void, leave: () => void }>}
 *   read: etwas in der Spalte nachlesen. parts und commands: was die Suche in diesem Vorschlag findet
 */
export async function showWork({ t, member, place, draft, notebook, view, toList, onAddress, onTitle, takeOver, openPlace, compute }) {
  const situation = el("div", { class: "a-situation", role: "status", hidden: true });
  const reasonHost = el("div", {});
  const papersHost = el("div", { class: "w-papers" });
  const whyHost = el("div", { class: "w-why-column" }, papersHost); // rechts neben den Reglern: oben warum, unten immer zu sehen die Notizen
  const deskHost = el("div", { class: "w-host", hidden: true });
  const stage = el("div", {}, deskHost, reasonHost);
  const past = el("div", { hidden: true });
  const side = el("aside", { class: "a-column", "aria-label": t("spalte.name"), hidden: true });
  const column = createColumn({ t, node: side });
  const progress = el("progress", { class: "a-progress", max: 1, "aria-label": t("rechnen.laeuft"), hidden: true });
  const trouble = el("div", { class: "a-situation", role: "status", hidden: true });
  let current = view in VIEWS ? view : "rechnen";
  let desk = null; // die Arbeitsfläche, sobald die Regler geladen sind
  let selectedPapers = null; // die Notizen zum gewählten Regler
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
    const fresh = await showReasoning(reasonHost, draft.content, result, {
      view: VIEWS[current],
      describe: (step) => desk?.describe(step) ?? null,
      describeOwn: () => desk?.describeOwn() ?? null,
      desk: () => desk,
      onView(name, spot) {
        show(Object.keys(VIEWS).find((one) => VIEWS[one] === name));
        if (spot) goTo(spot);
      },
      onWay: (step) => desk?.keepWay(step),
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
    if (desk) reasoning.select(desk.selected);
    showNumbers(); // vielleicht wurde inzwischen fertig gerechnet
  }

  // ---- Die Arbeitsfläche ----------------------------------------------------------------------------------------------------------------------------------

  /** Auf der Arbeitsfläche steht die Begründung rechts neben den Reglern, sonst füllt sie die Seite. */
  function arrange() {
    const isDesk = current === "rechnen";
    deskHost.hidden = !isDesk;
    desk?.show(isDesk);
    if (isDesk) {
      whyHost.prepend(reasonHost);
      column.setBase({ title: titleOfSelection(), content: whyHost, wide: WIDE });
    } else {
      column.setBase(null);
      stage.append(reasonHost);
    }
  }
  const titleOfSelection = () => desk?.title ?? t("spalte.ziel");
  const placeOfSelection = () => {
    const { step, lever } = desk.selected;
    const anchor = lever === null ? `baustein:${step ?? "goal"}` : lever.includes(":") ? lever : `regler:${lever}`;
    const label = lever === null ? nameOfPart(t, draft.content, step ?? "goal") : desk.nameOf(anchor);
    return { anchor, label, document: draft.id, seen: desk.valueAt(anchor) };
  };
  /** Eine Notiz an diesem Ort. Stehen die drei Spalten da, liegt das Blatt schon rechts unten. Sonst geht es auf. */
  function writeNote(place) {
    if (!column.isBase || selectedPapers === null) {
      notes.open(place);
      return;
    }
    selectedPapers.choose(place);
    selectedPapers.write();
  }
  async function startDesk() {
    const waiting = el("div", { class: "p-wait" }, el("p", {}, t("sehen.laedt")));
    deskHost.replaceChildren(waiting);
    try {
      desk = await openDesk(deskHost, {
        t,
        draft,
        notes,
        isWritable,
        onSelect(spot) {
          reasoning?.select(spot);
          selectedPapers?.choose(placeOfSelection());
          if (current === "rechnen") column.setBase({ title: titleOfSelection(), content: whyHost, wide: WIDE });
        },
        onNote: writeNote,
        onWhy: () => column.openBase(),
        onMove: numbers.hold,
      });
    } catch (error) {
      if (!(error instanceof ApiError)) globalThis.reportError?.(error);
      if (closed) return;
      waiting.className = "a-situation";
      clear(waiting).append(
        el("p", {}, t("sehen.regler_fehlen")),
        el("button", { type: "button", class: "knopf-leise p-small", onclick: startDesk }, t("sehen.nochmals")),
      );
      return;
    }
    waiting.remove();
    if (closed) {
      desk.stop();
      return;
    }
    desk.show(current === "rechnen");
    selectedPapers = notes.at(papersHost, placeOfSelection(), { isNamed: true });
    reasoning?.select(desk.selected);
    showNumbers(); // jetzt stehen auch die Regler in Worten da
  }

  const show = (next) => {
    if (!past.hidden) endLook();
    current = next in VIEWS ? next : "rechnen";
    head.show(current);
    arrange();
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
    const spot = reasoning?.[way]();
    if (spot === "title") head.focusTitle();
    else if (current === "rechnen" && spot?.startsWith("regler:")) desk?.goTo(spot);
  };

  /** Springt zu einem Teil. Wer gerade den Text oder die Fragen liest, landet im Bild, dort steht alles. */
  function goTo(spot) {
    if (spot === "ganzes") {
      head.focusTitle();
      return;
    }
    const isOnDesk = /^(?:regler|jahr|grafik):/.test(spot) || (current === "rechnen" && spot.startsWith("annahme:"));
    if (isOnDesk && desk) {
      show("rechnen");
      desk.goTo(spot);
      return;
    }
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
    openPlace(note) {
      if (note.document === draft.id && /^(?:regler|jahr|grafik|annahme):/.test(note.anchor)) goTo(note.anchor);
      else openPlace(note);
    },
    valueAt: (anchor) => desk?.valueAt(anchor) ?? null,
    nameOf: (anchor) => desk?.nameOf(anchor) ?? null,
    onRemove(undo) {
      undoNote = undo;
      head.draw();
    },
    onChange() {
      showNumbers();
      desk?.follow();
      head.draw();
    },
  });
  /** Wo das Neuste liegt, vom Vorschlag und von den Notizen. Fehlt eines von beiden noch im Konto, sagt es der Kopf. */
  function stateNow() {
    const [own, others] = [draft.state, notebook.state];
    return FAR[others.place] > FAR[own.place] || (others.problem && !own.problem) ? { ...own, ...others } : own;
  }
  const resume = () => Promise.all([draft.resume(), notebook.resume()]);
  /** Alle Notizen. Steht der Fokus gerade in einem Teil des Bildes, beginnt die neue dort. */
  function openNotes() {
    const spot = document.activeElement?.closest?.(".p-reason [data-spot]")?.dataset.spot;
    if (current === "rechnen" && desk?.selected.lever) writeNote(placeOfSelection());
    else notes.openAt(spot && nameOfPart(t, draft.content, spot) !== null ? spot : "ganzes");
  }

  // ---- Nachlesen, ohne wegzugehen ---------------------------------------------------------------------------------------------------------------

  /** @param {{ anchor: string, title: string, address: string }} place */
  function read(place) {
    const { anchor, title: label } = place;
    const here = { anchor, label, document: draft.id };
    const host = el("div", {});
    /** @param {Range | null} range ein markierter Satz, sonst gehört die Notiz zum Ganzen */
    const write = (range = null) => {
      papers.hidden = false;
      own.choose(range ? { ...here, detail: quoteFrom(text, range) } : here);
      own.write();
    };
    const { papers, text } = showReading(host, {
      t,
      place,
      onEvidence: isWritable() ? () => takeEvidence(place) : null,
      onNote: may("save") ? () => write() : null,
    });
    const own = notes.at(papers, here);
    papers.hidden = notebook.at(anchor, draft.id).length === 0; // ein leeres Blatt steht erst da, wenn jemand schreiben will
    const offer = may("save") ? offerNote({ label: t("lesen.notiz"), root: () => text, onPick: write }) : null;
    column.open(label, host, {
      onClose() {
        own.stop();
        offer?.stop();
      },
    });
  }

  /** «Als Beleg nehmen»: Die Person sagt, was er belegt. */
  function takeEvidence({ anchor, title: label }) {
    const { goal, steps, objections, side_effects: effects } = draft.content;
    const owners = [
      ["goal", t("stelle.ziel"), goal.evidence],
      ...[...steps, ...objections, ...effects].map(({ id, evidence }) => [id, nameOfPart(t, draft.content, id), evidence]),
    ];
    const take = (owner) => {
      dialog.close();
      let id = null;
      draft.change((now) => {
        id = edit.add(now.draft, "evidence", evidenceFrom(anchor, label));
        if (id && owner) edit.attachEvidence(now.draft, owner, id);
      });
      if (id === null) announce(t("schreiben.kein_platz"));
      else {
        column.uncover();
        goTo(id);
      }
    };
    const choice = (name, owner) => el("li", {}, el("button", { type: "button", onclick: () => take(owner) }, el("b", {}, name)));
    const dialog = openDialog(t("lesen.als_beleg"), [
      el("p", {}, t("lesen.wofuer")),
      el(
        "ul",
        { class: "r-choices" },
        owners.map(([id, name]) => choice(name, id)),
        choice(t("lesen.noch_nichts"), null),
      ),
    ]);
  }

  /** «R»: ein Regler mehr. */
  function addLever() {
    show("rechnen");
    desk?.focusSearch();
  }

  // ---- Suchen -------------------------------------------------------------------------------------------------------------------------------------

  /** Alle Wörter eines Teils, damit die Suche auch findet, was in einer Antwort oder in einem «Warum so?» steht. */
  const wordsIn = (part) =>
    Object.entries(part)
      .filter(([name, value]) => typeof value === "string" && !["id", "ref", "kind", "step", "url"].includes(name))
      .map(([, value]) => value)
      .join(" ");
  function parts() {
    const { content } = draft;
    const list = [
      ["summary", content.summary],
      ["goal", `${content.goal.text} ${content.goal.why}`],
      ["turning_point", content.turning_point],
      ...edit.idsOf(content).map((id) => [id, wordsIn(edit.find(content, id).part)]),
    ];
    return groupOf(
      "begruendung",
      list.filter(([, text]) => text.trim()),
      ([id, text]) => ({ title: nameOfPart(t, content, id), text, run: () => goTo(id) }),
      { isQuiet: true },
    );
  }
  const commands = () =>
    [
      [t("kopf.notizen"), "N", openNotes],
      [t("kopf.verlauf"), "", openHistory],
      isWritable() && [t("verlauf.jetzigen_benennen"), "Strg S", () => askName({ t, draft })],
      draft.canUndo && isWritable() && [t("finden.zurueck"), "Strg Z", () => turn("undo")],
      isWritable() && [t("tasten.regler"), "R", () => addLever()],
      ...Object.keys(VIEWS).map((name) => [t(`finden_ansicht.${name}`), name === "bild" ? "B" : "", () => show(name)]),
      onShare && [t("kopf.wer_liest"), "", onShare],
      onPublish && [t("kopf.veroeffentlichen"), "", onPublish],
      [t("lage.kopie"), "", () => downloadCopy(draft)],
    ].filter(Boolean);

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

  // Wer das noch nicht darf, erfährt in denselben Fenstern, warum und was es dafür braucht. Nur ein gesperrtes Konto bekommt keine Knöpfe.
  const onShare = may("save") ? inDialog(t("kopf.wer_liest"), "showShare") : null;
  const onPublish = may("save") ? inDialog(t("kopf.veroeffentlichen"), "showSubmit") : null;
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
      open: openNotes,
    },
    onShare,
    onPublish,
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
    if (seen !== draft.content) {
      undoNote = null; // «Zurück» nimmt immer das Letzte zurück
      notes.refresh();
    }
    seen = draft.content;
    head.draw();
    onTitle(draft.title || t("liste.ohne_titel"));
    const { conflicts, title, content } = draft;
    showSituation(situation, situationOf(t, { state: stateNow(), conflicts, title, content, resume }, actions));
    if (reasoning && isWritable() !== canWrite) drawStage();
    else if (!canWrite) showNumbers();
    desk?.follow();
    if (current === "rechnen") column.setBase({ title: titleOfSelection(), content: whyHost, wide: WIDE });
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

  const news = draft.card && showNews({ t, code: draft.card.code, editions: () => draft.card.editions, onDone: head.focusTitle });
  document.body.classList.add("a-open");
  clear(place).append(
    el("div", { class: "a-desk" }, el("div", { class: "a-work" }, situation, news, trouble, progress, past, stage, head.foot), side),
  );
  document.querySelector("main").before(head.node);
  follow();
  arrange();
  await drawStage();
  startDesk();
  return {
    show,
    goTo,
    read,
    notes,
    openNotes,
    parts,
    commands,
    /** Alle Regler für die Suche, sobald sie geladen sind. */
    levers() {
      const openThere = (anchor) => {
        show("rechnen");
        desk.goTo(anchor);
      };
      return (desk?.levers() ?? []).map(({ anchor, name, text, words }) => ({ name, text, words, run: () => openThere(anchor) }));
    },
    /** Wer ein Jahr eintippt, bekommt, was dann ist, und kommt mit Enter in der Grafik dorthin. */
    years: () => ({
      name: "jahr",
      find(typed) {
        if (!/^\d{4}$/.test(typed) || !desk?.hasYear(Number(typed))) return [];
        const anchor = `jahr:${FUND}@${typed}`;
        return [{ title: desk.nameOf(anchor), hint: desk.valueAt(anchor)?.words ?? "", run: () => goTo(anchor) }];
      },
    }),
    addLever,
    focusTitle: head.focusTitle,
    leave() {
      closed = true;
      for (const stop of leaving) stop();
      numbers.stop();
      stopOld();
      desk?.stop();
      selectedPapers?.stop();
      column.setBase(null);
      reasoning?.stop();
      document.removeEventListener("keydown", onKey);
      head.remove();
      column.close();
      document.body.classList.remove("a-open");
    },
  };
}

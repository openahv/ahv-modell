// Schreiben im Bild der Begründung. Dieselbe Ansicht wie zum Lesen, nur dass jeder Satz der Person ein Feld ist und daneben die Knöpfe zum Ordnen stehen.
//
// Alle Eingaben kommen an einer einzigen Stelle an, am Rahmen des Bildes. Was ein Knopf tut, steht an ihm: data-do="up m1". So tut auch ein Knopf das Richtige,
// der schon dastand, bevor sich das Bild darum herum änderte (abgleich.js). Jede Änderung geht durch draft.change() und lässt sich darum zurücknehmen.

import { announce, el, icon } from "../bausteine.js";
import { textsOf } from "../texte.js";
import * as edit from "./bearbeiten.js";
import { arriving, caretToEnd, editable, fitsIn, insertAt, readField, watchPress } from "./feld.js";
import { newPartId } from "./inhalt.js";

const NEW = /^\+([a-z_]+)(?::([a-z]\d+))?\.([a-z_]+)$/; // «+objections:m1.text»: Der Teil entsteht mit dem ersten Buchstaben
const FIRST_FIELD = { steps: "title" }; // sonst «text»
const WHOLE_STAY = { gap: Number.POSITIVE_INFINITY, longest: Number.POSITIVE_INFINITY }; // gehört zum selben Schritt, egal wie lange jemand im Feld war
const NEXT_LEVEL = { null: 1, 1: 2, 2: 3, 3: 4, 4: null };

/** Was die Knöpfe tun. Jede Zeile bekommt den Inhalt und die Wörter hinter dem ersten. Gibt sie eine Kennung zurück, springt der Fokus zu diesem Teil. */
const ACTIONS = {
  up: (content, id) => edit.move(content, id, -1),
  down: (content, id) => edit.move(content, id, 1),
  main: edit.toggleMain,
  rate: (content, id, level) => edit.rate(content, id, Number(level)),
  judge(content, ref) {
    const known = content.assumptions.find((entry) => entry.ref === ref);
    edit.judge(content, ref, NEXT_LEVEL[known?.certainty ?? null]);
  },
  detach: edit.detachEvidence,
  remove: edit.remove,
  fits: edit.writtenFor, // «Stimmt noch»: Der Text gilt auch für den neuen Wert des Reglers
};

/**
 * @param {{ draft: object, root: HTMLElement, follow: () => void, special: Record<string, (...words: string[]) => void>, onLever?: (lever: string, step: string |
 *   null) => void }} setup
 *   follow: zeichnet neu, falls das Bild nicht mehr zum Inhalt passt
 *   special: Knöpfe, die ein Fenster öffnen, zum Beispiel «evidence» und «goal». Sie ändern erst etwas, wenn die Person dort wählt
 *   onLever: Ein Regler soll zu einer anderen Massnahme gehören
 */
export async function startWriting({ draft, root, follow, special, onLever = () => {} }) {
  const t = await textsOf("arbeitsplatz");
  root.tabIndex = -1; // hierhin geht der Fokus, wenn der Teil verschwindet, in dem er war
  let isTyping = false;
  let last = null; // { place, range }: wo zuletzt geschrieben wurde, für «Zahl einfügen»
  const press = watchPress();

  const fields = () => [...root.querySelectorAll("[data-key]")];
  const fieldAt = (place) => fields().find((node) => node.dataset.key === place) ?? null;
  const fieldOf = (node) => node.closest?.("[data-key]") ?? null;
  const placeOf = (node) => node.dataset.key;

  function goTo(place) {
    const node = fieldAt(place) ?? root.querySelector(`[data-spot="${CSS.escape(place)}"] [data-key]`);
    if (!node) return;
    for (let up = node.closest("details"); up; up = up.parentElement.closest("details")) up.open = true;
    node.focus();
    caretToEnd(node);
    node.scrollIntoView?.({ block: "nearest" });
  }

  /** Eine Änderung, die nicht aus einem Feld kommt. Danach steht das neue Bild da. */
  function change(run, options) {
    let result;
    draft.change((now) => {
      result = run(now.draft);
    }, options);
    follow();
    return result;
  }

  // ---- Tippen -------------------------------------------------------------------------------------------------------------------------------

  function onInput({ target }) {
    const node = fieldOf(target);
    if (!node) return;
    if (node.textContent === "" && !node.querySelector("[data-mark]")) node.replaceChildren(); // sonst bliebe ein <br> stehen, und die Frage käme nicht zurück
    const text = readField(node).slice(0, mostAt(placeOf(node))); // beim Zusammensetzen eines Buchstabens hilft onBeforeInput nicht
    const isNew = NEW.exec(placeOf(node));
    if (isNew) {
      if (text) begin(node, isNew, text);
      return;
    }
    isTyping = true;
    draft.change((now) => edit.setText(now.draft, placeOf(node), text), { key: placeOf(node) });
    isTyping = false;
  }

  // Der erste Buchstabe in einem leeren Platz: Der Teil entsteht, und das Feld gehört ab jetzt ihm. Die Schreibmarke bleibt, wo sie ist.
  function begin(node, [, kind, step, field], text) {
    const id = newPartId(kind, draft.content);
    node.dataset.key = `${id}.${field}`;
    const spot = node.closest("[data-spot]");
    if (spot?.dataset.spot.startsWith("+")) spot.dataset.spot = id;
    change((content) => edit.add(content, kind, { id, ...(step ? { step } : {}), [field]: text }), { key: placeOf(node) });
    onFocus({ target: node });
  }

  const mostAt = (place) => (NEW.test(place) ? edit.lengthOfNew(place.replace(NEW, "$1.$3")) : edit.lengthOf(draft.content, place));

  function onBeforeInput(event) {
    const node = fieldOf(event.target);
    if (!node) return;
    if (arriving(event) === "\n" && node.getAttribute("aria-multiline") === "false") {
      event.preventDefault();
      node.blur();
      return;
    }
    const most = mostAt(placeOf(node));
    if (fitsIn(node, event, most)) return;
    event.preventDefault();
    announce(t("schreiben.voll", { zahl: most }));
  }

  // Wer ein leeres neues Feld wieder verlässt, hinterlässt keinen leeren Einwand. Und ein Absatz am Schluss ist kein Text.
  function onLeave({ target, relatedTarget }) {
    const node = fieldOf(target);
    if (!node) return;
    remember(node);
    if (document.activeElement === node) return; // nur das Fenster gewechselt, der Fokus kommt zurück
    const place = placeOf(node);
    const id = place.slice(0, place.lastIndexOf("."));
    const isStillThere = node.closest(`[data-spot="${CSS.escape(id)}"]`)?.contains(relatedTarget) || relatedTarget?.closest?.("dialog");
    const text = edit.textAt(draft.content, place);
    press.after(() => {
      // Ging der Klick auf «Zurück», steht inzwischen etwas anderes da. Daran ändert das Aufräumen nichts, sonst gäbe es kein «Vor» mehr.
      const isSame = edit.textAt(draft.content, place) === text;
      if (isSame && !NEW.test(place) && text !== text.trimEnd()) change((content) => edit.setText(content, place, text.trimEnd()), { key: place });
      if (isSame && !isStillThere && edit.isBlank(draft.content, id)) change((content) => edit.remove(content, id), { key: place, ...WHOLE_STAY });
      follow(); // beim Tippen blieb stehen, was denselben Text noch anderswo zeigt, zum Beispiel die Auswahl «Gehört zu»
    });
  }

  // Neben dem Feld, in dem jemand gerade schreibt, steht ein Knopf für Zahlen des Modells. Er gehört nicht zum Bild, darum lässt ihn abgleich.js stehen.
  const helper = el(
    "button",
    { type: "button", class: "r-number-button", dataset: { extra: "", do: "number" }, title: t("schreiben.zahl") },
    t("schreiben.zahl_kurz"),
  );
  helper.addEventListener("mousedown", (event) => event.preventDefault()); // der Fokus bleibt im Feld
  function onFocus({ target }) {
    const node = fieldOf(target);
    press.after(() => {
      if (node?.getAttribute("aria-multiline") === "true" && !NEW.test(placeOf(node))) node.after(helper);
      else if (target !== helper) helper.remove();
    });
  }

  function remember(node) {
    const selection = getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    last = { place: placeOf(node), range: range && node.contains(range.startContainer) ? range.cloneRange() : null };
  }

  // ---- Knöpfe -------------------------------------------------------------------------------------------------------------------------------

  function onClick({ target }) {
    const button = target.closest?.("[data-do]");
    if (!button || !root.contains(button)) return;
    const [verb, ...words] = button.dataset.do.split(" ");
    const writing = fieldOf(document.activeElement ?? root);
    if (writing) remember(writing);
    if (verb in special) special[verb](...words);
    else if (verb === "add") add(...words);
    else if (verb === "remove") remove(button, ...words);
    else change((content) => ACTIONS[verb](content, ...words));
  }

  function add(kind, step) {
    const id = newPartId(kind, draft.content);
    const key = `${id}.${FIRST_FIELD[kind] ?? "text"}`; // Wer gleich wieder geht, ohne zu schreiben, hinterlässt nicht einmal einen Schritt zum Zurücknehmen
    if (change((content) => edit.add(content, kind, { id, ...(step ? { step } : {}) }), { key })) goTo(id);
    else announce(t("schreiben.kein_platz"));
  }

  function remove(button, id) {
    const around = button.closest("[data-spot]")?.parentElement;
    change((content) => edit.remove(content, id));
    announce(t("schreiben.weg"), { label: t("meldung.rueckgaengig"), run: undo });
    keepFocus(around);
  }

  // Der Knopf oder das Feld mit dem Fokus ist weg. Ohne das hier stünde ein Vorleseprogramm wieder am Anfang der Seite.
  function keepFocus(around = null) {
    if (document.activeElement && document.activeElement !== document.body) return;
    (around?.isConnected ? around.querySelector('[data-do^="add "]') : null)?.focus();
    if (!root.contains(document.activeElement)) root.focus({ preventScroll: true });
  }

  // Die Auswahl «Gehört zu» ist kein Knopf, sie meldet sich mit «change».
  function onChoice({ target }) {
    if (target.dataset?.assign) change((content) => edit.assign(content, target.dataset.assign, target.value || null));
    if (target.dataset?.lever) onLever(target.dataset.lever, target.value || null);
  }

  /** Nimmt die letzte Änderung zurück oder holt sie wieder und zeigt, wo sie war. */
  function turn(way) {
    const place = way === "redo" ? draft.redo() : draft.undo();
    follow();
    if (place) goTo(place);
    keepFocus();
    return place;
  }
  const undo = () => turn("undo");

  // Strg Z gilt überall gleich, auch in einem Feld. Sonst nähme der Browser im Feld etwas anderes zurück als der Knopf im Kopf.
  function onKey(event) {
    const isUndo = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "z";
    const isRedo = event.ctrlKey && !event.altKey && event.key.toLowerCase() === "y";
    if (!isUndo && !isRedo) return;
    event.preventDefault();
    turn(isRedo || event.shiftKey ? "redo" : "undo");
  }

  const listeners = {
    input: onInput,
    beforeinput: onBeforeInput,
    focusin: onFocus,
    focusout: onLeave,
    change: onChoice,
    click: onClick,
    keydown: onKey,
  };
  for (const [name, run] of Object.entries(listeners)) root.addEventListener(name, run);

  // ---- Für die Ansichten ------------------------------------------------------------------------------------------------------------------------

  return {
    t,
    get isTyping() {
      return isTyping;
    },
    /**
     * Ein Feld.
     * @param {string} place zum Beispiel «m1.why» oder «+objections:m1.text» für einen Teil, den es noch nicht gibt
     * @param {string} question die Frage, die im leeren Feld steht
     * @param {unknown} content der Text, mit eingesetzten Zahlen
     * @param {{ single?: boolean, about?: string }} [more] single: eine Zeile. about: wozu das Feld gehört, für ein Vorleseprogramm
     */
    field: (place, question, content, { single = false, about = "" } = {}) =>
      el(
        "div",
        {
          class: "r-write",
          contenteditable: editable(),
          role: "textbox",
          "aria-multiline": String(!single),
          "aria-label": about ? `${question} ${about}` : question,
          "data-question": question,
          dataset: { key: place },
        },
        content,
      ),
    /** Ein Knopf. `task` ist, was er tut, zum Beispiel «remove g48213». */
    button: (task, label, { sign = null, pressed = null, disabled = false, about = "", quiet = false } = {}) =>
      el(
        "button",
        {
          type: "button",
          class: sign ? "r-tool" : `p-link${quiet ? " r-quiet" : ""}`,
          dataset: { do: task },
          "aria-pressed": pressed === null ? null : String(pressed),
          "aria-label": sign || about ? `${label}${about ? `: ${about}` : ""}` : null,
          title: sign ? label : null,
          disabled,
        },
        sign ? icon(sign, 15) : label,
      ),
    change,
    goTo,
    undo: () => turn("undo"),
    redo: () => turn("redo"),
    /** Fügt eine Zahl des Modells dort ein, wo die Person zuletzt schrieb. */
    insert(mark, unit) {
      const node = last && fieldAt(last.place);
      if (!node) return false;
      const chip = el("span", { class: "r-number r-missing", contenteditable: "false", dataset: { mark } }, "…");
      node.focus();
      insertAt(node, last.range, chip, document.createTextNode(unit ? ` ${unit}` : "\u00a0"));
      node.dispatchEvent(new Event("input", { bubbles: true }));
      follow();
      return true;
    },
    stop() {
      press.stop();
      for (const [name, run] of Object.entries(listeners)) root.removeEventListener(name, run);
    },
  };
}

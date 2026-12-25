// Private Notizen auf gelbem Papier: ein leeres Blatt für den gewählten Ort, die Notizen, die es schon gibt, und was sich seither geändert hat. Am
// Arbeitsplatz und auf jeder anderen Seite ist es dasselbe. Wo eine Notiz liegt, weiss notizbuch.js. Was ein Ort ist, steht in anker.js.
//
// Ein Blatt hat keinen Knopf «Speichern». Es entsteht mit dem ersten Buchstaben, und wer es leer verlässt, hinterlässt keines.

import { announce, el } from "../bausteine.js";
import { adaptKeepingFocus } from "./abgleich.js";
import { caretToEnd, editable, fitsIn, readField, watchPress } from "./feld.js";
import { newId } from "../api.js";
import { MOST_LETTERS } from "./notizbuch.js";
import { formatMoment } from "../zahlen.js";
import { dayInWords } from "./verlauf.js";

const AT_ONCE = 30; // so viele stehen da, bis jemand mehr will
const NEW = "+"; // das leere Blatt

/**
 * @typedef {{ anchor: string, label: string, name?: string, document?: string | null, detail?: object | null, seen?: object | null }} Place Ort einer neuen Notiz
 * @typedef {{ kind: "wert" | "satz" | "satz_weg" | "satz_mehrmals" | "ort_weg", was?: string, now?: string, fits?: object }} News was sich am Ort geändert hat.
 *   fits: was die Notiz annimmt, wenn die Person «Passt noch» sagt
 */

/**
 * @param {HTMLElement} host
 * @param {{ t: Function, notebook: object, model: { version: string, commit: string }, mayWrite: boolean, groups: { name: string, has: (note: object) => boolean }[],
 *   place?: Place | null, places?: (() => Place[]) | null, news?: (note: object) => News | null, onGo: (note: object) => void, onUse?: ((note: object) => void) | null,
 *   onRemove?: (undo: () => void) => void }} setup groups: die Auswahl über der Liste, zum Beispiel «Dieser Vorschlag» und «Alle». Jeder Name steht bei den Sätzen
 *   places: Orte zum Auswählen. Dann steht statt des Namens eine Auswahl über dem leeren Blatt
 *   Ohne Auswahl (groups leer) stehen nur die Notizen zum gewählten Ort da. isNamed: Der Name des Orts steht auch dann darüber
 * @returns {{ choose: (place: Place | null) => void, write: () => void, goTo: (id: string) => void, draw: () => void, stop: () => void }} write: der Fokus
 *   geht ins leere Blatt
 */
export function showNotes(
  host,
  { t, notebook, model, mayWrite, groups, place = null, places = null, isNamed = false, news = () => null, onGo, onUse = null, onRemove = () => {} },
) {
  let chosen = place;
  let group = groups[0]?.name;
  let most = AT_ONCE;
  let isTyping = false;
  let isDrawing = false; // nimmt das Zeichnen ein Feld mit dem Fokus weg, meldet Chrome mittendrin «focusout»
  let before = null; // die Notiz, wie sie war, bevor jemand hineinschrieb
  const press = watchPress();
  // Kennung -> Rang. Solange die Liste offen ist, springt keine Notiz an den Anfang, nur weil jemand daran schreibt. Was dazukommt, steht oben.
  const ranks = new Map();
  const frame = el("div", { class: "n-notes", tabindex: -1 });

  const ordered = () => {
    const { all } = notebook;
    for (const note of all.toReversed()) if (!ranks.has(note.id)) ranks.set(note.id, ranks.size);
    return all.sort((a, b) => ranks.get(b.id) - ranks.get(a.id));
  };
  const labelOf = (note) => note.anchor_label || t("blatt.ohne_ort");
  const isAtPlace = (note) =>
    chosen !== null && note.anchor === chosen.anchor && (note.document === null || !chosen.document || note.document === chosen.document);

  // ---- Zeichnen -----------------------------------------------------------------------------------------------------------------------------

  const button = (task, label, { about = null, kind = "p-link", pressed = null } = {}) =>
    el(
      "button",
      {
        type: "button",
        class: kind,
        dataset: { do: task },
        "aria-label": about && `${label}: ${about}`,
        "aria-pressed": pressed === null ? null : String(pressed),
      },
      label,
    );
  /** @param {string} question steht im leeren Feld @param {string} label der ganze Name, für ein Vorleseprogramm */
  const field = (key, question, label, text) =>
    el(
      "div",
      {
        class: "n-text",
        contenteditable: editable(),
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": label,
        "data-question": question,
        dataset: { key },
      },
      text,
    );

  /** Wozu gehört die neue Notiz? Ein markierter Satz steht zuoberst, dann kommt, was es auf der Seite gibt. */
  function placeChoice() {
    const list = places();
    const known = list.some(({ anchor }) => anchor === chosen.anchor) ? list : [chosen, ...list];
    return el(
      "label",
      { class: "n-choice" },
      el("span", {}, t("notizen.wozu")),
      el(
        "select",
        { dataset: { choice: "" } },
        known.map(({ anchor, label, name = label }) => el("option", { value: anchor, selected: anchor === chosen.anchor }, name)),
      ),
    );
  }

  function newsNode(note) {
    const found = news(note);
    if (found === null) return null;
    return el(
      "div",
      { class: "n-news" },
      el("p", {}, t(`seither.${found.kind}`, { damals: found.was, heute: found.now })),
      found.fits && mayWrite ? button(`fits ${note.id}`, t("seither.passt"), { about: labelOf(note) }) : null,
    );
  }

  /** Der Satz, an dem sie hängt. Hat er sich geändert, sagt es newsNode(). */
  const quoteNode = (note) =>
    note.anchor_detail?.quote && news(note) === null ? el("p", { class: "n-quote" }, `«${note.anchor_detail.quote}»`) : null;

  // Bei den Notizen zum gewählten Ort steht der Ort schon darüber.
  const paper = (note, isUnderPlace = false) =>
    el(
      "li",
      { class: "n-paper", dataset: { spot: note.id } },
      isUnderPlace
        ? null
        : el(
            "button",
            { type: "button", class: "n-place", dataset: { do: `go ${note.id}` }, title: t("blatt.zum_ort", { ort: labelOf(note) }) },
            labelOf(note),
          ),
      quoteNode(note),
      mayWrite ? field(note.id, t("blatt.text"), t("blatt.neu", { ort: labelOf(note) }), note.body) : el("p", { class: "n-text" }, note.body),
      newsNode(note),
      el(
        "div",
        { class: "n-foot" },
        el("span", { class: "p-hint", title: formatMoment(note.updated_at) }, dayInWords(t, note.updated_at)),
        onUse && mayWrite ? button(`use ${note.id}`, t("blatt.begruendung"), { about: labelOf(note) }) : null,
        mayWrite ? button(`remove ${note.id}`, t("blatt.loeschen"), { about: labelOf(note) }) : null,
      ),
    );

  function draw() {
    if (isDrawing) return;
    isDrawing = true;
    try {
      drawAll();
    } finally {
      isDrawing = false;
    }
  }
  function drawAll() {
    const all = ordered();
    const here = all.filter(isAtPlace);
    const others = all.filter((note) => !here.includes(note));
    const changed = others.filter((note) => news(note) !== null);
    const choices = groups.length
      ? [...groups.map(({ name, has }) => [name, others.filter(has)]), ...(changed.length ? [["geaendert", changed]] : [])]
      : [];
    const [name = null, list = []] = choices.find(([one]) => one === group) ?? choices[0] ?? [];
    adaptKeepingFocus(
      frame,
      el(
        "div",
        { class: "n-notes", tabindex: -1 },
        chosen
          ? el(
              "section",
              { class: "n-here", dataset: { spot: "hier" } },
              places ? placeChoice() : el("h3", {}, groups.length || isNamed ? t("notizen.hier", { ort: chosen.label }) : t("notizen.titel")),
              chosen.detail ? el("p", { class: "n-quote" }, `«${chosen.detail.quote}»`) : null,
              mayWrite
                ? el(
                    "div",
                    { class: "n-paper n-new", dataset: { spot: NEW } },
                    field(NEW, t("blatt.schreiben"), t("blatt.neu", { ort: chosen.label }), ""),
                  )
                : null,
              here.length
                ? el(
                    "ul",
                    { class: "n-list" },
                    here.map((note) => paper(note, true)),
                  )
                : null,
              !here.length && !mayWrite ? el("p", { class: "p-empty" }, t("notizen.leer")) : null,
            )
          : null,
        groups.length === 0
          ? null
          : el(
              "section",
              { dataset: { spot: "liste" } },
              chosen && others.length ? el("h3", {}, t("notizen.andere")) : null,
              others.length
                ? el(
                    "div",
                    { class: "n-groups", role: "group", "aria-label": t("notizen.auswahl") },
                    choices.map(([one, { length }]) =>
                      button(`group ${one}`, t(`notizen.${one}`, { zahl: length }), { kind: "n-group", pressed: one === name }),
                    ),
                  )
                : null,
              list.length
                ? el(
                    "ul",
                    { class: "n-list" },
                    list.slice(0, most).map((note) => paper(note)),
                  )
                : null,
              list.length > most ? button("more", t("notizen.mehr"), { kind: "knopf-leise p-small" }) : null,
              !others.length && !chosen ? el("p", { class: "p-empty" }, t("notizen.leer")) : null,
            ),
        fullNode(),
        el("p", { class: "p-hint" }, t("notizen.privat")),
      ),
    );
  }

  /** Hat eine Notiz im Konto keinen Platz mehr, steht hier, wo sie jetzt liegt und was hilft. */
  function fullNode() {
    const { problem, place } = notebook.state;
    if (problem?.code !== "too_large") return null;
    const where = t(place === "device" ? "konto_voll.geraet" : "konto_voll.fenster");
    return el("p", { class: "hinweis", role: "status" }, `${t(problem.field === "notes" ? "konto_voll.notizen" : "konto_voll.platz")} ${where}`);
  }

  // ---- Schreiben ------------------------------------------------------------------------------------------------------------------------------

  const fieldOf = (target) => target.closest?.("[data-key]") ?? null;
  const fieldAt = (key) => [...frame.querySelectorAll("[data-key]")].find((node) => node.dataset.key === key) ?? null;

  function onInput({ target }) {
    const node = fieldOf(target);
    if (!node) return;
    if (node.textContent === "") node.replaceChildren(); // sonst bliebe ein <br> stehen, und die Frage käme nicht zurück
    const body = readField(node).slice(0, MOST_LETTERS);
    if (node.dataset.key === NEW) {
      if (body) begin(node, body);
      return;
    }
    isTyping = true;
    notebook.write({ id: node.dataset.key, body });
    isTyping = false;
  }

  // Der erste Buchstabe: Die Notiz entsteht, und das Feld gehört ab jetzt ihr. Darunter liegt danach wieder ein leeres Blatt.
  function begin(node, body) {
    const { anchor, label, document = null, detail = null, seen = null } = chosen;
    const id = newId();
    node.dataset.key = id;
    node.parentElement.dataset.spot = id;
    before = null;
    notebook.write({ id, anchor, anchor_label: label.slice(0, 200), anchor_detail: detail, document, seen, model, body });
    fieldAt(id)?.scrollIntoView?.({ block: "nearest" }); // darüber liegt jetzt das neue leere Blatt
  }

  function onBeforeInput(event) {
    const node = fieldOf(event.target);
    if (!node || fitsIn(node, event, MOST_LETTERS)) return;
    event.preventDefault();
    announce(t("blatt.voll", { zahl: MOST_LETTERS }));
  }

  function onFocus({ target }) {
    const node = fieldOf(target);
    if (node) before = notebook.get(node.dataset.key);
  }

  function onLeave({ target, relatedTarget }) {
    const node = fieldOf(target);
    if (!node || isDrawing || node.dataset.key === NEW || document.activeElement === node) return;
    const id = node.dataset.key;
    const was = before;
    press.after(() => {
      if (notebook.get(id)?.body.trim() === "") {
        if (was?.body.trim()) notebook.write({ id, body: was.body }); // Wer das zurückholt, will den Text von vorhin
        remove(id, was !== null, relatedTarget);
      }
      draw();
    });
  }

  /** @param {Element | null} [next] wohin der Fokus ohnehin geht. Bleibt das stehen, nimmt ihn niemand weg */
  function remove(id, isWorthTelling = true, next = null) {
    const back = notebook.remove(id);
    draw();
    if (!next?.isConnected && !frame.contains(document.activeElement)) frame.focus({ preventScroll: true });
    if (!isWorthTelling) return;
    const undo = () => {
      const again = back();
      draw();
      fieldAt(again)?.focus();
    };
    onRemove(undo);
    announce(t("blatt.geloescht"), { label: t("meldung.rueckgaengig"), run: undo });
  }

  const tasks = {
    go: (id) => onGo(notebook.get(id)),
    use: (id) => onUse(notebook.get(id)),
    fits: (id) => notebook.write({ id, ...news(notebook.get(id)).fits }),
    group(name) {
      group = name;
      most = AT_ONCE;
      draw();
    },
    more() {
      most += AT_ONCE;
      draw();
    },
  };
  function onClick({ target }) {
    const [verb, word] = target.closest?.("[data-do]")?.dataset.do.split(" ") ?? [];
    if (verb === "remove") remove(word);
    else if (verb) tasks[verb](word);
  }

  function onChoice({ target }) {
    if (target.dataset?.choice === undefined) return;
    chosen = places().find(({ anchor }) => anchor === target.value) ?? chosen;
    draw();
  }

  const listeners = { change: onChoice, input: onInput, beforeinput: onBeforeInput, focusin: onFocus, focusout: onLeave, click: onClick };
  for (const [name, run] of Object.entries(listeners)) frame.addEventListener(name, run);
  const unsubscribe = notebook.subscribe(() => isTyping || draw());

  host.append(frame);
  draw();
  const write = () => {
    const node = fieldAt(NEW);
    node?.focus();
    if (node) caretToEnd(node);
  };
  return {
    choose(next) {
      chosen = next;
      draw();
    },
    write,
    /** Der Fokus geht in diese Notiz. */
    goTo(id) {
      const node = fieldAt(id);
      node?.focus();
      if (node) caretToEnd(node);
      node?.scrollIntoView?.({ block: "nearest" });
    },
    draw,
    stop() {
      press.stop();
      unsubscribe();
    },
  };
}

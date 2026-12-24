// Der Kopf eines offenen Vorschlags: Titel, wer ihn lesen kann, ob alles gespeichert ist, zurück und vor. Er steht an der Stelle des grossen Seitenkopfs,
// damit für die Arbeit mehr Platz bleibt. Suchen, Hilfe und das Konto ziehen für diese Zeit hierher um und nachher wieder zurück.

import { announce, el, icon, switcher } from "../bausteine.js";
import { formatMoment } from "../zahlen.js";
import { TITLE_LENGTH } from "./inhalt.js";

/** Wo liegt das Neuste? Ein Wort für den Kopf und der ganze Satz dazu, wenn jemand darauf drückt. */
export function savedWords(t, { place, busy, problem, savedAt, gone, readOnly }) {
  if (gone) return { sign: "wait", word: t("stand.papierkorb"), sentence: t("lage.papierkorb_text") };
  if (place === "account" && savedAt === null) return { sign: "ok", word: t("stand.neu"), sentence: t("stand.neu_satz") };
  if (place === "account") return { sign: "ok", word: t("stand.gespeichert"), sentence: t("stand.konto_satz", { zeit: formatMoment(savedAt) }) };
  if (readOnly) return { sign: "wait", word: t("stand.anderswo"), sentence: t("lage.anderswo_text") };
  if (busy) return { sign: "busy", word: t("stand.unterwegs"), sentence: t(`stand.unterwegs_${place === "device" ? "geraet" : "fenster"}`) };
  const where = place === "device" ? "geraet" : "fenster";
  return { sign: "wait", word: t(`stand.nur_${where}`), sentence: t(problem ? `stand.nur_${where}_satz` : `stand.unterwegs_${where}`) };
}

// Knöpfe, die schon im grossen Kopf stehen. Sie behalten alles, was sie können, sie stehen nur woanders.
const BORROWED = ["#suche-auf", "#p-help", ".p-account"];
function borrow(place) {
  const homes = BORROWED.map((name) => document.querySelector(name))
    .filter(Boolean)
    .map((node) => {
      const mark = document.createComment("");
      node.before(mark);
      place.append(node);
      return () => mark.replaceWith(node);
    });
  return () => {
    for (const bringBack of homes) bringBack();
  };
}

/**
 * @param {{ t: Function, draft: object, views: string[], view: string, onView: (view: string) => void, onUndo: () => void, onRedo: () => void,
 *   onHistory: () => void, onShare: (() => void) | null, onPublish: (() => void) | null }} setup
 * @returns {{ node: HTMLElement, foot: HTMLElement, draw: () => void, show: (view: string) => void, focusTitle: () => void, remove: () => void }}
 */
export function showHead({ t, draft, views, view, onView, onUndo, onRedo, onHistory, onShare, onPublish }) {
  const title = el("input", {
    class: "a-title",
    type: "text",
    maxlength: TITLE_LENGTH,
    placeholder: t("kopf.titel"),
    "aria-label": t("kopf.titel"),
    autocomplete: "off",
  });
  title.addEventListener("input", () =>
    draft.change(
      (now) => {
        now.title = title.value;
      },
      { key: "title" },
    ),
  );
  title.addEventListener("keydown", (event) => {
    if (event.key === "Enter") title.blur();
  });

  const button = (name, label, run, keys) =>
    el("button", { type: "button", class: "a-icon", title: label, "aria-label": label, "aria-keyshortcuts": keys, onclick: run }, icon(name, 19));
  const undo = button("back", t("kopf.zurueck"), onUndo, "Control+Z");
  const redo = button("forward", t("kopf.vor"), onRedo, "Control+Shift+Z");
  const saved = el("button", { type: "button", class: "a-saved" }, el("i", {}), el("span", {}));
  saved.addEventListener("click", () => {
    announce(savedWords(t, draft.state).sentence);
    if (draft.state.place !== "account") draft.resume();
  });
  const shareButton = () =>
    el("button", { type: "button", class: "a-share", title: t("kopf.wer_liest"), onclick: onShare, disabled: onShare === null });
  const publishButton = () =>
    onPublish && el("button", { type: "button", class: "knopf p-small a-publish", onclick: onPublish }, t("kopf.veroeffentlichen"));
  const share = shareButton();
  // Auf dem Handy hat das im Kopf keinen Platz und steht am Schluss der Seite.
  const shareBelow = shareButton();
  const foot = el("div", { class: "a-foot" }, el("span", {}, t("kopf.wer_liest")), shareBelow, publishButton());
  let choices = null;
  const choose = (now) =>
    switcher(
      views.map((name) => [name, t(`ansicht.${name}`)]),
      now,
      onView,
      t("ansicht.name"),
    );
  choices = choose(view);

  const tools = el("div", { class: "a-tools" });
  const node = el(
    "div",
    { class: "a-head" },
    el(
      "a",
      { class: "a-home", href: "/", title: t("kopf.start") },
      el("img", { src: `${document.body.dataset.root}bild/zeichen.svg`, alt: t("kopf.start"), width: 28, height: 28 }),
    ),
    el("a", { class: "a-icon", href: "#", title: t("kopf.liste"), "aria-label": t("kopf.liste") }, icon("left", 19)),
    title,
    share,
    saved,
    choices,
    el("div", { class: "a-steps" }, undo, redo, button("clock", t("kopf.verlauf"), onHistory, "Control+S")),
    publishButton(),
    tools,
  );
  const bringBack = borrow(tools);

  const draw = () => {
    const { state, canUndo, canRedo, card } = draft;
    if (title.value !== draft.title) title.value = draft.title;
    title.readOnly = state.readOnly || state.gone;
    undo.disabled = !canUndo || state.readOnly;
    redo.disabled = !canRedo || state.readOnly;
    const { sign, word } = savedWords(t, state);
    saved.dataset.sign = sign;
    saved.lastChild.textContent = word;
    for (const one of [share, shareBelow]) one.textContent = t(`status.${card?.status ?? "private"}`);
  };
  draw();
  return {
    node,
    foot,
    draw,
    show(now) {
      const fresh = choose(now);
      choices.replaceWith(fresh);
      choices = fresh;
    },
    focusTitle: () => title.focus(),
    remove() {
      bringBack();
      node.remove();
    },
  };
}

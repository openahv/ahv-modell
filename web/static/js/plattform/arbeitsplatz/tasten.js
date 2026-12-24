// Tastenkürzel am Arbeitsplatz. Die mit Strg gelten immer. Einzelne Buchstaben gelten nie, während jemand schreibt, und lassen sich abschalten: Wer mit der
// Stimme bedient, löst sie sonst aus Versehen aus.

import { el, openDialog } from "../bausteine.js";
import { isOwnDevice } from "../sitzung.js";

const NAME = "openahv.kuerzel";
const shelf = () => (isOwnDevice() ? localStorage : sessionStorage); // auf einem fremden Gerät bleibt nichts zurück
export function lettersOn() {
  try {
    return shelf().getItem(NAME) !== "aus";
  } catch {
    return true;
  }
}
function setLetters(isOn) {
  try {
    if (isOn) shelf().removeItem(NAME);
    else shelf().setItem(NAME, "aus");
  } catch {
    // Der Browser speichert nichts. Dann gilt es bis zum nächsten Laden nicht
  }
}

const isWriting = (target) => target?.closest?.("input, textarea, select, dialog, [contenteditable]:not([contenteditable=false])");

/**
 * @param {Record<string, () => void>} letters zum Beispiel { n: neueNotiz, "?": hilfe }
 * @param {Record<string, () => void>} controls mit Strg oder Cmd, zum Beispiel { k: suchen }
 * @returns {() => void} hört auf
 */
export function listenToKeys(letters, controls) {
  // Am Fenster und früh, damit die Suche der ganzen Seite nicht auch noch aufgeht.
  function onKey(event) {
    const key = event.key?.toLowerCase();
    const isControl = event.ctrlKey || event.metaKey;
    const run = event.altKey
      ? null
      : isControl
        ? event.shiftKey
          ? null
          : controls[key]
        : isWriting(event.target) || !lettersOn()
          ? null
          : letters[key];
    if (!run || (isControl && document.querySelector("dialog[open]"))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    run();
  }
  addEventListener("keydown", onKey, true);
  return () => removeEventListener("keydown", onKey, true);
}

/** Die Liste aller Kürzel, mit dem Schalter für die einzelnen Buchstaben. @param {[string, string][]} pairs Taste und was sie tut */
export function showKeys(t, pairs) {
  const box = el("input", { type: "checkbox", checked: lettersOn(), onchange: () => setLetters(box.checked) });
  openDialog(t("tasten.titel"), [
    el(
      "dl",
      { class: "a-keys" },
      pairs.map(([key, what]) => el("div", {}, el("dt", {}, el("kbd", {}, key)), el("dd", {}, what))),
    ),
    el("label", { class: "a-check" }, box, el("span", {}, t("tasten.buchstaben"))),
    el("p", { class: "p-hint" }, t("tasten.beim_schreiben")),
  ]);
}

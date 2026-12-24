// Ein Fall zu einer Person: bestätigen mit der Prüfkarte, neue Angaben übernehmen, neuen Text im Profil lesen.

import { clear, el } from "../bausteine.js";

/**
 * @param {object} page wie in seite.js
 * @param {HTMLElement} host
 * @param {"verification" | "profile" | "text_check"} kind
 * @param {string} id Kennung der Person
 * @param {{ now: () => Date, quiet: boolean, finished: (said: string) => void, signal: AbortSignal }} more
 */
export async function showPersonCase({ t }, host, _kind, _id, _more) {
  clear(host).append(el("p", { class: "p-hint" }, t("eingang.andere_art")));
}

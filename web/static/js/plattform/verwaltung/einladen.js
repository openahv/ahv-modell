// Fachpersonen an ihre öffentliche Adresse einladen, offene Einladungen sehen und zurücknehmen.

import { el } from "../bausteine.js";

/** Ein Teil der Verwaltung, siehe seite.js. */
export function invite({ t }, host) {
  host.append(el("h2", {}, t("teil.einladen")));
  return () => {};
}

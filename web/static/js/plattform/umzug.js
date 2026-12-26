// OpenAHV hat eine neue Adresse, und jemand öffnet noch die alte. Was die Person im Rechner gespeichert hat, gehört im Browser zur Adresse: Die neue sieht
// es nicht. Darum bietet diese Seite an, es im Link mitzunehmen. Es steht hinter dem «#», und das schickt der Browser an keinen Server.
//
// Wer hier nichts gespeichert hat, landet ohne Halt auf derselben Seite unter der neuen Adresse.

import { shareHash, solutions, talk } from "../speicher.js";
import { el, openDialog, ready } from "./bausteine.js";
import { textsOf } from "./texte.js";

/** @param {string} address die neue Adresse, ohne Schrägstrich am Ende */
export async function moveOn(address) {
  const list = solutions();
  const { pathname, search, hash } = location;
  const same = `${address}${pathname}${search}${hash}`;
  if (!list.length) {
    location.replace(same);
    return;
  }
  const { title, lead, author } = talk();
  const [t, packed] = await Promise.all([textsOf("umzug"), shareHash(list, { title, lead, author }), ready()]);
  const { host } = new URL(address);
  openDialog(
    t("umzug.titel"),
    [
      el("p", {}, t(list.length === 1 ? "umzug.text_eine" : "umzug.text", { adresse: host, zahl: list.length })),
      el("p", {}, t("umzug.wie")),
      el(
        "div",
        { class: "p-buttons" },
        el("a", { class: "knopf", href: `${address}/vorstellen.html#${packed}` }, t("umzug.mitnehmen")),
        el("a", { class: "knopf-leise", href: same }, t("umzug.ohne")),
      ),
    ],
    { keep: true },
  );
}

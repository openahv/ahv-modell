// Die Suche im Kopf, wenn die Plattform an ist: dieselben Treffer wie auf der Seite «Fragen», als Liste von Links. Das Fenster dafür gehört kopf.js.

import { clear, el, fromStage } from "../bausteine.js";
import { textsOf } from "../texte.js";
import { findHits, hitContent, summary } from "./ansicht.js";
import { knowledge, LONGEST, opensHere } from "./suchlogik.js";

const HITS = 8;
let latest = 0; // die Nummer der letzten Suche: Eine langsame ältere überschreibt nie eine neuere

const addressOf = (page, values) => `${document.body.dataset.root ?? ""}${page}#${new URLSearchParams(values)}`;

/**
 * Zeigt die Treffer zu dem, was im Feld steht.
 * @param {HTMLElement} host Platz für die Treffer, wird geleert
 * @param {HTMLElement} status Zeile darüber, ein Vorleseprogramm liest sie vor
 * @param {string} typed
 */
export async function showHits(host, status, typed) {
  const text = typed.slice(0, LONGEST);
  latest += 1;
  const mine = latest;
  const t = await textsOf("fragen");
  const loaded = await knowledge().then(
    () => true,
    () => false,
  );
  const result = text ? await findHits(text, document.body.dataset.page, HITS) : { hits: [], exact: true };
  if (mine !== latest) return;
  // Eine Antwort oder eine Zahl geht auf der Seite «Fragen» auf, alles andere dort, wohin der Treffer führt.
  const target = (hit) => (opensHere(hit) ? addressOf("fragen.html", { frage: text, stelle: hit.id }) : hit.link);
  clear(host);
  if (result.hits.length)
    host.append(
      el(
        "ul",
        {},
        result.hits.map((hit) => el("li", {}, el("a", { href: target(hit) }, hitContent(t, hit)))),
      ),
    );
  if (text && fromStage(3))
    host.append(
      el("p", { class: "q-more" }, el("a", { href: addressOf("vorschlaege", { suche: text }) }, t("fragen.in_vorschlaegen", { wort: text }))),
    );
  if (!loaded) status.textContent = t("fragen.laedt_nicht");
  else status.textContent = text ? summary(t, result) : t("fragen.leer");
}

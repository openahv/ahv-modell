// Die Suche im Kopf, wenn die Plattform an ist: dieselben Treffer wie auf der Seite «Fragen», als Liste von Links. Das Fenster dafür gehört kopf.js.

import { knowledge, searchSite } from "../../suchlogik.js";
import { clear, el, fromStage } from "../bausteine.js";
import { textsOf } from "../texte.js";
import { hitContent } from "./ansicht.js";

const HITS = 8;
let latest = 0; // die Nummer der letzten Suche: Eine langsame ältere überschreibt nie eine neuere

const addressOf = (page, name, text) => `${document.body.dataset.root ?? ""}${page}#${new URLSearchParams({ [name]: text })}`;

/**
 * Zeigt die Treffer zu dem, was im Feld steht.
 * @param {HTMLElement} host Platz für die Treffer, wird geleert
 * @param {HTMLElement} status Zeile darüber, ein Vorleseprogramm liest sie vor
 * @param {string} text
 */
export async function showHits(host, status, text) {
  latest += 1;
  const mine = latest;
  const t = await textsOf("fragen");
  const loaded = await knowledge().then(
    () => true,
    () => false,
  );
  const hits = text ? await searchSite(text, document.body.dataset.page, { count: HITS }) : [];
  if (mine !== latest) return;
  // Eine fertige Antwort steht auf der Seite «Fragen», alles andere dort, wohin der Treffer führt.
  const target = (hit) => (hit.kind === "answer" ? addressOf("fragen.html", "frage", hit.title) : hit.link);
  clear(host);
  if (hits.length)
    host.append(
      el(
        "ul",
        {},
        hits.map((hit) => el("li", {}, el("a", { href: target(hit) }, hitContent(t, hit)))),
      ),
    );
  if (text && fromStage(3))
    host.append(el("p", { class: "q-more" }, el("a", { href: addressOf("vorschlaege", "suche", text) }, t("fragen.in_vorschlaegen", { wort: text }))));
  if (!loaded) status.textContent = t("fragen.laedt_nicht");
  else if (!text) status.textContent = t("fragen.leer");
  else if (!hits.length) status.textContent = t("fragen.nichts");
  else status.textContent = hits.length === 1 ? t("fragen.ein_treffer") : t("fragen.treffer", { zahl: hits.length });
}

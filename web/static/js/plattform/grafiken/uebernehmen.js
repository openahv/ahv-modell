// Veröffentlichte Vorschläge in einen Vortrag übernehmen. Der Knopf «In einen Vortrag» im Vergleich und auf der Seite eines Vorschlags führt hierher, mit
// «#vorschlaege=K7M2QX/2,R4TW8H/1». Die Person wählt einen neuen oder einen vorhandenen Vortrag. Dort steht dann eine Folie mehr: der Verlauf des Fonds mit
// geltendem Recht und mit jedem Vorschlag, in der Reihenfolge des Vergleichs. Niemand tippt eine Zahl.

import { call, callAll } from "../api.js";
import { announce, el, notOurs, patiently } from "../bausteine.js";
import { fundOf, LENGTH, MOST, newPart, newSlide, offerOf, runsIn } from "./regeln.js";

const WAY = /^#vorschlaege=([\w/,%-]+)$/i;
const ONE = /^[2-9A-HJKMNP-TV-Z]{6}\/[1-9]\d{0,3}$/;

/** Was die Adresse mitbringt, höchstens so viele, wie neben dem geltenden Recht Platz haben. @returns {string[]} «K7M2QX/2» */
export function wantedFrom(hash) {
  const parts = (WAY.exec(hash)?.[1] ?? "").replaceAll(/%2C/gi, ",").replaceAll(/%2F/gi, "/").toUpperCase().split(",");
  return [...new Set(parts.filter((part) => ONE.test(part)))].slice(0, MOST.series - 1);
}

/** Die neue Folie. In ihr steht nur, welche Vorschläge es sind. Titel, Name und Zahlen holt stand.js jedes Mal von dort. */
export function proposalSlide(t, wanted, offers) {
  const series = [
    {
      id: newPart("series"),
      ref: fundOf(offers).ref,
      label: t("vorschlagsfolie.recht").slice(0, LENGTH.label),
      setting: { scenario: "base", values: {} },
    },
  ];
  for (const one of wanted) series.push({ id: newPart("series", series), ref: `vorschlag:${one}` });
  const { from, to } = offerOf(offers, series.at(-1).ref);
  return {
    ...newSlide("chart"),
    title: t("vorschlagsfolie.titel"),
    chart: { format: 1, form: "line", title: "", x: { from, to }, series, marks: [] },
  };
}

/**
 * Fragt, in welchen Vortrag die Vorschläge sollen.
 * @param {HTMLElement} place
 * @param {{ t: Function, wanted: string[], mayWrite: boolean }} setup
 * @returns {Promise<string>} die Kennung des Vortrags oder «neu». Wählt niemand etwas, kommt nie eine Antwort
 */
export function chooseDeck(place, { t, wanted, mayWrite }) {
  const load = async () => {
    // Verborgen oder gelöscht seit dem Vergleich: Das soll jemand hier erfahren und nicht erst auf einer leeren Folie
    const read = (one) => {
      const [code, edition] = one.split("/");
      return call("GET", `/public/documents/${code}?edition=${edition}`).catch((error) => {
        if (["not_found", "gone"].includes(error.code)) return {};
        throw error;
      });
    };
    const [views, decks] = await Promise.all([Promise.all(wanted.map(read)), callAll("/documents?kind=deck")]);
    return { views, decks };
  };
  return new Promise((resolve) => {
    const button = (label, id, isMain = false) => el("button", { type: "button", class: isMain ? "knopf" : null, onclick: () => resolve(id) }, label);
    patiently(place, load, ({ views, decks }) => {
      const isThere = views.every((view) => view.result);
      return [
        el("h2", {}, t("uebernehmen.titel")),
        el(
          "ul",
          {},
          views.map((view, index) =>
            el(
              "li",
              {},
              view.result
                ? [el("strong", {}, view.title), ". ", notOurs(view.author.name)]
                : t("uebernehmen.weg", { kennung: wanted[index].split("/")[0] }),
            ),
          ),
        ),
        !mayWrite
          ? el("p", { class: "hinweis" }, t("uebernehmen.gesperrt"))
          : isThere
            ? [
                el("p", {}, t("uebernehmen.text")),
                el("p", {}, button(t("meine_vortraege.neu"), "neu", true)),
                decks.length
                  ? [
                      el("h3", {}, t("uebernehmen.vorhandener")),
                      el(
                        "div",
                        { class: "gw-choices" },
                        el(
                          "ul",
                          {},
                          decks.map(({ id, title }) => el("li", {}, button(title || t("titel.ohne"), id))),
                        ),
                      ),
                    ]
                  : null,
              ]
            : el("p", {}, el("a", { class: "knopf-leise", href: "/vorschlaege" }, t("uebernehmen.andere"))),
      ];
    });
  });
}

/** Legt die Folie in den offenen Vortrag, hinter alle anderen. @returns {string | null} ihre Kennung. null: Sie hat keinen Platz mehr, und die Seite sagt es */
export function addSlide(t, draft, slide) {
  if (draft.content.slides.length >= MOST.slides) {
    announce(t("uebernehmen.voll", { zahl: MOST.slides }));
    return null;
  }
  // Sonst nähme der Server den ganzen Vortrag nicht mehr an
  if (runsIn({ slides: [...draft.content.slides, slide] }) > MOST.runs) {
    announce(t("uebernehmen.zu_viele", { zahl: MOST.runs }));
    return null;
  }
  draft.change((now) => now.draft.slides.push(slide));
  announce(t("uebernehmen.fertig"));
  return slide.id;
}

/** Wer kein Konto hat, sieht unter «Dafür braucht es ein Konto», was dann geht und wie man eines bekommt. */
export function tellVisitors(place, t) {
  if (!place.querySelector('a[href^="/anmelden"]')) return; // Dort steht etwas anderes, zum Beispiel dass die Verbindung fehlt
  place.append(el("p", {}, t("zugang.text"), " ", el("a", { href: "/konto-erstellen" }, t("zugang.erstellen"))));
}

/** Ein Konto ohne bestätigte Person kann alles ausser teilen und veröffentlichen. */
export const forUnconfirmed = (t, member) =>
  member.can.includes("publish") || !member.can.includes("save")
    ? null
    : el("p", { class: "p-hint gw-about" }, t("zugang.unbestaetigt"), " ", el("a", { href: "/konto" }, t("zugang.bestaetigen")));

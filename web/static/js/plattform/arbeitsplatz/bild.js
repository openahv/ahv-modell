// Die Begründung eines Vorschlags. Ein Inhalt, mehrere Ansichten: das Bild zum Verstehen, der Text zum Drucken und Vorlesen, am Arbeitsplatz die Fragen zum
// Schreiben. Weiss rechnet OpenAHV, sandfarben schreibt die Person.
//
//   const reasoning = await showReasoning(host, content, result, { author: "Beispielperson A" });
//   reasoning.show("text");        reasoning.update(content, result);
//
// Eine Lücke steht als Lücke da: «Dazu steht nichts» (W-15). Was das Modell nicht rechnet, heisst «nicht gerechnet», und niemand kann es überschreiben.
// Das Aussehen steht in css/plattform/begruendung.css. Die Seite nennt es im Kopf unter «style».

import { clear, el, ready, switcher } from "../bausteine.js";
import { loadData } from "../daten.js";
import { textsOf } from "../texte.js";
import { scaleOf } from "./balken.js";
import { below } from "./darunter.js";
import { sheet } from "./tafel.js";
import { showText } from "./text.js";
import { payersOf, readResult } from "./werte.js";

function showPicture(ctx) {
  const { t, values } = ctx;
  const { year, law, whole, rows } = values;
  const stops = [law.months[year], whole.months[year], values.target, ...rows.map((part) => part.to)].filter((value) => value !== null);
  ctx.x = scaleOf(stops, { left: 0.08, right: 0.42 });
  ctx.mostPaid = Math.max(0.1, ...rows.flatMap((part) => (part.whoPays ? payersOf(part.whoPays).flatMap((one) => one.values.map(Math.abs)) : [])));
  return [
    sheet(ctx),
    below(ctx),
    el(
      "p",
      { class: "p-hint r-foot" },
      t("fuss.stimmen", { name: ctx.author }),
      values.model ? ` ${t("fuss.modell", { version: values.model.version, stand: values.model.commit.slice(0, 7) })}` : null,
    ),
  ];
}

const VIEWS = { picture: showPicture, text: showText };

/**
 * Zeigt die Begründung eines Vorschlags. Am Arbeitsplatz, auf der Seite eines Vorschlags und auf einer Folie ist es dasselbe Bild.
 * @param {HTMLElement} host
 * @param {object} content Inhalt eines Vorschlags, Form ProposalContent
 * @param {object | null} result Form Result. Null, solange nichts gerechnet ist
 * @param {{ view?: "picture" | "text", title?: string, author?: string, report?: ((spot: string) => void) | null,
 *   describe?: ((step: object) => string | null) | null, choice?: boolean, level?: number }} [options]
 *   report: Knopf «Stimmt etwas nicht?» an jeder Stelle, bekommt die Stelle, zum Beispiel «m1», «g48213» oder «goal»
 *   describe: die Einstellungen einer Massnahme in Worten, zum Beispiel «66 ab 2030, jedes Jahr drei Monate mehr»
 *   choice: der Umschalter zwischen den Ansichten. Auf einer Folie fehlt er
 *   level: die Stufe der Überschriften, damit sie unter die der Seite passen
 * @returns {Promise<{ view: string, show: (view: string) => void, update: (content: object, result: object | null) => void }>}
 */
export async function showReasoning(
  host,
  content,
  result,
  { view = "picture", title = "", author = "", report = null, describe = null, choice = true, level = 3 } = {},
) {
  const [t, uncertain] = await Promise.all([textsOf("begruendung"), loadData("unsicher").catch(() => null), ready()]);
  const place = el("div", {});
  const shown = { content, result, view: view in VIEWS ? view : "picture" };
  const draw = () => {
    const values = readResult(shown.content, shown.result);
    const ctx = { t, uncertain, report, describe, level, author: author || t("text.person"), content: shown.content, result: shown.result, values };
    clear(place).append(...[VIEWS[shown.view](ctx)].flat());
    place.className = `r-view-${shown.view}`;
  };
  const views = Object.keys(VIEWS);
  const show = (next) => {
    shown.view = next;
    choices?.querySelectorAll("button").forEach((button, index) => {
      button.setAttribute("aria-pressed", String(views[index] === next));
    });
    draw();
  };
  const choices = choice
    ? switcher(
        views.map((name) => [name, t(`ansicht.${name}`)]),
        shown.view,
        show,
        t("ansicht.name"),
      )
    : null;
  clear(host).append(
    el(
      "div",
      { class: "p-reason" },
      title || choice ? el("div", { class: "r-top" }, title ? el(`h${Math.max(1, level - 1)}`, {}, title) : null, choices) : null,
      place,
    ),
  );
  draw();
  return {
    get view() {
      return shown.view;
    },
    show,
    update(next, nextResult) {
      Object.assign(shown, { content: next, result: nextResult });
      draw();
    },
  };
}

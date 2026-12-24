// Was beim Schreiben im Bild dazukommt: Knöpfe zum Ordnen, leere Plätze für Neues und die Einzelheiten eines Belegs. Gezeichnet wird es von tafel.js und
// darunter.js, getan wird es in schreiben.js. Hier steht nur, wie es aussieht.

import { el, icon } from "../bausteine.js";
import { certainty, nameOfEvidence, sourceLink, wordsOf } from "./teile.js";

const LEVELS = [1, 2, 3, 4];

/**
 * @param {{ t: Function, field: Function, button: Function }} write aus startWriting()
 * @param {Function} say die Sätze der Begründung
 * @param {{ countOf: (spot: string) => number } | null} notes die privaten Notizen, wenn es hier welche gibt
 */
export function toolsFor(write, say, notes = null) {
  const { t, button, field } = write;
  const row = (...nodes) => el("div", { class: "r-tools" }, nodes);
  const remove = (id, about) => button(`remove ${id}`, t("schreiben.weglegen"), { sign: "cross", about: about.slice(0, 60) });
  /** Die gelbe Marke: private Notizen zu dieser Stelle. Ohne Notiz ist sie blass. */
  function note(spot, about) {
    if (notes === null) return null;
    const count = notes.countOf(spot);
    const label = count === 0 ? t("zettel.dazu") : count === 1 ? t("zettel.einer") : t("zettel.mehrere", { zahl: count });
    return el(
      "button",
      {
        type: "button",
        class: `r-tool r-note${count ? " r-has-note" : ""}`,
        title: label,
        "aria-label": `${label}: ${about.slice(0, 60)}`,
        dataset: { do: `note ${spot}` },
      },
      icon("note", 15),
      count > 1 ? el("span", {}, String(count)) : null,
    );
  }
  const moreEvidence = (owner) => button(`evidence ${owner}`, t("beleg.dazu"), { quiet: true });

  /** Vier Knöpfe «sehr unsicher» bis «sehr sicher». Nochmals drücken nimmt das Urteil zurück. */
  const levels = (id, level) =>
    el(
      "div",
      { class: "r-levels", role: "group", "aria-label": say("anders.sicher") },
      LEVELS.map((step) => button(`rate ${id} ${step}`, say(`stufe.${step}`), { pressed: level === step })),
    );

  function evidence(ctx, list, owner) {
    const nodes = list.map((one) =>
      el(
        "details",
        { class: "r-evidence", dataset: { spot: one.id } },
        el(
          "summary",
          {},
          el("span", { class: "r-name" }, one.short || nameOfEvidence(say, one)),
          certainty(say, one.certainty),
          one.main && list.length > 1 ? el("span", { class: "r-tag" }, say("beleg.wichtigster")) : null,
        ),
        el(
          "div",
          { class: "r-opened" },
          field(`${one.id}.short`, t("beleg.name"), one.short, { single: true }),
          field(`${one.id}.at`, t("beleg.stelle"), one.at, { single: true }),
          field(`${one.id}.says`, t("beleg.sagt"), wordsOf(ctx, one.says)),
          levels(one.id, one.certainty),
          field(`${one.id}.because`, say("frage.because"), wordsOf(ctx, one.because)),
          row(
            sourceLink(say, one),
            owner && list.length > 1 ? button(`main ${one.id}`, say("beleg.wichtigster"), { pressed: one.main === true, quiet: true }) : null,
            owner ? button(`detach ${owner} ${one.id}`, t("beleg.loesen"), { quiet: true }) : null,
            note(one.id, nameOfEvidence(say, one)),
            owner ? null : remove(one.id, nameOfEvidence(say, one)),
          ),
        ),
      ),
    );
    // Bei einem Einwand und einer Nebenwirkung steht «Beleg dazu» in der Reihe mit den anderen Knöpfen, sonst wird die Karte zu lang.
    return owner === "goal" || owner?.startsWith("m") ? [nodes, moreEvidence(owner)] : nodes;
  }

  /** Zu welcher Massnahme gehört ein Einwand oder eine Nebenwirkung? */
  const assignTool = (one, steps) =>
    steps.length > 0 &&
    el(
      "label",
      { class: "r-assign" },
      el("span", { class: "nur-vorlesen" }, t("folge.wozu")),
      el(
        "select",
        { dataset: { assign: one.id } },
        el("option", { value: "", selected: !steps.some(({ id }) => id === one.step) }, say("zeile.ganzer")),
        steps.map(({ id, title }) =>
          el("option", { value: id, selected: id === one.step }, say("text.fuer", { titel: title || say("luecke.titel") })),
        ),
      ),
    );

  return {
    ...write,
    evidence,
    levels,
    noteTool: (spot, about) => note(spot, about),
    removeTool: (id, about) => row(note(id, about), remove(id, about)),
    /** Ein leerer Platz. Der Teil entsteht mit dem ersten Buchstaben. */
    fresh(kind, step, question, className = "") {
      const spot = `+${kind}${step ? `:${step}` : ""}`;
      return el("div", { class: className || null, dataset: { spot } }, field(`${spot}.text`, question, ""));
    },
    more: (kind, step = null) => button(`add ${kind}${step ? ` ${step}` : ""}`, t(`dazu.${kind}`), { quiet: true }),
    objectionTools: (one) =>
      row(
        moreEvidence(one.id),
        button(`main ${one.id}`, say("einwand.staerkster"), { pressed: one.main === true, quiet: true }),
        note(one.id, one.text),
        remove(one.id, one.text),
      ),
    stepTools: (step, index, count) =>
      el(
        "div",
        { class: "r-order" },
        count > 1 ? button(`up ${step.id}`, t("schreiben.hoch"), { sign: "down", about: step.title, disabled: index === 0 }) : null,
        count > 1 ? button(`down ${step.id}`, t("schreiben.runter"), { sign: "down", about: step.title, disabled: index === count - 1 }) : null,
        note(step.id, step.title),
        // Eine Massnahme mit Reglern legt man links bei den Reglern weg. Sonst rechnete der Vorschlag weiter mit etwas, das niemand mehr sieht.
        step.levers.length ? null : remove(step.id, step.title),
      ),
    assignTool,
    effectTools: (one, steps) => row(assignTool(one, steps), moreEvidence(one.id), note(one.id, one.text), remove(one.id, one.text)),
    goalTools: ({ tests }) => [
      button("goal edit", t(tests.length ? "ziel.aendern" : "ziel.rechnen"), { quiet: true }),
      ...(tests.length ? [] : [button("goal fund", t("ziel.fonds"), { quiet: true }), button("goal never", t("ziel.nie_leer"), { quiet: true })]),
      note("goal", t("stelle.ziel")),
    ],
    judgeTool: (ref, name, level) =>
      el(
        "button",
        {
          type: "button",
          class: "r-judge",
          dataset: { do: `judge ${ref}` },
          "aria-label": t("annahme.urteil", { name, stufe: say(`stufe.${level ?? 0}`) }),
        },
        certainty(say, level),
      ),
  };
}

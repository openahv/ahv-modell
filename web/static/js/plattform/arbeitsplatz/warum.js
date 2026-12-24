// Rechts neben den Reglern: warum gerade so. Es sind dieselben Felder wie im Bild der Begründung, aber nur jene zur gewählten Massnahme oder Annahme. Ist
// nichts gewählt, steht das Ziel da.

import { el } from "../bausteine.js";
import { goalFields } from "./fragen.js";
import { objections } from "./tafel.js";
import { evidenceList, swatch, words, wordsOf } from "./teile.js";

/** Der Text passt nicht mehr zum Regler: «Geschrieben für 66, jetzt 66,5». Die Person entscheidet, ob er noch stimmt. */
function staleNode({ write, desk }, step) {
  const stale = desk?.staleOf(step) ?? null;
  if (stale === null) return null;
  return el(
    "p",
    { class: "w-stale" },
    `${write.t("warum.geschrieben", { damals: stale.was, heute: stale.now })} `,
    write.button(`fits ${step.id}`, write.t("warum.stimmt")),
  );
}

/** Zu welcher Massnahme gehört dieser Regler? Nur wo es eine Wahl gibt. @param {object | null} step null: noch zu keiner */
function belongsNode({ write, content, spot, desk }, step) {
  if (!desk || !spot.lever || (step && content.steps.length < 2 && step.levers.length < 2)) return null;
  return el(
    "label",
    { class: "r-assign w-belongs" },
    el("span", {}, write.t("warum.gehoert", { regler: desk.nameOf(`regler:${spot.lever}`) })),
    el(
      "select",
      { dataset: { lever: spot.lever } },
      step ? null : el("option", { value: "-", selected: true, disabled: true }, write.t("warum.keiner")),
      content.steps.map(({ id, title }) => el("option", { value: id, selected: id === step?.id }, title || write.t("stellen.ohne_titel"))),
      el("option", { value: "" }, write.t("warum.eigene_massnahme")),
    ),
  );
}

function stepWhy(ctx, step, index) {
  const { t, write, content, desk, level } = ctx;
  const { length } = step.alternatives;
  return [
    el(
      "div",
      { class: "w-why-step", dataset: { spot: step.id } },
      el(
        "div",
        { class: "r-measure" },
        swatch(index),
        el(`h${level + 1}`, {}, words(ctx, step.title, "luecke.titel", `${step.id}.title`, { single: true })),
      ),
      ctx.describe?.(step) ? el("p", { class: "p-hint" }, ctx.describe(step)) : null,
      el("b", { class: "r-label" }, write.t("stelle.why")),
      words(ctx, step.why, "frage.why", `${step.id}.why`),
      staleNode(ctx, step),
      evidenceList(ctx, step.evidence, step.id),
      el("b", { class: "r-label" }, write.t("stelle.affected")),
      words(ctx, step.affected, "frage.affected", `${step.id}.affected`),
      el("b", { class: "r-label" }, t("teil.dagegen")),
      objections(
        ctx,
        content.objections.filter((one) => one.step === step.id),
        step.id,
      ),
      belongsNode(ctx, step),
    ),
    el(
      "div",
      { class: "p-buttons" },
      write.button(`view picture ${step.id}`, write.t("warum.ganze")),
      desk && step.levers.length ? write.button(`way ${step.id}`, write.t(length ? "warum.weiterer_weg" : "warum.weg"), { quiet: true }) : null,
    ),
  ];
}

/** Ein Regler oder eine Annahme, die zu keiner Massnahme gehört. */
function leverWhy(ctx, ref) {
  const { write, content, desk, level } = ctx;
  const known = content.assumptions.find((entry) => entry.ref === ref) ?? null;
  const { name, now, kind } = desk.about(ref);
  const isMeasure = kind === "unberuehrt" || kind === "frei";
  return el(
    "div",
    { class: "w-why-step", dataset: { spot: ref } },
    el(`h${level + 1}`, {}, name),
    now ? el("p", { class: "p-hint" }, now) : null,
    el("p", { class: "p-hint" }, write.t(`warum.${kind}`)),
    kind === "frei" ? belongsNode(ctx, null) : null,
    isMeasure ? null : write.field(`${ref}.comment`, write.t(`warum.frage_${kind}`), wordsOf(ctx, known?.comment ?? "")),
    isMeasure ? null : el("p", { class: "r-line" }, write.judgeTool(ref, name, known?.certainty ?? null)),
  );
}

/** @param {object} ctx wie bei jeder Ansicht. `ctx.spot` sagt, was gewählt ist: { step, lever } */
export function showWhy(ctx) {
  const { write, content, spot, level } = ctx;
  const index = content.steps.findIndex(({ id }) => id === spot.step);
  if (index >= 0) return stepWhy(ctx, content.steps[index], index);
  if (spot.lever && ctx.desk) return leverWhy(ctx, spot.lever.includes(":") ? spot.lever : `regler:${spot.lever}`);
  return el(
    "div",
    { class: "w-why-step", dataset: { spot: "goal" } },
    el(`h${level + 1}`, {}, ctx.t("teil.ziel")),
    goalFields(ctx),
    el("p", { class: "p-hint" }, write.t("warum.waehlen")),
  );
}

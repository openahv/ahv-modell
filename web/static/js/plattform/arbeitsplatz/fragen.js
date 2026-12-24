// Die Begründung als neun Fragen, eine aufs Mal und in beliebiger Reihenfolge. Es sind dieselben Felder wie im Bild. Daneben steht, was das Modell schon weiss,
// damit niemand schreibt, was die Maschine rechnen kann. Keine Frage ist Pflicht, und niemand zählt, wie viele beantwortet sind.

import { el, icon, whoPays } from "../bausteine.js";
import { assumptionWords, change, evidenceList, inMonths, swatch, testInWords, words } from "./teile.js";

const units = (t, value) => t("monate.einheit", { zahl: value });

/** Die Felder einer Massnahme, mit Farbe und Titel davor. */
const perStep = (ctx, draw) =>
  ctx.content.steps.length
    ? ctx.content.steps.map((step, index) =>
        el(
          "div",
          { class: "r-box", dataset: { spot: step.id } },
          el("p", { class: "r-boxtitle" }, swatch(index), ` ${step.title || ctx.t("luecke.titel")}`),
          draw(step),
        ),
      )
    : el("p", { class: "r-gap" }, ctx.t("luecke.massnahmen"));

const listOf = (ctx, kind, list, draw, question) =>
  list.length
    ? [list.map((one) => el("div", { class: "r-box", dataset: { spot: one.id } }, draw(one))), ctx.write.more(kind)]
    : ctx.write.fresh(kind, null, ctx.t(question), "r-box");

/** Das Ziel: ein Satz, was sich davon nachrechnen lässt, und warum gerade dieses. */
export function goalFields(ctx) {
  const { t, write, content, values } = ctx;
  return [
    words(ctx, content.goal.text, "frage.goal", "goal.text"),
    el(
      "p",
      { class: "r-line" },
      values.tests.map((test) => testInWords(t, test)).map((text) => text && el("span", { class: "r-chip" }, text)),
      write.goalTools(content.goal),
    ),
    el("p", { class: "r-boxtitle" }, t("frage.goal_why")),
    words(ctx, content.goal.why, "frage.goal_why", "goal.why"),
    evidenceList(ctx, content.goal.evidence, "goal"),
  ];
}

/**
 * Je Frage: ob schon etwas dasteht, die Felder dazu und was das Modell weiss.
 * @type {Record<string, { isThere: (content: object) => boolean, fields: (ctx: object) => unknown, known: (ctx: object) => unknown[] }>}
 */
const QUESTIONS = {
  goal: {
    isThere: ({ goal }) => goal.text !== "",
    fields: goalFields,
    known: ({ t, write, values: { law, whole, year } }) => [
      law.usedUp === undefined ? null : law.usedUp === null ? t("zeile.ohne_nie", { jahr: law.last }) : write.t("wissen.leer", { jahr: law.usedUp }),
      write.t("wissen.richtwert"),
      whole.months[year] === null ? null : write.t("wissen.stand", { jahr: year, monate: units(t, inMonths(whole.months[year])) }),
    ],
  },
  why: {
    isThere: ({ steps }) => steps.length > 0 && steps.every(({ why }) => why !== ""),
    fields: (ctx) => perStep(ctx, (step) => words(ctx, step.why, "frage.why", `${step.id}.why`)),
    known: ({ t, write, content, values: { rows, year } }) =>
      rows
        .filter(({ id, months }) => id !== "other" && months !== null)
        .map(({ id, months }) =>
          write.t("wissen.allein", {
            titel: content.steps.find((step) => step.id === id).title || t("luecke.titel"),
            monate: units(t, change(months)),
            jahr: year,
          }),
        ),
  },
  evidence: {
    isThere: ({ evidence }) => evidence.length > 0,
    fields: (ctx) => perStep(ctx, (step) => evidenceList(ctx, step.evidence, step.id)),
    known: ({ write }) => [write.t("wissen.quellen")],
  },
  affected: {
    isThere: ({ steps }) => steps.length > 0 && steps.every(({ affected }) => affected !== ""),
    fields: (ctx) => perStep(ctx, (step) => words(ctx, step.affected, "frage.affected", `${step.id}.affected`)),
    known: ({ values }) => [values.whoPays && whoPays(values.whoPays)],
  },
  side_effects: {
    isThere: ({ side_effects }) => side_effects.length > 0,
    fields: (ctx) =>
      listOf(
        ctx,
        "side_effects",
        ctx.content.side_effects,
        (one) => [
          words(ctx, one.text, "frage.side_effects", `${one.id}.text`),
          evidenceList(ctx, one.evidence, one.id),
          ctx.write.effectTools(one, ctx.content.steps),
        ],
        "frage.side_effects",
      ),
    known: ({ write }) => [write.t("wissen.nur_ahv"), write.t("wissen.nicht_drin")],
  },
  objections: {
    isThere: ({ objections }) => objections.length > 0,
    fields: (ctx) =>
      listOf(
        ctx,
        "objections",
        ctx.content.objections,
        (one) => [
          words(ctx, one.text, "frage.objections", `${one.id}.text`),
          words(ctx, one.answer, "frage.answer", `${one.id}.answer`),
          evidenceList(ctx, one.evidence, one.id),
          ctx.write.assignTool(one, ctx.content.steps),
          ctx.write.objectionTools(one),
        ],
        "frage.objections",
      ),
    known: ({ t, write, uncertain, values: { cases, target } }) => {
      const missed =
        target === null
          ? []
          : cases.flatMap((one) => one.values.filter(({ months }) => months !== null && months < target).map((entry) => [one.ref, entry])); // prettier-ignore
      return missed.length
        ? [
            write.t("wissen.verfehlt", { zahl: missed.length }),
            ...missed.map(([ref, { name, months }]) => {
              const assumption = assumptionWords(t, uncertain, ref);
              return el("p", {}, el("b", {}, `${assumption.name}: `), assumption.textOf(name), " ", el("b", {}, units(t, inMonths(months))));
            }),
          ]
        : [];
    },
  },
  alternatives: {
    isThere: ({ steps }) => steps.some(({ alternatives }) => alternatives.length > 0),
    fields: (ctx) => {
      const { t, write, content, values } = ctx;
      const all = content.steps.flatMap(({ alternatives }) => alternatives);
      if (!all.length) return el("p", { class: "r-gap" }, write.t("wissen.noch_kein_weg"));
      return all.map((one) => {
        const months = values.alternative(one.id);
        return el(
          "div",
          { class: "r-box", dataset: { spot: one.id } },
          words(ctx, one.text, "wege.ohne_name", `${one.id}.text`),
          el(
            "p",
            {},
            el("span", { class: "r-chip" }, `${values.year}: ${months === null ? t("lesen.nicht_gerechnet") : units(t, inMonths(months))}`),
          ),
          words(ctx, one.why_not, "frage.why_not", `${one.id}.why_not`),
          write.removeTool(one.id, one.text),
        );
      });
    },
    known: ({ t, write, values: { whole, year } }) => [
      whole.months[year] === null ? null : write.t("wissen.stand", { jahr: year, monate: units(t, inMonths(whole.months[year])) }),
      write.t("wissen.vergleich"),
    ],
  },
  open: {
    isThere: ({ open, turning_point }) => open.length > 0 || turning_point !== "",
    fields: (ctx) => [
      listOf(
        ctx,
        "open",
        ctx.content.open,
        (one) => [words(ctx, one.text, "frage.open", `${one.id}.text`), ctx.write.removeTool(one.id, one.text)],
        "frage.open",
      ),
      el("p", { class: "r-boxtitle" }, ctx.t("frage.turning_point")),
      words(ctx, ctx.content.turning_point, "frage.turning_point_mehr", "turning_point"),
    ],
    known: ({ t, write, uncertain, values: { cases } }) =>
      cases
        .filter(({ isKnown }) => isKnown)
        .slice(0, 3)
        .map((one) =>
          write.t("wissen.stark", {
            name: assumptionWords(t, uncertain, one.ref).name,
            bereich: t("anders.bereich", { tief: inMonths(one.low), hoch: inMonths(one.high) }),
          }),
        ),
  },
  summary: {
    isThere: ({ summary }) => summary !== "",
    fields: (ctx) => words(ctx, ctx.content.summary, "frage.summary", "summary"),
    known: ({ write }) => [write.t("wissen.kurz")],
  },
};
const NAMES = Object.keys(QUESTIONS);

/** Zeichnet die Frage, bei der die Person gerade ist. `ctx.question` ist ihr Name, `ctx.later` die Namen, die sie auf später verschob. */
export function showQuestions(ctx) {
  const { t, write, content, values, level } = ctx;
  const name = ctx.question in QUESTIONS ? ctx.question : NAMES[0];
  const { fields, known } = QUESTIONS[name];
  const next = NAMES[(NAMES.indexOf(name) + 1) % NAMES.length];
  const stateOf = (one) => (QUESTIONS[one].isThere(content) ? "da" : ctx.later.has(one) ? "spaeter" : "offen");
  const signs = { da: () => icon("check", 16), spaeter: () => icon("clock", 16), offen: () => el("i", { class: "r-empty-sign" }) };
  const facts = values.isComputed || name === "evidence" || name === "side_effects" ? known(ctx).filter(Boolean) : [write.t("wissen.noch_nichts")];
  return el(
    "div",
    { class: "r-questions" },
    el(
      "nav",
      { "aria-label": t("ansicht.questions") },
      NAMES.map((one) =>
        el(
          "button",
          { type: "button", dataset: { do: `question ${one}` }, "aria-current": one === name ? "step" : null },
          signs[stateOf(one)](),
          el("span", {}, write.t(`kurz.${one}`), el("span", { class: "nur-vorlesen" }, `, ${write.t(`stand.${stateOf(one)}`)}`)),
        ),
      ),
    ),
    el(
      "div",
      { class: "r-question", dataset: { spot: `frage-${name}` } },
      el(`h${level}`, { tabindex: -1 }, write.t(`gross.${name}`)),
      el("p", { class: "p-hint" }, write.t(`rat.${name}`)),
      fields(ctx),
      el(
        "div",
        { class: "p-buttons" },
        el("button", { type: "button", class: "knopf", dataset: { do: `question ${next}` } }, write.t("fragen.weiter")),
        stateOf(name) === "offen" ? write.button(`later ${name}`, write.t("fragen.spaeter")) : null,
        write.button("view picture", write.t("fragen.bild")),
      ),
    ),
    facts.length
      ? el(
          "aside",
          { class: "r-facts" },
          el(`h${level + 1}`, {}, write.t("wissen.titel")),
          facts.map((fact) => (typeof fact === "string" ? el("p", {}, fact) : fact)),
        )
      : null,
  );
}

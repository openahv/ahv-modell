// Unter der Tafel der Begründung: «Und wenn es anders kommt?», was sonst noch geschieht und was offen bleibt.

import { el } from "../bausteine.js";
import { bar, mark, rangeScale, sized } from "./balken.js";
import { assumptionWords, certainty, evidenceList, furtherJudged, gap, inMonths, reportButton, swatch, words } from "./teile.js";

const FIRST_CASES = 6; // so viele Annahmen stehen sofort da, die stärksten zuerst

/** Wie sicher sich die Person ist, und ihr Satz dazu. Beim Schreiben beides zum Ändern. */
const judgedNodes = (ctx, { ref, name, certainty: sure, comment }) => [
  ctx.write ? el("span", { class: "r-judged" }, ctx.write.judgeTool(ref, name, sure), ctx.write.noteTool(ref, name)) : certainty(ctx.t, sure),
  comment || (ctx.write && sure) ? el("div", { class: "r-said" }, words(ctx, comment, "frage.because", `${ref}.comment`)) : null,
];

function caseRow(ctx, one, x) {
  const { t, content, values, uncertain } = ctx;
  const { name, textOf } = assumptionWords(t, uncertain, one.ref);
  const judged = content.assumptions.find(({ ref }) => ref === one.ref) ?? null;
  const { target } = values;
  const whole = values.whole.months[values.year];
  const misses = target !== null && one.low < target;
  const list = one.values.map((entry) => ({ ...entry, text: textOf(entry.name) }));
  return el(
    "li",
    { dataset: { spot: one.ref } },
    el(
      "details",
      { class: "r-case" },
      el("summary", {}, name),
      el(
        "ul",
        {},
        list.map(({ text, months }) =>
          el("li", {}, text, " ", el("b", {}, months === null ? t("lesen.nicht_gerechnet") : t("monate.einheit", { zahl: inMonths(months) }))),
        ),
      ),
    ),
    el(
      "span",
      { class: "r-fall" },
      el("span", { class: "nur-vorlesen" }, one.isKnown ? t("anders.bereich", { tief: inMonths(one.low), hoch: inMonths(one.high) }) : ""),
      one.isKnown
        ? el(
            "span",
            { "aria-hidden": "true" },
            target === null ? null : mark("r-goal", x, target),
            mark("r-zero", x, whole),
            misses ? bar(x, one.low, Math.min(target, one.high), "r-whole r-misses") : null,
            misses && one.high <= target ? null : bar(x, misses ? target : one.low, one.high, `r-whole${misses ? " r-rest-of" : ""}`),
            sized(el("b", { class: "r-low" }, inMonths(one.low)), { left: x(one.low) }),
            sized(el("b", {}, inMonths(one.high)), { left: x(one.high) }),
          )
        : el("span", { class: "r-none" }, t("lesen.nicht_gerechnet")),
    ),
    judgedNodes(ctx, { ref: one.ref, name, certainty: judged?.certainty ?? null, comment: judged?.comment ?? "" }),
  );
}

/** Warum die Person mit eigenen Annahmen rechnet, und was sie zu weiteren schreibt. Wie viel sie ausmachen, steht bei der Wirkung. */
function furtherPart(ctx) {
  const list = furtherJudged(ctx);
  if (!list.length) return null;
  return [
    el("p", { class: "p-hint" }, ctx.t("anders.dazu", { person: ctx.author })),
    el(
      "ul",
      { class: "r-cases r-further" },
      list.map((one) => el("li", { dataset: { spot: one.ref } }, el("b", {}, one.name), judgedNodes(ctx, one))),
    ),
  ];
}

function casesPart(ctx) {
  const { t, content, values } = ctx;
  const { cases, target, year } = values;
  const judgedOnes = new Map(content.assumptions.map((one) => [one.ref, one]));
  const isJudged = ({ ref }) => Boolean(judgedOnes.get(ref)?.certainty || judgedOnes.get(ref)?.comment);
  const first = cases.filter((one, index) => index < FIRST_CASES || isJudged(one) || ctx.isAllCases);
  const others = cases.filter((one) => !first.includes(one));
  const known = cases.filter((one) => one.isKnown);
  const place = rangeScale(Math.min(...known.map((one) => one.low)), Math.max(...known.map((one) => one.high)));
  const list = el(
    "ul",
    { class: "r-cases" },
    first.map((one) => caseRow(ctx, one, place)),
  );
  const strong = known.slice(0, 3).find((one) => [1, 2].includes(judgedOnes.get(one.ref)?.certainty));
  const rest = others.filter((one) => one.isKnown);
  const more =
    others.length &&
    el(
      "p",
      { class: "p-hint" },
      rest.length
        ? t("anders.weitere", {
            zahl: others.length,
            tief: inMonths(Math.min(...rest.map((one) => one.low))),
            hoch: inMonths(Math.max(...rest.map((one) => one.high))),
          })
        : null,
      " ",
      ctx.write
        ? ctx.write.button("cases", t("anders.alle"))
        : el(
            "button",
            {
              type: "button",
              class: "p-link",
              onclick: () => {
                list.append(...others.map((one) => caseRow(ctx, one, place)));
                more.remove();
                list.lastElementChild.querySelector("summary").focus();
              },
            },
            t("anders.alle"),
          ),
    );
  return el(
    "div",
    { class: "r-part r-computed" },
    el(`h${ctx.level}`, {}, t("teil.anders")),
    cases.length
      ? [
          el(
            "p",
            { class: "p-hint" },
            t("anders.hinweis", { jahr: year }),
            target !== null && known.some((one) => one.low < target) ? ` ${t("anders.gestreift")}` : null,
          ),
          list,
          more || null,
          strong
            ? el(
                "p",
                {},
                t("anders.unsicher", {
                  person: ctx.author,
                  stufe: t(`stufe.${judgedOnes.get(strong.ref).certainty}`),
                  name: assumptionWords(t, ctx.uncertain, strong.ref).name,
                }),
              )
            : null,
        ]
      : el("p", { class: "r-gap" }, t("anders.nicht")),
    furtherPart(ctx),
    el(
      "div",
      { class: "r-voice", dataset: { spot: "turning_point" } },
      el("b", {}, t("frage.turning_point")),
      " ",
      content.turning_point || ctx.write
        ? words(ctx, content.turning_point, "frage.turning_point_mehr", "turning_point")
        : el("p", { class: "r-gap" }, t("luecke.nichts")),
      ctx.write?.noteTool("turning_point", t("frage.turning_point")),
    ),
  );
}

/** Was unter der Tafel steht: andere Annahmen, was sonst noch geschieht, was offen bleibt. */
export function below(ctx) {
  const { t, content } = ctx;
  const place = (id) => content.steps.findIndex((step) => step.id === id);
  const used = new Set([content.goal, ...content.steps, ...content.side_effects, ...content.objections].flatMap((part) => part.evidence));
  const others = content.evidence.filter(({ id }) => !used.has(id));
  const title = `h${ctx.level}`;
  // Zu welcher Massnahme etwas gehört, sagt die Farbe, und wer nicht sieht, hört ihren Namen.
  const withStep = (index, node) =>
    el(
      "div",
      { class: "r-measure" },
      swatch(index),
      el("div", {}, el("span", { class: "nur-vorlesen" }, `${t("text.fuer", { titel: content.steps[index].title })}: `), node),
    );
  return el(
    "div",
    { class: "r-below" },
    casesPart(ctx),
    el(
      "div",
      { class: "r-part r-voice" },
      el(title, {}, t("teil.sonst")),
      content.side_effects.length
        ? el(
            "ul",
            { class: "r-list" },
            content.side_effects.map((one) =>
              el(
                "li",
                { dataset: { spot: one.id } },
                place(one.step) < 0
                  ? words(ctx, one.text, "frage.side_effects", `${one.id}.text`)
                  : withStep(place(one.step), words(ctx, one.text, "frage.side_effects", `${one.id}.text`)),
                one.evidence.length || ctx.write ? evidenceList(ctx, one.evidence, one.id) : el("p", { class: "p-hint" }, t("luecke.beleg")),
                el("p", { class: "p-hint" }, t(one.in_model ? "folge.im_modell" : "folge.nicht_im_modell")),
                ctx.write?.effectTools(one, content.steps),
                reportButton(ctx, one.id, one.text.slice(0, 60)),
              ),
            ),
          )
        : (ctx.write?.fresh("side_effects", null, t("frage.side_effects")) ?? gap(ctx, "frage.side_effects")),
      content.side_effects.length ? ctx.write?.more("side_effects") : null,
    ),
    el(
      "div",
      { class: "r-part r-voice" },
      el(title, {}, t("teil.offen")),
      content.open.length
        ? el(
            "ul",
            { class: "r-list" },
            content.open.map((one) =>
              el(
                "li",
                { dataset: { spot: one.id } },
                words(ctx, one.text, "frage.open", `${one.id}.text`),
                ctx.write?.removeTool(one.id, one.text),
                reportButton(ctx, one.id, one.text.slice(0, 60)),
              ),
            ),
          )
        : (ctx.write?.fresh("open", null, t("frage.open")) ?? gap(ctx, "frage.open")),
      content.open.length ? ctx.write?.more("open") : null,
      others.length
        ? [
            el(title, {}, t("teil.belege")),
            evidenceList(
              ctx,
              others.map(({ id }) => id),
            ),
          ]
        : null,
    ),
  );
}

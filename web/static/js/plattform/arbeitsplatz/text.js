// Die Begründung als Text: derselbe Inhalt wie im Bild, der Reihe nach, zum Drucken und Vorlesen. Hier ist nichts gekürzt und nichts zugeklappt.

import { el, notOurs } from "../bausteine.js";
import { PERIODS } from "../zahlen.js";
import {
  assumptionWords,
  change,
  courseInWords,
  furtherJudged,
  goalVerdict,
  inMonths,
  nameOfEvidence,
  ownInWords,
  sourceLink,
  testInWords,
  wordsOf,
} from "./teile.js";
import { payersOf } from "./werte.js";
import { formatNumber } from "../../format.js";

const voice = (...content) => el("div", { class: "r-voice" }, content);

/** Zeichnet den Text. `ctx` kommt aus showReasoning() in bild.js. */
export function showText(ctx) {
  const { t, content, values, level } = ctx;
  const { year, others, law, whole, rows, together } = values;
  const none = t("lesen.nicht_gerechnet");
  const heading = (depth, ...text) => el(`h${level + depth}`, {}, text);
  const said = (text, question) => el("p", { class: "r-words" }, text ? wordsOf(ctx, text) : `${t(question)} ${t("luecke.nichts")}`);
  const inUnits = (value) => (value === null ? none : t("monate.einheit", { zahl: inMonths(value) }));
  const changeInUnits = (value) => (value === null ? none : t("monate.einheit", { zahl: change(value) }));
  const settings = (step) => ctx.describe?.(step) ?? null;
  const titleOf = (step) => step.title || t("luecke.titel");
  const further = furtherJudged(ctx);

  const evidence = (ids) => {
    const list = ids.map((id) => content.evidence.find((one) => one.id === id)).filter(Boolean);
    if (!list.length) return el("p", {}, t("luecke.beleg"));
    return el(
      "ul",
      {},
      list.map((one) =>
        el(
          "li",
          { dataset: { spot: one.id } },
          one.main && list.length > 1 ? el("b", {}, `${t("beleg.wichtigster")}: `) : null,
          `${nameOfEvidence(t, one)}. `,
          wordsOf(ctx, one.says),
          " ",
          el("em", {}, t("beleg.sicher", { stufe: t(`stufe.${one.certainty ?? 0}`) })),
          " ",
          wordsOf(ctx, one.because),
          " ",
          sourceLink(t, one),
        ),
      ),
    );
  };

  const objections = (list) =>
    el(
      "ul",
      {},
      list.map((one) =>
        el(
          "li",
          { dataset: { spot: one.id } },
          one.main ? el("b", {}, `${t("einwand.staerkster")}: `) : null,
          el("span", { class: "r-words" }, one.text ? wordsOf(ctx, one.text) : t("luecke.nichts")),
          el("p", {}, one.answer ? [el("b", {}, `${t("einwand.antwort")}: `), wordsOf(ctx, one.answer)] : t("luecke.antwort")),
          one.evidence.length ? evidence(one.evidence) : null,
        ),
      ),
    );

  const payers = (whoPays) => {
    if (!whoPays) return el("p", {}, `${t("teil.zahlt")}: ${none}.`);
    const list = payersOf(whoPays);
    if (!list.length) return el("p", {}, `${t("teil.zahlt")}: ${t("zahlt.niemand")}`);
    return table(
      [`${t("teil.zahlt")}, ${t("traeger.einheit")}. ${t("zahlt.plus")}`, ...PERIODS.map((period) => t(`traeger.${period}`))],
      list.map(({ name, values: amounts }) => [name.startsWith("outside") ? t(`zahlt.${name}`) : t(`traeger.${name}`), ...amounts.map(change)]),
    );
  };

  const stepPart = (step, index) => {
    const part = rows.find(({ id }) => id === step.id);
    const isComputed = part.months !== null;
    const isInModel = step.levers.some((lever) => lever in content.settings.values);
    return [
      heading(1, t("text.massnahme", { zahl: index + 1, titel: titleOf(step) })),
      settings(step) ? el("p", {}, settings(step)) : null,
      voice(
        said(step.why, "frage.why"),
        step.evidence.length ? evidence(step.evidence) : said("", "frage.evidence"),
        said(step.affected, "frage.affected"),
      ),
      isComputed
        ? el(
            "p",
            {},
            t("text.allein", {
              jahr: year,
              monate: changeInUnits(part.months),
              spaeter: part.later.at(-1).year,
              monate_spaeter: changeInUnits(part.later.at(-1).months),
            }),
          )
        : el("p", {}, isInModel && !values.isComputed ? `${t("teil.wirkung")}: ${none}.` : t(isInModel ? "zeile.nur_zusammen" : "zeile.nur_worte")),
      part.legal ? el("p", {}, t(`recht.${part.legal.path}_satz`), part.legal.articles.length ? ` ${part.legal.articles.join(". ")}.` : null) : null,
      payers(part.whoPays),
      step.alternatives.length
        ? table(
            [t("wege.weg"), t("wege.fonds", { jahr: year }), t("frage.why_not")],
            step.alternatives.map((one) => [
              one.text ? wordsOf(ctx, one.text) : t("wege.ohne_name"),
              inUnits(values.alternative(one.id)),
              one.why_not ? wordsOf(ctx, one.why_not) : t("luecke.nichts"),
            ]),
            { person: [0, 2] },
          )
        : null,
      heading(2, t("teil.dagegen")),
      voice(
        content.objections.some((one) => one.step === step.id)
          ? objections(content.objections.filter((one) => one.step === step.id))
          : said("", "frage.objections"),
      ),
    ];
  };

  const effectRows = () => {
    const years = [year, ...others];
    const line = (name, amounts, say) => [name, ...amounts.map((value) => (value === null ? none : say(value)))];
    const percent = (value) => [inMonths(value), el("small", {}, ` ${t("text.prozent", { zahl: formatNumber(value / 0.12, 0) })}`)];
    return [
      line(
        t("zeile.ohne"),
        years.map((when) => law.months[when]),
        percent,
      ),
      ...rows.map((part) =>
        line(
          part.id === "other" ? t("zeile.uebrige") : titleOf(content.steps.find(({ id }) => id === part.id)),
          [part.months, ...part.later.map((one) => one.months)],
          change,
        ),
      ),
      ...(together ? [line(t("zeile.zusammen"), [together.months, ...together.later.map((one) => one.months)], change)] : []),
      line(
        t("zeile.mit"),
        years.map((when) => whole.months[when]),
        percent,
      ),
    ];
  };

  const verdict = goalVerdict(content, values);
  const general = content.objections.filter((one) => !content.steps.some(({ id }) => id === one.step));
  const used = new Set([content.goal, ...content.steps, ...content.side_effects, ...content.objections].flatMap((part) => part.evidence));
  const unused = content.evidence.filter(({ id }) => !used.has(id)).map(({ id }) => id);

  return el(
    "div",
    { class: "r-sheet r-text" },
    el("p", { class: "p-hint" }, notOurs(ctx.author), ". ", t("text.stimmen", { name: ctx.author })),
    voice(said(content.summary, "frage.summary")),

    heading(0, t("teil.ziel")),
    voice(
      said(content.goal.text, "frage.goal"),
      said(content.goal.why, "frage.goal_why"),
      content.goal.evidence.length ? evidence(content.goal.evidence) : null,
    ),
    el(
      "p",
      {},
      t(verdict ?? "ziel.nicht_gerechnet"),
      values.tests
        .map((test) => testInWords(t, test))
        .filter(Boolean)
        .map((text) => ` ${text}.`),
      whole.course ? ` ${courseInWords(t, whole.course)}` : null,
    ),

    heading(0, t("teil.vorschlag")),
    content.steps.length ? content.steps.map(stepPart) : el("p", {}, t("luecke.massnahmen")),
    general.length || !content.steps.length
      ? [heading(1, `${t("teil.dagegen")}: ${t("zeile.ganzer")}`), voice(general.length ? objections(general) : said("", "frage.objections"))]
      : null,

    heading(0, t("teil.wirkung")),
    table([t("text.tabelle"), ...[year, ...others].map((when) => t("text.ende", { jahr: when }))], effectRows(), { strong: [t("zeile.mit")] }),
    values.own === null ? null : el("p", {}, ownInWords(ctx, inUnits(values.own))),
    content.steps.length === 1 ? null : payers(values.whoPays),

    heading(0, t("teil.anders")),
    values.cases.length
      ? [
          el("p", {}, t("anders.hinweis", { jahr: year })),
          table(
            [t("text.annahme"), t("wege.fonds", { jahr: year }), t("anders.sicher")],
            values.cases.map((one) => {
              const { name, textOf } = assumptionWords(t, ctx.uncertain, one.ref);
              const judged = content.assumptions.find(({ ref }) => ref === one.ref);
              return [
                [el("b", {}, name), one.values.map((entry) => el("span", { class: "r-line" }, textOf(entry.name)))],
                [el("b", { "aria-hidden": "true" }, "\u00a0"), one.values.map((entry) => el("span", { class: "r-line" }, inUnits(entry.months)))],
                [t(`stufe.${judged?.certainty ?? 0}`), judged?.comment ? [". ", wordsOf(ctx, judged.comment)] : null],
              ];
            }),
            { person: [2] },
          ),
        ]
      : el("p", {}, t("anders.nicht")),
    further.length
      ? voice(
          el("p", {}, t("anders.dazu", { person: ctx.author })),
          el(
            "ul",
            {},
            further.map(({ ref, name, certainty, comment }) =>
              el(
                "li",
                { dataset: { spot: ref } },
                el("b", {}, name),
                ": ",
                certainty ? `${t(`stufe.${certainty}`)}. ` : null,
                el("span", { class: "r-words" }, wordsOf(ctx, comment)),
              ),
            ),
          ),
        )
      : null,
    voice(said(content.turning_point && `${t("frage.turning_point")} ${content.turning_point}`, "frage.turning_point")),

    heading(0, t("teil.sonst")),
    voice(
      content.side_effects.length
        ? el(
            "ul",
            {},
            content.side_effects.map((one) => {
              const step = content.steps.find(({ id }) => id === one.step);
              return el(
                "li",
                { dataset: { spot: one.id } },
                step ? `${t("text.fuer", { titel: titleOf(step) })}: ` : null,
                el("span", { class: "r-words" }, one.text ? wordsOf(ctx, one.text) : t("luecke.nichts")),
                " ",
                t(one.in_model ? "folge.im_modell" : "folge.nicht_im_modell"),
                one.evidence.length ? evidence(one.evidence) : ` ${t("luecke.beleg")}`,
              );
            }),
          )
        : said("", "frage.side_effects"),
    ),

    heading(0, t("teil.offen")),
    voice(
      content.open.length
        ? el(
            "ul",
            {},
            content.open.map((one) => el("li", { dataset: { spot: one.id } }, one.text ? wordsOf(ctx, one.text) : t("luecke.nichts"))),
          )
        : said("", "frage.open"),
    ),
    unused.length ? [heading(0, t("teil.belege")), voice(evidence(unused))] : null,
    values.model ? el("p", { class: "p-hint" }, t("fuss.modell", { version: values.model.version, stand: values.model.commit.slice(0, 7) })) : null,
  );
}

/** Eine Tabelle. `person`: Spalten, die die Person schreibt. `strong`: Zeilen mit diesem Namen sind fett. */
function table([first, ...others], rows, { person = [], strong = [] } = {}) {
  const voiceIn = (index) => (person.includes(index) ? "r-said" : null);
  return el(
    "table",
    {},
    el(
      "thead",
      {},
      el(
        "tr",
        {},
        el("th", { scope: "col", class: voiceIn(0) }, first),
        others.map((text, index) => el("th", { scope: "col", class: voiceIn(index + 1) }, text)),
      ),
    ),
    el(
      "tbody",
      {},
      rows.map(([name, ...cells]) =>
        el(
          "tr",
          { class: strong.includes(name) ? "r-strong" : null },
          el("th", { scope: "row", class: voiceIn(0) }, name),
          cells.map((cell, index) => el("td", { class: voiceIn(index + 1) ?? "r-value" }, cell)),
        ),
      ),
    ),
  );
}

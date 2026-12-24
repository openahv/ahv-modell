// Die Tafel im Bild der Begründung. Jede Zeile ist ein Satz von links nach rechts: was, was es bewirkt, wer zahlt, was dagegen spricht.

import { el } from "../bausteine.js";
import { fallCell, payersCell } from "./balken.js";
import {
  colorOf,
  courseInWords,
  evidenceList,
  gap,
  goalVerdict,
  inMonths,
  paragraph,
  reportButton,
  swatch,
  testInWords,
  words,
  wordsOf,
} from "./teile.js";

const row = (className, spot, ...cells) => el("div", { class: `r-row ${className}`, dataset: spot ? { spot } : {}, role: "group" }, cells);
const wide = (node) => {
  node.classList.add("r-wide");
  return node;
};

function objectionNode(ctx, one) {
  const { t } = ctx;
  return el(
    "div",
    { class: "r-objection", dataset: { spot: one.id } },
    one.main ? el("span", { class: "r-tag" }, t("einwand.staerkster")) : null,
    words(ctx, one.text, "frage.objections"),
    evidenceList(ctx, one.evidence),
    one.answer
      ? el("div", { class: "r-answer" }, el("span", { class: "nur-vorlesen" }, `${t("einwand.antwort")}: `), paragraph(ctx, one.answer))
      : null,
    one.answer ? null : el("p", { class: "r-gap" }, t("luecke.antwort")),
    reportButton(ctx, one.id, one.text.slice(0, 60)),
  );
}

function alternativesNode(ctx, step) {
  const { t, values } = ctx;
  const { length } = step.alternatives;
  if (!length) return null;
  const months = (id) => {
    const value = values.alternative(id);
    return value === null ? t("lesen.nicht_gerechnet") : t("monate.einheit", { zahl: inMonths(value) });
  };
  return el(
    "details",
    { class: "r-ways" },
    el("summary", {}, length === 1 ? t("wege.einer") : t("wege.mehrere", { zahl: length })),
    el("p", { class: "p-hint" }, t("wege.fonds_daneben", { jahr: values.year })),
    el(
      "ul",
      { class: "r-opened" },
      step.alternatives.map((one) =>
        el(
          "li",
          { dataset: { spot: one.id } },
          el("p", {}, wordsOf(ctx, one.text || t("wege.ohne_name")), " ", el("b", { class: "r-chip" }, months(one.id))),
          one.why_not ? paragraph(ctx, one.why_not) : gap(ctx, "frage.why_not"),
        ),
      ),
    ),
  );
}

function legalNode({ t }, legal) {
  if (!legal) return null;
  return el(
    "details",
    { class: "r-legal" },
    el("summary", {}, el("span", { class: "r-chip" }, t(`recht.${legal.path}`))),
    el(
      "p",
      { class: "r-opened" },
      t(`recht.${legal.path}_satz`),
      legal.unclear && legal.path !== "unclear" ? ` ${t("recht.unclear_satz")}` : null,
      legal.articles.length ? ` ${legal.articles.join(". ")}.` : null,
    ),
  );
}

function stepRow(ctx, step, index, part) {
  const { t, content } = ctx;
  const against = content.objections.filter((one) => one.step === step.id);
  const settings = ctx.describe?.(step) ?? null;
  const isOnlyWords = part.months === null && !step.levers.some((lever) => lever in content.settings.values);
  const title = step.title || t("luecke.titel");
  return row(
    "r-step",
    step.id,
    el(
      "div",
      {},
      el(
        "div",
        { class: "r-measure" },
        swatch(index),
        el(`h${ctx.level + 1}`, { id: `r-${step.id}` }, wordsOf(ctx, title)),
        settings ? el("p", { class: "p-hint" }, settings) : null,
      ),
      el(
        "div",
        { class: "r-pieces" },
        words(ctx, step.why, "frage.why"),
        step.evidence.length ? evidenceList(ctx, step.evidence) : gap(ctx, "frage.evidence"),
        alternativesNode(ctx, step),
        legalNode(ctx, part.legal),
        reportButton(ctx, step.id, title),
      ),
    ),
    isOnlyWords ? fallCell(ctx, { ...part, value: null }) : fallCell(ctx, { ...part, value: part.months, className: colorOf(index) }),
    el(
      "div",
      { class: "r-model" },
      payersCell(ctx, part.whoPays, colorOf(index)),
      el("div", { class: "r-affected" }, words(ctx, step.affected, "frage.affected")),
    ),
    el(
      "div",
      {},
      el("b", { class: "r-label" }, t("teil.dagegen")),
      against.length ? against.map((one) => objectionNode(ctx, one)) : gap(ctx, "frage.objections"),
    ),
  );
}

/** Die Tafel: oben Kurzfassung und Ziel, darunter eine Zeile je Massnahme, zuletzt das Ergebnis. */
export function sheet(ctx) {
  const { t, content, values } = ctx;
  const { year, law, whole, rows, together } = values;
  const later = (source) => values.others.map((other) => ({ year: other, months: source.months[other] }));
  const named = new Map(rows.map((part) => [part.id, part]));
  const other = named.get("other");
  const [before, after] = [law.months[year], whole.months[year]];
  const general = content.objections.filter((one) => !content.steps.some(({ id }) => id === one.step));
  const verdict = goalVerdict(content, values);
  const missing = rows.some((part) => part.months === null && part.whoPays === null && part.legal !== null);
  return el(
    "div",
    { class: "r-sheet" },
    front(ctx),
    el(
      "div",
      { class: "r-row r-head", "aria-hidden": "true" },
      el("div", {}, t("teil.vorschlag")),
      el(
        "div",
        { class: "r-model" },
        t("teil.wirkung"),
        el("span", { class: "p-hint" }, t("wirkung.hinweis", { jahr: year, spaeter: values.others.join(t("wort.und")) })),
      ),
      el("div", { class: "r-model" }, t("teil.zahlt"), el("span", { class: "p-hint" }, t("zahlt.hinweis"))),
      el("div", {}, t("teil.dagegen")),
    ),
    row(
      "r-short",
      null,
      el(
        "div",
        { class: "r-model" },
        el("b", {}, t("zeile.ohne")),
        law.usedUp === undefined
          ? null
          : el("p", { class: "p-hint" }, law.usedUp === null ? t("zeile.ohne_nie", { jahr: law.last }) : t("zeile.ohne_leer", { jahr: law.usedUp })),
      ),
      fallCell(ctx, { from: before, to: before, value: before, later: later(law), isTotal: true, className: "r-law", first: true }),
      el("div", { class: "r-model r-empty" }),
      el("div", { class: "r-model r-empty" }),
    ),
    content.steps.length
      ? content.steps.map((step, index) => stepRow(ctx, step, index, named.get(step.id)))
      : row("r-short", null, el("div", { class: "r-all" }, el("p", { class: "r-gap" }, t("luecke.massnahmen")))),
    other
      ? row(
          "r-short",
          null,
          el("div", { class: "r-model" }, el("b", {}, t("zeile.uebrige")), el("p", { class: "p-hint" }, t("zeile.uebrige_text"))),
          fallCell(ctx, { ...other, value: other.months, className: "r-c0" }),
          el("div", { class: "r-model" }, payersCell(ctx, other.whoPays, "r-c0")),
          el("div", { class: "r-model r-empty" }),
        )
      : null,
    together
      ? row(
          "r-short",
          null,
          el("div", { class: "r-model" }, el("p", { class: "p-hint" }, t(missing ? "zeile.zusammen_offen" : "zeile.zusammen"))),
          fallCell(ctx, { ...together, value: together.months, className: "r-rest" }),
          el("div", { class: "r-model r-empty" }),
          el("div", { class: "r-model r-empty" }),
        )
      : null,
    row(
      "r-short r-result",
      null,
      el("div", { class: "r-model" }, el("b", {}, t("zeile.mit")), el("p", { class: "p-hint" }, t(verdict ?? "lesen.nicht_gerechnet"))),
      fallCell(ctx, { from: after, to: after, value: after, later: later(whole), isTotal: true, className: "r-whole", last: true }),
      wide(
        el(
          "div",
          { class: "r-model r-course" },
          whole.course ? el("p", {}, courseInWords(t, whole.course)) : null,
          values.own === null
            ? null
            : el("p", {}, t("zeile.eigene", { name: ctx.author, monate: t("monate.einheit", { zahl: inMonths(values.own) }) })),
        ),
      ),
    ),
    general.length
      ? row(
          "r-short r-general",
          null,
          el("div", {}, el("b", {}, t("teil.dagegen")), el("p", { class: "p-hint" }, t("zeile.ganzer"))),
          wide(
            el(
              "div",
              {},
              general.map((one) => objectionNode(ctx, one)),
            ),
          ),
        )
      : null,
  );
}

function front(ctx) {
  const { t, content, values } = ctx;
  const { goal } = content;
  const title = `h${ctx.level}`;
  return el(
    "div",
    { class: "r-front" },
    el("div", { dataset: { spot: "summary" } }, el(title, {}, t("teil.kurz")), words(ctx, content.summary, "frage.summary")),
    el(
      "div",
      { dataset: { spot: "goal" } },
      el(title, {}, t("teil.ziel")),
      goal.text ? el("div", { class: "r-large" }, paragraph(ctx, goal.text)) : gap(ctx, "frage.goal"),
      el(
        "p",
        { class: "r-line" },
        values.tests.map((test) => testInWords(t, test)).map((text) => text && el("span", { class: "r-chip" }, text)),
      ),
      goal.why || goal.text ? words(ctx, goal.why, "frage.goal_why") : null,
      evidenceList(ctx, goal.evidence),
      reportButton(ctx, "goal", t("teil.ziel")),
    ),
  );
}

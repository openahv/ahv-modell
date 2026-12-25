// Kleine Teile der Begründung, die Bild und Text gemeinsam haben: Sätze mit eingesetzten Zahlen, vier Stufen der Sicherheit, Namen von Annahmen, Links.

import { formatNumber, formatSigned } from "../../format.js";
import { el, icon } from "../bausteine.js";
import { leverName } from "../vorschlaege/worte.js";
import { monthsOf } from "../zahlen.js";
import { splitMarks } from "./inhalt.js";
import { markText } from "./werte.js";

/** Monate im Bild, immer mit einer Stelle nach dem Komma, auch «13,0». So stehen Balken und Summe gleich genau untereinander. */
export const inMonths = (value) => formatNumber(value, 1);
export const change = (value) => formatSigned(value, 1);

const COLORS = 5;
/** Die Farbe einer Massnahme, immer nach ihrem Platz. Nach der fünften sind alle dunkelgrau, der Name steht ohnehin daneben. */
export const colorOf = (index) => `r-c${index >= 0 && index < COLORS ? index + 1 : 0}`;
export const swatch = (index) => el("span", { class: `r-swatch ${colorOf(index)}`, "aria-hidden": "true" });

/** «eher sicher», mit vier Punkten davor. */
export const certainty = (t, level) =>
  el(
    "span",
    { class: "r-sure" },
    el(
      "span",
      { "aria-hidden": "true" },
      [1, 2, 3, 4].map((step) => el("i", { class: step <= (level ?? 0) ? "r-full" : null })),
    ),
    t(`stufe.${level ?? 0}`),
  );

/** Ein Text der Person, mit den Zahlen des Modells darin. Eine Zahl sieht anders aus als ein Wort, damit klar ist, von wem sie stammt. */
export const wordsOf = ({ t, result, write }, text) =>
  splitMarks(text).map((part) => {
    if ("text" in part) return part.text;
    const value = markText(part, result, t("lesen.nie"));
    return el(
      "span",
      {
        class: `r-number${value === null ? " r-missing" : ""}`,
        title: t("lesen.zahl"),
        contenteditable: write ? "false" : null,
        dataset: write ? { mark: part.mark } : {},
      },
      value ?? t("lesen.nicht_gerechnet"),
    );
  });

/** Wohin ein Beleg führt, oder null. Eine Adresse von aussen gilt nur mit https. */
export function hrefOf({ ref, url }) {
  if (ref.startsWith("quelle:")) return `${document.body.dataset.root ?? "/"}annahmen#q-${encodeURIComponent(ref.slice(7))}`;
  return url?.startsWith("https://") ? url : null;
}

/** Link zur Quelle. Bei einer fremden Adresse gibt der Browser nicht weiter, woher jemand kommt. */
export function sourceLink(t, evidence) {
  const href = hrefOf(evidence);
  if (!href) return null;
  const outside = href.startsWith("https://");
  return el("a", { href, rel: outside ? "noopener noreferrer nofollow ugc" : null }, t("beleg.quelle"));
}

export const nameOfEvidence = (t, { short, at }) => [short, at].filter(Boolean).join(", ") || t("beleg.ohne_name");

/**
 * Name einer Annahme und die Sätze zu ihren anderen Fällen.
 * @param {object | null} uncertain daten/unsicher.json. Ohne sie bleiben die Fälle ohne Satz
 */
export function assumptionWords(t, uncertain, ref) {
  if (ref === "szenario:bevoelkerung") return { name: t("annahme.szenario"), textOf: (name) => t(`szenario.${name}`) };
  if (ref === "regler:reference_age_pass_through_labour") return { name: t("annahme.weitergabe"), textOf: (name) => t(`weitergabe.${name}`) };
  const known = uncertain?.assumptions?.find(({ id }) => `annahme:${id}` === ref);
  return {
    name: known?.title ?? t("anders.unbekannt"),
    textOf: (name) => known?.alternatives.find(({ id }) => id === name)?.text ?? "",
  };
}

/** Ob das Ziel erreicht ist, als Schlüssel eines Satzes, oder null, solange nichts gerechnet ist. */
export function goalVerdict(content, { tests, isComputed }) {
  const checked = tests.filter(({ state }) => state !== "open");
  if (!checked.length) return content.goal.text ? "ziel.ungerechnet" : "ziel.keines";
  if (!isComputed || checked.some(({ state }) => state === "unknown")) return null;
  const missed = checked.filter(({ state }) => state === "missed");
  if (!missed.length) return "ziel.erreicht";
  if (missed.length < checked.length) return "ziel.teils";
  return missed.every(({ close }) => close) ? "ziel.knapp" : "ziel.verfehlt";
}

/** Ein Ziel in Monaten: «12», nicht «12,0». */
export const goalMonths = (value) => formatNumber(value, Number.isInteger(Number(value.toFixed(1))) ? 0 : 1);

/** Was das Modell zu einem Ziel sagt, in einer Zeile. */
export function testInWords(t, { test, state, months, used }) {
  if (test.quantity === "fund_ratio") {
    if (test.year === null || test.min === null) return null;
    const goal = { jahr: test.year, ziel: goalMonths(monthsOf(test.min)) };
    return state === "unknown" ? t("ziel.stand_offen", goal) : t("ziel.stand", { ...goal, monate: inMonths(months) });
  }
  if (test.never_until === null) return null;
  if (state === "unknown") return t("ziel.nie_offen", { jahr: test.never_until });
  return state === "met" ? t("ziel.nie", { jahr: test.never_until }) : t("ziel.doch", { wann: used, jahr: test.never_until });
}

/** Dasselbe als kleine Schilder. Bild und Text rechnen für alle mit dem mittleren Szenario, und das steht davor. */
export function goalChips(t, tests) {
  const chips = tests.map((test) => testInWords(t, test)).filter(Boolean);
  const isComputed = tests.some(({ state }) => state === "met" || state === "missed");
  return [isComputed ? el("span", { class: "p-hint" }, t("ziel.womit")) : null, ...chips.map((text) => el("span", { class: "r-chip" }, text))];
}

/** Was mit den eigenen Annahmen der Person herauskäme, und welche das sind. Die übrigen Zahlen gelten für die Annahmen des Bundes. */
export const ownInWords = (ctx, monate) => [ctx.t("zeile.eigene", { name: ctx.author, monate }), ctx.describeOwn?.()].filter(Boolean).join(" ");

/**
 * Was die Person zu Annahmen schreibt, die bei «Und wenn es anders kommt?» keine Zeile haben: warum sie mit einer eigenen rechnet, oder was sie von einer
 * des Modells hält. @returns {{ ref: string, name: string, certainty: number | null, comment: string }[]}
 */
export const furtherJudged = ({ t, content, values, uncertain, known }) =>
  content.assumptions
    .filter(({ ref, certainty: sure, comment }) => (sure || comment) && !values.cases.some((one) => one.ref === ref))
    .map((one) => {
      const [kind, id] = one.ref.split(":");
      return { ...one, name: kind === "regler" ? leverName(known, id) : assumptionWords(t, uncertain, one.ref).name };
    });

/** Wie der Fonds mit dem Vorschlag verläuft: wann er unter den Richtwert des Gesetzes fällt und wo er am tiefsten steht. */
export function courseInWords(t, course) {
  const { lowest, below, last } = course;
  const span = { von: below.from, bis: below.to, zahl: below.count };
  let first = t("verlauf.nie", { bis: last });
  if (below.count === 1) first = t("verlauf.jahr", span);
  else if (below.count && below.count < below.to - below.from + 1)
    first = t(below.to === last ? "verlauf.mit_luecken_bis" : "verlauf.mit_luecken", span);
  else if (below.count) first = t(below.to === last ? "verlauf.ab" : "verlauf.von_bis", span);
  const deepest =
    lowest.months < 0
      ? t("verlauf.tiefst_fehlt", { jahr: lowest.year, monate: t("monate.einheit", { zahl: inMonths(-lowest.months) }) })
      : t("verlauf.tiefst", { jahr: lowest.year, monate: t("verlauf.monate_dativ", { zahl: inMonths(lowest.months) }) });
  return `${first} ${deepest}`;
}

// ---- Sätze der Person im Bild ------------------------------------------------------------------------------------------------------------------

const LONG = 420; // so viele Zeichen stehen im Bild sofort da. Im Text steht immer alles

/** Ein Text der Person. Ist er lang, steht im Bild nur der Anfang, der Rest auf Wunsch. */
export function paragraph(ctx, text) {
  if (text.length <= LONG) return el("p", { class: "r-words" }, wordsOf(ctx, text));
  const words = el("p", { class: "r-words r-cut" }, wordsOf(ctx, text));
  const button = el("button", { type: "button", class: "p-link", "aria-expanded": "false" }, ctx.t("lesen.ganz"));
  button.addEventListener("click", () => {
    const open = !words.classList.toggle("r-cut");
    button.setAttribute("aria-expanded", String(open));
    button.textContent = ctx.t(open ? "lesen.kuerzer" : "lesen.ganz");
  });
  return [words, button];
}

/** Ein Text der Person oder die Lücke mit der Frage davor. Beim Schreiben ein Feld. @param {string} place wo der Text steht, zum Beispiel «m1.why» */
export function words(ctx, text, question, place, more) {
  if (ctx.write) return ctx.write.field(place, ctx.t(question), wordsOf(ctx, text), more);
  return text ? paragraph(ctx, text) : gap(ctx, question);
}
export const gap = ({ t }, question) => el("p", { class: "r-gap" }, `${t(question)} ${t("luecke.nichts")}`);

/** Der leise Knopf «Stimmt etwas nicht?» an einer Stelle. */
export const reportButton = ({ t, report }, spot, name) =>
  report &&
  el(
    "button",
    { type: "button", class: "r-report p-link", "aria-label": t("melden.stelle", { was: name }), onclick: () => report(spot) },
    icon("warning", 14),
    el("span", {}, t("melden.knopf")),
  );

function evidenceNode(ctx, one, among) {
  const { t } = ctx;
  return el(
    "details",
    { class: "r-evidence", dataset: { spot: one.id } },
    el(
      "summary",
      {},
      el("span", { class: "r-name" }, one.short || nameOfEvidence(t, one)),
      certainty(t, one.certainty),
      one.main && among > 1 ? el("span", { class: "r-tag" }, t("beleg.wichtigster")) : null,
    ),
    el(
      "div",
      { class: "r-opened" },
      one.at ? el("p", { class: "p-hint" }, one.at) : null,
      one.says ? paragraph(ctx, one.says) : null,
      one.because
        ? el("p", { class: "p-hint" }, t("beleg.sicher", { stufe: t(`stufe.${one.certainty ?? 0}`) }), " ", wordsOf(ctx, one.because))
        : null,
      el("p", { class: "r-line" }, sourceLink(t, one), reportButton(ctx, one.id, nameOfEvidence(t, one))),
    ),
  );
}
/** Die Belege an einer Stelle. @param {string | null} owner die Stelle, zum Beispiel «m1» oder «goal» */
export function evidenceList(ctx, ids, owner = null) {
  const known = ids.map((id) => ctx.content.evidence.find((entry) => entry.id === id)).filter(Boolean); // gelöscht, der Verweis blieb stehen
  if (ctx.write) return ctx.write.evidence(ctx, known, owner);
  return known.map((one) => evidenceNode(ctx, one, known.length));
}

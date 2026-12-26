// Balken der Begründung: der Wasserfall vom geltenden Recht zum Vorschlag und «Wer zahlt?» je Massnahme. Masse kommen aus werte.js, gerechnet hat das Modell.

import { el } from "../bausteine.js";
import { change, inMonths } from "./teile.js";
import { payersOf } from "./werte.js";

/** Setzt Masse, die von einer Zahl abhängen. Das Attribut «style» verbietet die Seite. */
export const sized = (node, style) => {
  Object.assign(node.style, style);
  return node;
};
/** Eine Zahl am Ende ihres Balkens. Wo sie steht, entscheidet das Stylesheet: Bei grosser Schrift ist neben dem Balken kein Platz mehr. */
const placedAt = (node, end) => {
  node.style.setProperty("--at", end);
  return node;
};

/** Wo ein Wert auf der Fläche liegt, in Prozent der Breite. Rechts bleibt Platz für die Zahl am Balken. */
export function scaleOf(values, { left, right }) {
  const [low, high] = [Math.min(0, ...values), Math.max(0, ...values)];
  const size = high - low || 1;
  const [from, to] = [low - left * size, high + right * size];
  return (value) => `${((value - from) / (to - from)) * 100}%`;
}
export const mark = (className, x, value) => sized(el("i", { class: className }), { left: x(value) });
export const bar = (x, from, to, className) =>
  sized(el("i", { class: `r-bar${to < from ? " r-left" : ""} ${className}` }), {
    left: x(Math.min(from, to)),
    width: `calc(${x(Math.max(from, to))} - ${x(Math.min(from, to))})`,
  });

/** Der Massstab der Spannen: Er beginnt nicht bei null, sonst sähe man die Unterschiede kaum. Links und rechts bleibt Platz für die Zahlen. */
export function rangeScale(low, high) {
  const size = high - low || 1;
  const [from, to] = [low - 0.22 * size, high + 0.22 * size];
  return (value) => `${((value - from) / (to - from)) * 100}%`;
}

/** Eine Zelle des Wasserfalls: Balken, Zahl dazu, darunter klein dieselbe Zahl für die späteren Jahre. */
export function fallCell(ctx, { from, to, value, later, isTotal = false, className, first = false, last = false }) {
  const { t, x, values } = ctx;
  const say = isTotal ? inMonths : change;
  const lines = [mark("r-zero", x, 0), values.target === null ? null : mark(`r-goal${first ? " r-start" : ""}`, x, values.target)];
  // In der schmalen Fassung fehlt die Kopfzeile. Dann sagt die erste Zeile, was die Zahlen heissen.
  const hint = first ? `. ${t("wirkung.hinweis", { jahr: values.year, spaeter: values.others.join(t("wort.und")) })}` : "";
  const label = el("b", { class: "r-label" }, t("teil.wirkung"), hint);
  if (value === null || from === null)
    return el("div", { class: "r-model r-fall" }, label, lines, el("span", { class: "r-none" }, t("lesen.nicht_gerechnet")));
  const start = isTotal ? 0 : from;
  const end = x(Math.max(start, to));
  return el(
    "div",
    { class: "r-model r-fall" },
    label,
    lines,
    first ? null : mark("r-link r-in", x, isTotal ? to : from),
    last ? null : mark("r-link r-out", x, to),
    bar(x, start, to, className),
    first && values.target !== null ? sized(el("span", { class: "r-target" }, t("ziel.wort")), { left: x(values.target) }) : null,
    placedAt(el("strong", {}, say(value), el("span", { class: "nur-vorlesen" }, ` ${t("wirkung.jahr", { jahr: values.year })}`)), end),
    placedAt(
      el("small", {}, later.map((one) => `${one.year}: ${one.months === null ? t("lesen.nicht_gerechnet") : say(one.months)}`).join(", ")),
      end,
    ),
  );
}

/** Wer wegen einer Massnahme mehr oder weniger zahlt: für jeden Zeitraum ein Balken, der spätere nur umrandet. */
export function payersCell(ctx, whoPays, color) {
  const { t } = ctx;
  const label = el("b", { class: "r-label" }, `${t("teil.zahlt")}. ${t("zahlt.plus")} ${t("zahlt.hinweis")}`);
  if (!whoPays) return [label, el("p", { class: "r-gap" }, t("lesen.nicht_gerechnet"))];
  const rows = payersOf(whoPays);
  if (!rows.length) return [label, el("p", { class: "r-gap" }, t("zahlt.niemand"))];
  const line = (value, later) =>
    sized(el("i", { class: `${color}${value < 0 ? " r-less" : ""}${later ? " r-later" : ""}` }), {
      width: `${(Math.abs(value) / ctx.mostPaid) * 100}%`,
    });
  return [
    label,
    el(
      "ul",
      { class: "r-payers" },
      rows.map(({ name, values: [early, late] }) =>
        el(
          "li",
          {},
          el("span", {}, name.startsWith("outside") ? t(`zahlt.${name}`) : t(`traeger.${name}`)),
          el("b", {}, change(early)),
          el("b", {}, change(late)),
          line(early, false),
          line(late, true),
        ),
      ),
    ),
  ];
}

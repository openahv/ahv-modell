// Kleines Linienbild: Fonds in Monatsausgaben, mit Vorschlag und ohne Änderung. Daneben dieselben Zahlen als Tabelle für Vorleseprogramme.
// Die beiden Linien unterscheiden sich durch Strich und Farbe, ohne Wertung.

import { el } from "../bausteine.js";
import { formatNumber } from "../../format.js";
import { monthsText } from "./antworten.js";

const SPACE = "http://www.w3.org/2000/svg";
const [WIDTH, HEIGHT, LEFT, RIGHT, TOP, BOTTOM] = [360, 220, 34, 8, 8, 22];

function shape(name, attributes, text = null) {
  const node = document.createElementNS(SPACE, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text !== null) node.textContent = text;
  return node;
}

function stepFor(span) {
  return [6, 12, 24, 60, 120].find((step) => span / step <= 5) ?? 240;
}

/**
 * @param {(key: string, values?: object) => string} t Sätze aus vorschlag.yaml
 * @param {{ from: number, to: number }} years
 * @param {(number | null)[]} mine Monate mit dem Vorschlag, je Jahr ab years.from
 * @param {(number | null)[]} law Monate ohne Änderung
 */
export function trendPicture(t, years, mine, law) {
  const all = [...mine, ...law, 0, 12].filter((value) => value !== null);
  const step = stepFor(Math.max(...all) - Math.min(...all));
  const low = Math.floor(Math.min(...all) / step) * step;
  const high = Math.ceil(Math.max(...all) / step) * step;
  const x = (year) => LEFT + ((year - years.from) / (years.to - years.from || 1)) * (WIDTH - LEFT - RIGHT);
  const y = (value) => TOP + ((high - value) / (high - low || 1)) * (HEIGHT - TOP - BOTTOM);
  const list = Array.from({ length: years.to - years.from + 1 }, (_, index) => years.from + index);
  const path = (values) => {
    let open = false;
    return list
      .map((year, index) => {
        if (values[index] === null || values[index] === undefined) {
          open = false;
          return "";
        }
        const sign = open ? "L" : "M";
        open = true;
        return `${sign}${x(year).toFixed(1)} ${y(values[index]).toFixed(1)}`;
      })
      .join("");
  };
  const picture = shape("svg", { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, class: "v-chart", role: "img", "aria-label": t("verlaufsbild.lesen") });
  for (let value = low; value <= high; value += step) {
    picture.append(
      shape("line", { x1: LEFT, x2: WIDTH - RIGHT, y1: y(value), y2: y(value), class: value === 0 ? "v-zero" : "v-grid" }),
      shape("text", { x: LEFT - 4, y: y(value) + 4, "text-anchor": "end" }, formatNumber(value)),
    );
  }
  for (const year of [years.from, 2040, 2055, years.to])
    if (year >= years.from && year <= years.to)
      picture.append(
        shape("text", { x: x(year), y: HEIGHT - 5, "text-anchor": year === years.from ? "start" : year === years.to ? "end" : "middle" }, year),
      );
  picture.append(shape("line", { x1: LEFT, x2: WIDTH - RIGHT, y1: y(12), y2: y(12), class: "v-goal" })); // Richtwert: eine Jahresausgabe
  picture.append(shape("path", { d: path(law), class: "v-law" }), shape("path", { d: path(mine), class: "v-mine" }));
  const key = (name, text) => el("li", {}, el("span", { class: `v-key v-key-${name}`, "aria-hidden": "true" }), text);
  return el(
    "figure",
    { class: "v-figure" },
    el("figcaption", {}, el("strong", {}, t("verlaufsbild.titel")), " ", el("span", { class: "klein" }, t("verlaufsbild.einheit"))),
    picture,
    el("ul", { class: "v-legend" }, key("mine", t("verlaufsbild.mit")), key("law", t("verlaufsbild.ohne"))),
    el("p", { class: "klein" }, t("verlaufsbild.iv")),
    el(
      "div",
      { class: "nur-vorlesen" },
      el(
        "table",
        {},
        el("caption", {}, t("verlaufsbild.titel")),
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            el("th", { scope: "col" }, t("spalte.jahr")),
            el("th", { scope: "col" }, t("verlaufsbild.mit")),
            el("th", { scope: "col" }, t("verlaufsbild.ohne")),
          ),
        ),
        el(
          "tbody",
          {},
          list.map((year, index) =>
            el(
              "tr",
              {},
              el("th", { scope: "row" }, year),
              el("td", {}, monthsText(t, mine[index] ?? null)),
              el("td", {}, monthsText(t, law[index] ?? null)),
            ),
          ),
        ),
      ),
    ),
  );
}

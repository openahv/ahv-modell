// Zeichnet eine Grafik an jeden Ort: Seite, Karte, Folie, Begründung. Und macht aus ihr eine Datei.
//
//   await drawChart(host, content, values);                       ganze Grafik: Etikett, Titel, Satz, Fläche zum Ablesen, Tabelle, Quelle
//   await drawChart(host, content, values, { small: true });      kleine Fassung für eine Karte
//   await drawFact(host, "zahlende-je-rente");                    eine Faktengrafik über ihren Namen
//   const blob = await chartFile(content, values, "png");         Bild quer. { form: "square" } für quadratisch
//
// Was man zum Verstehen braucht, steht immer dabei und lässt sich nicht abschalten: Etikett, Quelle, Stand, die Achse ab null, Lücken, gestrichelt für
// Gerechnetes. Bei einer Grafik von jemand anderem steht «Auswahl und Titel stammen von …, nicht von OpenAHV».

import { badge, clear, el, ready } from "../bausteine.js";
import { loadData } from "../daten.js";
import { textsOf } from "../texte.js";
import { describe } from "./aufbau.js";
import { cardPlot, pagePlot } from "./flaeche.js";
import { shape, toFile, toNode } from "./knoten.js";
import { isGuessed, isMeasured, kindAfter, kindsOf, valueAt, valueText, yearText } from "./reihen.js";
import { allDays, dateLine, fillNumbers, lookupIn, originLine } from "./saetze.js";
import { headingsOf, rowsOf, tableFile } from "./tabelle.js";
import { badgesOf, buildPicture } from "./tafel.js";

const INK = "#1d2430";

/**
 * @typedef {object} Around was neben der Grafik steht. Bei einer Faktengrafik kommt alles aus ihrer Datei
 * @property {string} [measure] was gemessen wird, für wen und in welcher Einheit
 * @property {string} [reading] Lesehilfe
 * @property {string} [misreading] was man leicht falsch versteht
 * @property {string} [note] ein Satz zu den Daten
 * @property {string[]} [sources] Quellen. Ohne Angabe jene der Reihen
 * @property {string} [as_of] wann die Zahlen abgerufen wurden, «3.12.2026». Ohne Angabe die Tage der Reihen
 * @property {string} [computed] wann unser Modell gerechnet hat, «24.12.2026»
 * @property {string} [address] Adresse der Seite dazu, ohne https://
 * @property {string} [author] Name der Person, wenn die Grafik nicht von OpenAHV stammt
 */

function dayOf(time) {
  const date = new Date(time);
  return `${date.getDate()}.${date.getMonth() + 1}.${date.getFullYear()}`;
}

/** Der Satz mit eingesetzten Zahlen. Fehlt eine in einer eigenen Grafik, soll das auffallen. Bei einer fremden fällt nur der Satz weg. */
function statementOf(content, values, author) {
  try {
    return fillNumbers(content.statement ?? "", lookupIn(content, values));
  } catch (error) {
    if (!author) throw error;
    return "";
  }
}

/** Alles, was ein Bild braucht, mit eingesetzten Zahlen. */
function cardOf(content, values, around) {
  const series = content.series.map((_, index) => values.series[`s${index + 1}`]);
  const isComputed = content.series.some(({ ref }) => ref?.startsWith("lauf:"));
  return {
    ...around,
    content: { ...content, title: content.title ?? "", statement: statementOf(content, values, around.author) },
    values,
    sources: around.sources ?? [...new Set(series.flatMap((one) => one?.sources ?? []))],
    as_of: around.as_of ?? allDays(series.map((one) => one?.as_of)),
    computed: around.computed ?? (isComputed && values.computed_at ? dayOf(values.computed_at) : null),
    address: around.address ?? `${location.host}${location.pathname}`,
  };
}

// ---- Ablesen ------------------------------------------------------------------------------------------------------------------------------------------

/** Die Jahre, zu denen es etwas zu lesen gibt. Eine Stufe gilt auch in den Jahren dazwischen. */
function yearsToRead(series, { form, x: { to } }) {
  const years = series.flatMap(({ points, until }) => {
    const own = points.map(([year]) => year);
    if (form !== "step") return own;
    const end = Math.min(to, until ?? own.at(-1));
    for (let year = Math.ceil(own[0]); year <= end; year += 1) own.push(year);
    return own;
  });
  return [...new Set(years)].sort((a, b) => a - b);
}

/** Jahr für Jahr ablesen: mit der Maus, dem Finger oder den Pfeiltasten. Der Satz darunter wird vorgelesen. */
function readout(figure, card, plot, t, onSpot) {
  const { scale, series } = plot;
  const { form } = card.content;
  const shown = series.filter((one) => one.points.length);
  const years = yearsToRead(shown, card.content);
  const line = el("p", { class: "gf-read-off", "aria-live": "polite" });
  const pointer = toNode(shape("g", {}));
  figure.append(pointer);
  let chosen = null;

  const valuesIn = (year) => shown.map((one) => [one, valueAt(one, year, form)]).filter(([, value]) => value !== null);
  const show = (year) => {
    chosen = year;
    clear(pointer);
    clear(line).classList.toggle("gf-on", year !== null);
    if (year === null) return line.append(t(matchMedia("(pointer: coarse)").matches ? "ablesen.tippen" : "ablesen.zeigen"));
    const at = scale.x(year);
    const found = valuesIn(year);
    pointer.append(toNode(shape("line", { x1: at, x2: at, y1: scale.top, y2: scale.bottom, stroke: INK, "stroke-width": 1 })));
    if (form !== "stacked" && form !== "bar")
      for (const [one, value] of found)
        pointer.append(toNode(shape("circle", { cx: at, cy: scale.y(value), r: 5, fill: one.colour, stroke: "#ffffff", "stroke-width": 2 })));
    // Was nicht gemessen ist, sagt es beim Ablesen: einmal beim Jahr, oder je Reihe, wenn es nur für einzelne gilt.
    const states = found.map(([one]) => stateOf(one, year));
    const shared = states.every((state) => state === states[0]) ? states[0] : null;
    const word = (state) => (state && !shared ? ` (${t(`danach.${state}`)})` : "");
    const parts = found.map(([one, value], index) =>
      el(
        "span",
        {},
        shown.length > 1 ? el("i", { class: `gf-dot gf-c-${one.colour.slice(1)}` }) : null,
        `${one.label}: ${valueText(one, value, { words: true })}${word(states[index])}`,
      ),
    );
    const read = parts.length ? parts : [t("ablesen.keine_zahl")];
    if (shared) read.push(el("span", { class: "gf-state" }, t(`danach.${shared}`)));
    line.append(el("b", {}, yearText(year)), ...read.flatMap((part) => [" ", part])); // der Abstand ist für das Vorlesen
  };

  const nearest = (event) => {
    const box = figure.getBoundingClientRect();
    const x = ((event.clientX - box.left) * figure.viewBox.baseVal.width) / box.width;
    const year = scale.from + ((x - scale.x(scale.from)) / (scale.x(scale.to) - scale.x(scale.from))) * (scale.to - scale.from);
    return years.reduce((best, one) => (Math.abs(one - year) < Math.abs(best - year) ? one : best), years[0]);
  };
  figure.addEventListener("pointermove", (event) => show(nearest(event)));
  figure.addEventListener("pointerdown", (event) => show(nearest(event)));
  figure.addEventListener("pointerleave", (event) => event.pointerType === "mouse" && show(null));
  if (onSpot) figure.addEventListener("click", () => chosen !== null && onSpot(spotOf(card.content, chosen)));
  figure.addEventListener("keydown", (event) => {
    const last = years.length - 1;
    const now = chosen === null ? null : years.indexOf(chosen);
    const target = {
      ArrowRight: now === null ? 0 : now + 1,
      ArrowLeft: now === null ? last : now - 1,
      PageDown: now === null ? 0 : now + 10,
      PageUp: now === null ? last : now - 10,
      Home: 0,
      End: last,
    }[event.key];
    if (event.key === "Escape" && chosen !== null) return show(null);
    if (event.key === "Enter" && onSpot && chosen !== null) return onSpot(spotOf(card.content, chosen));
    if (target === undefined) return;
    event.preventDefault();
    show(years[Math.min(last, Math.max(0, target))]);
  });
  show(null);
  return line;
}

/** Was ein Wert ist, wenn ihn niemand gemessen hat: Szenario des Bundes, gerechnet oder vom Amt geschätzt. Sonst null. */
const stateOf = (one, year) => (isMeasured(one, year) ? (isGuessed(one, year) ? "estimated" : null) : kindAfter(one));

/** Die Stelle in der Schreibweise der Notizen: «jahr:fund_ratio@2045» für eine Reihe des Modells, sonst «fakt:<name>@2025». */
const spotOf = (content, year) => {
  const ref = content.series[0].ref ?? "";
  return ref.startsWith("lauf:") ? `jahr:${ref.slice(5)}@${year}` : `${ref.split("/")[0]}@${year}`;
};

// ---- Die Fläche in der Breite ihres Platzes ------------------------------------------------------------------------------------------------------------

/**
 * Zeichnet nur die Fläche mit dem Ablesen darunter und passt sie der Breite an. Für die Seite einer Grafik, auf der Titel und Quelle schon stehen.
 * @returns {{ redraw: () => void }}
 */
export function livePlot(host, card, t, { height = null, onSpot = null } = {}) {
  let width = 0;
  const redraw = () => {
    const room = Math.max(260, Math.floor(host.clientWidth || 640));
    if (room === width) return;
    width = room;
    const { svg, plot } = pagePlot(card.content, card.values, width, t, { height, measure: card.measure });
    const figure = toNode({
      ...svg,
      attributes: {
        ...svg.attributes,
        tabindex: plot.scale ? 0 : null,
        "aria-label": `${describe(card.content, card.measure)} ${t("ablesen.tasten")}`,
      },
    });
    const legend = [
      ...plot.legend.map((entry) => el("li", {}, el("i", { class: `gf-dot gf-c-${entry.colour.slice(1)}` }), entry.label)),
      ...plot.left.map((text) => el("li", {}, el("i", { class: "gf-rule" }), text)),
    ];
    clear(host).append(...(legend.length ? [el("ul", { class: "gf-legend" }, legend)] : []), figure);
    if (plot.scale) host.append(readout(figure, card, plot, t, onSpot)); // ohne Zahlen gibt es nichts abzulesen, der Satz dazu steht in der Fläche
  };
  redraw();
  if (globalThis.ResizeObserver) new ResizeObserver(redraw).observe(host);
  return { redraw };
}

const badgesFor = (card, t) =>
  badgesOf(card.content, card.values, t, card.author).map(([kind, text]) => {
    const node = badge(kind, card.author ?? "");
    node.textContent = text;
    return node;
  });

/** Die Zahlen als Tabelle, in einem Rahmen, der sich seitlich schieben lässt. */
export function tableOf(card, t) {
  const heads = headingsOf(card.content, card.values, t);
  return el(
    "div",
    { class: "gf-scroll", role: "region", tabindex: 0, "aria-label": t("tabelle.name", { frage: card.content.title }) },
    el(
      "table",
      {},
      el("thead", {}, el("tr", {}, ...heads.map((text) => el("th", { scope: "col" }, text)))),
      el(
        "tbody",
        {},
        rowsOf(card.content, card.values).map(([year, ...cells]) =>
          el("tr", {}, el("th", { scope: "row" }, year), ...cells.map((cell) => el("td", {}, cell ?? t("tabelle.keine_zahl")))),
        ),
      ),
    ),
  );
}

/**
 * Zeichnet eine Grafik samt allem, was dazugehört.
 * @param {HTMLElement} host wird geleert
 * @param {object} content Inhalt in der Form Content, Art «chart». In Sätzen dürfen Marken stehen, zum Beispiel {1@2040}
 * @param {object} values Werte in der Form ChartValues
 * @param {Around & { small?: boolean, heading?: 2 | 3 | 4, height?: number, onSpot?: (spot: string) => void }} [options]
 *   small: nur Etikett, Titel und die kleine Form. heading: Ebene der Überschrift. height: feste Höhe der Fläche, zum Beispiel auf einer Folie.
 *   onSpot: jemand wählt ein Jahr, um dort etwas zu notieren, bekommt zum Beispiel «jahr:fund_ratio@2045»
 */
export async function drawChart(host, content, values, options = {}) {
  const [t] = await Promise.all([textsOf("grafiken"), ready()]);
  const { small = false, heading = 3, height = null, onSpot = null, ...around } = options;
  const card = cardOf(content, values, around);
  const title = el(`h${heading}`, { class: "gf-title" }, card.content.title);
  if (small) {
    clear(host).append(
      el(
        "div",
        { class: "gf-small" },
        title,
        el("div", { class: "gf-mini" }, toNode(cardPlot(card.content, values))),
        el("div", {}, badgesFor(card, t)),
      ),
    );
    return;
  }
  const plot = el("div", { class: "gf-plot" });
  const table = el("details", { class: "gf-numbers" }, el("summary", {}, t("seite.tabelle")));
  table.addEventListener("toggle", () => table.open && table.childElementCount === 1 && table.append(tableOf(card, t)));
  clear(host).append(
    el(
      "figure",
      { class: "gf-figure" },
      el("div", { class: "gf-head" }, badgesFor(card, t)),
      el(
        "figcaption",
        {},
        title,
        card.content.statement ? el("p", { class: "gf-answer" }, card.content.statement) : null,
        card.measure ? el("p", { class: "gf-measure" }, card.measure) : null,
      ),
      plot,
      card.author ? el("p", { class: "gf-source gf-foreign" }, t("bild.nicht_von_uns", { name: card.author })) : null,
      el("p", { class: "gf-source" }, [originLine(card.sources, t), dateLine(card, t), card.note].filter(Boolean).join(" ")),
      table,
    ),
  );
  livePlot(plot, card, t, { height, onSpot });
}

// ---- Dateien --------------------------------------------------------------------------------------------------------------------------------------------

const SCALE = 2; // Ein Bild hat doppelt so viele Pixel, wie es Masse hat. Das reicht für den Druck über eine ganze Spalte

async function pngOf(svg, width, height) {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = Object.assign(document.createElement("canvas"), { width: width * SCALE, height: height * SCALE });
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Aus der Grafik wurde kein Bild"))), "image/png");
  });
}

/**
 * Dieselbe Grafik als Datei. Im Bild stehen Etikett, Titel, Lesehilfe, Quelle, Stand und Adresse.
 * @param {object} content
 * @param {object} values
 * @param {"png" | "svg" | "csv"} type
 * @param {Around & { form?: "wide" | "square" }} [options] form: quer (16:9) oder quadratisch
 * @returns {Promise<Blob>}
 */
export async function chartFile(content, values, type, options = {}) {
  const [t] = await Promise.all([textsOf("grafiken"), ready()]);
  const { form = "wide", ...around } = options;
  const card = cardOf(content, values, around);
  if (type === "csv") return new Blob([tableFile(card, t)], { type: "text/csv;charset=utf-8" });
  const { svg, width, height } = buildPicture(card, t, form);
  const text = toFile(svg);
  return type === "svg" ? new Blob([text], { type: "image/svg+xml;charset=utf-8" }) : pngOf(text, width, height);
}

/** Sichert eine Datei auf dem Gerät. */
export function saveFile(blob, name) {
  const link = el("a", { href: URL.createObjectURL(blob), download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

// ---- Faktengrafiken -------------------------------------------------------------------------------------------------------------------------------------

/** Beschreibung und Werte einer Faktengrafik. Sie liegen als Datei auf der Seite, dafür braucht es keinen Server. */
export const loadFact = (name) => loadData(`fakten/${name}`);

/** Was neben einer Faktengrafik steht. */
export const aroundOf = (fact) => ({ ...fact.about, sources: fact.sources, as_of: fact.as_of, computed: fact.computed, address: fact.address });

/** Zeichnet eine Faktengrafik. Für Belege in einer Begründung und für Folien. Optionen wie bei drawChart(). */
export async function drawFact(host, name, options = {}) {
  const fact = await loadFact(name);
  await drawChart(host, fact.content, fact.values, { ...aroundOf(fact), ...options });
}

/** Zeigt eine Grafik Gemessenes, ein Szenario oder Gerechnetes? Für Listen, die danach ordnen. */
export const kindsIn = (content, values) => kindsOf(content, values).map(({ kind }) => kind);

// Die Mitte des Arbeitsplatzes: vier Kennzahlen und die Grafik mit dem Vorschlag, derselben Rechnung ohne Änderung und dem Ziel aus der Begründung. Beim
// Ziehen geht alles mit. Auf ein Jahr zeigen heisst lesen, klicken heisst dort etwas notieren.
//
// Gerechnet hat das Modell. Hier werden nur Werte abgelesen, der Fonds steht in Monaten (100 Prozent einer Jahresausgabe sind zwölf).

import { unfitting } from "../../einstellung.js";
import { axisLabels, axisPad, formatNumber, formatQuantity } from "../../format.js";
import { t as say, texts, valueAt } from "../../kern.js";
import { announce, clear, el, icon } from "../bausteine.js";
import { label, ticksFor, yearsFor } from "../grafiken/aufbau.js";
import { shape, toNode } from "../grafiken/knoten.js";
import { spread } from "../grafiken/platz.js";
import { textWidth } from "../grafiken/schrift.js";
import { monthsOf } from "../zahlen.js";
import { FUND } from "./einstellen.js";
import { goalMonths, inMonths } from "./teile.js";
import { steadySwitcher } from "./umschalter.js";

const ENDS = [2040, 2070, 2130]; // bis wohin die Grafik reicht
const SHORT = "(max-width: 48rem)"; // Handy: weniger Höhe, keine Namen am Rand
const BELOW = 112; // Platz unter der Grafik für das abgelesene Jahr, die Tabelle und den Rand
const INK = "#1d2430";
const OWN = "#1b64be";
const PLAIN = "#6b7685";
const SIZE = 13;
const LITTLE = 0.05; // Monate. Darunter stünde gerundet «es fehlen 0,0»
const isGap = (column) => column.startsWith("financing_gap");

/** Der Stand des Fonds, den das Ziel verlangt: { year, months }, oder null. */
export function goalOf({ goal }) {
  const test = goal.tests.find(({ quantity, year, min }) => quantity === FUND && year && min !== null && min !== undefined);
  return test ? { year: test.year, months: monthsOf(test.min) } : null;
}

/**
 * @param {HTMLElement} host
 * @param {{ t: Function, setting: ReturnType<import("./einstellen.js").openSetting>, levers: object, contentNow: () => object, notesAt: (anchor: string) =>
 *   number, onNote: (anchor: string) => void }} setup notesAt: wie viele Notizen dort hängen. onNote: jemand will an einem Jahr oder zur Grafik etwas notieren
 */
export function showFund(host, { t, setting, levers, contentNow, notesAt, onNote }) {
  const { runs } = levers;
  const { base_year: first, last_year: last } = runs.model;
  let until = 2070;
  let chosen = null; // Jahr, das jemand angeklickt oder mit den Pfeilen gewählt hat
  let hovered = null;
  let hasSpan = false; // tiefes und hohes Szenario dazu
  let span = null; // { id, low, high }
  let scale = null; // die Zeichnung, die gerade dasteht

  const unitOf = (column) => runs.quantities[column].unit;
  const isFund = () => setting.state.column === FUND;
  /** Eine Reihe als Punkte, der Fonds in Monaten. */
  const pointsOf = (run) => {
    const { column } = setting.state;
    const points = [];
    for (let year = first; year <= until; year += 1) {
      const value = valueAt(run.yearly[column], year);
      if (value !== null && value !== undefined) points.push([year, isFund() ? monthsOf(value) : value]);
    }
    return points;
  };
  const fundWords = (months) => t("sehen.monate", { zahl: inMonths(months) });
  const inWords = (value) =>
    value === undefined || value === null
      ? t("sehen.keine_zahl")
      : isFund()
        ? fundWords(value)
        : formatQuantity(value, unitOf(setting.state.column), texts);
  const nameOfColumn = (column) => (isGap(column) ? say(`groesse.${column}`) : say(`groesse.${column}`).replace(/ \(.*\)$/, ""));

  // ---- Kennzahlen -------------------------------------------------------------------------------------------------------------------------------

  const tiles = el("dl", { class: "w-tiles" });
  const said = el("p", { class: "nur-vorlesen", role: "status" }); // was eine fertige Einstellung ergibt, für Vorleseprogramme
  const monthsIn = (run, year) => monthsOf(valueAt(run.yearly[FUND], year));
  const usedUp = (run) => {
    const { fund_used_up_first: year, fund_debt_interest_first: idle } = run.landmarks;
    if (year !== null) return String(year);
    return t(idle === null ? "sehen.nie" : "sehen.nie_ganz");
  };
  const lowest = (run) => {
    let low = null;
    for (let year = first + 1; year <= ENDS[1]; year += 1)
      if (low === null || monthsIn(run, year) < low.months) low = { year, months: monthsIn(run, year) };
    return low;
  };
  /** Steht da noch die Zahl der Einstellung von vorhin? */
  const isOld = () => !setting.isCurrent && !setting.isMoving;
  function tile(name, title, own, plain, note = null, className = "") {
    const isWaiting = own === null;
    const pending = el("span", { class: "nur-vorlesen" }, t("sehen.wartet"));
    const nothing = setting.problem ? t("sehen.nicht_gerechnet") : el("span", { class: "w-wait" }, "…", pending);
    return el(
      "div",
      { class: `w-tile ${className}`, dataset: { tile: name } },
      el("dt", {}, title),
      el("dd", { class: "w-value" }, isWaiting ? nothing : [own, isOld() ? [" ", pending] : null]),
      note === null || isWaiting ? null : el("dd", { class: "p-hint" }, note),
      plain === null ? null : el("dd", { class: "p-hint" }, t("sehen.ohne", { wert: plain })),
    );
  }
  function drawTiles() {
    const isPlain = setting.isPlain();
    // Solange das Modell eine eigene Einstellung noch nie gerechnet hat, steht «…» da und nie der Wert des Szenarios, als wäre er das Ergebnis.
    const run = isPlain ? setting.plain : setting.state.result;
    const { plain } = setting;
    const goal = goalOf(contentNow());
    const year = goal?.year ?? 2050;
    const months = run && monthsIn(run, year);
    const isMet = months !== null && goal !== null && months >= goal.months - 1e-9;
    const low = run && lowest(run);
    const former = (value) => (isPlain ? null : value); // ohne eigene Einstellung gibt es nichts zu vergleichen
    const missing = goal === null || months === null ? null : goal.months - months;
    const verdict = goal && run && t(isMet ? "sehen.erreicht" : missing < LITTLE ? "sehen.fehlt_wenig" : "sehen.fehlen", { zahl: inMonths(missing) });
    clear(tiles).append(
      tile(
        "ziel",
        goal ? t("sehen.ziel", { jahr: year, monate: goalMonths(goal.months) }) : t("sehen.ende", { jahr: year }),
        run && fundWords(months),
        former(inMonths(monthsIn(plain, year))),
        verdict,
        goal ? "w-goal" : "",
      ),
      tile("leer", t("sehen.aufgebraucht"), run && usedUp(run), former(usedUp(plain))),
      tile(
        "tief",
        t("sehen.tiefster", { jahr: ENDS[1] }),
        run && fundWords(low.months),
        former(inMonths(lowest(plain).months)),
        run && t("sehen.im_jahr", { jahr: low.year }),
      ),
    );
  }

  // ---- Die Grafik ----------------------------------------------------------------------------------------------------------------------------------

  const title = el("h2", { class: "nur-vorlesen" }); // die Auswahl daneben nennt dasselbe
  const noteButton = el("button", { type: "button", class: "r-tool r-note w-note" }, icon("note", 16));
  noteButton.addEventListener("click", () => onNote(`grafik:${setting.state.column}`));
  const ordered = Object.keys(runs.quantities).sort((a, b) => (b === FUND) - (a === FUND));
  const choice = el(
    "select",
    { "aria-label": t("sehen.groesse") },
    ordered.map((column) => el("option", { value: column }, column === FUND ? t("sehen.titel") : nameOfColumn(column))),
  );
  choice.addEventListener("change", () => {
    setting.state.column = choice.value;
    draw();
  });
  const spanBox = el("input", { type: "checkbox" });
  spanBox.addEventListener("change", () => {
    hasSpan = spanBox.checked;
    draw();
  });
  const plot = el("div", { class: "w-plot" });
  const read = el("p", { class: "w-read", "aria-live": "polite" });
  const frame = el("div", { class: "w-frame" }, plot, read); // auf dem Handy bleibt das oben stehen
  const range = steadySwitcher(
    ENDS.map((year) => [year, String(year)]),
    showUntil,
    t("sehen.bis_name"),
  );
  const ranges = el("div", { class: "w-ranges" }, el("span", { class: "p-hint" }, t("sehen.bis")), range.node);
  const table = el("details", { class: "w-table" }, el("summary", {}, t("sehen.tabelle")));
  table.addEventListener("toggle", () => drawTable());

  function showUntil(year) {
    until = year;
    draw();
  }

  // Dieselbe Einstellung im tiefen und im hohen Szenario: zwei Läufe mehr, sobald niemand mehr zieht.
  async function computeSpan() {
    const { scenario, values } = setting.state;
    const id = levers.idOf({ scenario, values });
    if (!hasSpan || span?.id === id || setting.isMoving) return;
    if (setting.isPlain()) {
      span = { id, low: runs.runs.low, high: runs.runs.high };
      return;
    }
    const { kernel } = setting;
    if (kernel === null) return;
    const wanted = ["low", "high"].map((name) => {
      const dropped = unfitting(levers.annahmen, name, values);
      return kernel.nebenbei(name, Object.fromEntries(Object.entries(values).filter(([one]) => !dropped.includes(one))));
    });
    const [low, high] = await Promise.all(wanted);
    if (levers.idOf(setting.state) !== id || !low.ok || !high.ok) return;
    span = { id, low: low.result, high: high.result };
    drawPlot();
  }

  /** So hoch, dass die Kennzahlen, die Grafik und die Zeile darunter zusammen auf den Bildschirm passen. */
  function heightNow() {
    const head = document.querySelector(".a-head")?.getBoundingClientRect().bottom ?? 0;
    const above = plot.getBoundingClientRect().top - box.getBoundingClientRect().top;
    return Math.round(Math.min(460, Math.max(210, innerHeight - head - above - BELOW)));
  }

  function drawPlot() {
    const isShort = matchMedia(SHORT).matches;
    const width = Math.max(280, Math.floor(plot.clientWidth || 640));
    const height = isShort ? 176 : heightNow();
    const isPlain = setting.isPlain();
    const own = isPlain ? null : setting.state.result && pointsOf(setting.state.result);
    const plain = pointsOf(setting.plain);
    const isSpanNow = hasSpan && span !== null && span.id === levers.idOf(setting.state);
    const band = isSpanNow ? [pointsOf(span.low), pointsOf(span.high)] : null;
    const goal = isFund() ? goalOf(contentNow()) : null;
    const guide = isFund() ? 12 : null;
    const all = [...(own ?? []), ...plain, ...(band ?? []).flat()].map(([, value]) => value);
    if (!all.length) {
      clear(plot).append(el("p", { class: "p-empty" }, t("sehen.nichts")));
      return;
    }
    const top = 12;
    const bottom = 26;
    const unit = isFund() ? "Monate" : "";
    const [low, high] = [Math.min(0, ...all), Math.max(guide ?? 0, goal?.months ?? 0, ...all)];
    const most = low === high ? axisPad(low, high, unitOf(setting.state.column)) : high; // alles null: bis 1 in der gezeigten Einheit
    const { values: ticks } = ticksFor(low, most, isShort ? 3 : 4, unit);
    const words = isFund() ? ticks.map((value) => formatNumber(value)) : axisLabels(ticks, unitOf(setting.state.column));
    const left = Math.max(...words.map((text) => textWidth(text, SIZE))) + 12;
    const lines = [
      own && { name: t("sehen.vorschlag"), points: own, strong: true },
      { name: isPlain ? say(`lauf.${setting.state.scenario}`) : t("sehen.ohne_aenderung"), points: plain, strong: isPlain },
      band && { name: t("sehen.hoch"), points: band[1] },
      band && { name: t("sehen.tief"), points: band[0] },
    ].filter((one) => one?.points.length);
    const names = [
      ...lines.map(({ name, points, strong }) => ({ name, at: points.at(-1)[1], strong })),
      ...(guide === null ? [] : [{ name: t("sehen.richtwert"), at: guide }]),
    ];
    const right = isShort ? 12 : Math.max(...names.map(({ name, strong }) => textWidth(name, SIZE, strong ? "strong" : "text"))) + 14;
    const [floor, ceiling] = [ticks[0], ticks.at(-1)];
    const x = (year) => left + ((year - first) / (until - first)) * (width - left - right);
    const y = (value) => top + ((ceiling - value) / (ceiling - floor)) * (height - top - bottom);
    const path = (points) => points.map(([year, value], index) => `${index ? "L" : "M"}${x(year).toFixed(1)},${y(value).toFixed(1)}`).join("");
    const shapes = [];
    if (band) shapes.push(shape("path", { d: `${path(band[1])}${path(band[0].toReversed()).replace("M", "L")}Z`, fill: OWN, opacity: 0.1 }));
    ticks.forEach((value, index) => {
      shapes.push(
        shape("line", { x1: left, x2: width - right, y1: y(value), y2: y(value), stroke: value === 0 ? "#8b93a1" : "#e4e7eb", "stroke-width": 1 }),
        label(left - 7, y(value) + 4.5, words[index], SIZE, { anchor: "end" }),
      );
    });
    for (const year of yearsFor(first, until, width - left - right, SIZE))
      shapes.push(label(x(year), height - 7, year, SIZE, { anchor: year === until && isShort ? "end" : "middle" }));
    if (guide !== null)
      shapes.push(
        shape("line", { x1: left, x2: width - right, y1: y(guide), y2: y(guide), stroke: "#4b5563", "stroke-width": 1, "stroke-dasharray": "4 4" }),
      );
    shapes.push(
      shape("path", { d: path(plain), fill: "none", stroke: isPlain ? OWN : PLAIN, "stroke-width": isPlain ? 2.5 : 2, "stroke-linejoin": "round" }),
    );
    if (own) shapes.push(shape("path", { d: path(own), fill: "none", stroke: OWN, "stroke-width": 2.5, "stroke-linejoin": "round" }));
    if (!isShort) {
      const spots = spread(
        names.map(({ at }) => y(at)),
        SIZE * 1.25,
        top + 4,
        height - bottom,
      );
      names.forEach(({ name, strong = false }, index) => {
        shapes.push(label(width - right + 8, spots[index] + 4.5, name, SIZE, { strong, colour: strong ? INK : "#4b5563" }));
      });
    }
    if (goal && goal.year <= until) {
      const value = (own ?? plain).find(([year]) => year === goal.year)?.[1];
      const isMet = value !== undefined && value >= goal.months - 1e-9;
      const isHigh = y(goal.months) < top + 30;
      shapes.push(
        shape("circle", { cx: x(goal.year), cy: y(goal.months), r: 6, fill: isMet ? INK : "#ffffff", stroke: INK, "stroke-width": 2 }),
        label(x(goal.year), y(goal.months) + (isHigh ? 21 : -11), t("sehen.ziel_kurz"), SIZE, {
          strong: true,
          colour: INK,
          anchor: "middle",
          halo: true,
        }),
      );
    }
    const figure = toNode(
      shape(
        "svg",
        {
          viewBox: `0 0 ${width} ${height}`,
          width,
          height,
          role: "application",
          tabindex: 0,
          "aria-roledescription": t("sehen.grafik"),
          "aria-label": describe(own, plain),
        },
        shapes,
      ),
    );
    // Kleine Fahnen an den Jahren, zu denen es Notizen gibt.
    for (let year = first; year <= until; year += 1) {
      const count = notesAt(`jahr:${setting.state.column}@${year}`);
      if (!count) continue;
      const foot = height - bottom;
      const flag = toNode(
        shape(
          "g",
          {
            class: "w-flag",
            role: "button",
            tabindex: 0,
            "aria-label": t(count === 1 ? "sehen.notiz_jahr" : "sehen.notizen_jahr", { zahl: count, jahr: year }),
            "data-year": year,
          },
          shape("line", { x1: x(year), x2: x(year), y1: y(valueOfYear(own ?? plain, year) ?? 0), y2: foot, stroke: "#b8963a", "stroke-width": 1 }),
          shape("rect", { x: x(year) - 12, y: foot - 24, width: 24, height: 24, fill: "transparent" }),
          shape("path", { d: `M${x(year).toFixed(1)} ${foot - 19}h13v9l-4 4h-9z`, fill: "#fff6d6", stroke: "#b8963a", "stroke-width": 1 }),
        ),
      );
      figure.append(flag);
    }
    const pointer = toNode(shape("g", {}));
    figure.append(pointer);
    scale = { x, y, left, right, top, bottom, width, height, own, plain, pointer };
    const hadFocus = plot.contains(document.activeElement) && !document.activeElement.dataset?.year;
    clear(plot).append(figure);
    if (hadFocus) figure.focus({ preventScroll: true });
    point(hovered ?? chosen);
  }
  const valueOfYear = (points, year) => points.find(([one]) => one === year)?.[1];
  const describe = (own, plain) => {
    const shown = own ?? plain;
    const year = Math.min(2050, until);
    const pending = isOld() ? `${t("sehen.wartet")}. ` : "";
    return (
      pending +
      t(own ? "sehen.beschreibung" : "sehen.beschreibung_ohne", {
        groesse: choice.selectedOptions[0]?.textContent ?? "",
        jahr: year,
        wert: inWords(valueOfYear(shown, year)),
        ohne: inWords(valueOfYear(plain, year)),
      })
    );
  };

  /** Der Zeiger auf einem Jahr und darunter, was dort steht. */
  function point(year) {
    const { x, y, top, bottom, height, own, plain, pointer } = scale;
    const isPlain = setting.isPlain();
    clear(pointer);
    if (year === null || year > until) {
      read.textContent = t(matchMedia("(pointer: coarse)").matches ? "sehen.tippen" : "sehen.zeigen");
      return;
    }
    pointer.append(toNode(shape("line", { x1: x(year), x2: x(year), y1: top, y2: height - bottom, stroke: INK, "stroke-width": 1 })));
    const found = [
      [own, OWN, t("sehen.vorschlag")],
      [plain, isPlain ? OWN : PLAIN, isPlain ? say(`lauf.${setting.state.scenario}`) : t("sehen.ohne_aenderung")],
    ].flatMap(([points, colour, name]) => {
      const value = points && valueOfYear(points, year);
      return value === undefined || value === null ? [] : [{ value, colour, name }];
    });
    for (const { value, colour } of found)
      pointer.append(toNode(shape("circle", { cx: x(year), cy: y(value), r: 4.5, fill: colour, stroke: "#ffffff", "stroke-width": 2 })));
    clear(read).append(
      el("b", {}, String(year)),
      ...found.flatMap(({ value, name }) => [" ", el("span", {}, `${name}: `, el("b", {}, inWords(value)))]),
    );
  }

  const yearAt = ({ clientX }) => {
    const box = plot.firstElementChild.getBoundingClientRect();
    const share = (((clientX - box.left) * scale.width) / box.width - scale.left) / (scale.width - scale.left - scale.right);
    return Math.min(until, Math.max(first, Math.round(first + share * (until - first))));
  };
  const choose = (year) => {
    chosen = year;
    point(year);
    onNote(`jahr:${setting.state.column}@${year}`);
  };
  plot.addEventListener("pointermove", (event) => {
    if (scale === null || !event.target.closest?.("svg")) return;
    hovered = yearAt(event);
    point(hovered);
  });
  plot.addEventListener("pointerleave", () => {
    hovered = null;
    if (scale) point(chosen);
  });
  plot.addEventListener("click", (event) => {
    if (!scale || !event.target.closest?.("svg")) return;
    choose(Number(event.target.closest("[data-year]")?.dataset.year ?? yearAt(event)));
  });
  plot.addEventListener("keydown", (event) => {
    const flag = event.target.closest?.("[data-year]");
    const now = chosen ?? Math.min(2050, until);
    const next = { ArrowLeft: now - 1, ArrowRight: now + 1, PageUp: now - 10, PageDown: now + 10, Home: first, End: until }[event.key];
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      choose(flag ? Number(flag.dataset.year) : now);
    } else if (next !== undefined && !flag) {
      event.preventDefault();
      chosen = chosen === null ? now : Math.min(until, Math.max(first, next));
      point(chosen);
    } else if (event.key === "Escape" && chosen !== null) {
      chosen = null;
      point(null);
    }
  });

  function drawTable() {
    if (!table.open) return;
    const isPlain = setting.isPlain(); // ohne eigene Einstellung gibt es nur eine Reihe
    const own = isPlain ? null : setting.state.result && pointsOf(setting.state.result);
    const plain = pointsOf(setting.plain);
    const heads = [t("sehen.jahr"), ...(isPlain ? [say(`lauf.${setting.state.scenario}`)] : [t("sehen.vorschlag"), t("sehen.ohne_aenderung")])];
    const cell = (points, year) => {
      const value = points && valueOfYear(points, year);
      return el("td", {}, value === undefined || value === null ? "" : inWords(value));
    };
    table.replaceChildren(
      table.firstElementChild,
      el(
        "div",
        { class: "w-scroll", role: "region", tabindex: 0, "aria-label": t("sehen.tabelle"), "aria-busy": String(isOld()) },
        el(
          "table",
          {},
          el(
            "thead",
            {},
            el(
              "tr",
              {},
              heads.map((text) => el("th", { scope: "col" }, text)),
            ),
          ),
          el(
            "tbody",
            {},
            plain.map(([year]) => el("tr", {}, el("th", { scope: "row" }, String(year)), isPlain ? null : cell(own, year), cell(plain, year))),
          ),
        ),
      ),
    );
  }

  function draw() {
    title.textContent = isFund() ? t("sehen.titel") : nameOfColumn(setting.state.column);
    const count = notesAt(`grafik:${setting.state.column}`);
    noteButton.classList.toggle("r-has-note", count > 0);
    noteButton.setAttribute("aria-label", t(count ? "sehen.notizen_grafik" : "sehen.notiz_grafik", { zahl: count }));
    noteButton.title = noteButton.getAttribute("aria-label");
    drawTiles();
    drawPlot();
    drawTable();
    if (hasSpan) computeSpan();
    range.show(until);
    box.classList.toggle("w-old", isOld());
    if (setting.isCurrent && !setting.isMoving) {
      const words = [...tiles.children].map((one) => `${[...one.children].map((part) => part.textContent).join(", ")}.`).join(" ");
      if (said.textContent !== words) said.textContent = words;
    }
  }

  const box = el(
    "div",
    { class: "w-see" },
    tiles,
    said,
    el(
      "div",
      { class: "w-chart" },
      el("div", { class: "w-chart-head" }, title, choice, noteButton, ranges),
      frame,
      el("div", { class: "w-under" }, table, el("label", { class: "w-span" }, spanBox, el("span", {}, t("sehen.spanne")))),
    ),
  );
  host.append(box);
  let width = 0;
  const watch = new ResizeObserver(() => {
    if (!plot.clientWidth || plot.clientWidth === width) return;
    width = plot.clientWidth;
    drawPlot();
  });
  watch.observe(plot);
  return {
    draw,
    nameOf: (column) => (column === FUND ? t("sehen.fonds") : column in runs.quantities ? nameOfColumn(column) : column),
    /** Der Platz über der Zeichnung, zum Beispiel für «Das Modell lädt». */
    plot: frame,
    /** Zeigt ein Jahr, zum Beispiel aus einer Notiz oder der Suche. */
    showYear(year, column = FUND) {
      if (column in runs.quantities && column !== setting.state.column) {
        setting.state.column = column;
        choice.value = column;
      }
      if (year !== null && year > until) until = ENDS.find((end) => end >= year) ?? last;
      chosen = year;
      draw();
      plot.firstElementChild?.focus?.();
      if (year !== null) announce(read.textContent);
    },
    /** Was an einem Ort gerade steht, für «damals und heute». @returns {{ words: string, value: number } | null} */
    valueAt(column, year) {
      const value = column in runs.quantities && setting.isCurrent ? valueAt(setting.run.yearly[column], year) : null;
      if (value === null || value === undefined) return null;
      return {
        words: column === FUND ? fundWords(monthsOf(value)) : formatQuantity(value, unitOf(column), texts),
        value,
      };
    },
    stop: () => watch.disconnect(),
  };
}

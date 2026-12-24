// Die Prognose einer Variablen auf ihrer Karte: links im Diagramm, was gemessen wurde, daneben, womit BFS und BSV rechnen, und
// die eigene Linie der Person. Eine Entwicklung geht durch beliebig viele Punkte (Entscheid Q-2.12), eine Reform hat beliebig viele
// Stufen (Entscheid Q-2.13). Punkte und Stufen lassen sich im Diagramm ziehen, mit den Pfeiltasten schieben oder in Feldern
// eintippen; eine Entwicklung lässt sich auch von Hand zeichnen. Die Linien rechnet das Modell: Diese Datei zeichnet, was der Export
// und der Lauf im Browser liefern, und schreibt die Einstellung.

import { lawText, stageText } from "./beschreibung.js";
import { pointsOf, settingOfPoints, settingOfStages, stagesOf, startFlag } from "./einstellung.js";
import { decimalsOf, formatNumber, formatSigned, parseNumber, yearToUse } from "./format.js";
import { ticksFor } from "./grafik.js";
import { clear, el, formatParameter, laeufe, parameterDisplay, t, valueAt } from "./kern.js";
import { currentRange } from "./zeitraum.js";
import { dragFrom, nearest, reachOf } from "./ziehen.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const PAD = { left: 54, right: 16, top: 24, bottom: 24 };
const YEARS_BEFORE = 30; // so viele Jahre vor dem Basisjahr zeigt das Diagramm, bevor man es ganz öffnet
const MIN_SPAN = 10; // kürzester Ausschnitt in Jahren
const DEAD_ZONE = 6; // Bildpunkte: Ein fast senkrechter Zug ändert nur den Wert, nicht das Jahr
const GRID_EARLY = 5; // Jahre zwischen den Punkten einer gezeichneten Linie bis zum Horizont, danach
const GRID_LATE = 25;

const LINES = { low: "f-tief", base: "f-referenz", high: "f-hoch" };

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const round = (value) => Number(value.toPrecision(12));

function svg(tag, attributes = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) if (value !== null && value !== undefined) node.setAttribute(name, value);
  for (const child of children.flat()) if (child !== null && child !== undefined) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  return node;
}

// Kurze Einheit eines Parameters («Jahre», «Kinder je Frau», «in %»).
const unitShort = (entry) => (parameterDisplay(entry).isShare ? t("karte.einheit_prozent") : entry.unit.replace(/\s*\(.*\)\s*$/, ""));
// Ein Wert so genau, wie sein Regler ihn stellen kann; Anteile mit mindestens zwei Stellen, damit «0,47 %» nicht «0,5 %» wird.
function show(entry, value) {
  const { factor, isShare } = parameterDisplay(entry);
  const digits = Math.min(4, Math.max(decimalsOf(round(entry.slider.step * factor)), isShare ? 2 : 0));
  return formatParameter(entry, Number((value * factor).toFixed(digits)) / factor);
}

// ctx: { annahmen, state, change(id, setting | null, live), settle(), scenarioValue(id), complement, readonly, ownName, behind(id) }. behind:
// die unsichere Annahme, die diesen Wert gerade ändert (unsicher.js), oder null. readonly: nur ansehen (Seite «Vorstellen»), ohne Griffe und Zeilen; ownName: wie die eigene Linie dort heisst. Gibt { picks, chart, editor, views,
// draw(), points(), setHorizon(wert) } zurück.
export function createForecast(ctx, id) {
  const { annahmen, state } = ctx;
  const entry = annahmen.parameters[id];
  const law = Boolean(entry.slider.reform);
  const follow = entry.continued_by && annahmen.parameters[entry.continued_by].slider?.offered ? entry.continued_by : null;
  const card = annahmen.cards?.[id] ?? null;
  const facts = annahmen.statistics?.[id] ?? null;
  const past = card?.past ?? facts?.past ?? null;
  const base = laeufe.model.base_year;
  const first = laeufe.model.first_projection_year;
  const last = laeufe.model.last_year;
  const horizon = entry.horizon;
  const office = horizon === Math.max(...laeufe.model.horizons) ? t("prognose.bfs") : t("prognose.bsv");
  const display = parameterDisplay(entry);
  const ownName = ctx.ownName ?? t("karte.eigene_linie");
  const raw = (key) => state.values[key];
  const changedHere = () => raw(id) !== undefined || (follow !== null && raw(follow) !== undefined);

  // --- Womit andere rechnen und was das Modell aus der Einstellung macht ----------------------------------

  const parameterAt = (key, scenario, year) => valueAt(annahmen.parameters[key].values[scenario] ?? annahmen.parameters[key].values.base, year);
  const officialAt = (scenario, year) => (year < base || year > last ? null : ((card ? laeufe.runs[scenario].cards[id].values[year - base] : parameterAt(id, scenario, year)) ?? null));
  const scenariosDiffer = () => [first, horizon ?? first].some((year) => officialAt("low", year) !== officialAt("base", year) || officialAt("high", year) !== officialAt("base", year));
  const ownValues = () => (card ? state.result?.cards[id].values : law ? state.result?.laws?.[id] : state.result?.rates?.[id]) ?? null;
  // Die eigene Linie: nach einer Einstellung auf dieser Karte, oder wenn eine andere Einstellung diese Grösse mitbewegt (weniger
  // Einwanderung senkt auch die Auswanderung).
  function ownAt(year) {
    const value = ownValues()?.[year - base];
    return year < base || value === undefined ? null : value;
  }
  const moved = () => Boolean(ownValues()) && (changedHere() || Boolean(ctx.behind?.(id)) || (card !== null && [2030, 2050, horizon, last].some((year) => Math.abs((ownAt(year) ?? 0) - (officialAt(state.scenario, year) ?? 0)) > 1e-6 * Math.abs(officialAt(state.scenario, year) ?? 1))));
  const pastAt = (year) => {
    const place = past?.years.indexOf(year) ?? -1;
    return place < 0 ? null : past.values[place];
  };

  // --- Punkte und Stufen ---------------------------------------------------------------------------------------

  // Alle Punkte der eigenen Linie, dazu die zwei festen Jahre (Ende der amtlichen Reihe, letztes Jahr): solange sie nicht eingestellt
  // sind, mit dem Wert, den die eigene Linie dort hat, sonst mit dem des Szenarios.
  function points() {
    const own = [...pointsOf(raw(id), horizon).map((point) => ({ ...point, key: id })), ...(follow ? pointsOf(raw(follow), last).map((point) => ({ ...point, key: follow })) : [])].map((point) => ({ ...point, own: true, fixed: point.year === horizon || point.year === last }));
    for (const [key, year] of [[id, horizon], [follow, last]]) {
      if (key && !own.some((point) => point.year === year)) own.push({ key, year, level: (changedHere() ? ownAt(year) : null) ?? parameterAt(key, state.scenario, year), own: false, fixed: true });
    }
    return own.sort((a, b) => a.year - b.year);
  }

  // Schreibt eine Liste eigener Punkte. Ein einziger Punkt im Jahr des Reglers auf dem Wert des Szenarios ist keine Einstellung.
  function writePoints(list, live) {
    const flag = startFlag(raw(id));
    const parts = [[id, horizon, list.filter((point) => point.year <= horizon), flag], ...(follow ? [[follow, last, list.filter((point) => point.year > horizon), undefined]] : [])];
    const leaves = parts[0][2].length > 0;
    for (const [key, year, own, start] of parts) {
      const quiet = own.length === 1 && own[0].year === year && own[0].level === parameterAt(key, state.scenario, year) && (key === id || !leaves);
      const next = settingOfPoints(quiet ? [] : own.map(({ year: at, level }) => ({ year: at, level })), year, start);
      if (JSON.stringify(next) !== JSON.stringify(raw(key) ?? null)) ctx.change(key, next, live);
      else if (!live) ctx.settle?.();
    }
  }

  // Der Wert des Gesetzes in einem Jahr: Manche Gesetze haben einen Verlauf, zum Beispiel der Rentenzuschlag der Übergangsgeneration.
  const lawAt = (year) => officialAt(state.scenario, year) ?? ctx.scenarioValue(id);
  function followsLaw({ value, start }) {
    for (let year = start; year <= last; year += 1) if (lawAt(year) !== value) return false;
    return true;
  }
  // Startjahr und Übergang, solange noch keine Stufe eingestellt ist (der Wert steht dann auf dem Gesetz). Vorgeschlagen ist das Jahr,
  // ab dem auch der Finanzierungsbedarf rechnet: Eine Reform braucht Zeit für Parlament und Abstimmung.
  const draft = { start: laeufe.model.reform_start, per_year: null };
  const stages = () => {
    const own = stagesOf(raw(id), first);
    return own.length ? own.map((stage) => ({ ...stage, own: true })) : [{ value: lawAt(draft.start), ...draft, own: false }];
  };
  // valued: Die Person hat gerade einen Wert gesetzt und nicht nur das Jahr oder den Übergang.
  function writeStages(list, live, valued = false) {
    const [only] = list;
    // Keine Einstellung ist eine Stufe, die am Gesetz nichts ändert, und die erste, solange nur ihr Jahr oder ihr Übergang verstellt ist.
    const quiet = list.length === 1 && (followsLaw(only) || (!valued && raw(id) === undefined && only.value === lawAt(draft.start)));
    if (list.length === 1) Object.assign(draft, { start: only.start, per_year: only.per_year });
    const next = quiet ? null : settingOfStages(list.map(({ value, start, per_year }) => ({ value, start, per_year })), first);
    if (JSON.stringify(next) !== JSON.stringify(raw(id) ?? null)) ctx.change(id, next, live);
    else if (live) draw();
    else ctx.settle?.();
  }

  // Punkte und Stufen heissen im Diagramm und in den Zeilen gleich: Jahr, Wert, Regler.
  const items = () => (law ? stages().map((stage) => ({ ...stage, key: id, year: stage.start, level: stage.value, fixed: false })) : points());
  const sliderOf = (item) => annahmen.parameters[item.key].slider;
  const snap = (item, value) => {
    const { min, max, step } = sliderOf(item);
    return round(clamp(Math.round((value - min) / step) * step + min, min, max));
  };

  // Der erlaubte Bereich des Jahres: zwischen den Nachbarn und auf der eigenen Seite des amtlichen Horizonts.
  function yearLimits(list, place) {
    const item = list[place];
    const [low, high] = law ? [first, last] : item.key === id ? [first, horizon - 1] : [horizon + 1, last - 1];
    return [Math.max(low, (list[place - 1]?.year ?? low - 1) + 1), Math.min(high, (list[place + 1]?.year ?? high + 1) - 1)];
  }

  function setItem(place, { year, level }, live = false) {
    const list = items();
    const item = { ...list[place], ...(year === undefined ? {} : { year, start: year }), ...(level === undefined ? {} : { level, value: level }), own: true };
    list[place] = item;
    if (law) writeStages(list, live, level !== undefined);
    else writePoints(list.filter((point) => point.own), live);
  }

  function removeItem(place) {
    const list = items().filter((item, position) => position !== place && item.own);
    if (law) writeStages(list, false);
    else writePoints(list, false);
  }

  // Ein neuer Punkt in der Mitte der grössten Lücke, auf der Linie, wie sie dort verläuft.
  const lineAt = (year) => (moved() ? ownAt(year) : null) ?? officialAt(state.scenario, year);
  function addPoint(year = null, level = null) {
    const list = points();
    const years = [base, ...list.map((point) => point.year)];
    let at = year;
    if (at === null) {
      const gaps = years.slice(1).map((next, place) => ({ from: years[place], length: Math.min(next, horizon) - years[place] })).filter((gap) => gap.from < horizon);
      const widest = gaps.reduce((best, gap) => (gap.length > best.length ? gap : best), { from: base, length: 0 });
      at = widest.length > 1 ? Math.round(widest.from + widest.length / 2) : null;
    }
    if (at === null || at <= base || at >= last || years.includes(at)) return;
    const key = at <= horizon ? id : follow;
    if (!key) return;
    const item = { key, year: at, own: true };
    item.level = snap(item, level ?? lineAt(at));
    writePoints([...list.filter((point) => point.own), item], false);
    focusRow(at);
  }

  // Eine neue Stufe nach der letzten: fünf Jahre später, noch einmal um gleich viel.
  function addStage() {
    const list = stages();
    const end = list.at(-1);
    const before = list.at(-2)?.value ?? lawAt(end.start);
    const change = end.value === before ? 4 * entry.slider.step : end.value - before;
    const start = Math.min(last, end.start + 5);
    if (start <= end.start) return;
    const item = { key: id };
    writeStages([...(end.own ? list : [{ ...end, value: snap(item, end.value + change) }]), ...(end.own ? [{ value: snap(item, end.value + change), start, per_year: end.per_year }] : [])], false);
    if (end.own) focusRow(start);
  }

  // --- Das Diagramm ----------------------------------------------------------------------------------------

  const box = el("div", { class: "prognose-bild" });
  const info = el("div", { class: "grafik-tipp karte-tipp leer", role: "status" }, t("karte.tipp_leer"));
  const zoomBox = el("div", { class: "karte-zoom", role: "group", "aria-label": t("karte.zoom_titel") });
  let window_ = null; // eigener Ausschnitt; ohne ihn gilt der Standard
  let probe = null; // gewähltes Jahr
  let frozen = null; // Achse während des Ziehens, damit sie nicht springt
  let held = null; // das Bild, in dem Finger oder Maus gerade etwas halten
  let drawing = null; // gezeichnete Linie: Jahr -> Wert
  let drawMode = false;
  let focusHandle = null; // Griff, der nach dem Neuzeichnen den Fokus behält
  let redrawing = false; // das Bild wird gerade ersetzt; ein Griff verliert den Fokus dann nur scheinbar

  const fullWindow = () => ({ from: past ? Math.min(past.years[0], base) : base, to: last });
  function standardWindow() {
    const full = fullWindow();
    const reach = items().filter((item) => item.own).map((item) => item.year);
    return { from: Math.max(full.from, base - YEARS_BEFORE), to: Math.min(last, Math.max(currentRange().bis, horizon ?? 0, base + MIN_SPAN, ...reach.map((year) => year + 3))) };
  }
  const window = () => window_ ?? standardWindow();

  function setWindow(from, to) {
    const full = fullWindow();
    const span = clamp(Math.round(to - from), MIN_SPAN, full.to - full.from);
    const begin = clamp(Math.round(from), full.from, full.to - span);
    window_ = { from: begin, to: begin + span };
    drawChart();
  }
  function zoomBy(factor, around = null) {
    const win = window();
    const centre = around ?? (probe !== null && probe >= win.from && probe <= win.to ? probe : clamp(base, win.from, win.to));
    const span = (win.to - win.from) * factor;
    setWindow(centre - ((centre - win.from) / (win.to - win.from)) * span, centre - ((centre - win.from) / (win.to - win.from)) * span + span);
  }

  function yDomain(win, list) {
    const values = [];
    const add = (value) => value !== null && value !== undefined && Number.isFinite(value) && values.push(value);
    for (let year = win.from; year <= win.to; year += 1) {
      if (year <= base) add(pastAt(year));
      if (year >= base) {
        for (const name of law ? [state.scenario] : laeufe.model.official) add(officialAt(name, year));
        if (moved()) add(ownAt(year));
      }
    }
    for (const item of list) if (item.year >= win.from && item.year <= win.to) add(item.level);
    if (!values.length) add(ctx.scenarioValue(id));
    let low = Math.min(...values);
    let high = Math.max(...values);
    const { min, max, step } = entry.slider;
    if (law) return [Math.max(Math.min(min, low), low - 6 * step), Math.min(Math.max(max, high), high + 10 * step)];
    const pad = (high - low || Math.abs(high) || 1) * 0.12;
    return [low - pad, high + pad];
  }

  // Linie durch Jahreswerte; «step» zeichnet Stufen (Gesetze gelten ab einem Jahr).
  function path(from, to, valueOf, x, y, step = false) {
    let d = "";
    for (let year = from; year <= to; year += 1) {
      const value = valueOf(year);
      if (value === null || value === undefined) continue;
      const at = `${x(year).toFixed(1)},${y(value).toFixed(1)}`;
      d += !d ? `M${at}` : step ? `H${x(year).toFixed(1)}V${y(value).toFixed(1)}` : `L${at}`;
    }
    return d;
  }

  function drawChart() {
    const win = window();
    const width = clamp(Math.round(box.clientWidth) || 440, 280, 680);
    const height = width < 400 ? 220 : 262;
    const list = items();
    const [low, high] = frozen ?? yDomain(win, list);
    const x = (year) => PAD.left + ((year - win.from) / (win.to - win.from)) * (width - PAD.left - PAD.right);
    const y = (value) => PAD.top + ((high - value) / (high - low)) * (height - PAD.top - PAD.bottom);
    const yearAt = (px) => win.from + ((px - PAD.left) / (width - PAD.left - PAD.right)) * (win.to - win.from);
    const levelAt = (py) => high - ((py - PAD.top) / (height - PAD.top - PAD.bottom)) * (high - low);
    const root = svg("svg", { viewBox: `0 0 ${width} ${height}`, width, height, class: `prognose-diagramm${drawMode ? " zeichnen" : ""}`, role: "group", "aria-label": `${entry.label}: ${t("karte.diagramm")}` });
    const inside = (from, to) => [clamp(from, win.from, win.to), clamp(to, win.from, win.to)];

    // Zonen: gemessen, amtlich bis zum Horizont, eigene Annahme des Modells
    const zones = law
      ? [["beobachtet", win.from, base, t("zone.beobachtet.mini")], ["amtlich", base, win.to, t("karte.gesetz_gilt")]]
      : [["beobachtet", win.from, base, t("zone.beobachtet.mini")], ["amtlich", base, horizon, office], ["fortgeschrieben", horizon, win.to, t("prognose.modell")]];
    for (const [kind, from, to, label] of zones) {
      const [a, b] = inside(from, to);
      if (b <= a) continue;
      root.append(svg("rect", { class: `g-zone g-zone-${kind}`, x: x(a), y: PAD.top, width: x(b) - x(a), height: height - PAD.top - PAD.bottom }), svg("rect", { class: `g-band g-band-${kind}`, x: x(a), y: 2, width: x(b) - x(a), height: 16 }));
      if (label.length * 6.6 < x(b) - x(a) - 6) root.append(svg("text", { class: `g-bandtext g-bandtext-${kind}`, x: x(a) + 4, y: 14 }, label));
    }
    // Gitter und Achsen
    for (const value of ticksFor(low, high, 4)) {
      if (value < low || value > high) continue;
      root.append(svg("line", { class: value === 0 ? "g-null" : "g-gitter", x1: PAD.left, x2: width - PAD.right, y1: y(value), y2: y(value) }), svg("text", { class: "g-text", x: PAD.left - 6, y: y(value) + 4, "text-anchor": "end" }, formatParameter(entry, Number(value.toPrecision(5)))));
    }
    const span = win.to - win.from;
    const yearStep = [1, 2, 5, 10, 20, 25, 50].find((step) => (span / step) * 42 <= width - PAD.left - PAD.right) ?? 50;
    for (let year = Math.ceil(win.from / yearStep) * yearStep; year <= win.to; year += yearStep) root.append(svg("line", { class: "g-achse", x1: x(year), x2: x(year), y1: height - PAD.bottom, y2: height - PAD.bottom + 4 }), svg("text", { class: "g-text", x: x(year), y: height - 6, "text-anchor": "middle" }, year));

    const clip = `prognose-${id}`;
    const plot = svg("g", { "clip-path": `url(#${clip})` });
    root.append(svg("clipPath", { id: clip }, svg("rect", { x: PAD.left, y: PAD.top, width: width - PAD.left - PAD.right, height: height - PAD.top - PAD.bottom })), plot);
    const [a, b] = inside(base, last);

    if (law) {
      if (past) plot.append(svg("path", { class: "g-linie p-vergangen", d: path(Math.max(win.from, past.years[0]), Math.min(base, win.to), pastAt, x, y, true) }));
      plot.append(svg("path", { class: "g-linie f-referenz", d: path(a, b, (year) => officialAt(state.scenario, year), x, y, true) }));
      if (moved()) plot.append(svg("path", { class: "g-linie f-eigen", d: path(a, b, ownAt, x, y, true) }));
    } else {
      const end = Math.min(b, horizon);
      if (scenariosDiffer()) {
        // Manche Reihen beginnen erst nach dem Basisjahr: Die Fläche beginnt dort, wo alle Szenarien einen Wert haben.
        const edge = (year, pick) => {
          const values = laeufe.model.official.map((name) => officialAt(name, year));
          return values.includes(null) ? null : pick(...values);
        };
        const upper = path(a, b, (year) => edge(year, Math.max), x, y);
        const lower = [];
        for (let year = b; year >= a; year -= 1) {
          const value = edge(year, Math.min);
          if (value !== null) lower.push(`L${x(year).toFixed(1)},${y(value).toFixed(1)}`);
        }
        if (upper && b > a) plot.append(svg("path", { class: "g-spanne", d: `${upper}${lower.join("")}Z` }));
        for (const name of ["low", "high"]) plot.append(svg("path", { class: "g-linie p-rand", d: path(a, end, (year) => officialAt(name, year), x, y) }), svg("path", { class: "g-linie p-rand fort", d: path(Math.max(a, horizon), b, (year) => officialAt(name, year), x, y) }));
      }
      if (past) {
        const years = past.years.filter((year) => year >= win.from && year <= Math.min(base, win.to));
        if (!card) plot.append(svg("path", { class: "g-linie p-gemessen", d: path(win.from, Math.min(base, win.to), pastAt, x, y) }));
        for (const year of years) plot.append(svg("circle", { class: "g-marker p-referenz", cx: x(year), cy: y(pastAt(year)), r: span > 90 ? 1.9 : 2.6 }));
        // Raten schwanken stark: Der Mittelwert der letzten Jahre macht sie mit der Annahme vergleichbar.
        const mean = card ? null : facts?.summary?.means?.at(-1);
        if (mean && mean.to >= win.from) {
          const [from, to] = inside(mean.from, mean.to);
          plot.append(svg("line", { class: "p-mittel", x1: x(from), x2: x(to), y1: y(mean.value), y2: y(mean.value) }));
        }
      }
      plot.append(svg("path", { class: "g-linie f-referenz", d: path(a, end, (year) => officialAt(state.scenario, year), x, y) }), svg("path", { class: "g-linie f-fortsetzung", d: path(Math.max(a, horizon), b, (year) => officialAt(state.scenario, year), x, y) }));
      if (moved()) plot.append(svg("path", { class: "g-linie f-eigen", d: path(a, b, ownAt, x, y) }));
    }
    if (drawing) plot.append(svg("path", { class: "g-linie p-zeichnung", d: [...drawing.entries()].sort((one, two) => one[0] - two[0]).map(([year, value], place) => `${place ? "L" : "M"}${x(year).toFixed(1)},${y(value).toFixed(1)}`).join("") }));

    // Zeiger: das gewählte Jahr
    const cursor = svg("line", { class: "karte-cursor", y1: PAD.top, y2: height - PAD.bottom, visibility: "hidden" });
    const mark = svg("circle", { class: "karte-cursor-punkt", r: 4, visibility: "hidden" });
    const area = svg("rect", { class: "karte-flaeche", x: PAD.left, y: PAD.top, width: width - PAD.left - PAD.right, height: height - PAD.top - PAD.bottom, tabindex: 0, role: "slider", "aria-label": t("karte.schieber"), "aria-valuemin": win.from, "aria-valuemax": win.to, "aria-valuenow": probe ?? base });
    root.append(cursor, mark, area);
    // Beim Ziehen zeichnet sich das Diagramm laufend neu: Es zählt immer das, das gerade in der Seite steht.
    const toChart = (event) => {
      const at = box.firstElementChild.getBoundingClientRect();
      return [((event.clientX - at.left) * width) / at.width, ((event.clientY - at.top) * height) / at.height];
    };
    const select = (wanted) => {
      probe = clamp(Math.round(wanted), win.from, win.to);
      cursor.setAttribute("x1", x(probe));
      cursor.setAttribute("x2", x(probe));
      cursor.removeAttribute("visibility");
      const value = probe <= base ? pastAt(probe) : lineAt(probe);
      if (value === null || value === undefined || items().some((item) => item.own && item.year === probe)) mark.setAttribute("visibility", "hidden");
      else {
        mark.setAttribute("cx", x(probe));
        mark.setAttribute("cy", y(value));
        mark.removeAttribute("visibility");
      }
      area.setAttribute("aria-valuenow", probe);
      area.setAttribute("aria-valuetext", String(probe));
      showYear(probe);
    };
    area.addEventListener("pointermove", (event) => !drawing && select(yearAt(toChart(event)[0])));
    area.addEventListener("pointerdown", (event) => (drawMode ? startDrawing(event, root, { toChart, yearAt, levelAt, domain: [low, high] }) : select(yearAt(toChart(event)[0]))));
    area.addEventListener("dblclick", (event) => {
      if (law || drawMode || ctx.readonly) return;
      const [px, py] = toChart(event);
      const year = Math.round(yearAt(px));
      if (year > base) addPoint(year, levelAt(py));
    });
    area.addEventListener(
      "wheel",
      (event) => {
        if (!event.ctrlKey && !event.metaKey) return; // ohne Strg bleibt das Rad zum Scrollen der Seite
        event.preventDefault();
        zoomBy(event.deltaY < 0 ? 0.7 : 1.4, Math.round(yearAt(toChart(event)[0])));
      },
      { passive: false },
    );
    area.addEventListener("keydown", (event) => {
      if (event.key === "+" || event.key === "-") {
        event.preventDefault();
        zoomBy(event.key === "+" ? 0.5 : 2);
        return;
      }
      const now = probe ?? base;
      const step = event.shiftKey ? 10 : 1;
      const next = { ArrowLeft: now - step, ArrowRight: now + step, Home: win.from, End: win.to }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(next);
    });

    const labels = []; // wo schon ein Wert steht
    const handles = []; // die Punkte zum Anfassen: { at: [x, y], grab(event) }
    if (!drawMode) list.forEach((item, place) => drawHandle(root, item, place, { x, y, win, width, height, toChart, yearAt, levelAt, domain: [low, high], list, labels, handles }));
    const near = (event, pointerType) => nearest(handles, toChart(event), reachOf(pointerType));
    root.addEventListener("pointerdown", (event) => event.button === 0 && near(event, event.pointerType)?.grab(event));
    // Fasst ein Finger einen Punkt an, darf der Browser nicht zugleich die Seite schieben: Er bräche das Ziehen sonst nach dem zweiten Schritt ab.
    // «touch-action» genügt dafür nicht, Chrome beachtet es bei einem Punkt in einem SVG nicht.
    root.addEventListener("touchstart", (event) => event.touches.length === 1 && near(event.touches[0], "touch") && event.preventDefault(), { passive: false });
    if (!law && !drawMode && scenariosDiffer()) labelScenarios(plot, x, y, win, width, labels);
    // Was ein Finger tut, meldet der Browser nur dem Punkt, den er berührt hat. Darum bleibt dessen Bild unsichtbar stehen, bis er loslässt:
    // Nähme man es aus der Seite, wäre das Ziehen auf dem Handy nach dem ersten Schritt zu Ende.
    redrawing = true;
    for (const old of [...box.children]) if (old !== held) old.remove();
    held?.classList.add("gehalten");
    held?.setAttribute("aria-hidden", "true");
    box.prepend(root);
    if (probe !== null && probe >= win.from && probe <= win.to) select(probe);
    if (focusHandle !== null) box.querySelector(`[data-griff="${focusHandle}"]`)?.focus({ preventScroll: true });
    redrawing = false;
    drawZoom(win);
  }

  // Die Namen der Szenarien stehen an ihren Linien, dort wo die Spanne am breitesten ist (Ende der amtlichen Reihe): aussen, sonst
  // innen, und gar nicht, wo schon der Wert eines eigenen Punkts steht oder die eigene Linie durchläuft.
  function labelScenarios(plot, x, y, win, width, labels) {
    const at = clamp(horizon, win.from, win.to);
    for (const [name, text, sides] of [["high", t("karte.hoch"), [-5, 13]], ["low", t("karte.tief"), [13, -5]]]) {
      const value = officialAt(name, at);
      if (value === null || Math.abs(y(value) - y(officialAt("base", at) ?? value)) < 12) continue;
      const right = x(at) - (x(at) + 60 < width - PAD.right ? 0 : 6);
      const words = `${office} ${text}`;
      const half = words.length * 3.3;
      const crossed = (line) => [at, at - 4, at - 8].some((year) => moved() && Math.abs(y(ownAt(year) ?? value) - (line - 4)) < 11);
      const dy = sides.find((side) => !crossed(y(value) + side) && !labels.some((other) => Math.abs(other.at - (right - half)) < other.half + half && Math.abs(other.y - (y(value) + side)) < 15));
      if (dy === undefined) continue;
      plot.append(svg("text", { class: "p-name", x: right, y: y(value) + dy, "text-anchor": "end" }, words));
    }
  }

  // Etwas im Bild wird gezogen: Bild und Achse bleiben stehen, bis der Zeiger loslässt.
  function hold(event, root, domain, move, done) {
    event.preventDefault();
    held = root;
    frozen = domain;
    dragFrom(event, move, () => {
      held = null;
      frozen = null;
      done();
    });
  }

  // Ein Griff: ein Punkt der Linie oder eine Stufe. Ziehen ändert den Wert und, wo es frei ist, das Jahr.
  function drawHandle(root, item, place, scale) {
    const { x, y, win, width, height, toChart, yearAt, levelAt, domain, list, labels, handles } = scale;
    if (item.year < win.from || item.year > win.to) return;
    const text = law ? stageText(show(entry, item.level), item.year, item.per_year ?? null) : show(entry, item.level);
    if (ctx.readonly && !item.own) return;
    const node = svg("circle", { class: `karte-punkt${item.own ? " eigen" : ""}${item.fixed || ctx.readonly ? "" : " frei"}`, cx: x(item.year), cy: y(item.level), r: ctx.readonly ? 5 : 7, tabindex: 0, role: "slider", "data-griff": place, "aria-label": t(law ? "prognose.griff_stufe" : "prognose.griff_punkt", { name: entry.label, jahr: item.year }), "aria-valuenow": item.level, "aria-valuetext": text }, svg("title", {}, text));
    if (item.own) {
      // Der Wert steht über dem Griff, bei Platzmangel darunter, sonst nur in der Zeile und beim Zeigen.
      const half = text.length * 3.8;
      const at = clamp(x(item.year), PAD.left + half, width - 4 - half);
      const free = [y(item.level) - 13, y(item.level) + 23].find((height_) => height_ > PAD.top && height_ < height - PAD.bottom && !labels.some((other) => Math.abs(other.at - at) < other.half + half + 4 && Math.abs(other.y - height_) < 15));
      if (free !== undefined) {
        labels.push({ at, half, y: free });
        root.append(svg("text", { class: "p-wert", x: at, y: free, "text-anchor": "middle" }, text));
      }
    }
    if (ctx.readonly) {
      for (const name of ["tabindex", "role", "aria-label", "aria-valuenow", "aria-valuetext", "data-griff"]) node.removeAttribute(name);
      root.append(node);
      return;
    }
    const spot = [x(item.year), y(item.level)];
    const grab = (event) => {
      node.setPointerCapture?.(event.pointerId);
      focusHandle = place;
      probe = item.year;
      const [startX, startY] = toChart(event);
      const beside = [startX - spot[0], startY - spot[1]]; // Der Punkt behält seinen Abstand zum Finger, statt zu ihm zu springen.
      const [from, to] = yearLimits(list, place);
      let sideways = false;
      const move = (at) => {
        const [px, py] = toChart(at);
        sideways ||= Math.abs(px - startX) > DEAD_ZONE;
        const year = sideways && !item.fixed && to >= from ? clamp(Math.round(yearAt(px - beside[0])), from, to) : undefined;
        probe = year ?? probe;
        setItem(place, { year, level: snap(item, levelAt(py - beside[1])) }, true);
      };
      hold(event, root, domain, move, () => {
        ctx.settle?.();
        draw();
      });
    };
    handles.push({ at: spot, grab });
    node.addEventListener("focus", () => {
      focusHandle = place;
    });
    node.addEventListener("blur", () => {
      if (!redrawing) focusHandle = null;
    });
    node.addEventListener("keydown", (event) => {
      const { step } = sliderOf(item);
      const by = event.shiftKey ? 5 : 1;
      const [from, to] = yearLimits(list, place);
      const change = {
        ArrowUp: { level: snap(item, item.level + by * step) },
        ArrowDown: { level: snap(item, item.level - by * step) },
        ArrowRight: item.fixed ? null : { year: clamp(item.year + by, from, to) },
        ArrowLeft: item.fixed ? null : { year: clamp(item.year - by, from, to) },
      }[event.key];
      if (change) {
        event.preventDefault();
        focusHandle = place;
        setItem(place, change);
      } else if (event.key === "Delete" && item.own) {
        event.preventDefault();
        focusHandle = null;
        removeItem(place);
      }
    });
    root.append(node);
  }

  // Eine Linie von Hand zeichnen: Beim Loslassen werden daraus Punkte alle fünf Jahre bis zum Ende der amtlichen Reihe, danach alle 25.
  function startDrawing(event, root, { toChart, yearAt, levelAt, domain }) {
    drawing = new Map();
    let before = null;
    const collect = (at) => {
      const [px, py] = toChart(at);
      const year = clamp(Math.round(yearAt(px)), first, last);
      const level = clamp(levelAt(py), ...domain);
      // Schnelle Züge lassen Jahre aus: dazwischen auf der Geraden.
      if (before) for (let step = before.year; step !== year; step += Math.sign(year - before.year)) drawing.set(step, before.level + ((level - before.level) * (step - before.year)) / (year - before.year));
      drawing.set(year, level);
      before = { year, level };
      drawChart();
    };
    hold(event, root, domain, collect, () => {
      const line = drawing;
      drawing = null;
      drawMode = false;
      message.textContent = "";
      drawButton?.setAttribute("aria-pressed", "false");
      if (line.size > 1) takeDrawing(line);
      else draw();
    });
    collect(event);
  }

  function takeDrawing(line) {
    const from = Math.min(...line.keys());
    const to = Math.max(...line.keys());
    const grid = [horizon, last];
    for (let year = Math.ceil(first / GRID_EARLY) * GRID_EARLY; year < horizon; year += GRID_EARLY) grid.push(year);
    for (let year = horizon + GRID_LATE; year < last; year += GRID_LATE) grid.push(year);
    const kept = points().filter((point) => point.own && (point.year < from || point.year > to));
    const drawn = [...new Set(grid)].filter((year) => line.has(year) && (year <= horizon || follow)).map((year) => {
      const item = { key: year <= horizon ? id : follow, year, own: true };
      return { ...item, level: snap(item, line.get(year)) };
    });
    // Ein kurzer Zug zwischen zwei Rasterjahren setzt einen Punkt an seinem Ende.
    if (!drawn.length) drawn.push({ key: to <= horizon ? id : follow, year: to, own: true, level: snap({ key: to <= horizon ? id : follow }, line.get(to)) });
    writePoints([...kept, ...drawn].sort((one, two) => one.year - two.year), false);
  }

  // Was in einem Jahr gilt: gemessen mit Quelle, sonst jede amtliche Linie und die eigene.
  function showYear(year) {
    const rows = [];
    const seen = year <= base ? pastAt(year) : null;
    if (seen !== null) rows.push([t(law ? "karte.gesetz" : "karte.gemessen"), seen, "f-referenz"]);
    if (year > base) {
      const names = law || !scenariosDiffer() ? [state.scenario] : ["low", "base", "high"];
      for (const name of names) {
        const value = officialAt(name, year);
        if (value !== null) rows.push([law ? t("karte.gesetz") : nameOf(name, year), value, law ? "f-referenz" : LINES[name]]);
      }
      const own = moved() ? ownAt(year) : null;
      if (own !== null) rows.push([ownName, own, "f-eigen"]);
    }
    info.className = "grafik-tipp karte-tipp";
    info.replaceChildren(
      el("strong", { class: "tipp-jahr" }, year),
      ...rows.map(([name, value, cls]) => el("span", { class: "zeile" }, el("span", { class: `tipp-farbe ${cls}`, "aria-hidden": "true" }), `${name}: `, el("strong", { class: "tipp-wert" }, show(entry, value)))),
      rows.length ? "" : el("span", {}, t("karte.kein_wert")),
      seen !== null && past.source ? sourceOf(year) : "",
    );
  }
  const nameOf = (scenario, year = base) => {
    const variant = { low: t("karte.tief"), base: t("karte.referenz"), high: t("karte.hoch") }[scenario];
    return horizon && year > horizon ? t("prognose.modell_variante", { variante: variant }) : `${office} ${variant}`;
  };

  function sourceOf(year) {
    const source = annahmen.sources?.[past.source];
    const place = past.at?.[past.years.indexOf(year)];
    return el("span", { class: "tipp-quelle" }, `${t("karte.quelle")}: `, source ? el("a", { href: source.url, rel: "noopener noreferrer" }, `${source.publisher}, ${source.title}`) : past.source, place ? `, ${place}` : "");
  }

  function drawZoom(win) {
    const full = fullWindow();
    const standard = standardWindow();
    const same = (from, to) => win.from === from && win.to === to;
    const choice = (text, from, to, onclick) => el("button", { type: "button", class: "wahl", "aria-pressed": String(same(from, to)), onclick }, text);
    const tool = (label, text, onclick, disabled) => el("button", { type: "button", class: "knopf-leise karte-zoom-knopf", "aria-label": label, title: label, disabled, onclick }, text);
    zoomBox.replaceChildren(
      choice(t("prognose.ausschnitt", { von: standard.from, bis: standard.to }), standard.from, standard.to, () => {
        window_ = null;
        drawChart();
      }),
      full.from === standard.from && full.to === standard.to ? "" : choice(t("prognose.ausschnitt", { von: full.from, bis: full.to }), full.from, full.to, () => setWindow(full.from, full.to)),
      tool(t("karte.zoom_rein"), "+", () => zoomBy(0.5), win.to - win.from <= MIN_SPAN),
      tool(t("karte.zoom_raus"), "−", () => zoomBy(2), same(full.from, full.to)),
      tool(t("karte.zoom_frueher"), "◀", () => setWindow(win.from - (win.to - win.from) / 2, win.to - (win.to - win.from) / 2), win.from <= full.from),
      tool(t("karte.zoom_spaeter"), "▶", () => setWindow(win.from + (win.to - win.from) / 2, win.to + (win.to - win.from) / 2), win.to >= full.to),
      same(standard.from, standard.to) || same(full.from, full.to) ? "" : el("span", { class: "karte-zoom-stand" }, t("karte.zoom_ausschnitt", { von: win.from, bis: win.to })),
    );
  }

  // --- Schnellwahl ---------------------------------------------------------------------------------------------

  const picks = el("div", { class: "schnellwahl", role: "group", "aria-label": t("karte.schnellwahl") });
  function drawPicks() {
    if (law) {
      picks.replaceChildren(
        el("button", { type: "button", class: "wahl", "aria-pressed": String(!changedHere()), onclick: () => ctx.change(id, null) }, t("prognose.wie_gesetz", { wert: lawText(annahmen, id, state.scenario) })),
        el("button", { type: "button", class: "wahl", "aria-pressed": String(changedHere()), onclick: () => rows[0]?.focus() }, t("prognose.eigene_reform")),
      );
      return;
    }
    // Tief und hoch nur, wo sie sich von der Referenz unterscheiden: Zwei Knöpfe mit demselben Wert wären keine Wahl.
    const names = ["low", "base", "high"].filter((name) => name === "base" || parameterAt(id, name, horizon) !== parameterAt(id, "base", horizon));
    const list = points();
    const chosen = list.filter((point) => point.own);
    const single = chosen.length === 1 && chosen[0].year === horizon ? chosen[0].level : chosen.length ? null : parameterAt(id, state.scenario, horizon);
    const known = names.map((name) => parameterAt(id, name, horizon));
    picks.replaceChildren(
      ...names.map((name, place) => el("button", { type: "button", class: "wahl", "aria-pressed": String(single === known[place]), title: t("prognose.wahl_titel", { jahr: horizon }), onclick: () => writePoints([{ year: horizon, level: known[place] }], false) }, `${nameOf(name)} ${formatParameter(entry, known[place])}`)),
      el("button", { type: "button", class: "wahl", "aria-pressed": String(chosen.length > 0 && !known.includes(single)), onclick: () => rows[0]?.focus() }, t("karte.eigene")),
    );
  }

  // --- Zeilen: jeder Punkt und jede Stufe genau ----------------------------------------------------------------

  const rowBox = el("ol", { class: "prognose-zeilen" });
  const message = el("p", { class: "regler-stand", "aria-live": "polite" });
  // Was an einer Eingabe nicht galt, steht unter den Zeilen, bis die Karte etwas anderes zeigt.
  const shownSetting = () => JSON.stringify([raw(id) ?? null, follow ? (raw(follow) ?? null) : null]);
  let saidFor = null;
  function say(text) {
    message.textContent = text;
    saidFor = text ? shownSetting() : null;
  }
  let rows = [];
  let signature = null;
  let wantedFocus = null; // Jahr der Zeile, die nach dem Neuzeichnen den Fokus bekommt

  function focusRow(year) {
    wantedFocus = year;
    drawRows();
  }

  const PER_YEAR = [null, 1, 2, 4].map((times) => (times === null ? null : round(times * entry.slider.step)));
  const paceLabel = (perYear) => {
    if (perYear === null) return t("rechner.reform_sofort");
    return entry.unit === "Jahre" ? t("rechner.reform_monate", { zahl: formatNumber(perYear * 12) }) : t("rechner.reform_pro_jahr", { wert: formatParameter(entry, perYear) });
  };

  function buildRow(place) {
    const now = () => items()[place];
    const { min, max, step } = sliderOf(now());
    const words = { nummer: place + 1, name: entry.label };
    const year = el("input", { type: "number", class: "regler-jahr", step: 1, "aria-label": t(law ? "prognose.jahr_stufe" : "prognose.jahr_punkt", words) });
    const range = el("input", { type: "range", min, max, step, "aria-label": t(law ? "prognose.wert_stufe" : "prognose.wert_punkt", words) });
    const field = el("input", { type: "text", inputmode: "decimal", autocomplete: "off", "aria-label": t(law ? "prognose.feld_stufe" : "prognose.feld_punkt", words) });
    const pace = law ? el("select", { "aria-label": t("rechner.reform_uebergang", words) }, PER_YEAR.map((perYear, option) => el("option", { value: option }, paceLabel(perYear)))) : null;
    const remove = el("button", { type: "button", class: "chip-kreuz", onclick: () => removeItem(place) }, "×");
    const note = el("span", { class: "klein" });
    const rest = ctx.complement ? el("input", { type: "text", inputmode: "decimal", autocomplete: "off", "aria-label": t("karte.anteil_eingabe", { name: t(ctx.complement.second) }) }) : null;

    // Solange jemand tippt, bleibt das Feld, wie es ist. Nach der Eingabe steht darin, womit gerechnet wird, auch wenn der Cursor noch dort ist.
    const typing = new Set();
    for (const input of [year, field, rest]) input?.addEventListener("input", () => typing.add(input));
    const busy = (input) => typing.has(input) && document.activeElement === input;

    const typed = (input, convert = (value) => value) => {
      const value = round(convert(parseNumber(input.value) / display.factor));
      const good = Number.isFinite(value) && value >= min && value <= max;
      input.setAttribute("aria-invalid", String(!good));
      say(good ? "" : t(Number.isFinite(value) ? "problem.outside_range" : "problem.not_a_number", { parameter: entry.label, min: formatParameter(entry, min), max: formatParameter(entry, max) }));
      if (!good) return;
      typing.delete(input);
      setItem(place, { level: value });
    };
    range.addEventListener("input", () => setItem(place, { level: Number(range.value) }, true));
    range.addEventListener("change", () => ctx.settle?.());
    field.addEventListener("change", () => typed(field));
    rest?.addEventListener("change", () => typed(rest, (value) => 1 - value));
    year.addEventListener("change", () => {
      const [from, to] = yearLimits(items(), place);
      const used = yearToUse(year.value, from, to, now().year);
      const told = String(used) === year.value.trim() ? "" : t("prognose.jahr_bereich", { von: from, bis: to, jahr: used });
      typing.delete(year);
      setItem(place, { year: used });
      drawRows();
      say(told);
    });
    pace?.addEventListener("change", () => {
      const list = stages();
      list[place] = { ...list[place], per_year: PER_YEAR[Number(pace.value)] };
      writeStages(list, false);
    });

    const share = display.isShare ? "%" : "";
    const node = el(
      "li",
      { class: "prognose-zeile" },
      el("span", { class: "prognose-jahr" }, law ? el("span", {}, t("rechner.reform_ab")) : null, year),
      range,
      el("span", { class: "regler-feld" }, ctx.complement ? el("span", { class: "klein" }, t(ctx.complement.first)) : null, field, share),
      remove,
      el("span", { class: "prognose-notiz" }, pace ? el("label", { class: "prognose-uebergang" }, el("span", { class: "klein" }, t("prognose.uebergang")), " ", pace) : null, rest ? el("span", { class: "regler-feld" }, el("span", { class: "klein" }, t(ctx.complement.second)), rest, share) : null, note),
    );
    return {
      node,
      focus: () => (now().fixed ? range : year).focus(),
      update(item) {
        node.classList.toggle("eigen", item.own);
        year.disabled = item.fixed;
        if (!busy(year)) year.value = item.year;
        range.value = item.level;
        if (!busy(field)) {
          field.value = formatParameter(entry, item.level, false);
          field.removeAttribute("aria-invalid");
        }
        if (rest && !busy(rest)) rest.value = formatParameter(entry, round(1 - item.level), false);
        if (pace) pace.value = String(Math.max(0, PER_YEAR.indexOf(item.per_year)));
        const removable = law ? changedHere() : item.own;
        remove.hidden = !removable;
        remove.setAttribute("aria-label", t(law ? "prognose.stufe_weg" : "prognose.punkt_weg", { jahr: item.year }));
        remove.title = remove.getAttribute("aria-label");
        note.textContent = noteOf(item);
      },
    };
  }

  function noteOf(item) {
    if (law) {
      if (!item.own || item.per_year === null) return "";
      const values = ownValues() ?? [];
      const reached = values.findIndex((value, place) => base + place >= item.year && Math.abs(value - item.level) < 1e-9);
      return reached < 0 ? "" : t("prognose.erreicht", { wert: show(entry, item.level), jahr: base + reached });
    }
    const where = item.year === horizon ? t("prognose.ende_amtlich", { amt: office }) : item.year === last ? t("prognose.ende_modell") : "";
    const rest = item.own ? "" : changedHere() ? t("prognose.folgt_eigen") : t("prognose.folgt", { szenario: nameOf(state.scenario, item.year) });
    return [where, rest].filter(Boolean).join(" · ");
  }

  function drawRows() {
    const list = items();
    const next = list.map((item) => (item.fixed ? item.year : item.key)).join();
    if (next !== signature) {
      signature = next;
      rows = list.map((item, place) => buildRow(place));
      rowBox.replaceChildren(...rows.map((row) => row.node));
    }
    list.forEach((item, place) => rows[place].update(item));
    if (wantedFocus !== null) {
      const place = list.findIndex((item) => item.year === wantedFocus);
      if (place >= 0) rows[place].focus();
      wantedFocus = null;
    }
  }

  const drawButton = law
    ? null
    : el("button", { type: "button", class: "knopf-leise", "aria-pressed": "false", onclick: () => {
        drawMode = !drawMode;
        drawButton.setAttribute("aria-pressed", String(drawMode));
        message.textContent = drawMode ? t("prognose.zeichnen_hinweis") : "";
        drawChart();
      } }, t("prognose.zeichnen"));
  const addButton = el("button", { type: "button", class: "knopf-leise", onclick: () => (law ? addStage() : addPoint()) }, t(law ? "prognose.stufe_dazu" : "prognose.punkt_dazu"));

  // --- Wer rechnet wie ----------------------------------------------------------------------------------------

  const views = el("div", { class: "prognose-vergleich" });
  function drawViews() {
    const years = law ? [2030, 2040, 2050, 2070] : horizon === 2040 ? [first, 2030, 2040, 2070] : [2030, 2040, horizon, last];
    const line = (name, valueOf, cls = "") => el("tr", { class: cls }, el("th", { scope: "row" }, name), years.map((year) => {
      const value = valueOf(year);
      return el("td", { class: !law && year > horizon ? "fort" : "" }, value === null || value === undefined ? "–" : show(entry, value));
    }));
    const same = !scenariosDiffer();
    const official = law ? [line(t("karte.gesetz"), (year) => officialAt(state.scenario, year))] : (same ? ["base"] : ["low", "base", "high"]).map((name) => line(same ? t("prognose.amt_alle", { amt: office }) : nameOf(name), (year) => officialAt(name, year), name === state.scenario ? "gewaehlt" : ""));
    const bsv = facts?.bsv && !facts.bsv.same ? facts.bsv : null;
    const bsvAt = (year) => (year === 2030 ? bsv.mean.values[state.scenario] : bsv.values[state.scenario][bsv.years.indexOf(year)]);
    clear(views).append(
      el("h4", {}, t(!law ? "prognose.vergleich" : ctx.readonly ? "prognose.vergleich_reform" : "prognose.vergleich_gesetz")),
      el(
        "table",
        { class: "prognose-tabelle" },
        el("caption", { class: "nur-vorlesen" }, `${entry.label}, ${unitShort(entry)}`),
        el("thead", {}, el("tr", {}, el("th", { scope: "col" }, unitShort(entry)), years.map((year) => el("th", { scope: "col" }, year)))),
        el("tbody", {}, official, moved() ? line(ownName, ownAt, "eigen") : null),
      ),
      law ? "" : el("p", { class: "klein" }, t("prognose.danach", { jahr: horizon + 1, amt: office })),
      bsv ? el("p", { class: "klein" }, t("prognose.bsv_anders", { name: bsv.label, mittel: formatNumber(bsvAt(2030), decimals(bsv)), zeitraum: bsv.mean.period.replace("-", t("prognose.bis")), ende: formatNumber(bsvAt(2040), decimals(bsv)), jahr: 2040 }), " ", el("a", { href: annahmen.sources[bsv.source].url, rel: "noopener noreferrer" }, t("prognose.quelle_bsv"))) : "",
      measuredText(),
    );
  }
  const decimals = (bsv) => (bsv.values.base[0] < 1000 ? 1 : 0);

  // Was die Messung sagt: letzter, tiefster und höchster Wert, Mittel und Trend; bei einem Gesetz, seit wann der Wert gilt.
  function measuredText() {
    const summary = facts?.summary;
    // Ohne Reihe weiss die Seite nicht, seit wann ein Wert gilt, und sagt es auch nicht. Auf «Vorstellen» gibt es keine Herkunft zum Nachlesen.
    if (!summary) return ctx.readonly ? "" : el("p", { class: "klein" }, t(law ? "prognose.gesetz_ohne_reihe" : "prognose.ohne_messung"));
    const point = ({ year, value }) => ({ jahr: year, wert: show(entry, value) });
    if (past?.law) return el("p", { class: "klein" }, summary.since ? t("prognose.gesetz_seit", { ...point(summary.last), seit: summary.since, vorher: show(entry, pastAt(summary.since - 1)) }) : t("prognose.gesetz_fest", { von: past.years[0] }));
    const trend = card?.trend;
    const pace = card?.pace_display;
    return el(
      "p",
      { class: "klein prognose-messung" },
      el("strong", {}, `${t("prognose.gemessen")} `),
      [
        t("prognose.zuletzt", point(summary.last)),
        t("prognose.tiefster", { ...point(summary.lowest), von: past.years[0] }),
        t("prognose.hoechster", point(summary.highest)),
        ...(card && pace?.unit === "weeks_per_year" ? [] : summary.means.map((mean) => t("prognose.mittel", { von: mean.from, bis: mean.to, wert: show(entry, mean.value) }))),
        trend && pace ? t("karte.trend", { von: trend.from, bis: trend.to, wert: `${formatSigned(trend.per_year * pace.factor, pace.decimals)} ${t(`karte.einheit.${pace.unit}`)}` }) : null,
        entry.mean_to_horizon === null || card ? null : t("prognose.annahme_mittel", { amt: office, von: first, bis: horizon, wert: formatParameter(entry, Number(entry.mean_to_horizon.toPrecision(4))) }),
      ].filter(Boolean).join(" "),
      past.source ? [" ", el("a", { href: annahmen.sources[past.source]?.url, rel: "noopener noreferrer" }, t("prognose.quelle", { amt: annahmen.sources[past.source]?.publisher ?? "" }))] : "",
    );
  }

  // --- Zusammenbau --------------------------------------------------------------------------------------------

  const legend = el(
    "ul",
    { class: "legende karte-legende" },
    law
      ? [el("li", {}, el("span", { class: "legende-strich f-referenz", "aria-hidden": "true" }), t("karte.gesetz"))]
      : [
          past ? el("li", {}, el("span", { class: "legende-messpunkt", "aria-hidden": "true" }), t("prognose.legende_gemessen")) : null,
          el("li", {}, el("span", { class: "legende-strich f-referenz", "aria-hidden": "true" }), t("prognose.legende_amt", { amt: office })),
          scenariosDiffer() ? el("li", {}, el("span", { class: "legende-spanne", "aria-hidden": "true" }), t("karte.spanne")) : null,
          past && !card && facts?.summary?.means?.length ? el("li", {}, el("span", { class: "legende-mittel", "aria-hidden": "true" }), t("prognose.legende_mittel", { von: facts.summary.means.at(-1).from, bis: facts.summary.means.at(-1).to })) : null,
        ],
    el("li", {}, el("span", { class: "legende-eigen", "aria-hidden": "true" }), ownName),
  );
  zoomBox.hidden = Boolean(ctx.readonly);
  const chart = el("div", { class: "prognose-grafik" }, el("div", { class: "prognose-kopf" }, el("p", { class: "prognose-einheit" }, unitShort(entry)), zoomBox), box, info, legend);
  const editor = el(
    "div",
    { class: "prognose-einstellen" },
    el("h4", {}, t(law ? "prognose.titel_gesetz" : "prognose.titel")),
    el("p", { class: "klein" }, t(law ? "prognose.text_gesetz" : "prognose.text")),
    rowBox,
    message,
    el("div", { class: "prognose-knoepfe" }, addButton, drawButton),
  );

  let width = 0;
  new ResizeObserver(() => {
    const now = Math.round(box.clientWidth);
    if (now && now !== width) {
      width = now;
      drawChart();
    }
  }).observe(box);

  function draw() {
    if (ctx.readonly) {
      drawViews();
      if (box.clientWidth) drawChart();
      return;
    }
    if (saidFor !== null && saidFor !== shownSetting()) say("");
    drawPicks();
    drawRows();
    drawViews();
    if (box.clientWidth) drawChart();
  }

  // Der Punkt im Jahr des Reglers von aussen (Tempo der Karte): Die übrigen Punkte bleiben.
  const setHorizon = (level) => writePoints([...points().filter((point) => point.own && point.year !== horizon), { year: horizon, level }], false);

  return { picks, chart, editor, views, draw, setHorizon, points: () => items().filter((item) => item.own) };
}

// Annahmen-Karten des Rechners: je Annahme eine Karte. Zugeklappt eine Zeile (Name, Wert, Tempo, Zeichen), aufgeklappt
// ein kleines Diagramm über den ganzen Zeitraum, die Schnellwahl, die eigene Annahme und die Einordnung.
// Drei Arten: Entwicklungen (Stützpunkte), Raten (Stützpunkte, Balken pro Jahr) und Gesetze (Reform mit Startjahr).
// Alle Zahlen kommen aus dem Export des Modells (daten/*.json) oder aus einem Lauf im Browser; die Karte zeichnet
// und stellt ein, sie rechnet keine AHV-Grösse. Das Tempo, das Sie tippen, rechnet das Modell in einen Stützpunkt um.

import { hasValue, settingNumber, startFlag } from "./einstellung.js";
import { formatNumber, formatSigned, parseNumber } from "./format.js";
import { artBadge, choiceText, el, formatParameter, laeufe, openWoher, parameterDetails, parameterDisplay, startInfo, stand, t, valueAt } from "./kern.js";
import { potCard } from "./toepfe.js";
import { cardEffect } from "./wirkung.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const W = 360;
const H = 172;
const PAD = { left: 62, right: 8, top: 16, bottom: 36 };

function svg(tag, attributes = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) if (value !== null && value !== undefined) node.setAttribute(name, value);
  for (const child of children.flat()) if (child !== null && child !== undefined) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  return node;
}

// Rahmen des kleinen Diagramms: Zonen (gemessen, amtlich, eigene Annahme), Achsen. Gibt die Umrechnung in Bildpunkte.
function frame(from, to, low, high, zones, format, yTitle) {
  const x = (year) => PAD.left + ((year - from) / (to - from)) * (W - PAD.left - PAD.right);
  const span = high - low || 1;
  const y = (value) => PAD.top + ((high + span * 0.05 - value) / (span * 1.1)) * (H - PAD.top - PAD.bottom);
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "karte-diagramm", role: "group" });
  for (const zone of zones) {
    const a = x(Math.max(zone.from, from));
    const b = x(Math.min(zone.to, to));
    if (b > a) {
      root.append(svg("rect", { class: `g-zone g-zone-${zone.kind}`, x: a, y: PAD.top, width: b - a, height: H - PAD.top - PAD.bottom }));
      root.append(svg("rect", { class: `g-band g-band-${zone.kind}`, x: a, y: 3, width: b - a, height: 11 }));
      if (zone.label && b - a > zone.label.length * 5.6) root.append(svg("text", { class: `g-bandtext g-bandtext-${zone.kind}`, x: a + 3, y: 12 }, zone.label));
    }
  }
  for (const value of [low, high]) {
    root.append(svg("line", { class: "g-gitter", x1: PAD.left, x2: W - PAD.right, y1: y(value), y2: y(value) }));
    root.append(svg("text", { class: "g-text", x: PAD.left - 4, y: y(value) + 4, "text-anchor": "end" }, format(value)));
  }
  const step = to - from > 100 ? 25 : to - from > 60 ? 20 : to - from > 30 ? 10 : 5;
  for (let year = Math.ceil(from / step) * step; year <= to; year += step) root.append(svg("text", { class: "g-text", x: x(year), y: H - 20, "text-anchor": "middle" }, year));
  // Titel der Achsen: links die Einheit (gedreht), unten «Jahr».
  root.append(
    svg("text", { class: "g-achsentitel", transform: `translate(10 ${(PAD.top + H - PAD.bottom) / 2}) rotate(-90)`, "text-anchor": "middle" }, yTitle),
    svg("text", { class: "g-achsentitel", x: (PAD.left + W - PAD.right) / 2, y: H - 4, "text-anchor": "middle" }, t("achse.x")),
  );
  return { root, x, y };
}

function line(points, x, y, cls) {
  const path = points.filter(([, value]) => value !== null && value !== undefined).map(([year, value], i) => `${i ? "L" : "M"}${x(year).toFixed(1)},${y(value).toFixed(1)}`).join("");
  return svg("path", { class: `g-linie ${cls}`, d: path });
}

// Beschriftung der Achse: wenige Stellen, damit sie neben das Diagramm passt.
// Kurze Einheit eines Parameters für den Titel der y-Achse («Jahre», «Kinder je Frau», «in %»).
const unitShort = (entry) => (/^(Anteil|Wahrscheinlichkeit)/.test(entry.unit) ? t("karte.einheit_prozent") : entry.unit.replace(/\s*\(.*\)\s*$/, ""));

const axis = (entry) => (value) => formatParameter(entry, Number(value.toPrecision(3)));

// Zwei Anteile, die zusammen 100 % ergeben: Der Regler stellt den ersten ein, der zweite ist sein Rest (Mischindex: Löhne und
// Preise). Beide lassen sich eintippen; der andere passt sich an.
const COMPLEMENTS = { pension_index_wage_weight: { first: "karte.anteil_loehne", second: "karte.anteil_preise" } };

const zonesOf = (horizon, from, to) => [
  { kind: "beobachtet", from, to: laeufe.model.base_year, label: t("zone.beobachtet.mini") },
  ...(horizon && horizon < to ? [{ kind: "amtlich", from: laeufe.model.base_year + 1, to: horizon, label: t("karte.amtlich") }, { kind: "fortgeschrieben", from: horizon + 1, to, label: t("zone.fortgeschrieben.mini") }] : [{ kind: "amtlich", from: laeufe.model.base_year + 1, to, label: t("karte.amtlich") }]),
];

// Ein kurzer Hinweis auf der Karte (Schlüssel im Textkatalog), wo eine Zahl ohne ihn schwer zu lesen ist.
const CARD_NOTES = {
  pension_index_wage_weight: "karte.hinweis.pension_index_wage_weight",
  emigration: "karte.hinweis.emigration",
  reference_age_men: "karte.hinweis.reference_age",
  reference_age_women: "karte.hinweis.reference_age",
};

// Die Karten, auf denen steht, dass die Obergrenze der Auswanderung greift (Entscheid A-1.9).
const MIGRATION = new Set(["immigration", "emigration"]);

// Was der Regler bedeutet, in zwei, drei Sätzen zuoberst auf der Karte, wo der Name allein nicht reicht.
const CARD_MEANINGS = {
  total_fertility_rate: "karte.heisst.total_fertility_rate",
  pension_index_wage_weight: "karte.heisst.pension_index_wage_weight",
  full_pension_contribution_years: "karte.heisst.full_pension_contribution_years",
  contribution_years_earlier: "karte.heisst.contribution_years_earlier",
  credit_effect_factor: "karte.heisst.credit_effect_factor",
  couple_pension_cap_factor: "karte.heisst.couple_pension_cap_factor",
  structural_factor_men: "karte.heisst.structural_factor",
  structural_factor_women: "karte.heisst.structural_factor",
  reference_age_pass_through: "karte.heisst.reference_age_pass_through",
  reference_age_pass_through_labour: "karte.heisst.reference_age_pass_through_labour",
};

// Rendite und Schuldzins (Entscheide D-2.4 und D-2.5): Der Hinweis nennt das erste Jahr, in dem das Modell Schuldzins statt
// Rendite rechnet, also ab wann die eine Annahme aufhört und die andere beginnt; der zweite Schlüssel gilt, wenn es keines gibt.
const FUND_NOTES = {
  fund_real_return: ["karte.hinweis.fund_real_return", "karte.hinweis.fund_real_return_nie"],
  fund_debt_real_interest: ["karte.hinweis.fund_debt_real_interest", "karte.hinweis.fund_debt_real_interest_nie"],
};

// Die Karten einer Seite. ctx: { annahmen, state, change(id, setting|null), scenarioValue(id), paceSupport(card, perYear),
// ready(), cardData(id) }.
export function createCards(ctx) {
  const { annahmen, state } = ctx;
  const supportYear = (id) => annahmen.parameters[id].slider.support_year;
  const isLaw = (id) => annahmen.parameters[id].slider.reform;
  const cardOf = (id) => annahmen.cards?.[id] ?? null;
  // «raw» ist, was die Person eingestellt hat, auch der Schalter «Start beim Messwert» allein; «own» nur, was einen Wert des Reglers hat.
  const raw = (id) => state.values[id];
  const own = (id) => (hasValue(raw(id)) ? raw(id) : undefined);
  // Beginnt die eigene Linie beim Messwert? Ohne Schalter: ja, wenn ein Stützpunkt gesetzt ist (Entscheid Q-2.12, Punkt 6).
  const startOn = (id) => Boolean(startFlag(raw(id)) ?? hasValue(raw(id)));
  const shown = (id) => (own(id) === undefined ? ctx.scenarioValue(id) : settingNumber(own(id)));
  const scenarioAt = (id, scenario, year) => {
    const entry = annahmen.parameters[id];
    return valueAt(entry.values[scenario] ?? entry.values.base, year);
  };
  const baseYear = () => laeufe.model.base_year;

  // Eine Zahl eintippen oder mit dem Regler einstellen: Regler und Feld sind verbunden.
  function valueControl(id, entry, onSet, extra = null, idSuffix = "") {
    const { min, max, step } = entry.slider;
    const display = parameterDisplay(entry);
    const inputId = `regler-${id}${idSuffix}`;
    const range = el("input", { type: "range", id: inputId, min, max, step, "aria-label": entry.label });
    const field = el("input", { type: "text", inputmode: "decimal", autocomplete: "off", "aria-label": t("rechner.regler_eingabe", { name: entry.label }) });
    const message = el("p", { class: "regler-stand", "aria-live": "polite" });
    range.addEventListener("input", () => onSet(Number(range.value)));
    field.addEventListener("change", () => {
      const value = Number((parseNumber(field.value) / display.factor).toPrecision(12));
      if (!Number.isFinite(value) || value < min || value > max) {
        field.setAttribute("aria-invalid", "true");
        message.textContent = t(Number.isFinite(value) ? "problem.outside_range" : "problem.not_a_number", { parameter: entry.label, min: formatParameter(entry, min), max: formatParameter(entry, max) });
        return;
      }
      message.textContent = "";
      onSet(value);
    });
    const node = el(
      "div",
      { class: "karte-wert" },
      el("div", { class: "regler-zeile" }, range, el("span", { class: "regler-feld" }, field, display.isShare ? "%" : "")),
      el("div", { class: "regler-skala", "aria-hidden": "true" }, el("span", {}, formatParameter(entry, min)), el("span", {}, formatParameter(entry, max))),
      extra,
      message,
    );
    return {
      node,
      show(value) {
        range.value = value;
        if (document.activeElement !== field) field.value = formatParameter(entry, value, false);
        field.removeAttribute("aria-invalid");
      },
    };
  }

  // Eine Einstellung mit zwei oder drei Möglichkeiten (0, 1 und 2): Knöpfe mit Namen statt eines Reglers.
  function choiceControl(id, entry, onSet) {
    const choices = [1, 0, 2].filter((value) => choiceText(id, value) !== null);
    const buttons = choices.map((value) => el("button", { type: "button", class: "wahl", onclick: () => onSet(value) }, choiceText(id, value)));
    return {
      node: el("div", { class: "schnellwahl", role: "group", "aria-label": entry.label }, buttons),
      show: (value) => buttons.forEach((button, place) => button.setAttribute("aria-pressed", String(value === choices[place]))),
    };
  }
  const settingControl = (id, entry, onSet, suffix) => (choiceText(id, 0) === null ? valueControl(id, entry, onSet, null, suffix) : choiceControl(id, entry, onSet));

  // Startjahr und Übergang einer Reform (Entscheid Q-2.13). Vorgeschlagen ist reform_start; eine blosse Zahl in einem Link heisst weiter
  // «sofort ab dem ersten gerechneten Jahr», damit alte Links gleich rechnen.
  function reformControls(id, entry, onChange) {
    const first = laeufe.model.first_projection_year;
    const proposed = laeufe.model.reform_start;
    const step = entry.slider.step;
    const steps = [null, step, 2 * step, 4 * step];
    const label = (perYear) => {
      if (perYear === null || perYear === undefined) return t("rechner.reform_sofort");
      if (entry.unit === "Jahre") return t("rechner.reform_monate", { zahl: formatNumber(perYear * 12) });
      return t("rechner.reform_pro_jahr", { wert: formatParameter(entry, perYear) });
    };
    const start = el("input", { type: "number", min: first, max: laeufe.model.last_year, step: 1, value: proposed, class: "regler-jahr", "aria-label": t("rechner.reform_start", { name: entry.label }) });
    const transition = el("select", { "aria-label": t("rechner.reform_uebergang", { name: entry.label }) }, steps.map((perYear, position) => el("option", { value: String(position) }, label(perYear))));
    start.addEventListener("change", onChange);
    transition.addEventListener("change", onChange);
    return {
      node: el("div", { class: "regler-reform" }, el("span", {}, t("rechner.reform_ab")), " ", start, " ", transition),
      label,
      setting(value) {
        const year = Math.min(Math.max(Math.round(Number(start.value)) || proposed, first), laeufe.model.last_year);
        const perYear = steps[Number(transition.value)];
        return year === first && perYear === null ? value : { reform: { value, start: year, per_year: perYear } };
      },
      show(setting) {
        const reform = setting && typeof setting === "object" ? setting.reform : null;
        start.value = reform ? reform.start : setting === null ? proposed : first;
        transition.value = String(Math.max(0, steps.indexOf(reform ? reform.per_year : null)));
      },
    };
  }

  // Gemessener Wert und Wert des Referenzszenarios im Basisjahr, für den Satz zuoberst auf einer Karte.
  function meaningWords(id) {
    const info = startInfo(id, annahmen, "base");
    return info ? { jahr: info.year, gemessen: info.measured, amtlich: info.official, szenario: t("lauf.base") } : {};
  }

  // Tempo einer Entwicklung in der Einheit der Seite (zum Beispiel Wochen pro Jahr), aus dem Lauf des Modells.
  function paceText(id, per) {
    const display = cardOf(id)?.pace_display;
    if (!display || per === null || per === undefined) return null;
    return `${formatSigned(per * display.factor, display.decimals)} ${t(`karte.einheit.${display.unit}`)}`;
  }

  function currentPace(id) {
    const run = state.result?.cards?.[id] ?? laeufe.runs[state.scenario].cards?.[id];
    return run?.pace?.[0]?.per_year ?? null;
  }

  // --- Schieber über dem Diagramm -----------------------------------------------------------
  // Mit der Maus über das Diagramm fahren, tippen oder die Pfeiltasten benutzen: Die Zeile unter dem Diagramm zeigt die
  // Werte des Jahres. Ein gemessenes Jahr nennt zusätzlich seine Quelle mit Link. Das gewählte Jahr bleibt beim Neuzeichnen.
  const probeYear = new Map();
  // Ausgewählter Zeitraum je Karte (Zoom auf der Jahresachse); ohne Wahl gilt der ganze Zeitraum.
  const windows = new Map();
  const zoomers = new Map(); // Karte -> Funktion, die den Ausschnitt ändert (für Doppelklick, Strg+Mausrad, Tasten)
  const windowFor = (id, [a, b]) => {
    const wanted = windows.get(id);
    if (!wanted) return { from: a, to: b };
    const from = Math.max(a, Math.min(wanted.from, b - 1));
    return { from, to: Math.min(b, Math.max(wanted.to, from + 1)) };
  };

  function addProbe(id, root, x, y, from, to, { value, rows, observed }) {
    const info = el("div", { class: "grafik-tipp karte-tipp leer", role: "status" }, t("karte.tipp_leer"));
    const cursor = svg("line", { class: "karte-cursor", y1: PAD.top, y2: H - PAD.bottom, visibility: "hidden" });
    const mark = svg("circle", { class: "karte-cursor-punkt", r: 4, visibility: "hidden" });
    const area = svg("rect", { class: "karte-flaeche", x: PAD.left, y: PAD.top, width: W - PAD.left - PAD.right, height: H - PAD.top - PAD.bottom, tabindex: 0, role: "slider", "aria-label": t("karte.schieber"), "aria-valuemin": from, "aria-valuemax": to, "aria-valuenow": from });
    // Was ausserhalb des gewählten Zeitraums liegt, wird abgeschnitten.
    const clipId = `klemme-${id}`;
    const group = svg("g", { "clip-path": `url(#${clipId})` });
    for (const node of [...root.querySelectorAll(".g-linie, .g-spanne, .g-marker, .karte-balken, .g-marke")]) group.append(node);
    root.append(svg("clipPath", { id: clipId }, svg("rect", { x: PAD.left, y: PAD.top, width: W - PAD.left - PAD.right, height: H - PAD.top - PAD.bottom })), group, cursor, mark, area);
    for (const dot of root.querySelectorAll(".karte-punkt")) root.append(dot); // die ziehbaren Punkte bleiben oben
    const show = (wanted) => {
      const year = Math.min(to, Math.max(from, Math.round(wanted)));
      probeYear.set(id, year);
      cursor.setAttribute("x1", x(year));
      cursor.setAttribute("x2", x(year));
      cursor.removeAttribute("visibility");
      const point = value(year);
      if (point === null || point === undefined) mark.setAttribute("visibility", "hidden");
      else {
        mark.setAttribute("cx", x(year));
        mark.setAttribute("cy", y(point));
        mark.removeAttribute("visibility");
      }
      area.setAttribute("aria-valuenow", year);
      area.setAttribute("aria-valuetext", `${year}`);
      const lines = rows(year);
      info.className = "grafik-tipp karte-tipp";
      info.replaceChildren(
        el("strong", { class: "tipp-jahr" }, year),
        ...lines.map((row) => el("span", { class: "zeile" }, el("span", { class: `tipp-farbe ${row.cls}`, "aria-hidden": "true" }), `${row.name}: `, el("strong", { class: "tipp-wert" }, row.value))),
        lines.length ? "" : el("span", {}, t("karte.kein_wert")),
        observed(year) ?? "",
      );
    };
    const yearAt = (event) => {
      const box = root.getBoundingClientRect();
      const px = ((event.clientX - box.left) * W) / box.width;
      return from + ((px - PAD.left) / (W - PAD.left - PAD.right)) * (to - from);
    };
    area.addEventListener("pointermove", (event) => show(yearAt(event)));
    area.addEventListener("pointerdown", (event) => show(yearAt(event)));
    area.addEventListener("dblclick", (event) => zoomers.get(id)?.(0.5, Math.round(yearAt(event))));
    area.addEventListener(
      "wheel",
      (event) => {
        if (!event.ctrlKey && !event.metaKey) return; // ohne Strg bleibt das Rad zum Scrollen der Seite
        event.preventDefault();
        zoomers.get(id)?.(event.deltaY < 0 ? 0.7 : 1.4, Math.round(yearAt(event)));
      },
      { passive: false },
    );
    area.addEventListener("keydown", (event) => {
      if (event.key === "+" || event.key === "-") {
        event.preventDefault();
        zoomers.get(id)?.(event.key === "+" ? 0.5 : 2, probeYear.get(id) ?? null);
        return;
      }
      const now = probeYear.get(id) ?? from;
      const step = event.shiftKey ? 10 : 1;
      const next = { ArrowLeft: now - step, ArrowRight: now + step, Home: from, End: to }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      show(next);
    });
    if (probeYear.has(id)) show(probeYear.get(id));
    return info;
  }

  // --- Diagramme ----------------------------------------------------------------------------

  function developmentChart(id, drag) {
    const card = cardOf(id);
    const entry = annahmen.parameters[id];
    const horizon = entry.horizon;
    const last = laeufe.model.last_year;
    const first = card.past.years[0];
    const full = [first, last];
    const win = windowFor(id, full);
    const inWin = (year) => year >= win.from && year <= win.to;
    const run = (name) => laeufe.runs[name].cards[id].values;
    const years = laeufe.model.years;
    const course = (values, a, b) => years.filter((year) => year >= a && year <= b).map((year) => [year, values[year - baseYear()]]);
    const visible = (values) => values.filter((value, i) => value !== null && value !== undefined && inWin(baseYear() + i));
    const every = [...card.past.values.filter((value, i) => inWin(card.past.years[i])), ...visible(run("low")), ...visible(run("high")), ...(state.result ? visible(state.result.cards[id].values) : [])];
    for (const key of [id, entry.continued_by]) if (key && own(key) !== undefined && inWin(key === id ? horizon : last)) every.push(settingNumber(own(key)));
    if (!every.length) every.push(...card.past.values);
    const low = Math.min(...every);
    const high = Math.max(...every);
    const { root, x, y } = frame(win.from, win.to, low, high, zonesOf(horizon, win.from, win.to), axis(entry), unitShort(entry));
    const lowLine = course(run("low"), baseYear(), horizon);
    const highLine = course(run("high"), baseYear(), horizon);
    root.append(svg("polygon", { class: "g-spanne", points: [...highLine, ...[...lowLine].reverse()].filter(([, v]) => v !== null).map(([yr, v]) => `${x(yr)},${y(v)}`).join(" ") }));
    card.past.years.forEach((year, i) => root.append(svg("circle", { class: "g-marker p-referenz", cx: x(year), cy: y(card.past.values[i]), r: 1.9 })));
    root.append(line(course(run(state.scenario), baseYear(), horizon), x, y, "f-referenz"));
    root.append(line(course(run(state.scenario), horizon, last), x, y, "f-fortsetzung"));
    if (state.result) root.append(line(course(state.result.cards[id].values, baseYear(), last), x, y, "f-eigen"));
    // Die Stützpunkte: ein Punkt je Jahr, ziehbar. Eigene Punkte blau, die des Szenarios grau.
    const dots = [[id, horizon], ...(entry.continued_by && annahmen.parameters[entry.continued_by].slider?.offered ? [[entry.continued_by, last]] : [])];
    for (const [key, year] of dots) {
      if (year < win.from || year > win.to) continue;
      const value = shown(key);
      const dot = svg("circle", { class: `karte-punkt${own(key) === undefined ? "" : " eigen"}`, cx: x(year), cy: y(value), r: 6, tabindex: 0, role: "slider", "aria-label": t("karte.punkt", { name: entry.label, jahr: year }), "aria-valuenow": value });
      dot.addEventListener("pointerdown", (event) => drag(event, key, y, root));
      root.append(dot);
    }
    const near = own(id)?.near;
    if (near && near.year >= win.from && near.year <= win.to) root.append(svg("circle", { class: "karte-punkt eigen", cx: x(near.year), cy: y(near.level), r: 5, role: "img", "aria-label": t("karte.punkt", { name: entry.label, jahr: near.year }) }));
    // Der Anfang der eigenen Linie: der gemessene Wert des Basisjahres.
    const begin = state.result ? state.result.cards[id].values.findIndex((value) => value !== null && value !== undefined) : -1;
    if (raw(id) !== undefined && startOn(id) && begin >= 0 && inWin(baseYear() + begin)) {
      root.append(svg("circle", { class: "karte-anfang", cx: x(baseYear() + begin), cy: y(state.result.cards[id].values[begin]), r: 3.5, role: "img", "aria-label": t("karte.anfang", { name: entry.label, jahr: baseYear() + begin }) }));
    }
    root.append(legendText(t("karte.legende_entwicklung", { jahr: baseYear(), horizont: horizon })));
    const names = { low: t("karte.tief"), base: t("karte.referenz"), high: t("karte.hoch") };
    const shownValue = (values, year) => values[year - baseYear()] ?? null;
    const format = (value) => formatParameter(entry, Number(value.toPrecision(4)));
    const source = annahmen.sources?.[card.past.source];
    const tip = addProbe(id, root, x, y, win.from, win.to, {
      value: (year) => (year <= baseYear() ? (card.past.values[card.past.years.indexOf(year)] ?? null) : shownValue(state.result ? state.result.cards[id].values : run(state.scenario), year)),
      rows: (year) => {
        const i = card.past.years.indexOf(year);
        if (year <= baseYear()) return i < 0 ? [] : [{ name: t("karte.gemessen"), value: format(card.past.values[i]), cls: "f-referenz" }];
        const lines = ["low", "base", "high"].filter((name) => shownValue(run(name), year) !== null).map((name) => ({ name: names[name], value: format(shownValue(run(name), year)), cls: name === "base" ? "f-referenz" : `f-${name}` }));
        const mine = state.result ? shownValue(state.result.cards[id].values, year) : null;
        return mine === null ? lines : [...lines, { name: t("karte.eigene_linie"), value: format(mine), cls: "f-eigen" }];
      },
      observed: (year) => {
        const i = card.past.years.indexOf(year);
        if (i < 0 || year > baseYear()) return null;
        const place = card.past.at?.[i];
        return el("span", { class: "tipp-quelle" }, `${t("karte.quelle")}: `, source ? el("a", { href: source.url, rel: "noopener noreferrer" }, `${source.publisher}, ${source.title}`) : card.past.source, place ? `, ${place}` : "");
      },
    });
    return { node: root, tip, full, caption: legendLine(["beobachtet", "amtlich", "fortgeschrieben"], [["legende-spanne", t("karte.spanne")], ["legende-eigen", t("karte.eigene_linie")]]) };
  }

  function legendText() {
    return svg("title", {}, t("karte.diagramm"));
  }

  // Die Legende nennt nur, was das Diagramm zeigt: Entwicklungen haben eine Spanne und die eigene Linie, Raten nur Balken und
  // den eigenen Punkt.
  function legendLine(kinds, drawn) {
    return el(
      "ul",
      { class: "legende karte-legende" },
      kinds.map((kind) => el("li", {}, el("span", { class: `zone-zeichen zone-${kind}`, "aria-hidden": "true" }), t(`karte.zone.${kind}`))),
      drawn.map(([cls, text]) => el("li", {}, el("span", { class: cls, "aria-hidden": "true" }), text)),
    );
  }

  // Raten: ein Balken je Jahr, ab dem Horizont die Fortsetzung des Projekts; gestrichelt der Mittelwert der amtlichen Jahre.
  function rateChart(id, drag) {
    const entry = annahmen.parameters[id];
    const horizon = entry.horizon;
    const last = laeufe.model.last_year;
    const years = laeufe.model.years.filter((year) => year > baseYear());
    const full = [baseYear(), last];
    const win = windowFor(id, full);
    const value = (year) => scenarioAt(horizon && year > horizon && entry.continued_by ? entry.continued_by : id, state.scenario, year);
    const values = years.map(value);
    // Der eigene Verlauf: Das Modell gibt je Jahr zurück, womit es gerechnet hat, auch nach dem amtlichen Horizont.
    const changedHere = [id, entry.continued_by].some((key) => key && own(key) !== undefined);
    const mine = changedHere ? (state.result?.rates?.[id] ?? null) : null;
    const every = [...(mine ?? []).slice(win.from - baseYear(), win.to - baseYear() + 1), ...values.filter((_, i) => years[i] >= win.from && years[i] <= win.to), 0, ...[id, entry.continued_by].filter(Boolean).filter((k) => own(k) !== undefined).map((k) => settingNumber(own(k)))];
    const { root, x, y } = frame(win.from, win.to, Math.min(...every), Math.max(...every), zonesOf(horizon, win.from, win.to).slice(1), axis(entry), unitShort(entry));
    years.forEach((year, i) => {
      const top = y(Math.max(values[i], 0));
      root.append(svg("rect", { class: year > horizon ? "karte-balken fort" : "karte-balken", x: x(year) - 1.4, y: top, width: 2.8, height: Math.max(0.5, Math.abs(y(0) - y(values[i]))) }));
    });
    if (entry.mean_to_horizon !== null) root.append(svg("line", { class: "g-marke", x1: x(baseYear() + 1), x2: x(horizon), y1: y(entry.mean_to_horizon), y2: y(entry.mean_to_horizon) }));
    if (mine) root.append(line(years.map((year) => [year, mine[year - baseYear()]]), x, y, "f-eigen"));
    const dots = [[id, horizon], ...(entry.continued_by && annahmen.parameters[entry.continued_by].slider?.offered ? [[entry.continued_by, last]] : [])];
    for (const [key, year] of dots) {
      if (year < win.from || year > win.to) continue;
      const level = mine ? mine[year - baseYear()] : shown(key);
      const dot = svg("circle", { class: `karte-punkt${mine || own(key) !== undefined ? " eigen" : ""}`, cx: x(year), cy: y(level), r: 6, tabindex: 0, role: "slider", "aria-label": t("karte.punkt", { name: entry.label, jahr: year }), "aria-valuenow": level });
      dot.addEventListener("pointerdown", (event) => drag(event, key, y, root));
      root.append(dot);
    }
    const mean = entry.mean_to_horizon === null ? "" : t("karte.mittel", { von: baseYear() + 1, bis: horizon, wert: formatParameter(entry, entry.mean_to_horizon) });
    const names = { low: t("karte.tief"), base: t("karte.referenz"), high: t("karte.hoch") };
    const at = (name, year) => scenarioAt(horizon && year > horizon && entry.continued_by ? entry.continued_by : id, name, year);
    const tip = addProbe(id, root, x, y, win.from, win.to, {
      value: (year) => (year > baseYear() ? (mine ? mine[year - baseYear()] : value(year)) : null),
      rows: (year) => {
        if (year <= baseYear()) return [];
        const lines = ["low", "base", "high"].filter((name) => name === "base" || at(name, year) !== at("base", year)).map((name) => ({ name: names[name], value: formatParameter(entry, Number(at(name, year).toPrecision(4))), cls: name === "base" ? "f-referenz" : `f-${name}` }));
        return mine ? [...lines, { name: t("karte.eigene_linie"), value: formatParameter(entry, Number(mine[year - baseYear()].toPrecision(4))), cls: "f-eigen" }] : lines;
      },
      observed: () => null,
    });
    return { node: root, tip, full, caption: legendLine(["amtlich", "fortgeschrieben"], changedHere ? [mine ? ["legende-eigen", t("karte.eigene_linie")] : ["legende-punkt", t("karte.eigener_wert")]] : []), note: mean };
  }

  // Gesetze: eine Treppenlinie. Der Wert des Gesetzes gilt, eine Reform ändert ihn ab ihrem Startjahr.
  function lawChart(id) {
    const entry = annahmen.parameters[id];
    const last = laeufe.model.last_year;
    const base = ctx.scenarioValue(id);
    const setting = own(id);
    const reform = setting && typeof setting === "object" ? setting.reform : null;
    const target = setting === undefined ? base : settingNumber(setting);
    const { min, max } = entry.slider;
    const full = [baseYear(), last];
    const win = windowFor(id, full);
    const { root, x, y } = frame(win.from, win.to, min, max, [{ kind: "amtlich", from: win.from, to: win.to, label: t("karte.gesetz_gilt") }], axis(entry), unitShort(entry));
    root.append(line([[baseYear(), base], [last, base]], x, y, "f-referenz"));
    if (setting !== undefined) {
      const start = reform ? reform.start : laeufe.model.first_projection_year;
      const perYear = reform?.per_year ?? null;
      const end = perYear ? Math.min(last, start + Math.ceil(Math.abs(target - base) / perYear)) : start;
      root.append(line([[baseYear(), base], [start - 1, base], [end, target], [last, target]], x, y, "f-eigen"));
    }
    const start = reform ? reform.start : laeufe.model.first_projection_year;
    const perYear = reform?.per_year ?? null;
    const end = perYear ? Math.min(last, start + Math.ceil(Math.abs(target - base) / perYear)) : start;
    const mineAt = (year) => (year < start ? base : year >= end ? target : base + ((target - base) * (year - start + 1)) / (end - start + 1));
    const tip = addProbe(id, root, x, y, win.from, win.to, {
      value: (year) => (setting === undefined ? base : mineAt(year)),
      rows: (year) => [{ name: t("karte.gesetz"), value: formatParameter(entry, base), cls: "f-referenz" }, ...(setting === undefined ? [] : [{ name: t("karte.eigene_linie"), value: formatParameter(entry, Number(mineAt(year).toPrecision(4))), cls: "f-eigen" }])],
      observed: () => null,
    });
    return { node: root, tip, full, caption: el("ul", { class: "legende karte-legende" }, el("li", {}, el("span", { class: "legende-eigen", "aria-hidden": "true" }), t("karte.eigene_linie"))), note: "" };
  }

  // --- Eine Karte ---------------------------------------------------------------------------

  function build(id) {
    const entry = annahmen.parameters[id];
    const follow = entry.continued_by && annahmen.parameters[entry.continued_by].slider?.offered ? entry.continued_by : null;
    const kind = isLaw(id) ? "law" : supportYear(id) ? (cardOf(id) ? "development" : "rate") : "plain";
    const summary = el("summary", { class: "karte-zeile" });
    const chartBox = el("div", { class: "karte-bild" });
    const picks = el("div", { class: "schnellwahl", role: "group", "aria-label": t("karte.schnellwahl") });
    const classification = el("p", { class: "regler-stand" });
    const startNote = el("p", { class: "klein karte-start" });
    // Der Schalter «Ab dem Messwert beginnen» (Entscheid Q-2.12, Punkt 6): eine eigene Einstellung der Karte, in beide Richtungen.
    const startBox = el("input", { type: "checkbox" });
    const startLabel = el("span", {});
    const startSwitch = el("label", { class: "haken karte-schalter" }, startBox, startLabel);
    startBox.addEventListener("change", () => {
      const current = raw(id);
      if (hasValue(current)) {
        const next = { ...current };
        if (startBox.checked) delete next.from_measured;
        else next.from_measured = false;
        ctx.change(id, next);
      } else ctx.change(id, startBox.checked ? { from_measured: true } : null);
    });
    // Obergrenze der Auswanderung (Entscheid A-1.9): Das Modell sagt, ab wann weniger Personen auswandern als eingestellt.
    const limitNote = MIGRATION.has(id) ? el("p", { class: "klein karte-hinweis", role: "status", hidden: true }) : null;
    const effectBox = el("div", { class: "karte-wirkung", hidden: true });
    const noEffect = ctx.withoutEffect.has(id) ? el("p", { class: "regler-hinweis" }, t("rechner.regler_ohne_wirkung", { szenario: t("lauf.base") })) : null;
    const reset = el("button", { type: "button", class: "link-knopf" }, t("rechner.regler_zurueck"));
    const lever = ctx.settings?.[id] ?? null;
    reset.addEventListener("click", () => {
      ctx.change(id, null);
      if (follow) ctx.change(follow, null);
      for (const key of lever?.parameters ?? []) ctx.change(key, null);
    });
    const reform = kind === "law" ? reformControls(id, entry, () => setValue(id, Number(primary.node.querySelector("input[type=range]").value))) : null;

    // Der Schalter «Start beim Messwert» bleibt, wenn sich der Stützpunkt ändert: von Hand gestellt, bleibt er, wie er ist.
    function withStart(key, setting) {
      const flag = key === id ? startFlag(raw(key)) : undefined;
      return flag === undefined ? setting : { ...setting, from_measured: flag };
    }

    // Geht der Wert auf den des Szenarios zurück, bleibt nur ein von Hand eingeschalteter Schalter.
    function keepStart(key) {
      return key === id && startFlag(raw(key)) === true ? { from_measured: true } : null;
    }

    function setValue(key, value) {
      const year = supportYear(key);
      if (year) {
        const near = key === id && kind === "development" ? (own(id)?.near ?? null) : null;
        const same = value === scenarioAt(key, state.scenario, year) && !near;
        ctx.change(key, same ? keepStart(key) : withStart(key, near ? { support: value, near } : { support: value }));
      } else if (key === id && reform) {
        ctx.change(key, value === ctx.scenarioValue(key) ? null : reform.setting(value));
      } else {
        ctx.change(key, value === ctx.scenarioValue(key) ? null : value);
      }
    }

    const primary = choiceText(id, 0) === null ? valueControl(id, entry, (value) => setValue(id, value), reform?.node) : choiceControl(id, entry, (value) => setValue(id, value));
    // Hebel (Entscheide D-5.1, D-6.4): der Betrag ist der Regler der Karte, die übrigen Einstellungen stehen darunter.
    const settingControls = (lever?.parameters ?? []).map((key) => ({
      key,
      control: settingControl(key, annahmen.parameters[key], (value) => ctx.change(key, value === ctx.scenarioValue(key) ? null : value), `-${id}`),
    }));
    // Die zwei Töpfe (toepfe.js): Gruppen der Einstellungen, die Rechnung der Rendite und wer was zahlt.
    const pot = lever ? potCard(id, { annahmen, shown, realReturn: ctx.realReturn }) : null;
    const cardNote = CARD_NOTES[id] || FUND_NOTES[id] ? el("p", { class: "klein karte-hinweis" }, CARD_NOTES[id] ? t(CARD_NOTES[id]) : "") : null;
    const settingRow = ({ key, control }) => el("div", { class: "karte-einstellung", dataset: { einstellung: key } }, el("span", { class: "klein" }, pot?.names[key] ?? annahmen.parameters[key].label), control.node);
    const settingsBox = !lever ? null : pot ? pot.arrange(settingControls, settingRow) : el("div", { class: "karte-einstellungen" }, el("h4", {}, t("karte.einstellungen")), ...settingControls.map(settingRow));
    const complement = COMPLEMENTS[id] ?? null;
    const rest = (value) => Number((1 - value).toPrecision(12));
    const mixText = (value) => t("karte.mischung", { erster: t(complement.first), zweiter: t(complement.second), a: formatParameter(entry, value), b: formatParameter(entry, rest(value)) });
    let complementField = null;
    if (complement) {
      complementField = el("input", { type: "text", inputmode: "decimal", autocomplete: "off", "aria-label": t("karte.anteil_eingabe", { name: t(complement.second) }) });
      const message = el("p", { class: "regler-stand", "aria-live": "polite" });
      complementField.addEventListener("change", () => {
        const value = rest(Number((parseNumber(complementField.value) / 100).toPrecision(12)));
        if (!Number.isFinite(value) || value < entry.slider.min || value > entry.slider.max) {
          complementField.setAttribute("aria-invalid", "true");
          message.textContent = t("problem.outside_range", { parameter: t(complement.second), min: formatParameter(entry, rest(entry.slider.max)), max: formatParameter(entry, rest(entry.slider.min)) });
          return;
        }
        message.textContent = "";
        complementField.removeAttribute("aria-invalid");
        setValue(id, value);
      });
      primary.node.append(el("div", { class: "regler-zeile" }, el("span", { class: "klein" }, t(complement.second)), " ", el("span", { class: "regler-feld" }, complementField, "%")), message);
    }
    // Naher Stützpunkt: ein zweiter Punkt vor dem Horizont, damit sich der Verlauf bis dahin formen lässt (Entscheid Q-2.12).
    // Jahr und Wert stehen immer sichtbar unter dem Regler; ohne Einstellung zeigen die Felder einen Vorschlag.
    let nearControl = null;
    if (kind === "development" && entry.horizon) {
      const display = parameterDisplay(entry);
      const yearField = el("input", { type: "number", min: baseYear() + 1, max: entry.horizon - 1, step: 1, class: "regler-jahr", "aria-label": t("karte.nah_jahr", { name: entry.label }) });
      const levelField = el("input", { type: "text", inputmode: "decimal", autocomplete: "off", "aria-label": t("karte.nah_wert", { name: entry.label }) });
      const clearButton = el("button", { type: "button", class: "link-knopf", hidden: true }, t("karte.nah_weg"));
      const message = el("p", { class: "regler-stand", "aria-live": "polite" });
      const defaultYear = Math.min(baseYear() + 5, entry.horizon - 1);
      const inRun = (year) => (state.result ?? laeufe.runs[state.scenario]).cards[id].values[year - baseYear()];
      const apply = (near) => {
        const support = own(id) === undefined ? scenarioAt(id, state.scenario, supportYear(id)) : settingNumber(own(id));
        const same = !near && support === scenarioAt(id, state.scenario, supportYear(id));
        ctx.change(id, same ? keepStart(id) : withStart(id, near ? { support, near } : { support }));
      };
      const fromFields = () => {
        const year = Math.round(Number(yearField.value || yearField.placeholder));
        const level = Number((parseNumber(levelField.value) / display.factor).toPrecision(12));
        const { min, max } = entry.slider;
        if (!Number.isFinite(year) || year <= baseYear() || year >= entry.horizon || !Number.isFinite(level) || level < min || level > max) {
          message.textContent = t("karte.nah_problem", { von: baseYear() + 1, bis: entry.horizon - 1, min: formatParameter(entry, min), max: formatParameter(entry, max) });
          return;
        }
        message.textContent = "";
        apply({ year, level });
      };
      const suggest = () => {
        const year = Math.round(Number(yearField.value || yearField.placeholder));
        if (Number.isFinite(year) && year > baseYear() && year < entry.horizon) levelField.placeholder = formatParameter(entry, Number(inRun(year).toPrecision(6)), false);
      };
      yearField.addEventListener("change", () => {
        if (own(id)?.near) {
          // Der Punkt wandert in ein anderes Jahr und bleibt auf der Linie, wie sie dort verläuft.
          levelField.value = formatParameter(entry, Number(inRun(Math.round(Number(yearField.value))).toPrecision(6)), false);
          fromFields();
        } else suggest();
      });
      levelField.addEventListener("change", () => {
        if (levelField.value.trim() === "") return;
        fromFields();
      });
      clearButton.addEventListener("click", () => {
        message.textContent = "";
        apply(null);
      });
      nearControl = {
        node: el(
          "div",
          { class: "regler-nah" },
          el("h4", {}, t("karte.nah_titel")),
          el("p", { class: "klein" }, t("karte.nah_text", { von: baseYear() + 1, bis: entry.horizon - 1 })),
          el("div", { class: "regler-nah-felder" }, el("label", {}, el("span", { class: "klein" }, t("karte.nah_jahr_name")), " ", yearField), el("label", {}, el("span", { class: "klein" }, t("karte.nah_wert_name")), " ", levelField), clearButton),
          message,
        ),
        show(setting) {
          const near = setting && typeof setting === "object" ? setting.near : null;
          clearButton.hidden = !near;
          const typing = document.activeElement === yearField || document.activeElement === levelField;
          if (near) {
            if (!typing) {
              yearField.value = near.year;
              levelField.value = formatParameter(entry, near.level, false);
            }
          } else if (!typing) {
            yearField.value = "";
            levelField.value = "";
            yearField.placeholder = String(defaultYear);
            suggest();
          }
        },
      };
    }
    const secondary = follow ? valueControl(follow, annahmen.parameters[follow], (value) => setValue(follow, value)) : null;
    const longTerm = follow ? el("label", { class: "haken" }, el("input", { type: "checkbox" }), el("span", {}, t("karte.langfrist", { jahr: laeufe.model.last_year }))) : null;
    const tempo = kind === "development" ? el("input", { type: "text", inputmode: "decimal", autocomplete: "off", class: "karte-tempo", "aria-label": t("karte.tempo_eingabe", { name: entry.label }) }) : null;
    tempo?.addEventListener("change", async () => {
      const display = cardOf(id).pace_display;
      const per = parseNumber(tempo.value) / display.factor;
      if (!Number.isFinite(per) || !ctx.ready()) return;
      const support = await ctx.paceSupport(id, per, raw(id) ?? null);
      if (support === null) return;
      const { min, max } = entry.slider;
      setValue(id, Math.min(max, Math.max(min, Number(support.toFixed(2)))));
    });
    if (longTerm) {
      longTerm.querySelector("input").addEventListener("change", () => {
        secondary.node.hidden = !longTerm.querySelector("input").checked;
        if (secondary.node.hidden && own(follow) !== undefined) ctx.change(follow, null);
      });
    }

    function drag(event, key, y, root) {
      event.preventDefault();
      const keyEntry = annahmen.parameters[key];
      const { min, max, step } = keyEntry.slider;
      const move = (e) => {
        const box = root.getBoundingClientRect();
        const unit = H / box.height;
        const py = (e.clientY - box.top) * unit;
        // Umkehrung der Bildpunkte in einen Wert: nur das Zeichnen, keine AHV-Rechnung.
        const top = y(1) - y(0);
        const value = (py - y(0)) / top;
        const clamped = Math.min(max, Math.max(min, Math.round(value / step) * step));
        setValue(key, Number(clamped.toPrecision(12)));
      };
      const stop = () => {
        removeEventListener("pointermove", move);
        removeEventListener("pointerup", stop);
      };
      addEventListener("pointermove", move);
      addEventListener("pointerup", stop);
    }

    function drawChart() {
      if (kind === "plain") {
        clear(chartBox);
        return;
      }
      const built = kind === "development" ? developmentChart(id, drag) : kind === "rate" ? rateChart(id, drag) : lawChart(id);
      fullRange = built.full ?? null;
      chartBox.replaceChildren(built.node, built.tip ?? "", built.caption, built.note ? el("p", { class: "klein" }, built.note) : "", fullRange && kind !== "law" ? zoomBar() : "");
    }

    // Zoom auf der Jahresachse: hinein, hinaus, verschieben. Die Daten bleiben der ganze Verlauf; der Ausschnitt ändert nur,
    // was man genauer sieht (die senkrechte Achse passt sich dem Ausschnitt an).
    let fullRange = null;
    const MIN_SPAN = 10;

    function setWindow(from, to) {
      const [a, b] = fullRange;
      if (from <= a && to >= b) windows.delete(id);
      else windows.set(id, { from, to });
      drawChart();
    }

    function zoomBy(factor, around = null) {
      if (!fullRange) return;
      const [a, b] = fullRange;
      const win = windowFor(id, fullRange);
      const before = win.to - win.from;
      const picked = probeYear.get(id);
      const centre = around ?? (picked !== undefined && picked >= win.from && picked <= win.to ? picked : Math.min(win.to, Math.max(win.from, baseYear())));
      const span = Math.min(b - a, Math.max(MIN_SPAN, Math.round(before * factor)));
      const from = Math.max(a, Math.min(Math.round(centre - ((centre - win.from) / before) * span), b - span));
      setWindow(from, from + span);
    }

    function moveWindow(direction) {
      const [a, b] = fullRange;
      const win = windowFor(id, fullRange);
      const span = win.to - win.from;
      const from = Math.max(a, Math.min(win.from + direction * Math.round(span / 2), b - span));
      setWindow(from, from + span);
    }
    zoomers.set(id, zoomBy);

    function zoomBar() {
      const [a, b] = fullRange;
      const win = windowFor(id, fullRange);
      const zoomed = win.from > a || win.to < b;
      const button = (label, text, onclick, disabled) => el("button", { type: "button", class: "knopf-leise karte-zoom-knopf", "aria-label": label, title: label, disabled, onclick }, text);
      return el(
        "div",
        { class: "karte-zoom", role: "group", "aria-label": t("karte.zoom_titel") },
        button(t("karte.zoom_rein"), "+", () => zoomBy(0.5), win.to - win.from <= MIN_SPAN),
        button(t("karte.zoom_raus"), "−", () => zoomBy(2), !zoomed),
        button(t("karte.zoom_frueher"), "◀", () => moveWindow(-1), win.from <= a),
        button(t("karte.zoom_spaeter"), "▶", () => moveWindow(1), win.to >= b),
        zoomed ? button(t("karte.zoom_alles"), t("karte.zoom_alles"), () => setWindow(a, b), false) : "",
        el("span", { class: "karte-zoom-stand" }, zoomed ? t("karte.zoom_ausschnitt", { von: win.from, bis: win.to }) : t("karte.zoom_ganz", { von: a, bis: b })),
      );
    }

    function drawPicks() {
      if (lever) {
        const choices = [[0, t("karte.hebel_aus")], [lever.suggestion, t("karte.hebel_vorschlag", { wert: formatParameter(entry, lever.suggestion) })]].map(([value, label]) =>
          el("button", { type: "button", class: "wahl", "aria-pressed": String(shown(id) === value), onclick: () => setValue(id, value) }, label),
        );
        picks.replaceChildren(...choices);
        picks.hidden = false;
        return;
      }
      if (!supportYear(id)) {
        picks.hidden = true;
        return;
      }
      const year = supportYear(id);
      // Tief und hoch nur, wo sie sich von der Referenz unterscheiden: Zwei Knöpfe mit demselben Wert wären keine Wahl.
      const names = [["low", t("karte.tief")], ["base", t("karte.referenz")], ["high", t("karte.hoch")]].filter(([name]) => name === "base" || scenarioAt(id, name, year) !== scenarioAt(id, "base", year));
      const choices = names.map(([name, label]) => {
        const value = scenarioAt(id, name, year);
        const pressed = shown(id) === value;
        return el("button", { type: "button", class: "wahl", "aria-pressed": String(pressed), onclick: () => setValue(id, value) }, `${label} ${formatParameter(entry, value)}`);
      });
      const isOwn = own(id) !== undefined && ![...["low", "base", "high"]].some((name) => scenarioAt(id, name, year) === settingNumber(own(id)));
      choices.push(el("button", { type: "button", class: "wahl", "aria-pressed": String(isOwn), onclick: () => primary.node.querySelector("input[type=range]").focus() }, t("karte.eigene")));
      picks.replaceChildren(...choices);
    }

    function draw(fresh = false) {
      const changed = raw(id) !== undefined || (follow && own(follow) !== undefined) || settingControls.some(({ key }) => own(key) !== undefined);
      const year = supportYear(id);
      const text = year ? `${year}: ${formatParameter(entry, shown(id))}` : complement ? mixText(shown(id)) : formatParameter(entry, shown(id));
      const pace = kind === "development" ? paceText(id, currentPace(id)) : null;
      summary.replaceChildren(
        el("span", { class: "karte-name" }, entry.label),
        el("span", { class: "karte-zahl" }, text),
        pace ? el("span", { class: "karte-tempo-text" }, pace) : "",
        changed ? el("span", { class: "karte-zeichen", title: t("karte.geaendert") }, "●") : "",
      );
      card.classList.toggle("geaendert", changed);
      reset.hidden = !changed;
      primary.show(shown(id));
      for (const { key, control } of settingControls) control.show(shown(key));
      pot?.update();
      if (complementField && document.activeElement !== complementField) complementField.value = formatParameter(entry, rest(shown(id)), false);
      if (reform && (fresh || own(id) !== undefined)) reform.show(own(id) ?? null);
      if (secondary && follow) {
        secondary.show(shown(follow));
        if (own(follow) !== undefined) longTerm.querySelector("input").checked = true;
        secondary.node.hidden = !longTerm.querySelector("input").checked;
      }
      if (tempo && document.activeElement !== tempo) {
        const per = currentPace(id);
        tempo.value = per === null ? "" : formatNumber(per * cardOf(id).pace_display.factor, cardOf(id).pace_display.decimals);
        tempo.disabled = !ctx.ready();
      }
      nearControl?.show(own(id) ?? null);
      showStart();
      startNote.textContent = startText();
      if (limitNote) {
        const from = changed || own(id) !== undefined ? (state.result?.emigration_limited_from ?? null) : null;
        limitNote.hidden = from === null;
        limitNote.textContent = from === null ? "" : t("karte.auswanderung_grenze", { jahr: from, faktor: formatNumber(ctx.scenarioValue("emigration_rate_limit"), 1) });
      }
      drawEffect(changed);
      if (FUND_NOTES[id]) cardNote.textContent = fundNote();
      drawPicks();
      if (card.open) drawChart();
      classification.textContent = classify();
    }

    function fundNote() {
      const first = (state.result ?? laeufe.runs[state.scenario]).landmarks.fund_debt_interest_first;
      const other = annahmen.parameters.fund_debt_real_interest.label;
      return t(FUND_NOTES[id][first === null ? 1 : 0], { jahr: first, ende: laeufe.model.last_year, karte: other });
    }

    // Der Schalter: sichtbar, wo es einen Messwert gibt, der vom Szenario abweicht.
    function showStart() {
      const info = kind === "development" ? startInfo(id, annahmen, state.scenario) : null;
      startSwitch.hidden = !info;
      if (!info) return;
      startLabel.textContent = t("karte.start_schalter", { jahr: info.year, gemessen: info.measured, szenario: info.official });
      startBox.checked = startOn(id);
    }

    // Der amtliche Pfad beginnt im Basisjahr oft anders als die Messung. Der Schalter sagt, wo die eigene Linie beginnt
    // (Entscheid Q-2.12, Punkt 6): beim Messwert (die Voreinstellung bei einem Stützpunkt) oder beim Pfad des Szenarios.
    function startText() {
      const info = kind === "development" ? startInfo(id, annahmen, state.scenario) : null;
      if (!info) return "";
      const words = { jahr: info.year, amtlich: info.official, gemessen: info.measured, horizont: entry.horizon, ende: laeufe.model.last_year, szenario: t(`lauf.${state.scenario}`) };
      const mine = own(id) !== undefined;
      const near = own(id)?.near;
      const nearText = near ? t("karte.start_nah", { jahr: near.year, wert: formatParameter(entry, near.level) }) : "";
      let key;
      if (raw(id) === undefined && !(follow && own(follow) !== undefined)) key = "karte.start_amtlich";
      else if (startOn(id)) key = mine ? "karte.start_eigen" : "karte.start_nur_messwert";
      else key = mine ? "karte.start_ohne" : "karte.start_langfrist";
      return [t(key, words), nearText].filter(Boolean).join(" ");
    }

    // Wirkung dieser Einstellung allein (Entscheid L-3.5): das Modell rechnet jeden Hebel einzeln gegen das Ausgangsszenario, den
    // Schalter «Start beim Messwert» als eigenen Hebel.
    function drawEffect(changed) {
      effectBox.hidden = !changed;
      if (!changed) return;
      const effects = ctx.effects?.();
      const real = ctx.effectReal();
      const lever = ctx.effectOf?.(id) ?? null;
      const startLever = ctx.effectOf?.(`${id}:measured_start`) ?? null;
      const note = el("p", { class: "klein" }, t("wirkung.karte_hinweis", { szenario: t(`lauf.${state.scenario}`), preise: t(real ? "wirkung.preise_real" : "wirkung.preise_nominal") }));
      const titled = Boolean(startLever);
      const part = (title, one) => [titled ? el("h5", {}, title) : "", ...cardEffect(effects, one, real, ctx.effectYears(one.since))];
      const shown = [lever?.effect ? part(t("wirkung.karte_wert"), lever) : null, startLever?.effect ? part(t("wirkung.karte_start"), startLever) : null].filter(Boolean);
      const unavailable = (lever && !lever.effect) || (startLever && !startLever.effect);
      const body = shown.length ? [note, ...shown.flat()] : [el("p", { class: "klein" }, t(unavailable ? "wirkung.karte_keine" : ctx.effectsPending?.() ? "wirkung.gerechnet" : "wirkung.fehler"))];
      effectBox.replaceChildren(el("h4", {}, t("wirkung.karte_titel")), ...body);
    }

    // Einordnung: innerhalb oder ausserhalb der Spanne der Szenarien, Vergleich mit dem gemessenen Trend.
    function classify() {
      const year = supportYear(id);
      if (!year || own(id) === undefined) return "";
      const low = scenarioAt(id, "low", year);
      const high = scenarioAt(id, "high", year);
      const value = settingNumber(own(id));
      // Eine Spanne gibt es nur, wenn die Szenarien verschiedene Werte haben.
      const range = low === high ? "karte.ohne_spanne" : value >= Math.min(low, high) && value <= Math.max(low, high) ? "karte.innerhalb" : "karte.ausserhalb";
      const parts = [t(range, { jahr: year, wert: formatParameter(entry, low), tief: formatParameter(entry, low), hoch: formatParameter(entry, high) })];
      const trend = cardOf(id)?.trend;
      if (trend) parts.push(t("karte.trend", { von: trend.from, bis: trend.to, wert: paceText(id, trend.per_year) }));
      return parts.join(" ");
    }

    const details = el(
      "details",
      { class: "karte-herkunft" },
      el("summary", {}, t("karte.herkunft")),
      el("div", { class: "karte-herkunft-inhalt" }),
    );
    details.addEventListener("toggle", () => {
      const body = details.querySelector(".karte-herkunft-inhalt");
      if (details.open && !body.firstChild) body.append(...parameterDetails(id, annahmen), el("p", { class: "klein karte-stand" }, t("karte.stand", { stand: stand.sources_until, version: stand.version })));
    });

    // Was nur wenige brauchen (Beginn der Linie, Tempo, Zwischenwert, Langfrist), steht zugeklappt; offen, wo es gestellt ist.
    const finerParts = [
      kind === "development" ? startSwitch : null,
      kind === "development" ? startNote : null,
      tempo ? el("label", { class: "karte-tempo-feld" }, el("span", {}, t("karte.tempo")), tempo, el("span", { class: "klein" }, t(`karte.einheit.${cardOf(id).pace_display.unit}`))) : null,
      nearControl?.node ?? null,
      longTerm,
      secondary?.node ?? null,
    ].filter(Boolean);
    const finer = finerParts.length ? el("details", { class: "karte-genauer" }, el("summary", {}, t("karte.genauer")), ...finerParts) : null;
    const finerInUse = () => startFlag(raw(id)) !== undefined || Boolean(own(id)?.near) || Boolean(follow && own(follow) !== undefined);

    // Wer eine Karte öffnet, will den Wert ändern: Er steht zuerst, darunter was er bewirkt, dann der Verlauf.
    const card = el(
      "details",
      { class: "karte", id: `r-${id}`, dataset: { art: kind } },
      summary,
      el(
        "div",
        { class: "karte-inhalt" },
        pot?.intro ?? null,
        CARD_MEANINGS[id] ? el("p", { class: "karte-heisst" }, t(CARD_MEANINGS[id], meaningWords(id))) : null,
        picks,
        el("div", { class: "karte-steuerung" }, primary.node, settingsBox),
        noEffect,
        classification,
        cardNote,
        limitNote,
        effectBox,
        chartBox,
        finer,
        el("div", { class: "regler-werkzeuge" }, reset, " ", el("button", { type: "button", class: "link-knopf", onclick: () => openWoher(`p|${id}`) }, t("grafik.woher"))),
        details,
      ),
    );
    if (finer && finerInUse()) finer.open = true;
    if (secondary) secondary.node.hidden = true;
    card.addEventListener("toggle", () => card.open && drawChart());
    return { node: card, draw };
  }

  return { build };
}

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export { artBadge };

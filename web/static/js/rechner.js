// Seite «Selbst rechnen»: Regler aus den Parametern des Modells, Ergebnis aus dem Modell selbst.
// Diese Datei rechnet keine AHV-Grösse. Sie sammelt Reglerwerte, gibt sie dem Rechenkern und zeigt,
// was das Modell zurückgibt (Zahlen je Jahr und die Jahre, die es daraus abliest).

import {
  backSeries,
  bsvFigure,
  bsvLines,
  bsvNotes,
  bsvSummary,
  contentChoices,
  continuationBox,
  fixedNotes,
  hasBsv,
  keyFigures,
  modelLine,
  observedSeries,
  openWoherAt,
  overlayToggle,
  pastNotes,
  pastSummary,
  pointAt,
  readingText,
  sourceLine,
  zones,
} from "./abbildungen.js";
import { formatNumber, formatQuantity, parseNumber } from "./format.js";
import { figure, toggle } from "./grafik.js";
import {
  artBadge,
  clear,
  el,
  formatParameter,
  laeufe,
  loadJson,
  numberButton,
  openWoher,
  parameterDisplay,
  parameterSummary,
  pathStart,
  stand,
  start,
  t,
  texts,
  valueAt,
} from "./kern.js";
import { Rechenkern } from "./rechenkern.js";
import { currentRange, flag, initRange, onRange, rangeControl, rangeQuery } from "./zeitraum.js";

const SELF_TEST_LIMIT = 1e-9; // grösste erlaubte relative Abweichung von den veröffentlichten Zahlen
const state = { scenario: "base", values: {}, column: "fund_ratio", result: null, ready: false };
const rows = new Map(); // Parameter -> Funktion, die seine Zeile neu zeichnet
let annahmen = null;
let withoutEffect = new Set(); // Regler, die allein verstellt keine Zahl der Seite ändern
let kern = null;
let frame = null;
let timer = null;
let starting = false; // der Start läuft oder ist gelungen
let autoStarted = false; // die erste Eingabe an einem Regler hat den Start schon ausgelöst
const nodes = {};

// --- Werte der Szenarien --------------------------------------------------------------------

// Wert eines Parameters im gewählten Szenario. Bei einem Zeitpfad der Wert am Ende seiner Gültigkeit.
function scenarioValue(id) {
  const entry = annahmen.parameters[id];
  const values = entry.values[state.scenario] ?? entry.values.base;
  return Array.isArray(values) ? valueAt(values, entry.horizon ?? laeufe.model.last_year) : values;
}

function hasPath(id) {
  const entry = annahmen.parameters[id];
  return Array.isArray(entry.values[state.scenario] ?? entry.values.base);
}

function isChanged(id) {
  return id in state.values;
}

// --- Adresse (Einstellung teilen) -------------------------------------------------------------

function readAddress() {
  const query = new URLSearchParams(location.hash.slice(1));
  state.scenario = laeufe.model.official.includes(query.get("s")) ? query.get("s") : "base";
  state.values = {};
  for (const [id, text] of query) {
    const entry = annahmen.parameters[id];
    const value = Number(text);
    if (entry && entry.slider && Number.isFinite(value) && value >= entry.slider.min && value <= entry.slider.max) {
      state.values[id] = value;
    }
  }
}

function writeAddress() {
  const query = new URLSearchParams();
  if (state.scenario !== "base") query.set("s", state.scenario);
  for (const [id, value] of Object.entries(state.values)) query.set(id, String(value));
  rangeQuery(query);
  const hash = query.toString();
  history.replaceState(null, "", hash ? `#${hash}` : location.pathname + location.search);
}

// --- Regler -----------------------------------------------------------------------------------

// Zeigt den Regler eines Parameters: öffnet seine Gruppe (oder «Alle Regler»), rollt hin und setzt den
// Fokus darauf. So führen die Infobox «Womit das Modell weiterrechnet» und die Adresse «#regler=…» hin.
function showSlider(id) {
  let row = document.getElementById(`r-${id}`);
  if (!row && annahmen.parameters[id]?.slider) {
    nodes.openAll();
    row = document.getElementById(`r-${id}`);
  }
  if (!row) return;
  row.closest("details").open = true;
  row.hidden = false;
  row.scrollIntoView({ block: "center" });
  row.querySelector("input[type=range]").focus({ preventScroll: true });
}

const sliderButton = (id) => el("button", { type: "button", class: "link-knopf", onclick: () => showSlider(id) }, t("weiterrechnen.regler"));

function sliderRow(id) {
  const entry = annahmen.parameters[id];
  const display = parameterDisplay(entry);
  const { min, max, step } = entry.slider;
  const inputId = `regler-${id}`;
  const range = el("input", { type: "range", id: inputId, min, max, step, "aria-describedby": `${inputId}-stand` });
  const field = el("input", { type: "text", inputmode: "decimal", autocomplete: "off", "aria-label": t("rechner.regler_eingabe", { name: entry.label }) });
  const standText = el("p", { class: "regler-stand", id: `${inputId}-stand` });
  const reset = el("button", { type: "button", class: "link-knopf" }, t("rechner.regler_zurueck"));
  const row = el(
    "div",
    { class: "regler", id: `r-${id}` },
    el(
      "div",
      { class: "regler-kopf" },
      el("label", { class: "regler-name", for: inputId }, entry.label),
      el(
        "span",
        {},
        artBadge(entry.kind),
        " ",
        el("button", { type: "button", class: "link-knopf", "aria-label": `${t("grafik.woher")}: ${entry.label}`, onclick: () => openWoher(`p|${id}`) }, t("grafik.woher")),
      ),
    ),
    el("div", { class: "regler-zeile" }, range, el("span", { class: "regler-feld" }, field, display.isShare ? "%" : "")),
    el("div", { class: "regler-skala", "aria-hidden": "true" }, el("span", {}, formatParameter(entry, min)), el("span", {}, formatParameter(entry, max))),
    standText,
    withoutEffect.has(id) ? el("p", { class: "regler-hinweis" }, t("rechner.regler_ohne_wirkung", { szenario: t("lauf.base") })) : null,
    el("div", { class: "regler-werkzeuge" }, reset),
  );

  function update() {
    const changed = isChanged(id);
    const value = changed ? state.values[id] : scenarioValue(id);
    range.value = value;
    field.value = formatParameter(entry, value, false);
    field.removeAttribute("aria-invalid");
    row.classList.toggle("geaendert", changed);
    reset.hidden = !changed;
    // Ein Regler gilt ab dem Jahr nach dem Basisjahr; beginnt der Pfad später, liest das Modell ihn
    // erst von dort an (Fortsetzung einer amtlichen Reihe nach ihrem Horizont).
    const first = Math.max(laeufe.model.first_projection_year, pathStart(entry));
    let text;
    if (changed) {
      const key = !hasPath(id) ? "rechner.regler_eigen_fest" : entry.horizon ? "rechner.regler_eigen_bis" : "rechner.regler_eigen";
      text = t(key, { wert: formatParameter(entry, value), jahr: first, bis: entry.horizon });
    } else if (hasPath(id)) {
      text = t("rechner.regler_pfad", { pfad: parameterSummary(entry, state.scenario), jahr: first });
    } else {
      text = t("rechner.regler_fest", { wert: formatParameter(entry, value) });
    }
    if (entry.horizon && entry.continued_by) {
      text += ` ${t("rechner.regler_fortsetzung", { jahr: entry.horizon, fortsetzung: annahmen.parameters[entry.continued_by].label })}`;
    }
    standText.textContent = text;
  }

  function set(value) {
    if (!hasPath(id) && value === scenarioValue(id)) delete state.values[id];
    else state.values[id] = value;
    update();
    changedValues();
  }

  range.addEventListener("input", () => set(Number(range.value)));
  field.addEventListener("change", () => {
    const shown = parseNumber(field.value);
    const value = Number((shown / display.factor).toPrecision(12));
    if (!Number.isFinite(value) || value < min || value > max) {
      field.setAttribute("aria-invalid", "true");
      standText.textContent = t(Number.isFinite(value) ? "problem.outside_range" : "problem.not_a_number", {
        parameter: entry.label,
        min: formatParameter(entry, min),
        max: formatParameter(entry, max),
      });
      return;
    }
    set(value);
  });
  reset.addEventListener("click", () => {
    delete state.values[id];
    update();
    changedValues();
    range.focus();
  });
  rows.set(id, update);
  update();
  return row;
}

function sliderGroup(id, parameterIds, open) {
  // Jahre in den Hinweisen der Gruppen kommen aus dem Modell: das erste Jahr, in dem ein Regler gilt,
  // und die amtlichen Horizonte von BFS und BSV (wie [[h …]] in den Seitentexten).
  const years = {
    jahr: laeufe.model.first_projection_year,
    horizont_bfs: annahmen.parameters.total_fertility_rate.horizon,
    horizont_bsv: annahmen.parameters.inflation.horizon,
  };
  return el(
    "details",
    { class: "reglergruppe", open, id: `gruppe-${id}` },
    el("summary", {}, t(`rechner.gruppe.${id}`)),
    el("p", { class: "gruppen-text" }, t(`rechner.gruppe.${id}.text`, years)),
    parameterIds.map(sliderRow),
  );
}

// Alle übrigen Regler des Modells; die Zeilen entstehen erst beim Öffnen.
function allSlidersGroup(featured) {
  const others = Object.keys(annahmen.parameters).filter((id) => annahmen.parameters[id].slider && !featured.has(id));
  const list = el("div", {});
  const search = el("input", { type: "search", "aria-label": t("rechner.suche"), placeholder: t("rechner.suche") });
  const group = el(
    "details",
    { class: "reglergruppe", id: "alle" },
    el("summary", {}, `${t("rechner.gruppe.alle")} (${others.length})`),
    el("p", { class: "gruppen-text" }, t("rechner.gruppe.alle.text")),
    el("p", { class: "gruppen-text" }, t("rechner.gruppe.alle.gesetz", { jahr: laeufe.model.first_projection_year })),
    el("p", { class: "gruppen-text" }, search),
    list,
  );
  let built = false;
  const build = () => {
    if (built) return;
    built = true;
    list.append(...others.map(sliderRow));
  };
  group.addEventListener("toggle", () => group.open && build());
  nodes.openAll = () => {
    group.open = true;
    build();
  };
  search.addEventListener("input", () => {
    const wanted = search.value.trim().toLowerCase();
    for (const id of others) {
      const text = `${annahmen.parameters[id].label} ${id}`.toLowerCase();
      document.getElementById(`r-${id}`).hidden = Boolean(wanted) && !text.includes(wanted);
    }
  });
  // Öffnet die Gruppe, wenn die Adresse einen ihrer Regler setzt.
  nodes.showChangedSliders = () => {
    if (location.hash === "#alle" || others.some(isChanged)) {
      group.open = true;
      build();
    }
  };
  nodes.showChangedSliders();
  return group;
}

// --- Ergebnis ---------------------------------------------------------------------------------

function tile(title, own, official) {
  return el(
    "li",
    { class: "kachel" },
    el("p", { class: "kachel-titel" }, title),
    el("p", { class: "kachel-wert" }, own ?? official),
    own ? el("p", { class: "kachel-zusatz" }, `${t(`lauf.${state.scenario}`)}: `, official) : null,
  );
}

function landmarkTile(name) {
  const text = (year) => (year === null ? t("zahl.nie", { jahr: laeufe.model.last_year }) : String(year));
  const official = numberButton(text(laeufe.runs[state.scenario].landmarks[name]), `m|${name}|${state.scenario}`);
  const own = state.result ? numberButton(text(state.result.landmarks[name]), `m|${name}|eigen`, { run: state.result }) : null;
  return tile(t(`marke.${name}`), own, official);
}

// Eine Grösse in einem Jahr: vor dem Basisjahr der amtliche Ist-Wert, sonst der Wert des Szenarios und,
// wenn gerechnet ist, der eigene Wert (sonst null). Die Kachel und der Ergebnisstreifen zeigen dieselben Werte.
function quantityPoints(column, year) {
  const point = pointAt(column, year, state.scenario);
  const own = state.result && !point.observed ? pointAt(column, year, "eigen", state.result) : null;
  return { point, own };
}

function quantityTile(column, year) {
  const unit = laeufe.quantities[column].unit;
  const show = (point) => {
    const shown = formatQuantity(point.value, unit, texts);
    return point.spec && point.value !== null ? numberButton(shown, point.spec, point.extra) : shown;
  };
  const { point, own } = quantityPoints(column, year);
  const title = `${t(`groesse.${column}`)}, ${year}`;
  return tile(point.observed ? `${title} (${t("grafik.zone_beobachtet_kurz")})` : title, own ? show(own) : null, show(point));
}

// Die Kennzahlen unter der Grafik folgen dem gewählten Zeitraum: erstes und letztes Jahr.
function renderTiles() {
  const { von, bis } = currentRange();
  clear(nodes.tiles).append(
    landmarkTile("fund_below_one_expenditure_first"),
    landmarkTile("fund_negative_first"),
    quantityTile("fund_ratio", von),
    quantityTile("fund_ratio", bis),
    quantityTile("pay_as_you_go_share", von),
    quantityTile("pay_as_you_go_share", bis),
  );
  renderStrip();
}

// --- Ergebnisstreifen -------------------------------------------------------------------------
// Auf schmalen Bildschirmen liegt die Grafik weit über den Reglern. Der Streifen am unteren Rand zeigt
// dann die Kachel zum Ende des Zeitraums (Fonds im letzten Jahr): den eigenen Wert und den des
// Ausgangsszenarios. Er erscheint nur, wenn gerechnet ist und die Grafik nicht im Bild ist. Die Zahlen
// sind die der Kachel; hier wird nichts gerechnet.

const inView = { chart: true, raster: false }; // ob die Grafik und der Rechner im Bild sind

function scrollToChart(event) {
  event.preventDefault();
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  nodes.figureHost.querySelector(".abbildung").scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  const heading = nodes.figureHost.querySelector(".abbildung-titel");
  heading.tabIndex = -1; // Der Fokus folgt dem Sprung zur Grafik
  heading.focus({ preventScroll: true });
}

function renderStrip() {
  if (!nodes.strip) return;
  const { bis } = currentRange();
  const { point, own } = quantityPoints("fund_ratio", bis);
  nodes.strip.hidden = !(own && !inView.chart && inView.raster);
  if (!own) return;
  const unit = laeufe.quantities.fund_ratio.unit;
  const line = (name, value) => t("rechner.streifen_wert", { name, wert: formatQuantity(value.value, unit, texts) });
  const lines = [`${t("groesse.fund_ratio")}, ${bis}`, line(t("lauf.eigen"), own), line(t(`lauf.${state.scenario}`), point)];
  if (lines.join("|") === nodes.stripText) return; // gleicher Inhalt: nichts neu zeichnen, nichts neu ansagen
  nodes.stripText = lines.join("|");
  clear(nodes.strip).append(
    el("p", { class: "streifen-titel" }, lines[0]),
    el("p", { class: "streifen-werte" }, el("strong", { class: "streifen-eigen" }, lines[1]), el("span", {}, lines[2])),
    el("a", { href: "#abb-eigen", class: "streifen-link", onclick: scrollToChart }, t("rechner.zur_grafik")),
  );
}

// Beobachtet, ob die Grafik (zur Hälfte) und der Rechner (irgendwie) im Bild sind.
function watchView(chartHost, rasterNode) {
  if (!("IntersectionObserver" in window)) return;
  const chartBox = chartHost.querySelector(".grafik") ?? chartHost;
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.target === rasterNode) {
          inView.raster = entry.isIntersecting;
        } else {
          const half = (entry.rootBounds?.height ?? innerHeight) / 2; // eine sehr hohe Grafik zählt, wenn sie den halben Bildschirm füllt
          inView.chart = entry.isIntersecting && (entry.intersectionRatio >= 0.5 || entry.intersectionRect.height >= half);
        }
      }
      renderStrip();
    },
    { threshold: [0, 0.25, 0.5, 0.75, 1] },
  );
  observer.observe(chartBox);
  observer.observe(rasterNode);
}

function renderDeviations() {
  const ids = Object.keys(state.values);
  const scenario = t(`lauf.${state.scenario}`);
  clear(nodes.deviations);
  if (!ids.length) {
    nodes.deviations.append(el("p", { class: "klein" }, t("rechner.keine_abweichung", { szenario: scenario })));
    return;
  }
  const key = ids.length === 1 ? "rechner.eine_abweichung" : "rechner.abweichungen";
  nodes.deviations.append(
    el(
      "div",
      { class: "abweichungen" },
      el("strong", {}, t(key, { zahl: ids.length, szenario: scenario })),
      el(
        "ul",
        {},
        ids.map((id) => {
          const entry = annahmen.parameters[id];
          return el(
            "li",
            {},
            t("rechner.abweichung_zeile", {
              name: entry.label,
              wert: formatParameter(entry, state.values[id]),
              basis: hasPath(id) ? parameterSummary(entry, state.scenario) : formatParameter(entry, scenarioValue(id)),
            }),
          );
        }),
      ),
      el("button", { type: "button", class: "knopf-leise", onclick: resetAll }, t("rechner.zuruecksetzen")),
    ),
  );
}

function showProblem(answer) {
  clear(nodes.problem);
  if (!answer) return;
  const lines = answer.problems
    ? answer.problems.map((problem) =>
        t(`problem.${problem.code}`, {
          ...problem,
          parameter: annahmen.parameters[problem.parameter]?.label ?? problem.parameter,
        }),
      )
    : [answer.message];
  nodes.problem.append(el("div", { class: "meldung", role: "alert" }, el("strong", {}, t("rechner.modell_stoppt")), el("ul", {}, lines.map((line) => el("li", {}, line)))));
}

function render() {
  nodes.refreshFigure();
  renderTiles();
  renderDeviations();
}

// --- Rechnen ----------------------------------------------------------------------------------

function setStatus(kind, text) {
  nodes.status.className = `rechner-status status-${kind}`;
  nodes.statusText.textContent = text;
  // Neben den Reglern steht, was gerade geschieht, solange der Rechner lädt oder nicht startet.
  if (nodes.sliderStatus) {
    nodes.sliderStatus.hidden = !["laedt", "fehler"].includes(kind);
    nodes.sliderStatus.textContent = text;
  }
}

async function calculate() {
  if (!state.ready) return;
  if (!Object.keys(state.values).length) {
    state.result = null;
    showProblem(null);
    render();
    return;
  }
  setStatus("rechnet", t("rechner.status_rechnet"));
  const answer = await kern.rechnen(state.scenario, { ...state.values });
  if (answer.superseded) return;
  state.result = answer.ok ? answer.result : null;
  showProblem(answer.ok ? null : answer);
  setStatus(answer.ok ? "bereit" : "fehler", answer.ok ? t("rechner.status_bereit", { ms: formatNumber(answer.ms) }) : t("rechner.modell_stoppt"));
  render();
}

// Nach jeder Änderung: Anzeige sofort, Lauf des Modells kurz danach (ein Lauf dauert unter 0,1 s).
function changedValues() {
  writeAddress();
  renderDeviations();
  clearTimeout(timer);
  timer = setTimeout(calculate, 120);
}

function resetAll() {
  state.values = {};
  for (const update of rows.values()) update();
  changedValues();
}

// Prüft, dass das Modell im Browser die veröffentlichten Zahlen des Basisfalls trifft.
async function selfTest() {
  const answer = await kern.rechnen("base", {});
  if (!answer.ok) throw new Error(answer.message ?? "Selbsttest");
  const published = laeufe.runs.base.yearly;
  let worst = 0;
  let count = 0;
  for (const [column, values] of Object.entries(answer.result.yearly)) {
    values.forEach((value, position) => {
      const expected = published[column][position];
      count += 1;
      if (value === null || expected === null) {
        if (value !== expected) worst = Infinity;
        return;
      }
      worst = Math.max(worst, Math.abs(value - expected) / Math.max(Math.abs(expected), 1e-9));
    });
  }
  return { count, worst };
}

// Der Rechner startet mit dem Knopf oder mit der ersten Eingabe an einem Regler. Was bis dahin
// eingestellt ist, steht in state.values und wird nach dem Start gerechnet.
async function startCalculator() {
  if (starting || state.ready) return;
  starting = true;
  nodes.startButton.disabled = true;
  nodes.progress.hidden = false;
  const steps = ["laufzeit", "pakete", "modell", "prueft", "selbsttest"];
  const show = (step) => {
    nodes.progress.value = steps.indexOf(step) + 1;
    setStatus("laedt", t(`rechner.status_${step}`));
  };
  kern = new Rechenkern(show);
  try {
    await kern.start();
    show("selbsttest");
    const test = await selfTest();
    const digits = test.worst === 0 ? 15 : Math.min(15, Math.floor(-Math.log10(test.worst)));
    const passed = test.worst < SELF_TEST_LIMIT;
    nodes.selfTest.textContent = t(passed ? "rechner.selbsttest_gut" : "rechner.selbsttest_schlecht", {
      zahl: formatNumber(test.count),
      stellen: digits,
    });
    nodes.selfTest.hidden = false;
    if (!passed) throw new Error(nodes.selfTest.textContent);
    const warm = await kern.rechnen("base", {});
    state.ready = true;
    nodes.startBox.hidden = true;
    nodes.sliderNotice.hidden = true;
    setStatus("bereit", t("rechner.status_bereit", { ms: formatNumber(warm.ms) }));
    await calculate();
  } catch (error) {
    console.error(error);
    setStatus("fehler", t("rechner.status_fehler", { grund: error.message }));
    nodes.startButton.disabled = false;
    starting = false;
  } finally {
    nodes.progress.hidden = true;
  }
}

// Die erste Eingabe an einem Regler startet den Rechner, einmal: Scheitert der Start, startet nur der Knopf neu.
function startOnFirstInput(event) {
  if (autoStarted || !stand.runtime_available || !event.target.closest(".regler")) return;
  autoStarted = true;
  startCalculator();
}

// --- Aufbau der Seite -------------------------------------------------------------------------

function columnSelect(refresh) {
  const select = el(
    "select",
    { "aria-label": t("rechner.grafik") },
    Object.keys(laeufe.quantities).map((column) => el("option", { value: column, selected: column === state.column }, t(`groesse.${column}`))),
  );
  select.addEventListener("change", () => {
    state.column = select.value;
    refresh();
  });
  return select;
}

function buildFigure(host) {
  const first = laeufe.model.base_year;
  const past = () => currentRange().von < first;
  const words = () => ({ ...currentRange(), szenario: t(`lauf.${state.scenario}`), groesse: t(`groesse.${state.column}`) });
  // Schnellwahl mit Inhalt: Jahre aus der eigenen Rechnung, sonst aus dem Ausgangsszenario.
  const range = rangeControl(() => (state.result ? contentChoices(state.result, t("lauf.eigen")) : contentChoices(laeufe.runs[state.scenario], t(`lauf.${state.scenario}`))));
  const sync = () => {
    bsv.show(hasBsv(state.column));
    back.show(past() && backSeries(state.column) !== null);
    range.update();
  };
  const refreshFigure = () => {
    sync();
    frame.refresh();
  };
  const refresh = () => {
    refreshFigure();
    renderTiles();
  };
  const bsv = overlayToggle("bsv", t("grafik.bsv_zeigen"));
  const back = overlayToggle("rueck", t("grafik.rueckrechnung_zeigen"));
  const showsBack = () => past() && flag("rueck") && backSeries(state.column) !== null;
  nodes.refreshFigure = refreshFigure;
  sync();
  frame = figure(host, {
    id: "eigen",
    title: () => t(`groesse.${state.column}`),
    subtitle: () => t(state.result ? "abb.eigen.untertitel" : "abb.eigen.untertitel_ohne", words()),
    controls: [columnSelect(refresh), bsv.node, back.node],
    range: range.node,
    build: () => {
      const { von, bis } = currentRange();
      return {
        from: von,
        to: bis,
        unit: laeufe.quantities[state.column].unit,
        series: [
          past() ? observedSeries(state.column) : null,
          modelLine(state.scenario, { id: state.scenario, values: laeufe.runs[state.scenario].yearly[state.column], first, cls: "referenz" }),
          state.result ? { id: "eigen", label: t("linie.eigen"), short: t("lauf.eigen"), tip: t("lauf.eigen"), values: state.result.yearly[state.column], first, cls: "eigen" } : null,
          ...bsvLines(state.column),
          showsBack() ? backSeries(state.column) : null,
        ].filter(Boolean),
        marks: state.column === "fund_ratio" ? [{ value: 100, label: t("grafik.marke_jahresausgabe") }] : [],
        zones: zones(von, bis),
        reading: readingText(bis),
        summary: t("abb.eigen.zusammenfassung", words()) + pastSummary([state.column]) + bsvSummary([state.column]),
      };
    },
    box: continuationBox(sliderButton),
    keyFigures: () =>
      keyFigures(
        [
          { label: t(`linie.${state.scenario}`), column: state.column, runId: state.scenario },
          state.result ? { label: t("linie.eigen"), column: state.column, runId: "eigen", run: state.result } : null,
          bsvFigure(state.column),
        ]),
    notes: () =>
      [
        ...pastNotes([state.column], { priced: state.column.endsWith("_2025_prices"), back: showsBack() }),
        ...bsvNotes([state.column], state.scenario, { priced: state.column.endsWith("_2025_prices") }),
        fixedNotes(currentRange().bis),
        state.result ? t("grafik.quelle_eigen", { version: stand.version }) : sourceLine(),
      ].filter(Boolean),
    woher: () => (state.result ? openWoherAt(state.column, "eigen", state.result) : openWoherAt(state.column, state.scenario)),
  });
  onRange(refresh);
}

async function build() {
  // «#regler=…» (Link aus der Infobox einer anderen Seite): diesen Regler zeigen, sobald er steht.
  const wanted = new URLSearchParams(location.hash.slice(1)).get("regler");
  await start();
  const [loaded, regler] = await Promise.all([loadJson("annahmen"), loadJson("regler")]);
  annahmen = loaded;
  withoutEffect = new Set(regler.without_effect);
  initRange();
  readAddress();

  nodes.status = el("div", { class: "rechner-status status-aus" });
  nodes.statusText = el("span", { role: "status" }, t("rechner.status_aus"));
  nodes.status.append(el("span", { class: "status-punkt", "aria-hidden": "true" }), nodes.statusText);
  nodes.startButton = el("button", { type: "button", class: "knopf", onclick: startCalculator }, t("rechner.starten"));
  nodes.progress = el("progress", { class: "fortschritt", max: 5, value: 0, hidden: true, "aria-label": t("seite.laedt") });
  nodes.selfTest = el("p", { class: "klein", hidden: true });
  nodes.startBox = el(
    "div",
    { class: "hinweis" },
    el("p", {}, stand.runtime_available ? t("rechner.starten_hinweis", { mb: stand.runtime_mb }) : t("rechner.fehlt")),
    stand.runtime_available ? nodes.startButton : null,
  );
  nodes.tiles = el("ul", { class: "kacheln" });
  nodes.deviations = el("div", { "aria-live": "polite" });
  nodes.problem = el("div", {});
  const figureHost = el("div", {});
  nodes.figureHost = figureHost;
  nodes.strip = el("div", { class: "rechner-streifen", role: "status", hidden: true });

  const featured = new Set(regler.groups.flatMap((group) => group.parameters));
  // Die Regler sind sofort bedienbar: Die erste Eingabe startet den Rechner (ohne Laufzeit gibt es nichts zu starten).
  nodes.sliders = el(
    "fieldset",
    { class: "regler-alle", disabled: !stand.runtime_available },
    el("legend", { class: "nur-vorlesen" }, t("nav.rechner")),
    regler.groups.map((group, position) => sliderGroup(group.id, group.parameters, position === 0)),
    allSlidersGroup(featured),
  );
  nodes.sliders.addEventListener("input", startOnFirstInput);
  nodes.sliders.addEventListener("change", startOnFirstInput);
  // Der Hinweis auf die Grösse des Downloads steht bei den Reglern, nicht nur über der Grafik.
  nodes.sliderStatus = el("p", { class: "klein", "aria-hidden": "true", hidden: true });
  nodes.sliderNotice = stand.runtime_available ? el("div", { class: "hinweis" }, el("p", {}, t("rechner.regler_start", { mb: stand.runtime_mb })), nodes.sliderStatus) : null;
  const scenario = toggle(
    t("rechner.ausgang"),
    laeufe.model.official.map((id) => ({ value: id, label: t(`lauf.${id}`) })),
    state.scenario,
    (value) => {
      state.scenario = value;
      for (const update of rows.values()) update();
      changedValues();
      render();
    },
  );

  const raster = el(
    "div",
    { class: "rechner-raster" },
    el("div", { class: "rechner-ergebnis" }, el("h2", { class: "nur-vorlesen" }, t("rechner.titel_ergebnis")), figureHost, nodes.problem, nodes.deviations, nodes.tiles),
    el("div", {}, el("h2", { class: "nur-vorlesen" }, t("rechner.titel_regler")), nodes.sliderNotice, el("div", { class: "filter" }, scenario), nodes.sliders),
  );
  clear(document.getElementById("rechner")).append(
    el("div", { class: "rechner-leiste" }, nodes.status, nodes.progress),
    nodes.startBox,
    nodes.selfTest,
    raster,
    nodes.strip,
  );
  buildFigure(figureHost);
  watchView(figureHost, raster);
  render();
  if (wanted) showSlider(wanted);
  // Eine neue Adresse (anderer Link auf dieselbe Seite) setzt Szenario und Regler neu.
  addEventListener("hashchange", () => {
    readAddress();
    scenario.querySelector(`input[value="${state.scenario}"]`).checked = true;
    nodes.showChangedSliders();
    for (const update of rows.values()) update();
    changedValues();
    render();
  });
}

build().catch((error) => {
  console.error(error);
  document.getElementById("rechner").append(el("p", { class: "meldung" }, String(error.message)));
});

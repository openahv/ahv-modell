// Fächer der Monte-Carlo-Simulation (Entscheide L-4.1 bis L-4.6): abgestufte Flächen um die Linie eines
// Szenarios, dazu, wann das Geld im Fonds aufgebraucht ist, und Wahrscheinlichkeiten. Alle gelten nur unter den Annahmen des Modells.
// Hier wird nichts gerechnet ausser der Auswahl der Perzentile aus dem Export (laeufe.stochastic); den
// Fächer einer eigenen Einstellung rechnet das Modell selbst im Browser (web_stochastic), Schritt für Schritt.

import { el, laeufe, root, t, texts } from "./kern.js";
import { formatNumber, formatTenths } from "./format.js";

// Schalter für alle Abbildungen der Seite; vorgegeben aus. Er hängt nicht an der Adresse.
const state = { on: false, own: null, ownKey: null };
const listeners = new Set();

const data = () => laeufe.stochastic;
export const fanOn = () => state.on;

// Ob es zu einer Grösse einen Fächer gibt (dann gibt es den Schalter).
export const hasFan = (column) => Boolean(data()?.scenarios?.base?.fan?.[column]);

// Der Link auf die Methode (Entscheid L-4.1), neben jeder Wahrscheinlichkeit.
export const methodLink = () => el("a", { class: "entscheid", href: `${root}entscheide/L-4-stochastische-projektion.html#l-4-1` }, t("faecher.methode"));

// Das Kästchen «Unsicherheit (Monte-Carlo)»; refresh zeichnet die Abbildung neu.
export function fanToggle(refresh) {
  const box = el("input", { type: "checkbox", checked: state.on });
  box.addEventListener("change", () => {
    state.on = box.checked;
    for (const listener of listeners) listener();
  });
  listeners.add(() => {
    box.checked = state.on;
    refresh();
  });
  const node = el("label", { class: "haken" }, box, el("span", {}, t("faecher.zeigen")));
  return {
    node,
    show(visible) {
      node.hidden = !visible;
      box.checked = state.on;
    },
  };
}

// Die drei Flächen: 90, 80 und 50 Prozent der Läufe (Perzentile 5–95, 10–90, 25–75).
const LEVELS = [
  [90, 5, 95],
  [80, 10, 90],
  [50, 25, 75],
];

function bands(fan) {
  const percentiles = data().percentiles;
  return LEVELS.map(([level, low, high]) => ({ level, lo: fan[percentiles.indexOf(low)], hi: fan[percentiles.indexOf(high)] }));
}

// Die Reihe mit dem Fächer eines Szenarios (base, low, high), wenn der Schalter an ist; sonst unverändert.
export function withFan(series, column, scenario, cls = "referenz") {
  const fan = data()?.scenarios?.[scenario]?.fan?.[column];
  if (!state.on || !fan) return series;
  return { ...series, fan: bands(fan), fanCls: cls };
}

// Die Reihe der eigenen Einstellung mit ihrem eigenen Fächer, wenn er für genau diese Einstellung gerechnet ist.
export function withOwnFan(series, column, key) {
  const fan = state.ownKey === key ? state.own?.fan?.[column] : null;
  if (!state.on || !fan) return series;
  return { ...series, fan: bands(fan), fanCls: "eigen" };
}

const percent = (share) => `${formatNumber(share * 100, 0)} %`;

// Kennzahlen unter der Abbildung: wann das Geld im Fonds aufgebraucht ist, und zwei Wahrscheinlichkeiten, je mit dem Zusatz.
export function fanFacts(scenario, own = null) {
  const entry = own ?? data()?.scenarios?.[scenario];
  if (!state.on || !entry) return [];
  const years = laeufe.model.years;
  const last = laeufe.model.last_year;
  const { percentiles, never, by_year: byYear } = entry.empty;
  const usedUpBy = (year) => byYear.slice(0, years.indexOf(year) + 1).reduce((sum, share) => sum + share, 0);
  const known = (percentile) => percentiles[percentile] !== null && percentiles[percentile] !== undefined;
  // In Häufigkeiten: 1 von 10, die Hälfte und 9 von 10 Läufen; fehlt ein Jahr, reicht das Geld in mehr Läufen.
  const empty = !known("10")
    ? t("faecher.leer_kaum", { jahr: last })
    : known("50")
      ? t("faecher.leer", { median: percentiles["50"], von: percentiles["10"] })
      : t("faecher.leer_selten", { von: percentiles["10"], jahr: last });
  const lines = [
    [empty, known("90") ? t("faecher.leer_meist", { bis: percentiles["90"] }) : "", never > 0 ? t("faecher.nie", { anteil: formatTenths(never, texts), jahr: last }) : ""].filter(Boolean).join(" "),
    t("faecher.unter50", { jahr: 2040, anteil: formatTenths(entry.below["50"][years.indexOf(2040)], texts) }),
    t("faecher.aufgebraucht_bis", { jahr: 2050, anteil: formatTenths(usedUpBy(2050), texts) }),
  ];
  const label = own ? t("faecher.titel_eigen", { laeufe: own.runs }) : t("faecher.titel", { laeufe: entry.runs, szenario: t(`lauf.${scenario}`) });
  return [
    el(
      "div",
      { class: "faecher-kennzahlen" },
      el("p", { class: "klein" }, el("strong", {}, label)),
      el("ul", {}, lines.map((line) => el("li", {}, line, " ", el("span", { class: "faecher-zusatz" }, `(${t("faecher.unter_annahmen")}, `, methodLink(), ")")))),
    ),
  ];
}

// Der Hinweis unter der Grafik; leer, wenn der Fächer nicht gezeichnet wird.
export function fanNote(column) {
  if (!state.on || !hasFan(column)) return "";
  const { year, share } = data().rest;
  return `${t("faecher.hinweis", { laeufe: data().runs })} ${t("faecher.hinweis_grenzen", { anteil: percent(share), jahr: year })}`;
}

// Knopf «Fächer für meine Einstellung rechnen» mit Fortschritt und Abbruch. engine(): der Rechenkern,
// request(): { based_on, values } der Einstellung, key(): ein Schlüssel der Einstellung, done(): neu zeichnen.
export function ownFanControl(engine, request, key, done) {
  const runs = data()?.browser_runs ?? 200;
  const STEP = 5;
  const ENOUGH = 50; // darunter wäre jede Wahrscheinlichkeit eine Zufallszahl
  let cancelled = false;
  const status = el("span", { class: "klein faecher-status", "aria-live": "polite" });
  const stop = el("button", { type: "button", class: "link-knopf", hidden: true }, t("faecher.eigen_abbrechen"));
  const go = el("button", { type: "button", class: "knopf" }, t("faecher.eigen_knopf"));
  const node = el("div", { class: "faecher-eigen" }, go, " ", stop, " ", status, el("p", { class: "klein" }, t("faecher.eigen_hinweis", { laeufe: runs })));
  stop.addEventListener("click", () => {
    cancelled = true;
  });
  go.addEventListener("click", async () => {
    const wanted = key();
    cancelled = false;
    go.disabled = true;
    stop.hidden = false;
    status.textContent = t("faecher.eigen_laeuft", { fertig: 0, alle: runs });
    try {
      const started = await engine().faecher("start", { ...request(), model: data().model, runs });
      if (!started.ok) throw new Error(started.message ?? t("faecher.eigen_ungueltig"));
      let doneRuns = 0;
      while (doneRuns < runs && !cancelled) {
        const step = await engine().faecher("schritt", { count: STEP });
        if (!step.ok) throw new Error(step.message);
        doneRuns = step.result;
        status.textContent = t("faecher.eigen_laeuft", { fertig: doneRuns, alle: runs });
      }
      const result = await engine().faecher("ergebnis");
      if (!result.ok) throw new Error(result.message);
      const enough = result.result.runs >= ENOUGH;
      if (enough) {
        state.own = result.result;
        state.ownKey = wanted;
        state.on = true;
      }
      const words = { laeufe: result.result.runs, mindestens: ENOUGH };
      status.textContent = !enough ? t("faecher.eigen_zu_wenig", words) : cancelled ? t("faecher.eigen_abgebrochen", words) : t("faecher.eigen_fertig", words);
    } catch (error) {
      status.textContent = t("faecher.eigen_fehler", { meldung: String(error.message ?? error) });
    }
    go.disabled = false;
    stop.hidden = true;
    for (const listener of listeners) listener();
    done();
  });
  return {
    node,
    // Den Knopf zeigen, wenn es eine eigene Einstellung gibt; ein Fächer gilt nur für die Einstellung, für die er gerechnet ist.
    show(visible) {
      node.hidden = !visible;
      if (state.ownKey !== key()) status.textContent = "";
    },
    own: () => (state.ownKey === key() ? state.own : null),
  };
}

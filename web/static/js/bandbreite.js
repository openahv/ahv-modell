// Bandbreite früherer Prognosen (Entscheid V-5.1): ein heller Schatten um eine Linie des Modells.
// Hier wird nichts gerechnet ausser der Breite des Schattens je Jahr aus den Zahlen des Exports
// (laeufe.bandwidth): Anteil des Werts, Anteil der Ausgaben oder Prozentpunkte, je nach Grösse.

import { el, laeufe, t } from "./kern.js";

// Schalter für alle Abbildungen der Seite; vorgegeben an. Er hängt nicht an der Adresse.
const state = { on: true };
const listeners = new Set();

export const bandOn = () => state.on;

// Ob es zu einer Grösse eine Bandbreite gibt (dann gibt es den Schalter).
export const hasBand = (column) => column in laeufe.bandwidth.quantities;

// Das Kästchen «Bandbreite früherer Prognosen zeigen»; refresh zeichnet die Abbildung neu.
export function bandToggle(refresh) {
  const box = el("input", { type: "checkbox", checked: state.on });
  box.addEventListener("change", () => {
    state.on = box.checked;
    for (const listener of listeners) listener();
  });
  listeners.add(() => {
    box.checked = state.on;
    refresh();
  });
  const node = el("label", { class: "haken" }, box, el("span", {}, t("grafik.band_zeigen")));
  return {
    node,
    show(visible) {
      node.hidden = !visible;
      box.checked = state.on;
    },
  };
}

// Halbe Breite des Schattens je Jahr, in der Reihenfolge der Werte einer Reihe (erstes Jahr: first);
// null, wo es kein Band gibt (Basisjahr und Jahre nach dem längsten Horizont mit Erfahrung).
// expenditure: die Ausgaben desselben Laufs in derselben Preisbasis, für Grössen im Anteil der Ausgaben.
export function halfWidths(column, values, first, expenditure) {
  const band = laeufe.bandwidth;
  const entry = band.quantities[column];
  if (!state.on || !entry) return null;
  return values.map((value, place) => {
    const horizon = first + place - band.base_year;
    if (horizon < 1 || horizon > band.last_horizon || value === null) return null;
    const half = entry.half[horizon - 1];
    if (entry.kind === "points") return half;
    if (entry.kind === "of_value") return half * Math.abs(value);
    const spend = expenditure?.[place];
    return spend === null || spend === undefined ? null : half * Math.abs(spend);
  });
}

// Die Ausgaben desselben Laufs zur Preisbasis einer Grösse.
export const expenditureOf = (yearly, column) => yearly[column.endsWith("_2025_prices") ? "expenditure_2025_prices" : "expenditure"];

// Der Hinweis unter der Grafik: was der Schatten ist und was nicht; leer, wenn er nicht gezeichnet wird.
export function bandNote(column) {
  const band = laeufe.bandwidth;
  if (!state.on || !hasBand(column)) return "";
  return t("grafik.band_hinweis", { bis: band.base_year + band.last_horizon, jahre: band.last_horizon });
}

// Die Reihe mit dem Schatten, wenn die Grösse eine Bandbreite hat und der Schalter an ist; sonst unverändert.
// yearly: die Jahreswerte des Laufs der Reihe (für die Ausgaben); bandCls: Farbe des Schattens.
export function withBand(series, column, yearly, bandCls = "referenz") {
  const half = halfWidths(column, series.values, series.first, expenditureOf(yearly, column));
  return half ? { ...series, half, halfPoints: laeufe.bandwidth.quantities[column].kind === "points", bandCls } : series;
}

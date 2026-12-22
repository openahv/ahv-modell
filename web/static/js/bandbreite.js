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
  return [t("grafik.band_hinweis", { bis: band.base_year + band.last_horizon, jahre: band.last_horizon }), directionNote(column)].filter(Boolean).join(" ");
}

// Der Schatten reicht gleich weit nach oben und unten. Lagen die früheren Prognosen ab dem vierten Jahr fast alle zu
// tief, sagt ein Satz das dazu (Entscheid V-5.1); gezählt hat das Modell (too_low je Horizont).
const FROM_HORIZON = 4;
function directionNote(column) {
  const entry = laeufe.bandwidth.quantities[column];
  const sum = (list) => list.slice(FROM_HORIZON - 1).reduce((total, value) => total + value, 0);
  const all = sum(entry.pairs);
  const low = sum(entry.too_low);
  return all > 0 && low / all >= 0.9 ? t("grafik.band_zu_tief", { zahl: low, alle: all, ab: FROM_HORIZON }) : "";
}

// Die Reihe mit dem Schatten, wenn die Grösse eine Bandbreite hat und der Schalter an ist; sonst unverändert.
// yearly: die Jahreswerte des Laufs der Reihe (für die Ausgaben); bandCls: Farbe des Schattens.
export function withBand(series, column, yearly, bandCls = "referenz") {
  const half = halfWidths(column, series.values, series.first, expenditureOf(yearly, column));
  return half ? { ...series, half, halfPoints: laeufe.bandwidth.quantities[column].kind === "points", bandCls } : series;
}

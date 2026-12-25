// Welche Zahlen gelten? Zu jeder Fassung liegt je Stand des Modells ein Ergebnis: das von der Freigabe, es bleibt für immer, und die späteren.

import { files } from "../plattform/index.js";
import { isClose } from "./eichung.js";

/**
 * Das Modell, das diese Seite gerade zeigt, Form Model. Grafiken und Vorträge zeigen auch Reihen unserer Faktengrafiken. Ihr Prüfwert ändert sich darum mit dem
 * Modell und mit jeder Zahl dieser Reihen (write_model in web/plattform.py). Für einen Vorschlag zählt nur das Modell.
 * @param {"proposal" | "chart" | "deck"} [kind]
 */
export async function siteModel(kind = "proposal") {
  const name = kind === "proposal" ? "daten/plattform/modell.json" : "daten/plattform/modell-grafiken.json";
  const model = await files.json(name);
  if (model === null) throw new Error(`${name} fehlt`);
  return model;
}

/** SQL: Ist die Zeile `r` aus edition_result mit dem Stand von heute gerechnet? `d` ist das Dokument. Dazu gehören die zwei Werte aus todaysFingerprints(). */
export const IS_TODAY = "r.model_fingerprint = CASE d.kind WHEN 'proposal' THEN ? ELSE ? END";
export const todaysFingerprints = async () => (await Promise.all([siteModel(), siteModel("chart")])).map(({ fingerprint }) => fingerprint);

/** SQL: die Zeile aus edition_result, mit der die Fassung `e` erschienen ist. Eine Berichtigung behält den Tag, an dem zuerst gerechnet wurde. */
export const FIRST = "r.computed_at <= e.published_at ORDER BY r.computed_at DESC, r.rowid DESC LIMIT 1";

// Bei Grafiken nennt «sources» auch den Stand des Modells, «as_of» den Tag des Abrufs, und in «guide» und «breaks» stehen Sätze neben den Zahlen. Das alles
// ändert sich, ohne dass eine Zahl anders ist. Was zählt, steht auch in web/fakten/fakten_pruefwert.py.
const LEFT_OUT = new Set(["model", "computed_at", "sources", "as_of", "guide", "breaks"]);

/** Stehen in zwei Ergebnissen dieselben Zahlen? Das Modell, die Quellenangabe und der Tag dürfen sich unterscheiden. */
export function sameNumbers(one, other) {
  if (typeof one === "number" && typeof other === "number") return isClose(one, other);
  if (one === null || other === null || typeof one !== "object" || typeof other !== "object") return one === other;
  const names = new Set([...Object.keys(one), ...Object.keys(other)].filter((name) => !LEFT_OUT.has(name)));
  return [...names].every((name) => name in one && name in other && sameNumbers(one[name], other[name]));
}

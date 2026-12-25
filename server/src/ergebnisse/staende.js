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

/**
 * Beide Prüfwerte von heute: jener für Vorschläge und jener für Grafiken und Vorträge. Fragt eine Abfrage nach allen Arten, steht darin
 * «CASE d.kind WHEN 'proposal' THEN ? ELSE ? END», und die zwei gehören in dieser Reihenfolge dazu.
 */
export const todaysFingerprints = async () => (await Promise.all([siteModel(), siteModel("chart")])).map(({ fingerprint }) => fingerprint);

/** SQL: die Zeile aus edition_result, mit der die Fassung `e` erschienen ist. Eine Berichtigung behält den Tag, an dem zuerst gerechnet wurde. */
export const FIRST = "r.computed_at <= e.published_at ORDER BY r.computed_at DESC, r.rowid DESC LIMIT 1";

// Bei Grafiken nennt «sources» auch den Stand des Modells und «as_of» den Tag des Abrufs. Beides ändert sich, ohne dass eine Zahl anders ist. Neben einem
// Richtwert und einem Sprung stehen Worte, die ebenso wenig zählen. Was zählt, steht auch in web/fakten/fakten_pruefwert.py.
const LEFT_OUT = new Set(["model", "computed_at", "sources", "as_of"]);
const WORDS_IN = { guide: "text", breaks: "short" };

/** Stehen in zwei Ergebnissen dieselben Zahlen? Das Modell, die Quellenangabe und der Tag dürfen sich unterscheiden. */
export function sameNumbers(one, other, words = "") {
  if (typeof one === "number" && typeof other === "number") return isClose(one, other);
  if (one === null || other === null || typeof one !== "object" || typeof other !== "object") return one === other;
  const names = new Set([...Object.keys(one), ...Object.keys(other)].filter((name) => !LEFT_OUT.has(name) && name !== words));
  return [...names].every((name) => name in one && name in other && sameNumbers(one[name], other[name], WORDS_IN[name] ?? words));
}

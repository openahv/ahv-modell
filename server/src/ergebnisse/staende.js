// Welche Zahlen gelten? Zu jeder Fassung liegt je Stand des Modells ein Ergebnis: das von der Freigabe, es bleibt für immer, und die späteren.

import { files } from "../plattform/index.js";
import { isClose } from "./eichung.js";

/** Das Modell, das diese Seite gerade zeigt, Form Model. */
export async function siteModel() {
  const model = await files.json("daten/plattform/modell.json");
  if (model === null) throw new Error("daten/plattform/modell.json fehlt");
  return model;
}

/** SQL: die Zeile aus edition_result, mit der die Fassung `e` erschienen ist. Eine Berichtigung behält den Tag, an dem zuerst gerechnet wurde. */
export const FIRST = "r.computed_at <= e.published_at ORDER BY r.computed_at DESC, r.rowid DESC LIMIT 1";

// Bei Grafiken nennt «sources» auch den Stand des Modells und «as_of» den Tag des Abrufs. Beides ändert sich, ohne dass eine Zahl anders ist
const LEFT_OUT = new Set(["model", "computed_at", "sources", "as_of"]);

/** Stehen in zwei Ergebnissen dieselben Zahlen? Das Modell, die Quellenangabe und der Tag dürfen sich unterscheiden. */
export function sameNumbers(one, other) {
  if (typeof one === "number" && typeof other === "number") return isClose(one, other);
  if (one === null || other === null || typeof one !== "object" || typeof other !== "object") return one === other;
  const names = new Set([...Object.keys(one), ...Object.keys(other)].filter((name) => !LEFT_OUT.has(name)));
  return [...names].every((name) => name in one && name in other && sameNumbers(one[name], other[name]));
}

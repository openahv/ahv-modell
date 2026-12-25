// Welches Modell zeigt diese Seite gerade? Steht in jeder Notiz, jedem Entwurf und jedem Ergebnis. Der Bau schreibt es nach daten/plattform/modell.json.
// Der Commit ist zum Anzeigen und wechselt mit jedem Bau. Ob zwei Zahlen vom selben Modell kommen, sagt nur «fingerprint».

import { loadData } from "./daten.js";

/**
 * @param {"proposal" | "chart" | "deck"} [kind] Grafiken und Vorträge hängen auch an den Reihen der Faktengrafiken. Ihr «fingerprint» ändert sich mit dem Modell
 *   und mit jeder Zahl dieser Reihen (daten/plattform/modell-grafiken.json)
 * @returns {Promise<{ version: string, commit: string, fingerprint: string, data_as_of: string }>} Form Model der Schnittstelle. Ohne Netz wirft es ApiError «offline»
 */
export const currentModel = (kind = "proposal") => loadData(kind === "proposal" ? "plattform/modell" : "plattform/modell-grafiken");

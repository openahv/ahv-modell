// Welches Modell zeigt diese Seite gerade? Steht in jeder Notiz, jedem Entwurf und jedem Ergebnis. Der Bau schreibt es nach daten/plattform/modell.json.

import { loadData } from "./daten.js";

/** @returns {Promise<{ version: string, commit: string, data_as_of: string }>} Form Model der Schnittstelle. Ohne Netz wirft es ApiError «offline» */
export const currentModel = () => loadData("plattform/modell");

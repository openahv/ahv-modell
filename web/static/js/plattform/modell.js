// Welches Modell zeigt diese Seite gerade? Steht in jeder Notiz, jedem Entwurf und jedem Ergebnis. Der Bau schreibt es nach daten/plattform/modell.json.

import { ApiError } from "./api.js";

let loading = null;

async function load() {
  const response = await fetch(`${document.body.dataset.root ?? "/"}daten/plattform/modell.json`).catch(() => null);
  if (!response?.ok) throw new ApiError("offline");
  return response.json();
}

/** @returns {Promise<{ version: string, commit: string, data_as_of: string }>} Form Model der Schnittstelle. Ohne Netz wirft es ApiError «offline» */
export function currentModel() {
  if (loading === null) {
    loading = load();
    loading.catch(() => {
      loading = null; // beim nächsten Mal nochmals versuchen
    });
  }
  return loading;
}

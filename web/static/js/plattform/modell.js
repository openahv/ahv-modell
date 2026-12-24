// Welches Modell zeigt diese Seite gerade? Steht in jeder Notiz, jedem Entwurf und jedem Ergebnis. Der Bau schreibt es nach daten/plattform/modell.json.

let loading = null;

/** @returns {Promise<{ version: string, commit: string, data_as_of: string }>} Form Model der Schnittstelle */
export function currentModel() {
  loading ??= fetch(`${document.body.dataset.root ?? "/"}daten/plattform/modell.json`).then((response) => {
    if (!response.ok) throw new Error(`modell.json: ${response.status}`);
    return response.json();
  });
  return loading;
}

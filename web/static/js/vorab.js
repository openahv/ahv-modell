// Vorgerechnete Ergebnisse: Für die Beispiele, die unsicheren Annahmen und die Links aus web/links.yaml hat der Bau der Seite das Ergebnis
// schon gerechnet, mit demselben Modell. So steht es da, bevor der Browser das Modell geladen hat.

import { readSettings } from "./einstellung.js";

// listed: [{ address, file }] aus daten/regler.json. idOf(scenario, values): derselbe Text für dieselbe Einstellung. load(file): der Inhalt
// von daten/<file>.json. Gibt eine Funktion zurück: das Ergebnis zu einer Einstellung, oder null, wenn der Bau sie nicht gerechnet hat.
export function createPrepared({ annahmen, scenarios, listed, idOf, load }) {
  const files = new Map();
  for (const { address, file } of listed) {
    const { scenario, values } = readSettings(annahmen, scenarios, `#${address}`);
    files.set(idOf(scenario, values), file);
  }
  return async (scenario, values) => {
    const file = files.get(idOf(scenario, values));
    const result = file ? await load(file).catch(() => null) : null;
    // Der Link kann dieselbe Einstellung anders schreiben. Das Ergebnis trägt sie so, wie sie hier gefragt ist.
    return result && { ...result, based_on: scenario, values: structuredClone(values) };
  };
}

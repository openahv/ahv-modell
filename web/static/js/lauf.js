// Welche Antwort des Modells darf auf den Bildschirm? Nur jene zur Einstellung, die gerade dasteht. Ein Lauf, der schon rechnet, lässt
// sich nicht abbrechen: Wer inzwischen etwas geändert hat, sähe sonst das Ergebnis der alten Einstellung als fertiges Ergebnis der neuen.
// Diese Datei kennt keinen Bildschirm, darum lässt sie sich mit node prüfen (tests/test_web_lauf.py).

// core(): der Rechenkern. now(): was gerade eingestellt ist, { scenario, values, need } (need: Start- und Zieljahr des
// Finanzierungsbedarfs). idOf(scenario, values): derselbe Text für dieselbe Einstellung.
export function createRuns({ core, now, idOf }) {
  let count = 0; // Läufe und Rückkehr zum Szenario, der Reihe nach
  let gesture = null; // das Kennzeichen der Bewegung, in der ein Regler gerade steckt
  let valid = { count: 0, scenario: "base", values: {}, result: null, need: null };

  function setting() {
    const { scenario, values, need } = now();
    return { scenario, values: { ...values }, need, id: idOf(scenario, values) };
  }
  // Ein Lauf von vorher, der erst jetzt fertig wird, verdrängt keinen neueren.
  function keep(next) {
    if (next.count > valid.count) valid = next;
  }

  return {
    // Ein Regler bewegt sich, und er steht wieder still.
    move() {
      gesture ??= {};
    },
    rest() {
      gesture = null;
    },
    moving: () => gesture !== null,

    // Die letzte Einstellung, mit der das Modell rechnen konnte, mit ihrem eigenen Ergebnis. Bricht ein Lauf ab, gilt sie wieder
    // (Entscheid Q-2.11).
    lastValid: () => valid,

    // Keine Einstellung mehr: Die Zahlen des Szenarios sind schon da.
    clear() {
      count += 1;
      keep({ count, scenario: now().scenario, values: {}, result: null, need: null });
    },

    // Ein Lauf in der Bewegung. Seine Antwort gilt, solange es dieselbe Bewegung ist, auch wenn der Regler schon ein Stück weiter
    // steht: Sonst stünde die Grafik beim Ziehen still. Danach gilt sie nur noch, wenn der Regler genau dort liegen blieb. Kann das Modell
    // nicht rechnen, bleibt die letzte Grafik; was nicht geht, sagt der volle Lauf beim Loslassen.
    async live() {
      const asked = setting();
      const mine = gesture;
      const answer = await core().rechnen(asked.scenario, asked.values, false);
      if (answer.superseded || !answer.ok) return null;
      const following = mine !== null && mine === gesture;
      return following || asked.id === setting().id ? { ...answer, id: asked.id } : null;
    },

    // Der volle Lauf, mit Finanzierungsbedarf. Gibt null, wenn inzwischen etwas anderes dasteht: Dann folgt dessen eigener Lauf, und bis
    // dahin gibt es kein fertiges Ergebnis.
    async full() {
      count += 1;
      const mine = count;
      const asked = setting();
      const answer = await core().rechnen(asked.scenario, asked.values, asked.need);
      if (answer.superseded) return null;
      if (answer.ok) {
        const result = Object.keys(asked.values).length ? answer.result : null;
        keep({ count: mine, scenario: asked.scenario, values: asked.values, result, need: answer.result.financing_need });
      }
      const still = setting();
      return asked.id === still.id && JSON.stringify(asked.need) === JSON.stringify(still.need) ? { ...answer, id: asked.id } : null;
    },
  };
}

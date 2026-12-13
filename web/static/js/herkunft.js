// Herkunft der Jahre einer Abbildung (Entscheide L-1.5 und Q-2.6): Bis zum Basisjahr sind die Werte
// beobachtet; danach rechnet das Modell, zuerst mit den Annahmen von BFS und BSV, nach dem ersten
// amtlichen Horizont (BSV, Wirtschaft) mit amtlicher Bevölkerung und eigener Wirtschaft, nach dem
// letzten (BFS, Bevölkerung) nur noch mit eigenen Annahmen: fortgeschrieben, keine Prognose.
// Reine Funktionen ohne Abhängigkeit; ein Test führt sie in Node aus. Die Jahre kommen aus dem Export
// (laeufe.model: base_year, horizons, continuation), keines steht hier.

// Die vier Herkünfte der Jahre, in der Reihenfolge der Zeit.
export const KINDS = ["beobachtet", "amtlich", "gemischt", "fortgeschrieben"];

// Erstes Jahr jeder Herkunft. horizons: die amtlichen Horizonte nach dem Basisjahr (BSV 2040, BFS 2055).
export function originStarts(model) {
  const first = Math.min(...model.horizons);
  const last = Math.max(...model.horizons);
  return { beobachtet: -Infinity, amtlich: model.base_year + 1, gemischt: first + 1, fortgeschrieben: last + 1 };
}

// Erstes und letztes Jahr einer Herkunft, wie sie festgelegt ist, unabhängig vom gezeigten Zeitraum
// (für die Beschriftung: «2041 bis 2055», «ab 2056»).
export function zoneYears(model, kind) {
  const starts = originStarts(model);
  const next = KINDS[KINDS.indexOf(kind) + 1];
  return { von: starts[kind], bis: next ? starts[next] - 1 : model.last_year };
}

// Herkunft eines Jahres.
export function originOf(model, year) {
  const starts = originStarts(model);
  return KINDS.reduce((kind, next) => (year >= starts[next] ? next : kind), KINDS[0]);
}

// Zonen eines Zeitraums: je Herkunft das erste und das letzte Jahr im Zeitraum, ohne leere. Beginnt der
// Zeitraum im Basisjahr, zählt es zur ersten Zone der Rechnung: Die Linien beginnen dort mit dem Lauf.
export function yearZones(model, from, to) {
  const zones = [];
  for (let year = from; year <= to; year += 1) {
    const seen = originOf(model, year);
    const kind = seen === "beobachtet" && from >= model.base_year ? "amtlich" : seen;
    const last = zones[zones.length - 1];
    if (last && last.kind === kind) last.to = year;
    else zones.push({ kind, from: year, to: year });
  }
  return zones;
}

// Die Zone, in der ein Jahr liegt (für den Hinweis beim Zeiger der Grafik); null ausserhalb.
export function zoneOf(zones, year) {
  return zones.find((zone) => year >= zone.from && year <= zone.to) ?? null;
}

// Gruppen der Infobox «Womit das Modell weiterrechnet», die ein Zeitraum bis «to» braucht: jene, deren
// erstes Jahr nach dem Horizont im Zeitraum liegt. Leer, wenn der Zeitraum vor dem ersten Horizont endet.
export function continuationGroups(model, to) {
  return model.continuation.groups.filter((group) => group.from <= to);
}

// Ein Wert je Szenario, wenn sie sich unterscheiden, sonst einer: [[Szenario, Wert], …] in der
// Reihenfolge der Szenarien. values: { base, low, high } (fehlt ein Szenario, gilt der Wert von base).
export function scenarioValues(values, scenarios) {
  const each = scenarios.map((scenario) => [scenario, values[scenario] ?? values[scenarios[0]]]);
  return each.every(([, value]) => value === each[0][1]) ? [[null, each[0][1]]] : each;
}

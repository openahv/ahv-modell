// Welcher Satz über zwei Folien der Seite «Vorstellen» steht: beim Vergleich der Varianten und bei «Wie lange das Geld reicht». Beide nennen
// dasselbe Jahr, das Ende des gewählten Zeitraums. Diese Datei wählt nur den Schlüssel des Textkatalogs; sie kennt keine Seite und lässt
// sich darum mit node prüfen (tests/test_web_details.py).

// all: Zahl der Varianten; good: wie viele davon bis zum Ende des Zeitraums reichen.
export function compareKey(all, good) {
  if (good === all) return all === 2 ? "vortrag.beide_halten" : "vortrag.alle_halten";
  if (good === 0) return all === 2 ? "vortrag.keine_von_beiden" : "vortrag.keine_haelt";
  return good === 1 ? "vortrag.eine_haelt" : "vortrag.einige_halten";
}

// Wer bis zum Ende des Zeitraums reicht: «mit «Name»», «mit beiden Varianten», «mit allen drei Varianten», «mit zwei Varianten».
export function whoKey(all, good) {
  if (good === 1) return "vortrag.wer_eine";
  if (good < all) return "vortrag.wer_einige";
  return all === 2 ? "vortrag.wer_beide" : "vortrag.wer_alle";
}

// plain: { empty, gone } des Wegs ohne Änderung (fundYears); longest: { empty } der Variante, die am längsten reicht; until: Ende des Zeitraums.
export function reachKey({ good, plain, longest, until }) {
  if (!good) return longest.empty === null ? "vortrag.titel_nie_ganz" : "vortrag.reichweite_laengste";
  if (plain.gone === null || plain.gone > until) return "vortrag.reichweite_auch_ohne";
  return plain.empty !== null && plain.empty <= until ? "vortrag.reichweite_halten" : "vortrag.reichweite_halten_ab";
}

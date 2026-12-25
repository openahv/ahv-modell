// Zahlen als Text, in der Schreibweise des Projekts: 1’234,5 und ein echtes Minuszeichen.
// Dieselben Regeln wie in web/build.py (format_number, UNIT_FORMATS); ein Test vergleicht beide.
// Hier wird nichts gerechnet ausser der Anzeigeeinheit (Mio. Franken als Mrd., Personen als Mio.).

export const THOUSANDS = "’";
export const MINUS = "−";
export const NBSP = " ";

// Einheit einer Grösse -> [Faktor für die Anzeige, Nachkommastellen]
export const UNIT_FORMATS = {
  percent_of_expenditure: [1, 1],
  chf_million: [1e-3, 1],
  chf_million_2025_prices: [1e-3, 1],
  persons: [1e-6, 2],
  per_100: [1, 1],
  persons_per_pension: [1, 2],
  percentage_points: [1, 2],
  chf_per_month: [1, 0],
};

export function formatNumber(value, decimals = 0) {
  const fixed = Math.abs(value).toFixed(decimals);
  const [whole, fraction] = fixed.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, THOUSANDS);
  const text = fraction ? `${grouped},${fraction}` : grouped;
  return value < 0 && Number(fixed) !== 0 ? MINUS + text : text;
}

export function formatSigned(value, decimals = 0) {
  const text = formatNumber(value, decimals);
  return value > 0 && Number(Math.abs(value).toFixed(decimals)) !== 0 ? `+${text}` : text;
}

// Wert einer Grösse mit Einheit, z. B. «35,8 %». «texts» ist der Textkatalog.
export function formatQuantity(value, unit, texts, signed = false) {
  if (value === null || value === undefined) return texts["zahl.kein_wert"];
  const [factor, decimals] = UNIT_FORMATS[unit];
  const number = (signed ? formatSigned : formatNumber)(value * factor, decimals);
  return texts[`einheit.${unit}`].replace("{zahl}", number);
}

// Ein Anteil der Läufe der Simulation in Zehnteln: «rund 7», «5 bis 6» (tenths in web/build.py). Ein einzelnes Prozent wäre
// genauer als die Rechnung (Entscheid L-4.5), erst recht bei den wenigen Läufen im Browser.
export function formatTenths(share, texts) {
  const exact = 10 * share;
  if (exact < 0.6) return texts["faecher.zehntel_wenig"];
  if (exact > 9.4) return texts["faecher.zehntel_fast"];
  const nearest = Math.floor(exact + 0.5);
  if (Math.abs(exact - nearest) <= 0.4) return texts["faecher.zehntel_rund"].replace("{zahl}", nearest);
  return texts["faecher.zehntel_zwischen"].replace("{von}", Math.floor(exact)).replace("{bis}", Math.floor(exact) + 1);
}

// Der freie Rand über und unter den Linien. Ist alles null, reicht die Achse bis 1 in der Anzeigeeinheit, also bis 1 Mrd. und
// nicht bis 1 Mio. Franken.
export function axisPad(min, max, unit) {
  return (max - min) * 0.04 || 1 / UNIT_FORMATS[unit][0];
}

// Die Zahlen neben den Strichen einer Achse, in der Anzeigeeinheit. Alle haben gleich viele Nachkommastellen, nämlich so
// viele, wie der genaueste Strich braucht. Sonst stünde bei 12,5 «13».
export function axisLabels(ticks, unit) {
  const [factor] = UNIT_FORMATS[unit];
  const shown = ticks.map((value) => Number((value * factor).toPrecision(12))); // ohne den Rest, den der Faktor lässt
  const decimals = Math.max(0, ...shown.map(decimalsOf));
  return shown.map((value) => formatNumber(value, decimals));
}

// Nachkommastellen, die eine Schrittweite braucht (0.0005 -> 4, 2.5e-7 -> 8).
export function decimalsOf(step) {
  const [digits, exponent = "0"] = step.toString().split("e-");
  return Number(exponent) + (digits.split(".")[1]?.length ?? 0);
}

// Eingabe lesen: «1,42», «1.42», «165’000», «−1». Gibt NaN zurück, wenn es keine Zahl ist.
export function parseNumber(text) {
  const cleaned = String(text)
    .trim()
    .replace(/[’'   ]/g, "")
    .replace(MINUS, "-")
    .replace(",", ".");
  return cleaned === "" || !/^-?\d*\.?\d+$/.test(cleaned) ? NaN : Number(cleaned);
}

// Das Jahr aus einem Feld, mit dem gerechnet wird: leer oder keine Zahl, dann bleibt das bisherige; ausserhalb des Bereichs das nächste mögliche.
export function yearToUse(text, from, to, current) {
  const wanted = String(text).trim() === "" ? NaN : Math.round(Number(text));
  return Number.isFinite(wanted) ? Math.min(to, Math.max(from, wanted)) : current;
}

// Der heutige Tag in der Schweiz, «2026-12-03». Die Weltzeit liegt eine oder zwei Stunden zurück: Kurz nach Mitternacht nennt sie noch gestern.
export function today(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  return ["year", "month", "day"].map((name) => parts.find((part) => part.type === name).value).join("-");
}

// Die Kennung für UTF-8 am Anfang einer CSV-Datei: Ohne sie zeigt Excel die Umlaute falsch.
export const CSV_MARK = "\ufeff";

// «2026-12-03» -> «03.12.2026»
export function formatDate(iso) {
  if (!iso) return "";
  const [year, month, day] = iso.split("-");
  return `${day}.${month}.${year}`;
}

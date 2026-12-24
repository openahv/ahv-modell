// Marken: So stehen Zahlen des Modells in den Stellen, die die KI bekommt, und in ihrer Antwort. Den Wert setzt am Ende immer die Seite ein (pruefer.js).
//
//   {fund_ratio@2040: 29,8 %}        eine Grösse in einem Jahr, mit dem heutigen Gesetz und dem Referenzszenario
//   {fund_ratio@2040|low: −6,8 %}    dieselbe in einem anderen Szenario oder mit einer Einstellung
//   {fund_used_up_first: 2045}       das Jahr eines Ereignisses
//
// Server, Prüfer und die nachgestellte KI der Vorschau benutzen alle diese Datei.

/** Eine Marke im Text: Name, Jahr, Szenario und, was die KI als Wert dazuschreibt. */
export const MARK = /\{([a-z0-9_]+)(?:@(\d{4}))?(?:\|([a-z0-9_-]+))?(?:\s*[:=]\s*([^{}]*))?\}/g;

/** Die Marke zu einer Zahl. origin ist ihre Herkunft, wie web/wissen/bauen.py sie schreibt: «q|fund_ratio|base|2040». */
export function markOf(label, origin) {
  const [kind, name, run, year] = origin.split("|");
  if (kind === "q") return `{${name}@${year}${run === "base" ? "" : `|${run}`}: ${label}}`;
  if (kind === "b") return `{${name}@${year}|${run}: ${label}}`;
  if (kind === "m") return `{${name}${run === "base" ? "" : `|${run}`}: ${label}}`;
  return label;
}

/** Der Text eines Stücks einer Stelle mit Marken statt Zahlen. marks: Zahl, Herkunft und Platz im Text. */
export function withMarks({ text, marks = [] }) {
  let out = "";
  let from = 0;
  for (const [label, origin, at] of marks) {
    if (at + label.length > text.length) break; // in einem gekürzten Text
    out += text.slice(from, at) + markOf(label, origin);
    from = at + label.length;
  }
  return out + text.slice(from);
}

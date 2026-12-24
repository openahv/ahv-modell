// Darf die KI diese Regler stellen? Einen Wert, den die Person nicht genannt hat, wählt sie nie.

const words = (list, flags = "iu") => new RegExp(`(?<![\\p{L}\\d])(?:${list})(?![\\p{L}\\d])`, flags);

const REMOVE = words(
  "weg|weglassen|abschaff\\p{L}*|streich\\p{L}*|gestrichen|ohne|kein\\p{L}*|null|aufheb\\p{L}*|ganz ab|abstell\\p{L}*|ausschalt\\p{L}*|supprim\\p{L}*|sans|senza|elimin\\p{L}*|abolish\\p{L}*|remove|without",
);
const ONE =
  /(?<!\p{L})(?:ein(?:en?|em)?|une?|un[oa]?|one|a)\s+(?:(?:ganz\p{L}*|volle\p{L}*)\s+)?(?:jahr|\p{L}*prozent|\p{L}*punkt|promille|an(?:née)?|point|pour ?cent|anno|punto|per cento|year|percent)/iu;

/**
 * Welche Werte eine Frage für einen Regler nennt: die Zahl selbst oder ein Mehr und Weniger gegenüber heute. Nennt sie keinen, ist die Menge leer.
 * @param {{ now: number, percent: boolean, off?: number, half?: boolean }} slider now: der Wert des heutigen Gesetzes oder des Referenzszenarios.
 *   off: was «abschaffen» heisst. half: Ein Prozentpunkt für beide Seiten zusammen ist für jede ein halber
 */
export function valuesAsked(slider, numbers, text) {
  const { now, percent, off = 0, half = false } = slider;
  const scale = percent ? 0.01 : 1;
  const steps = numbers.filter(({ kind }) => !["year", "day", "share"].includes(kind)).map(({ value, unit }) => ({ value, unit }));
  for (const { value } of numbers.filter(({ kind }) => kind === "share")) steps.push({ value, unit: "pp" }, { value, unit: "share" });
  if (ONE.test(text)) steps.push({ value: 1, unit: "" });
  const found = steps.flatMap(({ value, unit }) => [
    ...(unit === "share" ? [now * value] : [value * scale, now + value * scale, now - value * scale]),
    ...(half ? [now + (value * scale) / 2, now - (value * scale) / 2] : []),
    ...(unit === "%" ? [now * (1 + value / 100), now * (1 - value / 100), value / 100, now + value / 100, now - value / 100] : []),
    ...(percent ? [value] : []),
  ]);
  if (REMOVE.test(text)) found.push(off);
  return found;
}

// Ein Regler geht in Schritten, das Rentenalter zum Beispiel um drei Monate. Das Modell nimmt nichts dazwischen.
function isOnStep(value, { min, step }) {
  const count = (value - min) / step;
  return Math.abs(count - Math.round(count)) < 1e-6;
}

// «ab 2035» in der Frage gilt, auch wenn die KI das Jahr vergisst oder verwechselt.
const SINCE = /(?<!\p{L})(?:ab|dès|à partir de|dal|a partire dal|from|starting in)\s+(?:dem jahr\s+|l'an\s+)?(\d{4})(?!\d)/iu;

/**
 * Prüft eine Einstellung, die die KI vorschlägt. Jeder Wert und jedes Jahr muss aus der Frage kommen.
 * @returns {{ ok: true, scenario: string, values: object } | { ok: false, reason: string, slider?: string }}
 */
export function checkRun({ scenario = "base", values }, facts, numbers, text) {
  const entries = Object.entries(values ?? {});
  if (!["base", "low", "high"].includes(scenario) || !entries.length || entries.length > 6) return { ok: false, reason: "run" };
  const { sliders, years } = facts;
  const named = numbers.filter(({ kind }) => kind === "year").map(({ value }) => value);
  const checked = {};
  for (const [id, wanted] of entries) {
    const slider = Object.hasOwn(sliders, id) ? sliders[id] : null;
    if (!slider) return { ok: false, reason: "slider" };
    const { value, until = null } = wanted ?? {};
    const from = slider.from && SINCE.test(text) ? Number(SINCE.exec(text)[1]) : (wanted?.from ?? null);
    if (typeof value !== "number" || !Number.isFinite(value) || value < slider.min || value > slider.max)
      return { ok: false, reason: "range", slider: id };
    if (!isOnStep(value, slider)) return { ok: false, reason: "step", slider: id };
    if (!valuesAsked(slider, numbers, text).some((one) => Math.abs(one - value) <= 1e-6 * Math.max(1, Math.abs(value))))
      return { ok: false, reason: "value", slider: id };
    if (from !== null && (!slider.from || from < years.first || from > years.last)) return { ok: false, reason: "year", slider: id };
    if (until !== null && (!slider.until || until < years.first || until > years.last)) return { ok: false, reason: "year", slider: id };
    const year = from ?? until;
    // Ein Jahr steht in der Frage, oder es ist jenes, mit dem die Seite selbst beginnt.
    if (year !== null && !named.includes(year) && !(named.length === 0 && year === (from === null ? slider.until : years.start)))
      return { ok: false, reason: "year", slider: id };
    checked[id] = { value, ...(from === null ? {} : { from }), ...(until === null ? {} : { until }) };
  }
  // «Rentenalter 66» meint Frauen und Männer, ausser die Frage nennt nur eine Gruppe.
  const [men, women] = ["reference_age_men", "reference_age_women"];
  if (men in checked !== women in checked && !/(?<!\p{L})(?:frau|männer|mann|femme|homme|donn|uomin|women|men)/iu.test(text)) {
    checked[men] ??= { ...checked[women] };
    checked[women] ??= { ...checked[men] };
  }
  return { ok: true, scenario, values: checked };
}

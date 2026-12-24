// Darf die KI diese Regler stellen? Einen Wert, den die Person nicht genannt hat, wählt sie nie.

const words = (list, flags = "iu") => new RegExp(`(?<![\\p{L}\\d])(?:${list})(?![\\p{L}\\d])`, flags);

const REMOVE = words(
  "weg|weglassen|abschaff\\p{L}*|streich\\p{L}*|gestrichen|ohne|kein\\p{L}*|null|aufheb\\p{L}*|ganz ab|abstell\\p{L}*|ausschalt\\p{L}*|supprim\\p{L}*|sans|senza|elimin\\p{L}*|abolish\\p{L}*|remove|without",
);
const ONE =
  /(?<!\p{L})(?:ein(?:en?|em)?|une?|un[oa]?|one|a)\s+(?:(?:ganz\p{L}*|volle\p{L}*)\s+)?(?:jahr|\p{L}*prozent|\p{L}*punkt|promille|an(?:née)?|point|pour ?cent|anno|punto|per cento|year|percent)/iu;

// Was eine Zahl der Frage meint: den neuen Wert («auf 66»), ein Mehr («2 Prozent mehr») oder ein Weniger. Ist es nicht klar, gilt jede Lesart.
const MORE = "mehr|höher\\p{L}*|länger\\p{L}*|zusätzlich\\p{L}*|de plus|in più|more|higher|longer|extra";
const LESS = "weniger|tiefer\\p{L}*|kürzer\\p{L}*|de moins|in meno|less|lower|fewer|shorter";
const COMPARED = new RegExp(`^\\s+(?:(?:pro|im) jahr\\s+|\\p{L}*(?:steuer|beitr[aä]g\\p{L}*|wanderung)\\s+)?(?:(${MORE})|(${LESS}))(?!\\p{L})`, "iu");
const UP = words(`${MORE}|erhöh\\p{L}*|steig\\p{L}*|anheb\\p{L}*|hinauf|rauf|verlänger\\p{L}*|rais\\p{L}*|increas\\p{L}*`);
const DOWN = words(`${LESS}|senk\\p{L}*|sink\\p{L}*|reduzier\\p{L}*|kürz\\p{L}*|herunter|runter|reduc\\p{L}*|cut\\p{L}*`);
const ANY = ["to", "more", "less"];

// at: wo die Zahl beginnt. end: wo sie samt ihrer Einheit aufhört. isBare: Es steht keine Einheit dabei. isRate: Der Regler ist selbst ein Zuwachs. «Die Löhne
// steigen um 1 Prozent» nennt dann den neuen Wert
function readingsOf(text, { at, end, isBare = false, isRate }) {
  const line = text.slice(text.lastIndexOf("\n", at) + 1).split("\n", 1)[0];
  const before = text.slice(Math.max(0, at - 40), at);
  const [, more, less] = COMPARED.exec(text.slice(end)) ?? [];
  // «Bringt Rentenalter 67 mehr Geld?» meint 67, «30’000 mehr Zuwanderer» meint ein Mehr.
  if ((more || less) && !(isBare && /\p{Lu}\p{L}+ $/u.test(before))) return [more ? "more" : "less"];
  if (/(?<!\p{L})(?:an)?statt $/iu.test(before)) return [];
  if (/(?<!\p{L})auf $/iu.test(before)) return ["to"];
  if (isRate || !/(?<!\p{L})(?:um|by) $/iu.test(before)) return ANY;
  const [up, down] = [UP.test(line), DOWN.test(line)];
  return up === down ? ["more", "less"] : [up ? "more" : "less"];
}

/**
 * Welche Werte eine Frage für einen Regler nennt: die Zahl selbst oder ein Mehr und Weniger gegenüber heute. Nennt sie keinen, ist die Menge leer.
 * @param {{ now: number, min: number, percent: boolean, off?: number, half?: boolean }} slider now: der Wert des heutigen Gesetzes oder des Referenzszenarios.
 *   off: was «abschaffen» heisst. half: Ein Prozentpunkt für beide Seiten zusammen ist für jede ein halber
 */
export function valuesAsked(slider, numbers, text) {
  const { now, min, percent, off = 0, half = false } = slider;
  const isRate = min < 0;
  const scale = percent ? 0.01 : 1;
  const steps = numbers
    .filter(({ kind }) => !["year", "day"].includes(kind))
    .flatMap(({ value, unit, kind, at, end }) => {
      const [behind = ""] = COMPARED.test(text.slice(end)) ? [] : (/^\s*(?:%|\p{L}+)/u.exec(text.slice(end)) ?? []);
      const readings = readingsOf(text, { at, end: end + behind.length, isBare: !behind, isRate });
      // «ein halbes Prozent» ist ein halber Punkt, «die Hälfte» ein Teil von heute.
      return kind === "share"
        ? [
            { value, unit: "pp", readings },
            { value, unit: "share", readings },
          ]
        : [{ value, unit, readings }];
    });
  const one = ONE.exec(text);
  if (one) steps.push({ value: 1, unit: "", readings: readingsOf(text, { at: one.index, end: one.index + one[0].length, isRate }) });
  const found = steps.flatMap(({ value, unit, readings }) => {
    const plain = unit === "share" ? [now * value] : [value * scale, ...(half ? [(value * scale) / 2] : []), ...(unit === "%" ? [value / 100] : [])];
    const target = percent && unit !== "share" ? [...plain, value] : plain;
    const change = unit === "%" ? [...plain, (now * value) / 100] : plain;
    return readings.flatMap((reading) => (reading === "to" ? target : change.map((by) => (reading === "more" ? now + by : now - by))));
  });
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

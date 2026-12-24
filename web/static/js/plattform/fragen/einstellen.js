// Darf die KI diese Regler stellen? Einen Wert, den die Person nicht genannt hat, wählt sie nie. Und jede Zahl der Frage gehört zu dem Regler, bei dem sie steht.

import { clauseAt, sexIn } from "./stelle.js";

const words = (list, flags = "iu") => new RegExp(`(?<![\\p{L}\\d])(?:${list})(?![\\p{L}\\d])`, flags);

const REMOVE = words(
  "weg|weglassen|wegf[aä]ll\\p{L}*|abschaff\\p{L}*|abgeschafft|streich\\p{L}*|gestrichen|null|aufheb\\p{L}*|aufgehoben|ganz ab|abstell\\p{L}*|ausschalt\\p{L}*|supprim\\p{L}*|elimin\\p{L}*|abolish\\p{L}*|remove",
);
const WITHOUT = "(?<!\\p{L})(?:ohne|kein\\p{L}*|sans|senza|without)\\s+(?:\\p{L}+\\s+){0,2}";

// Woran man erkennt, dass eine Frage diesen Regler meint. Nennt ein Satzteil nur einen anderen, gehört seine Zahl nicht hierher.
const ABOUT = [
  [/^reference_age/, "rentenalter|referenzalter|pensionsalter|pensionier|arbeiten|âge de la retraite|età|retirement age"],
  [/^life_expectancy/, "lebenserwart|älter|länger leben|espérance|speranza|life expectancy"],
  [
    /^contribution_rate/,
    "lohnbeitr|beitragss[aä]tz|lohnprozent|lohnabz|beitr[aä]g(?!sjahr)|vom lohn|angestellte|arbeitnehm|arbeitgeb|firmen|chef|cotisation|contribut",
  ],
  [/^vat_/, "mehrwertsteuer|mehrwersteuer|mwst|tva|iva(?!\\p{L})|vat(?!\\p{L})"],
  [/^federal_/, "(?<!\\p{L})bund|confédération|confederazione"],
  [/^immigration/, "wander|migration|migrazion"],
  [/^emigration/, "wander|wegz[iu]|émigration|emigra"],
  [/^total_fertility/, "geburten|kind(?!er(?:gut|geld))|naissance|enfant|nascit|figli|birth"],
  [/^real_wage/, "löhne|reallohn|lohnwachs|(?<!\\p{L})lohn(?!\\p{L})|salaire|salari|wage"],
  [/^inflation/, "teuerung|inflation|preis"],
  [/^structural/, "struktur"],
  [/^fund_real_return/, "rendite|anlage|rendement|rendimento|return"],
  [/^fund_debt/, "zins|schuld"],
  [/^thirteenth/, "13\\.|14\\.|dreizehn|vierzehn|monatsrente|13e|14e|tredicesim|13th|14th"],
  [/^minimum_pension/, "mindestrente|minimalrente|kleinste|minimum|minimale rente"],
  [/^pension_index/, "mischindex|rentenindex|gewicht|anpassung"],
  [/^(?:full_pension|contribution_years)/, "beitragsjahr|jugendjahr"],
  [/^credit_/, "gutschrift|erziehung|betreuung"],
  [/^couple_/, "ehepaar|plafon|heirat|(?<!\\p{L})paare?(?!\\p{L})"],
  [/^birth_capital/, "pro geburt|je geburt|baby|startkapital|kapital"],
  [/^solidarity/, "solidarit"],
].map(([id, list]) => ({ id, pattern: new RegExp(list, "iu"), without: new RegExp(`${WITHOUT}\\p{L}*(?:${list})`, "iu") }));
const aboutOf = (id) => ABOUT.find((one) => one.id.test(id));

const ONE =
  /(?<!\p{L})(?:ein(?:en?|em)?|une?|un[oa]?|one|a)\s+(?:(?:ganz\p{L}*|volle\p{L}*)\s+)?(?:jahr|\p{L}*prozent|\p{L}*punkt|promille|an(?:née)?|point|pour ?cent|anno|punto|per cento|year|percent)/giu;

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

// Die Zeile, in der ein Zeichen steht. Die erste ist die Frage, danach folgen die früheren Fragen des Gesprächs.
function lineAt(text, at) {
  const from = text.lastIndexOf("\n", at - 1) + 1;
  const to = text.indexOf("\n", at);
  return { from, line: text.slice(from, to < 0 ? text.length : to) };
}

// Wen eine Frage meint, wenn sie nur Frauen oder nur Männer nennt. «Kinder pro Frau» meint niemanden, «Frauen und Männer» alle.
const EVERYONE = /(?:pro|je) frau(?!\p{L})|frauen (?:und|wie|oder) (?:für )?männer\p{L}*|männer\p{L}* (?:und|wie|oder) (?:für )?frauen/giu;
const withoutEveryone = (text) => text.replace(EVERYONE, (all) => " ".repeat(all.length));

/**
 * Die Zahlen einer Frage, die zu diesem Regler gehören: «Rentenalter 66 für Männer und 64 für Frauen», «Rentenalter 66 und ein halber Punkt
 * Mehrwertsteuer». Nennt schon die Frage selbst eine, zählen die früheren Fragen nicht mehr.
 */
function numbersFor(id, numbers, text) {
  const own = aboutOf(id);
  const [, group = ""] = /_(men|women)$/.exec(id) ?? [];
  const ones = [...text.matchAll(ONE)].map((match) => ({ at: match.index, end: match.index + match[0].length, value: 1, unit: "", kind: "one" }));
  const mine = [...numbers.filter(({ kind }) => !["year", "day"].includes(kind)), ...ones].filter(({ at }) => {
    const { from, line } = lineAt(text, at);
    const clause = clauseAt(line, at - from);
    const named = withoutEveryone(line);
    const meant = group && (sexIn(clauseAt(named, at - from)) || sexIn(named));
    if (meant && meant !== group) return false;
    // «Nicht um 1 Punkt, sondern um 2»
    if (/(?<!\p{L})nicht (?:\p{L}+ )?$/iu.test(line.slice(0, at - from)) && /(?<!\p{L})sondern(?!\p{L})/iu.test(line.slice(at - from))) return false;
    return !own || own.pattern.test(clause) || !ABOUT.some(({ pattern }) => pattern.test(clause));
  });
  const now = mine.filter(({ at }) => lineAt(text, at).from === 0);
  return now.length ? now : mine;
}

// «Abschaffen» gilt nur dem, was daneben steht: «die 13. Rente abschaffen», «ohne Zuwanderung».
function isAbolished(id, text) {
  const own = aboutOf(id);
  if (!own) return false;
  return text.split("\n").some((line) => {
    if (own.without.test(line)) return true;
    return [...line.matchAll(new RegExp(REMOVE.source, "giu"))].some(({ index }) => own.pattern.test(clauseAt(line, index)));
  });
}

// «Ein Prozent mehr Lohnbeitrag» teilen sich beide Seiten. Nur wer «je» sagt oder eine Seite nennt, meint das Ganze für jede.
const EACH = words(
  "je|jeweils|jede[mnrs]?|beide\\p{L}*|angestellte\\p{L}*|arbeitnehm\\p{L}*|arbeitgeb\\p{L}*|firmen|chef\\p{L}*|unternehmen|chacun\\p{L}*|ciascun\\p{L}*|each",
);

/**
 * Welche Werte eine Frage für einen Regler nennt: die Zahl selbst oder ein Mehr und Weniger gegenüber heute. Nennt sie keinen, ist die Liste leer.
 * @param {string} id
 * @param {{ now: number, min: number, percent: boolean, off?: number, half?: boolean }} slider now: der Wert des heutigen Gesetzes oder des Referenzszenarios.
 *   off: was «abschaffen» heisst. half: Ein Prozentpunkt für beide Seiten zusammen ist für jede ein halber
 * @returns {{ value: number, at: number }[]} at: wo die Zahl in der Frage steht, sonst -1
 */
export function valuesAsked(id, slider, numbers, text) {
  const { now, min, percent, off = 0, half = false } = slider;
  const isRate = min < 0;
  const scale = percent ? 0.01 : 1;
  const steps = numbersFor(id, numbers, text).flatMap(({ value, unit, kind, at, end }) => {
    if (kind === "one") return [{ value, unit, at, readings: readingsOf(text, { at, end, isRate }) }];
    const [behind = ""] = COMPARED.test(text.slice(end)) ? [] : (/^\s*(?:%|\p{L}+)/u.exec(text.slice(end)) ?? []);
    const readings = readingsOf(text, { at, end: end + behind.length, isBare: !behind, isRate });
    // «ein halbes Prozent» ist ein halber Punkt, «die Hälfte» ein Teil von heute.
    return kind === "share" ? ["pp", "share"].map((one) => ({ value, unit: one, at, readings })) : [{ value, unit, at, readings }];
  });
  const found = steps.flatMap(({ value, unit, at, readings }) => {
    const whole = value * scale;
    const plain = unit === "share" ? [now * value] : [whole, ...(half ? [whole / 2] : []), ...(unit === "%" ? [value / 100] : [])];
    const target = percent && unit !== "share" ? [...plain, value] : plain;
    const steady = half && unit !== "share" && !EACH.test(lineAt(text, at).line) ? [whole / 2] : plain;
    const change = unit === "%" && !half ? [...steady, (now * value) / 100] : steady;
    return readings
      .flatMap((reading) => (reading === "to" ? target : change.map((by) => (reading === "more" ? now + by : now - by))))
      .map((one) => ({ value: one, at }));
  });
  return isAbolished(id, text) ? [...found, { value: off, at: -1 }] : found;
}

// Ein Regler geht in Schritten, das Rentenalter zum Beispiel um drei Monate. Das Modell nimmt nichts dazwischen.
function isOnStep(value, { min, step }) {
  const count = (value - min) / step;
  return Math.abs(count - Math.round(count)) < 1e-6;
}

// «ab 2035» in der Frage gilt, auch wenn die KI das Jahr vergisst oder verwechselt.
const SINCE = /(?<!\p{L})(?:ab|dès|à partir de|dal|a partire dal|from|starting in)\s+(?:dem jahr\s+|l'an\s+)?(\d{4})(?!\d)/iu;
// Nennt sie zwei, zählt jenes beim Wert: «66 ab 2030 und 67 ab 2040».
function sinceFor(text, at) {
  if (at >= 0) {
    const { from, line } = lineAt(text, at);
    const near = SINCE.exec(clauseAt(line, at - from));
    if (near) return Number(near[1]);
  }
  const all = new Set([...text.split("\n", 1)[0].matchAll(new RegExp(SINCE.source, "giu"))].map(([, year]) => Number(year)));
  if (all.size > 1) return null;
  const [, year] = SINCE.exec(text) ?? [];
  return year ? Number(year) : null;
}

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
    if (typeof value !== "number" || !Number.isFinite(value) || value < slider.min || value > slider.max)
      return { ok: false, reason: "range", slider: id };
    if (!isOnStep(value, slider)) return { ok: false, reason: "step", slider: id };
    const told = valuesAsked(id, slider, numbers, text).find((one) => Math.abs(one.value - value) <= 1e-6 * Math.max(1, Math.abs(value)));
    if (!told) return { ok: false, reason: "value", slider: id };
    const from = (slider.from ? sinceFor(text, told.at) : null) ?? wanted?.from ?? null;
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

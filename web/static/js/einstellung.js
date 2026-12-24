// Die Einstellung einer Person: Welche Regler sie verstellt hat, in der Form, die das Modell bekommt, und wie sie in
// der Adresse der Seite steht. Der Rechner schreibt sie, die Seite «Womit das Modell rechnet» liest sie. Diese Datei
// rechnet nichts.

// Die Zahl des Reglers in einer Einstellung: eine Zahl, ein Stützpunkt oder der Wert einer Reform (bei mehreren Punkten oder
// Stufen der letzte); null, wenn die Einstellung nur den Schalter «Start beim Messwert» enthält.
export function settingNumber(setting) {
  if (typeof setting === "number") return setting;
  if (setting.reform) return setting.reform.then?.at(-1)?.value ?? setting.reform.value ?? null;
  return setting.support ?? nearPoints(setting).at(-1)?.level ?? null;
}

// --- Punkte einer Entwicklung und Stufen einer Reform ------------------------------------------------------
// Eine Entwicklung geht durch Punkte: «support» im Jahr des Reglers, «near» in anderen Jahren (Entscheid Q-2.12). Eine Reform hat
// Stufen: die erste steht in «reform», die weiteren unter «then» (Entscheid Q-2.13). Links von früher kennen nur einen «near».

const nearPoints = (setting) => (Array.isArray(setting?.near) ? setting.near : setting?.near ? [setting.near] : []);
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

// Alle Punkte einer Einstellung, nach Jahren geordnet: [{ year, level }].
export function pointsOf(setting, supportYear) {
  if (!setting || typeof setting !== "object") return [];
  const points = nearPoints(setting).map(({ year, level }) => ({ year, level }));
  if (typeof setting.support === "number") points.push({ year: supportYear, level: setting.support });
  return points.sort((a, b) => a.year - b.year);
}

// Die Einstellung zu einer Liste von Punkten; null, wenn weder Punkte noch der Schalter etwas sagen.
export function settingOfPoints(points, supportYear, fromMeasured = undefined) {
  const near = points.filter((point) => point.year !== supportYear).sort((a, b) => a.year - b.year);
  const support = points.find((point) => point.year === supportYear);
  const setting = {
    ...(support ? { support: support.level } : {}),
    ...(near.length ? { near: support && near.length === 1 ? near[0] : near } : {}),
    ...(fromMeasured === undefined ? {} : { from_measured: fromMeasured }),
  };
  return points.length || fromMeasured === true ? setting : null;
}

// Die Stufen einer Einstellung auf einem Gesetz: [{ value, start, per_year }]. Eine blosse Zahl gilt sofort ab dem ersten Jahr der
// Projektion.
export function stagesOf(setting, first) {
  if (setting === undefined || setting === null) return [];
  if (typeof setting === "number") return [{ value: setting, start: first, per_year: null }];
  const { then = [], ...stage } = setting.reform ?? {};
  return [stage, ...then].map(({ value, start, per_year = null }) => ({ value, start, per_year }));
}

// Die Einstellung zu einer Liste von Stufen; null ohne Stufe. Eine einzige Stufe, die sofort ab dem ersten Jahr gilt, bleibt die Zahl.
export function settingOfStages(stages, first) {
  if (!stages.length) return null;
  const [stage, ...then] = [...stages].sort((a, b) => a.start - b.start);
  if (!then.length && stage.start === first && stage.per_year === null) return stage.value;
  return { reform: { ...stage, ...(then.length ? { then } : {}) } };
}

// Ob eine Einstellung einen Wert des Reglers enthält (und nicht nur den Schalter «Start beim Messwert»).
export const hasValue = (setting) => typeof setting === "string" || (setting !== undefined && setting !== null && settingNumber(setting) !== null);

// Der Schalter «Start beim Messwert» einer Entwicklung: true oder false, wenn die Person ihn gestellt hat; sonst undefined.
// Ohne Angabe beginnt die Linie beim Messwert, wenn ein Stützpunkt bis zum Horizont gesetzt ist (Entscheid Q-2.12, Punkt 6).
export const startFlag = (setting) => (setting && typeof setting === "object" ? setting.from_measured : undefined);

// --- Unsichere Annahmen (Entscheid L-3.6) ------------------------------------------------------------------
// Eine andere Annahme ist eine Einstellung wie ein Regler, nur mit einem Namen statt einer Zahl: «assumption.pflege» steht auf
// «ganz». «annahmen.uncertain» ist der Inhalt von daten/unsicher.json.
const ASSUMPTION = "assumption.";
export const isAssumption = (id) => id.startsWith(ASSUMPTION);
export const assumptionKey = (name) => `${ASSUMPTION}${name}`;
export const assumptionOf = (annahmen, id) => annahmen.uncertain?.assumptions.find((one) => assumptionKey(one.id) === id) ?? null;
export const alternativeOf = (annahmen, id, name) => assumptionOf(annahmen, id)?.alternatives.find((one) => one.id === name) ?? null;

// Manche andere Annahme ist am mittleren Szenario gemessen und passt nur dazu: die Kennungen jener, die mit «tief» oder «hoch» wegfallen.
export const unfitting = (annahmen, scenario, values) => (scenario === "base" ? [] : Object.keys(values).filter((id) => isAssumption(id) && assumptionOf(annahmen, id)?.base_only));

// Liest eine Einstellung aus der Adresse: eine Zahl oder JSON. Eine Zahl auf einer Entwicklung ist ihr Stützpunkt.
// Gibt null zurück, wenn sie nicht lesbar ist oder ausserhalb des Reglerbereichs liegt.
export function readSetting(entry, text) {
  if (String(text).trim() === "") return null; // Number("") wäre 0: «immigration=» hiesse dann keine Einwanderung
  let setting = Number(text);
  if (!Number.isFinite(setting)) {
    try {
      setting = JSON.parse(text);
    } catch {
      return null;
    }
  }
  if (typeof setting === "number" && entry.slider.support_year) setting = { support: setting };
  const readable =
    typeof setting === "number" ||
    (setting !== null && typeof setting === "object" && (typeof setting.support === "number" || Array.isArray(setting.near) || typeof setting.reform?.value === "number" || typeof setting.from_measured === "boolean"));
  if (!readable) return null;
  if (typeof setting === "object" && "from_measured" in setting && typeof setting.from_measured !== "boolean") return null;
  // Aus einem fremden Link kann alles kommen: Punkte und Stufen müssen Objekte sein, bevor jemand ihre Werte liest.
  if (!nearPoints(setting).every(isObject) || !(setting.reform?.then === undefined || (Array.isArray(setting.reform.then) && setting.reform.then.every(isObject)))) return null;
  const numbers = numbersOf(setting);
  if (!numbers.length) return setting.support === undefined && !setting.reform && entry.slider.support_year ? setting : null; // nur der Schalter
  const { min, max } = entry.slider;
  return numbers.every((value) => Number.isFinite(value) && value >= min && value <= max) ? setting : null;
}

// Alle Werte einer Einstellung: die Zahl, jeder Punkt oder jede Stufe.
function numbersOf(setting) {
  if (typeof setting === "number") return [setting];
  if (setting.reform) return stagesOf(setting).map((stage) => stage.value);
  return pointsOf(setting, 0).map((point) => point.level);
}

// Ein Teil nach «#», der keine Einstellung ist, sondern ein Ziel auf der Seite: eine Sprungmarke («#inhalt», «#alle») oder die
// Karte eines Reglers («#regler=…»). Wer ihm folgt, behält seine Einstellung.
export const isTarget = (hash) => /^#((regler|topf)=[^&]*|[^=]+)$/.test(hash);

// Alte Links nennen beim Solidaritätsfonds ein festes Auszahlungsjahr. Der Regler zählt heute die Jahre ab der ersten Einlage;
// der Link gibt dasselbe Jahr. Liegt es vor der ersten Einlage, zahlt der Topf ab der ersten Einlage, wie früher.
const OLD_PAYOUT_YEAR = "solidarity_fund_payout_start_year";
function fromOldPayoutYear(annahmen, query) {
  const start = annahmen.parameters.solidarity_fund_start_year;
  const own = query.has("solidarity_fund_start_year") ? readSetting(start, query.get("solidarity_fund_start_year")) : null;
  const year = Number(query.get(OLD_PAYOUT_YEAR).trim() || NaN);
  return Number.isInteger(year) ? readSetting(annahmen.parameters.solidarity_fund_payout_after_years, Math.max(0, year - (own ?? start.values.base))) : null;
}

// Bis Version 1.0 galt eine Weitergabe für den Bezug der Rente und den Erwerb. Ein Link, der nur jene des Bezugs nennt, ist
// darum alt und meint beide. Neue Links nennen immer beide (writeSettings); steht der Erwerb auf seiner Vorgabe, ist er
// keine Einstellung.
const PASS_THROUGH = "reference_age_pass_through";
const PASS_THROUGH_LABOUR = "reference_age_pass_through_labour";
function bothPassThroughs(annahmen, query, values) {
  if (!(PASS_THROUGH in values)) return;
  if (!query.has(PASS_THROUGH_LABOUR)) values[PASS_THROUGH_LABOUR] = values[PASS_THROUGH];
  else if (values[PASS_THROUGH_LABOUR] === annahmen.parameters[PASS_THROUGH_LABOUR]?.values?.base) delete values[PASS_THROUGH_LABOUR];
}

// Was ausser Einstellungen in einer Adresse stehen darf: Szenario und Version, Zeitraum und Vergleichsreihen (zeitraum.js), die Karte
// eines Reglers, die Grafik eines Topfs, eine Grafik und geteilte Varianten (speicher.js).
const OTHER_KEYS = new Set(["s", "v", "von", "bis", "bsv", "rueck", "regler", "topf", "bild", "varianten"]);

// Alle Einstellungen und das Ausgangsszenario aus dem Teil einer Adresse nach «#». «v» ist die Version des Modells,
// mit der der Link entstand. «dropped» nennt die Angaben, die der Rechner weglässt: Regler, die es nicht (mehr) gibt,
// Werte, die er nicht lesen kann oder die ausserhalb des Reglerbereichs liegen, und jeden Namen, den er nicht kennt.
// «unknownScenario» heisst: Der Link nennt ein Szenario, das es nicht gibt. So verschwindet auch ein Tippfehler in einem Link nicht still.
export function readSettings(annahmen, scenarios, hash) {
  const query = new URLSearchParams(isTarget(hash) ? "" : hash.replace(/^#/, ""));
  const values = {};
  const dropped = [];
  for (const [id, text] of query) {
    if (id === OLD_PAYOUT_YEAR) {
      const years = fromOldPayoutYear(annahmen, query);
      if (years !== null) values.solidarity_fund_payout_after_years = years;
      else dropped.push(id);
      continue;
    }
    if (isAssumption(id)) {
      if (alternativeOf(annahmen, id, text)) values[id] = text;
      else dropped.push(id);
      continue;
    }
    if (OTHER_KEYS.has(id)) continue;
    const entry = annahmen.parameters[id];
    const setting = entry?.slider?.offered ? readSetting(entry, text) : null;
    if (setting !== null) values[id] = setting;
    else dropped.push(id);
  }
  bothPassThroughs(annahmen, query, values);
  const unknownScenario = query.has("s") && !scenarios.includes(query.get("s"));
  const scenario = query.has("s") && !unknownScenario ? query.get("s") : "base";
  for (const id of unfitting(annahmen, scenario, values)) {
    delete values[id];
    dropped.push(id);
  }
  return { scenario, unknownScenario, values, version: query.get("v"), dropped };
}

// Derselbe Text für dieselbe Einstellung, gleich wie sie geschrieben ist: in fester Reihenfolge und ohne leere Angaben («per_year: null» heisst
// dasselbe wie keine Angabe). official(id): der Wert des Szenarios; was ihm gleicht, ist keine Einstellung.
const inOrder = (entries) => entries.sort(([a], [b]) => (a < b ? -1 : 1));
function plain(value) {
  if (Array.isArray(value)) return value.map(plain);
  return isObject(value) ? Object.fromEntries(inOrder(Object.entries(value).filter(([, part]) => part !== null)).map(([name, part]) => [name, plain(part)])) : value;
}
export const settingId = (scenario, values, official = () => undefined) => JSON.stringify([scenario, inOrder(Object.entries(values).filter(([id, setting]) => setting !== official(id))).map(([id, setting]) => [id, plain(setting)])]);

// Der Teil einer Adresse nach «#» für eine Einstellung: Szenario, Version und jeder verstellte Regler. «annahmen» gibt die
// Vorgabe der Weitergabe an den Erwerb, wenn nur jene des Bezugs verstellt ist.
export function writeSettings(annahmen, scenario, values, version, extra = null) {
  const query = new URLSearchParams();
  if (scenario !== "base") query.set("s", scenario);
  for (const [id, setting] of Object.entries(values)) query.set(id, typeof setting === "object" ? JSON.stringify(setting) : String(setting));
  if (PASS_THROUGH in values && !(PASS_THROUGH_LABOUR in values)) query.set(PASS_THROUGH_LABOUR, String(annahmen.parameters[PASS_THROUGH_LABOUR].values.base));
  if (extra) extra(query);
  if (Object.keys(values).length) query.set("v", version);
  return query.toString();
}

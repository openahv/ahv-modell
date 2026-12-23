// Die Einstellung einer Person: Welche Regler sie verstellt hat, in der Form, die das Modell bekommt, und wie sie in
// der Adresse der Seite steht. Der Rechner schreibt sie, die Seite «Womit das Modell rechnet» liest sie. Diese Datei
// rechnet nichts.

// Die Zahl des Reglers in einer Einstellung: eine Zahl, ein Stützpunkt oder der Wert einer Reform; null, wenn die
// Einstellung nur den Schalter «Start beim Messwert» enthält.
export function settingNumber(setting) {
  if (typeof setting === "number") return setting;
  return setting.support ?? setting.reform?.value ?? null;
}

// Ob eine Einstellung einen Wert des Reglers enthält (und nicht nur den Schalter «Start beim Messwert»).
export const hasValue = (setting) => setting !== undefined && setting !== null && settingNumber(setting) !== null;

// Der Schalter «Start beim Messwert» einer Entwicklung: true oder false, wenn die Person ihn gestellt hat; sonst undefined.
// Ohne Angabe beginnt die Linie beim Messwert, wenn ein Stützpunkt bis zum Horizont gesetzt ist (Entscheid Q-2.12, Punkt 6).
export const startFlag = (setting) => (setting && typeof setting === "object" ? setting.from_measured : undefined);

// Liest eine Einstellung aus der Adresse: eine Zahl oder JSON. Eine Zahl auf einer Entwicklung ist ihr Stützpunkt.
// Gibt null zurück, wenn sie nicht lesbar ist oder ausserhalb des Reglerbereichs liegt.
export function readSetting(entry, text) {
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
    (setting !== null && typeof setting === "object" && (typeof setting.support === "number" || typeof setting.reform?.value === "number" || typeof setting.from_measured === "boolean"));
  if (!readable) return null;
  if (typeof setting === "object" && "from_measured" in setting && typeof setting.from_measured !== "boolean") return null;
  const value = settingNumber(setting);
  if (value === null) return setting.support === undefined && !setting.reform && entry.slider.support_year ? setting : null; // nur der Schalter
  const { min, max } = entry.slider;
  return Number.isFinite(value) && value >= min && value <= max ? setting : null;
}

// Ein Teil nach «#», der keine Einstellung ist, sondern ein Ziel auf der Seite: eine Sprungmarke («#inhalt», «#alle») oder die
// Karte eines Reglers («#regler=…»). Wer ihm folgt, behält seine Einstellung.
export const isTarget = (hash) => /^#(regler=[^&]*|[^=]+)$/.test(hash);

// Alte Links nennen beim Solidaritätsfonds ein festes Auszahlungsjahr. Der Regler zählt heute die Jahre ab der ersten Einlage;
// der Link gibt dasselbe Jahr. Liegt es vor der ersten Einlage, zahlt der Topf ab der ersten Einlage, wie früher.
const OLD_PAYOUT_YEAR = "solidarity_fund_payout_start_year";
function fromOldPayoutYear(annahmen, query) {
  const start = annahmen.parameters.solidarity_fund_start_year;
  const own = query.has("solidarity_fund_start_year") ? readSetting(start, query.get("solidarity_fund_start_year")) : null;
  const year = Number(query.get(OLD_PAYOUT_YEAR));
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

// Alle Einstellungen und das Ausgangsszenario aus dem Teil einer Adresse nach «#». «v» ist die Version des Modells,
// mit der der Link entstand. «dropped» nennt die Angaben, die der Rechner weglässt: Regler, die es nicht (mehr) gibt, und
// Werte, die er nicht lesen kann oder die ausserhalb des Reglerbereichs liegen. Namen von Parametern haben einen
// Unterstrich, die übrigen Angaben der Adresse (Zeitraum, Vergleichsreihen) nicht.
export function readSettings(annahmen, scenarios, hash) {
  const query = new URLSearchParams(hash.replace(/^#/, ""));
  const values = {};
  const dropped = [];
  for (const [id, text] of query) {
    if (id === OLD_PAYOUT_YEAR) {
      const years = fromOldPayoutYear(annahmen, query);
      if (years !== null) values.solidarity_fund_payout_after_years = years;
      else dropped.push(id);
      continue;
    }
    const entry = annahmen.parameters[id];
    if (!entry && !id.includes("_")) continue;
    const setting = entry?.slider?.offered ? readSetting(entry, text) : null;
    if (setting !== null) values[id] = setting;
    else dropped.push(id);
  }
  bothPassThroughs(annahmen, query, values);
  return { scenario: scenarios.includes(query.get("s")) ? query.get("s") : "base", values, version: query.get("v"), dropped };
}

// Der Teil einer Adresse nach «#» für eine Einstellung: Szenario, Version und jeder verstellte Regler. «annahmen» gibt die
// Vorgabe der Weitergabe an den Erwerb, wenn nur jene des Bezugs verstellt ist.
export function writeSettings(annahmen, scenario, values, version, extra = null) {
  const query = new URLSearchParams();
  if (scenario !== "base") query.set("s", scenario);
  for (const [id, setting] of Object.entries(values)) query.set(id, typeof setting === "number" ? String(setting) : JSON.stringify(setting));
  if (PASS_THROUGH in values && !(PASS_THROUGH_LABOUR in values)) query.set(PASS_THROUGH_LABOUR, String(annahmen.parameters[PASS_THROUGH_LABOUR].values.base));
  if (extra) extra(query);
  if (Object.keys(values).length) query.set("v", version);
  return query.toString();
}

// Eine Einstellung in Worten: was ein Regler anders macht als das Ausgangsszenario. Der Rechner braucht das für seine Schilder und
// Karten, die Varianten (varianten.js) und die Seite «Vorstellen» für ihre Listen. Alle Werte kommen aus dem Export des Modells
// oder aus der Einstellung; hier wird nichts gerechnet.

import { alternativeOf, assumptionOf, hasValue, isAssumption, pointsOf, settingId, stagesOf, startFlag } from "./einstellung.js";
import { choiceText, formatParameter, laeufe, parameterSummary, startInfo, t, valueAt } from "./kern.js";

// Der Name einer Einstellung: die Beschriftung des Reglers oder, bei einer unsicheren Annahme, ihr Titel.
export const settingName = (annahmen, id) => assumptionOf(annahmen, id)?.title ?? annahmen.parameters[id]?.label ?? id;

// Eine andere Annahme in Worten, ganz (Frage und Antwort) und kurz für ein Schild oder eine Tabelle.
const assumptionText = (annahmen, id, name) => `${assumptionOf(annahmen, id).question} ${alternativeOf(annahmen, id, name).text}`;
export const assumptionShort = (annahmen, id) => t("unsicher.schild", { titel: assumptionOf(annahmen, id).title });

// Der Wert eines Parameters in einem Szenario: die Zahl oder, auf einem Zeitpfad, der Wert im Jahr des Reglers.
export function scenarioNumber(annahmen, id, scenario) {
  if (isAssumption(id)) return null; // ohne Einstellung rechnet das Modell mit seiner eigenen Annahme
  const entry = annahmen.parameters[id];
  const values = entry.values[scenario] ?? entry.values.base;
  return Array.isArray(values) ? valueAt(values, entry.horizon ?? laeufe.model.last_year) : values;
}

// Eine blosse Zahl gilt in jedem Jahr. Rechnet das Szenario in jedem Jahr mit ihr, ist sie keine Einstellung. Manche Gesetze haben einen
// Verlauf (Minimalrente, 13. Rente, Rentenzuschlag): Dort ändert auch der Wert des letzten Jahres etwas, wenn er immer gilt.
export function isOfficial(annahmen, id, scenario, setting) {
  if (typeof setting !== "number" || setting !== scenarioNumber(annahmen, id, scenario)) return false;
  const values = annahmen.parameters[id].values[scenario] ?? annahmen.parameters[id].values.base;
  return !Array.isArray(values) || values.slice(laeufe.model.first_projection_year - laeufe.model.base_year).every((value) => value === setting);
}

// Derselbe Text für dieselbe Einstellung (einstellung.js); was dem Wert des Szenarios gleicht, zählt nicht.
export const idOfSetting = (annahmen, scenario, values) => settingId(scenario, values, (id) => (isOfficial(annahmen, id, scenario, values[id]) ? values[id] : undefined));

const officialAt = (entry, scenario, year) => valueAt(entry.values[scenario] ?? entry.values.base, year);

// Der Wert des heutigen Gesetzes in Worten: «65», «1’280 ab 2027», wenn er sich noch einmal ändert, sonst «je nach Jahr».
export function lawText(annahmen, id, scenario) {
  const entry = annahmen.parameters[id];
  const { first_projection_year: first, last_year: last } = laeufe.model;
  const turns = [];
  for (let year = first + 1; year <= last; year += 1) if (officialAt(entry, scenario, year) !== officialAt(entry, scenario, year - 1)) turns.push(year);
  if (turns.length > 1) return t("einstellung.je_nach_jahr");
  const value = officialAt(entry, scenario, last);
  const text = choiceText(id, value) ?? formatParameter(entry, value);
  return turns.length ? t("einstellung.stufe", { wert: text, jahr: turns[0] }) : text;
}

// Mehrere Punkte oder Stufen: höchstens drei einzeln, sonst die Zahl und die beiden Enden.
const listed = (parts) => (parts.length > 3 ? t("einstellung.viele", { zahl: parts.length, von: parts[0], bis: parts.at(-1) }) : parts.join(", "));

// Die Fortsetzung einer amtlichen Reihe («… nach 2055»), wenn sie einen eigenen Regler hat: Sie steht auf derselben Karte.
export function continuationOf(annahmen, id) {
  const next = annahmen.parameters[id].continued_by;
  return next && annahmen.parameters[next].slider?.offered ? next : null;
}

// Die Karte, auf der ein Parameter steht: Die Fortsetzung gehört zur amtlichen Reihe, die Einstellungen eines Hebels (Kapital pro
// Geburt, Solidaritätsfonds) zu seinem Betrag. levers: «settings» aus regler.json.
export function cardOf(annahmen, levers, id) {
  if (isAssumption(id)) return id;
  const lever = Object.keys(levers ?? {}).find((name) => levers[name].parameters.includes(id));
  const parent = annahmen.parameters[id].continues;
  return lever ?? (parent && annahmen.parameters[parent].slider?.offered ? parent : id);
}

// Die Einstellungen nach Karten geordnet: { Karte: [Parameter, …] }. So rechnet das Modell die Wirkung je Einstellung.
export function settingGroups(annahmen, levers, values) {
  const groups = {};
  for (const id of Object.keys(values)) (groups[cardOf(annahmen, levers, id)] ??= []).push(id);
  return groups;
}

const pointsText = (annahmen, id, setting) => {
  const entry = annahmen.parameters[id];
  return pointsOf(setting, entry.slider.support_year).map(({ year, level }) => t("einstellung.punkt", { wert: formatParameter(entry, level), jahr: year }));
};

// Eine Stufe eines Gesetzes: «66 ab 2030». Mit einem Übergang gilt der Wert erst später, darum «66 (schrittweise ab 2030)». Wann er erreicht
// ist, steht auf der Karte; das Jahr kommt vom Modell.
export const stageText = (value, start, perYear) => t(perYear === null ? "einstellung.stufe" : "einstellung.stufe_schritt", { wert: value, jahr: start });

// Die Werte einer Einstellung, ohne Namen: «66 ab 2030, 67 ab 2036», «1,2 (2032), 1,5 (2055)», «2,4». rest: die Einstellung der
// Fortsetzung, deren Punkte dazugehören.
export function valueText(annahmen, id, setting, rest = null) {
  const entry = annahmen.parameters[id];
  const show = (value) => choiceText(id, value) ?? formatParameter(entry, value);
  if (entry.slider.support_year) return listed([...pointsText(annahmen, id, setting), ...(rest ? pointsText(annahmen, continuationOf(annahmen, id), rest) : [])]);
  if (setting && typeof setting === "object") return listed(stagesOf(setting, laeufe.model.first_projection_year).map((stage) => stageText(show(stage.value), stage.start, stage.per_year)));
  return show(setting);
}

// Womit das Ausgangsszenario rechnet: im Jahr des Reglers, als Wert des Gesetzes oder als Verlauf.
export function officialText(annahmen, id, scenario) {
  const entry = annahmen.parameters[id];
  const year = entry.slider.support_year;
  if (year) return formatParameter(entry, officialAt(entry, scenario, year));
  if (Array.isArray(entry.values[scenario] ?? entry.values.base)) return parameterSummary(entry, scenario);
  const value = scenarioNumber(annahmen, id, scenario);
  return choiceText(id, value) ?? formatParameter(entry, value);
}

// Der Satz eines Schilds: Name, Werte und wovon sie abweichen.
export function settingText(annahmen, id, setting, scenario, rest = null) {
  const entry = annahmen.parameters[id];
  const words = { name: entry.label, wert: valueText(annahmen, id, setting, rest), basis: officialText(annahmen, id, scenario) };
  const year = entry.slider.support_year;
  if (!year) return t("rechner.chip_fest", words);
  const points = pointsOf(setting, year);
  if (rest || points.length !== 1 || points[0].year !== year) return t("rechner.chip_punkte", { ...words, jahr: year });
  const single = { ...words, jahr: year, wert: formatParameter(entry, points[0].level) };
  return t(single.wert === single.basis ? "rechner.chip_stuetz_gleich" : "rechner.chip_stuetz", single);
}

// Ob die eigene Linie einer Entwicklung beim Messwert beginnt (Entscheid Q-2.12, Punkt 6): ohne Angabe, wenn ein Punkt bis zum
// Horizont gesetzt ist.
export const startsAtMeasured = (setting) => Boolean(startFlag(setting) ?? hasValue(setting));

// Der Satz zum Schalter «Start beim Messwert», wo er etwas sagt; sonst null.
export function startText(annahmen, id, setting, scenario) {
  const info = setting && typeof setting === "object" ? startInfo(id, annahmen, scenario) : null;
  if (!info) return null;
  const words = { name: info.name, jahr: info.year, gemessen: info.measured, szenario: info.official };
  if (startsAtMeasured(setting)) return t("rechner.chip_start", words);
  return startFlag(setting) === false ? t("rechner.chip_start_amtlich", words) : null;
}

// Alle Sätze zu einer Menge von Einstellungen, in ihrer Reihenfolge: [{ id, text, short, ids, start }]. Eine Entwicklung und ihre
// Fortsetzung sind ein Satz; «ids» nennt alle Parameter dahinter, «start» heisst: Der Satz gehört zum Schalter «Start beim Messwert».
// «short» ist der Text für ein Schild, wo der Satz dafür zu lang ist.
export function describeSettings(annahmen, values, scenario) {
  const isNothing = (id) => isOfficial(annahmen, id, scenario, values[id]);
  const ids = Object.keys(values).filter((id) => (isAssumption(id) ? alternativeOf(annahmen, id, values[id]) : annahmen.parameters[id]?.slider));
  // Stehen nur Werte da, die denen des Szenarios gleichen (aus einem Link), nennt sie die Seite trotzdem.
  const shown = ids.every(isNothing) ? ids : ids.filter((id) => !isNothing(id));
  return shown.flatMap((id) => {
    if (isAssumption(id)) return [{ id, ids: [id], text: assumptionText(annahmen, id, values[id]), short: assumptionShort(annahmen, id), start: false }];
    const parent = annahmen.parameters[id].continues;
    if (parent && hasValue(values[parent])) return []; // steht beim Satz der amtlichen Reihe
    const next = continuationOf(annahmen, id);
    const rest = next && hasValue(values[next]) ? values[next] : null;
    const start = startText(annahmen, id, values[id], scenario);
    return [
      ...(hasValue(values[id]) ? [{ id, ids: rest ? [id, next] : [id], text: settingText(annahmen, id, values[id], scenario, rest), start: false }] : []),
      ...(start ? [{ id, ids: [id], text: start, start: true }] : []),
    ];
  });
}

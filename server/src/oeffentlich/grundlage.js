// Was eine gezeigte Zahl bestimmt: Einstellung, Ziel, Aufteilung in Massnahmen, andere Wege und die Marken im Text. Daraus rechnet der Browser des Teams,
// und nur daraus. Der Prüfwert darüber ist die Grundlage einer Fassung (edition.basis). Gleiche Grundlage heisst gleiche Zahlen.

import { files, hash } from "../plattform/index.js";

// Dieselben Marken, die das Modell liest (MARK in src/ahv_model/web_result.py)
const MARK = /\[\[(?:q [a-z_0-9]+ [a-z]+\d* \d{4}|m [a-z_0-9]+ [a-z]+\d*|need [a-z_0-9]+ [a-z]+\d* \d{4})\]\]/g;

/** Alle Marken für Zahlen des Modells in diesen Texten, jede einmal und in fester Reihenfolge. */
export const marksIn = (...texts) => [...new Set(texts.flatMap((text) => text.match(MARK) ?? []))].sort();

/**
 * Was es zum Rechnen braucht, ohne einen Satz der Person. Die Zusammenfassung zählt mit, denn auch darin kann eine Marke stehen. Bei Grafiken und Folien
 * ist es der ganze Inhalt: Dort wartet darum auch eine Fassung, in der nur Text neu ist.
 * @param {"proposal" | "chart" | "deck"} kind
 */
export function inputOf(kind, content, summary) {
  if (kind !== "proposal") return content;
  return {
    format: content.format,
    settings: content.settings,
    goal: { tests: content.goal.tests },
    steps: content.steps.map(({ id, levers, alternatives }) => ({
      id,
      levers,
      alternatives: alternatives.map((other) => ({ id: other.id, settings: other.settings })),
    })),
    marks: marksIn(JSON.stringify(content), summary),
  };
}

// Die Reihenfolge der Felder ändert keine Zahl. Die der Massnahmen schon, darum bleiben Listen, wie sie sind.
const sorted = (value) => {
  if (Array.isArray(value)) return value.map(sorted);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sorted(value[key])]),
  );
};

export const basisOf = (input) => hash(JSON.stringify(sorted(input)));

/**
 * Der Inhalt einer Fassung, wie ihn andere sehen. Beim Einreichen darf die Person die Zusammenfassung nochmals ändern. Im eingefrorenen Inhalt steht noch
 * die aus dem Entwurf, damit der Vergleich mit dem Entwurf stimmt. Hinaus geht nur die eingereichte, sonst bliebe Gestrichenes öffentlich.
 */
export function shownContent({ content, summary }) {
  const found = JSON.parse(content);
  return "summary" in found ? { ...found, summary } : found;
}

// ---- Einstellungen, die es gar nicht geben kann ----------------------------------------------------------------------------------------------------
//
// Ob eine Einstellung rechnet, sagt erst das Modell beim Freigeben. Hier fällt vorher weg, was der Rechner nie erzeugt: fremde Felder, in denen jemand
// eine Zahl versteckt, und Werte ausserhalb des Bereichs der Regler.

const isNumber = (value) => typeof value === "number" && Number.isFinite(value);
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const hasOnly = (value, keys) => isObject(value) && Object.keys(value).every((key) => keys.includes(key));
const isYear = (value) => Number.isInteger(value) && value >= 2000 && value <= 2200;

function fitsLever(setting, { range: [low, high] }) {
  const isInside = (value) => isNumber(value) && value >= low && value <= high;
  if (isNumber(setting)) return isInside(setting);
  if (!isObject(setting) || !Object.keys(setting).length) return false;
  if ("reform" in setting) {
    const isStage = (stage, more = []) =>
      hasOnly(stage, ["value", "start", "per_year", ...more]) &&
      isInside(stage.value) &&
      isYear(stage.start) &&
      (stage.per_year === undefined || stage.per_year === null || isNumber(stage.per_year));
    const { reform } = setting;
    const later = reform?.then ?? [];
    return hasOnly(setting, ["reform"]) && isStage(reform, ["then"]) && Array.isArray(later) && later.every((stage) => isStage(stage));
  }
  const near = setting.near === undefined ? [] : [setting.near].flat();
  return (
    hasOnly(setting, ["support", "near", "from_measured"]) &&
    (setting.support === undefined || isInside(setting.support)) &&
    (setting.from_measured === undefined || typeof setting.from_measured === "boolean") &&
    near.every((point) => hasOnly(point, ["year", "level"]) && isYear(point.year) && isInside(point.level))
  );
}

const ASSUMPTION = "assumption.";

/** Der erste Regler, dessen Wert der Rechner nie erzeugt, oder null. @param {Record<string, unknown>} values Regler -> Wert */
function wrongLever(values, { levers, assumptions }) {
  return (
    Object.entries(values).find(([name, setting]) => {
      if (name.startsWith(ASSUMPTION)) return !assumptions[name.slice(ASSUMPTION.length)]?.names.includes(setting);
      return !Object.hasOwn(levers, name) || !fitsLever(setting, levers[name]);
    })?.[0] ?? null
  );
}

/** Der Weg zur ersten Einstellung, die es nicht geben kann, zum Beispiel «settings.vat_ahv_standard_rate_points». Null, wenn alles möglich ist. */
export async function impossibleSetting(content) {
  const known = await files.json("daten/recht/regler.json");
  if (known === null) throw new Error("daten/recht/regler.json fehlt. Die Datei schreibt web/recht/bauen.py");
  const places = [
    ["settings", content.settings.values],
    ...content.steps.flatMap((step, index) => [
      [`steps.${index}.written_for`, step.written_for ?? {}],
      ...step.alternatives.map((other, place) => [`steps.${index}.alternatives.${place}.settings`, other.settings?.values ?? {}]),
    ]),
  ];
  for (const [place, values] of places) {
    const lever = wrongLever(values, known);
    if (lever !== null) return `${place}.${lever}`;
  }
  return null;
}

// Wie eine Stelle eines Vorschlags heisst, in Worten: für zwei Fassungen, für eine Notiz und für die Suche.

import { find } from "./bearbeiten.js";

const LISTS = ["steps", "alternatives", "evidence", "side_effects", "objections", "assumptions", "open"];
// Felder, die einen eigenen Namen haben. Alles andere heisst nach der Liste, in der es steht: Einwand, Beleg, offene Frage.
const FIELDS = [
  "title",
  "summary",
  "turning_point",
  "why",
  "affected",
  "why_not",
  "short",
  "at",
  "says",
  "because",
  "certainty",
  "answer",
  "comment",
  "url",
  "step",
];

/** Welche Stelle ist das? Zum Beispiel «Rentenalter 66: Warum so?». */
export function nameOfPath(t, content, path) {
  const rest = path[0] === "draft" ? path.slice(1) : path;
  const last = rest.at(-1);
  let name = "teil";
  if (rest[0] === "settings") name = rest[1] === "scenario" ? "szenario" : "regler";
  else if (rest[0] === "goal") name = "ziel";
  else if (FIELDS.includes(last)) name = last;
  else if (LISTS.includes(rest.at(last === "text" ? -3 : -2))) name = rest.at(last === "text" ? -3 : -2);
  const step = rest[0] === "steps" && rest.length > 2 ? content.steps.find(({ id }) => id === rest[1]) : null;
  return step?.title ? t("streit.bei", { titel: step.title, was: t(`stelle.${name}`) }) : t(`stelle.${name}`);
}

const MOST = 60;
/** Die ersten Wörter, ganz und ohne Satzzeichen am Schluss. */
const shortened = (text) => (text.length <= MOST ? text : `${text.slice(0, MOST - 2).replace(/[\s,.:]*\s\S*$/, "")} …`);

/** Wie ein Teil heisst: seine Art und seine ersten Wörter, zum Beispiel «Einwand: Wer körperlich arbeitet …». Null, wenn es ihn nicht gibt. */
export function nameOfPart(t, content, id) {
  if (id === "goal") return t("stelle.ziel");
  if (["summary", "turning_point", "ganzes"].includes(id)) return t(`stelle.${id}`);
  const found = find(content, id);
  if (!found) return null;
  const { title, text, short } = found.part;
  const words = title || text || short || "";
  const kind = t(`stelle.${found.kind}`);
  return words ? t("streit.bei", { titel: kind, was: shortened(words) }) : kind;
}

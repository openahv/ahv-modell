// Kopie von server/src/rahmen/formen.js, geschrieben von «npm run erzeugen». Nicht von Hand ändern.

// Prüft Anfragen und Antworten gegen die Formen aus der Schnittstelle (JSON Schema). Kann genau das, was schnittstelle.yaml benutzt, und bricht
// ab, wenn dort ein unbekanntes Wort steht. Ohne fremdes Paket, denn die üblichen erzeugen Code zur Laufzeit, und das verbietet Cloudflare.

import { FORMS } from "./aufrufe.js";

const MAX_PROBLEMS = 20;
const MAX_DEPTH = 40;
const KNOWN = new Set([
  "$ref",
  "type",
  "enum",
  "const",
  "properties",
  "required",
  "additionalProperties",
  "items",
  "minItems",
  "maxItems",
  "minLength",
  "maxLength",
  "pattern",
  "format",
  "minimum",
  "maximum",
  "allOf",
  "anyOf",
  "oneOf",
]); // prettier-ignore

const patterns = new Map();
function matches(pattern, text) {
  let expression = patterns.get(pattern);
  if (!expression) {
    expression = new RegExp(pattern, "u");
    patterns.set(pattern, expression);
  }
  return expression.test(text);
}

const typeOf = (value) => {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  return typeof value;
};
const fitsType = (wanted, actual) => wanted === actual || (wanted === "number" && actual === "integer");

// Zählt wie die Datenbank Zeichen und nicht Einheiten. Ein Bildzeichen ist eines, nicht zwei.
const longerThan = (text, limit) => text.length > limit && [...text].length > limit;
const shorterThan = (text, limit) => text.length < limit * 2 && [...text].length < limit;

const MAIL = /^[^\s@<>"(),:;\\[\]]+@[^\s@<>"(),:;\\[\]]+\.[^\s@<>"(),:;\\[\].]{2,}$/u;
const FORMATS = { email: (text) => MAIL.test(text) };

function checkText(form, value, note) {
  if (form.minLength !== undefined && shorterThan(value, form.minLength)) note(`kürzer als ${form.minLength}`);
  if (form.maxLength !== undefined && longerThan(value, form.maxLength)) note(`länger als ${form.maxLength}`);
  if (form.pattern !== undefined && !matches(form.pattern, value)) note("passt nicht zum Muster");
  if (form.format !== undefined) {
    if (!FORMATS[form.format]) throw new TypeError(`Unbekanntes Format ${form.format}`);
    if (!FORMATS[form.format](value)) note(`kein gültiges Format ${form.format}`);
  }
}

function checkObject(form, value, path, problems, depth) {
  const known = form.properties ?? {};
  for (const name of form.required ?? []) if (!Object.hasOwn(value, name)) problems.push({ field: join(path, name), reason: "fehlt" });
  for (const [name, inner] of Object.entries(value)) {
    if (Object.hasOwn(known, name)) check(known[name], inner, join(path, name), problems, depth + 1);
    else if (form.additionalProperties === false) problems.push({ field: join(path, name), reason: "gibt es nicht" });
    else if (typeof form.additionalProperties === "object") check(form.additionalProperties, inner, join(path, name), problems, depth + 1);
  }
}

const join = (path, name) => (path ? `${path}.${name}` : String(name));

function check(form, value, path, problems, depth) {
  if (problems.length >= MAX_PROBLEMS) return;
  if (depth > MAX_DEPTH) {
    problems.push({ field: path, reason: "zu tief verschachtelt" });
    return;
  }
  for (const word of Object.keys(form)) if (!KNOWN.has(word)) throw new TypeError(`Unbekanntes Wort ${word} in einer Form`);
  const note = (reason) => problems.push({ field: path, reason });
  if (form.$ref) {
    if (!FORMS[form.$ref]) throw new TypeError(`Unbekannte Form ${form.$ref}`);
    check(FORMS[form.$ref], value, path, problems, depth + 1);
  }
  for (const inner of form.allOf ?? []) check(inner, value, path, problems, depth + 1);
  for (const [word, wanted] of [
    ["anyOf", (count) => count > 0],
    ["oneOf", (count) => count === 1],
  ]) {
    if (!form[word]) continue;
    const results = form[word].map((inner) => problemsOf(inner, value, path, depth + 1));
    if (!wanted(results.filter((found) => !found.length).length)) {
      // Der Zweig mit den wenigsten Mängeln sagt am ehesten, was gemeint war.
      problems.push(...results.sort((a, b) => a.length - b.length)[0]);
      if (!problems.length) note("passt zu mehr als einer Form");
    }
  }
  if (form.type !== undefined) {
    const actual = typeOf(value);
    if (![form.type].flat().some((wanted) => fitsType(wanted, actual))) {
      note(`ist ${actual}, nicht ${[form.type].flat().join(" oder ")}`);
      return;
    }
  }
  if (form.enum !== undefined && !form.enum.includes(value)) note("keiner der erlaubten Werte");
  if (form.const !== undefined && form.const !== value) note("nicht der verlangte Wert");
  if (typeof value === "string") checkText(form, value, note);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) note("keine Zahl");
    if (form.minimum !== undefined && value < form.minimum) note(`kleiner als ${form.minimum}`);
    if (form.maximum !== undefined && value > form.maximum) note(`grösser als ${form.maximum}`);
  }
  if (Array.isArray(value)) {
    if (form.minItems !== undefined && value.length < form.minItems) note(`weniger als ${form.minItems} Einträge`);
    if (form.maxItems !== undefined && value.length > form.maxItems) note(`mehr als ${form.maxItems} Einträge`);
    else if (form.items) for (const [index, inner] of value.entries()) check(form.items, inner, join(path, index), problems, depth + 1);
  } else if (value !== null && typeof value === "object") checkObject(form, value, path, problems, depth);
}

/**
 * Was an einem Wert nicht stimmt. Leere Liste heisst: gut.
 * @returns {{ field: string, reason: string }[]} «field» ist der Weg zum Feld, zum Beispiel «interests.0.role»
 */
export function problemsOf(form, value, path = "", depth = 0) {
  const problems = [];
  check(form, value, path, problems, depth);
  return problems;
}

// Alle Felder, die eine Form nennt, auch über $ref und allOf hinweg, und welche davon da sein müssen. «open» heisst: Es darf auch anderes darin stehen.
function fieldsOf(form) {
  if (form.$ref) return fieldsOf(FORMS[form.$ref]);
  const parts = (form.allOf ?? []).map(fieldsOf);
  const properties = Object.assign({}, ...parts.map((part) => part.properties), form.properties);
  const named = parts.length > 0 || form.properties !== undefined;
  return {
    properties,
    needed: [...parts.flatMap((part) => part.needed), ...(form.required ?? Object.keys(form.properties ?? {}))],
    open: !named || (form.additionalProperties ?? false) !== false || parts.some((part) => part.open),
    each: typeof form.additionalProperties === "object" ? form.additionalProperties : null,
  };
}

function compareFields(form, value, path) {
  if (value === null || typeof value !== "object") return [];
  if (form.$ref) return compareFields(FORMS[form.$ref], value, path);
  const branches = form.anyOf ?? form.oneOf;
  if (branches) {
    // Es gilt der Zweig, zu dem der Wert passt. Passen mehrere, der mit den wenigsten Mängeln.
    const found = branches.filter((branch) => !problemsOf(branch, value).length).map((branch) => compareFields(branch, value, path));
    return found.sort((a, b) => a.length - b.length)[0] ?? [];
  }
  if (Array.isArray(value)) return form.items ? value.flatMap((inner, index) => compareFields(form.items, inner, join(path, index))) : [];
  const { properties, needed, open, each } = fieldsOf(form);
  const missing = needed.filter((name) => !Object.hasOwn(value, name)).map((name) => `${join(path, name)} fehlt`);
  const inside = Object.entries(value).flatMap(([name, inner]) => {
    if (Object.hasOwn(properties, name)) return compareFields(properties[name], inner, join(path, name));
    if (!open) return [`${join(path, name)} steht nicht darin`];
    return each ? compareFields(each, inner, join(path, name)) : [];
  });
  return [...missing, ...inside];
}

/**
 * Was an einer Antwort nicht stimmt. Strenger als problemsOf(): Ein Feld, das die Schnittstelle nicht nennt, ist ein Fehler. So fällt auf, wenn ein
 * Baustein aus Versehen mehr herausgibt, als er soll, zum Beispiel eine Mail-Adresse. Und nennt eine Form kein «required», müssen alle Felder da sein.
 * Wo der Inhalt frei ist, steht in der Schnittstelle «additionalProperties: true».
 * @returns {string[]}
 */
export function answerProblems(form, value) {
  const wrong = problemsOf(form, value).map(({ field, reason }) => `${field} ${reason}`);
  return [...new Set([...wrong, ...compareFields(form, value, "")])];
}

/**
 * Sucht in einem gelesenen JSON nach Dingen, die nie hineingehören, egal in welches Feld:
 * das Zeichen NUL (danach zählt SQLite nicht weiter, eine Längengrenze liesse sich so umgehen), halbe Zeichen, Steuerzeichen im Namen eines Feldes,
 * «__proto__» und eine Verschachtelung, die später jemanden zum Stolpern bringt.
 * @returns {string | null} der Weg zur Stelle oder null
 */
export function foreignIn(value) {
  const open = [[value, "", 0]];
  while (open.length) {
    const [entry, path, depth] = open.pop();
    if (depth > MAX_DEPTH) return path;
    if (typeof entry === "string" && (entry.includes("\0") || !entry.isWellFormed())) return path;
    if (entry === null || typeof entry !== "object") continue;
    for (const [name, inner] of Object.entries(entry)) {
      if (name === "__proto__" || /\p{Cc}/u.test(name) || !name.isWellFormed()) return join(path, "?");
      open.push([inner, join(path, name), depth + 1]);
    }
  }
  return null;
}

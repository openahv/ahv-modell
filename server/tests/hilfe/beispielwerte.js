// Macht aus einer Form der Schnittstelle einen Wert, der gerade passt. So lässt sich jeder Aufruf senden, ohne ihn von Hand aufzuschreiben.

import { FORMS } from "../../src/rahmen/aufrufe.js";

const BY_PATTERN = {
  "^[2-9A-HJKMNP-TV-Z]{6}$": "K7M2QX",
  "^([a-z][a-z0-9-]{2,39}|[2-9A-HJKMNP-TV-Z]{6})$": "beispielperson-a",
  "^[0-9]{6}$": "123456",
  "^[0-9a-f]{40}$": "a".repeat(40),
  "^[0-9a-f]{64}$": "b".repeat(64),
  "^https://": "https://beispiel.test/",
};

export function exampleOf(form) {
  if (form.$ref) return exampleOf(FORMS[form.$ref]);
  if (form.const !== undefined) return form.const;
  if (form.enum) return form.enum[0];
  if (form.allOf) return Object.assign({}, ...form.allOf.map(exampleOf));
  if (form.anyOf) return exampleOf(form.anyOf[0]);
  if (form.oneOf) return exampleOf(form.oneOf[0]);
  const type = [form.type].flat()[0];
  if (type === "object")
    return Object.fromEntries((form.required ?? []).map((name) => [name, form.properties?.[name] ? exampleOf(form.properties[name]) : {}]));
  if (type === "array") return Array.from({ length: form.minItems ?? 0 }, () => exampleOf(form.items));
  if (type === "integer" || type === "number") return form.minimum ?? 1;
  if (type === "boolean") return true;
  if (form.pattern) {
    if (!BY_PATTERN[form.pattern]) throw new Error(`Für das Muster ${form.pattern} fehlt ein Beispiel`);
    return BY_PATTERN[form.pattern];
  }
  if (form.format === "email") return "person@beispiel.test";
  return "x".repeat(Math.max(1, form.minLength ?? 1));
}

/** Die Adresse eines Aufrufs mit passenden Angaben, samt den verlangten nach dem Fragezeichen. */
export function pathOf(call) {
  const path = call.path.replace(/\{(\w+)\}/g, (_, name) => encodeURIComponent(exampleOf(call.params[name])));
  const query = Object.entries(call.query).filter(([, entry]) => entry.required);
  return query.length ? `${path}?${query.map(([name, entry]) => `${name}=${encodeURIComponent(exampleOf(entry.form))}`).join("&")}` : path;
}

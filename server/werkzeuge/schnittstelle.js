// Leitet src/rahmen/aufrufe.js aus schnittstelle.yaml ab. Die YAML-Datei selbst liest zur Laufzeit niemand, denn bei Cloudflare zählt jede
// Millisekunde. Der nachgestellte Server im Browser bekommt dieselbe Datei und dazu denselben Prüfer der Formen, als Kopie in
// web/static/js/plattform/attrappe/. So nimmt er genau das an und lehnt genau das ab, was der echte annimmt und ablehnt.
//
//   npm run erzeugen
//
// tests/rahmen/schnittstelle.test.js merkt, wenn jemand die YAML-Datei geändert und das hier vergessen hat.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const SOURCE = new URL("../schnittstelle.yaml", import.meta.url);
const TARGET = new URL("../src/rahmen/aufrufe.js", import.meta.url);
const CHECKER = new URL("../src/rahmen/formen.js", import.meta.url);
const BROWSER = new URL("../../web/static/js/plattform/attrappe/", import.meta.url);
const METHODS = ["get", "post", "put", "patch", "delete"];
const FORM = "#/components/schemas/";

export const readInterface = () => parse(readFileSync(SOURCE, "utf8"));

// Eine Form ohne Beschreibungen. Verweise nennen nur noch den Namen.
function lean(form) {
  if (Array.isArray(form)) return form.map(lean);
  if (form === null || typeof form !== "object") return form;
  if (form.$ref) {
    if (!form.$ref.startsWith(FORM)) throw new Error(`Unbekannter Verweis ${form.$ref}`);
    return { $ref: form.$ref.slice(FORM.length) };
  }
  const result = {};
  for (const [key, value] of Object.entries(form)) {
    if (key === "properties") result.properties = Object.fromEntries(Object.entries(value).map(([name, inner]) => [name, lean(inner)]));
    else if (key !== "description" && !key.startsWith("x-")) result[key] = lean(value);
  }
  return result;
}

const resolve = (document, entry) =>
  entry.$ref
    ? entry.$ref
        .slice(2)
        .split("/")
        .reduce((place, key) => place[key], document)
    : entry;

function callOf(document, path, method, operation) {
  const parameters = (operation.parameters ?? []).map((entry) => resolve(document, entry));
  const inPath = parameters.filter((entry) => entry.in === "path");
  const inQuery = parameters.filter((entry) => entry.in === "query");
  const body = operation.requestBody?.content?.["application/json"]?.schema;
  const answers = {};
  const errors = [];
  let stream = null;
  for (const [status, entry] of Object.entries(operation.responses)) {
    if (entry.$ref === "#/components/responses/Error") {
      errors.push(Number(status));
      continue;
    }
    const events = entry.content?.["text/event-stream"]?.schema;
    if (events) stream = lean(events);
    answers[status] = lean(entry.content?.["application/json"]?.schema ?? null);
  }
  const call = {
    id: operation.operationId,
    method: method.toUpperCase(),
    path,
    part: operation["x-part"],
    right: operation["x-right"],
    stage: operation["x-stage"],
    fresh: operation["x-fresh"] ?? false,
    own: operation["x-own"] ?? false,
    whenBlocked: operation["x-when-blocked"] ?? false,
    whenPaused: operation["x-when-paused"] ?? false,
    publicFrom: operation["x-public-from"] ?? null,
    limit: operation["x-limit"] ?? null,
    switch: operation["x-switch"] ?? null,
    maxBytes: operation["x-max-bytes"] ?? 32768,
    params: Object.fromEntries(inPath.map((entry) => [entry.name, lean(entry.schema)])),
    query: Object.fromEntries(inQuery.map((entry) => [entry.name, { required: entry.required ?? false, form: lean(entry.schema) }])),
    body: body ? lean(body) : null,
    answers,
    errors,
    stream,
  };
  for (const key of ["id", "part", "right", "stage"]) if (!call[key]) throw new Error(`${method} ${path}: ${key} fehlt`);
  const named = [...path.matchAll(/\{(\w+)\}/g)].map((match) => match[1]);
  if (named.join() !== Object.keys(call.params).join()) throw new Error(`${call.id}: Angaben im Pfad passen nicht zur Adresse`);
  return call;
}

const callsOf = (document) =>
  Object.entries(document.paths).flatMap(([path, operations]) =>
    Object.entries(operations)
      .filter(([method]) => METHODS.includes(method))
      .map(([method, operation]) => callOf(document, path, method, operation)),
  );

const lines = (entries) => entries.map((entry) => `  ${entry},`).join("\n");

/** Alles, was dieses Skript schreibt: Adresse der Datei -> Text. */
export function derivedFiles() {
  const calls = moduleText();
  const checker = readFileSync(CHECKER, "utf8").replaceAll("\r\n", "\n");
  return new Map([
    [TARGET, calls],
    [new URL("aufrufe.js", BROWSER), calls],
    [
      new URL("formen.js", BROWSER),
      `// Kopie von server/src/rahmen/formen.js, geschrieben von «npm run erzeugen». Nicht von Hand ändern.\n\n${checker}`,
    ],
  ]);
}

export function moduleText(document = readInterface()) {
  const calls = callsOf(document);
  const forms = Object.fromEntries(Object.entries(document.components.schemas).map(([name, form]) => [name, lean(form)]));
  return `// Erzeugt aus server/schnittstelle.yaml mit «npm run erzeugen». Nicht von Hand ändern.
/* eslint-disable */

export const VERSION = ${JSON.stringify(document.info.version)};

export const CALLS = [
${lines(calls.map((call) => JSON.stringify(call)))}
];

export const FORMS = {
${lines(Object.entries(forms).map(([name, form]) => `${name}: ${JSON.stringify(form)}`))}
};

export const LIMITS = {
${lines(Object.entries(document["x-limits"]).map(([name, limit]) => `${name}: ${JSON.stringify({ countedBy: limit.counted_by ?? "frame", rules: limit.rules })}`))}
};

export const SPACE = ${JSON.stringify(document["x-space"])};

export const STATUS = ${JSON.stringify(document.components.schemas.Error["x-status"])};
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = moduleText();
  for (const [target, content] of derivedFiles()) writeFileSync(target, content);
  console.log(`${text.match(/^ {2}\{"id"/gm).length} Aufrufe, ${Math.round(text.length / 1024)} kB nach src/rahmen/aufrufe.js`);
}

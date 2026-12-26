// Der nachgestellte Server. In der Vorschau (plattform: vorschau) beantwortet er jede Anfrage im Browser, mit erfundenen Personen. Nichts geht ins
// Netz. Was man eingibt, bleibt in diesem Fenster und ist weg, wenn man es schliesst.
//
// Adresse, Recht, Stufe und Form jedes Aufrufs kommen aus der Schnittstelle, genau wie beim Server. Was ein Aufruf tut, steht je Baustein in
// attrappe/<baustein>.js und gehört dessen Besitzer. Nur aufrufe.js und formen.js daneben sind erzeugt.
//
// Überall gilt: Der Code ist 123456, das Passwort ist egal. Wer man ist, wählt man in der Leiste der Vorschau (vorschau.js).

import { ACCOUNTS, MODEL, PEOPLE, PROPOSALS } from "./beispiele.js";
import { CALLS, STATUS } from "./attrappe/aufrufe.js";
import * as chat from "./attrappe/chat.js";
import * as dokumente from "./attrappe/dokumente.js";
import * as ergebnisse from "./attrappe/ergebnisse.js";
import { answerProblems, foreignIn, problemsOf } from "./attrappe/formen.js";
import * as grafiken from "./attrappe/grafiken.js";
import * as konten from "./attrappe/konten.js";
import * as meldungen from "./attrappe/meldungen.js";
import * as notizen from "./attrappe/notizen.js";
import * as oeffentlich from "./attrappe/oeffentlich.js";
import * as verwaltung from "./attrappe/verwaltung.js";
import { cleanAll } from "./zeichen.js";

const PARTS = [konten, dokumente, notizen, oeffentlich, grafiken, ergebnisse, chat, meldungen, verwaltung];
export const HANDLERS = Object.assign({}, ...PARTS.map((part) => part.handlers));

// ---- Werkzeuge für die Bausteine ----------------------------------------------------------------------------------------------------------------

/** So antwortet ein Baustein mit einem Fehler der Schnittstelle: `throw new Refusal("not_found")`. `body` ersetzt den Fehler durch einen Inhalt. */
export class Refusal extends Error {
  constructor(code, { field = null, retryAfter = null, task = null, body = null } = {}) {
    super(code);
    Object.assign(this, { code, field, retryAfter, task, body });
  }
}

/** Der Code, der überall gilt. */
export const CODE = "123456";

// Die Beispiele spielen im Frühling 2027. Vorher läuft die Uhr der Vorschau ab dem 1. Juni 2027.
const START = Date.parse("2027-06-01T08:00:00.000Z");
const opened = Date.now();
export const now = () => new Date(opened < START ? START + Date.now() - opened : Date.now()).toISOString();
export const inDays = (days, from = now()) => new Date(Date.parse(from) + days * 86_400_000).toISOString();

const LETTERS = "abcdefghijklmnopqrstuvwxyz234567";
const SIGNS = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; // ohne I, L, O und U, wie auf dem Server
const pick = (signs, length) => Array.from(crypto.getRandomValues(new Uint8Array(length)), (value) => signs[value % signs.length]).join("");
export const newId = () => pick(LETTERS, 26);
export const newCode = () => pick(SIGNS, 6);

/** Eine Seite einer Liste. Die Vorschau hat nie so viel, dass es eine zweite braucht. */
export const list = (items, more = {}) => ({ items, next: null, ...more });

// ---- Zustand ------------------------------------------------------------------------------------------------------------------------------------

const PLACE = "openahv.vorschau";
let state = null;

function fresh() {
  const start = {
    who: "", // Kennung der angemeldeten Person, leer heisst Besuch
    step: "full", // oder «first_step», solange der zweite Faktor fehlt
    needs: [],
    freshUntil: "", // bis dann gilt der zweite Faktor als frisch
    trouble: "", // Fehler, den jeder Aufruf liefert, zum Beispiel «paused» oder «offline»
    members: ACCOUNTS.map(({ id, name, role, verified = false, blocked = false }) => ({
      id,
      name,
      role,
      verified,
      blocked,
      email: `${id}@beispiel.test`,
      since: "2027-02-01T09:00:00.000Z",
    })),
  };
  for (const part of PARTS) part.seed?.(start, { MODEL, PEOPLE, PROPOSALS });
  return start;
}

function current() {
  if (state !== null) return state;
  try {
    state = JSON.parse(sessionStorage.getItem(PLACE));
  } catch {
    // Kein Speicher, zum Beispiel in Tests. Dann gilt der Zustand nur, solange die Seite offen ist.
  }
  state ??= fresh();
  return state;
}
function keep() {
  try {
    sessionStorage.setItem(PLACE, JSON.stringify(state));
  } catch {
    // siehe oben
  }
}

/** Wer man in der Vorschau ist und welche Störung gerade gespielt wird. Für vorschau.js und Tests. */
export const preview = {
  get who() {
    return current().who;
  },
  get trouble() {
    return current().trouble;
  },
  /**
   * @param {string} id Kennung aus ACCOUNTS, leer für einen Besuch
   * @param {{ step?: "full" | "first_step", needs?: string[], freshUntil?: string }} [more] mitten im Anmelden, oder der zweite Faktor ist frisch
   */
  be(id, { step = "full", needs = [], freshUntil = "" } = {}) {
    Object.assign(current(), { who: id, step, needs, freshUntil });
    keep();
  },
  /** @param {string} code Wort aus der Schnittstelle, «offline» oder leer */
  break(code) {
    current().trouble = code;
    keep();
  },
  reset() {
    state = fresh();
    keep();
  },
};

// ---- Verteilung, dieselben Schritte wie auf dem Server -----------------------------------------------------------------------------------------

function find(method, address) {
  const [path, query = ""] = address.split("?");
  const wanted = path.split("/");
  // Feste Teile gehen vor: /public/shared ist nie /public/{code}.
  const fitting = CALLS.filter((call) => call.method === method)
    .map((call) => ({ call, parts: call.path.split("/") }))
    .filter(({ parts }) => parts.length === wanted.length && parts.every((part, index) => part.startsWith("{") || part === wanted[index]))
    .sort((a, b) => a.call.path.split("{").length - b.call.path.split("{").length)[0];
  if (!fitting) throw new Refusal("not_found");
  const raw = {};
  for (const [index, part] of fitting.parts.entries()) if (part.startsWith("{")) raw[part.slice(1, -1)] = wanted[index];
  const search = new URLSearchParams(query);
  const twice = [...search.keys()].find((name, index, all) => all.indexOf(name) !== index);
  return { call: fitting.call, raw, query: Object.fromEntries(search), twice };
}

function check(call, member, stage) {
  const { trouble, step, needs, freshUntil } = current();
  if (trouble) throw new Refusal(trouble, { retryAfter: 60 });
  if (call.stage > stage) throw new Refusal("not_found");
  // Vor der Stufe aus x-public-from braucht auch Öffentliches ein Konto.
  const right = call.publicFrom && stage < call.publicFrom ? "member" : call.right;
  if (right === "visitor") return;
  if (!member) throw new Refusal("not_signed_in");
  if (step !== "full" && right !== "first_step") throw new Refusal("factor_missing");
  if (member.blocked && !call.whenBlocked) throw new Refusal("blocked");
  if (right === "verified" && !member.verified) throw new Refusal("not_verified");
  if (right === "team" && member.role !== "team") throw new Refusal("not_allowed");
  // Wer noch gar keinen zweiten Faktor hat, richtet den ersten ohne ihn ein.
  const setsUp = right === "first_step" && needs.includes("set_up_factor");
  if (call.fresh && !setsUp && !(step === "full" && freshUntil > now())) throw new Refusal("fresh_factor_needed");
}

function readPath(call, raw) {
  const path = {};
  for (const [name, form] of Object.entries(call.params)) {
    try {
      path[name] = decodeURIComponent(raw[name]);
    } catch {
      throw new Refusal("not_found"); // ein kaputtes %-Zeichen
    }
    const value = asWanted(form, path[name]);
    if (value === "" || foreignIn(value) !== null || problemsOf(form, value).length) throw new Refusal("not_found");
  }
  return path;
}

function checkInput(call, { query, twice }, body) {
  if (twice) throw new Refusal("invalid", { field: twice });
  for (const [name, value] of Object.entries(query))
    if (!call.query[name] || problemsOf(call.query[name].form, asWanted(call.query[name].form, value)).length)
      throw new Refusal("invalid", { field: name });
  for (const [name, entry] of Object.entries(call.query)) if (entry.required && !(name in query)) throw new Refusal("invalid", { field: name });
  if (call.body === null) {
    if (body !== null) throw new Refusal("invalid");
    return null;
  }
  if (new TextEncoder().encode(JSON.stringify(body)).length > call.maxBytes) throw new Refusal("too_large");
  const clean = cleanAll(body);
  const field = foreignIn(body) ?? problemsOf(call.body, clean)[0]?.field ?? null;
  if (field !== null) throw new Refusal("invalid", { field: field || null });
  return clean;
}
const asWanted = (form, text) => ([form.type].flat().includes("integer") && /^-?\d+$/.test(text) ? Number(text) : text);

// Eine falsche Antwort ist ein Fehler im nachgestellten Server und soll beim Bauen auffallen. Auch ein Feld zu viel ist falsch.
function checkOutput(call, status, body) {
  const form = call.answers[status];
  if (form === undefined) throw new TypeError(`${call.id}: Status ${status} steht nicht in der Schnittstelle`);
  const problems = form ? answerProblems(form, body) : body === null ? [] : ["hat einen Inhalt"];
  if (problems.length) throw new TypeError(`${call.id}, ${status}: Antwort passt nicht zur Schnittstelle: ${problems.join(", ")}`);
}

/** Wie eine Anfrage an den Server. Ruft nur api.js auf. */
export async function answer(method, address, body = null, stage = Number(globalThis.document?.body?.dataset.stufe ?? 3)) {
  // Ein echter Server braucht auch einen Augenblick. So fällt auf, wenn eine Seite das Warten vergisst.
  if (globalThis.document) await new Promise((resolve) => setTimeout(resolve, 150));
  let call = null;
  try {
    const found = find(method, address);
    call = found.call;
    const all = current();
    const member = all.members.find((entry) => entry.id === all.who) ?? null;
    check(call, member, stage);
    const input = body === null ? null : JSON.parse(JSON.stringify(body)); // wie über das Netz: was JSON nicht kennt, fällt weg
    const path = readPath(call, found.raw);
    const clean = checkInput(call, found, input);
    const result = (await HANDLERS[call.id]({ state: all, member, path, query: found.query, body: clean })) ?? null;
    const status = Number(Object.keys(call.answers).find((entry) => entry.startsWith("2")));
    if (result?.events) {
      keep();
      return { status, body: null, events: result.events };
    }
    checkOutput(call, status, result); // vor dem Merken, sonst bliebe eine falsche Antwort im Fenster
    keep();
    return { status, body: structuredClone(result) };
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    keep();
    if (error.body) {
      checkOutput(call, STATUS[error.code], error.body);
      return { status: STATUS[error.code], body: structuredClone(error.body) };
    }
    if (error.code === "offline") return { status: 502, body: null };
    return { status: STATUS[error.code], body: { error: { code: error.code, field: error.field, retry_after: error.retryAfter, task: error.task } } };
  }
}

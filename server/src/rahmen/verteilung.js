// Die Verteilung: Jede Anfrage an /api/v1/ geht durch dieselben Prüfungen in derselben Reihenfolge. Erst danach kommt ein Baustein an die Reihe.
// Alles stammt aus schnittstelle.yaml. Ein Baustein kann eine Prüfung also nicht vergessen.
//
//   1. Adresse      nur unter der eigenen, sonst 404
//   2. Bremse       eingebaut, vor jeder Datenbank
//   3. Aufruf       gibt es ihn, und ist seine Stufe schon offen?
//   4. Herkunft     bei allem, was etwas ändert
//   5. Riegel       und Notbremsen
//   6. Person       wer fragt, und darf sie das?
//   7. Form         Pfad, Angaben, Grösse, Inhalt
//   8. Grenze       aus x-limits
//   9. Baustein     und danach die Form der Antwort

import { cleanAll } from "../../../web/static/js/plattform/zeichen.js";
import { count, may, who } from "../kern/index.js";
import { brake, setup } from "../plattform/index.js";
import { reasonOf } from "../plattform/aufgaben.js";
import { DbError } from "../plattform/db.js";
import { isEvents, isReply } from "./antwort.js";
import { CALLS, LIMITS } from "./aufrufe.js";
import { ApiError } from "./fehler.js";
import { answerProblems, foreignIn, problemsOf } from "./formen.js";
import { API_HEADERS } from "./kopfzeilen.js";
import { checkSwitches } from "./schalter.js";

export const PREFIX = "/api/v1";
const COMMON_ERRORS = new Set([403, 404, 413, 422, 429, 503]); // kann jeder Aufruf geben, auch wenn es dort nicht eigens steht

const routes = CALLS.map((call) => {
  const names = [...call.path.matchAll(/\{(\w+)\}/g)].map((match) => match[1]);
  const pattern = new RegExp(`^${call.path.replace(/\{\w+\}/g, "([^/]+)")}$`);
  return { call, names, pattern };
}).sort((a, b) => a.names.length - b.names.length);

/** Der Aufruf zu Methode und Pfad ohne /api/v1, mit den rohen Angaben aus dem Pfad. */
export function findCall(method, path) {
  for (const { call, names, pattern } of routes) {
    if (call.method !== method) continue;
    const match = pattern.exec(path);
    if (match) return { call, raw: Object.fromEntries(names.map((name, index) => [name, match[index + 1]])) };
  }
  return null;
}

const wantsInteger = (form) => form.type === "integer";

function readPath(call, raw) {
  const result = {};
  for (const [name, form] of Object.entries(call.params)) {
    let value;
    try {
      value = decodeURIComponent(raw[name]);
    } catch {
      throw new ApiError("not_found");
    }
    if (wantsInteger(form) && /^\d{1,9}$/.test(value)) value = Number(value);
    // Eine Kennung, die nicht einmal die richtige Form hat, gibt es auch nicht.
    if (foreignIn(value) !== null || problemsOf(form, value).length) throw new ApiError("not_found");
    result[name] = value;
  }
  return result;
}

function readQuery(call, search) {
  const result = {};
  for (const [name, text] of search) {
    const entry = Object.hasOwn(call.query, name) ? call.query[name] : null;
    if (!entry || Object.hasOwn(result, name)) throw new ApiError("invalid", { field: name.slice(0, 60) });
    const value = wantsInteger(entry.form) && /^-?\d{1,9}$/.test(text) ? Number(text) : text;
    if (foreignIn(value) !== null || problemsOf(entry.form, value).length) throw new ApiError("invalid", { field: name });
    result[name] = value;
  }
  for (const [name, entry] of Object.entries(call.query)) if (entry.required && !(name in result)) throw new ApiError("invalid", { field: name });
  return result;
}

// Liest höchstens so viel, wie erlaubt ist. Mehr nimmt der Server gar nicht erst entgegen.
async function readBytes(request, limit) {
  if (Number(request.headers.get("Content-Length") ?? 0) > limit) throw new ApiError("too_large");
  if (!request.body) return "";
  const chunks = [];
  let size = 0;
  for await (const chunk of request.body) {
    size += chunk.byteLength;
    if (size > limit) throw new ApiError("too_large");
    chunks.push(chunk);
  }
  const all = new Uint8Array(size);
  chunks.reduce((start, chunk) => {
    all.set(chunk, start);
    return start + chunk.byteLength;
  }, 0);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(all);
  } catch {
    throw new ApiError("invalid");
  }
}

async function readBody(call, request) {
  if (!call.body) {
    // Ein Inhalt, den der Aufruf nicht kennt, wäre ein unbekanntes Feld.
    if ((await readBytes(request, call.maxBytes)).trim()) throw new ApiError("invalid");
    return null;
  }
  if (!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type") ?? "")) throw new ApiError("invalid");
  let body;
  try {
    body = JSON.parse(await readBytes(request, call.maxBytes));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("invalid");
  }
  const foreign = foreignIn(body);
  if (foreign !== null) throw new ApiError("invalid", { field: foreign.slice(0, 100) || null });
  const clean = cleanAll(body); // vor der Prüfung der Form, denn die Längen gelten für das, was gespeichert wird
  const [problem] = problemsOf(call.body, clean);
  if (problem) throw new ApiError("invalid", { field: problem.field.slice(0, 100) || null });
  return clean;
}

// Eine fremde Webseite kann im Browser einer angemeldeten Person Anfragen auslösen. Sie kann aber weder diese Kopfzeile noch unsere Herkunft setzen.
function checkOrigin(call, request, url) {
  const site = request.headers.get("Sec-Fetch-Site"); // sagt der Browser selbst, ältere schweigen. «none» heisst: von Hand eingetippt
  const fromHere = site === null || site === "same-origin" || (site === "none" && call.method === "GET");
  const meant = call.method === "GET" || (request.headers.get("Origin") === url.origin && request.headers.get("X-OpenAHV") === "1");
  if (!fromHere || !meant) throw new ApiError("wrong_origin");
}

function checkStage(call) {
  const { platform, stage } = setup();
  if (platform !== "on" || call.stage > stage) throw new ApiError("not_found");
}

/** Das Recht, das heute gilt: Vor der Stufe aus x-public-from braucht auch Öffentliches ein Konto. */
export const rightNow = (call) => (call.publicFrom !== null && setup().stage < call.publicFrom ? "member" : call.right);

async function identify(call, request, signIn) {
  const right = rightNow(call);
  // Ruht die Anmeldung, gibt es keine Sitzung. Wer eine bräuchte, bekommt «Pause» und nicht «bitte anmelden».
  if (!signIn && right !== "visitor") throw new ApiError("paused", { retryAfter: 300 });
  const member = signIn ? await who(request) : null;
  // Zwei Personen am selben Computer: Die Seite steht noch für die erste, angemeldet ist inzwischen die zweite. Was die Seite schickt, gehört ihr nicht.
  const meant = request.headers.get("X-Person");
  if (member !== null && meant !== null && meant !== member.id) throw new ApiError("not_allowed");
  may(member, { ...call, right });
  return member;
}

async function countLimit(call, { connection, member, body }) {
  if (!call.limit || LIMITS[call.limit].countedBy !== "frame") return;
  await count(call.limit, { connection, member: member?.id ?? null, all: true }, { puzzle: body?.task ?? null });
}

function firstStatus(call) {
  return Number(Object.keys(call.answers).find((status) => status.startsWith("2")));
}

// In Tests und auf dem Laptop fällt eine Antwort auf, die nicht zur Schnittstelle passt. Im Betrieb kostet die Prüfung nur Zeit.
function checkAnswer(call, status, body) {
  if (!(status in call.answers)) throw new TypeError(`${call.id}: Status ${status} steht nicht in der Schnittstelle`);
  const form = call.answers[status];
  if (form === null) {
    if (body !== null) throw new TypeError(`${call.id}: ${status} hat keinen Inhalt`);
    return;
  }
  const problems = answerProblems(form, JSON.parse(JSON.stringify(body)));
  if (problems.length) throw new TypeError(`${call.id}: Antwort passt nicht zur Schnittstelle: ${problems.join(", ")}`);
}

const json = (status, body, headers = {}) =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { ...API_HEADERS, ...(body === null ? {} : { "Content-Type": "application/json; charset=utf-8" }), ...headers },
  });

// Ist die Person weg, brechen die Bausteine mit diesem Fehler ab. Das ist keine Störung. Alles andere bleibt eine, auch wenn es im selben Moment geschieht.
const isLeaving = (error, { signal }) => signal.aborted && (error === signal.reason || error?.name === "AbortError");

function eventStream(call, source, leave) {
  const encoder = new TextEncoder();
  const iterator = source[Symbol.asyncIterator]();
  const stream = new ReadableStream({
    async pull(controller) {
      try {
        const { value, done } = await iterator.next();
        if (done) return controller.close();
        if (setup().strict) {
          const [problem] = problemsOf(call.stream, value);
          if (problem) throw new TypeError(`${call.id}: Ereignis passt nicht zur Schnittstelle: ${problem.field} ${problem.reason}`);
        }
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(value)}\n\n`));
      } catch (error) {
        if (isLeaving(error, leave)) return;
        report(call, error);
        controller.error(error);
      }
    },
    // Zuerst das Zeichen, dann erst das Ende: Wartet der Baustein gerade auf ein Stück, erreicht ihn return() nicht.
    cancel() {
      leave.abort();
      return iterator.return?.();
    },
  });
  return new Response(stream, { status: 200, headers: { ...API_HEADERS, "Content-Type": "text/event-stream; charset=utf-8" } });
}

function toResponse(call, result, leave) {
  if (isEvents(result)) return eventStream(call, result.source, leave);
  const answer = isReply(result)
    ? result
    : { status: result === undefined || result === null ? 204 : firstStatus(call), body: result ?? null, headers: {}, cookies: [] };
  if (setup().strict) checkAnswer(call, answer.status, answer.body);
  const response = json(answer.status, answer.body, answer.headers);
  for (const cookie of answer.cookies) response.headers.append("Set-Cookie", cookie);
  return response;
}

/** Schreibt eine Störung ins Protokoll des Servers. Nie Inhalt, Name, Mail, Kennung oder Anschluss. */
function report(call, error) {
  // Die erste Stelle im Baustein sagt mehr als die in der Datenbank, die jeder Fehler durchläuft.
  const places =
    String(error?.stack ?? "")
      .replaceAll("\\", "/")
      .match(/(?:src|tests)\/[\w/.-]+:\d+/g) ?? [];
  const place = places.find((entry) => !entry.startsWith("src/plattform/")) ?? places[0] ?? null;
  console.error(JSON.stringify({ what: "failed", call: call?.id ?? null, reason: reasonOf(error), place }));
}

// Was die Datenbank ablehnt und der Baustein nicht selbst abgefangen hat.
function fromDatabase(error) {
  if (error.kind === "rule" || error.kind === "unique") return new ApiError("conflict");
  // «reference»: Die Anfrage nennt etwas, das es nicht oder nicht mehr gibt, zum Beispiel einen gelöschten Vorschlag.
  if (error.kind === "form" || error.kind === "reference") return new ApiError("invalid");
  return new ApiError("unavailable", { retryAfter: 30 });
}

function errorResponse(call, error) {
  let known = error;
  if (!(error instanceof ApiError)) {
    report(call, error);
    if (setup().strict) throw error;
    known = error instanceof DbError ? fromDatabase(error) : new ApiError("unavailable", { retryAfter: 30 });
  }
  if (setup().strict && call && !call.errors.includes(known.status) && !COMMON_ERRORS.has(known.status)) {
    throw new TypeError(`${call.id}: Fehler ${known.status} (${known.code}) steht nicht in der Schnittstelle`);
  }
  const headers = known.retryAfter === null ? known.headers : { ...known.headers, "Retry-After": String(known.retryAfter) };
  return json(known.status, known.body(), headers);
}

/**
 * Beantwortet eine Anfrage an die Schnittstelle.
 * @param {Request} request
 * @param {{ parts: object, connection: string, later: (promise: Promise<unknown>) => void }} surroundings
 *   connection: Prüfwert des Anschlusses, nie die IP-Adresse. later: Arbeit, auf die die Antwort nicht wartet
 */
export async function answerCall(request, { parts, connection, later }) {
  const url = new URL(request.url);
  const found = findCall(request.method, url.pathname.slice(PREFIX.length));
  const call = found?.call ?? null;
  // Bricht ab, sobald die Person weg ist: Bevor die Antwort beginnt, sagt es die Anfrage, danach der Strom (eventStream).
  const leave = new AbortController();
  if (request.signal?.aborted) leave.abort();
  request.signal?.addEventListener("abort", () => leave.abort(), { once: true });
  try {
    if (!(await brake(connection))) throw new ApiError("too_many", { retryAfter: 60 });
    if (!call) throw new ApiError("not_found");
    checkStage(call);
    checkOrigin(call, request, url);
    const { signIn } = await checkSwitches(call);
    const member = await identify(call, request, signIn);
    const context = {
      call,
      path: readPath(call, found.raw),
      query: readQuery(call, url.searchParams),
      body: await readBody(call, request),
      // Eine Sitzung ohne zweiten Faktor ist nur ein erster Schritt. Wo sie nichts zu suchen hat, sieht der Baustein sie nicht als Person.
      member: member && (member.full || call.right === "first_step") ? member : null,
      firstStep: member && !member.full ? member : null,
      connection,
      origin: url.origin,
      header: (name) => request.headers.get(name),
      signal: leave.signal,
      later,
    };
    await countLimit(call, context);
    const run = parts[call.part]?.routes?.[call.id];
    if (!run) throw new ApiError("unavailable", { headers: { "X-Kommt-Noch": call.id } });
    return toResponse(call, await run(context), leave);
  } catch (error) {
    if (isLeaving(error, leave)) return new Response(null, { status: 499 }); // liest niemand mehr
    return errorResponse(call, error);
  }
}

// Der einzige Weg zum Server. Jeder Baustein ruft call() auf, keiner fetch(). Dateien der Seite holt daten.js.
//
//   const profile = await call("GET", "/profile");
//   const notes = await callAll("/notes");                 alle Seiten einer Liste
//   await call("PUT", `/notes/${id}`, note);
//   for await (const event of stream("/chat", question)) …
//
// Was schiefgeht, kommt als ApiError mit einem Wort aus der Schnittstelle (`error.code`), nie als etwas anderes. Antwortet kein Server oder etwas,
// das nicht der Server ist, heisst es «offline». Den Satz dazu gibt errorText() in bausteine.js.
//
// Zwei Dinge erledigt call() selbst: Verlangt der Server den zweiten Faktor nochmals, fragt es die Person und sendet danach dieselbe Anfrage. Verlangt
// er eine Rechenaufgabe, löst der Browser sie.
//
// In der Vorschau (plattform: vorschau) antwortet attrappe.js. Dann geht nichts ins Netz.

const LETTERS = "abcdefghijklmnopqrstuvwxyz234567";
/**
 * Zufällige Kennung für etwas Neues, zum Beispiel eine Notiz. Einmal erzeugen und bei jedem Versuch dieselbe senden. Kommt die Antwort nicht an,
 * legt der zweite Versuch so nie etwas doppelt an.
 */
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(26)), (value) => LETTERS[value % 32]).join("");

const PREFIX = "/api/v1";
const PATIENCE = 15_000; // Millisekunden

export class ApiError extends Error {
  /**
   * @param {string} code Wort aus der Schnittstelle oder «offline»
   * @param {{ status?: number, field?: string | null, retryAfter?: number | null, task?: string | null, current?: object | null }} [more]
   *   field: welches Feld bei «invalid». retryAfter: Sekunden. current: der Stand auf dem Server bei «conflict»,
   *   Kennung und Datum bei «gone»
   */
  constructor(code, { status = 0, field = null, retryAfter = null, task = null, current = null } = {}) {
    super(code);
    this.name = "ApiError";
    Object.assign(this, { code, status, field, retryAfter, task, current });
  }
}

/** Antwortet der nachgestellte Server? */
export const isPreview = () => globalThis.document?.body?.dataset.plattform === "vorschau";

function errorFrom(status, body) {
  const error = body?.error;
  if (typeof error?.code === "string")
    return new ApiError(error.code, { status, field: error.field, retryAfter: error.retry_after, task: error.task });
  // Zwei Geräte: Statt eines Fehlers kommt der Stand, der gerade gilt.
  if (status === 409 && body) return new ApiError("conflict", { status, current: body });
  // Gelöschtes: Statt eines Fehlers kommen Kennung und Datum.
  if (status === 410 && body) return new ApiError("gone", { status, current: body });
  return new ApiError("offline", { status });
}

async function askPreview(method, path, body, { signal }) {
  const { answer } = await import("./attrappe.js");
  const { status, body: content } = await answer(method, path, body);
  signal?.throwIfAborted();
  if (status >= 400) throw errorFrom(status, content);
  return content;
}

let person = null;
/**
 * Sagt, für wen diese Seite steht. Jede Anfrage trägt es mit, und der Server lehnt sie ab, wenn inzwischen jemand anderes angemeldet ist. Sonst landete
 * ein Entwurf, der in einem Fenster noch auf die Leitung wartet, im Konto der Person, die sich im anderen Fenster anmeldet. Ruft startPage() auf.
 */
export const standFor = (memberId) => {
  person = memberId;
};

function request(method, path, body, signal) {
  return fetch(PREFIX + path, {
    method,
    signal,
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    headers: {
      Accept: "application/json",
      ...(method === "GET" ? {} : { "X-OpenAHV": "1" }),
      ...(person === null ? {} : { "X-Person": person }),
      ...(body === null ? {} : { "Content-Type": "application/json" }),
    },
    body: body === null ? undefined : JSON.stringify(body),
  });
}

// Bricht ab, sobald eines der beiden abbricht. AbortSignal.any() fehlt in Browsern, die noch viele benutzen.
function either(...signals) {
  const both = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) both.abort(signal.reason);
    else signal.addEventListener("abort", () => both.abort(signal.reason), { once: true });
  }
  return both.signal;
}

async function askServer(method, path, body, { signal, patience }) {
  const limit = AbortSignal.timeout(patience);
  let response;
  let content = null;
  try {
    response = await request(method, path, body, signal ? either(signal, limit) : limit);
    // Steht der Server nicht, antwortet vielleicht die Startseite mit Status 200. Das ist keine Antwort.
    const isJson = (response.headers.get("Content-Type") ?? "").startsWith("application/json");
    if (response.status !== 204) content = isJson ? await response.json() : undefined;
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError("offline");
  }
  if (content === undefined) throw new ApiError("offline", { status: response.status });
  if (!response.ok) throw errorFrom(response.status, content);
  return content;
}

// Lässt sich ein Skript nicht nachladen, ist die Leitung weg. Für die Person ist das dasselbe wie ein fehlender Server.
const part = (loading) =>
  loading.catch(() => {
    throw new ApiError("offline");
  });

// Holt nach, was der Server verlangt. Gibt den neuen Inhalt der Anfrage zurück oder null, wenn es nichts zu tun gibt.
async function satisfy(error, body) {
  if (error.code === "fresh_factor_needed") {
    const { freshFactor } = await part(import("./konten/frisch.js"));
    return (await freshFactor()) ? { body } : null;
  }
  if (error.code === "task_needed" && error.task && body) {
    const { solvePuzzle } = await part(import("./raetsel.js"));
    // Löst dieser Browser sie nicht, bleibt es beim Fehler «task_needed». Dazu gibt es einen Satz.
    const task = await solvePuzzle(error.task).catch(() => null);
    return task && { body: { ...body, task } };
  }
  return null;
}

/**
 * Ruft die Schnittstelle auf.
 * @param {"GET" | "POST" | "PUT" | "PATCH" | "DELETE"} method
 * @param {string} path Adresse ohne /api/v1, zum Beispiel «/documents?kind=proposal». Teile aus Eingaben mit encodeURIComponent() schützen
 * @param {object | null} [body]
 * @param {{ signal?: AbortSignal, patience?: number }} [more] patience: Millisekunden bis «offline»
 * @returns {Promise<any>} gelesenes JSON, oder null, wenn die Antwort keinen Inhalt hat
 */
export async function call(method, path, body = null, { signal = null, patience = PATIENCE } = {}) {
  const ask = isPreview() ? askPreview : askServer;
  try {
    return await ask(method, path, body, { signal, patience });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.code === "not_signed_in") (await import("./sitzung.js")).forgetSignIn();
    const more = await satisfy(error, body);
    if (!more) throw error;
    return ask(method, path, more.body, { signal, patience });
  }
}

/**
 * Holt eine ganze Liste, auch wenn sie mehrere Seiten hat.
 * @param {string} path zum Beispiel «/notes»
 * @returns {Promise<object[]>}
 */
export async function callAll(path, more = {}) {
  const items = [];
  let cursor = null;
  do {
    const answer = await call("GET", cursor ? `${path}${path.includes("?") ? "&" : "?"}cursor=${encodeURIComponent(cursor)}` : path, null, more);
    items.push(...answer.items);
    cursor = answer.next;
  } while (cursor);
  return items;
}

const LAST = new Set(["done", "unknown"]); // damit endet eine Antwort

/**
 * Wie call(), aber die Antwort kommt Stück für Stück. Nur für die KI.
 * @returns {AsyncGenerator<object>} ein Ereignis nach dem anderen, Form ChatEvent. Bricht die Verbindung ab oder hört die Antwort mittendrin auf, endet es
 *   mit ApiError «offline». Eine halbe Antwort sieht so nie aus wie eine ganze
 */
export async function* stream(path, body, { signal = null, patience = PATIENCE } = {}) {
  if (isPreview()) {
    const { answer } = await import("./attrappe.js");
    const { status, body: content, events } = await answer("POST", path, body);
    if (status >= 400) throw errorFrom(status, content);
    yield* events;
    return;
  }
  // Die Geduld gilt nur bis zum Anfang der Antwort. Danach schreibt die KI so lange, wie sie braucht.
  const start = new AbortController();
  const timer = setTimeout(() => start.abort(), patience);
  let response;
  let refused = null;
  try {
    response = await request("POST", path, body, signal ? either(signal, start.signal) : start.signal);
    if ((response.headers.get("Content-Type") ?? "").startsWith("application/json")) refused = await response.json();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError("offline");
  } finally {
    clearTimeout(timer);
  }
  if (refused) throw errorFrom(response.status, refused);
  if (!response.ok || !(response.headers.get("Content-Type") ?? "").startsWith("text/event-stream"))
    throw new ApiError("offline", { status: response.status });
  // Mit einem Leser statt mit «for await», denn das kennt Safari bei einem Datenstrom nicht.
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  let finished = false;
  try {
    for (let piece = await reader.read(); !piece.done; piece = await reader.read()) {
      const parts = (rest + piece.value).split("\n\n");
      rest = parts.pop();
      for (const line of parts.filter((text) => text.startsWith("data: "))) {
        const event = JSON.parse(line.slice(6));
        finished ||= LAST.has(event.type);
        yield event;
      }
    }
    if (!finished) throw new ApiError("offline");
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError("offline");
  } finally {
    reader.cancel().catch(() => {}); // Hört die Seite früher auf zu lesen, hört auch der Server auf zu schreiben
  }
}

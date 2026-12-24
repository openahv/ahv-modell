// Ein Server mit einer kleinen Wissensbasis, der die KI eingeschaltet hat.

import { db } from "../../src/plattform/index.js";
import { FACTS, INDEX, PLACES, STAND } from "../fragen/beispielwissen.js";
import { newServer } from "../hilfe/server.js";

export { FACTS, PLACES, STAND };

export const FILES = {
  "daten/stand.json": JSON.stringify({ commit_short: STAND }),
  [`daten/wissen/index-${STAND}.json`]: JSON.stringify(INDEX),
  [`daten/wissen/chat-${STAND}.json`]: JSON.stringify(FACTS),
  ...Object.fromEntries(Object.entries(PLACES).map(([id, content]) => [`daten/wissen/${STAND}/${id}.json`, JSON.stringify(content)])),
};
// So fände ein echter Ordner die Datei über den Umweg «..». Keine Kennung darf dorthin führen
const DETOUR = { [`daten/wissen/${STAND}/../chat-${STAND}.json`]: JSON.stringify(PLACES["antwort.fonds_leer"]) };

/** Die Dateien der kleinen Wissensbasis für etwas, das im Browser läuft: Es holt sie mit fetch() von dieser Seite. Gibt zurück, was alles wiederherstellt. */
export function serveFiles() {
  const { fetch, document } = globalThis;
  globalThis.fetch = async (address) => {
    const file = FILES[String(address).replace(/^\//, "")];
    return new Response(file ?? "", { status: file ? 200 : 404 });
  };
  globalThis.document ??= { body: { dataset: { root: "/" } } };
  return () => {
    globalThis.fetch = fetch;
    if (document === undefined) delete globalThis.document;
  };
}

/** Ein Server mit eingeschalteter KI. provider: «cloudflare» oder «infomaniak». perDay: Antworten je Tag */
export async function newChat({ provider = "cloudflare", perDay = 120, isOn = true, ...more } = {}) {
  const server = await newServer({ stage: 1, files: { ...FILES, ...DETOUR }, ...more });
  await db.batch([
    ["UPDATE switch SET is_on = ? WHERE name = 'chat'", isOn ? 1 : 0],
    [
      "INSERT INTO setting (name, value, changed_at, changed_by) VALUES ('chat_provider', ?, '2027-01-01T00:00:00.000Z', 'system'), ('chat_per_day', ?, '2027-01-01T00:00:00.000Z', 'system')",
      provider,
      String(perDay),
    ],
  ]);
  let pass = null;
  return Object.assign(server, {
    async status() {
      const { body } = await server.call("GET", "/chat/status");
      pass ??= body.day_pass;
      return body;
    },
    /** Ein neues Fenster bekommt einen neuen Tagespass. */
    newWindow() {
      pass = null;
    },
    /** Erster Aufruf mit dem Tagespass dieses Fensters. */
    async plan(question, more = {}, options = {}) {
      if (pass === null) await this.status();
      return server.call("POST", "/chat/plan", { question, day_pass: pass, ...more }, options);
    },
    /** Zweiter Aufruf. Gibt die Ereignisse als Liste. */
    async ask(question, permit, more = {}, options = {}) {
      const answer = await server.call("POST", "/chat", { question, permit, knowledge: STAND, places: ["antwort.fonds_leer"], ...more }, options);
      return {
        ...answer,
        events: answer.body ? null : answer.text.split("\n\n").flatMap((line) => (line.startsWith("data: ") ? [JSON.parse(line.slice(6))] : [])),
      };
    },
    /** Beide Aufrufe. plan und reply: was die KI schreibt. */
    async both(question, reply, more = {}, plan = "FALL: frage\nSPRACHE: de\nWÖRTER: AHV-Fonds") {
      server.ai.answers.push(plan, reply);
      const { body } = await this.plan(question);
      return this.ask(question, body.permit, more);
    },
  });
}

export const counter = (name) => db.value("SELECT value FROM counter WHERE name = ? ORDER BY period DESC LIMIT 1", name);

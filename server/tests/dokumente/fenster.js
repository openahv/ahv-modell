// Ein Konto und mehrere Browser dazu, mit einer Uhr, die der Test stellt. Für alles, was zwei Geräte, verlorene Antworten und abgeschossene Fenster betrifft.

import { mock } from "node:test";
import { ApiError } from "../../../web/static/js/plattform/api.js";
import { windowStore } from "../../../web/static/js/plattform/arbeitsplatz/geraet.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";

/** Stellt die Uhr des Browsers auf Halt. Vor jeder Prüfung aufrufen, danach mock.timers.reset(). */
export const stopClock = () => mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.parse("2027-03-01T10:00:00.000Z") });

let running = 0; // Anfragen, die gerade unterwegs sind
/** Wartet, bis alles, was gerade läuft, fertig ist. Auf einem ausgelasteten Gerät dauert das länger, darum zählen Antworten und nicht Runden. */
export const quiet = async () => {
  for (let calm = 0; calm < 8; calm = running ? 0 : calm + 1) await new Promise((resolve) => setImmediate(resolve));
};
/** Lässt Zeit vergehen, im Browser und auf dem Server. */
export async function pass(milliseconds, step = 1000) {
  for (let left = milliseconds; left > 0; left -= step) {
    const now = Math.min(step, left);
    advanceClock({ seconds: now / 1000 });
    mock.timers.tick(now);
    await quiet();
  }
}

export async function start() {
  const server = await newServer({ stage: 2 });
  await addMember("p1");
  return {
    server,
    /**
     * Ein Browser. `line` sagt zu jeder Anfrage, was mit ihr geschieht: "" kommt an, "before" kommt nie an, "after" kommt an, aber die Antwort nicht.
     * Was auf dem Gerät liegt, überlebt jedes Fenster.
     */
    async browser({ own = true, entries = new Map() } = {}) {
      const browser = { entries, line: () => "", cookie: await signIn("p1", { ownDevice: own }), asked: 0 };
      browser.window = () => {
        const store = windowStore(entries);
        const life = { alive: true };
        const never = new Promise(() => {});
        const keyOf = (kind, id) => ["p1", kind, id];
        const device = {
          place: own ? "device" : "window",
          read: (kind, id) => store.read(keyOf(kind, id)),
          write: (kind, id, value) => (life.alive ? store.write(keyOf(kind, id), value) : never),
          erase: (kind, id) => (life.alive ? store.erase(keyOf(kind, id)) : never),
          list: async (kind) => (await store.keys()).filter(([, what]) => what === kind).map(([, , id]) => id),
        };
        const ask = async (...request) => {
          running += 1;
          const content = await answer(...request).finally(() => {
            running -= 1;
          });
          return life.alive ? content : never;
        };
        const answer = async (method, path, body = null) => {
          if (!life.alive) return null;
          browser.asked += 1;
          const trouble = browser.line(method, path);
          await new Promise((resolve) => setImmediate(resolve));
          if (trouble === "before") throw new ApiError("offline");
          const { status, body: content } = await server.call(method, path, body, { cookie: browser.cookie });
          if (!life.alive) return null;
          if (trouble === "after") throw new ApiError("offline");
          if (status < 400) return content;
          if (status === 409 && !content.error) throw new ApiError("conflict", { status, current: content });
          throw new ApiError(content.error.code, { status, field: content.error.field, retryAfter: content.error.retry_after });
        };
        const shoot = () => {
          life.alive = false;
        };
        return { device, ask, shoot };
      };
      return browser;
    },
    inAccount: async (id) => {
      const row = await db.one("SELECT * FROM document WHERE id = ?", id);
      return row && { ...row, content: JSON.parse(row.draft) };
    },
    history: async (id) =>
      (await db.all("SELECT content FROM document_snapshot WHERE document_id = ? ORDER BY revision", id)).map((row) => JSON.parse(row.content)),
  };
}

// Misst, was nur das laufende System zeigt: Rechenzeit, Antwortzeit, ob die Zeit etwas über fremde Konten verrät, ob die Grenze beim Passwort greift und
// welche Cookies wirklich hinausgehen. Legt dafür ein Konto an und löscht es am Schluss wieder. Mails gehen dabei keine hinaus.
//
// Die Rechenzeit sieht man von aussen nicht, die meldet nur Cloudflare selbst. Dafür hört der Befehl mit «wrangler tail» zu, solange er misst.

import { spawn } from "node:child_process";
import { setTimeout as pause } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { outside } from "../src/plattform/abruf.js";
import { clock, db, random } from "../src/plattform/index.js";
import { hashPassword } from "../src/plattform/passwort.js";
import { Refused } from "./abbruch.js";
import { settingsOf } from "./verbinden.js";

const TELLS_LESS_THAN = 50; // Millisekunden Unterschied, die niemand über das Netz sicher sieht
const WRONG_ALLOWED = 20; // x-limits.sign_in
const NAME = "messen-";
const clearCounters = () => db.run("DELETE FROM counter WHERE name LIKE 'sign_in:%'");
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const inMs = (value) => `${Math.round(value)} ms`;

/**
 * Liest die Ereignisse aus dem, was «wrangler tail --format json» schreibt, ob auf einer Zeile oder eingerückt über viele.
 * @param {(event: object) => void} take @returns {(text: string) => void} bekommt den Text, wie er kommt
 */
export function eventReader(take) {
  let [rest, open] = ["", ""];
  return (text) => {
    const lines = (rest + text).split("\n");
    rest = lines.pop();
    for (const line of lines) {
      if (!open && !line.startsWith("{")) continue; // Meldungen von wrangler selbst
      const whole = open ? line.startsWith("}") : line.trimEnd().endsWith("}");
      open += `${line}\n`;
      if (!whole) continue;
      const found = open;
      open = "";
      try {
        take(JSON.parse(found));
      } catch {
        // Eine kaputte Zeile kostet einen Messwert, mehr nicht
      }
    }
  };
}

/** Hört bei der Testumgebung zu. `times` bekommt die Rechenzeiten je Aufruf und Antwort, zum Beispiel «POST /session 401». */
function listen() {
  const times = new Map();
  const read = eventReader(({ cpuTime, event }) => {
    if (typeof cpuTime !== "number" || !event?.request) return;
    const name = `${event.request.method} ${new URL(event.request.url).pathname.replace("/api/v1", "")} ${event.response?.status ?? ""}`;
    times.set(name, [...(times.get(name) ?? []), cpuTime]);
  });
  // Direkt cli.js, denn unter Windows überlebte ein Kind von wrangler.js das Beenden
  const tool = fileURLToPath(new URL("../node_modules/wrangler/wrangler-dist/cli.js", import.meta.url));
  const child = spawn(process.execPath, ["--no-warnings", tool, "tail", "--env=test", "--format=json", "--ip=self"], {
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    stdio: ["ignore", "pipe", "ignore"],
  });
  child.stdout.setEncoding("utf8").on("data", read);
  child.on("error", () => {});
  return { times, stop: () => child.kill() };
}

async function newAccount() {
  const id = `${NAME}${random.id()}`;
  const [email, password, now] = [`${id}@beispiel.test`, random.token(), clock.now()];
  await db.batch([
    ["INSERT INTO auth_user (id, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, 1, ?, ?)", id, email, now, now],
    [
      "INSERT INTO auth_account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES (?, ?, 'credential', ?, ?, ?, ?)",
      random.id(),
      id,
      id,
      await hashPassword(password),
      now,
      now,
    ],
    ["INSERT INTO member (id, created_at) VALUES (?, ?)", id, now],
  ]);
  return { email, password };
}
const forgetAccount = () => db.batch([["DELETE FROM auth_user WHERE id LIKE ?", `${NAME}%`], ["DELETE FROM counter WHERE name LIKE 'sign_in:%'"]]);

/**
 * @param {{ origin: string, times: number, say: Function, watch?: { times: Map<string, number[]>, stop: Function } | null, most?: number, pace?: number, wait?: number, now?: () => number }} given
 *   watch: Rechenzeiten von Cloudflare. most: so viele Millisekunden erlaubt wrangler.jsonc. pace: Pause vor jeder Anfrage. wait: so lange warten wir auf Cloudflare.
 *   now: die Uhr, mit der wir messen. Im Test eine eigene, denn auf einem ausgelasteten Rechner schwankt jede echte
 * @returns {Promise<string[]>} was nicht passt
 */
export async function measure({ origin, times, say, watch = null, most = 0, pace = 0, wait = 30_000, now = () => performance.now() }) {
  const failed = [];
  const check = (good, text) => {
    say(`  ${good ? "gut        " : "PASST NICHT"}  ${text}`);
    if (!good) failed.push(text);
  };
  async function call(method, path, body = null, { cookie, patient = true } = {}) {
    for (;;) {
      await pause(pace);
      const headers = { Origin: origin, "X-OpenAHV": "1", ...(body && { "Content-Type": "application/json" }), ...(cookie && { Cookie: cookie }) };
      const started = now();
      const answer = await outside(`${origin}${path}`, { method, headers, body: body && JSON.stringify(body), redirect: "manual" });
      const text = await answer.text();
      const took = now() - started;
      if (answer.status === 429 && patient) {
        // Nur die Bremsen vor dem Server, unsere eigenen Zähler sind leer
        await pause(1000 * Math.min(60, Number(answer.headers.get("Retry-After")) || 11));
        continue;
      }
      return { status: answer.status, text, took, cookies: answer.headers.getSetCookie() };
    }
  }

  const first = await call("GET", "/api/v1/session").catch(() => null);
  if (first?.status !== 200 || !first.text.startsWith("{"))
    throw new Refused(
      `Unter ${origin} antwortet der Server nicht (${first?.status ?? "keine Verbindung"}). ${origin.startsWith("http:") ? "Zuerst in einem zweiten Fenster: npm run dev" : "Zuerst ausliefern: npm run ausliefern -- test"}`,
    );
  if (watch) for (const end = performance.now() + wait; !watch.times.size && performance.now() < end; ) await call("GET", "/api/v1/session");

  await forgetAccount(); // falls ein früherer Lauf mittendrin abbrach
  const { email, password } = await newAccount();
  const signIn = (address, secret, more) => call("POST", "/api/v1/session", { email: address, password: secret, own_device: false }, more);
  try {
    say("Cookies");
    const before = [first, await call("GET", "/"), await call("GET", "/anmelden"), await signIn(email, "ein falsches Passwort")];
    const early = before.flatMap((answer) => answer.cookies.map((entry) => entry.split("=")[0]));
    check(!early.length, `Vor dem Anmelden setzt niemand eines${early.length ? `, ausser: ${[...new Set(early)].join(", ")}` : ""}`);
    const inside = await signIn(email, password);
    const [session = ""] = inside.cookies;
    check(
      inside.status === 200 &&
        inside.cookies.length === 1 &&
        /^__Host-/.test(session) &&
        ["HttpOnly", "Secure", "SameSite=Lax"].every((part) => session.includes(part)),
      `Beim Anmelden kommt genau eines, für Skripte nicht lesbar und nur verschlüsselt (Antwort ${inside.status})`,
    );

    say("Verrät die Zeit, ob es zu einer Adresse ein Konto gibt?");
    const took = { known: [], unknown: [] };
    const answers = new Set();
    for (let round = 0; round < times; round += 1) {
      if (round % 8 === 0) await clearCounters(); // Nach 20 falschen Passwörtern wäre sonst Schluss
      for (const kind of round % 2 ? ["known", "unknown"] : ["unknown", "known"]) {
        const answer = await signIn(kind === "known" ? email : `niemand-${round}@beispiel.test`, "ein falsches Passwort");
        took[kind].push(answer.took);
        answers.add(`${answer.status} ${answer.text}`);
      }
    }
    const [known, unknown] = [median(took.known), median(took.unknown)];
    check(answers.size === 1, `Die Antwort ist immer dieselbe${answers.size === 1 ? "" : `, es gab: ${[...answers].join(" / ").slice(0, 300)}`}`);
    check(
      Math.abs(known - unknown) < TELLS_LESS_THAN,
      `Je ${times} Versuche: mit Konto ${inMs(known)}, ohne ${inMs(unknown)}. Der Unterschied muss unter ${TELLS_LESS_THAN} ms liegen`,
    );

    say("Grenze beim Passwort");
    await clearCounters();
    const guesses = [];
    for (let round = 0; round <= WRONG_ALLOWED; round += 1) guesses.push((await signIn(email, "ein falsches Passwort", { patient: false })).status);
    check(
      guesses.slice(0, -1).every((status) => status === 401) && guesses.at(-1) === 429,
      `${WRONG_ALLOWED} falsche gehen durch, danach ist Schluss (Antworten: ${[...new Set(guesses)].join(", ")})`,
    );
    const passkey = await call("POST", "/api/v1/session/passkey/start");
    check(passkey.status === 200, "Mit Passkey geht es trotzdem weiter");

    say("Antwortzeit");
    const cookie = session.split(";")[0];
    for (const [label, more] of [
      ["ohne Anmeldung", {}],
      ["angemeldet", { cookie }],
    ]) {
      const list = [];
      for (let round = 0; round < Math.min(20, times); round += 1) list.push((await call("GET", "/api/v1/session", null, more)).took);
      check(median(list) < 1000, `Eine kleine Anfrage ${label}: ${inMs(median(list))}, die langsamste ${inMs(Math.max(...list))}`);
    }

    if (watch) {
      say("Rechenzeit, von Cloudflare gemeldet");
      await pause(Math.min(wait, 5000)); // die letzten Meldungen kommen etwas später
      const list = [...watch.times].sort(([a], [b]) => a.localeCompare(b));
      for (const [name, all] of list)
        check(Math.max(...all) < most / 2, `${name}: ${inMs(median(all))}, höchstens ${inMs(Math.max(...all))} von ${most} (${all.length}-mal)`);
      if (!list.some(([name]) => name.startsWith("POST /session ")))
        check(
          false,
          "Cloudflare hat keine Rechenzeit gemeldet. Sie steht auch bei Cloudflare: «Workers & Pages», «openahv-test», «Metrics», «CPU time»",
        );
    }
  } finally {
    await forgetAccount();
  }
  return failed;
}

export const commands = {
  messen: {
    args: "[anzahl]",
    what: "misst am laufenden System Rechenzeit, Antwortzeit, die Grenze beim Passwort und die Cookies. Nie auf der echten Seite",
    async run({ args: [wanted = "100"], say, where, environment }) {
      if (where === "echt")
        throw new Refused(
          "Gemessen wird in der Testumgebung: --wo test. Der Befehl legt ein Konto an und leert die Zähler, das gehört nicht auf die echte Seite.",
        );
      const times = Number(wanted);
      if (!Number.isInteger(times) || times < 1 || times > 500) throw new Refused("Die Anzahl ist eine Zahl von 1 bis 500.");
      const origin = `${where === "lokal" ? "http" : "https"}://${environment.setup.hosts[0]}`;
      say(`Gemessen wird ${origin}. Das dauert ein paar Minuten.\n`);
      const watch = where === "test" ? listen() : null;
      const started = performance.now();
      // 260 ms Pause: So greift weder die eingebaute Bremse (300 in der Minute) noch die Regel vor dem Server (50 in 10 Sekunden)
      const failed = await measure({ origin, times, say, watch, most: settingsOf("echt").limits.cpu_ms, pace: where === "test" ? 260 : 0 }).finally(
        () => watch?.stop(),
      );
      say(`\nGemessen in ${Math.round((performance.now() - started) / 1000)} Sekunden. In dieser Ausgabe steht nichts Geheimes.`);
      if (failed.length)
        throw new Refused(
          `${failed.length === 1 ? "Ein Punkt passt" : `${failed.length} Punkte passen`} nicht. Bitte die ganze Ausgabe kopieren und Claude geben.`,
        );
      say("Alles passt.");
    },
  },
};

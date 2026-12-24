// Der Server, ohne zu wissen, wo er läuft. index.js (Cloudflare) und node.js (Laptop) rufen answer() und runSchedule() auf.

import * as chat from "./chat/index.js";
import * as dokumente from "./dokumente/index.js";
import * as ergebnisse from "./ergebnisse/index.js";
import * as grafiken from "./grafiken/index.js";
import * as konten from "./konten/index.js";
import * as meldungen from "./meldungen/index.js";
import * as notizen from "./notizen/index.js";
import * as oeffentlich from "./oeffentlich/index.js";
import { connectionKey } from "./plattform/anschluss.js";
import { runTasks, SCHEDULE, task } from "./plattform/aufgaben.js";
import { clock, db, setup } from "./plattform/index.js";
import { registerQueue } from "./plattform/warteliste.js";
import { LIMITS } from "./rahmen/aufrufe.js";
import { useParts } from "./rahmen/bausteine.js";
import { ApiError } from "./rahmen/fehler.js";
import { API_HEADERS } from "./rahmen/kopfzeilen.js";
import { isGateOpen } from "./rahmen/schalter.js";
import { answerPage } from "./rahmen/seiten.js";
import { answerCall, PREFIX } from "./rahmen/verteilung.js";
import * as verwaltung from "./verwaltung/index.js";

export const PARTS = { konten, dokumente, notizen, oeffentlich, ergebnisse, grafiken, chat, meldungen, verwaltung };
useParts(PARTS);

registerQueue();

const longestSpan = Math.max(...Object.values(LIMITS).flatMap(({ rules }) => rules.map((rule) => rule.seconds)));
task("zaehler", "hour", () =>
  db.batch([
    // Was zu einem Anschluss, einem Konto oder einer Adresse gehört, ist nach einem Tag wertlos und verschwindet. So bleibt nichts davon zurück.
    ["DELETE FROM counter WHERE period < ? AND name NOT LIKE '%:all'", clock.plus({ days: -1 }).slice(0, 16)],
    // Was für alle zusammen zählt, kennt niemanden. Es bleibt, solange eine Grenze es braucht, bei den Einladungen eine Woche.
    ["DELETE FROM counter WHERE period < ?", clock.plus({ seconds: -longestSpan }).slice(0, 16)],
  ]),
);

const nothingHere = () =>
  new Response(JSON.stringify(new ApiError("not_found").body()), {
    status: 404,
    headers: { ...API_HEADERS, "Content-Type": "application/json; charset=utf-8" },
  });

// Jede hochgeladene Fassung bekommt bei Cloudflare eine eigene Adresse. Dort und unter jeder anderen fremden Adresse gibt es nichts zu lesen.
const ownHost = (host) => setup().hosts.includes(host) || setup().hosts.includes("*");

/**
 * Beantwortet eine Anfrage.
 * @param {Request} request
 * @param {{ address: string, later: (promise: Promise<unknown>) => void, parts?: object }} surroundings address: IP-Adresse, wird hier sofort zum Prüfwert
 */
export async function answer(request, { address, later, parts = PARTS }) {
  const url = new URL(request.url);
  if (!ownHost(url.host)) return nothingHere();
  const connection = await connectionKey(address);
  if (url.pathname.startsWith(`${PREFIX}/`)) return answerCall(request, { parts, connection, later });
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return nothingHere();
  return answerPage(request, { parts, connection });
}

/**
 * Führt aus, was zu einem Zeitplan aus aufgaben.js gehört. Ist der Riegel zu, spielt gerade jemand eine Sicherung zurück. Dann ruht alles, sonst gingen
 * die Mails von damals nochmals hinaus, und Aufgaben löschten, bevor die Löschliste gelaufen ist.
 */
export async function runSchedule(cron) {
  const [every] = Object.entries(SCHEDULE).find(([, plan]) => plan === cron) ?? [];
  if (!every) throw new TypeError(`Unbekannter Zeitplan ${cron}`);
  return setup().platform === "on" && (await isGateOpen()) ? runTasks(every) : [];
}

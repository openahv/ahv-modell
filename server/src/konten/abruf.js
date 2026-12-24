// Holt eine Seite, deren Adresse jemand eingetippt hat, für den «Link zurück». Ohne Schutz liesse sich unser Server so als Werkzeug gegen andere
// benutzen: gegen interne Adressen, mit riesigen Antworten oder mit endlosen Weiterleitungen.
//
// Erlaubt ist nur https an einen öffentlichen Namen, höchstens drei Weiterleitungen, jede neu geprüft, fünf Sekunden und ein Megabyte.
// Dass ein öffentlicher Name auf eine interne Nummer zeigt, verhindert Cloudflare selbst. Zieht der Server um, muss das der neue Ort tun.

import { outside } from "../plattform/abruf.js";
import { setup } from "../plattform/index.js";

const MOST_BYTES = 1_000_000;
const MOST_HOPS = 3;
const PATIENCE = 5000; // Millisekunden für alles zusammen

// Endungen, die nie ins öffentliche Netz führen (RFC 6761, RFC 6762, RFC 8375 und was Router so benutzen)
const INTERNAL = /(?:^|\.)(?:localhost|local|internal|intranet|lan|home|corp|private|test|example|invalid|onion|arpa|alt)$/;

/**
 * Prüft und vereinheitlicht eine Adresse. Gibt null zurück, wenn wir sie nicht holen.
 * @param {string} text wie eingetippt, «https://» darf fehlen
 */
export function publicUrl(text) {
  const wanted = /^[a-z][a-z0-9+.-]*:/i.test(text.trim()) ? text.trim() : `https://${text.trim()}`;
  if (wanted.length > 500 || !URL.canParse(wanted)) return null;
  const url = new URL(wanted);
  const host = url.hostname;
  if (url.protocol !== "https:" || url.port !== "" || url.username !== "" || url.password !== "") return null;
  // new URL() macht aus jeder Schreibweise einer Nummer (0x7f.1, 2130706433) vier Zahlen mit Punkten. Darum genügt hier der Blick auf die Endung.
  if (host.length > 253 || !/^(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(host)) return null;
  if (INTERNAL.test(host)) return null;
  url.hash = "";
  return url;
}

const ownHost = (host) => setup().hosts.some((own) => own !== "*" && (host === own || host.endsWith(`.${own}`)));

async function readText(answer) {
  const chunks = [];
  let size = 0;
  for await (const chunk of answer.body ?? []) {
    size += chunk.byteLength;
    chunks.push(chunk);
    if (size > MOST_BYTES) break; // Der Anfang genügt, mehr nimmt der Server nicht entgegen
  }
  const all = new Uint8Array(size);
  let start = 0;
  for (const chunk of chunks) {
    all.set(chunk, start);
    start += chunk.byteLength;
  }
  return new TextDecoder().decode(all.subarray(0, MOST_BYTES));
}

/**
 * Holt eine Seite als Text.
 * @param {URL | string} address
 * @param {{ accept?: string }} [options]
 * @returns {Promise<{ state: "read", text: string, host: string } | { state: "missing" } | { state: "closed" }>}
 *   missing: gibt es nicht. closed: gibt es, aber wir dürfen sie nicht lesen, dann schaut ein Mensch nach
 */
export async function pageOf(address, { accept = "text/html,application/xhtml+xml" } = {}) {
  const signal = AbortSignal.timeout(PATIENCE);
  let url = publicUrl(String(address));
  for (let hop = 0; hop <= MOST_HOPS; hop += 1) {
    if (!url || ownHost(url.hostname)) return { state: "missing" }; // Auf unserer eigenen Seite stünde der Link immer
    let answer;
    try {
      answer = await outside(url.href, {
        redirect: "manual",
        signal,
        headers: { Accept: accept, "User-Agent": "OpenAHV/1.0 (prueft einen Link zurueck)" },
      });
    } catch (error) {
      return { state: error?.name === "TimeoutError" || error?.name === "AbortError" ? "closed" : "missing" };
    }
    if (answer.status >= 300 && answer.status < 400) {
      const next = answer.headers.get("Location");
      await answer.body?.cancel();
      url = next && URL.canParse(next, url) ? publicUrl(new URL(next, url).href) : null;
      continue;
    }
    if (!answer.ok) {
      await answer.body?.cancel();
      return { state: [401, 403, 405, 406, 429, 500, 502, 503, 999].includes(answer.status) ? "closed" : "missing" };
    }
    try {
      return { state: "read", text: await readText(answer), host: url.hostname };
    } catch {
      return { state: "closed" };
    }
  }
  return { state: "missing" };
}

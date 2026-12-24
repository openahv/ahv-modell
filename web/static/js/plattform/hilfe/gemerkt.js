// Was dieses Gerät über eigene Meldungen weiss: Kennung und Schlüssel, nie den Text. Ein Cookie braucht es dafür nicht, und der Server erfährt davon erst,
// wenn jemand die Hilfe oder «Meine Meldungen» öffnet.

import { call } from "../api.js";

const PLACE = "openahv.meldungen";
const MOST = 50; // so viele Stände gibt der Server auf einmal

/** @returns {{ code: string, secret: string, kind: string, at: string }[]} die neuste zuerst */
export function remembered() {
  try {
    const list = JSON.parse(localStorage.getItem(PLACE));
    return Array.isArray(list) ? list.filter((entry) => entry?.code && entry.secret) : [];
  } catch {
    return [];
  }
}

function write(list) {
  try {
    if (list.length) localStorage.setItem(PLACE, JSON.stringify(list.slice(0, MOST)));
    else localStorage.removeItem(PLACE);
  } catch {
    // Der Browser erlaubt das Speichern nicht. Der Link gilt trotzdem
  }
}

export const forget = (code) => write(remembered().filter((entry) => entry.code !== code));
export const remember = (entry) => write([entry, ...remembered().filter(({ code }) => code !== entry.code)]);

/**
 * Der Stand aller gemerkten Meldungen. Was es nicht mehr gibt, fehlt darin.
 * @returns {Promise<Map<string, { state: string, new_answer: boolean }>>}
 */
export async function statesOf(list = remembered()) {
  if (!list.length) return new Map();
  const { items } = await call("POST", "/tickets/states", { items: list.map(({ code, secret }) => ({ code, secret })) });
  return new Map(items.map((item) => [item.code, item]));
}

/** Die Adresse einer Meldung. Was nach dem «#» steht, erfährt kein Server. */
export const addressOf = ({ code, secret }) => `/meldung#${code}.${secret}`;

// ---- Entwurf --------------------------------------------------------------------------------------------------------------------------------

// Wer das Fenster schliesst oder die Seite wechselt, findet seinen Text wieder, solange dieses Fenster des Browsers offen ist.
const DRAFT = "openahv.meldung";

/** Der angefangene Text zu genau diesem Weg und dieser Stelle, sonst null. */
export function draftFor(what, spot) {
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT));
    return draft?.what === what && draft.spot === spot ? draft : null;
  } catch {
    return null;
  }
}
export function keepDraft(draft) {
  try {
    if (draft?.body) sessionStorage.setItem(DRAFT, JSON.stringify(draft));
    else sessionStorage.removeItem(DRAFT);
  } catch {
    // Ohne Speicher bleibt der Text, solange das Fenster offen ist
  }
}

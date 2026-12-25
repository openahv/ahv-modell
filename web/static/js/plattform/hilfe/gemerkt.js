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

/** @returns {boolean} ob es geklappt hat. Manche Browser erlauben das Speichern nicht. Der Link gilt trotzdem */
function write(list) {
  try {
    if (list.length) localStorage.setItem(PLACE, JSON.stringify(list.slice(0, MOST)));
    else localStorage.removeItem(PLACE);
    return true;
  } catch {
    return false;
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

// ---- Angefangene Texte ------------------------------------------------------------------------------------------------------------------------

// Wer das Fenster schliesst oder die Seite wechselt, findet seinen Text wieder, solange dieses Fenster des Browsers offen ist. Jeder Weg und jede Stelle hat
// einen eigenen Platz. Wer zwischendurch etwas anderes öffnet, verliert nichts.
const DRAFTS = "openahv.entwuerfe";
const MOST_DRAFTS = 5;

const isSame = (a, b) =>
  a.what === b.what && a.spot === b.spot && (a.first ?? "") === (b.first ?? "") && (a.chat?.question ?? "") === (b.chat?.question ?? "");

/** Alle angefangenen Texte, der neuste zuerst. */
export function drafts() {
  try {
    const list = JSON.parse(sessionStorage.getItem(DRAFTS));
    return Array.isArray(list) ? list.filter((entry) => entry?.body) : [];
  } catch {
    return [];
  }
}
/** @param {{ what: string, spot: string, chat?: object | null, first?: string | null }} place Weg und Stelle, bei einer Antwort der KI auch die Frage */
export const draftFor = (place) => drafts().find((entry) => isSame(entry, place)) ?? null;

/** Ein leerer Text gibt nur seinen eigenen Platz frei. */
export function keepDraft(draft) {
  const others = drafts().filter((entry) => !isSame(entry, draft));
  const list = draft.body?.trim() ? [draft, ...others].slice(0, MOST_DRAFTS) : others;
  try {
    if (list.length) sessionStorage.setItem(DRAFTS, JSON.stringify(list));
    else sessionStorage.removeItem(DRAFTS);
  } catch {
    // Ohne Speicher bleibt der Text, solange das Fenster offen ist
  }
}

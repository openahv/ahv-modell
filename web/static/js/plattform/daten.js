// Dateien, die der Bau nach daten/ schreibt. Jede holt diese Seite nur einmal.
//
//   const fact = await loadData("fakten/wer-bezahlt-die-ahv");
//
// loadJson() in ../kern.js tut dasselbe für die heutige Seite. Hier hilft ein zweiter Versuch, wenn der erste an der Leitung scheiterte.

import { ApiError } from "./api.js";

const cache = new Map();

async function load(name) {
  let status;
  try {
    const response = await fetch(`${document.body.dataset.root ?? "/"}daten/${name}.json`);
    status = response.status; // 404 heisst: Der Name stimmt nicht, oder der Bau schrieb die Datei nicht
    if (response.ok) return await response.json();
  } catch {
    // Keine Leitung, oder sie brach mittendrin ab
  }
  throw new ApiError("offline", { status });
}

/**
 * @param {string} name Pfad in daten/, ohne Endung
 * @returns {Promise<any>} gelesenes JSON. Kommt die Datei nicht an, wirft es ApiError «offline», und der nächste Aufruf versucht es nochmals
 */
export function loadData(name) {
  if (!cache.has(name)) {
    const loading = load(name);
    cache.set(name, loading);
    loading.catch(() => cache.delete(name));
  }
  return cache.get(name);
}

const pages = new Map();
/**
 * Lädt eine Seite von OpenAHV zum Lesen, ohne sie zu öffnen, zum Beispiel um zu sehen, ob ein Satz noch dasteht.
 * @param {string} name Pfad ohne Endung, zum Beispiel «entscheide/C-1-rentenalter»
 * @returns {Promise<Document | null>} null, wenn sie nicht lädt. Der nächste Aufruf versucht es nochmals
 */
export async function loadPage(name) {
  if (!pages.has(name)) {
    const response = await fetch(`${document.body.dataset.root ?? "/"}${name}.html`).catch(() => null);
    if (!response?.ok) return null;
    pages.set(name, new DOMParser().parseFromString(await response.text(), "text/html"));
  }
  return pages.get(name);
}

// VORLÄUFIG (131): rechnet nicht. Gibt das abgelegte Ergebnis des Beispiels zurück, das dieselbe Einstellung hat, sonst das von Beispielperson G.
// Die Datei mit den Beispielen fehlt auf der echten Seite. Dort heisst es darum «unavailable», und nie steht eine erfundene Zahl da.

import { ApiError } from "../api.js";

/**
 * Rechnet einen Vorschlag mit dem Modell im Browser: drei Szenarien, jede Massnahme für sich, «Wer zahlt?» und den Weg ins Recht.
 * @param {object} content Inhalt eines Vorschlags (Content, format 1)
 * @param {{ signal?: AbortSignal, onProgress?: (share: number) => void }} [options] onProgress: 0 bis 1
 * @returns {Promise<{ card: object, result: object }>} Formen Card und Result
 */
export async function computeResult(content, { signal = null, onProgress = null } = {}) {
  const { MODEL, PROPOSALS } = await import("../beispiele.js").catch(() => {
    throw new ApiError("unavailable");
  });
  for (const share of [0.3, 0.7, 1]) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    signal?.throwIfAborted();
    onProgress?.(share);
  }
  const wanted = JSON.stringify(content.settings);
  const example = PROPOSALS.find((proposal) => JSON.stringify(proposal.content.settings) === wanted) ?? PROPOSALS.at(-1);
  return structuredClone({ card: example.card, result: { ...example.result, model: MODEL, computed_at: new Date().toISOString() } });
}

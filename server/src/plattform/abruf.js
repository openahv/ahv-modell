// Der einzige Weg vom Server hinaus ins Netz, ausser Mail und KI. Zwei Stellen brauchen ihn: der Abgleich mit gestohlenen Passwörtern und der «Link zurück»
// bei der Bestätigung einer Person. Tests setzen hier einen Ersatz ein und kommen so nie ins Netz.

let fetcher = (...request) => globalThis.fetch(...request);

/** Holt eine Adresse. Wer eine Adresse holt, die jemand eingetippt hat, benutzt nicht das hier, sondern pageOf() aus konten/abruf.js. */
export const outside = (url, options) => fetcher(url, options);

/** Nur für Tests: ersetzt das Netz. Ohne Angabe gibt es keines, und jeder Versuch scheitert. */
export function setOutside(replacement = null) {
  fetcher =
    replacement ??
    (async (url) => {
      throw new Error(`Kein Netz im Test: ${new URL(url).host}`);
    });
}

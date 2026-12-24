// Prüft, was in einer Meldung steht.
//
// AHV-Nummern braucht hier niemand. Der Browser sendet einen Text damit gar nicht erst, und der Server nimmt ihn nicht an. Beide benutzen diese Datei.

const AHV_NUMBER = /\b756[.\s-]?\d{4}[.\s-]?\d{4}[.\s-]?\d{2}\b/;

export const hasAhvNumber = (text) => AHV_NUMBER.test(text);

/** Der Text ohne AHV-Nummern. */
export const withoutAhvNumbers = (text) => text.replace(new RegExp(AHV_NUMBER, "g"), "").replace(/ {2,}/g, " ").trim();

/** Steht darin Fassung und Kennung des Modells, so wie unsere Seite sie schreibt? */
export const isOwnModel = (text) => /^\d{1,3}\.\d{1,3}\.\d{1,3}, [0-9a-f]{7}$/.test(text ?? "");

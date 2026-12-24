// Angaben, die nie an die KI gehen: AHV-Nummer, Telefonnummer, Mailadresse, Kontonummer. Der Browser sendet eine solche Frage gar nicht erst, und der
// Server nimmt sie nicht an. Beide benutzen diese Datei.

const PATTERNS = [
  ["mail", /[^\s@<>(),;:]+@[^\s@<>(),;:]+\.[a-z]{2,}/i],
  ["ahv", /\b756[.\s-]?\d{4}[.\s-]?\d{4}[.\s-]?\d{2}\b/],
  ["iban", /\b[a-z]{2}\d{2}(?:\s?[a-z0-9]{4}){3,7}(?:\s?[a-z0-9]{1,3})?\b/i],
  ["phone", /(?<![\d.,'’])(?:(?:\+|00)\d{2}[\s()/.-]*(?:0[\s()/.-]*)?|0)[1-9]\d[\s/.-]?\d{3}[\s/.-]?\d{2}[\s/.-]?\d{2}(?![\d%])/],
];

/** Welche Art von persönlicher Angabe ein Text enthält, sonst null. */
export const personalIn = (text) => PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;

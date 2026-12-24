// Angaben, die nie an die KI gehen: AHV-Nummer, Telefonnummer, Mailadresse, Kontonummer. Der Browser sendet eine solche Frage gar nicht erst, und der
// Server nimmt sie nicht an. Beide benutzen diese Datei.

const PATTERNS = [
  ["mail", /[^\s@<>(),;:]+@[^\s@<>(),;:]+\.[a-z]{2,}/i],
  ["ahv", /\b756[.\s-]{0,3}\d{4}[.\s-]{0,3}\d{4}[.\s-]{0,3}\d{2}\b/],
  ["iban", /\b[a-z]{2}\d{2}(?:\s?[a-z0-9]{4}){3,7}(?:\s?[a-z0-9]{1,3})?\b/i],
  // Neun Ziffern nach der Null oder der Landeszahl, egal wie sie gruppiert sind: 079 123 45 67, (079) 123 45 67, 079 / 12 34 567. Dazu Nummern anderer Länder
  [
    "phone",
    /(?<![\d.,'’])(?:(?:\+|00)\d{2}[\s()/.-]*(?:0[\s()/.-]*)?|0)[1-9](?:[\s()/.-]{0,3}\d){8}(?![\d%])|\+[1-9]\d{0,2}(?:[\s()/.-]{0,3}\d){7,12}(?![\d%])/,
  ],
];

/** Welche Art von persönlicher Angabe ein Text enthält, sonst null. */
export const personalIn = (text) => PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;

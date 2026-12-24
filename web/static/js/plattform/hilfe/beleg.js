// Die Kopie der gemeldeten Stelle. Sonst fehlte der Beleg, wenn jemand ändert oder löscht. Der Server und der nachgestellte Server legen sie gleich ab.

const LONGEST = 20_000; // Zeichen, wie in der Datenbank

/** Alle Sätze in einem Inhalt. Kennungen und Einstellungen sind keine. */
function sentencesIn(value) {
  if (typeof value === "string") return value.trim().includes(" ") ? [value.trim()] : [];
  return value !== null && typeof value === "object" ? Object.values(value).flatMap(sentencesIn) : [];
}

/**
 * @param {{ name?: string, title: string }} parts
 * @param {unknown} content ein Inhalt oder mehrere, jeder Satz darin steht einmal da
 * @returns {{ name?: string, title: string, text: string }}
 */
export function copyOf(parts, content) {
  const text = [...new Set(sentencesIn(content))].join("\n");
  for (let most = LONGEST; ; most -= 1000) {
    const copy = { ...parts, text: text.slice(0, most) };
    if (JSON.stringify(copy).length <= LONGEST) return copy;
  }
}

/** Die Kopie eines Profils. Tätigkeit, Organisation und Webseite stehen auch dann da, wenn es nur ein Wort ist. */
export const profileCopy = ({ display_name: name, headline, speaks_for: speaksFor, about, website }) => ({
  name,
  title: headline,
  text: [speaksFor, about, website].filter(Boolean).join("\n"),
});

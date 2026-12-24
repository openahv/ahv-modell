// Wie breit ein Text wird, ohne ihn zu zeichnen. Damit weiss der Zeichner, wo Platz ist, auch beim Bau der Seite, wo es keinen Browser gibt.
//
// Jeder Browser nimmt die Schrift, die das Gerät hat. Darum steht hier je Zeichen die grösste Breite aus mehreren Schriften, in Tausendsteln der
// Schriftgrösse, auf 20 aufgerundet: Segoe UI und Arial für Text, Georgia und Times für Titel. Ein Text wird so nie breiter als gerechnet.

const WIDTHS = {
  text: {
    200: "\u202f",
    240: "'’‘",
    260: "ijl|",
    280: " ,.:;Iîï\u00a0",
    300: "!",
    320: "[]f",
    340: "()`t{}‹›·",
    360: "r",
    380: "\\“”„²³",
    400: '"-/°',
    420: "*•",
    500: "Jcksvxyzç",
    560: "$0123456789?L_aeäéèêàâ«»–§€",
    580: "hnuüû",
    600: "#bdgopqöô",
    620: "FTZß",
    680: "ABEKPSVXYÄÉÈÀ",
    700: "+<=>^~−×÷±",
    740: "CDHRUwÜÇ",
    760: "N",
    780: "GOQÖ",
    800: "&",
    880: "m",
    900: "%M",
    920: "¼",
    940: "½",
    960: "W¾",
    1000: "…→",
    1020: "@",
    1220: "‰",
  },
  strong: {
    200: "\u202f",
    260: "'",
    280: " ,.ijl|îï’‘\u00a0",
    300: "I",
    340: "!():;[]`‹›·",
    360: "f",
    380: "t",
    400: "r{}°²³",
    420: "-/\\•",
    440: "*",
    480: '"',
    500: "z“”„",
    560: "$012356789J_aceksvxyäéèêàâç«»–§€",
    580: "4",
    600: "#",
    620: "?FLTZbdghnopquöüôûß",
    680: "EPSVXYÉÈ",
    700: "+<=>^~−×÷±",
    740: "&ABCDHKRUÄÜÀÇ",
    780: "GNOQwÖ",
    900: "%m",
    940: "M¼",
    960: "½",
    980: "@W¾",
    1000: "…→",
    1240: "‰",
  },
  title: {
    260: " \u00a0",
    280: "'",
    340: ",.’‘·",
    360: "ijlîï",
    380: "!-:;",
    400: "ft|‹›",
    420: "°",
    440: "•",
    460: "()I[]",
    480: "/\\",
    500: "*1`{}",
    520: "rs“”„",
    540: "czç",
    560: '"7?²³',
    580: "egvyéèê§",
    600: "5Jaxäàâ",
    620: "«»",
    640: "23koöô",
    660: "$469Sbpqß",
    680: "8Fdhuüû",
    700: "LTZn",
    720: "#+0<=>P^_~–−×÷±€",
    740: "CEYÉÈÇ",
    760: "ABÄÀ",
    780: "V",
    800: "R",
    820: "GKOQXÖ",
    840: "&DNUÜ",
    880: "w",
    920: "H",
    980: "@",
    1000: "%…→\u202f",
    1020: "m",
    1040: "M",
    1080: "½¼¾",
    1140: "W",
    1320: "‰",
  },
};
const OTHER = 700; // ein Zeichen, das hier nicht steht

const TABLES = Object.fromEntries(
  Object.entries(WIDTHS).map(([face, widths]) => [
    face,
    new Map(Object.entries(widths).flatMap(([width, signs]) => [...signs].map((sign) => [sign, Number(width)]))),
  ]),
);

/** Schriften je Art, für Seite, SVG und Bild. */
export const FONTS = {
  text: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  title: "Georgia, 'Times New Roman', 'Noto Serif', serif",
};

/**
 * Breite eines Textes in Pixel, eher zu gross als zu klein.
 * @param {string} text
 * @param {number} size Schriftgrösse in Pixel
 * @param {"text" | "strong" | "title"} [face]
 */
export function textWidth(text, size, face = "text") {
  const table = TABLES[face];
  let sum = 0;
  for (const sign of String(text)) sum += table.get(sign) ?? OTHER;
  return (sum * size) / 1000;
}

/**
 * Bricht einen Text in Zeilen um. Geschützte Abstände bleiben, damit «1,8 Milliarden» nicht zerreisst.
 * @param {string} text
 * @param {number} width Breite in Pixel
 * @returns {string[]}
 */
export function wrapText(text, width, size, face = "text") {
  const lines = [];
  for (const word of String(text)
    .split(/[ \n]+/)
    .filter(Boolean)) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && textWidth(longer, size, face) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

const SHORT = 0.25; // Eine letzte Zeile unter einem Viertel der Breite wirkt wie vergessen

/**
 * Wie wrapText(), aber auf der letzten Zeile steht kein einzelnes Wort: Die Zeilen werden dann etwa gleich lang.
 * @param {{ always?: boolean }} [more] always: immer gleich lang, zum Beispiel für Titel
 */
export function evenText(text, width, size, face = "text", { always = false } = {}) {
  const lines = wrapText(text, width, size, face);
  if (lines.length < 2 || (!always && textWidth(lines.at(-1), size, face) >= width * SHORT)) return lines;
  let [low, high] = [width / 3, width];
  for (let step = 0; step < 10; step += 1) {
    const middle = (low + high) / 2;
    if (wrapText(text, middle, size, face).length > lines.length) low = middle;
    else high = middle;
  }
  return wrapText(text, high, size, face);
}

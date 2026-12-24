// Steht das, was erscheint, so auf der Seite? Für jeden Test, der wissen will, ob ein Wort der KI durchkam.

const bare = (text) =>
  text
    .replace(/(?:^|\n)Abs\. \w+: /gu, "\n")
    .replace(/\s+/gu, " ")
    .trim();
// Eine Zeile mit Zahlen, die die Seite selbst bildet: «2030: 66,8 Mrd. Fr., 2040 (wenn die Bevölkerung weniger wächst): …»
const YEARS = /^(?:(?:, )?\d{4}(?: \(wenn die Bevölkerung (?:mehr|weniger) wächst\))?: ?|\.|\s)*$/u;

/** @param {(string | object)[]} parts was erscheint @param {object[]} places die Stellen, wie sie aus der Datei kommen */
export function isFromPage(parts, places) {
  const [title, ...rest] = parts;
  if (!title.isTitle) return false;
  const body = bare(rest.map((part) => part.label ?? part).join(""));
  return places.some((place) => {
    const isLine = (place.series ?? []).some((one) => [`${place.title}. ${one.title}:`, `${one.title}:`].includes(title.label));
    if (isLine)
      return rest.every((part) =>
        part.origin ? place.series.some(({ lines }) => lines.some((line) => line?.labels.includes(part.label))) : YEARS.test(part),
      );
    return bare(place.pieces.map(({ text }) => text).join("\n")).includes(body);
  });
}

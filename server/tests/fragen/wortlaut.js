// Steht das, was erscheint, so auf der Seite? Für jeden Test, der wissen will, ob ein Wort der KI durchkam.

const bare = (text) =>
  text
    .replace(/(?<!\p{L})Abs\. \w+: /gu, "")
    .replace(/\s+/gu, " ")
    .trim();
// Eine Zeile mit Zahlen, die die Seite selbst bildet: «2030: 66,8 Mrd. Fr., 2040 (wenn die Bevölkerung weniger wächst): …»
const YEARS = /^(?:(?:, )?\d{4}(?: \((?:wenn die Bevölkerung (?:mehr|weniger) wächst|gemessen)\))?: ?|\.|\s)*$/u;

/** @param {(string | object)[]} parts was erscheint @param {object[]} places die Stellen, wie sie aus der Datei kommen */
export function isFromPage(parts, places) {
  const [title, ...rest] = parts;
  if (!title.isTitle) return false;
  const body = bare(rest.map((part) => part.label ?? part).join(""));
  return places.some((place) => {
    const labels = (place.series ?? [])
      .filter((one) => title.label.startsWith(`${place.title}. ${one.title}`))
      .flatMap(({ lines }) => lines.flatMap((line) => line?.labels ?? []));
    if (labels.length) return rest.every((part) => (part.origin ? labels.includes(part.label) : YEARS.test(part)));
    return bare(place.pieces.map(({ text }) => text).join("\n")).includes(body);
  });
}

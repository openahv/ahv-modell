// Was an einer Stelle an einem Tag gilt. Ein Betrag im Gesetz ändert sich zum Beispiel auf den 1. Januar. Der Bau schreibt zu einem solchen Stück, ab wann
// (since) oder bis wann (until) es gilt, siehe «dated» in web/wissen/aussen.yaml.

/** Der heutige Tag in der Schweiz, «2026-12-24». */
export const dayHere = (now = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(now);

/** Gilt etwas nicht mehr? */
export const isOver = ({ until = "" }, day) => until !== "" && until < day;

/** Hat seit diesem Tag niemand mehr nachgelesen, ob das Gesetz noch so lautet? checked: «checked» in web/wissen/aussen.yaml */
export const isUnread = ({ checked = "" }, day = dayHere()) => checked !== "" && checked < day;

/** Die Zeile eines Treffers an diesem Tag. Wechselt darin ein Betrag, steht jener von heute zuerst. */
export const lineOf = ({ text, dated = [] }, day) =>
  [...dated.filter((one) => (one.since ?? "") <= day && !isOver(one, day)).map((one) => one.text), text].join(" ");

/** Die Stelle ohne das, was vorbei ist. Was erst später gilt, bleibt, denn es sagt sein Datum selbst. */
export const withoutPast = (place, day = dayHere()) => ({
  ...place,
  pieces: isUnread(place, day) ? [] : place.pieces.filter((piece) => !isOver(piece, day)),
});

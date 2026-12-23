// Die Uhr. Alle Zeiten sind Text in UTC («2027-03-01T10:15:00.000Z»), Tage sind «2027-03-01». So lassen sie sich in der Datenbank vergleichen.
// Nur hier fragt jemand nach der Zeit. Tests stellen die Uhr mit setClock().

let offset = 0;
let fixed = null;
const now = () => (fixed ?? Date.now()) + offset;
const UNITS = { days: 86_400_000, hours: 3_600_000, minutes: 60_000, seconds: 1000 };

export const clock = {
  /** Jetzt, als «2027-03-01T10:15:00.000Z». */
  now: () => new Date(now()).toISOString(),
  /** Der heutige Tag in UTC, als «2027-03-01». */
  day: () => new Date(now()).toISOString().slice(0, 10),
  /** Jetzt plus eine Dauer: `clock.plus({ minutes: 10 })`. Mit Minus geht es zurück: `clock.plus({ days: -30 })`. */
  plus(duration, from = null) {
    const start = from === null ? now() : Date.parse(from);
    const length = Object.entries(duration).reduce((sum, [unit, count]) => {
      if (!(unit in UNITS)) throw new TypeError(`Unbekannte Einheit ${unit}`);
      return sum + UNITS[unit] * count;
    }, 0);
    return new Date(start + length).toISOString();
  },
  /** Ganze Sekunden bis zu einer Zeit, nie weniger als 0. */
  secondsUntil: (time) => Math.max(0, Math.ceil((Date.parse(time) - now()) / 1000)),
};

/** Nur für Tests: stellt die Uhr fest (Text) oder wieder frei (null). */
export function setClock(time) {
  fixed = time === null ? null : Date.parse(time);
  offset = 0;
}

/** Nur für Tests: stellt die Uhr vor. */
export function advanceClock(duration) {
  offset += Date.parse(clock.plus(duration, "2027-01-01T00:00:00.000Z")) - Date.parse("2027-01-01T00:00:00.000Z");
}

// Bis wann, seit wann. Gezählt wird in Kalendertagen der Schweiz, denn so rechnet, wer am Morgen in den Eingang schaut.

import { formatDay } from "../zahlen.js";

const HOUR = 3_600_000;
const zone = { timeZone: "Europe/Zurich" };
const dayOf = new Intl.DateTimeFormat("sv-SE", zone);
const weekday = new Intl.DateTimeFormat("de-CH", { ...zone, weekday: "long" });

/** So viele Kalendertage liegt `time` nach `now`. Liegt es davor, ist die Zahl negativ. */
export const daysUntil = (time, now) => Math.round((Date.parse(dayOf.format(new Date(time))) - Date.parse(dayOf.format(now))) / (24 * HOUR));

/** «noch 19 Stunden», «heute fällig», «bis morgen», «bis Montag», «seit 3 Tagen überfällig». Stunden stehen nur bei Dringendem. */
export function dueInWords(t, { due_at: due, urgency }, now) {
  const days = daysUntil(due, now);
  const hours = Math.floor((Date.parse(due) - now) / HOUR);
  if (hours < 0 && days < 0) return days === -1 ? t("zeit.zu_spaet") : t("zeit.zu_spaet_tage", { zahl: -days });
  if (urgency === "now" && hours >= 0 && hours < 48)
    return hours === 1 ? t("zeit.stunde") : hours === 0 ? t("zeit.heute") : t("zeit.stunden", { zahl: hours });
  if (days === 0) return t("zeit.heute");
  if (days === 1) return t("zeit.morgen");
  return t("zeit.bis", { tag: days < 7 ? weekday.format(new Date(due)) : formatDay(due) });
}

/** «heute», «gestern», «vor 5 Tagen» */
export function agoInWords(t, time, now) {
  const days = -daysUntil(time, now);
  if (days <= 0) return t("zeit.vor_heute");
  return days === 1 ? t("zeit.vor_gestern") : t("zeit.vor_tagen", { zahl: days });
}

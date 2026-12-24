// Werte, die das Team in der Verwaltung setzt und die kein Ja oder Nein sind: Ferien, Dienst, Vertretung, neue Personen pro Woche, die KI.

import { allowedProviders } from "../chat/anbieter.js";
import { audit } from "../kern/index.js";
import { teamMembers } from "../konten/personen.js";
import { clock, db } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";

const DAY = /^\d{4}-\d\d-\d\d$/;
const LONGEST_AWAY = { days: 366 }; // sonst stünde nach einem Tippfehler alles jahrelang still

const isDay = (text) => DAY.test(text) && new Date(`${text}T00:00:00.000Z`).toISOString().slice(0, 10) === text;
const isAwayDay = (value) => value === "" || (isDay(value) && value <= clock.plus(LONGEST_AWAY).slice(0, 10));
const number = (most) => (value) => /^\d{1,4}$/.test(value) && Number(value) <= most;
const inTeam = async (value) => value === "" || (await teamMembers()).some(({ id, status }) => id === value && status === "active");

// Vorgabe und Prüfung je Einstellung. Dienst und Vertretung stehen als Kennung da, nie als Name.
const SETTINGS = {
  away_from: { preset: "", fits: isAwayDay }, // leer: ab sofort
  away_until: { preset: "", fits: isAwayDay }, // leer: Das Team ist da
  on_duty: { preset: "", fits: inTeam },
  deputy: { preset: "", fits: inTeam },
  new_publishers_per_week: { preset: "5", fits: number(1000) },
  chat_per_day: { preset: "100", fits: number(120) }, // mehr lässt auch die Datenbank nicht zu
  chat_provider: { preset: "none", fits: (value) => allowedProviders().some(({ id }) => id === value) },
};

/** Ein Wert aus der Verwaltung als Text, sonst die Vorgabe. */
export async function setting(name) {
  if (!Object.hasOwn(SETTINGS, name)) throw new TypeError(`Diese Einstellung gibt es nicht: ${name}`);
  return (await db.value("SELECT value FROM setting WHERE name = ?", name)) ?? SETTINGS[name].preset;
}

/** Alle Werte auf einmal, für die Verwaltung. */
export async function allSettings() {
  const known = new Map((await db.all("SELECT name, value FROM setting")).map(({ name, value }) => [name, value]));
  return Object.fromEntries(Object.entries(SETTINGS).map(([name, { preset }]) => [name, known.get(name) ?? preset]));
}

const NOTHING = "leer";
/** Der neue Wert und der Grund, wie sie im Protokoll stehen. Ein Wert enthält nie ein Komma. */
export const settingEntry = (value, why) => `${value || NOTHING}, ${why}`;
/** Liest beides wieder heraus. */
export function readSettingEntry(entry) {
  const [, value, why] = /^([^,]*)(?:, (.*))?$/s.exec(entry);
  return { value: value === NOTHING ? "" : value, why: why ?? "" };
}

/** Setzt einen Wert. Er steht mit Person, Zeit und Grund im Protokoll. */
export async function changeSetting(name, { value: text, reason }, by) {
  const [value, why] = [text.trim(), reason.trim()];
  if (!why) throw new ApiError("invalid", { field: "reason" });
  if (!(await SETTINGS[name].fits(value))) throw new ApiError("invalid", { field: "value" });
  await db.batch([
    [
      `INSERT INTO setting (name, value, changed_at, changed_by) VALUES (?, ?, ?, ?)
       ON CONFLICT (name) DO UPDATE SET value = excluded.value, changed_at = excluded.changed_at, changed_by = excluded.changed_by`,
      name,
      value,
      clock.now(),
      by.id,
    ],
    audit(by, "setting.set", `einstellung:${name}`, settingEntry(value, why)),
  ]);
}

/**
 * Ist das Team weg, gilt eine Frist, die in diese Zeit fällt, erst am Tag danach. Dringendes verschiebt sich nie, das entscheidet, wer hier fragt.
 * @returns {Promise<(due: string) => string>}
 */
export async function shiftedByHolidays() {
  const [from, until] = await Promise.all([setting("away_from"), setting("away_until")]);
  const back = until && clock.plus({ days: 1 }, `${until}T00:00:00.000Z`);
  return (due) => (from <= due.slice(0, 10) && due.slice(0, 10) <= until ? back : due);
}

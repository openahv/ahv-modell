// Läuft alles? Schalter, Einstellungen, was von selbst laufen soll, und wie viel von jeder Menge verbraucht ist.

import { allowedProviders } from "../chat/anbieter.js";
import { audit } from "../kern/index.js";
import { isWithoutCopies } from "../konten/nachtkopie.js";
import { teamMembers } from "../konten/personen.js";
import { waitingResults } from "../oeffentlich/fassungen.js";
import { lastRuns } from "../plattform/aufgaben.js";
import { clock, db } from "../plattform/index.js";
import { allAmounts } from "../rahmen/bausteine.js";
import { ApiError } from "../rahmen/fehler.js";
import { readSwitches, switchStep } from "../rahmen/schalter.js";
import { allSettings } from "./einstellungen.js";

// Nach dieser Zeit ohne Lauf stimmt etwas nicht. Cloudflare lässt einen Lauf manchmal aus, darum immer etwas mehr als ein Takt. «sicherung» hat keinen
// eigenen Takt: Dort zählt, wann die letzte fertige Kopie beim zweiten Anbieter lag.
const LATE = {
  "5min": { minutes: 20 },
  hour: { hours: 3 },
  copy: { hours: 3 },
  night: { hours: 27 },
  evening: { hours: 27 },
  sicherung: { hours: 36 },
};
const since = ({ every }) => clock.plus(Object.fromEntries(Object.entries(LATE[every ?? "sicherung"]).map(([unit, value]) => [unit, -value])));

/**
 * ok, failed (zuletzt gescheitert), overdue (länger ausgeblieben, als der Takt erlaubt) oder new (noch nie gelaufen, aber auch noch nicht fällig).
 * Eine neue Aufgabe gilt als neu, solange andere im selben Takt laufen. Schweigt der ganze Takt und gibt es die Plattform schon länger, ist sie überfällig.
 */
function stateOf(run, all, startedAt) {
  const { last_ok_at: good, last_error_at: bad } = run;
  if (bad !== null && bad > (good ?? "")) return "failed";
  if (good !== null) return good > since(run) ? "ok" : "overdue";
  const others = all.some((other) => other.every === run.every && other.last_ok_at !== null && other.last_ok_at > since(run));
  return others || startedAt === null || startedAt > since(run) ? "new" : "overdue";
}

export async function getStatus({ member }) {
  const [switches, settings, team, runs, limits, waiting_results, startedAt] = await Promise.all([
    readSwitches(),
    allSettings(),
    teamMembers(),
    lastRuns(),
    allAmounts(),
    waitingResults(),
    db.value("SELECT min(created_at) FROM member"),
  ]);
  return {
    switches,
    settings,
    team: team.map((one) => ({ ...one, you: one.id === member.id })),
    providers: allowedProviders(),
    jobs: runs
      .filter(({ name }) => name !== "sicherung" || !isWithoutCopies())
      .map(({ every, ...run }) => ({ ...run, state: stateOf({ every, ...run }, runs, startedAt) })),
    limits,
    waiting_results,
  };
}

/** Legt eine Notbremse um. Sie wirkt mit der nächsten Anfrage, und die heutige Seite läuft weiter, denn sie braucht keinen Server. */
export async function setSwitch({ path, body, member }) {
  const reason = body.reason.trim();
  if (!reason) throw new ApiError("invalid", { field: "reason" });
  // Ist die Anmeldung zu, ist auch das Team draussen. Öffnen kann sie darum nur ein Befehl auf dem Server
  if (path.name === "sign_in" && body.on) throw new ApiError("not_allowed");
  await db.batch([
    switchStep(path.name, body.on, member.id),
    audit(member, "switch.set", `schalter:${path.name}`, `${body.on ? "an" : "aus"}, ${reason}`),
  ]);
}

// An wen eine Mail ans Team geht. Eingetragen sind Kennungen. Wer gesperrt ist oder nicht mehr im Team, zählt nicht.

import { teamMembers } from "../konten/personen.js";
import { setting } from "./einstellungen.js";

const teamIds = async () => (await teamMembers()).filter(({ status }) => status === "active").map(({ id }) => id);

/** Der Dienst. Ist niemand eingetragen, das ganze Team. */
export async function onDuty() {
  const [team, duty] = await Promise.all([teamIds(), setting("on_duty")]);
  return team.includes(duty) ? [duty] : team;
}

/** Dienst und Vertretung, für alles, was liegen blieb. Ist keine Vertretung eingetragen, das ganze Team. */
export async function dutyAndDeputy() {
  const [team, duty, deputy] = await Promise.all([teamIds(), setting("on_duty"), setting("deputy")]);
  return team.includes(deputy) ? team.filter((id) => id === duty || id === deputy) : team;
}

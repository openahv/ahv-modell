// Konten: anmelden, eröffnen, Zugang, Geräte. Der Rest des Servers kennt von einer Person nur, was personen.js herausgibt.
// Was ein Baustein abgeben kann, steht in ../rahmen/bausteine.js.

import { usage } from "../kern/index.js";
import { compareLists } from "../kern/loeschliste.js";
import { db, task } from "../plattform/index.js";
import { clock } from "../plattform/uhr.js";
import "./aufraeumen.js";
import "./nachtkopie.js";
import { routes as anmelden } from "./anmelden.js";
import { forgetOldTokens } from "./bibliothek.js";
import { forgetOldCodes } from "./codes.js";
import { routes as belege } from "./belege.js";
import { exportFor, routes as eigenes } from "./eigenes.js";
import { routes as einladen } from "./einladen.js";
import { routes as eroeffnen } from "./eroeffnen.js";
import { routes as geraete } from "./geraete.js";
import { routes as profil } from "./profil.js";
import { routes as zugang } from "./zugang.js";

export { exportFor };
export { caseOf, cases } from "./faelle.js";
export { mails } from "./mails.js";
export const amounts = () => usage(["mail", "notice", "signup", "invite"]);

/** Aufrufe aus der Schnittstelle. Der Name ist die operationId. */
export const routes = { ...anmelden, ...eroeffnen, ...zugang, ...geraete, ...profil, ...belege, ...einladen, ...eigenes };

task("anmeldung", "hour", async () => {
  await forgetOldCodes();
  await forgetOldTokens();
  await db.run("DELETE FROM auth_session WHERE expiresAt < ?", clock.now());
});
task("loeschliste", "night", compareLists);

// Wer ist hier angemeldet? Besuchende lösen keine einzige Anfrage aus: Der Server wird nur gefragt, wenn sich dieses Gerät ein Anmelden gemerkt hat.
//
//   const member = await session();          Person oder null
//   if (can("publish")) …                    fragt die Liste, die der Server mitgibt. Die Oberfläche entscheidet nie selbst über Rechte
//
// Gemerkt wird nur «hier ist jemand angemeldet», nie wer. Auf einem fremden Gerät verschwindet auch das mit dem Fenster.

import { call, isPreview } from "./api.js";

const MARK = "openahv.angemeldet";
const listeners = new Set();
let loading = null;
let known = null;

// Ist der Speicher des Browsers gesperrt, wirkt die Anmeldung nur in diesem Fenster.
function store(kind, change) {
  try {
    return change(kind === "own" ? localStorage : sessionStorage);
  } catch {
    return null;
  }
}
/** Hat sich auf diesem Gerät jemand angemeldet? Fragt den Server nicht. */
export const isRemembered = () => isPreview() || ["own", "foreign"].some((kind) => store(kind, (place) => place.getItem(MARK)) !== null);

/** Merkt sich, dass hier jemand angemeldet ist. Ruft «konten» nach dem Anmelden auf. */
export function rememberSignIn(ownDevice) {
  store(ownDevice ? "own" : "foreign", (place) => place.setItem(MARK, "1"));
  loading = null;
}

/** Vergisst es wieder. Rufen «konten» beim Abmelden und api.js auf, wenn der Server die Sitzung nicht mehr kennt. */
export function forgetSignIn() {
  for (const kind of ["own", "foreign"]) store(kind, (place) => place.removeItem(MARK));
  loading = null;
  if (known === null) return;
  known = null;
  for (const listener of listeners) listener(null);
}

async function ask() {
  const answer = await call("GET", "/session");
  const member = answer.signed_in && answer.stage === "full" ? { ...answer.member, ends_at: answer.ends_at ?? null } : null;
  if (!answer.signed_in) forgetSignIn();
  if (JSON.stringify(member) !== JSON.stringify(known)) {
    known = member;
    for (const listener of listeners) listener(member);
  }
  return member;
}

/**
 * Die angemeldete Person oder null. Fragt den Server höchstens einmal je Seite.
 * @param {{ renew?: boolean }} [more] renew: nochmals fragen, zum Beispiel nach einer Bestätigung
 * @returns {Promise<null | { id: string, name: string, handle: string | null, role: "member" | "team", verified: boolean, can: string[], notices: object[], ends_at: string | null }>}
 *   Antwortet der Server nicht, wirft es ApiError «offline». Das heisst nicht, dass niemand angemeldet ist
 */
export function session({ renew = false } = {}) {
  if (!isRemembered()) return Promise.resolve(null);
  if (renew || loading === null) {
    loading = ask();
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

/** Darf die Person das? `what` ist save, share, publish oder moderate. Vor dem ersten session() immer nein. */
export const can = (what) => known?.can.includes(what) ?? false;

/** Ruft `listener(member | null)` bei jedem An- und Abmelden auf. Gibt eine Funktion zurück, die das beendet. */
export function onSessionChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

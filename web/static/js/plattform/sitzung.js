// Wer ist hier angemeldet? Besuchende lösen keine einzige Anfrage aus: Der Server wird nur gefragt, wenn sich dieses Gerät ein Anmelden gemerkt hat.
//
//   const member = await session();          Person oder null
//   if (can("publish")) …                    fragt die Liste, die der Server mitgibt. Die Oberfläche entscheidet nie selbst über Rechte
//
// Gemerkt wird nur «hier ist jemand angemeldet», nie wer. Das steht in einem zweiten Cookie neben dem der Sitzung, denn nur ein Cookie lebt gleich lang
// wie sie und gilt in jedem Fenster: auf dem eigenen Gerät dreissig Tage, auf einem fremden, bis der Browser schliesst. Ohne Konto gibt es keines.

import { call, isPreview } from "./api.js";

const MARK = "__Host-openahv-da";
const MONTH = 30 * 86_400; // Sekunden
const listeners = new Set();
let loading = null;
let known = null;

const markNow = () => {
  const entry = globalThis.document?.cookie?.split("; ").find((text) => text.startsWith(`${MARK}=`));
  return entry?.slice(MARK.length + 1) || null;
};
function writeMark(value, seconds = null) {
  if (isPreview() || !globalThis.document) return; // die Vorschau hinterlässt nichts
  // biome-ignore lint/suspicious/noDocumentCookie: cookieStore fehlt in Browsern, die noch viele benutzen
  document.cookie = `${MARK}=${value}; Path=/; Secure; SameSite=Lax${seconds === null ? "" : `; Max-Age=${seconds}`}`;
}
const markOwn = () => writeMark("eigen", MONTH);

// Fenster desselben Browsers sagen einander, wenn sich jemand an- oder abmeldet. Sonst stünde nach dem Abmelden im anderen Fenster noch alles da. Wer kein
// Konto hat, öffnet diesen Kanal nie.
let windows = null;
function listen() {
  if (windows || isPreview() || typeof BroadcastChannel !== "function") return;
  windows = new BroadcastChannel("openahv.sitzung");
  windows.addEventListener("message", () => lookAgain());
  windows.unref?.(); // gibt es nur in Node. Ohne das endeten die Tests nie
}

/** Hat sich auf diesem Gerät jemand angemeldet? Fragt den Server nicht. */
export const isRemembered = () => isPreview() || markNow() !== null;

function tell(member, elsewhere = false) {
  const same = JSON.stringify(member) === JSON.stringify(known);
  known = member;
  if (!same || elsewhere) for (const listener of listeners) listener(member, { elsewhere });
}

/** Merkt sich, dass hier jemand angemeldet ist. Ruft «konten» nach dem Anmelden auf. */
export function rememberSignIn(ownDevice) {
  if (ownDevice) markOwn();
  else writeMark("fremd");
  loading = null;
  listen();
  windows?.postMessage("angemeldet");
}

/**
 * Vergisst es wieder. Rufen «konten» beim Abmelden und api.js auf, wenn der Server die Sitzung nicht mehr kennt.
 * @param {{ signedOut?: boolean }} [more] signedOut: Die Person hat sich selbst abgemeldet. Dann erfahren es auch die anderen Fenster. Ist die Sitzung nur
 *   abgelaufen, bleibt überall stehen, was jemand gerade schreibt
 */
export function forgetSignIn({ signedOut = false } = {}) {
  writeMark("", 0);
  loading = null;
  if (signedOut) listen();
  if (signedOut) windows?.postMessage("abgemeldet");
  tell(null);
}

async function ask(elsewhere = false) {
  listen();
  const answer = await call("GET", "/session");
  const member = answer.signed_in && answer.stage === "full" ? { ...answer.member, ends_at: answer.ends_at ?? null } : null;
  if (!answer.signed_in) forgetSignIn();
  // Safari vergisst, was ein Skript speichert, nach sieben Tagen. Wer regelmässig kommt, bleibt so erkannt, solange die Sitzung gilt.
  else if (markNow() === "eigen") markOwn();
  // Ist die Sitzung nur abgelaufen, soll keine Seite neu laden und dabei einen Text verlieren.
  tell(member, elsewhere && member !== null);
  return member;
}

// In einem anderen Fenster hat sich etwas geändert, oder der Browser holt diese Seite mit «Zurück» aus dem Speicher, so wie sie einmal war.
function lookAgain() {
  loading = null;
  if (!isRemembered()) tell(null, true);
  else {
    loading = ask(true);
    loading.catch(() => {
      loading = null;
    });
  }
}
globalThis.addEventListener?.("pageshow", (event) => {
  if (event.persisted && (known !== null || isRemembered())) lookAgain();
});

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

/**
 * Ruft `listener(member | null, { elsewhere })` bei jedem An- und Abmelden auf. Gibt eine Funktion zurück, die das beendet.
 * elsewhere: Es geschah in einem anderen Fenster. Seiten mit `startPage(…, { needs })` laden dann von selbst neu, wenn es jemand anderes ist.
 */
export function onSessionChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Wer ist hier angemeldet? Besuchende lösen keine einzige Anfrage aus: Der Server wird nur gefragt, wenn sich dieses Gerät ein Anmelden gemerkt hat.
//
//   const member = await session();          Person oder null
//   if (can("publish")) …                    fragt die Liste, die der Server mitgibt. Die Oberfläche entscheidet nie selbst über Rechte
//
// Gemerkt wird nur «hier ist jemand angemeldet», nie wer. Das steht in einem zweiten Cookie neben dem der Sitzung, denn nur ein Cookie lebt gleich lang
// wie sie und gilt in jedem Fenster: auf dem eigenen Gerät dreissig Tage, auf einem fremden, bis der Browser schliesst. Ohne Konto gibt es keines.
// Dazu steht darin eine Zufallszahl je Anmelden, zum Beispiel «eigen.7f3k9a2m». Holt der Browser eine Seite mit «Zurück» aus seinem Speicher, merkt sie
// daran ohne den Server, ob sich seither jemand ab- oder neu angemeldet hat.

import { call, isPreview, newId } from "./api.js";

const MARK = "__Host-openahv-da";
const MONTH = 30 * 86_400; // Sekunden
const listeners = new Set();
let loading = null;
let known = null;
let round = 0; // steigt bei jedem An- und Abmelden und mit jeder neuen Frage. Eine Antwort von vorher zählt dann nicht mehr

const markNow = () => {
  const entry = globalThis.document?.cookie?.split("; ").find((text) => text.startsWith(`${MARK}=`));
  return entry?.slice(MARK.length + 1) || null;
};
let shown = markNow(); // das Merkzeichen, zu dem passt, was auf dieser Seite steht

// Ist die Sitzung auf einem fremden Gerät zu Ende, fehlt auch das Merkzeichen. Fremd bleibt das Gerät trotzdem, darum merkt es sich jedes Fenster, bis es
// schliesst.
const FOREIGN = "openahv.fremd";
function noteDevice() {
  const mark = markNow();
  try {
    if (mark?.startsWith("fremd")) sessionStorage.setItem(FOREIGN, "ja");
    else if (mark) sessionStorage.removeItem(FOREIGN);
  } catch {
    // Wo sich nichts speichern lässt, bleibt auch nichts liegen
  }
}
noteDevice();

function writeMark(value, seconds = null) {
  if (isPreview() || !globalThis.document) return; // die Vorschau hinterlässt nichts
  // biome-ignore lint/suspicious/noDocumentCookie: cookieStore fehlt in Browsern, die noch viele benutzen
  document.cookie = `${MARK}=${value}; Path=/; Secure; SameSite=Lax${seconds === null ? "" : `; Max-Age=${seconds}`}`;
}

// Fenster desselben Browsers sagen einander, wenn sich jemand an- oder abmeldet. Sonst stünde nach dem Abmelden im anderen Fenster noch alles da. Wer kein
// Konto hat, öffnet diesen Kanal nie.
let windows = null;
function listen() {
  if (windows || isPreview() || typeof BroadcastChannel !== "function") return;
  windows = new BroadcastChannel("openahv.sitzung");
  // Schweigt der Server jetzt, bleibt alles stehen. Meist hat sich dieselbe Person neu angemeldet, weil hier ein Text wartet.
  windows.addEventListener("message", ({ data }) => {
    if (data === "abgemeldet") forgetTexts();
    lookAgain().catch(() => {});
  });
  windows.unref?.(); // gibt es nur in Node. Ohne das endeten die Tests nie
}

/** Hat sich auf diesem Gerät jemand angemeldet? Fragt den Server nicht. */
export const isRemembered = () => isPreview() || markNow() !== null;

/**
 * Hat die Person beim Anmelden gesagt, dass es ihr Gerät ist? Auf einem fremden bleibt nichts liegen (W-14). Die Vorschau spielt immer das eigene.
 */
export const isOwnDevice = () => isPreview() || (markNow()?.startsWith("eigen") ?? false);

/** Hat hier jemand gesagt, dass es ein fremdes Gerät ist? Das gilt in diesem Fenster auch nach dem Ende der Sitzung. Ohne Anmeldung weiss es niemand. */
export function isForeignDevice() {
  if (isPreview()) return false;
  noteDevice();
  try {
    return sessionStorage.getItem(FOREIGN) !== null;
  } catch {
    return false;
  }
}

// Was dem Konto gehört und auf diesem Gerät liegt, zum Beispiel ein Entwurf, der noch nicht ankam (arbeitsplatz/geraet.js).
const forgetDevice = () => globalThis.indexedDB?.deleteDatabase("openahv.konto");
// Eine angefangene Meldung liegt in jedem Fenster für sich (hilfe/gemerkt.js). Sonst läse sie, wer sich als Nächstes an den Computer setzt.
function forgetTexts() {
  try {
    sessionStorage.removeItem("openahv.entwuerfe");
  } catch {
    // Ohne Speicher ist auch nichts da
  }
}

function tell(member, elsewhere = false) {
  const same = JSON.stringify(member) === JSON.stringify(known);
  known = member;
  if (!same || elsewhere) for (const listener of listeners) listener(member, { elsewhere });
}

function forgetAnswer() {
  round += 1;
  loading = null;
}

/** Merkt sich, dass hier jemand angemeldet ist. Ruft «konten» nach dem Anmelden auf. */
export function rememberSignIn(ownDevice) {
  const number = newId().slice(0, 8);
  if (ownDevice) writeMark(`eigen.${number}`, MONTH);
  else writeMark(`fremd.${number}`);
  noteDevice();
  forgetAnswer();
  listen();
  windows?.postMessage("angemeldet");
}

/**
 * Vergisst es wieder. Rufen «konten» beim Abmelden und api.js auf, wenn der Server die Sitzung nicht mehr kennt.
 * @param {{ signedOut?: boolean }} [more] signedOut: Die Person hat sich selbst abgemeldet. Dann erfahren es auch die anderen Fenster, und «Zurück» zeigt
 *   nichts mehr von ihr. Ist die Sitzung nur abgelaufen, bleibt überall stehen, was jemand gerade schreibt
 */
export function forgetSignIn({ signedOut = false } = {}) {
  writeMark("", 0);
  forgetAnswer();
  if (signedOut) {
    if (!isPreview()) forgetDevice();
    forgetTexts();
    listen();
    windows?.postMessage("abgemeldet");
  } else shown = null;
  tell(null);
}

async function ask(elsewhere) {
  round += 1;
  const mine = round;
  listen();
  const answer = await call("GET", "/session").catch((error) => {
    if (mine === round) throw error;
  });
  if (mine !== round) return session(); // inzwischen ist hier jemand anderes oder niemand mehr
  const member = answer.signed_in && answer.stage === "full" ? { ...answer.member, ends_at: answer.ends_at ?? null } : null;
  if (!answer.signed_in) forgetSignIn();
  // Safari vergisst, was ein Skript speichert, nach sieben Tagen. Wer regelmässig kommt, bleibt so erkannt, solange die Sitzung gilt.
  else if (markNow()?.startsWith("eigen")) writeMark(markNow(), MONTH);
  shown = markNow();
  // Ist die Sitzung nur abgelaufen, soll keine Seite neu laden und dabei einen Text verlieren.
  tell(member, elsewhere && member !== null);
  return member;
}

function askAnew(elsewhere = false) {
  loading = ask(elsewhere);
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

// In einem anderen Fenster hat sich etwas geändert, oder diese Seite kommt aus dem Speicher des Browsers zurück und passt nicht mehr.
async function lookAgain() {
  forgetAnswer();
  if (isRemembered()) return askAnew(true);
  shown = null;
  tell(null, true);
}
globalThis.addEventListener?.("pageshow", (event) => {
  // Schweigt der Server jetzt, weiss niemand, wem gehört, was hier noch steht. Dann lieber weg damit.
  if (event.persisted && markNow() !== shown) lookAgain().catch(() => tell(null, true));
});

/**
 * Die angemeldete Person oder null. Fragt den Server höchstens einmal je Seite.
 * @param {{ renew?: boolean }} [more] renew: nochmals fragen, zum Beispiel nach einer Bestätigung
 * @returns {Promise<null | { id: string, name: string, handle: string | null, role: "member" | "team", verified: boolean, can: string[], notices: object[], ends_at: string | null }>}
 *   Antwortet der Server nicht, wirft es ApiError «offline». Das heisst nicht, dass niemand angemeldet ist
 */
export function session({ renew = false } = {}) {
  if (!isRemembered()) return Promise.resolve(null);
  return renew || loading === null ? askAnew() : loading;
}

/** Darf die Person das? `what` ist save, share, publish oder moderate. Vor dem ersten session() immer nein. */
export const can = (what) => known?.can.includes(what) ?? false;

/**
 * Ruft `listener(member | null, { elsewhere })` bei jedem An- und Abmelden auf. Gibt eine Funktion zurück, die das beendet.
 * elsewhere: Es geschah in einem anderen Fenster oder, während diese Seite im Speicher des Browsers lag. Seiten mit `startPage(…, { needs })` laden dann
 * von selbst neu, wenn es jemand anderes ist.
 */
export function onSessionChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

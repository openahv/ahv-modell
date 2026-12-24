// Die Merkliste: Grafiken und Vorschläge, die jemand später braucht, zum Beispiel für Folien. Ein Eintrag ist ein Verweis: «fakt:<name>», «grafik:<code>»
// oder «vorschlag:<code>».
//
// Ohne Konto liegt sie in diesem Browser, und keine Anfrage geht hinaus. Wer sich anmeldet, nimmt sie mit ins Konto und findet sie auf jedem Gerät. Im
// Browser steht sie dann nicht mehr. So bleibt nach dem Abmelden auch auf einem fremden Gerät nichts zurück.

import { call } from "../api.js";
import { announce, el, errorText, fromStage, icon } from "../bausteine.js";
import { isRemembered, onSessionChange, session } from "../sitzung.js";

const PLACE = "openahv.merkliste";
const MOST = 200; // wie in der Schnittstelle, die Form auch (ShelfRef)
const REF = /^(?:fakt:[a-z0-9]+(?:-[a-z0-9]+)*|(?:grafik|vorschlag):[2-9A-HJKMNP-TV-Z]{6}(?:\/[1-9][0-9]{0,3})?)$/;

const listeners = new Set();
let shown = null; // was gerade gilt
let stored = []; // was sicher im Konto steht
let owner = null; // Kennung der angemeldeten Person, sobald ihre Liste geladen ist
let waiting = 0; // so viele Änderungen sind zum Server unterwegs
let changes = 0; // so viele gab es bisher in diesem Fenster
let queue = Promise.resolve();

/** Nur Verweise, die es geben kann, jeder einmal. Aus einer Adresse oder dem Speicher kommt sonst irgendetwas herein. */
export const cleaned = (list) =>
  [...new Set(Array.isArray(list) ? list.filter((ref) => typeof ref === "string" && REF.test(ref)) : [])].slice(0, MOST);

let locked = null; // Ist der Speicher des Browsers gesperrt, gilt die Liste nur in diesem Fenster
function fromBrowser() {
  if (locked) return locked;
  try {
    return cleaned(JSON.parse(localStorage.getItem(PLACE) ?? "[]"));
  } catch {
    return [];
  }
}
function toBrowser(list) {
  try {
    if (list.length) localStorage.setItem(PLACE, JSON.stringify(list));
    else localStorage.removeItem(PLACE);
    locked = null;
  } catch {
    locked = list;
  }
}

/** Die ganze Liste, das Neuste zuletzt. */
export function shelfItems() {
  shown ??= fromBrowser();
  return [...shown];
}
export const isOnShelf = (ref) => shelfItems().includes(ref);
/** Wem die Liste gerade gehört: die Kennung der angemeldeten Person, oder null für die Liste dieses Browsers. */
export const shelfOwner = () => owner;

/** Ruft `listener(liste)` bei jeder Änderung auf, auch wenn sie aus einem anderen Fenster kommt. Gibt eine Funktion zurück, die das beendet. */
export function onShelfChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function show(list) {
  const same = shown?.join() === list.join();
  shown = list;
  if (!same) for (const listener of listeners) listener([...list]);
}

// ---- Konto ----------------------------------------------------------------------------------------------------------------------------------------------

const read = async () => cleaned((await call("GET", "/shelf")).items);

// Lesen und Schreiben gehören zusammen. Merkt jemand in zwei Fenstern zugleich, wartet das eine auf das andere. Alte Browser können das nicht.
const alone = (work) => (globalThis.navigator?.locks ? navigator.locks.request(PLACE, work) : work());

// Legt die Liste des Browsers zu jener des Kontos. Wegnehmen tut das nie etwas.
async function moveIn(meeting) {
  const before = await read();
  if (meeting !== current) return; // Inzwischen ist hier niemand oder jemand anderes angemeldet. In dessen Konto gehört diese Liste nicht
  const together = cleaned([...before, ...fromBrowser()]);
  if (together.length > before.length) await call("PUT", "/shelf", { items: together });
  if (meeting !== current) return;
  toBrowser(fromBrowser().filter((ref) => !together.includes(ref)));
  owner = meeting.id;
  stored = together;
  show(together);
}

let current = { id: null, done: Promise.resolve() };
function meet(member) {
  const id = member && fromStage(2) ? member.id : null;
  if (id === current.id && !current.failed) return current.done;
  const meeting = { id, done: Promise.resolve() };
  current = meeting;
  owner = null;
  show(fromBrowser());
  if (id !== null)
    meeting.done = alone(() => moveIn(meeting)).catch((error) => {
      meeting.failed = error; // Der Server schweigt oder das Konto ist gesperrt. Zu sehen ist die Liste des Browsers, die nächste Änderung versucht es nochmals
    });
  return meeting.done;
}
onSessionChange(meet);

let started = null;
/** Holt die Liste des Kontos, falls jemand angemeldet ist. Ohne Konto geschieht nichts, und es geht keine Anfrage hinaus. */
export async function startShelf() {
  started ??= session()
    .then(meet)
    .catch(() => {}); // Ohne Server bleibt die Liste des Browsers
  await started;
  await current.done;
}

// Eine Seite ohne Konto erfährt nicht, wenn sich in einem anderen Fenster jemand anmeldet. Das Merkzeichen dazu sieht sie, und dann fragt sie nach. Sonst
// bliebe Gemerktes im Browser liegen und käme später ins Konto der nächsten Person, die sich hier anmeldet.
async function findOwner() {
  if (owner !== null || !isRemembered()) return;
  await meet(await session());
  if (current.failed) throw current.failed;
}

// Kommt die Seite wieder nach vorn, kann sich in einem anderen Fenster oder auf einem anderen Gerät etwas geändert haben.
async function lookAgain() {
  await findOwner();
  if (owner === null) return show(fromBrowser());
  const [who, before] = [owner, changes];
  const list = await read();
  if (who !== owner || waiting || before !== changes) return; // seither hat hier jemand etwas geändert, und das ist neuer
  stored = list;
  show(list);
}
const again = () => lookAgain().catch(() => {});
globalThis.addEventListener?.("storage", (event) => event.key === PLACE && owner === null && again());
globalThis.addEventListener?.("pageshow", (event) => event.persisted && again());
globalThis.document?.addEventListener("visibilitychange", () => document.visibilityState === "visible" && again());

// ---- Ändern --------------------------------------------------------------------------------------------------------------------------------------------

async function save(edit, who) {
  try {
    const next = cleaned(edit(await read()));
    if (who !== owner) return; // siehe moveIn()
    await call("PUT", "/shelf", { items: next });
    if (who === owner) stored = next;
  } finally {
    waiting -= 1;
    if (who === owner && !waiting) show(stored);
  }
}

/**
 * Ändert die Liste: `edit(liste)` bekommt den neusten Stand und gibt den neuen zurück. So geht nichts verloren, wenn jemand in mehreren Fenstern merkt.
 * @param {(list: string[]) => string[]} edit
 * @returns {Promise<void>} Speichert der Server es nicht, wirft es ApiError, und es gilt wieder, was vorher galt. Ist jemand angemeldet und der Server
 *   schweigt, kommt nichts in den Browser: Dort bliebe es nach dem Abmelden liegen
 */
export async function changeShelf(edit) {
  await startShelf();
  await findOwner();
  if (owner === null) {
    const next = cleaned(edit(fromBrowser()));
    toBrowser(next);
    show(next);
    return;
  }
  const who = owner;
  show(cleaned(edit(shelfItems()))); // gleich sichtbar, gespeichert der Reihe nach
  waiting += 1;
  changes += 1;
  const mine = queue.then(() => alone(() => save(edit, who)));
  queue = mine.catch(() => {});
  await mine;
}

/** Knopf «Merken» mit Stern. Er sagt, wovon er spricht, denn auf einer Seite stehen viele davon. */
export function shelfButton(ref, title, t) {
  const text = el("span", {});
  const button = el("button", { type: "button", class: "gf-shelf-button" }, icon("star", 16), text);
  const paint = () => {
    const on = isOnShelf(ref);
    text.textContent = t(on ? "merken.gemerkt" : "merken.merken");
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-label", t("merken.fuer", { wort: text.textContent, titel: title }));
  };
  button.addEventListener("click", async () => {
    const on = !isOnShelf(ref);
    if (on && shelfItems().length >= MOST) return announce(t("merken.voll", { zahl: MOST }));
    try {
      await changeShelf((list) => [...list.filter((one) => one !== ref), ...(on ? [ref] : [])]);
      announce(t(on ? "merken.dazu" : "merken.weg"));
    } catch (error) {
      announce(errorText(error));
    }
  });
  onShelfChange(paint);
  startShelf();
  paint();
  return button;
}

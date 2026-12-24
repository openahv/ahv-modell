// Die Merkliste: Grafiken und Vorschläge, die jemand später braucht, zum Beispiel für Folien. Sie liegt im Browser, dafür braucht es kein Konto. Wer
// angemeldet ist, findet sie auf jedem Gerät. Ein Eintrag ist ein Verweis: «fakt:<name>», «grafik:<code>» oder «vorschlag:<code>».

import { call } from "../api.js";
import { announce, el, fromStage, icon } from "../bausteine.js";
import { onSessionChange, session } from "../sitzung.js";

const PLACE = "openahv.merkliste";
const MOST = 200; // wie in der Schnittstelle
const REF = /^(?:fakt:[a-z0-9]+(?:-[a-z0-9]+)*|(?:grafik|vorschlag):[2-9A-HJKMNP-TV-Z]{6}(?:\/[1-9]\d{0,3})?)$/;

const listeners = new Set();
let items = null;
let owner = null; // Kennung der angemeldeten Person, sobald ihre Liste geladen ist

/** Nur Verweise, die es geben kann, jeder einmal. Aus einer Adresse oder dem Speicher kommt sonst irgendetwas herein. */
export const cleaned = (list) =>
  [...new Set(Array.isArray(list) ? list.filter((ref) => typeof ref === "string" && REF.test(ref)) : [])].slice(0, MOST);

function fromBrowser() {
  try {
    return cleaned(JSON.parse(localStorage.getItem(PLACE) ?? "[]"));
  } catch {
    return []; // Der Speicher ist gesperrt oder unlesbar. Die Liste gilt dann nur in diesem Fenster
  }
}
function toBrowser() {
  try {
    if (items.length) localStorage.setItem(PLACE, JSON.stringify(items));
    else localStorage.removeItem(PLACE);
  } catch {
    // siehe oben
  }
}

/** Die ganze Liste, die neusten zuletzt. */
export function shelfItems() {
  items ??= fromBrowser();
  return [...items];
}
export const isOnShelf = (ref) => shelfItems().includes(ref);

const tell = () => {
  for (const listener of listeners) listener(shelfItems());
};

/** Ruft `listener(items)` bei jeder Änderung auf, auch wenn sie aus einem anderen Fenster kommt. */
export function onShelfChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Ersetzt die Liste. */
export function setShelf(next) {
  items = cleaned(next);
  toBrowser();
  tell();
  if (owner !== null) call("PUT", "/shelf", { items }).catch(() => {}); // Im Browser steht sie schon. Beim nächsten Öffnen wird abgeglichen
}
export const toggleShelf = (ref) => setShelf(isOnShelf(ref) ? shelfItems().filter((one) => one !== ref) : [...shelfItems(), ref]);

globalThis.addEventListener?.("storage", (event) => {
  if (event.key !== PLACE) return;
  items = null;
  tell();
});

/** Führt die Liste des Kontos und jene des Browsers zusammen. Wegnehmen tut das nie etwas. */
async function meet(member) {
  if (!member || !fromStage(2)) {
    owner = null;
    return;
  }
  const { items: stored } = await call("GET", "/shelf");
  const together = cleaned([...stored, ...shelfItems()]);
  owner = member.id;
  if (together.length !== stored.length) return setShelf(together);
  items = together;
  toBrowser();
  tell();
}
let met = null;
/** Gleicht mit dem Konto ab, falls jemand angemeldet ist. Ohne Konto geschieht nichts, und es geht keine Anfrage hinaus. */
export function startShelf() {
  met ??= session()
    .then(meet)
    .catch(() => {}); // Ohne Server bleibt die Liste des Browsers
  return met;
}
onSessionChange((member) => {
  meet(member).catch(() => {});
});

/** Knopf «Merken» mit Stern. Er sagt, wovon er spricht, denn auf einer Seite stehen viele davon. */
export function shelfButton(ref, title, t) {
  const text = el("span", {});
  const button = el("button", { type: "button", class: "gf-shelf-button" }, icon("star", 16), text);
  const paint = () => {
    const on = isOnShelf(ref);
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-label", t("merken.fuer", { titel: title }));
    text.textContent = t(on ? "merken.gemerkt" : "merken.merken");
  };
  button.addEventListener("click", () => {
    toggleShelf(ref);
    announce(t(isOnShelf(ref) ? "merken.dazu" : "merken.weg"));
  });
  onShelfChange(paint);
  startShelf();
  paint();
  return button;
}

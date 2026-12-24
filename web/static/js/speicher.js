// Gespeicherte Varianten: Eine Variante ist ein Name, ein Ausgangsszenario und die Einstellungen der Regler. Sie liegen nur auf dem Gerät
// der Person (localStorage) und bleiben, wenn man die Seite schliesst; nichts wird gesendet. Die Ergebnisse der Läufe liegen daneben
// in IndexedDB, damit die Seite «Vorstellen» sofort etwas zeigt; sie lassen sich jederzeit neu rechnen. Eine Variante lässt sich als
// Link oder als Datei weitergeben. Diese Datei rechnet nichts.

import { alternativeOf, isAssumption, readSetting, unfitting } from "./einstellung.js";

const KEY = "openahv.varianten";
const FORMAT = 1;
export const COLOURS = 5; // so viele Farben gibt es für Varianten (Blau gehört der Einstellung, an der man gerade ist); jede weitere steht grau daneben

const empty = () => ({ format: FORMAT, varianten: [], entwurf: null, vortrag: {} });
let memory = null; // wenn der Browser das Speichern nicht erlaubt: nur bis die Seite schliesst
const listeners = new Set();

export function storageWorks() {
  try {
    localStorage.setItem(`${KEY}.probe`, "1");
    localStorage.removeItem(`${KEY}.probe`);
    return true;
  } catch {
    return false;
  }
}

function read() {
  if (memory) return memory;
  try {
    const content = JSON.parse(localStorage.getItem(KEY));
    return content?.format === FORMAT ? { ...empty(), ...content } : empty();
  } catch {
    return empty();
  }
}

function write(content) {
  try {
    localStorage.setItem(KEY, JSON.stringify(content));
    memory = null;
  } catch {
    memory = content;
  }
  for (const listener of listeners) listener();
}

// Meldet Änderungen, auch solche aus einem anderen Tab.
export function onSolutions(listener) {
  if (!listeners.size) addEventListener("storage", (event) => event.key === KEY && listeners.forEach((one) => one()));
  listeners.add(listener);
}

// Eine Einstellung als Text zum Vergleichen: gleiche Werte ergeben denselben Text, unabhängig von der Reihenfolge.
export const settingKey = (scenario, values) => JSON.stringify([scenario, Object.entries(values).sort(([a], [b]) => (a < b ? -1 : 1))]);

export const solutions = () => read().varianten;
export const solution = (id) => solutions().find((one) => one.id === id) ?? null;
export const hasSetting = (one, scenario, values) => settingKey(one.scenario, one.values) === settingKey(scenario, values);
export const sameAs = (scenario, values) => solutions().find((one) => hasSetting(one, scenario, values)) ?? null;

// Welche Variante ist offen, wenn eine Einstellung aus einer Adresse kommt? last: { id, setting }, die zuletzt offene Variante dieses Tabs und
// die Einstellung, mit der er dastand; setting ist dieselbe Einstellung als Text.
// Die zuletzt offene bleibt es, wenn der Tab noch genau so dasteht (neu geladen, auch mit einer eigenen Änderung) oder wenn ihr die Einstellung
// gleicht. Eine Kopie und ihr Original haben anfangs dieselbe: Sonst wäre nach dem Neuladen das Original offen, und die nächste Änderung ginge
// dorthin. Sonst ist es jene, der die Einstellung gleicht, oder keine. Ein fremder Link darf nie als «geänderte» Variante dastehen: «Speichern»
// überschriebe sie mit seinem Inhalt.
export function openedBy(scenario, values, setting, last = null) {
  if (!Object.keys(values).length) return null;
  const before = last ? solution(last.id) : null;
  if (before && (last.setting === setting || hasSetting(before, scenario, values))) return before.id;
  return sameAs(scenario, values)?.id ?? null;
}

const newId = () => `l${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

// Fünf Farben für die Varianten, die gerade in der Grafik stehen. Wer sichtbar ist und eine hat, behält sie. Eine graue bekommt die erste
// freie, sonst die einer ausgeblendeten (diese wird grau); sind alle Farben zu sehen, bleibt sie grau.
function spreadColours(list) {
  for (const one of list) {
    if (!one.shown || one.colour !== null) continue;
    const free = Array.from({ length: COLOURS }, (_, colour) => colour).find((colour) => !list.some((other) => other.colour === colour));
    const hidden = free === undefined ? list.find((other) => !other.shown && other.colour !== null) : null;
    one.colour = free ?? hidden?.colour ?? null;
    if (hidden) hidden.colour = null;
  }
  return list;
}

// Zwei Varianten mit demselben Namen wären nicht zu unterscheiden: Die zweite bekommt eine Zahl.
function freeName(name, list) {
  const taken = new Set(list.map((one) => one.name));
  if (!taken.has(name)) return name;
  let number = 2;
  while (taken.has(`${name} (${number})`)) number += 1;
  return `${name} (${number})`;
}

export function addSolution({ name, scenario, values, version, note = "" }) {
  const content = read();
  const now = new Date().toISOString();
  const entry = { id: newId(), name: freeName(name, content.varianten), note, scenario, values: structuredClone(values), version, colour: null, shown: true, created: now, changed: now };
  write({ ...content, varianten: spreadColours([...content.varianten, entry]), entwurf: null });
  return entry;
}

export function changeSolution(id, changes) {
  const content = read();
  const list = content.varianten.map((one) => (one.id === id ? { ...one, ...structuredClone(changes), changed: new Date().toISOString() } : one));
  write({ ...content, varianten: list });
}

// Eine Variante in der Grafik zeigen oder ausblenden.
export function showSolution(id, shown) {
  const content = read();
  const one = content.varianten.find((entry) => entry.id === id);
  if (!one) return;
  one.shown = shown;
  spreadColours(content.varianten);
  write(content);
}

// Löscht eine Variante und gibt die Funktion zurück, die das rückgängig macht.
export function removeSolution(id) {
  const content = read();
  const before = structuredClone(content.varianten);
  const place = before.findIndex((one) => one.id === id);
  if (place < 0) return null;
  const after = spreadColours(content.varianten.filter((one) => one.id !== id));
  write({ ...content, varianten: after });
  const left = JSON.stringify(after);
  return () => {
    const now = read();
    if (JSON.stringify(now.varianten) === left) write({ ...now, varianten: before });
    else write({ ...now, varianten: spreadColours(now.varianten.toSpliced(place, 0, { ...before[place], colour: null })) }); // inzwischen hat sich anderes geändert
  };
}

export function moveSolution(id, by) {
  const content = read();
  const list = content.varianten;
  const place = list.findIndex((one) => one.id === id);
  const target = place + by;
  if (place < 0 || target < 0 || target >= list.length) return;
  list.splice(target, 0, ...list.splice(place, 1));
  write(content);
}

export function copySolution(id, name) {
  const source = solution(id);
  return source ? addSolution({ ...source, name }) : null;
}

// Der letzte Stand ohne Namen: Wer die Seite schliesst, ohne zu speichern, findet ihn beim nächsten Besuch wieder.
export const draft = () => read().entwurf;
export function writeDraft(scenario, values) {
  const content = read();
  const next = Object.keys(values).length ? { scenario, values: structuredClone(values), changed: new Date().toISOString() } : null;
  if (JSON.stringify([next?.scenario, next?.values]) === JSON.stringify([content.entwurf?.scenario, content.entwurf?.values])) return;
  write({ ...content, entwurf: next });
}

// Titel, Einleitung und Auswahl der Seite «Vorstellen».
export const talk = () => read().vortrag ?? {};
export const changeTalk = (changes) => {
  const content = read();
  write({ ...content, vortrag: { ...content.vortrag, ...changes } });
};

// Alles vergessen, etwa an einem Gerät, das auch andere benützen.
export function forgetEverything() {
  kept.clear();
  database = null;
  try {
    indexedDB.deleteDatabase(DATABASE);
  } catch {
    // ohne Speicher gibt es nichts zu löschen
  }
  write(empty());
}

// --- Weitergeben: Link und Datei ------------------------------------------------------------------------------

const shared = (list, words = {}) => ({ openahv: "varianten", format: FORMAT, ...words, varianten: list.map(({ name, note, scenario, values, version, colour }) => ({ name, note, scenario, values, version, colour })) });

async function through(stream, bytes) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
const toText = (bytes) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const toBytes = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (letter) => letter.charCodeAt(0));

// Der Teil einer Adresse nach «#» mit allen Varianten («varianten=…»), gepackt, damit der Link kurz bleibt.
export async function shareHash(list, words) {
  const bytes = new TextEncoder().encode(JSON.stringify(shared(list, words)));
  return `varianten=${toText(await through(new CompressionStream("deflate-raw"), bytes))}`;
}

export async function readShare(hash, annahmen) {
  const text = new URLSearchParams(hash.replace(/^#/, "")).get("varianten");
  if (!text) return null;
  try {
    const bytes = await through(new DecompressionStream("deflate-raw"), toBytes(text));
    return checked(JSON.parse(new TextDecoder().decode(bytes)), annahmen);
  } catch {
    return null;
  }
}

export const fileOf = (list, words) => JSON.stringify(shared(list, words), null, 2);
export function readFile(text, annahmen) {
  try {
    return checked(JSON.parse(text), annahmen);
  } catch {
    return null;
  }
}

// Fremder Inhalt: Es kommen nur Texte und Werte hinein, die der Rechner selbst einstellen könnte; alles andere fällt weg und wird
// gezählt. Gibt { title, lead, author, varianten, dropped } zurück oder null.
export function checked(content, annahmen) {
  if (content?.openahv !== "varianten" || !Array.isArray(content.varianten)) return null;
  const words = (value, length) => (typeof value === "string" ? value.slice(0, length) : "");
  let dropped = 0;
  const list = content.varianten.slice(0, 200).map((one, place) => {
    const values = {};
    const scenario = ["base", "low", "high"].includes(one?.scenario) ? one.scenario : "base";
    for (const [id, setting] of Object.entries(one?.values ?? {})) {
      const entry = annahmen.parameters[id];
      const known = isAssumption(id) && alternativeOf(annahmen, id, setting) && !unfitting(annahmen, scenario, { [id]: setting }).length;
      const good = known ? setting : entry?.slider?.offered ? readSetting(entry, JSON.stringify(setting)) : null;
      if (good === null) dropped += 1;
      else values[id] = good;
    }
    const colour = Number.isInteger(one?.colour) && one.colour >= 0 && one.colour < COLOURS ? one.colour : null;
    return { id: `g${place}`, name: words(one?.name, 120) || `${place + 1}`, note: words(one?.note, 4000), scenario, values, version: words(one?.version, 20), colour, shown: true };
  });
  return { title: words(content.title, 200), lead: words(content.lead, 4000), author: words(content.author, 120), varianten: list, dropped };
}

// Nimmt fremde Varianten zu den eigenen; solche mit gleichen Einstellungen und gleichem Namen gibt es schon.
export function takeSolutions(list) {
  let count = 0;
  for (const one of list) {
    if (solutions().some((mine) => mine.name === one.name && settingKey(mine.scenario, mine.values) === settingKey(one.scenario, one.values))) continue;
    addSolution(one);
    count += 1;
  }
  return count;
}

// --- Ergebnisse der Läufe -----------------------------------------------------------------------------------------

const DATABASE = "openahv";
const STORE = "laeufe";
const KEPT = 300; // so viele Ergebnisse bleiben, die ältesten fallen weg
const kept = new Map(); // ohne IndexedDB: nur bis die Seite schliesst
let database = null;

function openDatabase() {
  database ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "key" }).createIndex("time", "time");
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close(); // damit «Alle löschen» auch aus einem anderen Tab geht
        resolve(request.result);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return database;
}
const done = (request) =>
  new Promise((resolve) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });

// Der Schlüssel eines Ergebnisses: der Stand des Modells und die Einstellung. Ein neues Modell findet alte Ergebnisse nicht mehr.
export const resultKey = (stand, scenario, values, part = "lauf") => [stand.version, stand.commit_short, part, settingKey(scenario, values)].join("|");

export async function readResult(key) {
  if (kept.has(key)) return kept.get(key);
  const base = await openDatabase();
  try {
    return (await done(base.transaction(STORE).objectStore(STORE).get(key)))?.result ?? null;
  } catch {
    return null; // kein Speicher, oder ein anderer Tab hat ihn eben gelöscht
  }
}

export async function writeResult(key, result) {
  kept.set(key, result);
  const base = await openDatabase();
  let store;
  try {
    store = base.transaction(STORE, "readwrite").objectStore(STORE);
  } catch {
    return;
  }
  store.put({ key, result, time: Date.now() });
  const count = await done(store.count());
  if (count > KEPT) {
    let left = count - KEPT;
    store.index("time").openCursor().onsuccess = (event) => {
      const cursor = event.target.result;
      if (!cursor || left <= 0) return;
      cursor.delete();
      left -= 1;
      cursor.continue();
    };
  }
}

// Was auf diesem Gerät liegt, bis es im Konto ist. Nur Ungesendetes, nie mehr: Ist es im Konto, verschwindet es hier wieder.
//
// Drei Regeln:
// - Auf einem fremden Gerät bleibt nichts liegen (W-14). Dann gibt es Ungesendetes nur im offenen Fenster.
// - Was einem Konto gehört, bekommt nie ein anderes. Darum steht vor jedem Schlüssel die Kennung der Person.
// - Wer sich abmeldet, nimmt alles mit. Das erledigt sitzung.js, es löscht die ganze Datenbank «openahv.konto». Wartet dort auch etwas von jemand anderem,
//   dessen Sitzung nur abgelaufen ist, zieht es vorher um, bis diese Person wieder da ist, höchstens dreissig Tage.
//
// localStorage geht dafür nicht: Es hält die Seite bei jedem Schreiben an, und bei 5 MB ist Schluss.

export const DATABASE = "openahv.konto";
const OTHERS = "openahv.konto.andere";
const DUE = "openahv.andere"; // ab wann dort etwas zu löschen ist. In localStorage sieht es jede Seite, ohne die Datenbank zu öffnen (rahmen.js)
const KEEP = 30 * 24 * 60 * 60 * 1000;
const STORE = "ungesendet";

const asPromise = (request) =>
  new Promise((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () => reject(request.error));
  });

/** Ein Speicher, der nur so lange lebt wie das Fenster. Für fremde Geräte, für Browser ohne Datenbank und für Tests. */
export function windowStore(entries = new Map()) {
  const nameOf = (key) => JSON.stringify(key);
  return {
    place: "window",
    read: async (key) => entries.get(nameOf(key)) ?? null,
    write: async (key, value) => void entries.set(nameOf(key), structuredClone(value)),
    erase: async (key) => void entries.delete(nameOf(key)),
    keys: async () => Array.from(entries.keys(), (name) => JSON.parse(name)),
  };
}

/** Die Vorschau hinterlässt nichts auf dem Gerät. Ihr Speicher hält, bis das Fenster zugeht, auch über ein Neuladen. */
function previewStore() {
  const PREFIX = "openahv.vorschau.geraet.";
  const nameOf = (key) => PREFIX + JSON.stringify(key);
  return {
    place: "device",
    read: async (key) => JSON.parse(sessionStorage.getItem(nameOf(key))),
    write: async (key, value) => sessionStorage.setItem(nameOf(key), JSON.stringify(value)),
    erase: async (key) => sessionStorage.removeItem(nameOf(key)),
    keys: async () =>
      Object.keys(sessionStorage)
        .filter((name) => name.startsWith(PREFIX))
        .map((name) => JSON.parse(name.slice(PREFIX.length))),
  };
}

const opening = new Map(); // Name -> Versprechen der offenen Datenbank
function database(name) {
  if (opening.has(name)) return opening.get(name);
  const forget = () => opening.delete(name);
  const work = new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.addEventListener("upgradeneeded", () => request.result.createObjectStore(STORE));
    request.addEventListener("error", () => reject(request.error));
    request.addEventListener("blocked", () => reject(new Error("blocked")));
    request.addEventListener("success", () => {
      const open = request.result;
      // Meldet sich jemand in einem anderen Fenster ab, löscht es die Datenbank. Solange sie hier offen ist, ginge das nicht.
      open.addEventListener("versionchange", () => {
        open.close();
        forget();
      });
      open.addEventListener("close", forget);
      resolve(open);
    });
  }).catch((error) => {
    forget();
    throw error;
  });
  opening.set(name, work);
  return work;
}
/** Gibt es sie auf diesem Gerät? Sie nur zum Nachsehen zu öffnen, legte sie an. Sehr alte Browser sagen es nicht. */
const exists = async (wanted) => (await indexedDB.databases?.())?.some(({ name }) => name === wanted) ?? true;

async function run(name, mode, work) {
  const open = await database(name);
  const transaction = open.transaction(STORE, mode);
  const result = await asPromise(work(transaction.objectStore(STORE)));
  if (mode === "readonly") return result;
  // Erst wenn der Vorgang abgeschlossen ist, liegt es wirklich da.
  await new Promise((resolve, reject) => {
    transaction.addEventListener("complete", resolve);
    transaction.addEventListener("abort", () => reject(transaction.error));
    transaction.addEventListener("error", () => reject(transaction.error));
  });
  return result;
}

const storeIn = (name) => ({
  place: "device",
  read: async (key) => (await run(name, "readonly", (store) => store.get(key))) ?? null,
  write: (key, value) => run(name, "readwrite", (store) => store.put(value, key)),
  erase: (key) => run(name, "readwrite", (store) => store.delete(key)),
  keys: () => run(name, "readonly", (store) => store.getAllKeys()),
});
const deviceStore = storeIn(DATABASE);
const othersStore = storeIn(OTHERS);

/** Vor dem Abmelden: Was einer anderen Person gehört, zieht um. Danach löscht sitzung.js den Rest. */
export async function keepOthers(memberId) {
  if (!(await exists(DATABASE))) return;
  const since = Date.now();
  for (const key of await deviceStore.keys()) if (key[0] !== memberId) await othersStore.write(key, { since, value: await deviceStore.read(key) });
  await noteDue();
}
/** Merkt sich, wann das Älteste an der Reihe ist. Liegt nichts mehr da, verschwindet alles. */
async function noteDue() {
  const keys = (await exists(OTHERS)) ? await othersStore.keys() : [];
  const days = await Promise.all(keys.map(async (key) => (await othersStore.read(key)).since));
  if (days.length) return localStorage.setItem(DUE, String(Math.min(...days) + KEEP));
  localStorage.removeItem(DUE);
  indexedDB.deleteDatabase(OTHERS);
}
/** Kam jemand dreissig Tage nicht wieder, verschwindet sein Text von diesem Gerät. Das löst jede Seite aus, auch ohne Anmeldung. */
export async function forgetOld() {
  for (const key of await othersStore.keys()) if ((await othersStore.read(key)).since + KEEP <= Date.now()) await othersStore.erase(key);
  await noteDue();
}
async function bringBack(memberId) {
  if (!(await exists(OTHERS))) return;
  for (const key of (await othersStore.keys()).filter(([member]) => member === memberId)) {
    if ((await deviceStore.read(key)) === null) await deviceStore.write(key, (await othersStore.read(key)).value);
    await othersStore.erase(key);
  }
  await noteDue();
}

/**
 * Der Speicher für eine Person auf diesem Gerät.
 * @param {string} memberId
 * @param {{ own: boolean, preview?: boolean }} setup own: Hat die Person beim Anmelden gesagt, dass es ihr Gerät ist?
 * @returns {Promise<{ place: "device" | "window", read, write, erase, list }>} place: «window» heisst, es lebt nur so lange wie dieses Fenster
 */
export async function openDevice(memberId, { own, preview = false }) {
  let store = own ? deviceStore : windowStore();
  if (preview) store = previewStore();
  else if (own)
    // Manche Browser sperren die Datenbank, zum Beispiel in einem privaten Fenster. Dann bleibt nur das Fenster selbst, und die Seite sagt es.
    await deviceStore.keys().then(
      () => bringBack(memberId).catch(() => {}),
      () => {
        store = windowStore();
      },
    );
  const keyOf = (kind, id) => [memberId, kind, id];
  return {
    place: store.place,
    read: (kind, id) => store.read(keyOf(kind, id)),
    write: (kind, id, value) => store.write(keyOf(kind, id), value),
    erase: (kind, id) => store.erase(keyOf(kind, id)),
    /** Kennungen von allem Ungesendeten einer Art. */
    list: async (kind) => (await store.keys()).filter(([member, what]) => member === memberId && what === kind).map(([, , id]) => id),
  };
}

/** Wie vieles einer Person auf diesem Gerät liegt und noch nicht im Konto ist. Vor dem Abmelden fragt die Seite danach. */
export async function countUnsent(memberId) {
  try {
    if (!(await exists(DATABASE))) return 0;
    return (await deviceStore.keys()).filter(([member]) => member === memberId).length;
  } catch {
    return 0;
  }
}

/**
 * Hält etwas für dieses Fenster besetzt, damit nicht zwei Fenster dasselbe Dokument auf dem Gerät überschreiben.
 * @param {string} name
 * @param {() => void} onLost ein anderes Fenster hat es übernommen
 * @returns {Promise<{ held: boolean, take: () => Promise<void>, release: () => void }>} held: false heisst, es ist schon anderswo offen. take() holt es hierher
 */
export async function claim(name, onLost) {
  if (!globalThis.navigator?.locks) return { held: true, take: async () => {}, release: () => {} }; // sehr alte Browser
  let release = () => {};
  const ask = (options) =>
    new Promise((resolve) => {
      navigator.locks
        .request(`openahv.${name}`, options, (lock) => {
          resolve(lock !== null);
          return lock && new Promise((done) => (release = done)); // prettier-ignore
        })
        .catch(onLost);
    });
  const claimed = {
    held: await ask({ ifAvailable: true }),
    async take() {
      claimed.held = await ask({ steal: true });
    },
    release: () => release(),
  };
  return claimed;
}

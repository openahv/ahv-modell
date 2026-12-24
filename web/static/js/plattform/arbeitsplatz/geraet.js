// Was auf diesem Gerät liegt, bis es im Konto ist. Nur Ungesendetes, nie mehr: Ist es im Konto, verschwindet es hier wieder.
//
// Drei Regeln:
// - Auf einem fremden Gerät bleibt nichts liegen (W-14). Dann gibt es Ungesendetes nur im offenen Fenster.
// - Was einem Konto gehört, bekommt nie ein anderes. Darum steht vor jedem Schlüssel die Kennung der Person.
// - Wer sich abmeldet, nimmt alles mit. Das erledigt sitzung.js, es löscht die ganze Datenbank «openahv.konto».
//
// localStorage geht dafür nicht: Es hält die Seite bei jedem Schreiben an, und bei 5 MB ist Schluss.

export const DATABASE = "openahv.konto";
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

let opening = null;
function database() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.addEventListener("upgradeneeded", () => request.result.createObjectStore(STORE));
    request.addEventListener("error", () => reject(request.error));
    request.addEventListener("blocked", () => reject(new Error("blocked")));
    request.addEventListener("success", () => {
      const open = request.result;
      const forget = () => {
        opening = null;
      };
      // Meldet sich jemand in einem anderen Fenster ab, löscht es die Datenbank. Solange sie hier offen ist, ginge das nicht.
      open.addEventListener("versionchange", () => {
        open.close();
        forget();
      });
      open.addEventListener("close", forget);
      resolve(open);
    });
  }).catch((error) => {
    opening = null;
    throw error;
  });
  return opening;
}

async function run(mode, work) {
  const open = await database();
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

const deviceStore = {
  place: "device",
  read: async (key) => (await run("readonly", (store) => store.get(key))) ?? null,
  write: (key, value) => run("readwrite", (store) => store.put(value, key)),
  erase: (key) => run("readwrite", (store) => store.delete(key)),
  keys: () => run("readonly", (store) => store.getAllKeys()),
};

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
    await deviceStore.keys().catch(() => {
      store = windowStore();
    });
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
    if ((await indexedDB.databases?.())?.every(({ name }) => name !== DATABASE)) return 0; // nicht extra dafür anlegen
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

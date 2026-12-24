// Eine kleine Nachbildung von IndexedDB, gerade so viel, wie arbeitsplatz/geraet.js benutzt. Node hat keine. Sie hält sich an die Reihenfolge des echten
// Vorbilds: Ergebnisse kommen später, ein Vorgang ist erst mit «complete» fertig, und Löschen wartet, bis jede offene Verbindung zu ist.

const later = (run) => setImmediate(run);

class Events extends EventTarget {
  fire(name) {
    this.dispatchEvent(new Event(name));
  }
}
class Request extends Events {
  constructor(work) {
    super();
    later(() => {
      try {
        this.result = work?.();
      } catch (error) {
        this.error = error;
      }
      this.fire(this.error ? "error" : "success");
    });
  }
}

export function fakeIndexedDb() {
  const databases = new Map(); // Name -> { stores, open }
  const nameOf = (key) => JSON.stringify(key);

  class Connection extends Events {
    constructor(kept) {
      super();
      this.kept = kept;
      kept.open.add(this);
    }
    createObjectStore(name) {
      this.kept.stores.set(name, new Map());
    }
    close() {
      this.kept.open.delete(this);
    }
    transaction(name, mode) {
      if (!this.kept.open.has(this)) throw new DOMException("closed", "InvalidStateError");
      const transaction = new Events();
      const entries = this.kept.stores.get(name);
      const run = (work) => {
        const request = new Request(work);
        request.addEventListener("success", () => later(() => transaction.fire("complete")));
        return request;
      };
      const writing = (work) => {
        if (mode !== "readwrite") throw new DOMException("read only", "ReadOnlyError");
        return run(work);
      };
      transaction.objectStore = () => ({
        get: (key) => run(() => structuredClone(entries.get(nameOf(key)))),
        put: (value, key) => {
          const copy = structuredClone(value); // wie das Vorbild sofort, nicht erst beim Schreiben
          return writing(() => void entries.set(nameOf(key), copy));
        },
        delete: (key) => writing(() => void entries.delete(nameOf(key))),
        getAllKeys: () => run(() => Array.from(entries.keys(), (key) => JSON.parse(key))),
      });
      return transaction;
    }
  }

  return {
    databases: async () => Array.from(databases.keys(), (name) => ({ name, version: 1 })),
    open(name) {
      const request = new Events();
      later(() => {
        const isNew = !databases.has(name);
        if (isNew) databases.set(name, { stores: new Map(), open: new Set() });
        request.result = new Connection(databases.get(name));
        if (isNew) request.fire("upgradeneeded");
        request.fire("success");
      });
      return request;
    },
    deleteDatabase(name) {
      const request = new Events();
      const kept = databases.get(name);
      for (const connection of kept?.open ?? []) connection.fire("versionchange");
      const tryAgain = () => {
        if (kept?.open.size) return later(tryAgain);
        if (databases.get(name) === kept) databases.delete(name);
        request.fire("success");
      };
      later(tryAgain);
      return request;
    },
  };
}

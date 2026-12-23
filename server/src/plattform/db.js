// Eine Datenbank, zwei Motoren: D1 bei Cloudflare und SQLite in Node. Beide verstehen dasselbe SQL.
//
//   await db.one("SELECT … WHERE id = ?", id)          erste Zeile oder null
//   await db.all("SELECT …")                           alle Zeilen
//   await db.value("SELECT count(*) …")                erster Wert der ersten Zeile oder null
//   await db.run("UPDATE … WHERE revision = ?", n)     true, wenn sich etwas geändert hat
//   await db.batch([step, step, bedingt && step])      alles oder nichts
//
// Ein Schritt ist `[sql, ...werte]`. Es gibt keine Transaktion mit Fragen dazwischen, denn D1 kennt nur Bündel. Muss etwas zusammen
// geschehen (Entscheid und Protokoll, Einwilligung und Fassung), gibt die Funktion darum ihren Schritt zurück, statt selbst zu schreiben.
//
// Werte stehen nie im SQL-Text, immer als `?`. Ein Test sucht nach Ausnahmen.

/** Eine Regel der Datenbank hat Nein gesagt, oder eine Form stimmt nicht. */
export class DbError extends Error {
  /**
   * @param {"rule" | "unique" | "form" | "reference" | "other"} kind
   * @param {string} detail bei «rule» der Satz aus der Migration, bei «unique» die Spalte
   */
  constructor(kind, detail) {
    super(`${kind}: ${detail}`);
    this.name = "DbError";
    this.kind = kind;
    this.detail = detail;
  }
}

/** Macht aus der Meldung eines Motors einen DbError. D1 verpackt denselben Satz in «D1_ERROR: … : SQLITE_CONSTRAINT…». */
export function explain(error) {
  const text = String(error?.message ?? error)
    .replace(/^(?:D1_[A-Z_]*ERROR: )+/, "")
    .replace(/(?:: SQLITE_\w+)?(?: \(extended: \w+\))?$/, "");
  const failed = /^(UNIQUE|CHECK|NOT NULL|FOREIGN KEY) constraint failed(?:: (.*))?$/.exec(text);
  if (failed) {
    const kind = { UNIQUE: "unique", CHECK: "form", "NOT NULL": "form", "FOREIGN KEY": "reference" }[failed[1]];
    return new DbError(kind, failed[2] ?? "");
  }
  if (/^cannot store \w+ value in \w+ column/.test(text)) return new DbError("form", text);
  // Die Sätze unserer eigenen Regeln beginnen mit dem Namen der Tabelle: «edition: wartet auf das Team»
  if (/^[a-z_]+: /.test(text) && !/^(near|no such|incomplete)/.test(text)) return new DbError("rule", text);
  return new DbError("other", text);
}

// Grenzen von D1. Node kennt sie nicht, darum prüfen wir sie überall. Sonst wäre auf dem Laptop grün, was später scheitert.
const MAX_VALUES = 100;
const MAX_SQL = 100_000;
const MAX_TEXT = 2_000_000;

function checked([sql, ...values]) {
  if (typeof sql !== "string" || sql.length > MAX_SQL) throw new TypeError("SQL fehlt oder ist zu lang");
  if (values.length > MAX_VALUES) throw new TypeError(`${values.length} Werte, D1 nimmt höchstens ${MAX_VALUES}`);
  const plain = values.map((value) => {
    if (value === undefined) throw new TypeError(`Ein Wert ist undefined in: ${sql.slice(0, 80)}`);
    if (typeof value === "boolean") return value ? 1 : 0;
    if (typeof value === "string" && value.length > MAX_TEXT) throw new TypeError("Text über 2 MB");
    if (value !== null && !["string", "number"].includes(typeof value))
      throw new TypeError(`Ein Wert ist kein Text und keine Zahl in: ${sql.slice(0, 80)}`);
    return value;
  });
  return { sql, values: plain };
}

/** @param {() => { query(step): Promise<{ rows: object[], changed: boolean }>, batch(steps): Promise<{ rows: object[], changed: boolean }[]> }} driver */
export function database(driver) {
  async function query(step) {
    const ready = checked(step);
    try {
      return await driver().query(ready);
    } catch (error) {
      throw explain(error);
    }
  }
  return {
    one: async (...step) => (await query(step)).rows[0] ?? null,
    all: async (...step) => (await query(step)).rows,
    value: async (...step) => {
      const row = (await query(step)).rows[0];
      return row ? Object.values(row)[0] : null;
    },
    run: async (...step) => (await query(step)).changed,
    async batch(steps) {
      const ready = steps.filter(Boolean).map(checked);
      if (!ready.length) return [];
      try {
        return await driver().batch(ready);
      } catch (error) {
        throw explain(error);
      }
    },
  };
}

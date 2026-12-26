// Alle privaten Notizen einer Person, einmal geladen und dann im Browser gehalten. Darum geht auch die Suche darin nie an den Server.
//
//   const notebook = openNotebook({ device });
//   const id = notebook.write({ anchor: "regler:reference_age_men", anchor_label: "Referenzalter Männer", body: "Nachfragen", model });
//   notebook.write({ id, body: "Nachfragen in der Kommission" });
//   const undo = notebook.remove(id);
//
// Gespeichert wird wie bei einem Vorschlag (speichern.js): zuerst auf dem Gerät, dann im Konto, auf einem fremden Gerät nur im Konto.
// Zwei Geräte: Haben beide dieselbe Notiz geändert, stehen nachher beide Texte da, jeder als eigene Notiz. Hat eines sie gelöscht, während das andere
// daran schrieb, bleibt der Text. Die Person wählt, indem sie eine davon löscht.

import { ApiError, call, isPreview, newId } from "../api.js";
import { isOwnDevice } from "../sitzung.js";
import { claim, openDevice } from "./geraet.js";
import { attach, isInAccount, PACE, PASSING, STOPPED } from "./speichern.js";

export const MOST_LETTERS = 4000;
const FIELDS = ["document", "anchor", "anchor_detail", "anchor_label", "body", "seen", "model"]; // was der Browser schickt
const MOST_TRIED = 30; // so viele verschiedene Texte ohne Antwort merkt sich eine Notiz
const EMPTY = { document: null, anchor_detail: null, anchor_label: "", seen: null };
const contentOf = (note) => Object.fromEntries(FIELDS.map((name) => [name, note[name]]));
const isSame = (a, b) => FIELDS.every((name) => JSON.stringify(a[name]) === JSON.stringify(b[name]));

class Notebook {
  #device;
  #ask;
  #isThere;
  #listeners = new Set();
  #notes = new Map(); // Kennung -> Notiz, so wie die Person sie sieht. Wird nie verändert, nur ersetzt
  // Kennung -> { note, revision, tried }: noch nicht im Konto. note null heisst gelöscht. revision ist die Nummer, die wir kennen. tried sind die Texte,
  // die schon einmal unterwegs waren, ohne dass eine Antwort kam. Steht einer davon im Konto, war das dieses Gerät und kein anderes
  #waiting = new Map();
  #kept = new Map(); // Kennung -> was davon auf dem Gerät liegt
  #moved = new Map(); // alte Kennung -> neue. Eine gelöschte lässt sich nicht nochmals vergeben
  #gone = new Set(); // hier gelöscht. Eine Liste von vorhin bringt sie nicht zurück
  #asOf = null; // Zeit des Servers beim letzten Holen. Null, solange die Liste noch fehlt
  #timers = { device: null, account: null };
  #sending = null;
  #failures = 0;
  #problem = null;
  #refused = new Map(); // Kennung -> warum. Dafür ist im Konto kein Platz. Hinaus geht es erst wieder, wenn sich hier etwas geändert hat
  #closed = false;

  constructor({ device, ask, isThere }) {
    this.#device = device;
    this.#ask = ask;
    this.#isThere = isThere;
  }

  // ---- Lesen --------------------------------------------------------------------------------------------------------------------------------

  /** Alle Notizen, die neuste zuerst. */
  get all() {
    return [...this.#notes.values()].sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
  }
  /** Ist die Liste aus dem Konto schon da? */
  get isLoaded() {
    return this.#asOf !== null;
  }
  get(id) {
    return this.#notes.get(this.#idOf(id)) ?? null;
  }
  /** Die Notizen an einem Ort. @param {string | null} [document] die zu diesem Vorschlag und die zu keinem. Ohne Angabe alle */
  at(anchor, document = null) {
    return this.all.filter((note) => note.anchor === anchor && (document === null || note.document === null || note.document === document));
  }
  /** Wie viele Notizen hängen an jedem Ort? @param {string | null} document die zu diesem Vorschlag und die zu keinem */
  countAt(document) {
    const counts = new Map();
    for (const note of this.#notes.values())
      if (note.document === document || note.document === null) counts.set(note.anchor, (counts.get(note.anchor) ?? 0) + 1);
    return counts;
  }
  #idOf(id) {
    return this.#moved.has(id) ? this.#idOf(this.#moved.get(id)) : id;
  }

  /** Wo das Neuste liegt. Dieselbe Form wie bei einem Dokument, damit attach() beide versteht. */
  get state() {
    const isSafe = [...this.#waiting].every(([id, entry]) => this.#kept.get(id) === entry);
    const place = this.#waiting.size === 0 ? "account" : this.#device.place === "device" && isSafe ? "device" : "window";
    return { place, busy: this.#waiting.size > 0 && this.#problem === null, problem: this.#problem };
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
  #tell() {
    for (const listener of this.#listeners) listener();
  }

  // ---- Schreiben ------------------------------------------------------------------------------------------------------------------------------

  /**
   * Legt eine Notiz an oder ändert sie. Was beim Ändern fehlt, bleibt, wie es war. Ohne Text wartet sie, bis einer dasteht.
   * @param {{ id?: string, anchor?: string, anchor_label?: string, anchor_detail?: object | null, document?: string | null, body?: string, seen?: object | null,
   *   model?: { version: string, commit: string } }} change
   * @returns {string} ihre Kennung
   */
  write({ id: given = newId(), ...change }) {
    const id = this.#idOf(given);
    const known = this.#notes.get(id) ?? null;
    const note = { id, ...EMPTY, revision: 0, ...known, ...change, updated_at: new Date().toISOString() };
    if (known && isSame(known, note)) return id;
    this.#notes.set(id, note);
    if (note.body.trim()) this.#wait(id, note, note.revision);
    else this.#tell();
    return id;
  }

  /** Löscht eine Notiz. @returns {() => string} holt sie zurück und gibt ihre Kennung */
  remove(given) {
    const id = this.#idOf(given);
    const note = this.#notes.get(id);
    const { revision, tried } = this.#waiting.get(id) ?? { revision: note.revision, tried: [] };
    this.#notes.delete(id);
    this.#gone.add(id);
    if (revision > 0 || tried.length) this.#wait(id, null, revision);
    else {
      this.#waiting.delete(id); // sie kam noch nie im Konto an
      this.#refused.delete(id);
      if (!this.#waiting.size) this.#problem = null;
      this.#touch();
    }
    return () => {
      const waits = this.#waiting.get(id);
      const isOnItsWay = waits ? waits.note !== null || waits.tried.length > tried.length : revision > 0 || tried.length > 0;
      if (isOnItsWay) return this.write(contentOf(note));
      this.#gone.delete(id);
      this.#notes.set(id, note);
      this.#wait(id, note, revision);
      return id;
    };
  }

  #wait(id, note, revision) {
    this.#refused.clear();
    const before = this.#waiting.get(id);
    this.#waiting.set(id, { note, revision: before?.revision ?? revision, tried: before?.tried ?? [] });
    this.#touch();
  }

  #touch() {
    const { device, foreign, account } = PACE;
    if (this.#closed) return;
    this.#timers.device ??= setTimeout(() => this.#toDevice(), device);
    if (this.#waiting.size && !STOPPED.has(this.#problem?.code))
      this.#timers.account ??= setTimeout(() => this.send(), this.#device.place === "device" ? account : foreign);
    this.#tell();
  }

  async #toDevice() {
    clearTimeout(this.#timers.device);
    this.#timers.device = null;
    if (this.#closed || this.#device.place !== "device") return;
    try {
      for (const [id, entry] of this.#waiting) {
        if (this.#kept.get(id) === entry) continue;
        await this.#device.write("note", id, entry);
        this.#kept.set(id, entry);
      }
      for (const id of [...this.#kept.keys()]) {
        if (this.#waiting.has(id)) continue;
        await this.#device.erase("note", id);
        this.#kept.delete(id);
      }
    } catch {
      // Kein Platz mehr, oder die Datenbank ist weg. `state` sagt dann «window»
    }
    this.#tell();
  }

  // ---- Ins Konto ------------------------------------------------------------------------------------------------------------------------------

  /** Schickt, was noch nicht im Konto ist. Wirft nie, der Grund steht in `state.problem`. */
  send() {
    clearTimeout(this.#timers.account);
    this.#timers.account = null;
    this.#sending ??= this.#sendAll().finally(() => {
      this.#sending = null;
      this.#tell();
    });
    return this.#sending;
  }

  async #sendAll() {
    try {
      // Was dazukommt, während etwas unterwegs ist, geht gleich mit. Was auf seinen Vorschlag wartet, kommt beim nächsten Mal dran.
      const later = new Set();
      // Ist das Konto voll, wartet diese eine, und die anderen gehen trotzdem. Gelöschte gehen immer zuerst, denn sie machen Platz.
      for (;;) {
        const next = [...this.#waiting.keys()].filter((one) => !later.has(one) && !this.#refused.has(one));
        const id = next.find((one) => this.#waiting.get(one).note === null) ?? next[0];
        if (id === undefined || this.#closed) break;
        try {
          if (!(await this.#sendOne(id))) later.add(id);
        } catch (error) {
          if (!(error instanceof ApiError) || error.code !== "too_large") throw error;
          this.#refused.set(id, error);
        }
      }
      this.#failures = 0;
      this.#problem = [...this.#refused.values()].at(-1) ?? null;
      if (later.size) this.#touch();
    } catch (error) {
      if (!(error instanceof ApiError)) globalThis.reportError?.(error);
      this.#problem = error instanceof ApiError ? error : new ApiError("unavailable");
      if (PASSING.has(this.#problem.code)) this.#tryLater(this.#problem);
    }
    await this.#toDevice();
  }

  #tryLater({ retryAfter }) {
    const pause = retryAfter ? retryAfter * 1000 : (PACE.retry[this.#failures] ?? PACE.retry.at(-1));
    this.#failures += 1;
    clearTimeout(this.#timers.account);
    this.#timers.account = setTimeout(() => this.send(), pause);
  }

  /** @returns {Promise<boolean>} false, wenn sie noch warten muss */
  async #sendOne(id) {
    const { note } = this.#waiting.get(id);
    if (note?.document && !(await this.#isThere(note.document))) return false;
    let entry = this.#waiting.get(id); // erst jetzt, denn inzwischen schrieb vielleicht jemand weiter
    if (!entry) return true; // oder ihr Vorschlag ist seither endgültig gelöscht
    // Bevor etwas hinausgeht, steht auf dem Gerät, dass es unterwegs war. Sonst hielte sich dieses Gerät später für ein anderes.
    const body = entry.note?.body ?? null;
    if (!entry.tried.includes(body)) entry = { ...entry, tried: [...entry.tried, body].slice(-MOST_TRIED) };
    this.#waiting.set(id, entry);
    await this.#toDevice();
    try {
      if (entry.note === null) {
        // Kam nie eine Antwort, ist es höchstens der erste Stand. Steht ein anderer da, kommt er zurück, und keepBoth() sieht, von wem er ist.
        await this.#ask("DELETE", `/notes/${id}?revision=${Math.max(1, entry.revision)}`);
        this.#done(id, entry);
      } else this.#arrived(await this.#ask("PUT", `/notes/${id}`, { ...contentOf(entry.note), revision: entry.revision }), entry);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (!this.#waiting.has(id)) return true;
      if (error.code === "conflict") this.#keepBoth(error.current);
      else if (error.code === "not_found" && this.#waiting.get(id)?.note === null) this.#waiting.delete(id);
      else if (error.code === "not_found") this.#renew(id, { ...this.#notes.get(id), revision: 0 });
      else if (error.code === "invalid" && error.field === "document") this.#replace(id, { ...this.#notes.get(id), document: null });
      else throw error;
    }
    return true;
  }

  #done(id, entry) {
    if (this.#waiting.get(id) === entry) this.#waiting.delete(id);
  }

  // Angekommen. Schrieb die Person inzwischen weiter, wartet das Neue schon und bekommt jetzt die richtige Nummer.
  #arrived(answer, entry) {
    const { id, revision } = answer;
    const now = this.#waiting.get(id);
    if (now === entry) {
      this.#waiting.delete(id);
      this.#notes.set(id, answer);
    } else if (now) this.#waiting.set(id, { note: now.note, revision, tried: [] });
    if (now !== entry && this.#notes.has(id)) this.#notes.set(id, { ...this.#notes.get(id), revision });
  }

  #replace(id, note) {
    this.#notes.set(id, note);
    this.#wait(id, note, note.revision);
  }

  // Im Konto steht etwas anderes. War es dieses Gerät selbst, und nur die Antwort ging verloren, geht es einfach weiter. Sonst bleibt die eigene Notiz,
  // wo die Person gerade schreibt, und die andere bekommt daneben einen eigenen Platz. Wollte sie sie löschen, bleibt, was das andere Gerät schrieb.
  #keepBoth(current) {
    const { id, revision } = current;
    const { note, tried } = this.#waiting.get(id);
    const isOwn = tried.includes(current.body);
    if (note === null && !isOwn) {
      this.#waiting.delete(id);
      this.#gone.delete(id);
      this.#notes.set(id, current);
      return;
    }
    this.#waiting.set(id, { note, revision, tried: [] });
    if (this.#notes.has(id)) this.#notes.set(id, { ...this.#notes.get(id), revision });
    if (!isOwn) this.write(contentOf(current));
  }

  // Ein anderes Gerät hat sie gelöscht, während hier jemand daran schrieb. Der Text lebt unter einer neuen Kennung weiter.
  #renew(id, note) {
    const next = newId();
    this.#moved.set(id, next);
    this.#notes.delete(id);
    this.#waiting.delete(id);
    this.#replace(next, { ...note, id: next });
  }

  // ---- Aus dem Konto --------------------------------------------------------------------------------------------------------------------------

  /** Holt beim ersten Mal alles, danach nur, was sich änderte. @returns {Promise<boolean>} false: Es geht gerade nicht, und nichts hat sich geändert */
  async refresh() {
    try {
      await this.#pull();
      return true;
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      return false;
    }
  }

  async #pull() {
    const query = this.#asOf === null ? [] : [`since=${encodeURIComponent(this.#asOf)}`];
    const gone = [];
    let asOf = null;
    let cursor = null;
    do {
      const parts = [...query, ...(cursor === null ? [] : [`cursor=${encodeURIComponent(cursor)}`])].join("&");
      const answer = await this.#ask("GET", parts ? `/notes?${parts}` : "/notes");
      asOf ??= answer.as_of; // die Zeit vor der ersten Seite. Was beim Blättern dazukam, kommt beim nächsten Mal nochmals
      for (const note of answer.items) this.#take(note);
      gone.push(...(answer.deleted ?? []));
      cursor = answer.next;
    } while (cursor !== null);
    for (const id of gone) if (!this.#waiting.has(id)) this.#notes.delete(id);
    this.#asOf = asOf;
    this.#tell();
  }

  #take(note) {
    const { id, revision } = note;
    const waiting = this.#waiting.get(id);
    if (waiting) {
      // Was hier wartet, klärt send(). Nur ein Löschen gilt nicht mehr, wenn das andere Gerät inzwischen daran geschrieben hat. Steht dort der eigene Text,
      // dessen Antwort verloren ging, war es kein anderes.
      if (waiting.note !== null || revision <= waiting.revision || waiting.tried.includes(note.body)) return;
      this.#waiting.delete(id);
    } else if (this.#gone.has(id) || (this.#notes.get(id)?.revision ?? 0) > revision) return; // eine Antwort von vorhin
    this.#gone.delete(id);
    this.#notes.set(id, note);
  }

  /** Legt dazu, was noch auf diesem Gerät liegt, und holt den Rest. @returns {Promise<boolean>} false: Das Konto antwortet gerade nicht */
  async open() {
    for (const id of await this.#device.list("note").catch(() => [])) {
      const entry = await this.#device.read("note", id).catch(() => null);
      if (!entry) continue;
      this.#waiting.set(id, entry);
      this.#kept.set(id, entry);
      if (entry.note) this.#notes.set(id, entry.note);
      else this.#gone.add(id);
    }
    this.#tell();
    const isLoaded = await this.refresh();
    if (this.#waiting.size) await this.send();
    return isLoaded;
  }

  /** Dieses Dokument ist endgültig gelöscht und mit ihm seine Notizen, auch was davon hier noch wartet. So steht es in der Rückfrage. */
  forget(documentId) {
    for (const [id, note] of this.#notes) {
      if (note.document !== documentId) continue;
      this.#gone.add(id);
      for (const known of [this.#notes, this.#waiting, this.#refused]) known.delete(id);
    }
    if (!this.#waiting.size) this.#problem = null;
    this.#touch();
  }

  // ---- Von aussen, wie bei einem Dokument ------------------------------------------------------------------------------------------------------

  hurry() {
    if (!this.#waiting.size) return;
    this.#toDevice();
    if (this.#problem === null) this.send();
  }
  async resume() {
    this.#failures = 0;
    this.#refused.clear();
    await this.send();
    if (this.#problem === null && !this.#closed) await this.refresh();
  }
  close() {
    this.#closed = true;
    for (const timer of Object.values(this.#timers)) clearTimeout(timer);
  }
}

/**
 * Öffnet das Notizbuch. Bis open() fertig ist, steht nur darin, was noch auf dem Gerät lag.
 * @param {{ device: object, ask?: typeof call, isThere?: (documentId: string) => Promise<boolean> }} setup isThere: Steht dieser Vorschlag schon im Konto?
 *   Eine Notiz zu einem ganz neuen wartet so lange
 */
export const openNotebook = ({ device, ask = call, isThere = async () => true }) => new Notebook({ device, ask, isThere });

/**
 * Das Notizbuch einer Person in diesem Fenster, verbunden mit der Seite. Es füllt sich von selbst, ohne Leitung später.
 * @param {{ id: string }} member
 * @param {{ device?: object, isThere?: (documentId: string) => Promise<boolean> }} [more] device: wenn die Seite schon einen offen hat
 */
export async function startNotebook(member, { device: known = null, isThere = null } = {}) {
  const device = known ?? (await openDevice(member.id, { own: isOwnDevice(), preview: isPreview() }));
  // Ist OpenAHV in zwei Fenstern offen, sichert nur das erste auf dem Gerät. Sonst schickten beide dasselbe, und jedes hielte das andere für ein fremdes.
  const { held } = await claim(`notizen.${member.id}`, () => {});
  const notebook = openNotebook({
    device: held ? device : { ...device, place: "window", list: async () => [] },
    isThere: isThere ?? ((id) => isInAccount(device, id)),
  });
  attach(notebook, member);
  notebook.open();
  return notebook;
}

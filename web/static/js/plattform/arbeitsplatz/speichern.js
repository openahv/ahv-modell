// Ein offenes Dokument: was die Person sieht, was auf dem Gerät liegt und was im Konto. Geht für Vorschläge, eigene Grafiken und Folien.
//
//   const draft = await openDraft(id, { device });              oder newDraft("proposal", { title, draft }, { device })
//   draft.change((now) => { now.draft.summary = text; }, { key: "summary" });
//   draft.undo();
//   draft.subscribe(() => …);                                   nach jeder Änderung an Inhalt oder Stand
//
// Zuerst das Gerät, dann das Konto: nach einer Sekunde liegt eine Änderung auf dem Gerät, nach zehn im Konto. Auf einem fremden Gerät bleibt nichts
// liegen, dort geht sie nach drei Sekunden ins Konto.
//
// - Zwei Geräte: Kommt vom Server ein anderer Stand zurück, führt zusammenfuehren.js beide zusammen. Was beide änderten, steht in `conflicts`.
// - Verlorene Antwort: Weiss niemand, ob etwas ankam, geht zuerst genau dasselbe nochmals hinaus und erst danach das Neue. Der Server erkennt es wieder.
// - Ohne Verbindung und nach dem Ablauf der Sitzung bleibt alles auf dem Gerät, bis es wieder geht.

import { ApiError, call, newId } from "../api.js";
import { onSessionChange } from "../sitzung.js";
import { claim } from "./geraet.js";
import { merge, quietInProposal, same, textOf, wholeInProposal, withValueAt } from "./zusammenfuehren.js";

/** Millisekunden, bis eine Änderung auf dem Gerät und im Konto liegt, und die Pausen zwischen zwei Versuchen. */
export const PACE = { device: 1000, account: 10_000, foreign: 3000, retry: [10_000, 20_000, 40_000, 60_000] };
const MOST_STEPS = 200; // so weit geht «Zurück»
const MOST_ROUNDS = 5; // so oft nacheinander kommt ein anderes Gerät dazwischen, bevor wir eine Pause machen

// Hier hilft Warten. Bei allem anderen braucht es die Person: anmelden, etwas kürzen, etwas zurückholen.
export const PASSING = new Set(["offline", "unavailable", "paused", "too_many"]);
// Hier weiss niemand, ob es ankam.
const UNSURE = new Set(["offline", "unavailable"]);
// Hier nützt auch ein neuer Versuch nach der nächsten Änderung nichts.
export const STOPPED = new Set(["not_signed_in", "factor_missing", "blocked", "not_allowed"]);

const PROPOSAL = { whole: wholeInProposal, quiet: quietInProposal };
/** Die Regeln fürs Zusammenführen einer Art. Jene der Grafiken und Vorträge gehören 132 und laden erst, wenn hier so etwas liegt. */
const rulesOf = async (kind) => (kind === "proposal" ? PROPOSAL : (await import("../grafiken/regeln.js")).rules);
const stateOf = ({ title, draft }) => ({ title, draft });

class Draft {
  #id;
  #kind;
  #device;
  #ask;
  #rules;
  #listeners = new Set();
  #base; // der letzte Stand im Konto: { revision, updated_at, title, draft }. Null, solange es das Dokument dort nicht gibt
  #mine; // was die Person sieht: { title, draft }. Wird nie verändert, nur ersetzt
  #sent; // unterwegs oder ohne Antwort geblieben: { title, draft, aside, revision }. Mit der Nummer, für die es gedacht war
  #aside; // der eigene Inhalt vor einem Streit. Geht mit, damit er im Verlauf liegt
  #conflicts;
  #typedAt = null; // seit dieses Fenster offen ist
  #changedAt;
  #kept = null; // dieser Stand liegt auf dem Gerät
  #undo = [];
  #redo = [];
  #timers = { device: null, account: null };
  #sending = null;
  #failures = 0;
  #problem = null;
  #gone = false;
  #lost = false; // ein anderes Fenster hat übernommen
  #closed = false;
  #card = null;

  constructor({ id, kind, device, ask, rules, base = null, mine, sent = null, aside = null, conflicts = [], changedAt = null, document = null }) {
    this.#id = id;
    this.#kind = kind;
    this.#device = device;
    this.#ask = ask;
    this.#rules = rules ?? (kind === "proposal" ? PROPOSAL : {});
    this.#base = base;
    this.#mine = mine;
    this.#sent = sent;
    this.#aside = aside;
    this.#conflicts = conflicts;
    this.#changedAt = changedAt;
    if (document) this.#learn(document);
  }

  // ---- Lesen --------------------------------------------------------------------------------------------------------------------------------

  get id() {
    return this.#id;
  }
  get kind() {
    return this.#kind;
  }
  get title() {
    return this.#mine.title;
  }
  /** Der Inhalt. Nicht verändern, dafür gibt es change(). */
  get content() {
    return this.#mine.draft;
  }
  /** Stellen, die zwei Geräte verschieden änderten: { path, kept, other }. Der Weg beginnt mit «title» oder «draft». */
  get conflicts() {
    return this.#conflicts;
  }
  get revision() {
    return this.#base?.revision ?? 0;
  }
  /**
   * Was der Server sonst noch zum Dokument weiss: status, code, share_token, editions, next_edition. Null, solange es im Konto nicht steht. Ändert jemand
   * etwas daran, zum Beispiel mit showShare(), holt refresh() den neuen Stand.
   */
  get card() {
    return this.#card;
  }
  #learn({ draft: _draft, ...card }) {
    this.#card = card;
  }
  get canUndo() {
    return this.#undo.length > 0;
  }
  get canRedo() {
    return this.#redo.length > 0;
  }
  // Gleiches ist hier auch dasselbe Objekt, dafür sorgt #hold(). So kostet die Frage nichts, auch nicht bei jedem Buchstaben.
  // Solange eine Anfrage unterwegs ist, weiss niemand, was im Konto steht. Auch wer gerade zurücknahm, was unterwegs ist, hat darum noch etwas Offenes.
  get #isDirty() {
    if (this.#base === null) return this.#changedAt !== null;
    return this.#mine !== this.#base.state || this.#aside !== null || this.#sent !== null;
  }
  #hold(state) {
    this.#mine = this.#base !== null && same(state, this.#base.state) ? this.#base.state : state;
  }

  /**
   * Wo das Neuste liegt, für den Kopf der Seite.
   * @returns {{ place: "account" | "device" | "window", busy: boolean, problem: ApiError | null, savedAt: string | null, gone: boolean, readOnly: boolean }}
   *   busy: Es ist unterwegs ins Konto, und nichts hält es auf. gone: Ein anderes Gerät hat das Dokument in den Papierkorb gelegt
   */
  get state() {
    const dirty = this.#isDirty;
    const onDevice = this.#device.place === "device" && this.#kept === this.#mine;
    return {
      place: dirty ? (onDevice ? "device" : "window") : "account",
      busy: dirty && this.#problem === null && !this.#gone,
      problem: this.#problem,
      savedAt: this.#base?.updated_at ?? null,
      gone: this.#gone,
      readOnly: this.#lost || this.#closed,
    };
  }

  /** Ruft `listener()` nach jeder Änderung auf, am Inhalt oder am Stand. Gibt eine Funktion zurück, die das beendet. */
  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
  #tell() {
    for (const listener of this.#listeners) listener();
  }

  // ---- Ändern -------------------------------------------------------------------------------------------------------------------------------

  /**
   * Ändert Titel oder Inhalt. `edit` bekommt eine Kopie { title, draft } und darf sie verändern.
   * @param {(now: { title: string, draft: object }) => void} edit
   * @param {{ key?: string | null, gap?: number, longest?: number }} [more] Änderungen mit demselben key, die höchstens gap Millisekunden auseinanderliegen, sind für «Zurück»
   *   eine einzige. So nimmt es nicht Buchstabe für Buchstabe zurück. Wer lange ohne Pause schreibt, hat nach `longest` trotzdem einen neuen Schritt.
   *   Beim Ziehen eines Reglers: ein eigener key je Zug, gap und longest: Infinity
   * @returns {boolean} false, wenn sich nichts geändert hat
   */
  change(edit, { key = null, gap = 2000, longest = 15_000 } = {}) {
    if (this.state.readOnly) return false;
    const next = structuredClone(this.#mine);
    edit(next);
    if (same(next, this.#mine)) return false;
    const last = this.#undo.at(-1);
    const now = Date.now();
    const goesOn = key !== null && last?.key === key && last.open && now - last.at <= gap && now - last.since <= longest && !this.#redo.length;
    if (goesOn) Object.assign(last, { after: next, at: now });
    else this.#undo.push({ key, since: now, at: now, open: true, before: this.#mine, after: next });
    if (goesOn && same(last.before, next)) this.#undo.pop(); // etwas dazugenommen und gleich wieder weggelegt: Da gibt es nichts zurückzunehmen
    if (this.#undo.length > MOST_STEPS) this.#undo.shift();
    this.#redo = [];
    this.#set(next);
    return true;
  }

  /** Nimmt die letzte eigene Änderung zurück. Was inzwischen vom anderen Gerät kam, bleibt. @returns {string | null} ihr key, damit die Seite dorthin zeigt */
  undo() {
    return this.#turn(this.#undo, this.#redo, ({ before, after }) => [after, before]);
  }
  /** Macht das letzte «Zurück» rückgängig. */
  redo() {
    return this.#turn(this.#redo, this.#undo, ({ before, after }) => [before, after]);
  }
  #turn(from, to, sides) {
    if (this.state.readOnly || !from.length) return null;
    const step = from.pop();
    to.push(step);
    const [base, mine] = sides(step);
    this.#set(merge(base, mine, this.#mine, { ...this.#rules, prefer: "mine" }).value);
    return step.key;
  }

  /** Erledigt einen Streitfall. `take: true` nimmt die andere Fassung, sonst bleibt, was dasteht. Beides lässt sich zurücknehmen. */
  settle(conflict, { take }) {
    this.#conflicts = this.#conflicts.filter((entry) => entry !== conflict);
    const changed = take && this.change((now) => Object.assign(now, withValueAt(now, conflict.path, conflict.other)));
    if (!changed) this.#touch();
  }

  #set(next) {
    this.#hold(next);
    this.#typedAt = Date.now();
    this.#changedAt = this.#typedAt;
    this.#touch();
  }

  #touch() {
    const { device, foreign, account } = PACE;
    this.#timers.device ??= setTimeout(() => this.#toDevice(), device);
    if (!STOPPED.has(this.#problem?.code))
      this.#timers.account ??= setTimeout(() => this.send(), this.#device.place === "device" ? account : foreign);
    this.#tell();
  }

  // ---- Auf dem Gerät ------------------------------------------------------------------------------------------------------------------------

  async #toDevice() {
    clearTimeout(this.#timers.device);
    this.#timers.device = null;
    if (this.#lost || this.#closed || this.#device.place !== "device") return;
    const mine = this.#mine;
    try {
      if (this.#isDirty || this.#conflicts.length) {
        await this.#device.write("document", this.#id, {
          kind: this.#kind,
          base: this.#base,
          mine,
          sent: this.#sent,
          aside: this.#aside,
          conflicts: this.#conflicts,
          changedAt: this.#changedAt,
        });
        this.#kept = mine;
      } else await this.#device.erase("document", this.#id);
    } catch {
      this.#kept = null; // Kein Platz mehr, oder die Datenbank ist weg. Der Kopf sagt dann «nur in diesem Fenster»
    }
    this.#tell();
  }

  // ---- Ins Konto ----------------------------------------------------------------------------------------------------------------------------

  /** Schickt ins Konto, was noch nicht dort ist. Wirft nie: Was im Weg steht, sagt `state.problem`. */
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
    if (this.#gone || this.#closed) return;
    try {
      let goOn = this.#sent !== null || this.#isDirty;
      for (let round = 0; goOn; round += 1) {
        if (round >= MOST_ROUNDS) throw new ApiError("unavailable");
        goOn = await this.#sendOnce();
        if (this.#gone || this.#closed) return;
      }
      this.#failures = 0;
      this.#problem = null;
      // Wer inzwischen weiterschrieb, hat wieder zehn Sekunden Zeit.
      if (this.#isDirty) this.#touch();
    } catch (error) {
      if (!(error instanceof ApiError)) globalThis.reportError?.(error);
      this.#problem = error instanceof ApiError ? error : new ApiError("unavailable");
      if (error.code === "not_found") this.#gone = true;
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

  /** Eine Anfrage. @returns {Promise<boolean>} true, wenn gleich die nächste folgen soll */
  async #sendOnce() {
    // Blieb etwas ohne Antwort, geht zuerst genau das nochmals. So gibt es nie zwei Stände, von denen niemand weiss, ob sie ankamen.
    const again = this.#sent !== null;
    this.#sent ??= { ...this.#mine, aside: this.#aside, revision: this.#base?.revision ?? null };
    const sent = this.#sent;
    await this.#toDevice();
    let answer;
    try {
      answer = await (sent.revision === null ? this.#create(sent) : this.#save(sent));
    } catch (error) {
      if (!(error instanceof ApiError) || UNSURE.has(error.code)) throw error;
      this.#sent = null;
      if (error.code !== "conflict") throw error;
      if (error.current) this.#meet(error.current, sent);
      else await this.#rename();
      return this.#isDirty;
    }
    this.#sent = null;
    if (sent.aside !== null && sent.aside === this.#aside) this.#aside = null;
    this.#base = { revision: answer.revision, updated_at: answer.updated_at, state: stateOf(sent) };
    this.#hold(this.#mine);
    if (answer.draft) this.#meet(answer, sent); // beim Anlegen kommt das ganze Dokument zurück. Vielleicht gab es das schon, und ein anderes Gerät war dran
    return again && this.#isDirty;
  }

  #save({ title, draft, aside, revision }) {
    return this.#ask("PUT", `/documents/${this.#id}`, { title, draft, revision, ...(aside === null ? {} : { aside }) });
  }
  #create({ title, draft }) {
    return this.#ask("POST", "/documents", { id: this.#id, kind: this.#kind, title, draft });
  }

  // Im Konto steht ein Stand, den wir nicht kennen: von einem anderen Gerät, oder von uns selbst, und nur die Antwort ging verloren.
  #meet(document, sent) {
    this.#learn(document);
    const theirs = stateOf(document);
    const common = this.#base?.state ?? stateOf(sent ?? document);
    this.#base = { revision: document.revision, updated_at: document.updated_at, state: theirs };
    this.#gone = Boolean(document.deleted_at);
    const before = this.#mine;
    // Schreibt hier gerade jemand, springt ihm der Text nicht unter den Händen weg. Lag die Änderung aber seit gestern hier, gilt die neuere.
    const newer = this.#typedAt !== null || new Date(this.#changedAt ?? 0).toISOString() > document.updated_at;
    const { value, conflicts } = merge(common, before, theirs, {
      ...this.#rules,
      sent: sent ? stateOf(sent) : undefined,
      prefer: newer ? "mine" : "theirs",
    });
    this.#hold(value);
    // Was jetzt vom anderen Gerät dazukam, gehört nicht zur letzten eigenen Änderung. Sonst nähme «Zurück» es mit weg.
    if (this.#undo.length) this.#undo.at(-1).open = false;
    if (!conflicts.length) return;
    this.#aside = before.draft;
    const paths = new Set(conflicts.map(({ path }) => textOf(path)));
    this.#conflicts = [...this.#conflicts.filter(({ path }) => !paths.has(textOf(path))), ...conflicts];
  }

  // Die Kennung ist vergeben oder gehörte etwas, das nach dreissig Tagen im Papierkorb gelöscht wurde. Dasselbe beginnt unter einer neuen.
  async #rename() {
    if (this.#device.place === "device") await this.#device.erase("document", this.#id).catch(() => {});
    this.#id = newId();
    this.#base = null;
    this.#aside = null;
    this.#changedAt ??= Date.now();
  }

  // ---- Von aussen ---------------------------------------------------------------------------------------------------------------------------

  /** Die Seite geht gleich zu oder in den Hintergrund: sofort sichern, zuerst auf dem Gerät. */
  hurry() {
    if (!this.#isDirty) return;
    this.#toDevice();
    if (this.#problem === null) this.send();
  }

  /** Es geht vielleicht wieder: Die Leitung ist zurück, oder dieselbe Person hat sich neu angemeldet. */
  resume() {
    this.#failures = 0;
    return this.send();
  }

  /** Im Konto hat sich vielleicht etwas geändert, zum Beispiel, weil die Person vom Handy zurückkommt. Holt es, ohne etwas zu verlieren. */
  async refresh() {
    // Fehlt noch eine Antwort, klärt das zuerst send().
    const busy = () => this.#base === null || this.#sent !== null || this.#sending !== null || this.state.readOnly;
    if (busy()) return;
    try {
      const document = await this.#ask("GET", `/documents/${this.#id}`);
      this.#learn(document);
      if (busy() || document.revision <= this.#base.revision) this.#tell();
      else {
        this.#meet(document, null);
        this.#touch();
      }
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === "not_found") this.#gone = true;
      this.#tell();
    }
  }

  /** Beim Öffnen: Der Stand im Konto kommt zu dem, was auf dem Gerät lag. Blieb hier eine Antwort aus, klärt es der nächste Versuch. */
  arrive(document) {
    this.#learn(document);
    if (this.#sent === null && this.#base !== null && document.revision > this.#base.revision) this.#meet(document, null);
  }

  /** Ein anderes Fenster hat übernommen. Was hier noch offen ist, geht ins Konto, danach ist hier nur noch lesen. */
  async lose() {
    this.#lost = true;
    clearTimeout(this.#timers.device);
    this.#tell();
    await this.send();
    this.close();
  }

  /** Geht es mit diesem Dokument hier nicht mehr weiter? Nach lose() erst, wenn das Letzte unterwegs war. */
  get isClosed() {
    return this.#closed;
  }

  /** Hört auf. Was noch auf dem Gerät liegt, bleibt dort. */
  close() {
    this.#closed = true;
    for (const timer of Object.values(this.#timers)) clearTimeout(timer);
    this.#tell();
  }

  /** Holt das Dokument aus dem Papierkorb und arbeitet weiter. Ist es dort schon weg, beginnt dasselbe als neues Dokument. */
  async revive() {
    try {
      const document = await this.#ask("POST", `/documents/${this.#id}/restore`);
      this.#meet(document, this.#sent);
      this.#sent = null;
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== "not_found") throw error;
      await this.#rename();
      this.#gone = false;
      this.#sent = null;
    }
    this.#problem = null;
    await this.send();
  }

  // ---- Verlauf ------------------------------------------------------------------------------------------------------------------------------

  /** Frühere Stände, der neuste zuerst: { revision, name, created_at }. */
  states = async () => (await this.#ask("GET", `/documents/${this.#id}/snapshots`)).items;
  stateAt = (revision) => this.#ask("GET", `/documents/${this.#id}/snapshots/${revision}`);

  async #sendFirst() {
    // Beim ersten Mal ist vielleicht noch ein älterer Stand unterwegs.
    for (let round = 0; round < 3 && (round === 0 || this.#isDirty); round += 1) {
      await this.send();
      if (this.#problem) throw this.#problem;
    }
  }

  /** Gibt einem Stand einen Namen. Ohne Nummer dem jetzigen, der geht dafür zuerst ins Konto. */
  async name(name, revision = null) {
    if (revision === null) await this.#sendFirst();
    await this.#ask("PUT", `/documents/${this.#id}/snapshots/${revision ?? this.#base.revision}`, { name });
  }

  /** Macht einen früheren Stand zum jetzigen. Der jetzige kommt vorher in den Verlauf, und «Zurück» geht auch. */
  async restore(revision) {
    await this.#sendFirst();
    const content = await this.stateAt(revision);
    await this.name("", this.#base.revision).catch((error) => {
      if (error.code !== "not_found") throw error; // Ein anderes Gerät war schneller. Dann liegt dieser Stand schon im Verlauf, oder er kommt mit dem Streit hinein
    });
    this.change((now) => {
      now.draft = content;
    });
    await this.send();
  }
}

/**
 * Beginnt ein neues Dokument. Im Konto entsteht es erst mit der ersten Änderung, ausser `keep` steht auf true.
 * @param {"proposal" | "chart" | "deck"} kind
 * @param {{ title: string, draft: object }} start
 * @param {{ device: object, id?: string, keep?: boolean, ask?: typeof call, rules?: object }} setup rules: whole und quiet für merge(), bei Grafiken und Folien
 */
export function newDraft(kind, start, { device, id = newId(), keep = false, ask = call, rules }) {
  const draft = new Draft({ id, kind, device, ask, rules, mine: structuredClone(stateOf(start)), changedAt: keep ? Date.now() : null });
  if (keep) draft.resume();
  return draft;
}

/**
 * Öffnet ein Dokument aus dem Konto und legt dazu, was davon noch auf diesem Gerät liegt.
 * @param {{ device: object, ask?: typeof call, rules?: object, onMade?: (draft: Draft) => void }} setup onMade: Das Dokument ist da, aber noch ist nichts
 *   hinausgegangen
 * @returns {Promise<Draft>} Wirft ApiError, wenn es weder hier noch dort etwas gibt
 */
export async function openDraft(id, { device, ask = call, rules, onMade = () => {} }) {
  const known = await device.read("document", id).catch(() => null);
  const make = async (setup) => {
    const draft = new Draft({ id, device, ask, rules: rules ?? (await rulesOf(setup.kind)), ...setup });
    onMade(draft);
    return draft;
  };
  let document = null;
  try {
    document = await ask("GET", `/documents/${id}`);
  } catch (error) {
    if (!(error instanceof ApiError) || known === null) throw error;
    const draft = await make(known);
    // Gibt es das Dokument im Konto noch gar nicht, wird es jetzt angelegt. Alles andere klärt der nächste Versuch.
    draft.resume();
    return draft;
  }
  const base = { revision: document.revision, updated_at: document.updated_at, state: stateOf(document) };
  if (known === null) return make({ kind: document.kind, base, mine: base.state, document });
  const draft = await make(known);
  draft.arrive(document);
  await draft.resume();
  return draft;
}

/** Fehlt von dem, was auf dem Gerät liegt, noch etwas im Konto? Sonst wartet dort nur noch eine Wahl zwischen zwei Fassungen. */
export const isUnsent = ({ base, mine, sent, aside }) => base === null || sent !== null || aside !== null || !same(mine, base.state);

/** Steht dieses Dokument schon im Konto? Nein nur, wenn es allein auf diesem Gerät liegt. */
export async function isInAccount(device, id) {
  const known = await device.read("document", id).catch(() => null);
  return known === null || known.base !== null;
}

/**
 * Wartet, bis dieses Fenster nichts mehr davon braucht: Alles ist im Konto, oder es liegt sicher auf dem Gerät, und hier geht es nicht weiter. So auch,
 * wenn das Konto voll ist. Dann schickt es die nächste Seite nochmals, und bis dahin hält kein Fenster es besetzt.
 */
export const whenSaved = (draft) =>
  new Promise((resolve) => {
    const check = () => {
      const { place, gone, problem } = draft.state;
      const isStuck = gone || problem?.code === "too_large";
      if (place !== "account" && !draft.isClosed && !(isStuck && place === "device")) return;
      stop();
      resolve();
    };
    const stop = draft.subscribe(() => queueMicrotask(check));
    draft.send().then(check);
  });

/**
 * Belegt ein Dokument für dieses Fenster. Übernimmt es ein anderes, erfährt es davon auch ein Dokument, das hier gerade erst entsteht. Sonst schickten beide,
 * und dieses Fenster nähme dem anderen vom Gerät, was dort eben geschrieben wurde.
 * @returns {Promise<{ held: boolean, take: () => Promise<void>, release: () => void, watch: (draft: Draft) => void }>} watch: Das ist das Dokument dazu
 */
export async function claimDraft(id) {
  let draft = null;
  let isLost = false;
  const hold = await claim(`dokument.${id}`, () => {
    isLost = true;
    draft?.lose();
  });
  hold.watch = (made) => {
    draft = made;
    if (isLost) made.close();
  };
  return hold;
}

/** Verbindet ein Dokument mit der Seite, solange es diesem Fenster gehört. `hold` kommt von claimDraft(). */
export function own(draft, hold, member) {
  const detach = attach(draft, member);
  return {
    draft,
    hold,
    detach,
    release() {
      detach();
      draft.close();
      hold.release();
    },
  };
}

/**
 * Nimmt in dieses Fenster, was von einem früheren Besuch noch auf dem Gerät liegt, und schickt es.
 * @param {object} [rules] wie bei openDraft(), für Grafiken und Folien
 * @returns {Promise<{ draft: Draft, release: () => void } | null>} null: Ein anderes Fenster hat es offen. Dann schickt es jenes
 */
export async function holdDraft(id, member, device, rules) {
  const hold = await claimDraft(id);
  if (!hold.held) return null;
  try {
    const draft = await openDraft(id, { device, rules, onMade: hold.watch });
    if (!draft.state.readOnly) return own(draft, hold, member);
  } catch (error) {
    hold.release();
    throw error;
  }
  hold.release();
  return null;
}

/**
 * Was in einem Fenster offen ist. Hier bleibt auch, was noch nicht ins Konto kam, wenn es niemand mehr anschaut.
 * @param {{ open: Set<{ draft: Draft }>, member: object, device: object, rules?: object, forget: (entry: object) => void, isSeen: (draft: Draft) => boolean,
 *   onSaved?: (draft: Draft) => void }} setup forget: beendet eines davon. isSeen: Jemand schaut es gerade an, dann bleibt es. onSaved: Alles davon ist im Konto
 */
export function keepOpen({ open, member, device, rules, forget, isSeen, onSaved = () => {} }) {
  const bringing = new Map(); // Kennung -> Versprechen. Das kommt gerade vom Gerät in dieses Fenster
  const entryOf = (id) => [...open].find(({ draft }) => draft.id === id) ?? null;

  /** Vergisst ein Dokument, sobald alles davon im Konto ist. Bis dahin bleibt es offen und versucht es weiter. */
  async function finish(entry) {
    await whenSaved(entry.draft);
    if (isSeen(entry.draft) || !open.has(entry)) return;
    forget(entry);
    onSaved(entry.draft);
  }
  function add(entry) {
    open.add(entry);
    finish(entry);
    return entry;
  }
  return {
    entryOf,
    finish,
    /** Wartet, falls dieses Dokument gerade vom Gerät kommt. */
    arriving: (id) => bringing.get(id)?.catch(() => {}),
    /** Holt in dieses Fenster, was von einem Dokument erst auf dem Gerät liegt, und schickt es ins Konto. @returns null, wenn es ein anderes Fenster offen hat */
    async bring(id) {
      const known = entryOf(id);
      if (known) return known;
      if (!bringing.has(id)) {
        const work = holdDraft(id, member, device, rules).then((entry) => entry && add(entry));
        bringing.set(id, work);
        work.catch(() => {}).then(() => bringing.delete(id));
      }
      return bringing.get(id);
    },
    /** Behält ein Dokument, das gerade niemand anschaut, bis es im Konto ist. */
    async keep(draft) {
      const hold = await claimDraft(draft.id);
      hold.watch(draft);
      const entry = add(own(draft, hold, member));
      return {
        drop() {
          forget(entry);
          device.erase("document", draft.id).catch(() => {});
        },
      };
    },
  };
}

/** Vorschläge, eigene Grafiken und Vorträge, von denen auf diesem Gerät noch etwas auf das Konto wartet. */
export async function leftOn(device) {
  const ids = await device.list("document").catch(() => []);
  const known = await Promise.all(ids.map((id) => device.read("document", id).catch(() => null)));
  return ids.map((id, index) => ({ id, ...known[index] })).filter((entry) => entry.mine && isUnsent(entry));
}

/**
 * Schickt das alles ins Konto, ohne dass es jemand öffnen muss. Für jede Seite ausser dem Arbeitsplatz selbst.
 * @param {{ except?: string | null }} [more] except: Um diese Art kümmert sich die Seite selbst. Schickten es beide, hiesse es dort «anderswo offen»
 */
export async function sendLeft(member, device, { except = null } = {}) {
  for (const { id, kind } of await leftOn(device)) {
    if (kind === except) continue;
    const entry = await holdDraft(id, member, device).catch(() => null);
    if (entry) whenSaved(entry.draft).then(entry.release);
  }
}

const attached = new Set();

/** Schickt alles ins Konto, was in diesem Fenster offen ist. @returns {Promise<number>} wie viele Dokumente es nicht geschafft haben */
export async function sendOpen() {
  await Promise.all(Array.from(attached, (draft) => draft.send()));
  return [...attached].filter((draft) => draft.state.place !== "account").length;
}

/**
 * Verbindet ein offenes Dokument mit der Seite: sichern, bevor sie zugeht, und weitermachen, sobald die Leitung oder die Person zurück ist.
 * @param {Draft} draft
 * @param {{ id: string }} member für wen das Dokument offen ist
 * @returns {() => void} löst die Verbindung wieder
 */
export function attach(draft, member) {
  const seen = () => {
    if (document.visibilityState === "hidden") draft.hurry();
    else if (draft.state.problem === null) draft.refresh();
    else draft.resume();
  };
  const leaving = () => draft.hurry();
  const back = () => draft.resume();
  // Nur wenn sonst etwas verloren ginge: Es liegt weder im Konto noch auf dem Gerät.
  const warn = (event) => {
    draft.hurry();
    if (draft.state.place === "window") event.preventDefault();
  };
  document.addEventListener("visibilitychange", seen);
  addEventListener("pagehide", leaving);
  addEventListener("online", back);
  addEventListener("beforeunload", warn);
  // Lief nur die Sitzung ab, wartet alles, bis dieselbe Person zurück ist. Meldet sich jemand ab oder jemand anderes an, geht von hier nichts mehr hinaus.
  const stop = onSessionChange((now, { elsewhere }) => {
    if (now?.id === member.id) draft.resume();
    else if (now || elsewhere) draft.close();
  });
  attached.add(draft);
  return () => {
    attached.delete(draft);
    document.removeEventListener("visibilitychange", seen);
    removeEventListener("pagehide", leaving);
    removeEventListener("online", back);
    removeEventListener("beforeunload", warn);
    stop();
  };
}

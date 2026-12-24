// Die Notizen zu einem offenen Vorschlag: an welchem Teil sie hängen, wie er heisst, was sich dort seither geändert hat, und der Weg in die Begründung.

import { announce, el, openDialog } from "../bausteine.js";
import { loadData, loadPage } from "../daten.js";
import { currentModel } from "../modell.js";
import { textsOf } from "../texte.js";
import { findQuote, lookUp, openDirectory, readAnchor, sectionOf } from "./anker.js";
import * as edit from "./bearbeiten.js";
import { nameOfPart } from "./namen.js";
import { showNotes } from "./notizen.js";
import { assumptionWords } from "./teile.js";

const PART = "baustein:";
const WAYS = ["objections", "side_effects", "open", "evidence"]; // was aus einer Notiz werden kann, ausser «Warum so?»
const FIELD = { evidence: "says" }; // sonst «text»

/** Der Ort einer Stelle im Bild. Annahmen heissen überall gleich, alles andere gehört zu diesem Vorschlag. */
export const anchorOfSpot = (spot) => (spot.includes(":") ? spot : PART + spot);

/**
 * Was sich am Ort einer Notiz geändert hat, soweit das Verzeichnis und die Seiten es sagen. Was der Vorschlag selbst weiss, fragt die Liste direkt.
 * @returns {Promise<object | null>} Form News aus notizen.js
 */
export async function newsOfPlace(note) {
  const read = readAnchor(note.anchor);
  if (read === null) return null;
  const places = await openDirectory().catch(() => null);
  if (places === null) return null;
  const { anchor, isThere } = lookUp(places, note.anchor);
  if (!isThere) return { kind: "ort_weg" };
  const quote = note.anchor_detail?.quote;
  if (!quote || !anchor.startsWith("text:")) return null;
  const { name } = readAnchor(anchor);
  const page = await loadPage(name.split("#")[0]);
  const section = page && sectionOf(page, name);
  return section ? newsOfQuote(section, note.anchor_detail) : null;
}

/** Steht der Satz noch da? */
export function newsOfQuote(section, detail) {
  const { range, today } = findQuote(section, detail);
  if (range) return null;
  if (today === null) return { kind: "satz_weg", was: detail.quote };
  if (today === detail.quote) return { kind: "satz_mehrmals", was: today };
  return { kind: "satz", was: detail.quote, now: today, fits: { anchor_detail: { quote: today, before: "", after: "" } } };
}

/**
 * @param {{ t: Function, draft: object, notebook: object, column: object, mayWrite: () => boolean, goTo: (spot: string) => void, openPlace: (note: object) => void,
 *   valueAt?: (anchor: string) => { words: string } | null, nameOf?: (anchor: string) => string | null, onRemove: (undo: () => void) => void, onChange: () => void }} setup
 *   goTo: zu einem Teil dieses Vorschlags springen. openPlace: zu jedem anderen Ort. valueAt: was dort gerade steht, für «damals und heute»
 */
export async function startNotes({
  t,
  draft,
  notebook,
  column,
  mayWrite,
  goTo,
  openPlace,
  valueAt = () => null,
  nameOf = () => null,
  onRemove,
  onChange,
}) {
  const [words, say, model, uncertain] = await Promise.all([
    textsOf("notizen"),
    textsOf("begruendung"),
    currentModel(),
    loadData("unsicher").catch(() => null),
  ]);
  const { version, commit } = model;
  const looked = new Map(); // Kennung der Notiz -> { of: Anker und Wortlaut, news }
  let panel = null; // die offene Liste
  const sheets = new Set(); // Blätter an einem festen Platz, zum Beispiel neben den Reglern
  let counts = notebook.countAt(draft.id);

  const isHere = (note) => note.document === draft.id;
  const labelOf = (spot) =>
    (spot.includes(":") ? (nameOf(spot) ?? assumptionWords(say, uncertain, spot).name) : nameOfPart(t, draft.content, spot)) ??
    words("blatt.ohne_ort");

  /** Was sich geändert hat: am Vorschlag sofort, auf anderen Seiten, sobald sie gelesen sind. */
  function newsOf(note) {
    if (note.anchor.startsWith(PART)) {
      const isGone = isHere(note) && nameOfPart(t, draft.content, note.anchor.slice(PART.length)) === null;
      return isGone ? { kind: "ort_weg" } : null;
    }
    const today = valueAt(note.anchor);
    if (today && note.seen?.words && isHere(note) && today.words !== note.seen.words)
      return { kind: "wert", was: note.seen.words, now: today.words, fits: { seen: today } };
    const of = JSON.stringify([note.anchor, note.anchor_detail]);
    const known = looked.get(note.id);
    if (known?.of === of) return known.news;
    looked.set(note.id, { of, news: null });
    newsOfPlace(note).then((news) => {
      if (news === null) return;
      looked.set(note.id, { of, news });
      panel?.draw();
    });
    return null;
  }

  function go(note) {
    column.uncover(); // auf dem Handy liegt die Liste über der Seite
    if (isHere(note) && note.anchor.startsWith(PART)) goTo(note.anchor.slice(PART.length));
    else openPlace(note);
  }

  /** «In die Begründung»: Die Person sagt, was aus der Notiz wird. Die Notiz selbst bleibt, und sie bleibt privat. */
  function use(note) {
    const { content } = draft;
    const text = note.body.trim();
    const own = note.anchor.startsWith(PART) ? edit.find(content, note.anchor.slice(PART.length)) : null;
    const step = own?.kind === "steps" ? own.part.id : (own?.part.step ?? null);
    const whys = content.steps
      .toSorted((a, b) => (b.id === step) - (a.id === step))
      .map(({ id, title, why }) => ({
        label: t("streit.bei", { titel: title || say("luecke.titel"), was: t("stelle.why") }),
        room: edit.lengthOf(content, `${id}.why`) - (why ? why.length + 1 : 0),
        run: (now) => {
          edit.setText(now, `${id}.why`, why ? `${why}\n${text}` : text);
          return id;
        },
      }));
    const others = WAYS.map((kind) => {
      const field = FIELD[kind] ?? "text";
      const more = kind === "objections" || kind === "side_effects" ? { step } : {};
      return {
        label: t(`stelle.${kind}`),
        room: edit.lengthOfNew(`${kind}.${field}`),
        run: (now) => edit.add(now, kind, { ...more, [field]: text }),
      };
    });
    const take = ({ run }) => {
      dialog.close();
      let id = null;
      draft.change((now) => {
        id = run(now.draft);
      });
      if (id === null) announce(t("schreiben.kein_platz"));
      else {
        column.uncover();
        goTo(id);
      }
    };
    const dialog = openDialog(words("blatt.begruendung"), [
      el("p", {}, words("nehmen.frage")),
      el(
        "ul",
        { class: "r-choices" },
        [...whys, ...others].map((way) =>
          el(
            "li",
            {},
            el(
              "button",
              { type: "button", disabled: way.room < text.length, onclick: () => take(way) },
              el("b", {}, way.label),
              way.room < text.length ? el("span", { class: "p-hint" }, words("nehmen.zu_lang", { zahl: Math.max(0, way.room) })) : null,
            ),
          ),
        ),
      ),
    ]);
  }

  /** @param {object | null} place Form Place aus notizen.js. Null zeigt alle Notizen */
  function open(place = null) {
    if (panel) panel.choose(place);
    else {
      const host = el("div", {});
      column.open(words("notizen.titel"), host, {
        onClose() {
          panel.stop();
          panel = null;
        },
      });
      panel = showNotes(host, {
        ...shared,
        mayWrite: mayWrite(),
        groups: [
          { name: "vorschlag", has: isHere },
          { name: "alle", has: () => true },
        ],
        place,
        onUse: use,
      });
    }
    if (place) panel.write();
  }

  const stop = notebook.subscribe(() => {
    const now = notebook.countAt(draft.id);
    const isSame = now.size === counts.size && [...now].every(([anchor, count]) => counts.get(anchor) === count);
    counts = now;
    if (!isSame) onChange();
  });

  const shared = { t: words, notebook, model: { version, commit }, news: newsOf, onGo: go, onRemove };
  return {
    /** Nur die Notizen zu einem Ort, in einem Platz, der jemand anderem gehört, zum Beispiel unter einer Quelle. isNamed: mit dem Namen des Orts */
    at(host, place, { isNamed = false } = {}) {
      const sheet = showNotes(host, { ...shared, mayWrite: mayWrite(), groups: [], place, isNamed });
      sheets.add(sheet);
      return {
        ...sheet,
        stop() {
          sheets.delete(sheet);
          sheet.stop();
        },
      };
    },
    /** Am Vorschlag oder an seinen Zahlen hat sich etwas geändert. Vielleicht gilt an einem Ort jetzt etwas anderes als damals. */
    refresh() {
      panel?.draw();
      for (const sheet of sheets) sheet.draw();
    },
    /** Zeigt eine bestimmte Notiz. */
    openNote(note) {
      open({ anchor: note.anchor, label: note.anchor_label || words("blatt.ohne_ort"), document: note.document });
      panel.goTo(note.id);
    },
    /** Wie viele Notizen hängen an dieser Stelle im Bild? */
    countOf: (spot) => counts.get(anchorOfSpot(spot)) ?? 0,
    get count() {
      return notebook.all.filter(isHere).length;
    },
    open,
    /** Die Notizen zu einer Stelle im Bild, mit einem leeren Blatt. */
    openAt: (spot) => open({ anchor: anchorOfSpot(spot), label: labelOf(spot), document: draft.id, seen: valueAt(anchorOfSpot(spot)) }),
    stop,
  };
}

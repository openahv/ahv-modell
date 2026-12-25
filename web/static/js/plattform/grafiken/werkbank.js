// Der Rahmen um eigene Grafiken und Folien: die Liste, ein offenes Dokument, sein Kopf und was gerade anders ist als sonst. Speichern, zwei Geräte und der
// Papierkorb kommen vom Arbeitsplatz (130). Die Adresse «#kennung» öffnet eines, «#neu» beginnt ein neues.

import { isPreview, newId } from "../api.js";
import { announce, clear, el, errorText, icon, openDialog, patiently } from "../bausteine.js";
import { loadData } from "../daten.js";
import { isOwnDevice } from "../sitzung.js";
import { textsOf } from "../texte.js";
import { cleanField } from "../zeichen.js";
import { openDevice } from "../arbeitsplatz/geraet.js";
import { savedWords } from "../arbeitsplatz/kopf.js";
import { showSituation, situationOf } from "../arbeitsplatz/lage.js";
import { showList } from "../arbeitsplatz/liste.js";
import { claimDraft, keepOpen, leftOn, newDraft, openDraft, own } from "../arbeitsplatz/speichern.js";
import { valueAt } from "../arbeitsplatz/zusammenfuehren.js";
import { LENGTH, rules } from "./regeln.js";

const WAY = /^#([\w-]{20,40})$/;

/** Beim Arbeitsplatz heisst es «Vorschlag», hier Grafik oder Vortrag. Links der Satz des Arbeitsplatzes, rechts unserer. */
const INSTEAD = {
  chart: {
    "liste.vorspann": "meine_grafiken.vorspann",
    "liste.neu": "meine_grafiken.neu",
    "liste.erster": "meine_grafiken.erster",
    "liste.willkommen": "meine_grafiken.willkommen",
    "liste.willkommen_text": "meine_grafiken.willkommen_text",
    "liste.weg_text": "meine_grafiken.weg_text",
    "kopf.titel": "meine_grafiken.kopf_titel",
    "kopf.liste": "meine_grafiken.kopf_liste",
    "lage.zur_liste": "meine_grafiken.lage_zur_liste",
    "lage.papierkorb": "meine_grafiken.lage_papierkorb",
    "lage.papierkorb_text": "meine_grafiken.lage_papierkorb_text",
    "lage.anderswo": "meine_grafiken.lage_anderswo",
    "lage.anderswo_text": "meine_grafiken.lage_anderswo_text",
  },
  deck: {
    "liste.vorspann": "meine_vortraege.vorspann",
    "liste.neu": "meine_vortraege.neu",
    "liste.erster": "meine_vortraege.erster",
    "liste.willkommen": "meine_vortraege.willkommen",
    "liste.willkommen_text": "meine_vortraege.willkommen_text",
    "liste.weg_text": "meine_vortraege.weg_text",
    "kopf.titel": "meine_vortraege.kopf_titel",
    "kopf.liste": "meine_vortraege.kopf_liste",
    "lage.zur_liste": "meine_vortraege.lage_zur_liste",
    "lage.papierkorb": "meine_vortraege.lage_papierkorb",
    "lage.anderswo": "meine_vortraege.lage_anderswo",
  },
};

/**
 * Die Sätze der Werkstatt und des Arbeitsplatzes, passend zu dieser Art.
 * @param {"chart" | "deck"} kind
 */
export async function wordsFor(kind) {
  const [own, desk, known] = await Promise.all([textsOf("werkstatt"), textsOf("arbeitsplatz"), loadData("plattform/texte-werkstatt")]);
  return (key, values) => {
    const name = INSTEAD[kind][key] ?? key;
    return (name in known ? own : desk)(name, values);
  };
}

/**
 * Beginnt die Seite, sobald ihre Dateien da sind. Fehlt eine, steht ein Satz mit «Nochmals versuchen» da und keine leere Seite.
 * @param {HTMLElement} place
 * @param {"chart" | "deck"} kind
 * @param {() => Promise<unknown>} load was ausser den Sätzen noch gebraucht wird
 * @param {(host: HTMLElement, loaded: { t: Function, more: any }) => Promise<void>} run
 */
export const beginWith = (place, kind, load, run) =>
  patiently(
    place,
    () => Promise.all([wordsFor(kind), load()]),
    ([t, more]) => {
      const host = el("div", {});
      run(host, { t, more });
      return host;
    },
  );

/** Zwei Geräte haben dieselbe Stelle verschieden geändert. Beide Fassungen stehen da, die Person wählt. */
function compare(t, draft) {
  const host = el("div", { class: "a-conflicts" });
  const words = (value) =>
    value === undefined
      ? t("streit.geloescht")
      : value === null || value === ""
        ? t("streit.leer")
        : typeof value === "string"
          ? value
          : t("streit.einstellung"); // prettier-ignore
  const decide = (conflict, take) => {
    draft.settle(conflict, { take });
    if (draft.conflicts.length) draw();
    else dialog.close();
  };
  const side = (label, value, button, run) =>
    el(
      "div",
      {},
      el("b", {}, label),
      el("p", {}, words(value)),
      el("button", { type: "button", class: "knopf-leise p-small", onclick: run }, button),
    );
  const draw = () =>
    clear(host).append(
      ...draft.conflicts.map((conflict) => {
        const { path, kept, other } = conflict;
        const [here, there] = kept === "mine" ? ["streit.hier", "streit.dort"] : ["streit.dort", "streit.hier"];
        const now = valueAt({ title: draft.title, draft: draft.content }, path);
        return el(
          "section",
          {},
          el(
            "div",
            { class: "a-versions" },
            side(t("streit.steht_da", { wo: t(here) }), now, t("streit.behalten"), () => decide(conflict, false)),
            side(t("streit.andere", { wo: t(there) }), other, t(other === undefined ? "streit.auch_loeschen" : "streit.nehmen"), () =>
              decide(conflict, true),
            ),
          ),
        );
      }),
    );
  draw();
  const dialog = openDialog(t("streit.titel"), [el("p", {}, t("streit.text")), host], { keep: true });
}

/** Der Kopf eines offenen Dokuments: zurück zur Liste, Titel, ob alles gespeichert ist, zurück und vor. */
function showBar(t, draft, { actions, onUndo, onRedo, onShare }) {
  const title = el("input", {
    type: "text",
    class: "gw-title",
    maxlength: LENGTH.title,
    placeholder: t("kopf.titel"),
    "aria-label": t("kopf.titel"),
    autocomplete: "off",
  });
  title.addEventListener("input", () =>
    draft.change(
      (now) => {
        now.title = title.value;
      },
      { key: "title" },
    ),
  );
  const button = (name, label, run) =>
    el("button", { type: "button", class: "a-icon", title: label, "aria-label": label, onclick: run }, icon(name, 19));
  const undo = button("back", t("kopf.zurueck"), onUndo);
  const redo = button("forward", t("kopf.vor"), onRedo);
  const share = el("button", { type: "button", class: "knopf-leise p-small", onclick: onShare }, icon("share", 18), t("weitergeben.knopf"));
  const saved = el("button", { type: "button", class: "a-saved" }, el("i", {}), el("span", {}));
  saved.addEventListener("click", () => {
    announce(savedWords(t, draft.state).sentence);
    if (draft.state.place !== "account") draft.resume();
  });
  const node = el(
    "div",
    { class: "gw-bar" },
    el("a", { class: "a-icon", href: "#", title: t("kopf.liste"), "aria-label": t("kopf.liste") }, icon("left", 19)),
    title,
    saved,
    undo,
    redo,
    el("div", { class: "gw-actions" }, actions, share),
  );
  const drawBar = () => {
    const { readOnly, gone } = draft.state;
    if (title.value !== draft.title) title.value = draft.title;
    title.readOnly = readOnly || gone;
    undo.disabled = !draft.canUndo || readOnly;
    redo.disabled = !draft.canRedo || readOnly;
    const { sign, word } = savedWords(t, draft.state);
    saved.dataset.sign = sign;
    saved.lastChild.textContent = word;
  };
  drawBar();
  return { node, draw: drawBar, focus: () => title.focus() };
}

const isTyping = (node) => node?.matches?.("input, textarea, select, [contenteditable]");

/**
 * Startet die Seite.
 * @param {{ kind: "chart" | "deck", member: object, place: HTMLElement, empty: () => object,
 *   show: (host: HTMLElement, setup: object) => Promise<{ update: () => void, stop: () => void }> }} setup
 *   show: zeichnet ein offenes Dokument. setup hat { t, draft, member, isWritable, actions }. In `actions` legt die Fläche ihre Knöpfe für den Kopf
 */
export async function startBench({ kind, member, place, empty, show }) {
  const t = await wordsFor(kind);
  const device = await openDevice(member.id, { own: isOwnDevice(), preview: isPreview() });
  const heading = document.querySelector("main h1");
  const name = heading.textContent;
  heading.tabIndex = -1;
  document.addEventListener("input", cleanField, true);
  const open = new Set(); // was in diesem Fenster noch nicht ganz im Konto ist: { draft, release }
  let shown = null;
  let here = null; // die Kennung des Dokuments, das gerade dasteht oder gleich dastehen wird
  let round = 0;

  function forget(entry) {
    if (open.delete(entry)) entry.release();
  }
  let list = null; // die Liste, falls sie dasteht
  const { entryOf, finish, arriving, bring, keep } = keepOpen({
    open,
    member,
    device,
    rules,
    forget,
    isSeen: (draft) => shown?.entry.draft === draft || draft.id === here,
    onSaved: (draft) => list?.arrived(draft),
  });
  function leave() {
    if (!shown) return;
    const { entry, stop } = shown;
    stop();
    shown = null;
    finish(entry);
  }

  async function showOne(entry, isNew) {
    const mine = round;
    const { draft } = entry;
    const isWritable = () => !draft.state.readOnly && !draft.state.gone && member.can.includes("save");
    const situation = el("div", { class: "a-situation", role: "status", hidden: true });
    const host = el("div", {});
    const actions = el("div", { class: "p-buttons" });
    const onShare = async () => (await import("./teilen.js")).openSharing(t, draft);
    const bar = showBar(t, draft, { actions, onUndo: () => draft.undo(), onRedo: () => draft.redo(), onShare });
    clear(place).append(bar.node, situation, host);
    let last = draft.content;
    let lastTitle = draft.title;
    let couldWrite = isWritable();
    const work = await show(host, { t, draft, member, isWritable, actions });
    if (mine !== round) {
      work.stop();
      finish(entry);
      return;
    }
    const refresh = () => {
      bar.draw();
      heading.textContent = draft.title || t("titel.ohne");
      showSituation(
        situation,
        situationOf(t, draft, {
          takeOver: () => {
            leave();
            forget(entry);
            openOne(draft.id, { take: true });
          },
          revive: () => draft.revive().catch((error) => announce(errorText(error))),
          toList: () => location.assign("#"),
          compare: () => compare(t, draft),
        }),
      );
      if (draft.content === last && draft.title === lastTitle && isWritable() === couldWrite) return;
      [last, lastTitle, couldWrite] = [draft.content, draft.title, isWritable()];
      work.update();
    };
    const unsubscribe = draft.subscribe(refresh);
    const onKey = (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || isTyping(event.target) || document.querySelector("dialog[open]")) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      event.preventDefault();
      if (key === "y" || event.shiftKey) draft.redo();
      else draft.undo();
    };
    document.addEventListener("keydown", onKey);
    shown = {
      entry,
      stop() {
        unsubscribe();
        document.removeEventListener("keydown", onKey);
        work.stop();
      },
    };
    refresh();
    if (isNew) bar.focus();
  }

  async function openOne(id, { isNew = false, take = false } = {}) {
    const mine = round;
    here = id;
    const box = el("div", {});
    clear(place).append(box);
    await arriving(id); // vielleicht holt die Liste es gerade vom Gerät
    if (mine !== round) return;
    const known = entryOf(id);
    if (known) return showOne(known, false);
    let entry = null;
    const hold = await claimDraft(id);
    if (!hold.held && take) await hold.take();
    if (mine !== round) return hold.release();
    if (!hold.held) {
      box.append(
        el(
          "div",
          { class: "hinweis" },
          el("p", {}, t("lage.anderswo")),
          el(
            "div",
            { class: "p-buttons" },
            el("button", { type: "button", class: "knopf", onclick: () => openOne(id, { take: true }) }, t("lage.hier_weiter")),
            el("a", { class: "knopf-leise", href: "#" }, t("lage.zur_liste")),
          ),
        ),
      );
      return;
    }
    // Übernimmt ein anderes Fenster, während dieses noch lädt, weiss es der Entwurf trotzdem (hold.watch)
    const load = async () => {
      if (!isNew) return openDraft(id, { device, rules, onMade: hold.watch });
      const draft = newDraft(kind, { title: "", draft: empty() }, { device, id, rules });
      hold.watch(draft);
      return draft;
    };
    await patiently(box, load, (draft) => {
      if (draft.kind !== kind) throw new TypeError("Dieses Dokument ist von einer anderen Art");
      entry = own(draft, hold, member);
      open.add(entry);
      return el("div", {});
    });
    if (entry === null) {
      hold.release();
      box.append(el("p", {}, el("a", { href: "#" }, t("lage.zur_liste"))));
    } else if (mine === round) showOne(entry, isNew);
    else finish(entry);
  }

  async function go(isFirst = false) {
    const id = WAY.exec(location.hash)?.[1] ?? null;
    if (shown && shown.entry.draft.id === id) return;
    round += 1;
    here = null;
    list = null;
    leave();
    const isNew = location.hash === "#neu";
    document.body.classList.toggle("gw-open", id !== null || isNew);
    heading.classList.toggle("nur-vorlesen", id !== null || isNew);
    heading.textContent = name;
    if (id === null && !isNew) list = showList({ t, member, place, device, open, forget, kind, rules, bring, keep });
    else {
      const fresh = newId();
      if (isNew) history.replaceState(null, "", `#${fresh}`);
      await openOne(id ?? fresh, { isNew });
    }
    if (!isNew && !isFirst) heading.focus({ preventScroll: true });
  }
  addEventListener("hashchange", () => go());
  await go(true);
  // Was von einem früheren Besuch noch auf dem Gerät liegt, geht jetzt ins Konto, auch wenn es niemand öffnet (130)
  for (const { id, kind: found } of await leftOn(device)) if (found === kind) await bring(id).catch(() => {});
}

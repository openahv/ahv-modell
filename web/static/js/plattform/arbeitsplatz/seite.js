// Der Arbeitsplatz. Eine Seite, zwei Ansichten: ohne Kennung die Liste der eigenen Vorschläge, mit «#kennung» ein offener Vorschlag und dahinter die Ansicht,
// zum Beispiel «#kennung/fragen». «#neu» beginnt einen neuen. Die Kennung steht hinter dem «#», so landet sie in keinem Protokoll.

import { callAll, isPreview, newId } from "../api.js";
import { clear, el, fromStage, openPanel, patiently, startPage } from "../bausteine.js";
import { loadData } from "../daten.js";
import { currentModel } from "../modell.js";
import { can, isOwnDevice } from "../sitzung.js";
import { formatDay } from "../zahlen.js";
import { anchorOfAddress, lookUp, openDirectory } from "./anker.js";
import { groupOf, groupsOfSite, openFinder } from "./finden.js";
import { openDevice } from "./geraet.js";
import { emptyProposal } from "./inhalt.js";
import { showReading } from "./lesen.js";
import { showList } from "./liste.js";
import { startNotebook } from "./notizbuch.js";
import { showWork, VIEWS } from "./offen.js";
import { claimDraft, holdDraft, isInAccount, leftOn, newDraft, openDraft, own, whenSaved } from "./speichern.js";
import { listenToKeys, showKeys } from "./tasten.js";

const WAY = /^#([\w-]{20,40})(?:\/([a-z]+))?$/;
const FIRST_VIEW = Object.keys(VIEWS)[0];
const addressOf = (id, view) => `#${id}${view === FIRST_VIEW ? "" : `/${view}`}`;

export async function start({ t, member, place }) {
  const device = await openDevice(member.id, { own: isOwnDevice(), preview: isPreview() });
  const heading = document.querySelector("main h1");
  const name = heading.textContent;
  const pageTitle = document.title;
  heading.tabIndex = -1;
  // Was in diesem Fenster offen ist: { draft, release }. Hier bleibt auch, was noch nicht ins Konto kam, wenn die Person schon wieder in der Liste ist.
  const open = new Set();
  const bringing = new Map(); // Kennung -> Versprechen. Das kommt gerade vom Gerät in dieses Fenster
  let list = null; // die Liste, falls sie dasteht
  let here = null; // die Kennung des Vorschlags, der gerade dasteht oder gleich dastehen wird
  const entryOf = (id) => [...open].find(({ draft }) => draft.id === id) ?? null;
  let shown = null; // was gerade auf der Seite steht: { entry, show, leave }
  let round = 0;

  // Die Notizen gehören zu keinem einzelnen Vorschlag, darum gibt es hier ein einziges Notizbuch. Eine Notiz zu einem ganz neuen Vorschlag wartet auf ihn.
  const isThere = async (id) => (entryOf(id) ? entryOf(id).draft.revision > 0 : isInAccount(device, id));
  const notebook = await startNotebook(member, { device, isThere });

  function forget(entry) {
    if (open.delete(entry)) entry.release();
  }
  /** Vergisst ein Dokument, sobald alles davon im Konto ist. Bis dahin bleibt es offen und versucht es weiter. */
  async function finish(entry) {
    await whenSaved(entry.draft);
    if (shown?.entry === entry || entry.draft.id === here || !open.has(entry)) return;
    forget(entry);
    list?.arrived(entry.draft);
  }

  /** Holt in dieses Fenster, was von einem Vorschlag erst auf dem Gerät liegt, und schickt es ins Konto. @returns null, wenn ihn ein anderes Fenster offen hat */
  async function bring(id) {
    const known = entryOf(id);
    if (known) return known;
    if (!bringing.has(id)) {
      const work = holdDraft(id, member, device).then((entry) => {
        if (entry) {
          open.add(entry);
          finish(entry);
        }
        return entry;
      });
      bringing.set(id, work);
      work.catch(() => {}).then(() => bringing.delete(id));
    }
    return bringing.get(id);
  }

  /** Behält einen Vorschlag, den gerade niemand anschaut, bis er im Konto ist. */
  async function keep(draft) {
    const hold = await claimDraft(draft.id);
    hold.watch(draft);
    const entry = own(draft, hold, member);
    open.add(entry);
    finish(entry);
    return {
      drop() {
        forget(entry);
        device.erase("document", draft.id).catch(() => {});
      },
    };
  }

  async function openOne(id, view, { isNew = false, take = false } = {}) {
    const mine = round;
    here = id;
    const box = el("div", {});
    clear(place).append(box);
    await bringing.get(id)?.catch(() => {});
    if (mine !== round) return;
    const known = entryOf(id);
    if (known) return show(known, view, mine);
    let entry = null;
    const hold = await claimDraft(id);
    if (!hold.held && take) await hold.take();
    if (mine !== round) return hold.release();
    if (!hold.held) {
      box.append(elsewhere(() => openOne(id, view, { take: true })));
      return;
    }
    const load = async () => {
      if (!isNew) return openDraft(id, { device, onMade: hold.watch });
      const draft = newDraft("proposal", { title: "", draft: emptyProposal(await currentModel()) }, { device, id });
      hold.watch(draft);
      return draft;
    };
    let showing = null;
    // Geht das Laden nicht, steht der Grund da und ein Knopf, der es nochmals versucht. Darum beginnt das Zeigen hier drin.
    await patiently(box, load, (draft) => {
      entry = own(draft, hold, member);
      open.add(entry);
      showing = show(entry, view, mine);
      return el("div", {});
    });
    await showing;
    if (!entry) box.append(el("p", {}, el("a", { href: "#" }, t("lage.zur_liste"))));
  }

  const elsewhere = (takeOver) =>
    el(
      "div",
      { class: "hinweis" },
      el("p", {}, t("lage.anderswo")),
      el(
        "div",
        { class: "p-buttons" },
        el("button", { type: "button", class: "knopf", onclick: takeOver }, t("lage.hier_weiter")),
        el("a", { class: "knopf-leise", href: "#" }, t("lage.zur_liste")),
      ),
    );

  async function show(entry, view, mine) {
    const { draft } = entry;
    const work = await showWork({
      t,
      member,
      place,
      draft,
      notebook,
      view,
      openPlace,
      toList: () => location.assign("#"),
      onAddress(now) {
        const wanted = addressOf(draft.id, now);
        if (location.hash !== wanted) history.replaceState(null, "", wanted);
      },
      onTitle(now) {
        heading.textContent = now; // für Vorleseprogramme und auf dem Papier
        document.title = `${now} · OpenAHV`;
      },
      takeOver() {
        leave();
        forget(entry);
        openOne(draft.id, view, { take: true });
      },
    });
    if (mine === round) {
      shown = { entry, ...work };
      if (wanted) work.goTo(wanted);
      wanted = null;
    } else {
      work.leave();
      finish(entry);
    }
  }

  // Der Ort einer Notiz, der nicht im offenen Vorschlag liegt: ein anderer Vorschlag oder eine andere Seite.
  async function openPlace({ anchor, document: other }) {
    if (anchor.startsWith("baustein:") && other) {
      wanted = anchor.slice("baustein:".length);
      location.assign(addressOf(other, FIRST_VIEW));
      return;
    }
    const places = await openDirectory().catch(() => null);
    const found = places && lookUp(places, anchor);
    if (found?.address) read(found);
  }

  /** Etwas nachlesen: neben dem offenen Vorschlag, sonst im Fenster rechts. */
  function read({ anchor, title, address }) {
    if (shown) return shown.read({ anchor, title, address });
    const host = el("div", {});
    openPanel(title, host);
    showReading(host, { t, place: { anchor, title, address } });
  }

  // ---- Suchen und Kürzel, überall auf dieser Seite gleich ------------------------------------------------------------------------------------------

  const keys = [
    ["Strg K", t("tasten.suchen")],
    ["Strg Z", t("tasten.zurueck")],
    ["Strg Umschalt Z", t("tasten.vor")],
    ["Strg S", t("tasten.stand")],
    ["N", t("tasten.notiz")],
    ["R", t("tasten.regler")],
    ["B", t("tasten.begruenden")],
    ["?", t("tasten.liste")],
  ];
  let index = null; // das Verzeichnis der ganzen Seite, es lädt mit der ersten Suche
  let cards = []; // die eigenen Vorschläge
  const synonyms = () => index?.words ?? {};
  function groupsNow() {
    const commands = [
      ...(shown?.commands() ?? []),
      can("save") && [t("finden.neu"), "", () => location.assign("#neu")],
      shown && [t("finden.liste"), "", () => location.assign("#")],
      fromStage(3) && [t("finden.andere"), "", () => location.assign("/vorschlaege")],
      [t("tasten.titel"), "?", () => showKeys(t, keys)],
    ].filter(Boolean);
    const others = cards.filter(({ id }) => id !== shown?.entry.draft.id);
    const notes = groupOf(
      "notiz",
      notebook.all,
      (note) => ({
        title: note.body.split("\n", 1)[0].slice(0, 120),
        hint: note.anchor_label,
        text: `${note.body} ${note.anchor_label} ${note.anchor_detail?.quote ?? ""}`,
        run: () => (shown ? shown.notes.openNote(note) : openPlace(note)),
      }),
      { synonyms, isQuiet: true },
    );
    return [
      notes,
      ...(shown
        ? [
            shown.years(),
            shown.parts(),
            groupOf("regler", shown.levers(), ({ name, words, run }) => ({ title: name, hint: words, run }), { synonyms, isQuiet: true }),
          ]
        : []),
      groupOf(
        "vorschlag",
        others,
        ({ id, title, updated_at }) => ({ title: title || t("liste.ohne_titel"), hint: formatDay(updated_at), run: () => location.assign(`#${id}`) }),
        { synonyms },
      ),
      groupOf("befehl", commands, ([title, hint, run]) => ({ title, hint, run })),
      ...(index ? groupsOfSite(index, ({ t: title, u: address }) => read({ anchor: anchorOfAddress(address), title, address })) : []),
    ];
  }
  function find() {
    const finder = openFinder({ t, groups: groupsNow() });
    // Was noch lädt, kommt dazu. Ohne Leitung bleibt es beim Eigenen.
    const more = async (loading, take) => {
      const loaded = await loading.catch(() => null);
      if (loaded === null) return;
      take(loaded);
      finder.refresh(groupsNow());
    };
    if (index === null) more(loadData("suche"), (loaded) => (index = loaded)); // prettier-ignore
    more(callAll("/documents?kind=proposal"), (loaded) => (cards = loaded)); // prettier-ignore
  }
  listenToKeys(
    { "/": find, n: () => shown?.openNotes(), b: () => shown?.show("bild"), r: () => shown?.addLever(), "?": () => showKeys(t, keys) },
    { k: find },
  );
  // Der Knopf «Suchen» im Kopf öffnet hier dasselbe Feld. Am Fenster und früh, bevor die Suche der ganzen Seite ihn hört.
  addEventListener(
    "click",
    (event) => {
      if (!event.target.closest?.("#suche-auf")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      find();
    },
    true,
  );
  let wanted = null; // dieser Teil soll zu sehen sein, sobald der andere Vorschlag offen ist

  function leave() {
    if (!shown) return;
    const { entry } = shown;
    shown.leave();
    shown = null;
    finish(entry);
  }

  async function go(isFirst = false) {
    const [, id = null, view = FIRST_VIEW] = WAY.exec(location.hash) ?? [];
    if (shown && shown.entry.draft.id === id) return shown.show(view);
    round += 1;
    list = null;
    here = null;
    leave();
    const isNew = location.hash === "#neu";
    heading.classList.toggle("nur-vorlesen", id !== null || isNew);
    heading.textContent = name;
    document.title = pageTitle;
    if (id === null && !isNew) list = showList({ t, member, place, device, notebook, open, bring, forget, keep });
    else {
      const fresh = newId();
      if (isNew) history.replaceState(null, "", addressOf(fresh, view));
      await openOne(id ?? fresh, view, { isNew });
    }
    // Nach einem Wechsel steht der Fokus am Anfang des Neuen. Beim ersten Laden bleibt er, wo der Browser ihn hinsetzt.
    if (shown && isNew) shown.focusTitle();
    else if (!isFirst) heading.focus({ preventScroll: true });
  }

  addEventListener("hashchange", () => go());
  await go(true);
  // Was von einem früheren Besuch noch auf dem Gerät liegt, geht jetzt ins Konto, auch wenn es niemand öffnet.
  for (const { id } of await leftOn(device)) await bring(id).catch(() => {});
}

const page = await startPage("arbeitsplatz", { needs: "member" });
if (page) await start(page);

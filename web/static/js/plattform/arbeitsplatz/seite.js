// Der Arbeitsplatz. Eine Seite, zwei Ansichten: ohne Kennung die Liste der eigenen Vorschläge, mit «#kennung» ein offener Vorschlag und dahinter die Ansicht,
// zum Beispiel «#kennung/fragen». «#neu» beginnt einen neuen. Die Kennung steht hinter dem «#», so landet sie in keinem Protokoll.

import { isPreview, newId } from "../api.js";
import { clear, el, patiently, startPage } from "../bausteine.js";
import { currentModel } from "../modell.js";
import { isOwnDevice } from "../sitzung.js";
import { claim, openDevice } from "./geraet.js";
import { emptyProposal } from "./inhalt.js";
import { showList } from "./liste.js";
import { startNotebook } from "./notizbuch.js";
import { lookUp, openDirectory } from "./anker.js";
import { showWork, VIEWS } from "./offen.js";
import { attach, newDraft, openDraft } from "./speichern.js";

const WAY = /^#([\w-]{20,40})(?:\/([a-z]+))?$/;
const FIRST_VIEW = Object.keys(VIEWS)[0];
const addressOf = (id, view) => `#${id}${view === FIRST_VIEW ? "" : `/${view}`}`;

export async function start({ t, member, place }) {
  const device = await openDevice(member.id, { own: isOwnDevice(), preview: isPreview() });
  const heading = document.querySelector("main h1");
  const name = heading.textContent;
  const pageTitle = document.title;
  heading.tabIndex = -1;
  // Was in diesem Fenster offen ist: { draft, hold, detach }. Hier bleibt auch, was noch nicht ins Konto kam, wenn die Person schon wieder in der Liste ist.
  const open = new Set();
  const entryOf = (id) => [...open].find(({ draft }) => draft.id === id) ?? null;
  let shown = null; // was gerade auf der Seite steht: { entry, show, leave }
  let round = 0;

  // Die Notizen gehören zu keinem einzelnen Vorschlag, darum gibt es hier ein einziges Notizbuch. Eine Notiz zu einem ganz neuen Vorschlag wartet auf ihn.
  const notebook = await startNotebook(member, { device, isThere: async (id) => (entryOf(id)?.draft.revision ?? 1) > 0 });

  function forget(entry) {
    if (!open.delete(entry)) return;
    entry.detach();
    entry.draft.close();
    entry.hold.release();
  }
  /** Vergisst ein Dokument, sobald alles davon im Konto ist. Bis dahin bleibt es offen und versucht es weiter. */
  function finish(entry) {
    const { draft } = entry;
    const end = () => {
      if (shown?.entry === entry || !(draft.state.place === "account" || draft.state.readOnly || draft.state.gone)) return;
      stop();
      forget(entry);
    };
    const stop = draft.subscribe(() => queueMicrotask(end));
    draft.send().then(end);
  }

  async function openOne(id, view, { isNew = false, take = false } = {}) {
    const mine = round;
    const box = el("div", {});
    clear(place).append(box);
    const known = entryOf(id);
    if (known) return show(known, view, mine);
    let entry = null;
    const hold = await claim(`dokument.${id}`, () => entry?.draft.lose());
    if (!hold.held && take) await hold.take();
    if (mine !== round) return hold.release();
    if (!hold.held) {
      box.append(elsewhere(() => openOne(id, view, { take: true })));
      return;
    }
    const load = async () =>
      isNew ? newDraft("proposal", { title: "", draft: emptyProposal(await currentModel()) }, { device, id }) : openDraft(id, { device });
    let showing = null;
    // Geht das Laden nicht, steht der Grund da und ein Knopf, der es nochmals versucht. Darum beginnt das Zeigen hier drin.
    await patiently(box, load, (draft) => {
      entry = { draft, hold, detach: attach(draft, member) };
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
    const address = places && lookUp(places, anchor).address;
    if (address) window.open(`${document.body.dataset.root ?? "/"}${address}`, "_blank", "noopener");
  }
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
    leave();
    const isNew = location.hash === "#neu";
    heading.classList.toggle("nur-vorlesen", id !== null || isNew);
    heading.textContent = name;
    document.title = pageTitle;
    if (id === null && !isNew) showList({ t, place, device, open, forget });
    else {
      const fresh = newId();
      if (isNew) history.replaceState(null, "", addressOf(fresh, view));
      await openOne(id ?? fresh, view, { isNew });
      if (shown) heading.textContent = shown.entry.draft.title || t("liste.ohne_titel");
    }
    // Nach einem Wechsel steht der Fokus am Anfang des Neuen. Beim ersten Laden bleibt er, wo der Browser ihn hinsetzt.
    if (shown && isNew) shown.focusTitle();
    else if (!isFirst) heading.focus({ preventScroll: true });
  }

  addEventListener("hashchange", () => go());
  await go(true);
}

const page = await startPage("arbeitsplatz", { needs: "member" });
if (page) await start(page);

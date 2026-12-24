// Die eigenen Vorschläge: öffnen, neu beginnen, kopieren, weglegen und zurückholen. Was erst auf diesem Gerät liegt, steht auch da, mit seinem jetzigen Titel.

import { ApiError, call, callAll } from "../api.js";
import { announce, askYesNo, clear, el, errorText, patiently } from "../bausteine.js";
import { can } from "../sitzung.js";
import { TITLE_LENGTH } from "./inhalt.js";
import { showNews } from "./neues.js";
import { newDraft, openDraft } from "./speichern.js";
import { offerVariants } from "./uebernehmen.js";
import { momentInWords } from "./verlauf.js";

const DAY = 86_400_000;
const KEPT_DAYS = 30; // so lange bleibt etwas im Papierkorb

/**
 * Legt übereinander, was im Konto steht und was hier noch wartet.
 * @param {object[]} cards Form DocumentCard
 * @param {{ id: string, title: string, changedAt: number | null }[]} waiting noch nicht im Konto
 * @returns {{ id: string, title: string, status: string, updated_at: string, isWaiting: boolean, isNew: boolean, changed_since_edition: boolean }[]}
 */
export function joined(cards, waiting) {
  const here = new Map(waiting.map((entry) => [entry.id, entry]));
  const known = new Set(cards.map(({ id }) => id));
  const timeOf = ({ changedAt }) => new Date(changedAt ?? 0).toISOString();
  return [
    ...waiting
      .filter(({ id }) => !known.has(id))
      .map((entry) => ({ id: entry.id, title: entry.title, status: "private", updated_at: timeOf(entry), isNew: true })), // prettier-ignore
    ...cards.map((card) => (here.has(card.id) ? { ...card, title: here.get(card.id).title } : { ...card })),
  ].map((entry) => ({ changed_since_edition: false, isNew: false, ...entry, isWaiting: here.has(entry.id) }));
}

/**
 * @param {{ t: Function, member: object, place: HTMLElement, device: object, notebook: object, open: Set<{ draft: object }>, forget: (entry: object) => void,
 *   keep: (draft: object) => Promise<{ drop: () => void }> }} setup open: was in diesem Fenster noch nicht ins Konto kam. Auf einem fremden Gerät liegt es
 *   nur dort. forget: beendet eines davon. keep: legt eines dazu, das niemand anschaut, und behält es, bis es im Konto ist
 */
export function showList({ t, member, place, device, notebook, open, forget, keep }) {
  const list = el("div", {});
  const trash = el("div", {});
  const mayWrite = can("save");
  const offer = offerVariants({ t, member, device, notebook, keep, onTaken: (said) => refresh(said) });

  async function waitingHere() {
    const ids = await device.list("document").catch(() => []);
    const kept = await Promise.all(ids.map(async (id) => ({ id, ...(await device.read("document", id).catch(() => null)) })));
    const here = kept
      .filter(({ kind, mine }) => mine && kind === "proposal")
      .map(({ id, mine, changedAt }) => ({ id, title: mine.title, changedAt }));
    const inWindow = [...open].map(({ draft }) => draft).filter(({ kind, state }) => kind === "proposal" && state.place !== "account");
    const isOpen = new Set(inWindow.map(({ id }) => id));
    return [...here.filter(({ id }) => !isOpen.has(id)), ...inWindow.map(({ id, title }) => ({ id, title, changedAt: Date.now() }))];
  }
  const entryOf = (id) => [...open].find(({ draft }) => draft.id === id) ?? null;
  const load = async () => {
    const waiting = await waitingHere();
    try {
      const [cards, gone] = await Promise.all([callAll("/documents?kind=proposal"), callAll("/documents?kind=proposal&trash=1")]);
      const lost = new Set(gone.map(({ id }) => id));
      const items = joined(
        cards,
        waiting.filter(({ id }) => !lost.has(id)),
      ); // prettier-ignore
      return { items, gone, known: new Set([...items, ...gone].map(({ id }) => id)) };
    } catch (error) {
      // Ohne Verbindung geht weiter, was hier liegt. Den Grund sagt die Seite darüber.
      if (!(error instanceof ApiError) || !waiting.length) throw error;
      return { items: joined([], waiting), gone: [], problem: errorText(error) };
    }
  };
  const refresh = (say = null) =>
    patiently(list, load, ({ items, gone, known = null, problem }) => {
      showTrash(gone);
      if (mayWrite && known) offer.update(known, !items.length); // ohne Leitung weiss die Seite nicht, was schon übernommen ist
      if (say) announce(say.text, say.action);
      if (!items.length && !problem) return welcome();
      return [problem ? el("p", { class: "hinweis", role: "alert" }, problem) : null, el("ul", { class: "a-list" }, items.map(row))];
    });

  const welcome = () =>
    el(
      "div",
      { class: "a-welcome" },
      el("h2", {}, t("liste.willkommen")),
      el("p", {}, t("liste.willkommen_text")),
      mayWrite ? el("a", { class: "knopf", href: "#neu" }, t("liste.erster")) : null,
    );

  /** Führt etwas aus und zeigt danach die Liste neu. Der Knopf von vorhin ist dann weg, der Fokus geht zur Überschrift. */
  const doing = (work) => async (event) => {
    const { currentTarget: button } = event;
    if (button.getAttribute("aria-disabled") === "true") return;
    button.setAttribute("aria-disabled", "true");
    try {
      const said = await work();
      if (said !== null) await refresh(said);
      if (said !== null) document.querySelector("main h1").focus({ preventScroll: true });
    } catch (error) {
      announce(errorText(error));
    } finally {
      button.removeAttribute("aria-disabled");
    }
  };

  function row(one) {
    const title = one.title || t("liste.ohne_titel");
    const copy = async () => {
      const here = entryOf(one.id)?.draft ?? null;
      const source = here ?? (await openDraft(one.id, { device }));
      const start = { title: t("liste.kopie_von", { titel: title }).slice(0, TITLE_LENGTH), draft: source.content };
      if (!here) source.close();
      const draft = newDraft("proposal", start, { device, keep: true });
      await draft.send();
      if (draft.state.problem) throw draft.state.problem;
      draft.close();
      return { text: t("liste.kopiert", { titel: title }) };
    };
    const remove = async () => {
      const isSeen = !["private", "waiting", "rejected"].includes(one.status);
      if (isSeen && !(await askYesNo(t("liste.weg_titel", { titel: title }), t("liste.weg_text"), { yes: t("liste.weg_ja"), danger: true })))
        return null;
      const here = entryOf(one.id);
      if (here) forget(here);
      if (!one.isNew) await call("DELETE", `/documents/${one.id}`).catch((error) => error.code !== "not_found" && Promise.reject(error)); // prettier-ignore
      await device.erase("document", one.id).catch(() => {});
      if (one.isNew) return { text: t("liste.verworfen") };
      const back = () => bring(one).then(refresh, (error) => announce(errorText(error)));
      return { text: t("liste.weggelegt"), action: { label: t("meldung.rueckgaengig"), run: back } };
    };
    const button = (label, run) =>
      el("button", { type: "button", class: "p-link", "aria-label": `${t(label)}: ${title}`, onclick: doing(run) }, t(label));
    const link = el("a", { href: `#${one.id}` }, title);
    return el(
      "li",
      {},
      link,
      el("span", { class: "a-share" }, t(`status.${one.status}`)),
      el(
        "span",
        { class: "p-hint" },
        one.isWaiting ? t("liste.nur_hier") : t("liste.geaendert", { wann: momentInWords(t, one.updated_at) }),
        one.status === "public" && one.changed_since_edition ? ` ${t("liste.nicht_oeffentlich")}` : null,
      ),
      mayWrite ? el("span", { class: "a-actions" }, button("liste.kopie", copy), button("liste.weg", remove)) : null,
      one.isNew
        ? null
        : showNews({ t, code: one.code, editions: async () => (await call("GET", `/documents/${one.id}`)).editions, onDone: () => link.focus() }), // prettier-ignore
    );
  }

  const bring = async ({ id, title }) => {
    await call("POST", `/documents/${id}/restore`);
    return { text: t("liste.wieder_da", { titel: title || t("liste.ohne_titel") }) };
  };
  const showTrash = (gone) =>
    clear(trash).append(
      gone.length
        ? el(
            "details",
            { class: "a-trash" },
            el("summary", {}, t("liste.papierkorb", { zahl: gone.length })),
            el("p", { class: "p-hint" }, t("liste.papierkorb_text")),
            el(
              "ul",
              { class: "a-list" },
              gone.map((one) => {
                const days = Math.max(1, Math.ceil(KEPT_DAYS - (Date.now() - Date.parse(one.deleted_at)) / DAY));
                return el(
                  "li",
                  {},
                  el("span", {}, one.title || t("liste.ohne_titel")),
                  el("span", { class: "p-hint" }, days === 1 ? t("liste.noch_einen_tag") : t("liste.noch_tage", { zahl: days })),
                  mayWrite
                    ? el(
                        "span",
                        { class: "a-actions" },
                        el(
                          "button",
                          {
                            type: "button",
                            class: "p-link",
                            "aria-label": t("liste.holen_welchen", { titel: one.title }),
                            onclick: doing(() => bring(one)),
                          },
                          t("lage.zurueckholen"),
                        ),
                      )
                    : null,
                );
              }),
            ),
          )
        : "",
    );

  clear(place).append(
    el("p", { class: "vorspann" }, t("liste.vorspann")),
    mayWrite
      ? el("div", { class: "p-buttons" }, el("a", { class: "knopf", href: "#neu" }, t("liste.neu")))
      : el("p", { class: "hinweis" }, t("liste.gesperrt")),
    list,
    offer.node,
    trash,
  );
  refresh();
}

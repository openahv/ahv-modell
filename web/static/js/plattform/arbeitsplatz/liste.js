// Die eigenen Vorschläge: öffnen, neu beginnen, kopieren, weglegen und zurückholen. Was erst auf diesem Gerät liegt, steht auch da, mit seinem jetzigen Titel.

import { ApiError, call, callAll } from "../api.js";
import { announce, askYesNo, clear, el, errorText, fromStage, patiently } from "../bausteine.js";
import { can } from "../sitzung.js";
import { TITLE_LENGTH } from "./inhalt.js";
import { showNews } from "./neues.js";
import { reasonOf } from "./lage.js";
import { isUnsent, leftOn, newDraft, PASSING, sendOpen } from "./speichern.js";
import { offerVariants } from "./uebernehmen.js";
import { momentInWords } from "./verlauf.js";

const DAY = 86_400_000;
const KEPT_DAYS = 30; // so lange bleibt etwas im Papierkorb

/**
 * Legt übereinander, was im Konto steht und was hier noch wartet.
 * @param {object[]} cards Form DocumentCard
 * @param {{ id: string, title: string, changedAt: number | null, isNew: boolean }[]} waiting noch nicht im Konto. isNew: Es war noch nie dort
 * @returns {{ id: string, title: string, status: string | null, updated_at: string, isWaiting: boolean, isNew: boolean, changed_since_edition: boolean }[]}
 *   status null: Es steht im Konto, aber das Konto antwortet gerade nicht. Dann weiss niemand, wer es lesen kann
 */
export function joined(cards, waiting) {
  const here = new Map(waiting.map((entry) => [entry.id, entry]));
  const known = new Set(cards.map(({ id }) => id));
  const timeOf = ({ changedAt }) => new Date(changedAt ?? 0).toISOString();
  return [
    ...waiting
      .filter(({ id }) => !known.has(id))
      .map((entry) => ({ id: entry.id, title: entry.title, status: entry.isNew ? "private" : null, updated_at: timeOf(entry), isNew: entry.isNew })), // prettier-ignore
    ...cards.map((card) => (here.has(card.id) ? { ...card, title: here.get(card.id).title } : { ...card })),
  ].map((entry) => ({ changed_since_edition: false, isNew: false, ...entry, isWaiting: here.has(entry.id) }));
}

/**
 * @param {{ t: Function, member: object, place: HTMLElement, device: object, notebook?: object, open: Set<{ draft: object }>, forget: (entry: object) => void,
 *   kind?: "proposal" | "chart" | "deck", rules?: object, bring: (id: string) => Promise<{ draft: object } | null>,
 *   keep: (draft: object) => Promise<{ drop: () => void }> }} setup
 *   open: was in diesem Fenster noch nicht ins Konto kam. Auf einem fremden Gerät liegt es nur dort. forget: beendet eines davon. kind: welche Art Dokumente.
 *   Für eine andere bringt `t` die passenden Sätze mit und `rules` ihre Regeln fürs Zusammenführen. bring: holt eines vom Gerät dazu. keep: legt eines dazu,
 *   das niemand anschaut, und behält es, bis es im Konto ist. Beides kommt aus keepOpen()
 * @returns {{ arrived: (draft: object) => void }} arrived: Das ist jetzt im Konto
 */
export function showList({ t, member, place, device, notebook, open, forget, kind = "proposal", rules, bring, keep }) {
  const list = el("div", {});
  const trash = el("div", {});
  const mayWrite = can("save");
  const rows = new Map(); // Kennung -> { one, tell }: die Zeilen, die dastehen
  const offer = kind === "proposal" ? offerVariants({ t, member, device, notebook, keep, onTaken: (said) => refresh(said) }) : null;

  async function waitingHere() {
    const ids = await device.list("document").catch(() => []);
    const kept = await Promise.all(ids.map(async (id) => ({ id, ...(await device.read("document", id).catch(() => null)) })));
    const here = kept
      .filter((entry) => entry.mine && entry.kind === kind && isUnsent(entry))
      .map(({ id, mine, changedAt, base }) => ({ id, title: mine.title, changedAt, isNew: base === null }));
    const inWindow = [...open].map(({ draft }) => draft).filter((draft) => draft.kind === kind && draft.state.place !== "account");
    const isOpen = new Set(inWindow.map(({ id }) => id));
    return [
      ...here.filter(({ id }) => !isOpen.has(id)),
      ...inWindow.map(({ id, title, revision }) => ({ id, title, changedAt: Date.now(), isNew: revision === 0 })),
    ];
  }
  const entryOf = (id) => [...open].find(({ draft }) => draft.id === id) ?? null;
  const load = async () => {
    const waiting = await waitingHere();
    // Einem gesperrten Konto gibt der Server hier nichts heraus (W-46). Was nur auf diesem Gerät liegt, ist sonst nirgends, und es bleibt lesbar.
    if (!mayWrite) return { items: joined([], waiting), gone: [] };
    try {
      const [cards, gone] = await Promise.all([callAll(`/documents?kind=${kind}`), callAll(`/documents?kind=${kind}&trash=1`)]);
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
      if (mayWrite && known) offer?.update(known, !items.length); // ohne Leitung weiss die Seite nicht, was schon übernommen ist
      if (say) announce(say.text, say.action);
      rows.clear();
      if (!items.length && !problem) return mayWrite ? welcome() : el("div", {});
      return [problem ? el("p", { class: "hinweis", role: "alert" }, problem) : null, el("ul", { class: "a-list" }, items.map(row))];
    });

  const welcome = () =>
    el(
      "div",
      { class: "a-welcome" },
      el("h2", {}, t("liste.willkommen")),
      el("p", {}, t("liste.willkommen_text")),
      el("a", { class: "knopf", href: "#neu" }, t("liste.erster")),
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
      announce(reasonOf(t, error));
    } finally {
      button.removeAttribute("aria-disabled");
    }
  };

  function row(one) {
    const title = one.title || t("liste.ohne_titel");
    const copy = async () => {
      const start = { title: t("liste.kopie_von", { titel: title }).slice(0, TITLE_LENGTH), draft: await contentOf(one) };
      const draft = newDraft(kind, start, { device, rules, keep: true });
      const kept = await keep(draft);
      await draft.send();
      const { problem } = draft.state;
      if (problem && !PASSING.has(problem.code)) {
        kept.drop();
        throw problem;
      }
      return { text: t("liste.kopiert", { titel: title }) };
    };
    // Zuerst ins Konto, dann in den Papierkorb. So kommt beim Zurückholen alles wieder, auch was erst auf diesem Gerät lag.
    const remove = async () => {
      const isSeen = !["private", "waiting", "rejected"].includes(one.status);
      if (isSeen && !(await askYesNo(t("liste.weg_titel", { titel: title }), t("liste.weg_text"), { yes: t("liste.weg_ja"), danger: true })))
        return null;
      const entry = one.isWaiting ? await bring(one.id) : entryOf(one.id);
      if (one.isWaiting && !entry) return { text: t("lage.anderswo") };
      await entry?.draft.send();
      const { place, problem } = entry?.draft.state ?? { place: "account" };
      const isLeft = place !== "account";
      if (isLeft && entry.draft.revision > 0) throw problem ?? new ApiError("unavailable");
      if (
        isLeft &&
        !(await askYesNo(t("liste.verwerfen", { titel: title }), t("liste.verwerfen_text"), { yes: t("liste.verwerfen_ja"), danger: true }))
      )
        return null; // prettier-ignore
      if (!isLeft) await call("DELETE", `/documents/${one.id}`).catch((error) => error.code !== "not_found" && Promise.reject(error)); // prettier-ignore
      if (entry) forget(entry);
      await device.erase("document", one.id).catch(() => {});
      if (isLeft) return { text: t("liste.verworfen") };
      const back = () => restore(one).then(refresh, (error) => announce(errorText(error)));
      return { text: t("liste.weggelegt"), action: { label: t("meldung.rueckgaengig"), run: back } };
    };
    const button = (label, run) =>
      el("button", { type: "button", class: "p-link", "aria-label": `${t(label)}: ${title}`, onclick: doing(run) }, t(label));
    const link = el("a", { href: `#${one.id}` }, title);
    const status = el("span", { class: "a-share" });
    const hint = el("span", { class: "p-hint" });
    const tell = () => {
      status.hidden = one.status === null;
      status.textContent = one.status === null ? "" : t(`status.${one.status}`);
      hint.textContent = one.isWaiting ? t("liste.nur_hier") : t("liste.geaendert", { wann: momentInWords(t, one.updated_at) });
      if (one.status === "public" && one.changed_since_edition) hint.append(` ${t("liste.nicht_oeffentlich")}`);
    };
    tell();
    rows.set(one.id, { one, tell });
    return el(
      "li",
      {},
      link,
      status,
      hint,
      mayWrite ? el("span", { class: "a-actions" }, button("liste.kopie", copy), button("liste.weg", remove)) : null,
      one.isNew
        ? null
        : showNews({ t, code: one.code, editions: async () => (await call("GET", `/documents/${one.id}`)).editions, onDone: () => link.focus() }), // prettier-ignore
    );
  }

  /** Der jetzige Inhalt: aus diesem Fenster, vom Gerät oder aus dem Konto. */
  async function contentOf({ id, isWaiting }) {
    const here = entryOf(id)?.draft.content ?? (isWaiting ? (await device.read("document", id).catch(() => null))?.mine.draft : null);
    return here ?? (await call("GET", `/documents/${id}`)).draft;
  }

  const restore = async ({ id, title }) => {
    await call("POST", `/documents/${id}/restore`);
    return { text: t("liste.wieder_da", { titel: title || t("liste.ohne_titel") }) };
  };
  // Danach hat vielleicht wieder Platz, was im vollen Konto keinen mehr fand
  const erase = async ({ id, title }) => {
    const name = title || t("liste.ohne_titel");
    if (!(await askYesNo(t("liste.endgueltig_titel", { titel: name }), t("liste.endgueltig_text"), { yes: t("liste.endgueltig"), danger: true })))
      return null;
    try {
      await call("POST", `/documents/${id}/erase`);
    } catch (error) {
      // Diese Liste ist von vorhin, und ein anderes Gerät holte es inzwischen zurück. Dann bleibt auch hier alles davon.
      if (error.code === "not_found") return { text: t("liste.nicht_im_papierkorb", { titel: name }) };
      throw error;
    }
    const entry = entryOf(id);
    if (entry) forget(entry);
    await device.erase("document", id).catch(() => {});
    notebook?.forget(id);
    notebook?.resume();
    sendOpen();
    for (const left of await leftOn(device)) if (left.kind === kind) bring(left.id).catch(() => {});
    return { text: t("liste.endgueltig_weg", { titel: name }) };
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
                            onclick: doing(() => restore(one)),
                          },
                          t("lage.zurueckholen"),
                        ),
                        el(
                          "button",
                          {
                            type: "button",
                            class: "p-link",
                            "aria-label": `${t("liste.endgueltig")}: ${one.title || t("liste.ohne_titel")}`,
                            onclick: doing(() => erase(one)),
                          },
                          t("liste.endgueltig"),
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
    ...(mayWrite
      ? [
          el("p", { class: "vorspann" }, t("liste.vorspann")),
          el("div", { class: "p-buttons" }, el("a", { class: "knopf", href: "#neu" }, t("liste.neu"))),
        ]
      : [el("p", { class: "hinweis" }, t("liste.gesperrt"), " ", el("a", { href: "/konto" }, t("liste.gesperrt_link")))]),
    list,
    ...(offer ? [offer.node] : []),
    ...(mayWrite && kind === "proposal" && fromStage(3)
      ? [el("p", {}, t("liste.vortraege"), " ", el("a", { href: "/folien" }, t("liste.vortraege_link")))]
      : []),
    trash,
  );
  function arrived({ id, state, card }) {
    const row = rows.get(id);
    if (!row || state.place !== "account") return;
    Object.assign(row.one, { isWaiting: false, isNew: false, updated_at: state.savedAt, status: card?.status ?? row.one.status });
    row.tell();
  }
  refresh();
  return { arrived };
}

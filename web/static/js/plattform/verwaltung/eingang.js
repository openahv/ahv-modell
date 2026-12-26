// Der Eingang: links alle Fälle nach Fristen, rechts einer nach dem andern. Auf dem Telefon steht entweder die Liste da oder der Fall.

import { ApiError, call, isPreview } from "../api.js";
import { announce, clear, el, errorText, icon, patiently } from "../bausteine.js";
import { showEdition } from "./fall-fassung.js";
import { showTicket } from "./fall-meldung.js";
import { showPersonCase } from "./fall-person.js";
import { daysUntil, dueInWords } from "./zeit.js";

const WIDE = "(min-width: 62rem)"; // ab hier haben Liste und Fall nebeneinander Platz, wie in verwaltung.css
const STALE = 60_000; // Millisekunden. Kommt jemand später in dieses Fenster zurück, lädt die Liste neu

const SIGNS = {
  feedback: "speech",
  wrong_number: "line",
  wrong_answer: "ai",
  broken: "warning",
  barrier: "person",
  data_request: "lock",
  security: "lock",
  appeal: "scales",
  verification: "person",
  profile: "person",
  edition: "pen",
  text_check: "pen",
};
const signOf = ({ kind, details }) => SIGNS[kind === "ticket" ? details.kind : kind] ?? "warning";

/** So steht ein Fall hinter dem «#»: eine Meldung mit ihrer Kennung, alles andere mit der Art davor. */
const keyOf = ({ kind, ref }) => (kind === "ticket" ? ref : `${kind}/${ref}`);

export function inbox(page, host) {
  const { t, h, member } = page;
  let box = { items: [], total: 0, minutes: 0 };
  let offset = 0; // so viel geht die Uhr dieses Geräts falsch, in Millisekunden
  let loadedAt = 0;
  let current = "";
  let wanted = "";
  let practice = null; // Üben mit der Stoppuhr, nur in der Vorschau

  const title = el("h2", { tabindex: -1 });
  const hint = el("p", {});
  const list = el("div", { class: "v-list" });
  const file = el("div", { class: "v-file" });
  const now = () => new Date(Date.now() + offset);
  const isWide = () => globalThis.matchMedia?.(WIDE).matches === true;
  const isFree = ({ open_with: name }) => name === null || name === member.name;
  const firstFree = () => box.items.filter(isFree).map(keyOf)[0] ?? "";

  // ---- Liste --------------------------------------------------------------------------------------------------------------------------------
  function titleOf({ kind, count, details }) {
    if (kind !== "ticket") return t(`art.${kind}`);
    if (details.kind === "feedback" && !details.wants_reply) return t(count === 1 ? "art.lesen_eine" : "art.lesen");
    return h(`art.${details.kind}`);
  }
  function row(item) {
    const { title: words, urgency, minutes, count, open_with: name } = item;
    const more = [
      t("eingang.minuten", { zahl: minutes }),
      count > 1 ? t("eingang.mal", { zahl: count }) : null,
      isFree(item) ? null : t("eingang.offen_bei", { name }),
    ];
    return el(
      "li",
      {},
      el(
        "a",
        {
          href: `#eingang/${keyOf(item)}`,
          class: urgency === "now" ? "v-case v-urgent" : "v-case",
          "aria-current": keyOf(item) === current ? "true" : null,
        },
        icon(signOf(item), 20),
        el("strong", {}, titleOf(item)),
        el("em", {}, dueInWords(t, item, now())),
        words ? el("span", {}, words) : null,
        el("small", {}, more.filter(Boolean).join(", ")),
      ),
    );
  }
  function draw() {
    const { items, total, minutes } = box;
    const groups = { dringend: [], faellig: [], spaeter: [] };
    for (const item of items) groups[item.urgency === "now" ? "dringend" : daysUntil(item.due_at, now()) <= 0 ? "faellig" : "spaeter"].push(item);
    title.textContent = total ? t(total === 1 ? "eingang.ein_fall" : "eingang.faelle", { zahl: total, minuten: minutes }) : t("eingang.leer");
    hint.textContent = !total
      ? t("eingang.leer_satz")
      : total > items.length
        ? `${t("eingang.satz")} ${t("eingang.erste", { zahl: items.length })}`
        : t("eingang.satz");
    clear(list).append(
      ...Object.entries(groups)
        .filter(([, cases]) => cases.length)
        .flatMap(([name, cases]) => [el("h3", {}, t(`eingang.${name}`)), el("ul", { class: "v-cases" }, cases.map(row))]),
      ...(box.next ? [el("button", { type: "button", class: "knopf-leise", onclick: loadMore }, t("eingang.weitere"))] : []),
    );
    page.count(total);
    practice?.draw();
  }
  /** Nach einem Ansturm steht nicht alles in der ersten Ladung. Dringendes ist immer dabei, es kommt zuerst. */
  async function loadMore() {
    try {
      const more = await call("GET", `/admin/inbox?cursor=${encodeURIComponent(box.next)}`);
      const shown = new Set(box.items.map(keyOf));
      const added = more.items.filter((item) => !shown.has(keyOf(item)));
      box = { ...box, items: [...box.items, ...added], next: more.next };
      draw();
      list.querySelector(`a[href="#eingang/${CSS.escape(added.map(keyOf)[0] ?? "")}"]`)?.focus();
    } catch (error) {
      announce(errorText(error));
    }
  }
  async function load() {
    box = await call("GET", "/admin/inbox");
    offset = Date.parse(box.now) - Date.now();
    loadedAt = Date.now();
    return box;
  }

  // ---- Ein Fall -----------------------------------------------------------------------------------------------------------------------------
  let leave = () => {}; // Ein Fall, der noch rechnet, hört damit auf
  function open(key, { quiet = false } = {}) {
    current = key;
    leave();
    const left = new AbortController();
    leave = () => left.abort();
    draw();
    host.classList.toggle("v-open", key !== "");
    // Auf dem Telefon beginnt der Fall oben, daneben nur, wenn sein Anfang nicht mehr zu sehen ist
    if (!quiet && (!isWide() || file.getBoundingClientRect().top < 0)) host.scrollIntoView({ block: "start" });
    if (key && !key.includes("/")) return showTicket(page, file, key, { now, quiet, items: () => box.items, titleOf, finished, signal: left.signal });
    const item = key ? box.items.find((one) => keyOf(one) === key) : null;
    const [, kind, ref] = /^([a-z_]+)\/(.+)$/.exec(key) ?? [];
    // Eine Fassung lässt sich auch ansehen, wenn sie nicht wartet, zum Beispiel aus einer Meldung heraus
    if (ref && (kind === "edition" || (kind === "text_check" && ref.includes("/")))) {
      const waits = () => box.items.some((one) => keyOf(one) === key);
      return showEdition(page, file, ref, { now, quiet, waits, finished, signal: left.signal });
    }
    if (item) return showPersonCase(page, file, kind, ref, { now, quiet, finished, signal: left.signal });
    clear(file).append(el("p", { class: "p-empty" }, key ? t("eingang.weg") : box.total ? t("eingang.waehlen") : ""));
    if (!quiet) title.focus({ preventScroll: true });
  }
  /** Zeigt einen Fall, ohne dass «Zurück» im Browser zu dem führt, der eben erledigt ist. */
  function openInstead(key, more) {
    history.replaceState(null, "", key ? `#eingang/${key}` : "#eingang");
    open(key, more);
  }
  /** Nach einem Entscheid: die Liste neu laden und den nächsten freien Fall öffnen, der danach kam. */
  async function finished(said) {
    list.setAttribute("aria-busy", "true");
    announce(said);
    practice?.finished(current);
    const before = box.items.map(keyOf);
    const place = before.indexOf(current);
    try {
      await load();
    } catch (error) {
      announce(errorText(error));
      const items = box.items.filter((item) => keyOf(item) !== current);
      box = { ...box, items, total: box.total - (before.length - items.length) };
    }
    list.removeAttribute("aria-busy");
    const free = box.items.filter(isFree).map(keyOf);
    const next = [...before.slice(place + 1), ...before.slice(0, Math.max(0, place)), ...free].find((key) => key !== current && free.includes(key));
    openInstead(next ?? "");
  }

  // ---- Beginn -------------------------------------------------------------------------------------------------------------------------------
  /** Ohne Kennung geht der erste freie Fall auf, wenn neben der Liste Platz ist. */
  const begin = (key, more) => (key || !isWide() ? open(key, more) : openInstead(firstFree(), more));
  const pause = () =>
    el(
      "div",
      { class: "hinweis wichtig" },
      el("p", {}, el("strong", {}, t("pause.ist"))),
      el("p", {}, t("pause.ist_satz")),
      el("a", { href: "#schalter" }, t("teil.schalter")),
    );
  const loadFirst = () =>
    load().catch((error) => {
      if (error instanceof ApiError && error.code === "paused") return null;
      throw error;
    });
  patiently(host, loadFirst, (found) => {
    if (!found) return pause();
    queueMicrotask(() => begin(wanted, { quiet: true })); // sobald es auf der Seite steht
    const above = el("div", {});
    if (isPreview())
      import("../attrappe/uebung.js").then(({ exercise }) => {
        practice = exercise(t, above);
        practice.draw();
      });
    return [above, el("div", { class: "v-today" }, title, hint), el("div", { class: "v-inbox" }, list, file)];
  });
  document.addEventListener("visibilitychange", () => {
    if (!host.isConnected || document.visibilityState !== "visible" || !loadedAt || Date.now() - loadedAt < STALE) return;
    load().then(draw, () => {});
  });
  return (key) => {
    wanted = key;
    if (loadedAt && key !== current) begin(key);
  };
}

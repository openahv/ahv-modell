// Seite «Meine Meldungen» (/meldung). Mit dem Link aus der Quittung oder aus einer Mail zeigt sie eine Meldung und ihre Antworten: /meldung#CODE.SCHLÜSSEL.
// Was nach dem «#» steht, erfährt kein Server. Ohne Link stehen hier alle Meldungen, die sich dieses Gerät gemerkt hat oder die zum Konto gehören, und die
// Wege, dem Team zu schreiben.

import { ApiError, call, callAll } from "../api.js";
import { announce, askYesNo, clear, el, errorText, field, fromStage, icon, onSubmit, patiently, showError, startPage } from "../bausteine.js";
import { loadData } from "../daten.js";
import { onSessionChange } from "../sitzung.js";
import { formatDay, formatMoment } from "../zahlen.js";
import { hasAhvNumber } from "./angaben.js";
import { attachedList } from "./anhang.js";
import { KEPT_LONGER } from "./arten.js";
import { codeForm } from "./code.js";
import { openHelp, wayTo } from "./fenster.js";
import { addressOf, draftFor, forget, keepDraft, remembered, statesOf } from "./gemerkt.js";

const LINK = /^#([2-9A-HJKMNP-TV-Z]{6})(?:\.([0-9A-Za-z-]{8,80}))?$/;
const heading = document.querySelector("main h1");
const listTitle = heading.textContent;

/** Der Stand in einem Wort, mit Farbe. */
function stateBadge(t, { kind = "", state, result = null, github_issue: issue = null }) {
  const isAsking = state === "waiting" && issue === null;
  const look = state === "closed" ? "good" : isAsking ? "urgent" : "federal";
  const word =
    result && state === "closed"
      ? kind === "appeal"
        ? t(`einspruch.${result}`)
        : t(`ergebnis.${result}`)
      : t(`stand.${state === "waiting" && !isAsking ? "development" : state}`);
  return el("span", { class: `p-badge p-badge-${look}` }, word);
}

// ---- Eine Meldung ---------------------------------------------------------------------------------------------------------------------------

/** Adressen in unserem eigenen Text werden Links. Nur bei Antworten des Teams: Was jemand uns schreibt, bleibt überall reiner Text. */
const withLinks = (text) =>
  text
    .split(/(https?:\/\/[^\s<>«»"]*[^\s<>«»".,;:!?)])/)
    .map((part, index) => (index % 2 ? el("a", { href: part, rel: "noopener noreferrer" }, part) : part));

const entry = (who, body, ...more) => el("li", {}, el("p", { class: "h-who" }, who), el("p", {}, body), more);

/** Wo die Entwicklung daran arbeitet. Der Link steht nur, solange unser Code öffentlich ist. */
async function issueLine(t, number) {
  const site = await loadData("seite").catch(() => null);
  if (!site?.quellcode_oeffentlich) return el("li", { class: "h-remark" }, t("meldung.entwicklung_ohne"));
  const link = el(
    "a",
    { href: `${site.repo_url}/issues/${number}`, target: "_blank", rel: "noopener noreferrer" },
    t("meldung.entwicklung_link", { nummer: number }),
  );
  return el("li", { class: "h-remark" }, `${t("meldung.entwicklung")} `, link);
}

/** Was mitging. Die Namen der Stellen stehen in einer grossen Datei, darum lädt sie erst, wenn es jemand sehen will. */
function sentAlong(t, ticket) {
  const details = el("details", {}, el("summary", {}, t("meldung.dazu")));
  details.addEventListener("toggle", () => details.append(attachedList(t, ticket, { isOwn: true })), { once: true });
  return ticket.subject || Object.keys(ticket.context).length ? details : null;
}

async function talkOf(t, ticket) {
  return el(
    "ol",
    { class: "h-talk", "aria-label": t("meldung.gespraech") },
    entry(t("meldung.sie", { zeit: formatMoment(ticket.created_at) }), ticket.body ?? t("meldung.text_weg"), sentAlong(t, ticket)),
    ticket.messages.map(({ author, body, created_at: at }) => {
      const isTeam = author === "team";
      const node = entry(t(isTeam ? "meldung.team" : "meldung.sie", { zeit: formatMoment(at) }), isTeam ? withLinks(body) : body);
      node.classList.toggle("h-team", isTeam);
      return node;
    }),
    ticket.github_issue !== null && ticket.state !== "closed" ? await issueLine(t, ticket.github_issue) : null,
    ticket.fixed_version && ticket.state === "closed"
      ? el("li", { class: "h-remark" }, t("meldung.version", { version: ticket.fixed_version }))
      : null,
  );
}

/** «Noch etwas dazu?» Öffnet eine erledigte Meldung wieder. */
function answerForm(t, ticket, { path, secret, show }) {
  const body = el("textarea", { maxlength: 4000, "aria-required": "true" });
  const place = { what: "answer", spot: ticket.code };
  body.value = draftFor(place)?.body ?? "";
  body.addEventListener("input", () => keepDraft({ ...place, body: body.value }));
  const isOver = ticket.state === "closed";
  const isAsked = ticket.state === "waiting" && ticket.github_issue === null;
  const hint = isOver ? "meldung.noch_etwas_zu" : isAsked ? "meldung.frage_hinweis" : "meldung.noch_etwas_offen";
  const form = el(
    "form",
    { class: "h-form" },
    field(t(isAsked ? "meldung.antworten" : "meldung.noch_etwas"), body, { hint: t(hint), name: "body" }),
    el("div", { class: "p-buttons" }, el("button", { type: "submit", class: "knopf" }, t("senden.knopf"))),
  );
  const refuse = (sentence) => showError(form, new ApiError("invalid", { field: "body" }), t(sentence));
  onSubmit(form, async () => {
    if (body.value.trim().length < 2) return refuse("senden.leer");
    if (hasAhvNumber(body.value)) return refuse("senden.ahv");
    let next;
    try {
      next = await call("POST", `${path}/messages`, { secret, body: body.value.trim() });
    } catch (error) {
      if (error.code !== "offline") throw error;
      return showError(form, error, t("senden.offline"));
    }
    keepDraft({ ...place, body: "" });
    announce(t("meldung.gesendet"));
    show(next);
  });
  return form;
}

function removeButton(t, ticket, { path, secret, leave }) {
  const remove = async () => {
    if (!(await askYesNo(t("meldung.loeschen_frage"), t("meldung.loeschen_text"), { yes: t("meldung.loeschen_ja"), danger: true }))) return;
    try {
      await call("POST", `${path}/withdraw`, { secret });
    } catch (error) {
      // Nicht mehr da heisst: Der erste Klick ging schon, und nur seine Antwort kam nie an
      if (error.code !== "not_found") return announce(error.code === "conflict" ? t("meldung.bleibt") : errorText(error));
    }
    forget(ticket.code);
    announce(t("meldung.geloescht"));
    leave();
  };
  return el("button", { type: "button", class: "p-link", onclick: remove }, t("meldung.loeschen"));
}

async function showTicket({ t, place }, code, secret) {
  const path = `/tickets/${code}`;
  const host = el("div", {});
  const back = el("p", {}, el("a", { href: "/meldung" }, t("meldung.alle")));
  heading.textContent = t("meldung.titel", { kennung: code });
  clear(place).append(host, back);
  const leave = () => {
    history.replaceState(null, "", "/meldung");
    move();
  };
  const draw = async (ticket) => {
    const wantsMore = ticket.body !== null;
    const isOpen = ticket.state === "new" || ticket.state === "in_progress";
    const nodes = [
      el("p", { class: "h-state" }, stateBadge(t, ticket), secret ? el("span", { class: "p-hint" }, t("meldung.nur_link")) : null),
      ticket.asks_code && secret ? codeForm(t, { code, secret }) : null,
      await talkOf(t, ticket),
      isOpen && ticket.wants_reply ? el("p", {}, t("meldung.frist", { datum: formatDay(ticket.due_at) })) : null,
      wantsMore ? answerForm(t, ticket, { path, secret, show }) : null,
      el(
        "p",
        { class: "p-hint" },
        ticket.delete_on
          ? t("meldung.loeschtag", { datum: formatDay(ticket.delete_on) })
          : t(KEPT_LONGER.has(ticket.kind) ? "meldung.loeschtag_drei" : "meldung.loeschtag_spaeter"),
        " ",
        removeButton(t, ticket, { path, secret, leave }),
      ),
    ];
    return nodes.filter(Boolean);
  };
  /** Nach einer eigenen Nachricht steht alles neu da, und der Fokus geht auf den Titel. */
  const show = async (ticket) => {
    clear(host).append(...(await draw(ticket)));
    heading.tabIndex = -1;
    heading.focus();
  };
  const load = async () => {
    try {
      return await draw(await call("POST", `${path}/read`, secret ? { secret } : {}));
    } catch (error) {
      if (error.code !== "not_found") throw error;
      return [el("p", { class: "hinweis" }, t("meldung.nicht_da"))];
    }
  };
  await patiently(host, load, (nodes) => nodes);
}

// ---- Alle Meldungen -------------------------------------------------------------------------------------------------------------------------

/** Was sich dieses Gerät gemerkt hat, und was zum Konto gehört. Jede Meldung steht nur einmal da. */
async function allTickets(member) {
  const kept = remembered();
  const [states, own] = await Promise.all([statesOf(kept), member ? callAll("/tickets") : []]);
  const ownCodes = new Set(own.map(({ code }) => code));
  return [
    ...own.map((ticket) => ({
      ...ticket,
      at: ticket.created_at,
      isKept: kept.some(({ code }) => code === ticket.code),
      href: `/meldung#${ticket.code}`,
    })),
    ...kept
      .filter(({ code }) => !ownCodes.has(code))
      .map((one) => ({ ...one, state: null, ...states.get(one.code), isKept: true, href: addressOf(one) })),
  ].sort((a, b) => b.at.localeCompare(a.at));
}

function ticketRow(t, ticket, reload) {
  const { code, kind, at, state, new_answer: isNew, isKept, href } = ticket;
  const isGone = state === null;
  const drop = async () => {
    // Ohne Konto ist der gemerkte Link für viele der einzige Weg zur Antwort
    const isOnlyWay = !isGone && href.includes(".");
    if (
      isOnlyWay &&
      !(await askYesNo(t("meine.vergessen_frage", { kennung: code }), t("meine.vergessen_text"), { yes: t("meine.vergessen"), danger: true }))
    )
      return;
    forget(code);
    reload();
  };
  return el(
    "li",
    {},
    el(
      "div",
      {},
      el("strong", {}, isGone ? t("meldung.titel", { kennung: code }) : el("a", { href }, t("meldung.titel", { kennung: code }))),
      el("small", {}, `${t(`art.${kind}`)}, ${formatDay(at)}`),
    ),
    isGone
      ? el("span", { class: "p-hint" }, t("meine.weg"))
      : isNew
        ? el("span", { class: "h-news" }, icon("speech", 14), t("stand.antwort"))
        : stateBadge(t, ticket),
    isKept
      ? el(
          "button",
          { type: "button", class: "knopf-leise p-small", "aria-label": t("meine.vergessen_welche", { kennung: code }), onclick: drop },
          t("meine.vergessen"),
        )
      : null,
  );
}

async function showList({ t, member, place }) {
  heading.textContent = listTitle;
  const list = el("div", {});
  const load = () =>
    patiently(
      list,
      () => allTickets(member),
      (tickets) =>
        tickets.length
          ? [
              el(
                "ul",
                { class: "h-kept" },
                tickets.map((ticket) => ticketRow(t, ticket, load)),
              ),
              el("p", { class: "p-hint" }, t(member ? "meine.geraet_und_konto" : "meine.nur_geraet")),
            ]
          : null,
      { empty: [el("p", {}, t("meine.leer")), el("p", { class: "p-hint" }, t("meine.leer_link"))] },
    );
  clear(place).append(
    el("section", {}, el("h2", {}, t("meine.liste")), list),
    el("section", {}, el("h2", {}, t("meine.schreiben")), el("p", {}, t("meine.schreiben_satz")), ways(t)),
  );
  await load();
}

const ways = (t) =>
  el(
    "ul",
    { class: "h-ways", "aria-label": t("hilfe.wege") },
    wayTo("warning", t("hilfe.melden"), t("hilfe.melden_satz"), () => openHelp("report")),
    wayTo("speech", t("hilfe.rueckmeldung"), t("hilfe.rueckmeldung_satz"), () => openHelp("feedback")),
    // Hierher schicken auch die Mails an Leute, die nicht mehr in ihr Konto kommen
    fromStage(2) ? wayTo("lock", t("melden.konto"), t("melden.konto_satz"), () => openHelp("report", "", { first: "data_request" })) : null,
  );

// ---- Beginn ---------------------------------------------------------------------------------------------------------------------------------

const page = await startPage("hilfe");
// Hier steht auch ohne Konto etwas, darum lädt startPage() nicht von selbst neu, wenn sich in einem anderen Fenster jemand ab- oder anmeldet
onSessionChange((now, { elsewhere }) => {
  if (!elsewhere || now?.id === page.member?.id) return;
  clear(page.place);
  location.reload();
});
function route() {
  const [, code, secret = ""] = LINK.exec(location.hash) ?? [];
  return code ? showTicket(page, code, secret) : showList(page);
}
/** Von einer Ansicht zur andern bleibt der Browser auf derselben Seite. Sie beginnt trotzdem oben, auch für ein Vorleseprogramm. */
function move() {
  const isShown = route(); // setzt zuerst den Titel
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  document.documentElement.scrollTop = 0;
  return isShown;
}
addEventListener("hashchange", move);
await route();

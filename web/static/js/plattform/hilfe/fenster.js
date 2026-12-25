// Das Fenster «Hilfe», auf jeder Seite hinter demselben Knopf: fragen, etwas melden, Rückmeldung geben, eigene Meldungen lesen.
//
//   openHelp()                                            der Eingang mit allen Wegen
//   openHelp("ask", "seite:rechner")                      nur die Fragen (Ansicht von 133)
//   openHelp("report", "grafik:wer-bezahlt-die-ahv")      etwas stimmt nicht, die Stelle steht schon da
//   openHelp("report", "ki:antwort", { chat })            eine Antwort der KI melden. chat: Form chat in TicketContext der Schnittstelle
//   openHelp("feedback", "ki:antwort", { chat, text })    ans Team weitergeben, was die KI nicht wusste
//   openHelp("report", "vorschlag:K7M2QX/2")              einen Vorschlag melden, ebenso «person:beispiel-a»
//   openHelp("report", "", { first: "data_request" })     es geht um das eigene Konto oder die eigenen Daten, das ist schon gewählt
//   openHelp("appeal", "vorschlag:K7M2QX/2")              Einspruch gegen einen Entscheid des Teams, nur mit Konto. «person» für das eigene Profil, «konto» für eine Sperre
//   openHelp("report", "entwurf:K7M2QX", { shareToken })  einen Entwurf melden, den jemand mit einem geheimen Link geteilt hat
//
// Welche Stellen es gibt, steht in stellen.js. Nie steht dort ein geheimer Link.

import { closePanel, copyText, el, icon, openPanel, ready } from "../bausteine.js";
import { showQuestions } from "../fragen/ansicht.js";
import { isForeignDevice, isRemembered, onSessionChange, session } from "../sitzung.js";
import { textsOf } from "../texte.js";
import { formatDay } from "../zahlen.js";
import { codeForm } from "./code.js";
import { ticketForm } from "./formular.js";
import { beginningOf } from "./arten.js";
import { addressOf, drafts, forget, remember, remembered, statesOf } from "./gemerkt.js";

const WRITTEN = new Set(["report", "feedback", "appeal"]);
const root = () => document.body.dataset.root ?? "";
// Der Stil kommt mit dem Fenster. «Meine Meldungen» und «Was wurde daraus?» haben ihn schon.
if (!document.head.querySelector('link[href$="css/plattform/hilfe.css"]'))
  document.head.append(el("link", { rel: "stylesheet", href: `${root()}css/plattform/hilfe.css` }));

// Hat sich in einem anderen Fenster jemand abgemeldet, oder kommt diese Seite danach mit «Zurück» wieder, darf hier weder ein Text noch ein Link stehen.
onSessionChange((member, { elsewhere }) => {
  if (elsewhere && member === null && document.querySelector(".p-panel :is(.h-form, .h-link, .h-ways)")) closePanel();
});

/** Ein Weg im Eingang: Zeichen, Name und ein Satz dazu. target: eine Funktion oder eine Adresse. */
export function wayTo(sign, title, text, target, end = icon("right")) {
  const inside = [icon(sign, 22), el("span", {}, el("strong", {}, title), el("small", {}, text)), end];
  return el(
    "li",
    {},
    typeof target === "string"
      ? el("a", { class: "h-way", href: target }, inside)
      : el("button", { type: "button", class: "h-way", onclick: target }, inside),
  );
}

/** Sagt neben «Meine Meldungen», ob es neue Antworten gibt. Fragt den Server nur, wenn sich dieses Gerät etwas gemerkt hat oder jemand angemeldet ist. */
async function showNews(t, place) {
  const [states, member] = await Promise.all([statesOf().catch(() => new Map()), session().catch(() => null)]);
  const answered = (member?.notices ?? []).filter(({ kind }) => kind === "ticket_answered").length;
  const news = answered + [...states.values()].filter((entry) => entry.new_answer).length;
  if (news) place.replaceChildren(el("span", { class: "h-news" }, news === 1 ? t("hilfe.neue_antwort") : t("hilfe.neue_antworten", { zahl: news })));
}

function start(t, spot) {
  const questions = el("div", {});
  const news = el("span", {}, icon("right"));
  const known = remembered().length > 0 || isRemembered();
  const [begun] = drafts().filter(({ what }) => WRITTEN.has(what));
  openPanel(t("hilfe.titel"), [
    questions,
    el("p", { class: "h-or" }, t("hilfe.oder")),
    el(
      "ul",
      { class: "h-ways", "aria-label": t("hilfe.wege") },
      begun
        ? wayTo("pen", t("hilfe.weiter"), `«${beginningOf(begun.body)}»`, () =>
            write(t, begun.what, begun.spot, { chat: begun.chat, first: begun.first }),
          )
        : null,
      wayTo("warning", t("hilfe.melden"), t("hilfe.melden_satz"), () => write(t, "report", spot)),
      wayTo("speech", t("hilfe.rueckmeldung"), t("hilfe.rueckmeldung_satz"), () => write(t, "feedback", spot)),
      known ? wayTo("inbox", t("hilfe.meine"), t("hilfe.meine_satz"), `${root()}meldung`, news) : null,
    ),
    el("p", { class: "p-hint" }, `${t("hilfe.mensch")} `, el("a", { href: `${root()}meldungen` }, t("hilfe.daraus"))),
    el(
      "p",
      { class: "h-pension" },
      el("strong", {}, t("hilfe.rente_titel")),
      ` ${t("hilfe.rente")} `,
      el("a", { href: "https://www.ahv-iv.ch/", rel: "noopener noreferrer", target: "_blank" }, t("hilfe.rente_link")),
    ),
  ]);
  showNews(t, news);
  return questions;
}

function write(t, what, spot, more = {}) {
  const form = ticketForm(t, { what, spot, ...more, onSent: (sent) => done(t, sent) });
  openPanel(t({ report: "hilfe.melden", feedback: "rueckmeldung.titel", appeal: "einspruch.titel" }[what]), form, {
    back: () => openHelp("start", spot),
  });
}

/** Die Quittung. Auch die Seite «Meine Meldungen» zeigt sie. */
export function receipt(t, sent) {
  const { code, secret, kind, due_at: due, wants_reply: wants, mail, account, isSignedOut } = sent;
  const link = new URL(addressOf(sent), location.origin).href;
  const entry = { code, secret, kind, at: new Date().toISOString() };
  // Was mit dem Konto gesendet ist, steht dort und nie im Browser. Sonst läse es nach dem Abmelden die nächste Person. Und auf einem fremden Gerät bleibt nur
  // etwas liegen, wenn jemand den Haken selbst setzt
  const isForeign = isForeignDevice();
  const canKeep = account ? false : isForeign || remember(entry);
  const keep = el("input", {
    type: "checkbox",
    checked: isForeign ? null : "",
    onchange: ({ target }) => (target.checked ? remember(entry) : forget(code)),
  });
  const step = (label, text, isDone = false) => el("li", { class: isDone ? "h-done" : null }, label, text ? el("small", {}, text) : null);
  return [
    el("p", { class: "h-thanks" }, icon("check", 22), el("strong", {}, t("gesendet.danke"))),
    el("p", {}, `${t("gesendet.kennung")} `, el("strong", { class: "h-code" }, code)),
    sent.asks_code ? codeForm(t, sent) : null,
    wants
      ? el(
          "ol",
          { class: "h-steps" },
          step(t("gesendet.eins"), null, true),
          step(t("gesendet.zwei"), t("gesendet.zwei_frist", { datum: formatDay(due) })),
          step(t("gesendet.drei"), t("gesendet.drei_satz")),
        )
      : el("p", {}, t("gesendet.gelesen")),
    el("h3", { class: "h-label" }, t(wants ? "gesendet.link" : "gesendet.link_ohne")),
    el(
      "div",
      { class: "h-link" },
      el("a", { href: addressOf(sent) }, link.replace(/^https?:\/\//, "")),
      el("button", { type: "button", class: "knopf-leise p-small", onclick: () => copyText(link) }, t("gesendet.kopieren")),
    ),
    el("p", { class: "p-hint" }, t("gesendet.link_satz"), mail ? ` ${t("gesendet.link_mail")}` : "", account ? ` ${t("gesendet.link_konto")}` : ""),
    isSignedOut ? el("p", { class: "hinweis wichtig" }, t("gesendet.ohne_konto")) : null,
    canKeep
      ? el(
          "label",
          { class: "p-check h-keep" },
          keep,
          el("span", {}, t("gesendet.merken"), el("small", {}, t(isForeign ? "gesendet.merken_fremd" : "gesendet.merken_satz"))),
        )
      : null,
    canKeep || account ? null : el("p", { class: "hinweis wichtig" }, t("gesendet.merken_geht_nicht")),
  ];
}

const done = (t, sent) =>
  openPanel(t("gesendet.titel"), [
    receipt(t, sent),
    el("div", { class: "p-buttons" }, el("button", { type: "button", class: "knopf", onclick: closePanel }, t("gesendet.fertig"))),
  ]);

/**
 * Öffnet das Fenster «Hilfe» am rechten Rand. Es gibt immer nur eines, der Fokus kehrt beim Schliessen an seinen Ort zurück.
 * @param {"start" | "ask" | "report" | "feedback" | "appeal"} [what] ask: fragen. report: etwas stimmt nicht. feedback: Idee, Lob oder Kritik. appeal: Einspruch
 * @param {string} [spot] worum es geht, zum Beispiel «grafik:wer-bezahlt-die-ahv». Ohne Angabe die Seite, die gerade offen ist
 * @param {{ chat?: object, text?: string, shareToken?: string, first?: string }} [more] chat: die eine Frage an die KI mit ihrer Antwort. text: steht schon im Feld.
 *   shareToken: der geheime Link des Entwurfs. first: diese Art der Meldung ist schon gewählt
 */
export async function openHelp(what = "start", spot = "", more = {}) {
  const [t] = await Promise.all([textsOf("hilfe"), ready()]);
  if (WRITTEN.has(what)) return write(t, what, spot, more);
  let host;
  if (what === "ask") {
    host = el("div", {});
    openPanel(t("hilfe.fragen"), host, { back: () => openHelp("start", spot) });
  } else host = start(t, spot);
  await showQuestions(host, { page: document.body.dataset.page ?? "", spot });
}

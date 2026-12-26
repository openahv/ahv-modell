// Das Formular für Meldung und Rückmeldung. Es steht im Fenster «Hilfe» und auf der Seite «Meine Meldungen».
//
// Drei Versprechen: Vor dem Senden steht alles da, was mitgeht. Antwortet der Server nicht, bleibt der Text stehen. Und wer nochmals sendet, meldet nichts
// doppelt, denn die Meldung behält ihre Kennung.

import { ApiError, call, newId } from "../api.js";
import { announce, clear, el, field, fromStage, onSubmit, showError } from "../bausteine.js";
import { searchSite } from "../fragen/suchlogik.js";
import { hasAhvNumber, isAboutOwnData, withoutAhvNumbers } from "./angaben.js";
import { attachmentRow, attachmentsFor, pageHere } from "./anhang.js";
import { ABOUT_CONTENT, MAY_PAUSE } from "./arten.js";
import { draftFor, keepDraft } from "./gemerkt.js";
import { contentAt } from "./stellen.js";

const LONGEST = 4000;
const PAUSE = 500; // Millisekunden ohne Taste, bis passende Stellen erscheinen
const ENOUGH = 12; // ab so vielen Zeichen
const ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Was man melden kann, und wie es heisst. Der zweite Satz steht nur, wo er hilft. Um ein Konto kann es erst gehen, wenn es Konten für alle gibt.
const KINDS = [
  { kind: "wrong_number" },
  { kind: "broken" },
  { kind: "barrier" },
  { kind: "data_request", word: fromStage(2) ? "konto" : "data_request", more: true },
  { kind: "security", more: true },
];
const SEARCHED = new Set(["wrong_number", "wrong_answer", "broken", "barrier"]); // hier hilft vielleicht schon eine Stelle der Seite
const FAST = new Set(["data_request", "security"]);
const OWN_SENTENCE = { offline: "senden.offline", paused: "senden.pause" };
const OF_APPEAL = { not_found: "einspruch.keiner", conflict: "einspruch.zu_spaet" };

// Was an einem Vorschlag oder Profil nicht stimmen kann. Dass jemand anderer Meinung ist, steht nicht dabei
const ABOUT = ["insult", "threat", "private_data", "identity", "rule", "unlawful"].map((kind) => ({ kind, more: true }));
const ABOUT_WORK = [{ kind: "wrong_number" }, ...ABOUT];

function kindsFor(chat, content) {
  if (content) return ["person", "entwurf"].includes(content.what) ? ABOUT : ABOUT_WORK;
  return chat ? [{ kind: "wrong_answer" }, ...KINDS.slice(1)] : KINDS;
}

/**
 * @param {(key: string, values?: object) => string} t
 * @param {{ what: "report" | "feedback" | "appeal", spot?: string, shareToken?: string | null, chat?: object | null, text?: string, first?: string | null, onSent: (sent: object) => void }} options
 *   spot: worum es geht. shareToken: der geheime Link eines Entwurfs, er bleibt nirgends gemerkt. chat: Frage und Antwort der KI, Form chat in TicketContext. text: steht schon im Feld
 *   first: diese Art ist schon gewählt. Der angefangene Text dazu hat einen eigenen Platz
 *   onSent: bekommt Kennung, Schlüssel, Frist und Art der angekommenen Meldung
 * @returns {HTMLFormElement} Das Formular ist sofort da. Was mitgeht, erscheint darin, sobald es geladen ist
 */
export function ticketForm(t, { what, spot = "", shareToken = null, chat = null, text = "", first = null, onSent }) {
  const isFeedback = what === "feedback";
  const isReport = what === "report";
  const content = isReport ? contentAt(spot) : null;
  const kinds = what === "appeal" ? [] : kindsFor(chat, content); // wer in einer Rückmeldung eigene Daten meint, wechselt zu «data_request»
  const place = { what, spot, chat, first };
  const draft = draftFor(place);
  // Wer anderswo weiterschreibt, meint immer noch die Seite, auf der der Text begann
  const begunAt = draft?.from && draft.from.page !== pageHere().page ? draft.from : null;
  const from = () => begunAt ?? pageHere();
  const removed = new Set(draft?.removed); // wer eine Zeile entfernt hat, findet sie beim nächsten Öffnen nicht wieder darin
  let key = draft?.key ?? newId();
  // Bei einem Menschen wählt die Seite nichts vor. Sonst stünde schnell «Beleidigung» da, wo niemand sie meint
  let kind = isReport ? (content ? null : kinds[0].kind) : what;
  for (const wanted of [first, draft?.kind]) if (kinds.some((one) => one.kind === wanted)) kind = wanted;
  let rows = [];
  let loading = null; // solange die Zeilen zu dem laden, was gewählt ist

  // ---- Felder -------------------------------------------------------------------------------------------------------------------------------
  const body = el("textarea", { maxlength: LONGEST, "aria-required": "true" });
  body.value = draft?.body ?? text;
  const wish = el("input", { type: "checkbox", checked: draft?.wish ? "" : null });
  const wishRow = isFeedback
    ? el("label", { class: "p-check" }, wish, el("span", {}, t("rueckmeldung.antwort"), el("small", {}, t("rueckmeldung.antwort_satz"))))
    : null;
  const mail = el("input", { type: "email", autocomplete: "email", maxlength: 254 });
  mail.value = draft?.mail ?? "";
  const name = el("input", { autocomplete: "name", maxlength: 80 });
  name.value = draft?.name ?? "";
  const nameField = content ? field(t("senden.name"), name, { name: "reporter_name" }) : null;
  const why = el("p", { class: "p-hint" });
  const wantsReply = () => kind !== "feedback" || wish.checked;

  const choice = ({ kind: value, word = value, more = false }) =>
    el(
      "label",
      { class: "h-choice" },
      el("input", { type: "radio", name: "kind", value, checked: value === kind ? "" : null, onchange: () => change(value) }),
      el("span", {}, t(`melden.${word}`), more ? el("small", {}, t(`melden.${word}_satz`)) : null),
    );
  const hint = el("p", { class: "p-hint" });
  const bodyField = field(t({ report: "melden.text", feedback: "rueckmeldung.text", appeal: "einspruch.text" }[what]), body, { name: "body" });
  if (!isFeedback) bodyField.querySelector("label").after(hint);
  hint.id = `${body.id}-hint`;
  if (!isFeedback) body.setAttribute("aria-describedby", `${hint.id} ${body.getAttribute("aria-describedby")}`);

  const number = el(
    "div",
    { class: "hinweis", role: "alert", hidden: true },
    el("p", {}, t("senden.ahv")),
    el("button", { type: "button", class: "knopf-leise p-small", onclick: dropNumber }, t("senden.ahv_weg")),
  );
  // Wer seine Daten löschen möchte, schreibt oft eine Rückmeldung. Dort wartete der Wunsch vierzehn Tage statt einen
  const ownWords = el("p", {});
  const ownSwitch = el("button", {
    type: "button",
    class: "knopf-leise p-small",
    onclick: () => change(kind === "feedback" ? "data_request" : "feedback"),
  });
  const own = el("div", { class: "hinweis", role: "status" }, ownWords, ownSwitch);
  const hits = el("div", { class: "h-hits", hidden: true });
  const list = el("ul", { class: "h-attached" });
  const nothing = el("p", { class: "p-hint" });
  const mailBox = el(
    "details",
    { class: "h-mail" },
    el("summary", {}, t(content ? "senden.name_mail" : "senden.mail")),
    content ? why : null,
    nameField,
    field(t("senden.mail_feld"), mail, { hint: t("senden.mail_hinweis"), name: "reply_email" }),
  );
  const deadline = el("p", { class: "p-hint" });
  const send = el("button", { type: "submit", class: "knopf" }, t("senden.knopf"));
  const heading = el("h3", { class: "h-label", tabindex: -1 }, t("anhang.titel"));

  // ---- Was sich mit der Wahl ändert ---------------------------------------------------------------------------------------------------------
  const isShown = (row) => kind === "appeal" || !removed.has(row.id);
  function showRows() {
    clear(list).append(
      ...rows.filter(isShown).map((row) =>
        // Ohne Konto und ohne Stelle gäbe es keinen Einspruch
        attachmentRow(
          t,
          row,
          kind !== "appeal" &&
            (() => {
              removed.add(row.id);
              showAll();
              keep();
              heading.focus(); // die Zeile mit dem Knopf ist weg
              const back = () => {
                removed.delete(row.id);
                showAll();
                keep();
                heading.focus();
              };
              announce(t("anhang.entfernt", { was: row.name }), { label: t("anhang.wieder"), run: back });
            }),
        ),
      ),
    );
    if (loading) nothing.textContent = t("anhang.laedt");
    else
      nothing.textContent = [
        rows.some(isShown) ? "" : t("anhang.nichts"),
        t("anhang.mehr_nicht"),
        kind === "appeal" ? t("anhang.mit_konto") : t("anhang.ohne_konto"),
      ]
        .filter(Boolean)
        .join(" ");
  }
  const withAccount = () => rows.some((row) => row.id === "account" && isShown(row));
  function showAll() {
    showRows();
    mailBox.hidden = kind === "appeal" || !wantsReply() || withAccount();
    if (nameField) nameField.hidden = !ABOUT_CONTENT.has(kind);
    why.textContent = MAY_PAUSE.has(kind) ? t("senden.name_wozu") : "";
    showOwn();
    if (kind === null) deadline.textContent = "";
    else if (kind === "appeal") deadline.textContent = t("einspruch.frist");
    else if (kind === "feedback") deadline.textContent = t(wish.checked ? "senden.frist_zwei" : "senden.frist_keine");
    else if (ABOUT_CONTENT.has(kind))
      deadline.textContent = `${t(MAY_PAUSE.has(kind) ? "senden.frist_tag" : "senden.frist_werktage")} ${t("senden.von_wem")}`;
    else deadline.textContent = t(FAST.has(kind) ? "senden.frist_tag" : "senden.frist_woche");
    if (!isFeedback) hint.textContent = !kind ? "" : t(kind === "appeal" ? "einspruch.satz" : `melden.text_${kind}`);
  }
  function showOwn() {
    const isChosen = isFeedback && kind !== "feedback";
    own.hidden = !isChosen && !(isFeedback && isAboutOwnData(body.value));
    ownWords.textContent = t(isChosen ? "rueckmeldung.eigene_ja" : "rueckmeldung.eigene");
    ownSwitch.textContent = t(isChosen ? "rueckmeldung.eigene_zurueck" : "rueckmeldung.eigene_knopf");
    if (wishRow) wishRow.hidden = isChosen;
  }
  let latest = 0;
  async function choose(value) {
    kind = value;
    latest += 1;
    const mine = latest;
    loading = attachmentsFor(t, { kind, spot, shareToken, chat, from: from() });
    list.setAttribute("aria-busy", "true");
    showAll();
    const found = await loading;
    if (mine !== latest) return; // inzwischen ist etwas anderes gewählt
    rows = found;
    loading = null;
    list.removeAttribute("aria-busy");
    showAll();
  }
  const keep = () =>
    keepDraft({ ...place, from: from(), kind, key, wish: wish.checked, mail: mail.value, name: name.value, removed: [...removed], body: body.value });
  const change = (value) => {
    if (MAY_PAUSE.has(value)) mailBox.open = true; // hier bewirkt eine Adresse mehr als eine Antwort per Mail
    choose(value);
    keep();
  };
  const checkNumber = () => {
    number.hidden = !hasAhvNumber(body.value);
  };
  function dropNumber() {
    body.value = withoutAhvNumbers(body.value);
    checkNumber();
    keep();
    body.focus();
  }

  // ---- Passende Stellen, während jemand schreibt --------------------------------------------------------------------------------------------
  let timer = 0;
  async function suggest() {
    const typed = body.value;
    const found = SEARCHED.has(kind) && typed.trim().length >= ENOUGH ? await searchSite(typed, document.body.dataset.page ?? "", { count: 3 }) : [];
    if (typed !== body.value) return;
    hits.hidden = !found.length;
    clear(hits).append(
      ...(found.length
        ? [
            el("p", { class: "h-label" }, t("melden.passt")),
            el(
              "ul",
              {},
              found.map((hit) =>
                el("li", {}, el("a", { href: hit.link, target: "_blank", rel: "noopener" }, hit.title), ` ${t("melden.neues_fenster")}`),
              ),
            ),
          ]
        : []),
    );
  }

  body.addEventListener("input", () => {
    checkNumber();
    showOwn();
    keep();
    clearTimeout(timer);
    timer = setTimeout(suggest, PAUSE);
  });
  wish.addEventListener("change", () => {
    showAll();
    keep();
  });
  for (const input of [mail, name]) input.addEventListener("input", keep);

  // ---- Zusammensetzen und senden ------------------------------------------------------------------------------------------------------------
  const form = el(
    "form",
    { class: "h-form", novalidate: "" }, // die Prüfung des Browsers fände ein halbes Feld auch dort, wo es zugeklappt ist
    !isReport
      ? null
      : el(
          "fieldset",
          { class: "h-choices", dataset: { field: "kind" } },
          el("legend", { class: "h-label" }, t("melden.was")),
          kinds.map(choice),
          content
            ? el(
                "p",
                { class: "p-hint" },
                `${t("melden.meinung")} `,
                el("a", { href: "/regeln", target: "_blank", rel: "noopener" }, t("melden.regeln")),
              )
            : null,
          el("p", { class: "p-error", hidden: true }),
        ),
    bodyField,
    number,
    isFeedback ? own : null,
    hits,
    wishRow,
    mailBox,
    heading,
    list,
    nothing,
    deadline,
    el("div", { class: "p-buttons" }, send),
  );
  const refuse = (sentence, name = "body") => showError(form, new ApiError("invalid", { field: name }), t(sentence));

  onSubmit(form, async () => {
    if (kind === null) return refuse("melden.wahl", "kind");
    if (body.value.trim().length < 3) return refuse("senden.leer");
    if (hasAhvNumber(body.value)) return refuse("senden.ahv");
    if (!mailBox.hidden && mail.value.trim() && !ADDRESS.test(mail.value.trim())) {
      mailBox.open = true;
      return refuse("senden.mail_falsch", "reply_email");
    }
    if (loading) {
      // Gesendet wird nur, was jemand gesehen hat. Bis hier stand noch nicht alles da
      while (loading) await loading;
      return showError(form, new ApiError("outdated"), t("senden.zuerst_schauen"));
    }
    // Genau die Zeilen, die gerade dastehen
    const ticket = { client_key: key, kind, body: body.value.trim(), context: {}, wants_reply: wantsReply() };
    for (const row of rows.filter(isShown)) row.put(ticket);
    if (!mailBox.hidden && mail.value.trim()) ticket.reply_email = mail.value.trim();
    if (!mailBox.hidden && nameField && !nameField.hidden && name.value.trim()) ticket.reporter_name = name.value.trim();
    let answer;
    try {
      answer = await call("POST", "/tickets", ticket);
    } catch (error) {
      if (["reply_email", "reporter_name"].includes(error.field)) mailBox.open = true;
      if (kind === "appeal" && OF_APPEAL[error.code]) return showError(form, error, t(OF_APPEAL[error.code]));
      if (!OWN_SENTENCE[error.code]) throw error;
      send.textContent = t("senden.nochmals");
      return showError(form, error, t(OWN_SENTENCE[error.code]));
    }
    keepDraft({ ...place, body: "" });
    key = newId();
    const { with_account: account } = answer;
    onSent({
      ...answer,
      kind,
      wants_reply: ticket.wants_reply,
      mail: Boolean(ticket.reply_email),
      account,
      isSignedOut: ticket.with_account === true && !account,
    });
  });

  choose(kind);
  checkNumber();
  return form;
}

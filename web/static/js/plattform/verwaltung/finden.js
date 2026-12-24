// Eine Person oder eine Meldung finden. Zu einer Person steht da, was das Team wissen darf, und was es tun kann: sperren, abmelden, den Zugang
// zurücksetzen, die Bestätigung entziehen. Jedes verlangt einen Grund, den zweiten Faktor und steht im Protokoll.

import { call } from "../api.js";
import { announce, clear, el, field, fromStage, onSubmit, openDialog, patiently } from "../bausteine.js";
import { hasPage } from "../konten/teile.js";
import { formatDay } from "../zahlen.js";
import { sentenceFor } from "./fall-meldung.js";

const CODE = /^(?:meldung\s+)?([2-9A-HJKMNP-TV-Z]{6})$/i;

/** Was das Team mit einem Konto tun kann. shown: Nur dann hat der Knopf einen Sinn. isMailed: Der Grund steht wörtlich in der Mail an die Person. */
const ACTIONS = {
  block: { danger: true, isMailed: true, shown: ({ status }) => status === "active" },
  unblock: { isMailed: true, shown: ({ status }) => status === "blocked" },
  end_sessions: { isMailed: true, shown: ({ status }) => status === "active" },
  reset_factors: { danger: true, isMailed: true, shown: () => true },
  revoke: { danger: true, shown: ({ verification }) => fromStage(2) && verification?.status === "confirmed" },
};

export function finder({ t, member }, host) {
  const input = el("input", { type: "search", maxlength: 80, autocomplete: "off" });
  const form = el(
    "form",
    { class: "v-search", role: "search" },
    field(t("finden.feld"), input, { name: "query" }),
    el("button", { type: "submit", class: "knopf" }, t("finden.knopf")),
  );
  const result = el("div", {});
  host.append(el("h2", {}, t("teil.finden")), form, result);

  onSubmit(form, async () => {
    const wanted = input.value.trim();
    if (wanted.length < 2) return input.focus();
    const code = CODE.exec(wanted)?.[1].toUpperCase();
    // Sechs Zeichen können auch ein Name sein. Gibt es die Meldung nicht, sucht die Seite nach der Person
    const ticket =
      code && (await call("GET", `/admin/tickets/${code}`).catch((error) => (error.code === "not_found" ? null : Promise.reject(error))));
    if (ticket) {
      location.hash = `#eingang/${code}`;
      return;
    }
    await patiently(result, () => call("GET", `/admin/people?query=${encodeURIComponent(wanted)}`), showPeople, {
      empty: el("p", { class: "p-empty" }, t("finden.niemand")),
    });
  });
  const showPeople = ({ items }) =>
    items.length
      ? el(
          "ul",
          { class: "h-ways v-people" },
          items.map(({ id, name, status, verification }) =>
            el(
              "li",
              {},
              el(
                "a",
                { class: "h-way", href: `#finden/${encodeURIComponent(id)}` },
                el("strong", {}, name),
                el(
                  "span",
                  {},
                  status === "blocked" ? el("span", { class: "p-badge p-badge-urgent" }, t("finden.gesperrt")) : null,
                  el("small", {}, verification ?? ""),
                ),
              ),
            ),
          ),
        )
      : null;

  // ---- Eine Person --------------------------------------------------------------------------------------------------------------------------
  /** Fragt nach dem Grund und tut es. Verlangt der Server den zweiten Faktor, fragt api.js danach und sendet dann dasselbe. */
  function act(person, name) {
    const { danger = false, isMailed = false } = ACTIONS[name];
    const reason = el("textarea", { maxlength: 400 });
    const ask = el(
      "form",
      {},
      el("p", {}, t(`person.${name}_satz`)),
      field(t("person.grund"), reason, { hint: t(isMailed ? "person.grund_satz_mail" : "person.grund_satz"), name: "reason" }),
      el("div", { class: "p-buttons" }, el("button", { type: "submit", class: danger ? "p-danger" : "knopf" }, t(`person.${name}`))),
    );
    const dialog = openDialog(`${t(`person.${name}`)}: ${person.name}`, ask, { keep: true });
    const problem = (sentence) => {
      const place = ask.querySelector("[data-field=reason] .p-error");
      place.textContent = sentence;
      place.hidden = false;
      reason.focus();
    };
    onSubmit(ask, async () => {
      if (!reason.value.trim()) return problem(t("person.grund_fehlt"));
      try {
        await call("POST", `/admin/people/${encodeURIComponent(person.id)}`, { decision: name, reason: reason.value.trim() });
      } catch (error) {
        if (error.code !== "conflict") return problem(sentenceFor(t, error));
        announce(t("person.schon_so"));
        dialog.close();
        return showPerson(person.id);
      }
      dialog.close();
      announce(t("person.gemacht"));
      await showPerson(person.id);
    });
    reason.focus();
  }

  function personNodes(id, details) {
    const { name, handle, headline, status, verification, member_since: since } = details;
    const person = { id, name };
    const isMe = id === member.id;
    const facts = [
      [t("person.bestaetigt"), verification?.status === "confirmed" ? verification.public_label : t("person.nicht_bestaetigt")],
      headline && [t("person.taetigkeit"), headline],
      [t("person.seit"), formatDay(since)],
    ].filter(Boolean);
    const button = (action) =>
      el(
        "li",
        {},
        el(
          "button",
          { type: "button", class: ACTIONS[action].danger ? "p-danger" : "knopf-leise", onclick: () => act(person, action) },
          t(`person.${action}`),
        ),
        el("p", { class: "p-hint" }, t(`person.${action}_satz`)),
      );
    const heading = el("h3", { tabindex: -1 }, name);
    return el(
      "section",
      { class: "p-card v-person" },
      heading,
      status === "blocked" ? el("p", {}, el("span", { class: "p-badge p-badge-urgent" }, t("finden.gesperrt"))) : null,
      el(
        "dl",
        { class: "v-facts" },
        facts.map(([term, value]) => el("div", {}, el("dt", {}, term), el("dd", {}, value))),
      ),
      handle && hasPage("/person") ? el("p", {}, el("a", { href: `/person/${handle}` }, t("person.profil"))) : null,
      el("p", { class: "p-hint" }, t("person.privat")),
      isMe
        ? el("p", { class: "hinweis" }, t("person.sie"))
        : [
            el("p", { class: "hinweis" }, t(status === "blocked" ? "person.rat_gesperrt" : "person.rat")),
            el(
              "ul",
              { class: "v-acts" },
              Object.keys(ACTIONS)
                .filter((action) => ACTIONS[action].shown(details))
                .map(button),
            ),
          ],
    );
  }
  async function showPerson(id) {
    await patiently(
      result,
      () => call("GET", `/admin/people/${encodeURIComponent(id)}`),
      ({ details }) => personNodes(id, details),
    );
    result.querySelector("h3")?.focus({ preventScroll: true });
  }

  return (id) => {
    if (id) showPerson(id);
    else {
      clear(result);
      input.focus();
    }
  };
}

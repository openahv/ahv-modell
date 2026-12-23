// VORLÄUFIG (131): die kürzeste Fassung, die beim nachgestellten Server etwas bewirkt.

import { call } from "../api.js";
import { announce, clear, clearErrors, copyText, el, field, ready, showError } from "../bausteine.js";

/**
 * Formular «Einreichen»: Zusammenfassung, was neu ist, für wen man spricht, das ausdrückliche Ja und die Lizenz.
 * @param {HTMLElement} host
 * @param {object} item Dokument in der Form Document
 * @param {{ onDone?: (edition: object) => void }} [options]
 */
export async function showSubmit(host, item, { onDone = null } = {}) {
  const t = await ready();
  const summary = el("textarea", { maxlength: 400, required: true });
  summary.value = item.draft.summary ?? "";
  const yes = el("input", { type: "checkbox", required: true });
  const send = async (event) => {
    event.preventDefault();
    clearErrors(form);
    try {
      const edition = await call("POST", `/documents/${item.id}/editions`, {
        revision: item.revision,
        summary: summary.value,
        on_behalf: false,
        consent: { text_version: "2027-01" },
        license: "CC-BY-4.0",
      });
      announce(t(edition.state === "waiting" ? "einreichen.wartet" : "einreichen.sofort"));
      onDone?.(edition);
    } catch (error) {
      showError(form, error);
    }
  };
  const form = el(
    "form",
    { onsubmit: send },
    field(t("einreichen.zusammenfassung"), summary, { name: "summary" }),
    el("label", { class: "p-check" }, yes, el("span", {}, t("einreichen.ja"))),
    el("div", { class: "p-buttons" }, el("button", { type: "submit", class: "knopf" }, t("einreichen.knopf"))),
  );
  clear(host).append(form);
}

/** «Wer kann das lesen?» mit dem geheimen Link: ein, aus, neuer Link. */
export async function showShare(host, item) {
  const t = await ready();
  let token = item.share_token;
  const change = async (body) => {
    try {
      token = (await call("PUT", `/documents/${item.id}/share`, body)).share_token;
      draw();
    } catch (error) {
      showError(host, error);
    }
  };
  const draw = () => {
    const address = token ? `${location.origin}/vorschlag#entwurf=${token}` : null;
    clear(host).append(
      el("p", {}, t(token ? "teilen.mit_link" : "teilen.nur_ich")),
      el(
        "div",
        { class: "p-buttons" },
        address ? el("button", { type: "button", class: "knopf", onclick: () => copyText(address) }, t("teilen.kopieren")) : null,
        el("button", { type: "button", class: "knopf-leise", onclick: () => change({ on: !token }) }, t(token ? "teilen.aus" : "teilen.ein")),
      ),
    );
  };
  draw();
}

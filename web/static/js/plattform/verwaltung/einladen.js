// Fachpersonen an ihre öffentliche Adresse einladen, offene Einladungen sehen und zurücknehmen.

import { ApiError, call } from "../api.js";
import { announce, askYesNo, el, errorText, field, onSubmit, patiently, showError } from "../bausteine.js";
import { textsOf } from "../texte.js";
import { formatDay } from "../zahlen.js";

/** Ein Teil der Verwaltung, siehe seite.js. */
export function invite({ t }, host) {
  const list = el("div", {});
  const body = el("div", {});
  const title = el("h2", {}, t("teil.einladen"));
  host.append(title, body);

  const draw = async () => {
    const tp = await textsOf("verwaltung-personen");
    const load = () =>
      patiently(
        list,
        () => call("GET", "/admin/invitations"),
        ({ items }) => rows(tp, load, items),
      );

    const email = el("input", { type: "email", maxlength: 254, autocomplete: "off" });
    const organisation = el("input", { maxlength: 120, autocomplete: "off" });
    const form = el(
      "form",
      { class: "v-form", novalidate: "" },
      field(tp("einladen.mail"), email, { name: "email" }),
      field(tp("einladen.organisation"), organisation, { name: "organisation" }),
      el("div", { class: "p-buttons" }, el("button", { type: "submit", class: "knopf" }, tp("einladen.knopf"))),
    );
    onSubmit(form, async () => {
      const wanted = { email: email.value.trim(), organisation: organisation.value.trim() };
      const refuse = (name, sentence) => showError(form, new ApiError("invalid", { field: name }), sentence);
      if (!wanted.email) return refuse("email", tp("einladen.mail_fehlt"));
      if (wanted.organisation.length < 2) return refuse("organisation", tp("einladen.organisation_fehlt"));
      try {
        await call("POST", "/admin/invitations", wanted);
      } catch (error) {
        if (error.code === "invalid" && error.field === "email") return refuse("email", tp("einladen.privat"));
        if (error.code === "conflict") {
          refuse("email", tp("einladen.schon"));
          return load();
        }
        if (error.code === "too_many") return showError(form, error, tp("einladen.zu_viele"));
        throw error;
      }
      form.reset();
      announce(tp("einladen.gemacht"));
      await load();
    });

    body.append(el("p", {}, tp("einladen.satz")), form, el("h3", { tabindex: -1 }, tp("einladen.liste")), list);
    await load();
  };

  async function cancel(tp, load, entry, who) {
    const sure = await askYesNo(tp("einladen.zurueck_frage"), tp("einladen.zurueck_satz", { wem: who }), {
      yes: tp("einladen.zurueck"),
      danger: true,
    });
    if (!sure) return;
    try {
      await call("DELETE", `/admin/invitations/${encodeURIComponent(entry.id)}`);
      announce(tp("einladen.zurueckgenommen"));
    } catch (error) {
      announce(error.code === "not_found" ? tp("einladen.weg") : errorText(error));
    }
    await load();
    // Der Knopf ist weg, der Fokus bleibt bei der Liste
    body.querySelector("h3")?.focus({ preventScroll: true });
  }

  function rows(tp, load, items) {
    if (!items.length) return el("p", { class: "p-empty" }, tp("einladen.keine"));
    const columns = ["organisation", "mail_spalte", "stand"].map((name) => el("th", { scope: "col" }, tp(`einladen.${name}`)));
    return el(
      "table",
      { class: "v-table v-stack" },
      el("thead", {}, el("tr", {}, columns, el("td", {}))),
      el(
        "tbody",
        {},
        items.map((entry) => {
          const { organisation, email, expires_at: until, used_at: used } = entry;
          // Die Adresse steht nur bei offenen Einladungen. Fehlt sie und ist nichts eingelöst, ist die Einladung abgelaufen
          const isOpen = !used && email !== null;
          const state = used
            ? tp("einladen.eingeloest", { tag: formatDay(used) })
            : isOpen
              ? tp("einladen.offen", { tag: formatDay(until) })
              : tp("einladen.abgelaufen");
          const back = () =>
            el(
              "button",
              {
                type: "button",
                class: "knopf-leise p-small",
                "aria-label": tp("einladen.zurueck_zu", { wem: email }),
                onclick: () => cancel(tp, load, entry, email),
              },
              tp("einladen.zurueck"),
            );
          return el("tr", {}, el("td", {}, organisation), el("td", {}, email), el("td", {}, state), el("td", {}, isOpen ? back() : null));
        }),
      ),
    );
  }

  draw();
  return () => {};
}

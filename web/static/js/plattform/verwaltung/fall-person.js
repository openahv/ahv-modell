// Ein Fall zu einer Person: bestätigen mit der Prüfkarte, neue Angaben übernehmen, neuen Text im Profil lesen.

import { ApiError, call } from "../api.js";
import { announce, clear, el, field, onSubmit, patiently, showError } from "../bausteine.js";
import { interestInWords } from "../konten/interessen.js";
import { textsOf } from "../texte.js";
import { formatDay } from "../zahlen.js";
import { checkList } from "./pruefliste.js";
import { ruleForm } from "./regelwahl.js";
import { dueInWords } from "./zeit.js";

const FIELDS = ["display_name", "headline", "speaks_for"];
const AUDIENCES = ["staff", "students", "alumni", "mixed"];
const isHttps = (text) => URL.canParse(text) && new URL(text).protocol === "https:";

/**
 * @param {object} page wie in seite.js
 * @param {HTMLElement} host
 * @param {"verification" | "profile" | "text_check"} kind
 * @param {string} id Kennung der Person
 * @param {{ now: () => Date, quiet: boolean, finished: (said: string) => void, signal: AbortSignal }} more
 */
export async function showPersonCase(page, host, kind, id, { now, quiet, finished, signal }) {
  const [say, konten] = await Promise.all([textsOf("verwaltung-personen"), textsOf("konten")]);
  if (signal.aborted) return;
  const { t, member } = page;
  const path = `/admin/${kind === "verification" ? "verifications" : "people"}/${encodeURIComponent(id)}`;
  const isMine = id === member.id;
  // Ein eigener Platz: Ist inzwischen ein anderer Fall offen, zeichnet eine späte Antwort nur noch hier hinein, und niemand sieht es
  const box = el("div", {});
  clear(host).append(box);

  const load = () =>
    call("GET", path).catch((error) => {
      if (error.code === "not_found") return null;
      throw error;
    });

  const back = () => el("p", { class: "v-back" }, el("a", { href: "#eingang" }, t("eingang.zurueck")));
  const fact = (term, ...value) => el("div", {}, el("dt", {}, term), el("dd", {}, ...value));
  const refuse = (form, name, sentence) => showError(form, new ApiError("invalid", { field: name }), sentence);
  const button = (label, run, look = "knopf-leise") => el("button", { type: "button", class: look, onclick: run }, label);

  /**
   * Sendet einen Entscheid. War jemand schneller oder hat die Person etwas geändert, lädt der Fall neu. Was geschrieben war, bleibt stehen.
   * @param {() => object} keep was jetzt im Formular steht
   */
  async function send(body, said, keep) {
    try {
      await call("POST", path, body);
    } catch (error) {
      if (!(error instanceof ApiError) || !["conflict", "not_found"].includes(error.code)) throw error;
      const draft = keep();
      const found = await load();
      if (signal.aborted) return;
      clear(box).append(render(found, draft, true));
      box.querySelector("[role=alert]")?.focus();
      return;
    }
    // Ist schon ein anderer Fall offen, soll niemand von dort weggeschoben werden
    if (signal.aborted) return announce(said);
    finished(said);
  }

  /** Ablehnen mit einem Satz an die Person. */
  function rejectStep(area, restore, { intro, text = "", run }) {
    const reason = el("textarea", { maxlength: 1000, rows: 4 });
    reason.value = text;
    const form = el(
      "form",
      { class: "v-form", novalidate: "", dataset: { step: "reject" } },
      el("p", {}, intro),
      field(t("regel.satz"), reason, { hint: say("pruefen.satz_hinweis"), name: "reason" }),
      el(
        "div",
        { class: "p-buttons" },
        el("button", { type: "submit", class: "p-danger" }, say("pruefen.ablehnen")),
        button(t("fall.abbrechen"), restore),
      ),
    );
    onSubmit(form, async () => {
      if (!reason.value.trim()) return refuse(form, "reason", t("regel.satz_fehlt"));
      await run(reason.value.trim(), form);
    });
    clear(area).append(form);
    return reason;
  }

  // ---- Person bestätigen ----------------------------------------------------------------------------------------------------------------------
  function verification({ details }, draft) {
    const { proofs } = details;
    const cards = proofs.map((proof, index) => {
      const way = proof.method === "back_link" ? proof.place : proof.method === "org_email" && proof.invited ? "einladung" : proof.method;
      const chosen = draft?.choices?.[proof.id] ?? "";
      const choice = (value) =>
        el(
          "label",
          { class: "p-check" },
          el("input", { type: "radio", name: `proof-${proof.id}`, value, checked: value === chosen ? "" : null }),
          el("span", {}, say(value ? `nachweis.${value}` : "nachweis.nicht")),
        );
      return el(
        "fieldset",
        { class: "p-card" },
        el("legend", { class: "h-label" }, say("nachweis.titel", { nummer: index + 1, weg: say(`nachweis.${way}`) })),
        el(
          "dl",
          { class: "v-facts" },
          proof.address ? fact(say("nachweis.adresse"), proof.address) : null,
          proof.url
            ? fact(
                say("nachweis.link"),
                isHttps(proof.url) ? el("a", { href: proof.url, rel: "noopener noreferrer", target: "_blank" }, proof.url) : proof.url,
              )
            : null,
          proof.domain ? fact(say("nachweis.domain"), proof.domain) : null,
          proof.organisation ? fact(say("nachweis.organisation"), proof.organisation.name) : null,
        ),
        checkList(t, proof.checks),
        isMine
          ? null
          : el(
              "div",
              { class: "h-choices", role: "radiogroup", "aria-label": say("nachweis.zaehlt") },
              el("p", { class: "h-label" }, say("nachweis.zaehlt")),
              choice(""),
              choice("weak"),
              proof.can_be_strong ? choice("strong") : el("p", { class: "p-hint" }, say("nachweis.nie_stark")),
            ),
      );
    });
    // Die Prüfungen der Belege stehen in der Liste des Falls nochmals. Oben bleibt nur, was für die ganze Person gilt
    return { cards, own: new Set(proofs.flatMap((proof) => proof.checks.map((one) => JSON.stringify(one)))) };
  }

  function confirmForm(details, cards, draft) {
    const { proofs, seen, name } = details;
    const orgName = el("input", { maxlength: 120, value: draft?.organisation?.name ?? "" });
    const audience = el(
      "select",
      {},
      el("option", { value: "" }, say("org.kreis_waehlen")),
      AUDIENCES.map((one) => el("option", { value: one }, say(`org.${one}`))),
    );
    audience.value = draft?.organisation?.audience ?? "";
    const staffPage = el("input", { type: "url", maxlength: 300, value: draft?.organisation?.staff_page ?? "" });
    const legend = el("legend", { class: "h-label" });
    const organisation = el(
      "fieldset",
      { class: "p-card", hidden: true, dataset: { field: "organisation" } },
      legend,
      el("p", { class: "p-error", hidden: true }),
      el("p", { class: "p-hint" }, say("org.satz")),
      field(say("org.name"), orgName, { name: "organisation.name" }),
      field(say("org.kreis"), audience, { name: "organisation.audience" }),
      field(say("org.seite"), staffPage, { hint: say("org.seite_hinweis"), name: "organisation.staff_page" }),
    );
    const tooMany = el("p", { class: "hinweis", role: "status", hidden: true }, say("org.zwei"));
    const actions = el("div", { class: "p-buttons" });
    const step = el("div", {});
    const form = el(
      "form",
      { class: "v-form", novalidate: "" },
      el("div", { dataset: { field: "proofs" } }, el("p", { class: "p-error", hidden: true }), cards),
      el("p", {}, say("nachweis.regel")),
      tooMany,
      organisation,
      actions,
    );

    const chosen = () => {
      const given = new Map([...form.querySelectorAll("[type=radio]")].filter((input) => input.checked).map(({ name, value }) => [name, value]));
      return proofs.map((proof) => ({ proof, strength: given.get(`proof-${proof.id}`) ?? "" })).filter(({ strength }) => strength);
    };
    /** Wie der Server: Ein Postfach und eine starke Seite der Organisation brauchen eine Organisation dahinter. */
    const behind = () =>
      chosen().filter(
        ({ proof, strength }) =>
          proof.domain && (proof.method === "org_email" || (proof.method === "back_link" && proof.place === "org_page" && strength === "strong")),
      );
    const lacksPage = ({ proof, strength }) =>
      proof.method === "org_email" && strength === "strong" && !proof.invited && !proof.organisation?.staff_page;
    const asked = () => behind().filter((one) => !one.proof.organisation || lacksPage(one));
    // Eine Seite zählt wie auf dem Server für die ganze Organisation: «www.stelle.beispiel.ch» gehört zu «beispiel.ch»
    const domainOf = ({ proof }) => (proof.method === "back_link" ? proof.domain.split(".").slice(-2).join(".") : proof.domain);
    const areTwo = (open) => new Set(open.map(domainOf)).size > 1;
    function arrange() {
      const open = asked();
      tooMany.hidden = !areTwo(open);
      organisation.hidden = !open.length || areTwo(open);
      if (organisation.hidden) return;
      legend.textContent = say("org.titel", { domains: [...new Set(open.map(({ proof }) => proof.domain))].join(", ") });
      const known = open.find(({ proof }) => proof.organisation)?.proof.organisation;
      if (known) {
        orgName.value ||= known.name;
        audience.value ||= known.audience;
      }
    }
    form.addEventListener("change", arrange);

    const keep = (more = {}) => ({
      choices: Object.fromEntries(chosen().map(({ proof, strength }) => [proof.id, strength])),
      organisation: { name: orgName.value, audience: audience.value, staff_page: staffPage.value },
      ...more,
    });
    function buttons(hasFocus = false) {
      clear(step);
      clear(actions).append(
        el("button", { type: "submit", class: "knopf" }, say("pruefen.bestaetigen")),
        button(say("pruefen.ablehnen"), () => reject().focus()),
      );
      if (hasFocus) actions.querySelector("button[type=button]").focus();
    }
    function reject(text) {
      clear(actions);
      return rejectStep(step, () => buttons(true), {
        intro: say("pruefen.ablehnen_satz"),
        text,
        run: (reason) => send({ decision: "reject", reason, seen }, say("pruefen.abgelehnt", { name }), () => keep({ reason, step: "reject" })),
      });
    }
    onSubmit(form, async () => {
      const picked = chosen();
      // Ob zwei schwache aus verschiedenen Quellen stammen, weiss der Server
      if (!picked.some(({ strength }) => strength === "strong") && picked.length < 2) return refuse(form, "proofs", say("nachweis.zu_wenig"));
      const body = { decision: "confirm", proofs: picked.map(({ proof, strength }) => ({ id: proof.id, strength })), seen };
      const open = asked();
      if (areTwo(open)) return refuse(form, "proofs", say("org.zwei"));
      if (open.length) {
        arrange();
        if (!orgName.value.trim()) return refuse(form, "organisation.name", say("org.name_fehlt"));
        if (!audience.value) return refuse(form, "organisation.audience", say("org.kreis_fehlt"));
        const page = staffPage.value.trim();
        if (!page && open.some(lacksPage)) return refuse(form, "organisation.staff_page", say("org.seite_fehlt"));
        if (page && !isHttps(page)) return refuse(form, "organisation.staff_page", say("org.seite_falsch"));
        body.organisation = { name: orgName.value.trim(), audience: audience.value, ...(page ? { staff_page: page } : {}) };
      }
      try {
        await send(body, say("pruefen.bestaetigt", { name }), keep);
      } catch (error) {
        if (error.field === "proofs") return showError(form, error, say("nachweis.zu_wenig"));
        if (error.field === "organisation.staff_page") {
          organisation.hidden = false;
          return showError(form, error, say(staffPage.value.trim() ? "org.seite_falsch" : "org.seite_fehlt"));
        }
        if (error.field === "organisation") organisation.hidden = false;
        throw error;
      }
    });

    arrange();
    buttons();
    if (draft?.step === "reject") reject(draft.reason);
    return [form, step];
  }

  // ---- Neue Angaben ---------------------------------------------------------------------------------------------------------------------------
  function changes({ details }, draft) {
    const { pending, seen, name } = details;
    const waiting = FIELDS.filter((one) => pending && one in pending);
    if (!waiting.length) return el("p", {}, say("angaben.keine"));
    const before = { display_name: name, headline: details.headline, speaks_for: details.speaks_for };
    const values = (one) =>
      el("dl", { class: "v-facts" }, fact(say("angaben.bisher"), before[one] || say("wechsel.nichts")), fact(say("angaben.neu"), pending[one]));
    if (isMine) return waiting.map((one) => el("section", { class: "p-card" }, el("h3", {}, say(`angaben.${one}`)), values(one)));

    const boxes = waiting.map((one) => el("input", { type: "checkbox", value: one, checked: draft?.unchecked?.includes(one) ? null : "" }));
    const why = el("textarea", { maxlength: 1000, rows: 3 });
    why.value = draft?.why ?? "";
    const actions = el("div", { class: "p-buttons" });
    const step = el("div", {});
    const form = el(
      "form",
      { class: "v-form", novalidate: "" },
      el("p", {}, say("angaben.haken")),
      el(
        "div",
        { dataset: { field: "fields" } },
        el("p", { class: "p-error", hidden: true }),
        waiting.map((one, index) =>
          el("div", { class: "p-card" }, el("label", { class: "p-check" }, boxes[index], el("span", {}, say(`angaben.${one}`))), values(one)),
        ),
      ),
      waiting.includes("speaks_for") ? field(say("angaben.grund"), why, { hint: say("angaben.grund_hinweis"), name: "reason" }) : null,
      actions,
    );

    const picked = () => boxes.filter((input) => input.checked).map((input) => input.value);
    const keep = (more = {}) => ({
      unchecked: boxes.filter((input) => !input.checked).map((input) => input.value),
      why: why.value,
      ...more,
    });
    function buttons(hasFocus = false) {
      clear(step);
      clear(actions).append(
        el("button", { type: "submit", class: "knopf" }, say("angaben.uebernehmen")),
        button(say("angaben.ablehnen"), () => {
          // Ohne Haken nähme der Server alle
          if (!picked().length) return refuse(form, "fields", say("angaben.waehlen"));
          reject().focus();
        }),
      );
      if (hasFocus) actions.querySelector("button[type=button]").focus();
    }
    function reject(text) {
      clear(actions);
      return rejectStep(step, () => buttons(true), {
        intro: say("angaben.ablehnen_satz"),
        text,
        run: async (reason, own) => {
          const fields = picked();
          if (!fields.length) return showError(own, new ApiError("invalid"), say("angaben.waehlen"));
          await send({ decision: "reject", fields, reason, seen }, say("angaben.abgelehnt", { name }), () => keep({ reason, step: "reject" }));
        },
      });
    }
    onSubmit(form, async () => {
      const fields = picked();
      if (!fields.length) return refuse(form, "fields", say("angaben.waehlen"));
      const reason = fields.includes("speaks_for") ? why.value.trim() : "";
      if (fields.includes("speaks_for") && !reason) return refuse(form, "reason", say("angaben.grund_fehlt"));
      try {
        await send({ decision: "approve", fields, ...(reason ? { reason } : {}), seen }, say("angaben.uebernommen", { name }), keep);
      } catch (error) {
        if (error.code !== "not_verified") throw error;
        showError(form, error, say("angaben.nicht_bestaetigt"));
      }
    });

    buttons();
    if (draft?.step === "reject") reject(draft.reason);
    return [form, step];
  }

  // ---- Neuer Text -----------------------------------------------------------------------------------------------------------------------------
  function newText({ details }, draft) {
    const { text, seen, name, hidden } = details;
    const area = el("div", {});
    const interests = (list) =>
      list === null
        ? say("text.offen")
        : list.length
          ? el(
              "ul",
              {},
              list.map((one) => el("li", {}, interestInWords(konten, one))),
            )
          : say("text.keine_interessen");
    const content = text
      ? el(
          "div",
          {},
          el("h3", {}, say("text.ueber")),
          el("p", { class: "v-words" }, text.about || say("wechsel.nichts")),
          el(
            "dl",
            { class: "v-facts" },
            fact(
              say("text.webseite"),
              text.website
                ? isHttps(text.website)
                  ? el("a", { href: text.website, rel: "noopener noreferrer", target: "_blank" }, text.website)
                  : text.website
                : say("wechsel.nichts"),
            ),
            fact(say("text.interessen"), interests(text.interests)),
          ),
        )
      : el("p", {}, say("text.schon_gelesen"));

    async function hide(chosen = {}) {
      const form = await ruleForm(t, {
        intro: say("text.verbergen_satz"),
        button: say("text.verbergen"),
        preset: chosen.rule ?? null,
        cancel: () => buttons(true),
        run: ({ rule, reason }) =>
          send({ decision: "hide", rule, reason }, say("text.verborgen_fertig", { name }), () => ({ step: "hide", rule, reason })),
      });
      form.querySelector("textarea").value = chosen.reason ?? "";
      clear(area).append(el("h3", {}, say("text.verbergen")), form);
      return form;
    }
    function buttons(hasFocus = false) {
      const actions = el("div", { class: "p-buttons" });
      const form = el("form", { class: "v-form", novalidate: "" }, actions);
      if (text) {
        actions.append(el("button", { type: "submit", class: "knopf" }, say("text.in_ordnung")));
        onSubmit(form, () => send({ decision: "text_ok", seen }, say("text.gelesen", { name }), () => ({})));
      }
      if (hidden) actions.before(el("p", { class: "hinweis" }, say("text.verborgen")));
      else actions.append(button(say("text.verbergen"), async () => (await hide()).querySelector("input").focus()));
      clear(area).append(form);
      if (hasFocus) actions.querySelector("button")?.focus();
    }

    if (isMine) return content;
    if (draft?.step === "hide" && !hidden) hide(draft);
    else buttons();
    return [content, area];
  }

  // ---- Der Fall -------------------------------------------------------------------------------------------------------------------------------
  /** @param {object | null} draft was vor dem Neuladen geschrieben war */
  function render(found, draft = null, isChanged = false) {
    const written = draft?.reason || draft?.why;
    const kept = () => (written ? [el("p", {}, say("wechsel.ihr_text")), el("p", { class: "v-words" }, written)] : null);
    if (!found) return el("div", { class: "v-case-file" }, back(), el("p", { role: "alert", tabindex: -1 }, say("wechsel.weg")), kept());
    const { details, due_at: due, urgency, checks } = found;
    const parts = kind === "verification" ? verification(found, draft) : null;
    let body;
    if (kind === "verification") body = [isMine ? parts.cards : confirmForm(details, parts.cards, draft)];
    else body = [kind === "profile" ? changes(found, draft) : newText(found, draft)];
    const shared = parts ? checks.filter((one) => !parts.own.has(JSON.stringify(one))) : checks;
    // Gibt es das Formular nicht mehr, in dem der Text stand, steht er trotzdem noch da
    const isGone = (kind === "profile" && !Object.keys(details.pending ?? {}).length) || (draft?.step === "hide" && details.hidden);
    return el(
      "div",
      { class: "v-case-file" },
      back(),
      el(
        "header",
        { class: "v-case-head" },
        // getPersonCase nennt nur die Frist der neuen Angaben, nicht die des Textes
        kind === "text_check" ? null : el("p", {}, el("span", { class: "p-badge p-badge-federal" }, dueInWords(t, { due_at: due, urgency }, now()))),
        el("h2", { tabindex: -1 }, details.name),
        el("p", { class: "p-hint" }, t(`art.${kind}`)),
      ),
      isChanged ? el("p", { class: "hinweis", role: "alert", tabindex: -1 }, say("wechsel.geaendert")) : null,
      el(
        "dl",
        { class: "v-facts" },
        details.headline ? fact(t("person.taetigkeit"), details.headline, " ", el("span", { class: "p-hint" }, t("fassung.eigene_angabe"))) : null,
        fact(t("person.seit"), formatDay(details.member_since)),
      ),
      shared.length ? checkList(t, shared) : null,
      body,
      isGone ? kept() : null,
      isMine ? el("p", { class: "hinweis" }, t("person.sie")) : null,
    );
  }

  await patiently(box, load, (found) => render(found));
  if (!quiet && !signal.aborted) box.querySelector("h2")?.focus({ preventScroll: true });
}

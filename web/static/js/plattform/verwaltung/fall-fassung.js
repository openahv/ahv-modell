// Ein Fall aus einer Fassung: ein Vorschlag, eine Grafik oder ein Vortrag. Oben steht, wer ihn eingereicht hat, darunter der Inhalt mit dem Nachrechnen von 131,
// ganz unten, was das Team ausser Freigeben noch tun kann. Auch Erschienenes, Abgelehntes und Verborgenes lässt sich so ansehen.

import { ApiError, call } from "../api.js";
import { announce, clear, el, field, patiently } from "../bausteine.js";
import { interestInWords } from "../konten/interessen.js";
import { textsOf } from "../texte.js";
import { showApproval } from "../vorschlaege/freigabe.js";
import { formOf } from "./antworten.js";
import { sentenceFor } from "./fall-meldung.js";
import { checkList } from "./pruefliste.js";
import { ruleForm } from "./regelwahl.js";
import { dueInWords } from "./zeit.js";

const KIND = { proposal: "vorschlag", chart: "grafik", deck: "folien" };
const PAGES = { proposal: "/vorschlag", chart: "/grafik", deck: "/folien" };

/** Die Stile der Werkstatt laden erst, wenn eine Grafik oder ein Vortrag offen ist. */
function loadStyles() {
  for (const name of ["arbeitsplatz", "grafiken", "werkstatt"]) {
    const href = `${document.body.dataset.root ?? ""}css/plattform/${name}.css`;
    if (!document.head.querySelector(`link[href="${href}"]`)) document.head.append(el("link", { rel: "stylesheet", href }));
  }
}
async function showWork(host, { ref, details }) {
  loadStyles();
  const [{ showView }, { wordsFor }] = await Promise.all([import("../grafiken/veroeffentlicht.js"), import("../grafiken/werkbank.js")]);
  const [code] = ref.split("/");
  const view = { ...details, code, edition: details.number, newest: null, published_at: null };
  await showView(host, view, { t: await wordsFor(details.kind), address: new URL(`${PAGES[details.kind]}/${code}`, location.href).href });
}

/**
 * Öffnet eine Fassung.
 * @param {object} page wie in seite.js
 * @param {HTMLElement} host
 * @param {string} ref «K7M2QX/2»
 * @param {{ now: () => Date, quiet: boolean, waits: () => boolean, finished: (said: string) => void, signal: AbortSignal }} more
 *   waits: Liegt sie im Eingang? signal: Ein anderer Fall ist offen, das Nachrechnen hört auf
 */
export async function showEdition(page, host, ref, { now, quiet, waits, finished, signal }) {
  const { t, member } = page;
  const path = `/admin/editions/${ref}`;
  const konten = await textsOf("konten");
  const [code, number] = ref.split("/");
  const heading = el("h2", { tabindex: -1 });
  const load = () =>
    call("GET", path).catch((error) => {
      if (error.code === "not_found") return null;
      throw error;
    });

  const fact = (term, ...value) => el("div", {}, el("dt", {}, term), el("dd", {}, ...value));
  function authorNodes({ author, author_id: id, interests }) {
    return el(
      "dl",
      { class: "v-facts" },
      fact(t("fassung.von"), el("a", { href: `#finden/${encodeURIComponent(id)}` }, author.name)),
      author.headline ? fact(t("person.taetigkeit"), author.headline, " ", el("span", { class: "p-hint" }, t("fassung.eigene_angabe"))) : null,
      fact(t("fassung.spricht"), author.speaks_for || t("fassung.eigener_name")),
      fact(t("person.bestaetigt"), author.verification || t("person.nicht_bestaetigt")),
      fact(
        t("fassung.interessen"),
        interests?.length
          ? el(
              "ul",
              {},
              interests.map((one) => el("li", {}, interestInWords(konten, one))),
            )
          : t("fassung.keine_interessen"),
      ),
    );
  }

  await patiently(host, load, (found) => {
    if (!found) return [el("p", { class: "v-back" }, el("a", { href: "#eingang" }, t("eingang.zurueck"))), el("p", {}, t("fassung.weg"))];
    const { details, due_at: due, urgency, checks } = found;
    const isMine = details.author_id === member.id;
    const isWaiting = details.state === "waiting";
    const work = el("div", {});
    const view = el("div", {});
    const actions = el("div", { class: "v-actions" });
    heading.textContent = t("fassung.titel", { was: t(`fassung.${KIND[details.kind]}`), titel: details.title });

    // Ist beim Eintreffen der Antwort schon ein anderer Fall offen, schiebt niemand die Person von dort weg
    const end = (said) => (signal.aborted ? announce : finished)(t(said, { titel: details.title }));
    const decide = async (decision, said) => {
      await call("POST", path, decision);
      end(said);
    };
    const step = async (decision, name) => {
      const back = () => buttons(true);
      const form = await ruleForm(t, {
        intro: t(`fassung.${name}_satz`),
        button: t(`fassung.${name}`),
        run: (chosen) => decide({ decision, ...chosen }, `fassung.${name}_fertig`),
        cancel: back,
        conflict: t("fassung.schon"),
      });
      clear(actions).append(el("h3", {}, t(`fassung.${name}`)), form);
      actions.classList.add("v-step");
      form.querySelector("input").focus();
    };
    /** Die Stellungnahme einer betroffenen Person oder Stelle. Sie steht unter dem Vorschlag, auch unter jeder neuen Fassung. Ein leerer Text nimmt sie weg. */
    async function statementStep() {
      const given = (await call("GET", `/public/documents/${code}`)).statement;
      const text = el("textarea", { maxlength: 600, rows: 5 });
      const by = el("input", { maxlength: 120, autocomplete: "off" });
      text.value = given?.text ?? "";
      by.value = given?.by ?? "";
      const form = formOf(t, {
        content: [
          el("p", {}, t("stellungnahme.satz")),
          field(t("stellungnahme.text"), text, { hint: given ? t("stellungnahme.weg") : null, name: "statement.text" }),
          field(t("stellungnahme.von"), by, { hint: t("stellungnahme.von_hinweis"), name: "statement.by" }),
        ],
        submit: el("button", { type: "submit", class: "knopf" }, t("stellungnahme.knopf")),
        cancel: () => buttons(true),
        async run() {
          const statement = { text: text.value.trim(), by: by.value.trim() };
          const refuse = (name, sentence) => Object.assign(new ApiError("invalid", { field: name }), { sentence: t(sentence) });
          if (!statement.text && !given) throw refuse("statement.text", "stellungnahme.fehlt");
          if (statement.text && !statement.by) throw refuse("statement.by", "stellungnahme.von_fehlt");
          await decide({ decision: "statement", statement }, statement.text ? "stellungnahme.fertig" : "stellungnahme.entfernt");
        },
      });
      clear(actions).append(el("h3", {}, t("stellungnahme.titel")), form);
      actions.classList.add("v-step");
      text.focus();
    }
    const showAgain = async ({ target }) => {
      target.disabled = true;
      try {
        await decide({ decision: "show" }, "fassung.zeigen_fertig");
      } catch (error) {
        announce(error.code === "conflict" ? t("fassung.schon") : sentenceFor(t, error));
        target.disabled = false;
      }
    };
    function buttons(hasFocus = false) {
      actions.classList.remove("v-step");
      const button = (label, run, look = "knopf-leise") => el("button", { type: "button", class: look, onclick: run }, label);
      clear(actions).append(
        el(
          "div",
          { class: "p-buttons" },
          ...[
            isMine ? el("p", { class: "hinweis" }, t("fall.eigener")) : null,
            !isMine && isWaiting ? button(t("fassung.ablehnen"), () => step("reject", "ablehnen")) : null,
            !isMine && details.state === "public" ? button(t("fassung.verbergen"), () => step("hide", "verbergen")) : null,
            !isMine && details.state === "public" ? button(t("stellungnahme.titel"), statementStep) : null,
            !isMine && details.state === "hidden" ? button(t("fassung.zeigen"), showAgain, "knopf") : null,
          ].filter(Boolean),
        ),
      );
      if (hasFocus) actions.querySelector("button")?.focus();
    }
    buttons();

    queueMicrotask(async () => {
      if (details.kind !== "proposal")
        await showWork(work, found).catch(() => work.append(el("p", { class: "p-form-error" }, t("fassung.nicht_gezeigt"))));
      if (signal.aborted) return;
      const { stop } = await showApproval(view, found, { onDone: () => end("fassung.fertig") });
      if (signal.aborted) return stop();
      signal.addEventListener("abort", stop, { once: true });
      // Der Knopf zum Freigeben oder Abhaken steht nur da, solange die Fassung wirklich wartet
      if (isMine || !waits()) view.querySelector(".v-computed")?.remove();
    });

    return el(
      "div",
      { class: "v-case-file" },
      el("p", { class: "v-back" }, el("a", { href: "#eingang" }, t("eingang.zurueck"))),
      el(
        "header",
        { class: "v-case-head" },
        el(
          "p",
          {},
          waits()
            ? el("span", { class: "p-badge p-badge-federal" }, dueInWords(t, { due_at: due, urgency }, now()))
            : el("span", { class: "p-badge" }, t(`fassung_stand.${details.state}`)),
        ),
        heading,
        el("p", { class: "p-hint" }, t("fassung.nummer", { kennung: code, nummer: number })),
      ),
      details.place === null ? null : el("p", { class: "hinweis" }, t("fassung.noch_nicht_dran", { platz: details.place })),
      authorNodes(details),
      checkList(t, checks),
      work,
      view,
      actions,
    );
  });
  if (!quiet) heading.focus({ preventScroll: true });
}

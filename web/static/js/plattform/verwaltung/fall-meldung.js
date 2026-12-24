// Ein Fall aus Meldungen: was geschrieben wurde, woran es hängt, was es dazu schon gibt, und höchstens drei Knöpfe.
//
// Wer einen Fall öffnet, hält ihn fünfzehn Minuten. Hat ihn gerade jemand anderes, lässt er sich lesen und nur ausdrücklich übernehmen. So antworten nie
// zwei gleichzeitig.

import { ApiError, call } from "../api.js";
import { announce, clear, el, errorText, patiently } from "../bausteine.js";
import { attachedOf, attachmentRow } from "../hilfe/anhang.js";
import { FOR_ALL_TO_READ } from "../hilfe/arten.js";
import { placeOfSpot } from "../hilfe/stellen.js";
import { formatMoment } from "../zahlen.js";
import { answerForm, issueForm, mergeForm } from "./antworten.js";
import { agoInWords, dueInWords } from "./zeit.js";

const NOW_WHY = { person_wrote: "fall.person_wrote", issue_closed: "fall.issue_closed", open: "fall.open" };
const PURPOSES = ["question", "identity", "law", "data"];

/** Öffnet einen Fall. Die Kennungen und Texte sind Eingaben von aussen, darum entsteht hier alles aus Knoten und nie aus HTML. */
export async function showTicket(page, host, code, { now, quiet, items, titleOf, finished }) {
  const { t, h } = page;
  const path = `/admin/tickets/${code}`;
  let found = null;
  let isMine = false;
  let picked = new Set();
  let form = null; // das offene Formular aus antworten.js

  const takeIt = (over = false) =>
    call("POST", path, { do: "take", over }).then(
      () => true,
      (error) => {
        if (error.code === "conflict") return false; // jemand anderes hat ihn offen, oder er ist schon zu
        throw error;
      },
    );
  async function read() {
    const before = found;
    found = await call("GET", path);
    const codes = found.details.reports.map((report) => report.code);
    const known = before?.details.reports.map((report) => report.code) ?? [];
    picked = new Set(codes.filter((one) => picked.has(one) || !known.includes(one)));
  }

  // ---- Was geschrieben wurde ----------------------------------------------------------------------------------------------------------------
  const line = (who, body) => el("li", {}, el("p", { class: "h-who" }, who), el("p", {}, body));

  function contactOf(report) {
    const place = el("div", {});
    const ask = async (purpose) => {
      try {
        const { details } = await call("GET", `/admin/tickets/${report.code}?contact=${purpose}`);
        const { name, email, account } = details.contact;
        const facts = [
          name && [t("fall.kontakt_name"), name],
          email && [t("fall.kontakt_mail"), email],
          account && [t("fall.kontakt_konto"), el("a", { href: `#finden/${encodeURIComponent(account.id)}` }, account.name)],
        ].filter(Boolean);
        clear(place).append(
          facts.length
            ? el(
                "dl",
                { class: "v-facts" },
                facts.map(([term, value]) => el("div", {}, el("dt", {}, term), el("dd", {}, value))),
              )
            : el("p", { class: "p-hint" }, t("fall.kontakt_keiner")),
        );
      } catch (error) {
        announce(errorText(error));
      }
    };
    place.append(
      el("p", { class: "p-hint" }, t("fall.kontakt_wozu")),
      el(
        "div",
        { class: "p-buttons" },
        PURPOSES.map((purpose) => el("button", { type: "button", class: "knopf-leise p-small", onclick: () => ask(purpose) }, t(`wozu.${purpose}`))),
      ),
    );
    return el("details", { class: "v-contact" }, el("summary", {}, t("fall.kontakt")), place);
  }

  async function reportNode(report, isOnly) {
    const attached = await attachedOf(h, report);
    const rows = attached.map((row) => attachmentRow(h, row));
    for (const details of rows.flatMap((row) => [...row.querySelectorAll("details")])) details.open = isOnly; // eine Antwort der KI steht gleich da
    const list = rows.length ? el("ul", { class: "h-attached" }, rows) : null;
    const name = t("fall.meldung", { kennung: report.code, wann: agoInWords(t, report.created_at, now()) });
    const check = el("input", {
      type: "checkbox",
      checked: picked.has(report.code) ? "" : null,
      onchange({ target }) {
        picked[target.checked ? "add" : "delete"](report.code);
        form?.refresh?.(); // der Knopf nennt die Zahl
      },
    });
    return el(
      "li",
      {},
      isOnly ? null : el("label", { class: "p-check" }, check, el("span", {}, name)),
      el("p", { class: "v-words" }, report.body ?? t("fall.text_weg")),
      report.messages.length
        ? el(
            "ol",
            { class: "h-talk" },
            report.messages.map(({ author, body, created_at: at }) => {
              const node = line(t(author === "team" ? "fall.team" : "fall.person", { zeit: formatMoment(at) }), body);
              node.classList.toggle("h-team", author === "team");
              return node;
            }),
          )
        : null,
      report.wants_reply ? null : el("p", { class: "p-hint" }, t("fall.ohne_antwort")),
      list && (isOnly ? list : el("details", {}, el("summary", {}, t("fall.angaben")), list)),
      report.has_contact ? contactOf(report) : null,
    );
  }

  /** Was es zur selben Stelle schon gibt. Dieselbe Antwort braucht niemand zweimal zu schreiben. */
  function knownNodes(start) {
    const { alike, kind, reports } = found.details;
    if (!alike.length) return null;
    const isOpenThere = (one) => one.state === "waiting" && one.github_issue !== null;
    return el(
      "section",
      { class: "v-known" },
      el("h3", {}, t("fall.bekannt")),
      el(
        "ul",
        {},
        alike.map((one) =>
          el(
            "li",
            {},
            el("p", {}, el("a", { href: `#eingang/${one.code}` }, t("fall.meldung_kurz", { kennung: one.code })), `, ${stateOf(one)}`),
            one.outcome ? el("p", {}, one.outcome) : null,
            one.answer ? el("p", { class: "v-words" }, one.answer) : null,
            isMine && isOpenThere(one) && FOR_ALL_TO_READ.has(kind)
              ? el("button", { type: "button", class: "knopf-leise p-small", onclick: () => start("merge", { into: one }) }, t("fall.dazulegen"))
              : null,
            isMine && !isOpenThere(one) && one.answer && reports.some((report) => report.wants_reply)
              ? el(
                  "button",
                  { type: "button", class: "knopf-leise p-small", onclick: () => start("answer", { text: one.answer, result: one.result }) },
                  t("fall.gleiche_antwort"),
                )
              : null,
          ),
        ),
      ),
    );
  }
  const stateOf = ({ state, result, github_issue: issue }) =>
    result ? h(`ergebnis.${result}`) : state === "waiting" && issue !== null ? t("dazu.bei_entwicklung", { nummer: issue }) : h(`stand.${state}`);

  // ---- Entscheiden --------------------------------------------------------------------------------------------------------------------------
  /**
   * Sendet einen Entscheid. Er gilt für alles, was angehakt ist, und nur so, wie es hier steht. Hat sich etwas geändert, steht der neue Stand oben, und
   * der geschriebene Text bleibt.
   */
  async function decide(decision, target = path) {
    const { reports, seen } = found.details;
    if (!picked.size) throw new ApiError("invalid", { field: "codes" });
    const codes = picked.size < reports.length ? { codes: [...picked] } : {};
    try {
      await call("POST", target, { ...decision, seen, ...codes });
    } catch (error) {
      if (error.code === "conflict") {
        await read();
        await drawCase();
      }
      throw error;
    }
    finished(t("eingang.erledigt", { titel: titleOf(asItem()) }));
  }
  const asItem = () => ({ ...found, details: { ...found.details, wants_reply: found.details.reports.some((one) => one.wants_reply) } });
  const chosen = () => found.details.reports.filter((report) => picked.has(report.code));

  // ---- Der ganze Fall -----------------------------------------------------------------------------------------------------------------------
  const top = el("div", {});
  const actions = el("div", { class: "v-actions" });
  const heading = el("h2", { tabindex: -1 });

  async function drawCase() {
    const { count, open_with: holder, details, due_at: due, urgency } = found;
    const { reports, reason, github_issue: issue, state } = details;
    const isDone = reason === "done";
    const oldest = reports[0];
    const isOnly = reports.length === 1;
    heading.textContent = titleOf(asItem());
    const over = async () => {
      isMine = await takeIt(true);
      await read();
      await drawCase();
      startButtons();
      heading.focus({ preventScroll: true });
    };
    const nodes = await Promise.all(reports.map((report) => reportNode(report, isOnly)));
    // Bei mehreren Meldungen steht die gemeinsame Stelle oben. Bei einer steht sie in ihren Angaben
    const place = !isOnly && reports.every(({ subject }) => subject && subject === oldest.subject) ? await placeOfSpot(oldest.subject) : null;
    clear(top).append(
      ...[
        el("p", { class: "v-back" }, el("a", { href: "#eingang" }, t("eingang.zurueck"))),
        el(
          "header",
          { class: "v-case-head" },
          el(
            "p",
            {},
            isDone
              ? el("span", { class: "p-badge" }, state === "closed" ? t("fall.zu") : t("fall.wartet"))
              : el("span", { class: `p-badge p-badge-${urgency === "now" ? "urgent" : "federal"}` }, dueInWords(t, { due_at: due, urgency }, now())),
          ),
          heading,
          el(
            "p",
            { class: "p-hint" },
            t(count > 1 ? "fall.meldungen" : "fall.meldung", { zahl: count, kennung: oldest.code, wann: agoInWords(t, oldest.created_at, now()) }),
          ),
        ),
        NOW_WHY[reason] ? el("p", { class: "hinweis" }, t(NOW_WHY[reason], { nummer: issue })) : null,
        isDone ? el("p", { class: "hinweis" }, stateOf(details), details.outcome ? `. ${details.outcome}` : "") : null,
        !isMine && !isDone
          ? el(
              "div",
              { class: "hinweis wichtig" },
              el("p", {}, t("fall.gehalten", { name: holder ?? t("fall.jemand") })),
              el("button", { type: "button", class: "knopf-leise p-small", onclick: over }, t("fall.uebernehmen")),
            )
          : null,
        place ? el("p", {}, place.link ? el("a", { href: place.link, target: "_blank", rel: "noopener" }, place.label) : place.label) : null,
        isOnly ? null : el("p", {}, t("fall.haken")),
        count > reports.length ? el("p", { class: "p-hint" }, t("fall.mehr", { zahl: reports.length })) : null,
        el("ul", { class: `v-reports${isOnly ? "" : " v-many"}` }, nodes),
        isDone ? null : knownNodes(step),
      ].filter(Boolean),
    );
  }

  const others = () =>
    items().filter(
      ({ kind, ref, details }) =>
        kind === "ticket" && ref !== found.ref && FOR_ALL_TO_READ.has(details.kind) === FOR_ALL_TO_READ.has(found.details.kind),
    );
  const FORMS = { answer: answerForm, issue: issueForm, merge: mergeForm };
  /** Zeigt statt der Knöpfe ein Formular. «Zurück» zeigt wieder die Knöpfe, der Text bleibt gemerkt. */
  function step(name, preset = {}) {
    form = FORMS[name](page, { found, chosen, others, decide, preset, path, titleOf, cancel: () => startButtons(true) });
    clear(actions).append(form.node);
    actions.classList.add("v-step");
    form.begin();
  }
  function startButtons(hasFocus = false) {
    form = null;
    actions.classList.remove("v-step");
    clear(actions);
    if (!isMine || found.details.reason === "done") return;
    const { kind, reports } = found.details;
    const isReading = kind === "feedback" && reports.every((one) => !one.wants_reply);
    const button = (label, run, look = "knopf-leise") => el("button", { type: "button", class: look, onclick: run }, label);
    const problem = el("p", { class: "p-error p-form-error", role: "alert", hidden: true });
    const allRead = async () => {
      try {
        await decide({ do: "close", result: "no_action" });
      } catch (error) {
        problem.textContent = sentenceFor(t, error);
        problem.hidden = false;
      }
    };
    actions.append(
      problem,
      el(
        "div",
        { class: "p-buttons" },
        ...[
          isReading
            ? button(t(reports.length === 1 ? "fall.gelesen_eine" : "fall.gelesen"), allRead, "knopf")
            : button(t("fall.antworten"), () => step("answer"), "knopf"),
          FOR_ALL_TO_READ.has(kind) ? button(t("fall.entwicklung"), () => step("issue")) : null,
          !isReading && others().length ? button(t("fall.zusammenlegen"), () => step("merge")) : null,
        ].filter(Boolean),
      ),
    );
    if (hasFocus) actions.querySelector("button").focus();
  }

  await patiently(
    host,
    async () => {
      isMine = await takeIt();
      await read();
      await drawCase();
      return [top, actions];
    },
    (nodes) => {
      startButtons();
      return el("article", { class: "v-case-file" }, nodes);
    },
  );
  if (!quiet && found && host.contains(heading)) heading.focus({ preventScroll: true });
}

/** Der Satz zu einem Fehler beim Entscheiden. Drei heissen hier genauer als anderswo. */
export function sentenceFor(t, error) {
  if (error.code === "conflict") return t("fall.geaendert");
  if (error.code === "not_allowed") return t("fall.eigener");
  if (error.field === "codes") return t("fall.waehlen");
  return errorText(error);
}

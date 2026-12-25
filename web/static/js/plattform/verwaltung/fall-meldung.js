// Ein Fall aus Meldungen: was geschrieben wurde, woran es hängt, was es dazu schon gibt, und höchstens drei Knöpfe.
//
// Wer einen Fall öffnet, hält ihn fünfzehn Minuten. Hat ihn gerade jemand anderes, lässt er sich lesen und nur ausdrücklich übernehmen. So antworten nie
// zwei gleichzeitig.

import { ApiError, call } from "../api.js";
import { announce, clear, el, errorText, patiently } from "../bausteine.js";
import { loadData } from "../daten.js";
import { attachedList } from "../hilfe/anhang.js";
import { ABOUT_CONTENT, FOR_ALL_TO_READ } from "../hilfe/arten.js";
import { placeOfSpot } from "../hilfe/stellen.js";
import { formatMoment } from "../zahlen.js";
import { answerForm, issueForm, mergeForm, moveDrafts, outcomeForm } from "./antworten.js";
import { acceptForm, canHide, contentNodes, correctionNode, hideForm, isReadable, reopenNode } from "./inhalt.js";
import { agoInWords, dueInWords } from "./zeit.js";

// Was nach dem Entscheid geschah. Erledigt ist nur, was abgeschlossen ist
const SAID = { answer: "geantwortet", ask: "gefragt", issue: "weitergegeben", merge: "zusammengelegt" };
const NOW_WHY = { person_wrote: "fall.person_wrote", issue_closed: "fall.issue_closed", open: "fall.open" };
const PURPOSES = ["question", "identity", "law", "data"];

/** Öffnet einen Fall. Die Kennungen und Texte sind Eingaben von aussen, darum entsteht hier alles aus Knoten und nie aus HTML. */
export async function showTicket(page, host, code, { now, quiet, items, titleOf, finished, signal }) {
  const { t, h, member } = page;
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
    // Zu Beginn haben alle einen Haken. Was später dazukommt, hat noch niemand gelesen
    const codes = found.details.reports.map((report) => report.code);
    // Bei einer einzigen gibt es keinen Haken
    picked = new Set(before && codes.length > 1 ? codes.filter((one) => picked.has(one)) : codes);
    moveDrafts(found.ref, before ? [before.ref, ...codes] : codes);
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
          [
            t("fall.kontakt_konto"),
            account ? el("a", { href: `#finden/${encodeURIComponent(account.id)}` }, account.name) : t("fall.kontakt_ohne_konto"),
          ],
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

  /** Bei hundert Meldungen mit demselben Text steht er einmal da, die anderen sind zugeklappt. Wer mehr geschrieben hat, steht immer offen. */
  function reportNodes(reports) {
    const groups = new Map();
    for (const report of reports) {
      const words = report.messages.length ? report.code : (report.body ?? report.code).toLowerCase().replace(/\s+/g, " ").trim();
      groups.set(words, [...(groups.get(words) ?? []), report]);
    }
    return [...groups.values()].flatMap(([first, ...same]) => {
      const nodes = same.map((report) => reportNode(report, false));
      const more =
        nodes.length > 1 &&
        el("details", {}, el("summary", {}, t("fall.gleicher_text", { zahl: nodes.length })), el("ul", { class: "v-reports v-many" }, nodes));
      return [reportNode(first, reports.length === 1), ...(more ? [el("li", {}, more)] : nodes)];
    });
  }
  /** Bei mehreren Meldungen steht die gemeinsame Stelle oben. Bei einer steht sie in ihren Angaben. */
  function sharedPlace(reports) {
    const [{ subject }] = reports;
    if (reports.length === 1 || !subject || reports.some((report) => report.subject !== subject)) return null;
    const place = el("p", {});
    placeOfSpot(subject).then(({ label, link }) => place.append(link ? el("a", { href: link, target: "_blank", rel: "noopener" }, label) : label));
    return place;
  }

  function reportNode(report, isOnly) {
    const list = attachedList(h, report, { isOpen: isOnly }); // eine Antwort der KI steht gleich offen da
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
      report.has_contact ? contactOf(report) : el("p", { class: "p-hint" }, t("fall.ohne_kontakt")),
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
  const stateOf = ({ kind, state, result, github_issue: issue }) =>
    result
      ? h(`${kind === "appeal" ? "einspruch" : "ergebnis"}.${result}`)
      : state === "waiting" && issue !== null
        ? t("dazu.bei_entwicklung", { nummer: issue })
        : h(`stand.${state}`);

  // ---- Entscheiden --------------------------------------------------------------------------------------------------------------------------
  /**
   * Sendet einen Entscheid. Er gilt für alles, was angehakt ist, und nur so, wie es hier steht. Hat sich etwas geändert, steht der neue Stand oben, und
   * der geschriebene Text bleibt.
   */
  async function decide(decision, target = path) {
    if (!picked.size) throw new ApiError("invalid", { field: "codes" });
    try {
      await call("POST", target, { ...decision, seen: found.details.seen, codes: [...picked] });
    } catch (error) {
      if (error.code === "conflict") {
        await read();
        const { held_by: holder } = found.details;
        isMine = holder === null || holder === member.id; // sonst steht oben, wer ihn hat, und «Trotzdem übernehmen»
        await drawCase();
        form?.refresh?.();
      }
      throw error;
    }
    finished(t(`eingang.${SAID[decision.do ?? "issue"] ?? "erledigt"}`, { titel: titleOf(asItem()) }));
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
    const site = issue === null ? null : await loadData("seite").catch(() => null);
    const entry =
      site?.quellcode_oeffentlich &&
      el("a", { href: `${site.repo_url}/issues/${issue}`, target: "_blank", rel: "noopener noreferrer" }, t("fall.eintrag", { nummer: issue }));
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
        NOW_WHY[reason]
          ? el("p", { class: "hinweis" }, t(NOW_WHY[reason], { nummer: issue }), reason === "issue_closed" ? [" ", entry] : null)
          : null,
        isDone ? el("p", { class: "hinweis v-state" }, stateOf(details), details.outcome ? `. ${details.outcome}` : "") : null,
        !isMine && !isDone
          ? el(
              "div",
              { class: "hinweis wichtig" },
              el("p", {}, t("fall.gehalten", { name: holder ?? t("fall.jemand") })),
              el("button", { type: "button", class: "knopf-leise p-small", onclick: over }, t("fall.uebernehmen")),
            )
          : null,
        details.for_others && !isDone
          ? el("p", { class: "hinweis wichtig" }, t(details.kind === "appeal" ? "einspruch.andere" : "fall.eigener"))
          : null,
        (await contentNodes(t, details)) ?? sharedPlace(reports),
        reopenNode(t, details, async () => {
          await read();
          await drawCase();
          startButtons();
          heading.focus({ preventScroll: true });
        }),
        isOnly ? null : el("p", {}, t("fall.haken")),
        count > reports.length ? el("p", {}, t("fall.mehr", { zahl: reports.length, alle: count })) : null,
        el("ul", { class: `v-reports${isOnly ? "" : " v-many"}` }, reportNodes(reports)),
        isDone ? null : correctionNode(t, details, signal),
        isDone ? null : knownNodes(step),
      ].filter(Boolean),
    );
  }

  const others = () =>
    items().filter(
      ({ kind, ref, details }) =>
        kind === "ticket" &&
        ref !== found.ref &&
        ![details.kind, found.details.kind].includes("appeal") && // ein Einspruch bleibt für sich
        FOR_ALL_TO_READ.has(details.kind) === FOR_ALL_TO_READ.has(found.details.kind),
    );
  const FORMS = { answer: answerForm, issue: issueForm, merge: mergeForm, outcome: outcomeForm, hide: hideForm, accept: acceptForm };
  /** Die öffentliche Zeile lässt sich auch ändern, wenn der Fall zu ist. Er bleibt es, und hier steht der neue Stand. */
  async function saveOutcome(change) {
    await call("POST", path, { do: "outcome", ...change });
    await read();
    await drawCase();
    announce(t("zeile.gespeichert"));
    startButtons(true);
  }
  /** Zeigt statt der Knöpfe ein Formular. «Zurück» zeigt wieder die Knöpfe, der Text bleibt gemerkt. */
  async function step(name, preset = {}) {
    const reload = async () => {
      await read();
      await drawCase();
      return found;
    };
    form = await FORMS[name](page, { found, chosen, others, decide, saveOutcome, preset, path, titleOf, reload, cancel: () => startButtons(true) });
    clear(actions).append(form.node);
    actions.classList.add("v-step");
    form.begin();
  }
  function startButtons(hasFocus = false) {
    form = null;
    actions.classList.remove("v-step");
    clear(actions);
    const { kind, reports, reason, state, may_publish: mayPublish, target, for_others: forOthers } = found.details;
    const button = (label, run, look = "knopf-leise") => el("button", { type: "button", class: look, onclick: run }, label);
    if (reason === "done" && state === "closed" && mayPublish)
      actions.append(
        el(
          "div",
          { class: "p-buttons" },
          button(t("zeile.aendern"), () => step("outcome")),
        ),
      );
    if (!isMine || reason === "done" || forOthers) {
      if (hasFocus) actions.querySelector("button")?.focus();
      return;
    }
    const isReading = kind === "feedback" && reports.every((one) => !one.wants_reply);
    const problem = el("p", { class: "p-error p-form-error", role: "alert", hidden: true });
    const allRead = async () => {
      try {
        await decide({ do: "close", result: "no_action" });
      } catch (error) {
        problem.textContent = sentenceFor(t, error);
        problem.hidden = false;
      }
    };
    // Bleibt es sichtbar, oder geht es zu? Beides steht gleich gross da, keines ist vorgewählt
    const isDecision = ABOUT_CONTENT.has(kind) && canHide(target);
    const keepVisible = () => step("answer", { text: t("vorlage.bleibt_text"), result: "kept" });
    actions.append(
      problem,
      el(
        "div",
        { class: "p-buttons" },
        ...[
          kind === "appeal" ? button(t("einspruch.gutheissen"), () => step("accept")) : null,
          kind === "appeal"
            ? button(t("einspruch.bleibt"), () => step("answer", { text: t("vorlage.einspruch_nein_text"), result: "as_intended" }))
            : null,
          isDecision && isReadable(target) ? button(t("inhalt.bleibt"), keepVisible) : null,
          isDecision ? button(t(target.kind === "draft" ? "inhalt.link_zu" : "inhalt.verbergen"), () => step("hide")) : null,
          isReading
            ? button(t(reports.length === 1 ? "fall.gelesen_eine" : "fall.gelesen"), allRead, "knopf")
            : button(t("fall.antworten"), () => step("answer"), isDecision || kind === "appeal" ? "knopf-leise" : "knopf"),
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

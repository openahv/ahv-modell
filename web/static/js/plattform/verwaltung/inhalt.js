// Meldungen zu einem Vorschlag, einer Grafik, einem Vortrag, einem Profil oder einem Entwurf: worum es geht, die Kopie von damals, und verbergen. Beim
// Entwurf geht nur der geheime Link zu. Lesen kann ihn das Team auch hier nicht.

import { call } from "../api.js";
import { announce, el, errorText } from "../bausteine.js";
import { showCorrection } from "../vorschlaege/freigabe.js";
import { rulesKnown } from "../vorschlaege/worte.js";
import { formOf, messageField } from "./antworten.js";
import { RULE_FOR } from "./regeln.js";
import { sentenceFor } from "./fall-meldung.js";
import { ruleForm } from "./regelwahl.js";

const hrefOf = ({ kind, ref }) => (kind === "person" ? `#finden/${encodeURIComponent(ref)}` : `#eingang/edition/${ref}`);
const PATH = { person: "people", edition: "editions", draft: "drafts" };
const pathOf = ({ kind, ref }) => `/admin/${PATH[kind]}/${kind === "person" ? encodeURIComponent(ref) : ref}`;

/** Ein Mensch hat es verborgen. Was die Seite vorläufig verborgen hat, wartet noch auf ihn. */
const isHiddenForGood = (target) => target?.state === "hidden" && !target.paused;
/** Gilt der Entscheid noch, gegen den sich ein Einspruch richtet? Erst wenn er weg ist, ist der Einspruch gutgeheissen. */
export const isClosed = (target) => target?.state === "blocked" || isHiddenForGood(target);
/** Können es andere gerade lesen? Zurückgezogenes bleibt mit einem Vermerk stehen. Was vorläufig zu ist, wäre ohne Entscheid wieder da. */
export const isReadable = (target) => target?.paused === true || ["public", "withdrawn"].includes(target?.state);
/** Lässt es sich hier verbergen? Auch was die Person selbst abgeschaltet hat, denn sie kann es jederzeit zurückholen. */
export const canHide = (target) => isReadable(target) || ["private", "trash"].includes(target?.state);
const WHY_STILL = { withdrawn: "inhalt.zurueckgezogen", trash: "inhalt.papierkorb" };
const whyStill = ({ kind, state }) => (state === "private" ? (kind === "draft" ? "inhalt.link_aus" : "inhalt.profil_aus") : WHY_STILL[state]);

function standOf(t, { kind, state, paused }) {
  if (kind === "draft") return t(`link_stand.${paused ? "vorlaeufig" : state}`);
  return t(paused ? "inhalt.vorlaeufig" : `fassung_stand.${state}`);
}

/**
 * Den Link zu einem Entwurf wieder zulassen. Zu Vorschlägen und Personen gibt es dafür eine eigene Seite, zu einem Entwurf nur seine Meldung.
 * @param {() => Promise<void>} done lädt den Fall neu
 */
export function reopenNode(t, { kind, target, for_others: isForOthers }, done) {
  if (target?.kind !== "draft" || !isHiddenForGood(target) || kind === "appeal" || isForOthers) return null;
  const button = el("button", { type: "button", class: "knopf-leise" }, t("inhalt.link_auf"));
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await call("POST", pathOf(target), { decision: "show" });
      announce(t("inhalt.link_auf_fertig"));
    } catch (error) {
      announce(error.code === "conflict" ? t("fassung.schon") : sentenceFor(t, error));
    }
    await done().catch(() => {});
    button.disabled = false;
  });
  return el("div", { class: "p-buttons" }, button);
}

/** Worum es geht, mit dem Stand von heute, und darunter die Kopie aus dem Augenblick der Meldung. */
export async function contentNodes(t, { target, evidence, deleted: isDeleted }) {
  if (!target && !evidence && !isDeleted) return null;
  const rule = target?.rule && !target.paused ? (await rulesKnown()).find(({ id }) => id === target.rule) : null;
  return el(
    "section",
    { class: "v-known" },
    el("h3", {}, t("inhalt.titel")),
    target
      ? el(
          "p",
          {},
          target.kind === "draft" ? t("inhalt.entwurf", { kennung: target.ref }) : el("a", { href: hrefOf(target) }, target.title),
          " ",
          el("span", { class: "p-badge" }, standOf(t, target)),
        )
      : null,
    isDeleted ? el("p", { class: "hinweis" }, t("inhalt.weg")) : null,
    target?.author
      ? el("p", {}, t("inhalt.von"), " ", el("a", { href: `#finden/${encodeURIComponent(target.author.id)}` }, target.author.name))
      : null,
    target?.kind === "draft" ? el("p", { class: "p-hint" }, t("inhalt.entwurf_satz")) : null,
    target && whyStill(target) ? el("p", { class: "hinweis" }, t(whyStill(target))) : null,
    rule ? el("p", {}, t("inhalt.regel"), " ", el("a", { href: rule.link, target: "_blank", rel: "noopener" }, rule.name)) : null,
    target?.reason ? el("p", { class: "v-words" }, target.reason) : null,
    target?.paused ? el("p", { class: "hinweis wichtig" }, t(target.kind === "draft" ? "inhalt.vorlaeufig_link" : "inhalt.vorlaeufig_satz")) : null,
    evidence
      ? el(
          "details",
          { open: target?.state === "public" ? null : "" }, // solange das Original zu sehen ist, braucht es die Kopie selten
          el("summary", {}, t("inhalt.kopie")),
          el("p", {}, [evidence.name, evidence.title].filter(Boolean).join(": ")),
          el("p", { class: "v-words v-copy" }, evidence.text),
        )
      : null,
  );
}

/** Meldet jemand in einem Vorschlag, einer Grafik oder einem Vortrag eine falsche Zahl, rechnet dieser Browser sie nach. Gerechnet wird erst auf Klick. */
export function correctionNode(t, { kind, subject }, signal) {
  const [, ref] = /^(?:vorschlag|grafik|folien):([^/]+\/\d+)$/.exec(subject) ?? [];
  if (kind !== "wrong_number" || !ref) return null;
  const place = el("div", {});
  const box = el("details", {}, el("summary", {}, t("inhalt.nachrechnen")), place);
  const open = async () => {
    try {
      const { stop } = await showCorrection(place, await call("GET", `/admin/editions/${ref}`));
      if (signal.aborted) return stop();
      signal.addEventListener("abort", stop, { once: true });
    } catch (error) {
      announce(errorText(error));
    }
  };
  box.addEventListener("toggle", open, { once: true });
  return box;
}

/**
 * Verbergen und die Meldung abschliessen, in einem Schritt. Zuerst geht der Inhalt zu, dann die Meldung. Klappt nur das Erste, bleibt sie offen, und ein
 * zweiter Klick schliesst sie ab.
 * @returns {Promise<{ node: HTMLElement, begin: () => void }>} wie die Formulare in antworten.js
 */
export async function hideForm({ t }, { found, chosen, decide, cancel, reload }) {
  const { kind, target } = found.details;
  const isWanted = chosen().some((report) => report.wants_reply);
  const message = messageField(t, {
    ref: found.ref,
    name: "hidden",
    label: t("inhalt.antwort"),
    hint: isWanted ? t("antwort.absender") : t("antwort.niemand"),
  });
  const isDraft = target.kind === "draft";
  if (!message.input.value && isWanted) message.set(t(isDraft ? "inhalt.antwort_link" : "inhalt.antwort_vorgabe"));
  let isHidden = false;
  const node = await ruleForm(t, {
    intro: t({ person: "inhalt.verbergen_person", draft: "inhalt.link_zu_satz", edition: "fassung.verbergen_satz" }[target.kind]),
    button: t(isDraft ? "inhalt.link_zu" : "inhalt.verbergen"),
    preset: RULE_FOR[kind] ?? null,
    more: message.node,
    cancel,
    async run(chosenRule) {
      const text = message.read({ required: isWanted });
      if (!isHidden)
        await call("POST", pathOf(target), { decision: "hide", ...chosenRule }).catch(async (error) => {
          if (error.code !== "conflict") throw error;
          // Vielleicht hat es inzwischen jemand anderes verborgen. Dann bleibt nur noch die Meldung
          if (!isHiddenForGood((await reload()).details.target)) throw error;
        });
      isHidden = true;
      await decide({ do: "close", result: "hidden", ...(text ? { message: text } : {}) });
    },
  });
  return { node, begin: () => node.querySelector("input:checked, input")?.focus() };
}

/**
 * Einen Einspruch gutheissen: Was verborgen war, ist wieder zu sehen, ein gesperrtes Konto ist wieder offen, und die Person bekommt einen Satz. Abgelehntes
 * reicht sie nochmals ein.
 */
export function acceptForm({ t }, { found, decide, cancel }) {
  const { target } = found.details;
  const isBlocked = target?.state === "blocked";
  let mustUndo = isClosed(target);
  const [answer, effect] = isBlocked
    ? [t("einspruch.ja_gesperrt"), t("einspruch.entsperren_satz")]
    : target?.kind === "draft"
      ? [t("einspruch.ja_link"), t("einspruch.link_satz")]
      : mustUndo
        ? [t("einspruch.ja_verborgen"), t("einspruch.zeigen_satz")]
        : [t("einspruch.ja_abgelehnt"), t("einspruch.nochmals_satz")];
  // Beim Entsperren verlangt der Server einen Grund. Er steht in der Mail an die Person und im Protokoll
  const undo = isBlocked ? { decision: "unblock", reason: t("einspruch.grund") } : { decision: "show" };
  const message = messageField(t, { ref: found.ref, name: "accept", label: t("antwort.text"), hint: t("antwort.absender") });
  if (!message.input.value) message.set(answer);
  const node = formOf(t, {
    content: [el("p", {}, effect), message.node],
    submit: el("button", { type: "submit", class: "knopf" }, t("einspruch.gutheissen")),
    cancel,
    async run() {
      const text = message.read({ required: true });
      // Hat es jemand schon wieder gezeigt oder entsperrt, bleibt nur noch der Einspruch
      if (mustUndo)
        await call("POST", pathOf(target), undo).catch((error) => {
          if (error.code !== "conflict") throw error;
        });
      mustUndo = false;
      await decide({ do: "close", result: "fixed", message: text });
    },
  });
  return { node, begin: () => message.input.focus() };
}

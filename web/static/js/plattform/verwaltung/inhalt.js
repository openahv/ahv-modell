// Meldungen zu einem Vorschlag, einer Grafik, einem Vortrag oder einem Profil: worum es geht, die Kopie von damals, und verbergen.

import { call } from "../api.js";
import { announce, el, errorText } from "../bausteine.js";
import { showCorrection } from "../vorschlaege/freigabe.js";
import { rulesKnown } from "../vorschlaege/worte.js";
import { formOf, messageField } from "./antworten.js";
import { RULE_FOR } from "./regeln.js";
import { ruleForm } from "./regelwahl.js";

const hrefOf = ({ kind, ref }) => (kind === "person" ? `#finden/${encodeURIComponent(ref)}` : `#eingang/edition/${ref}`);
const pathOf = ({ kind, ref }) => (kind === "person" ? `/admin/people/${encodeURIComponent(ref)}` : `/admin/editions/${ref}`);

/** Ein Mensch hat es verborgen. Was die Seite vorläufig verborgen hat, wartet noch auf ihn. */
export const isHiddenForGood = (target) => target?.state === "hidden" && !target.paused;
/** Lässt es sich hier verbergen? */
export const canHide = (target) => target?.state === "public" || target?.paused === true;

/** Worum es geht, mit dem Stand von heute, und darunter die Kopie aus dem Augenblick der Meldung. */
export async function contentNodes(t, { target, evidence }) {
  if (!target && !evidence) return null;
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
          el("span", { class: "p-badge" }, t(target.paused ? "inhalt.vorlaeufig" : `fassung_stand.${target.state}`)),
        )
      : null,
    rule ? el("p", {}, t("inhalt.regel"), " ", el("a", { href: rule.link, target: "_blank", rel: "noopener" }, rule.name)) : null,
    target?.reason ? el("p", { class: "v-words" }, target.reason) : null,
    target?.paused ? el("p", { class: "hinweis wichtig" }, t("inhalt.vorlaeufig_satz")) : null,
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

/** Meldet jemand in einem Vorschlag eine falsche Zahl, rechnet dieser Browser sie nach. Gerechnet wird erst auf Klick. */
export function correctionNode(t, { kind, subject }, signal) {
  const [, ref] = /^vorschlag:([^/]+\/\d+)$/.exec(subject) ?? [];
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
  if (!message.input.value && isWanted) message.set(t("inhalt.antwort_vorgabe"));
  let isHidden = false;
  const node = await ruleForm(t, {
    intro: t(target.kind === "person" ? "inhalt.verbergen_person" : "fassung.verbergen_satz"),
    button: t("inhalt.verbergen"),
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

/** Einen Einspruch gutheissen: Was verborgen war, ist wieder zu sehen, und die Person bekommt einen Satz. Abgelehntes reicht sie nochmals ein. */
export function acceptForm({ t }, { found, decide, cancel }) {
  const { target } = found.details;
  let mustShow = isHiddenForGood(target);
  const message = messageField(t, { ref: found.ref, name: "accept", label: t("antwort.text"), hint: t("antwort.absender") });
  if (!message.input.value) message.set(t(mustShow ? "einspruch.ja_verborgen" : "einspruch.ja_abgelehnt"));
  const node = formOf(t, {
    content: [el("p", {}, t(mustShow ? "einspruch.zeigen_satz" : "einspruch.nochmals_satz")), message.node],
    submit: el("button", { type: "submit", class: "knopf" }, t("einspruch.gutheissen")),
    cancel,
    async run() {
      const text = message.read({ required: true });
      // Hat es jemand schon wieder gezeigt, bleibt nur noch der Einspruch
      if (mustShow)
        await call("POST", pathOf(target), { decision: "show" }).catch((error) => {
          if (error.code !== "conflict") throw error;
        });
      mustShow = false;
      await decide({ do: "close", result: "fixed", message: text });
    },
  });
  return { node, begin: () => message.input.focus() };
}

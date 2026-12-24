// Varianten aus dem öffentlichen Rechner als private Vorschläge ins Konto kopieren: nur, was die Person ankreuzt, und erst auf ihren Klick. Im Rechner
// bleibt alles, wie es ist.
//
// Welche schon übernommen ist, merkt sich kein Gerät. Die Kennung des neuen Vorschlags entsteht aus Person, Name und Einstellung. Steht er schon im Konto,
// auch im Papierkorb, bietet die Seite die Variante nicht nochmals an. Nimmt sie dieselbe Person zweimal, gibt es trotzdem nur einen Vorschlag.

import { checked, settingKey, solutions } from "../../speicher.js";
import { clear, el, errorText } from "../bausteine.js";
import { currentModel } from "../modell.js";
import { isOwnDevice } from "../sitzung.js";
import { setSettings } from "./bearbeiten.js";
import { loadLevers } from "./hebel.js";
import { emptyProposal, TITLE_LENGTH } from "./inhalt.js";
import { nameOfPart } from "./namen.js";
import { MOST_LETTERS } from "./notizbuch.js";
import { newDraft, PASSING } from "./speichern.js";

const WHOLE = "ganzes"; // an diesem Teil hängt als private Notiz, was die Person im Rechner zur Variante schrieb
const LETTERS = "abcdefghijklmnopqrstuvwxyz234567"; // wie newId()

async function idFor(memberId, { name, scenario, values }) {
  const bytes = new TextEncoder().encode(JSON.stringify([memberId, name, settingKey(scenario, values)]));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash.subarray(0, 26), (byte) => LETTERS[byte % 32]).join("");
}

/** Was das heutige Modell von einer Variante kennt. Eine alte kann Regler enthalten, die es nicht mehr gibt. */
export function fitting(levers, { scenario, values }) {
  const { varianten, dropped } = checked({ openahv: "varianten", varianten: [{ scenario, values }] }, levers.annahmen);
  return { scenario: varianten[0].scenario, values: varianten[0].values, dropped };
}

/** Ein Vorschlag mit genau dieser Einstellung. Jede Reform steht darin als eigene Massnahme, und die Gründe fehlen noch. */
export function proposalFrom(levers, model, { scenario, values }) {
  const content = emptyProposal(model);
  setSettings(content, { scenario, values, model }, levers);
  return content;
}

/**
 * Die Liste mit den Häkchen. Ohne Varianten in diesem Browser bleibt der Platz leer.
 * @param {{ t: Function, member: { id: string }, device: object, notebook: object, keep: (draft: object) => Promise<{ drop: () => void }>,
 *   onTaken: (said: { text: string }) => void }} setup
 *   keep: behält einen neuen Vorschlag, bis er im Konto ist. drop vergisst ihn wieder
 * @returns {{ node: HTMLElement, update: (known: Set<string>, isFirst: boolean) => Promise<void> }} known: Kennungen, die es im Konto schon gibt
 */
export function offerVariants({ t, member, device, notebook, keep, onTaken }) {
  const node = el("div", {});
  let shown = ""; // was gerade dasteht. Gleicht es dem Neuen, bleibt es stehen, samt den Häkchen

  async function update(known, isFirst) {
    const all = await Promise.all(solutions().map(async (one) => ({ ...one, id: await idFor(member.id, one) })));
    const left = all.filter(({ id }) => !known.has(id));
    const next = left.map(({ id }) => id).join();
    if (next === shown) return;
    shown = next;
    clear(node).append(left.length ? sheet(left, isFirst) : "");
  }

  function sheet(left, isFirst) {
    const boxes = left.map((one) => ({ one, box: el("input", { type: "checkbox", id: `v-${one.id}` }), hint: el("span", { class: "p-hint" }) }));
    const chosen = () => boxes.filter(({ box }) => box.checked).map(({ one }) => one);
    const problem = el("p", { class: "p-error", role: "alert" });
    const all = el("button", { type: "button", class: "p-link", onclick: toggleAll });
    const take = el("button", { type: "submit", class: "knopf" }, t("varianten.nehmen"));
    const label = () => (all.textContent = t(chosen().length === left.length ? "varianten.keine" : "varianten.alle")); // prettier-ignore
    function toggleAll() {
      const isAll = chosen().length === left.length;
      for (const { box } of boxes) box.checked = !isAll;
      label();
    }
    label();
    const form = el(
      "form",
      { onsubmit, onchange: label },
      el("p", {}, t("varianten.text")),
      isOwnDevice() ? null : el("p", { class: "hinweis" }, t("varianten.fremd")),
      el(
        "fieldset",
        {},
        el("legend", { class: "nur-vorlesen" }, t("varianten.welche")),
        el(
          "ul",
          { class: "a-list a-choice" },
          boxes.map(({ one, box, hint }) => el("li", {}, box, el("label", { for: box.id }, el("strong", {}, one.name), hint))),
        ),
      ),
      problem,
      el("div", { class: "p-buttons" }, take, all),
    );
    async function onsubmit(event) {
      event.preventDefault();
      const wanted = chosen();
      problem.textContent = wanted.length ? "" : t("varianten.nichts");
      if (!wanted.length || take.getAttribute("aria-disabled") === "true") return;
      take.setAttribute("aria-disabled", "true");
      try {
        onTaken({ text: await takeAll(wanted) });
      } catch (error) {
        problem.textContent = error.field === "documents" ? t("varianten.konto_voll") : errorText(error);
      } finally {
        take.removeAttribute("aria-disabled");
      }
    }
    // Was in jeder Variante eingestellt ist, sagt das Modell. Es lädt erst, wenn jemand die Liste öffnet.
    let isDescribed = false;
    async function describe() {
      if (isDescribed) return;
      isDescribed = true;
      const levers = await loadLevers().catch(() => null);
      if (levers === null) isDescribed = false; // ohne Leitung stehen nur die Namen da
      for (const { one, hint } of levers ? boxes : []) {
        const { dropped, ...settings } = fitting(levers, one);
        const words = [levers.nameOfScenario(settings.scenario), ...levers.describe(settings).map(({ text }) => text)].filter(Boolean);
        if (dropped) words.push(t(dropped === 1 ? "varianten.fehlt_eine" : "varianten.fehlen", { zahl: dropped }));
        hint.textContent = words.join(" · ");
      }
    }
    const details = el("details", { class: "a-variants" }, el("summary", {}, t("varianten.titel", { zahl: left.length })), form);
    details.addEventListener("toggle", () => details.open && describe());
    details.open = isFirst;
    if (isFirst) describe();
    return details;
  }

  /** @returns {Promise<string>} was die Seite danach sagt. Nimmt der Server etwas nicht an, wirft es den Grund, und nichts bleibt halb liegen */
  async function takeAll(wanted) {
    const [levers, model] = await Promise.all([loadLevers(), currentModel()]);
    let isWaiting = false;
    for (const one of wanted) {
      const draft = newDraft(
        "proposal",
        { title: one.name.slice(0, TITLE_LENGTH), draft: proposalFrom(levers, model, fitting(levers, one)) },
        { device, id: one.id, keep: true },
      );
      const kept = await keep(draft);
      await draft.send();
      const { problem } = draft.state;
      if (problem && !PASSING.has(problem.code)) {
        kept.drop();
        throw problem;
      }
      isWaiting ||= problem !== null;
      const text = (one.note ?? "").trim();
      const place = { document: draft.id, anchor: `baustein:${WHOLE}`, anchor_label: nameOfPart(t, draft.content, WHOLE) };
      for (let start = 0; start < text.length; start += MOST_LETTERS)
        notebook.write({ ...place, body: text.slice(start, start + MOST_LETTERS), model: { version: model.version, commit: model.commit } });
    }
    const said = wanted.length === 1 ? t("varianten.genommen_eine") : t("varianten.genommen", { zahl: wanted.length });
    return isWaiting ? `${said} ${t("varianten.wartet")}` : said;
  }

  return { node, update };
}

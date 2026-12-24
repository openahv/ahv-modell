// Was ein Vorschlag ändert, in Worten: «Referenzalter der Männer: 66, schrittweise ab 2030 (heute 65)». Die Werte stehen in der Einstellung, die Namen und
// heutigen Werte in daten/recht/regler.json (24 kB). Hier wird nichts gerechnet. Der Arbeitsplatz hat mit beschreibung.js mehr, braucht dafür aber den Rechner.

import { formatParameter } from "../../kern.js";
import { loadData } from "../daten.js";
import { textsOf } from "../texte.js";

/** Namen, Einheiten und heutige Werte aller Regler. */
export const leversKnown = () => loadData("recht/regler");

/** Kurzer Name ohne die Erklärung in Klammern. Kennt die Seite einen Regler nicht mehr, steht seine Kennung da. */
export const leverName = (known, id) => (known.levers[id]?.label ?? id).replace(/ \([^()]*\)$/, "");

export const isMeasure = (known, id) => known.levers[id]?.measure === true;

// «1,7» allein sagt bei der Mehrwertsteuer nichts. Die Einheit steht im Modell, oft mit einer Erklärung dahinter, darum nur ihr Anfang
const UNIT = /^(?:Prozentpunkte|Mio\. Franken|Franken)/;

function valueText(lever, value) {
  if (!lever) return String(value);
  const unit = UNIT.exec(lever.unit ?? "")?.[0];
  return lever.choices?.[value] ?? `${formatParameter(lever, value)}${unit ? `\u00a0${unit}` : ""}`;
}

/** Die Werte einer Einstellung: «66, schrittweise ab 2030, dann 67, schrittweise ab 2036». */
export function settingText(t, known, id, setting) {
  const lever = known.levers[id];
  if (typeof setting === "number") return t("regler.immer", { wert: valueText(lever, setting) });
  if (typeof setting === "string") return setting;
  if (setting.reform) {
    const stages = [setting.reform, ...(setting.reform.then ?? [])];
    return stages
      .map(({ value, start, per_year }) =>
        t(per_year === undefined || per_year === null ? "regler.stufe" : "regler.schrittweise", { wert: valueText(lever, value), jahr: start }),
      )
      .join(t("regler.dann"));
  }
  const points = [...(setting.support === undefined ? [] : [{ level: setting.support, year: null }]), ...[setting.near ?? []].flat()];
  const texts = points.map(({ level, year }) =>
    year === null ? valueText(lever, level) : t("regler.punkt", { wert: valueText(lever, level), jahr: year }),
  );
  return texts.length ? texts.join(", ") : t("regler.anders");
}

/**
 * Jede Einstellung mit Namen, neuem und heutigem Wert. Was eine Annahme der Person ist, trägt measure: false.
 * @param {string[] | null} [ids] nur diese Regler
 * @returns {{ id: string, name: string, next: string, now: string | null, measure: boolean }[]}
 */
export function settingWords(t, known, uncertain, values, ids = null) {
  return Object.entries(values)
    .filter(([id]) => ids === null || ids.includes(id))
    .map(([id, setting]) => {
      if (id.startsWith("assumption.")) {
        const one = uncertain?.assumptions?.find((entry) => `assumption.${entry.id}` === id);
        const text = one?.alternatives.find((other) => other.id === setting)?.text ?? t("regler.anders");
        return { id, name: one?.title ?? id, next: text, now: null, measure: false };
      }
      const lever = known.levers[id];
      const today = lever?.today ?? null;
      return {
        id,
        name: leverName(known, id),
        next: settingText(t, known, id, setting),
        now: today === null ? null : valueText(lever, today),
        measure: isMeasure(known, id),
      };
    });
}

const RULES = ["respekt", "herabsetzung", "privat", "taeuschung", "werbung", "interessen", "gesetz"]; // Anker auf /regeln, in dieser Reihenfolge

/** Die Regeln, gegen die ein Vorschlag verstossen kann. @returns {Promise<{ id: string, name: string, link: string }[]>} */
export async function rulesKnown() {
  const t = await textsOf("vorschlaege-liste");
  return RULES.map((id) => ({ id, name: t(`regel.${id}`), link: `/regeln#${id}` }));
}

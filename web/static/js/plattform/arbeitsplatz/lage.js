// Die Zeile unter dem Kopf: Sie steht nur da, wenn etwas anders ist als sonst, und sagt, was das für die Arbeit heisst und was jetzt hilft. Immer nur eine,
// die wichtigste zuerst. Solange alles in Ordnung ist, sieht man sie nicht.

import { clear, el, errorText } from "../bausteine.js";
import { can } from "../sitzung.js";

const SIGN_IN = new Set(["not_signed_in", "factor_missing"]);
const REFUSED = new Set(["invalid", "too_large"]);
const FULL = { space: "voll.platz", documents: "voll.dokumente", notes: "voll.notizen" }; // Feld aus der Antwort -> was jetzt hilft

/** Hat im Konto nichts mehr Platz? Sonst meint «too_large», dass ein einzelner Text zu lang ist. */
export const isAccountFull = (error) => error?.code === "too_large" && error.field in FULL;

/** Was jetzt hilft: was man löschen kann, und wie man zu mehr Platz kommt. */
const helpFor = (t, { field }) => t(FULL[field]) + (field === "space" && !can("publish") ? ` ${t("voll.bestaetigen")}` : "");

/** Warum lässt sich etwas nicht speichern? Für jeden Ort ausser der Zeile unter dem Kopf. */
export function reasonOf(t, error) {
  if (!isAccountFull(error)) return errorText(error);
  return error.field === "space" ? `${t("lage.voll")} ${helpFor(t, error)}` : helpFor(t, error);
}

/** Speichert den Vorschlag als Datei, zum Beispiel wenn er lange nicht ins Konto kommt. */
export function downloadCopy({ title, content }) {
  const address = URL.createObjectURL(new Blob([JSON.stringify({ title, draft: content }, null, 2)], { type: "application/json" }));
  const link = el("a", { href: address, download: `${title || "openahv"}.json` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
}

/**
 * Was ist gerade anders? Null heisst: nichts.
 * @returns {null | { name: string, title: string, text: string, actions: { label: string, run?: () => void, href?: string }[] }}
 */
export function situationOf(t, draft, { takeOver, revive, toList, compare }) {
  const { gone, readOnly, problem, place } = draft.state;
  const where = place === "device" ? "geraet" : "fenster";
  const copy = { label: t("lage.kopie"), run: () => downloadCopy(draft) };
  if (gone)
    return {
      name: "papierkorb",
      title: t("lage.papierkorb"),
      text: t("lage.papierkorb_text"),
      actions: [
        { label: t("lage.zurueckholen"), run: revive },
        { label: t("lage.zur_liste"), run: toList },
      ],
    };
  if (readOnly)
    return { name: "anderswo", title: t("lage.anderswo"), text: t("lage.anderswo_text"), actions: [{ label: t("lage.hier_weiter"), run: takeOver }] };
  if (SIGN_IN.has(problem?.code))
    return {
      name: `sitzung_${where}`,
      title: t("lage.sitzung"),
      text: t(`lage_sitzung.${where}`),
      actions: [{ label: t("lage.anmelden"), href: "/anmelden" }],
    };
  if (isAccountFull(problem))
    return {
      name: `voll_${problem.field}_${where}`,
      title: t("lage.voll"),
      text: `${t(`lage_voll.${where}`)} ${helpFor(t, problem)}`,
      actions: [
        { label: t("lage.versuchen"), run: () => draft.resume() },
        { label: t("lage.zur_liste"), run: toList },
      ],
    };
  if (REFUSED.has(problem?.code)) return { name: "abgelehnt", title: t("lage.abgelehnt"), text: errorText(problem), actions: [copy] };
  if (problem && ["blocked", "not_allowed"].includes(problem.code))
    return { name: "gesperrt", title: t("lage.gesperrt"), text: errorText(problem), actions: [copy] };
  if (problem)
    return {
      name: `offline_${where}`,
      title: t("lage.offline"),
      text: t(`lage_offline.${where}`),
      actions: [{ label: t("lage.versuchen"), run: () => draft.resume() }, copy],
    };
  const { length } = draft.conflicts;
  if (length)
    return {
      name: `streit_${length}`,
      title: t("lage.streit"),
      text: length === 1 ? t("lage.streit_eine") : t("lage.streit_mehrere", { zahl: length }),
      actions: [{ label: t("lage.ansehen"), run: compare }],
    };
  return null;
}

/** Zeichnet die Zeile. `host` steht immer da, denn ein Vorleseprogramm liest nur vor, was in einem Platz erscheint, den es schon kennt. */
export function showSituation(host, situation) {
  if (host.dataset.name === (situation?.name ?? "")) return;
  host.dataset.name = situation?.name ?? "";
  clear(host);
  host.hidden = situation === null;
  if (situation === null) return;
  const { title, text, actions } = situation;
  host.append(
    el("b", {}, title),
    " ",
    el("span", {}, text),
    el(
      "span",
      { class: "a-actions" },
      actions.map(({ label, run, href }) =>
        href
          ? el("a", { class: "knopf-leise p-small", href, target: "_blank", rel: "noopener" }, label)
          : el("button", { type: "button", class: "knopf-leise p-small", onclick: run }, label),
      ),
    ),
  );
}

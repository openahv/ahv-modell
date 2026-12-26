// Das Fenster «Teilen» der Werkstatt: wer das lesen kann, der geheime Link und das Veröffentlichen. Die Formulare darin kommen von 131.

import { announce, el, openDialog } from "../bausteine.js";
import { blockedBy } from "./regeln.js";
import { computeValues, loadOffers, MissingSeries } from "./stand.js";

const LARGEST = 195_000; // Zeichen. So viele Zahlen nimmt der Server je Fassung, mit etwas Luft für das Modell und den Tag

/** Die Nummern der Folien, auf denen noch eine Grafik oder Zahl fehlt. */
export const unfinished = (slides, offers) =>
  slides.flatMap((slide, index) => {
    const wanted = { chart: [slide.chart], two_charts: slide.charts, number: [slide.number] }[slide.layout] ?? [];
    const isMissing = (one) => !one || (Array.isArray(one.series) && blockedBy(one, offers) !== null);
    return wanted.some(isMissing) ? [index + 1] : [];
  });

/**
 * Warum sich das noch nicht veröffentlichen lässt, als Satz. Sonst reichte jemand etwas ein, das im Team niemand rechnen und darum niemand freigeben kann.
 * @returns {Promise<string | null>}
 */
export async function obstacle(t, { kind, content }) {
  const offers = await loadOffers();
  if (kind === "deck") {
    const gaps = unfinished(content.slides, offers);
    if (gaps.length) return gaps.length === 1 ? t("weitergeben.folie", { nummer: gaps[0] }) : t("weitergeben.folien", { nummern: gaps.join(", ") });
  } else if (blockedBy(content, offers) !== null) return t("weitergeben.unfertig");
  try {
    const { series } = await computeValues(content);
    return JSON.stringify(series).length > LARGEST ? t("weitergeben.zu_gross") : null;
  } catch (error) {
    if (!(error instanceof MissingSeries)) throw error;
    return t("weitergeben.fehlt");
  }
}

/**
 * @param {(key: string, values?: object) => string} t aus wordsFor()
 * @param {object} draft das offene Dokument, aus arbeitsplatz/speichern.js
 */
export async function openSharing(t, draft) {
  // Der Server kennt nur, was bei ihm liegt. Zuerst geht darum alles ins Konto.
  await draft.send();
  await draft.refresh();
  if (draft.state.place !== "account" || draft.card === null) {
    announce(t(draft.revision === 0 && draft.state.problem === null ? "weitergeben.leer" : "kopf.zuerst_speichern"));
    return;
  }
  const { showShare, showSubmit } = await import("../vorschlaege/einreichen.js");
  const item = { ...draft.card, title: draft.title, draft: draft.content, revision: draft.revision };
  const [share, submit] = [el("div", {}), el("div", {})];
  const drawShare = () => showShare(share, item);
  const parts = [el("h3", {}, t("weitergeben.wer_liest")), share, el("h3", {}, t("weitergeben.veroeffentlichen")), submit];
  const dialog = openDialog(t("weitergeben.titel"), parts, { keep: true, onClose: () => draft.refresh() });
  const drawSubmit = async () => {
    const problem = await obstacle(t, { kind: item.kind, content: item.draft });
    if (problem === null) await showSubmit(submit, item, { level: 4, onChange: drawShare, onDone: () => dialog.close() });
    else submit.append(el("p", { class: "hinweis" }, problem));
  };
  await Promise.all([drawShare(), drawSubmit()]);
}

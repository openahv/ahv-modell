// Das Fenster «Teilen» der Werkstatt: wer das lesen kann, der geheime Link und das Veröffentlichen. Die Formulare darin kommen von 131.

import { announce, el, openDialog } from "../bausteine.js";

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
  await Promise.all([drawShare(), showSubmit(submit, item, { level: 4, onChange: drawShare, onDone: () => dialog.close() })]);
}

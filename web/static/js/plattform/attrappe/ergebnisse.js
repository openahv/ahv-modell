// Nachgestellt: was das Team nachrechnet. Gehört dem Baustein «ergebnisse» (131).

import { list, Refusal } from "../attrappe.js";
import { basisOf } from "./oeffentlich.js";

export const handlers = {
  getComputeQueue: ({ state }) =>
    list(
      state.documents.flatMap((document) =>
        document.editions
          .filter((edition) => edition.state === "waiting" && edition.result === null)
          .map((edition) => ({
            code: document.code,
            number: edition.number,
            kind: document.kind,
            basis: basisOf(document, edition),
            card_before: edition.card,
            input: edition.content,
          })),
      ),
    ),
  saveResult({ state, path, body }) {
    const document = state.documents.find((entry) => entry.code === path.code);
    const edition = document?.editions.find((entry) => entry.number === Number(path.number));
    if (!edition) throw new Refusal("not_found");
    if (body.basis !== basisOf(document, edition) || !["waiting", "public"].includes(edition.state)) throw new Refusal("conflict");
    if (!body.calibration.length) throw new Refusal("invalid", { field: "calibration" });
    // Grafik und Vortrag haben keine Karte, dort zählen die gezeigten Werte
    const numbers = ({ card, result }) => JSON.stringify(card ? card.fund_months : (result?.series ?? null));
    const isStored = Boolean(edition.card ?? edition.result);
    const differs = isStored && numbers(edition) !== numbers(body);
    if (isStored && differs !== (body.correction !== undefined)) throw new Refusal("conflict");
    Object.assign(edition, { card: body.card, result: body.result, ...(differs ? { corrected_at: new Date().toISOString() } : {}) });
  },
};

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
    Object.assign(edition, { card: body.card, result: body.result });
  },
};

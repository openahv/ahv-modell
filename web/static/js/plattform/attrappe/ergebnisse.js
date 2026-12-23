// Nachgestellt: was das Team nachrechnet. Gehört dem Baustein «ergebnisse» (131).

import { list, Refusal } from "../attrappe.js";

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
            content: edition.content,
            basis: "0".repeat(64),
            why: "waiting",
          })),
      ),
    ),
  saveResult({ state, path, body }) {
    const edition = state.documents.find((document) => document.code === path.code)?.editions.find((entry) => entry.number === Number(path.number));
    if (!edition) throw new Refusal("not_found");
    Object.assign(edition, { card: body.card, result: body.result });
  },
};

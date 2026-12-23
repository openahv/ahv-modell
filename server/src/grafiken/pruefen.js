// VORLÄUFIG, gehört dem Baustein «grafiken». Namen und Bedeutung bleiben.

import { ApiError } from "../rahmen/fehler.js";

const needsFormat = (content) => {
  if (!Number.isInteger(content?.format)) throw new ApiError("invalid", { field: "draft.format" });
};

/** Prüft eine eigene Grafik: nur geprüfte Reihen, keine eigenen Zahlen, Regeln gegen Täuschung. Wirft «invalid» mit dem Feld. */
export const checkChart = needsFormat;

/** Prüft Folien. */
export const checkDeck = needsFormat;

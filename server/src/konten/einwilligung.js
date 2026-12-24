// Das ausdrückliche Ja (Art. 6 Abs. 7 DSG). Es gilt für einen bestimmten Wortlaut. Ändert sich ein Text, bekommt er eine neue Kennung, hier und auf der
// Seite (web/texts/de/plattform/konten.yaml). Ein Ja zu einem alten Wortlaut nimmt der Server nicht an, ein Test vergleicht beide.

import { clock, random } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";

export const WORDING = { account: "2027-01", publish: "2027-01" };

/** Wirft «consent_missing», wenn das Ja nicht zum heutigen Wortlaut gehört. */
export function checkWording(purpose, textVersion) {
  if (textVersion !== WORDING[purpose]) throw new ApiError("consent_missing", { field: "consent" });
}

/** Der Schritt, der ein Ja festhält. Gehört in dasselbe Bündel wie das, wozu es gilt. */
export const consentStep = ({ id = random.id(), memberId, purpose, object = null, textVersion, givenAt = clock.now() }) => [
  "INSERT INTO consent (id, member_id, purpose, object, text_version, given_at) VALUES (?, ?, ?, ?, ?, ?)",
  id,
  memberId,
  purpose,
  object,
  textVersion,
  givenAt,
];

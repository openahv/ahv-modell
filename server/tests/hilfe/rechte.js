// Wer darf was? Eine einzige Erwartung für den Server und für den nachgestellten Server im Browser, damit sich beide gleich verhalten.

/** Zehn Arten, da zu sein. */
export const ROLES = {
  niemand: null,
  "erster Schritt": { id: "neu", member: { factor: "none" }, session: { full: false } },
  "ohne zweiten Faktor": { id: "halb", member: {}, session: { full: false } },
  Konto: { id: "konto", member: {}, session: {} },
  "bestätigte Person": { id: "person", member: { verified: true }, session: {} },
  "bestätigte Person, Faktor alt": { id: "person2", member: { verified: true }, session: { fresh: false } },
  Team: { id: "team", member: { role: "team" }, session: {} },
  "Team, Faktor alt": { id: "team2", member: { role: "team" }, session: { fresh: false } },
  Gesperrt: { id: "gesperrt", member: { verified: true, status: "blocked" }, session: {} },
  "Gesperrtes Team": { id: "gesperrt2", member: { role: "team", status: "blocked" }, session: {} },
};

/** Was gelten muss: «erreicht» oder das Wort des Fehlers. Von Hand aus den Regeln der Schnittstelle abgeleitet und nicht aus dem Code des Kerns. */
export function expected(call, person, stage) {
  if (call.stage > stage) return "not_found";
  if (call.right === "service") return "not_signed_in";
  const right = call.publicFrom && stage < call.publicFrom ? "member" : call.right;
  if (right === "visitor") return "erreicht";
  if (!person) return "not_signed_in";
  const { member, session } = person;
  if (right !== "first_step" && session.full === false) return "factor_missing";
  if (member.status === "blocked" && !call.whenBlocked) return "blocked";
  if (right === "verified" && !member.verified) return "not_verified";
  if (right === "team" && member.role !== "team") return "not_allowed";
  const mayFirst = right === "first_step" && member.factor === "none";
  if (call.fresh && !mayFirst && (session.full === false || session.fresh === false)) return "fresh_factor_needed";
  return "erreicht";
}

// Die sieben Regeln, gegen die ein Inhalt oder ein Profil verstossen kann, mit den Namen der Anker auf /regeln. Der Server nimmt keine andere, denn die Regel
// steht im Protokoll und in der Mail an die Person. Ein Test vergleicht sie mit der Seite und mit vorschlaege/worte.js.

export const RULES = ["respekt", "herabsetzung", "privat", "taeuschung", "werbung", "interessen", "gesetz"];

/** Welche Regel zu einem gemeldeten Grund meistens passt. Das Team kann eine andere wählen. */
export const RULE_FOR = { insult: "respekt", threat: "respekt", private_data: "privat", identity: "taeuschung", unlawful: "gesetz" };

// Was als Grund im Protokoll steht, wenn das Team keinen eigenen Satz schreibt. Bei diesen Handlungen ist der Grund fast immer derselbe, und niemand soll ihn
// tippen müssen. Browser und Server lesen dieselbe Liste. Bei allen anderen schreibt ihn ein Mensch, oder er steht in der Regel.

const CHECKED_AGAIN = "nochmals geprüft, keine Regel verletzt";

export const FIXED = {
  "edition.approve": "Zahlen nachgerechnet, keine Regel verletzt",
  "edition.show": CHECKED_AGAIN,
  "edition.statement": "eine erwähnte Person nimmt Stellung",
  "edition.statement_gone": "die Stellungnahme gilt nicht mehr",
  "edition.text_ok": "neuen Text gelesen, keine Regel verletzt",
  "draft.open": CHECKED_AGAIN,
  "draft.read": "um die Meldung zu prüfen",
  "account.reject": "der Beleg genügt nicht",
  "account.show": CHECKED_AGAIN,
  "account.text_ok": "neuen Text gelesen, keine Regel verletzt",
  "account.rename": "neuen Namen geprüft",
  "account.accept_invitation": "mit dem Link aus der Einladung",
  "invitation.create": "Konto für eine Fachperson",
  "invitation.cancel": "vor dem Einlösen zurückgenommen",
};

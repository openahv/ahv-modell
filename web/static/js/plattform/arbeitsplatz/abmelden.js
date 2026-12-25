// Vor dem Abmelden: Was noch nicht im Konto ist, geht jetzt hinein. Geht es nicht, fragt die Seite nach, denn mit dem Abmelden verschwindet es vom Gerät.

import { isPreview } from "../api.js";
import { askYesNo, ready } from "../bausteine.js";
import { session } from "../sitzung.js";
import { textsOf } from "../texte.js";
import { countUnsent, keepOthers } from "./geraet.js";
import { sendOpen } from "./speichern.js";

/** @returns {Promise<boolean>} true, wenn nichts verloren geht oder die Person sich trotzdem abmelden will */
export async function mayLeave() {
  const [open, member] = await Promise.all([sendOpen(), session().catch(() => null)]);
  if (open + (member ? await countUnsent(member.id) : 0) > 0) {
    const [t] = await Promise.all([textsOf("arbeitsplatz"), ready()]);
    if (!(await askYesNo(t("abmelden.titel"), t("abmelden.text"), { yes: t("abmelden.trotzdem"), danger: true }))) return false;
  }
  if (member && !isPreview()) await keepOthers(member.id).catch(() => {});
  return true;
}

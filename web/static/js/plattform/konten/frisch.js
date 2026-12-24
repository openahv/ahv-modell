// Vor heiklen Schritten zeigt die Person nochmals, dass sie es ist. api.js ruft es auf, wenn der Server «fresh_factor_needed» sagt, und sendet danach
// dieselbe Anfrage nochmals. Zuerst kommt der Weg, den die Person eingerichtet hat, bei beiden der Passkey.

import { call } from "../api.js";
import { el, openDialog, ready } from "../bausteine.js";
import { textsOf } from "../texte.js";
import { canPasskey, showPasskey } from "./passkey.js";
import { codeField, formOf, withDevice } from "./teile.js";

/** @returns {Promise<boolean>} false: Die Person hat abgebrochen */
export async function freshFactor() {
  await ready();
  const t = await textsOf("konten");
  // Ein gesperrtes Konto darf seine Liste nicht lesen, seine Daten aber herunterladen. Dann stehen beide Wege da.
  const factors = await call("GET", "/account/factors").catch(() => ({ passkeys: [null], app: true }));
  return new Promise((resolve) => {
    let shown = false;
    const refresh = async (proof) => {
      await call("POST", "/session/refresh", proof);
      shown = true;
      dialog.close();
    };
    const device =
      factors.passkeys.length > 0 && canPasskey()
        ? formOf(null, t("anmelden.passkey"), (form) => withDevice(t, form, async () => refresh({ response: await showPasskey() })))
        : null;
    const code = codeField(t("app.code"), { hint: t("app.code_hinweis") });
    const app = factors.app ? formOf(code.node, t("schritt.weiter"), () => refresh({ code: code.read() })) : null;
    const dialog = openDialog(
      t("frisch.titel"),
      [el("p", {}, t("frisch.text")), device, device && app ? el("p", { class: "p-or" }, t("anmelden.oder")) : null, app],
      { keep: true, onClose: () => resolve(shown) },
    );
    (device?.querySelector("button") ?? code.input).focus();
  });
}

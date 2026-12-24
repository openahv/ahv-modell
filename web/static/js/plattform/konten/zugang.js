// Den Zugang einrichten: Passkey, oder Passwort mit App, und die zehn Ersatzcodes. Beim Eröffnen, nach einem verlorenen Gerät und später im Konto ist es
// derselbe Weg. Jede Funktion gibt einen Knoten zurück und ruft `done` auf, wenn es geklappt hat.

import { call } from "../api.js";
import { copyText, el, patiently } from "../bausteine.js";
import { formatDay } from "../zahlen.js";
import { makePasskey } from "./passkey.js";
import { qrPicture } from "./qr.js";
import { codeField, explain, formOf, passwordField, quietButton, saveFile, withDevice } from "./teile.js";

/** Ein Knopf. Den Rest fragt das Gerät. */
export const passkeyForm = (t, done, label = t("zugang.passkey_knopf")) =>
  formOf(null, label, async (form) => {
    const factors = await withDevice(t, form, async () => call("POST", "/account/factors/passkey", { name: "", response: await makePasskey() }));
    if (factors) done(factors);
  });

/** Ein neues Passwort. `email` steht unsichtbar im Formular, damit der Passwortspeicher weiss, wozu es gehört. */
export function passwordForm(t, { email = "", label = t("schritt.weiter") } = {}, done) {
  const password = passwordField(t, t("passwort.neu"), { hint: t("passwort.hinweis"), isNew: true });
  const owner = el("input", { type: "text", autocomplete: "username", value: email, readonly: true, hidden: true });
  return formOf([owner, password.node], label, async (form) => {
    try {
      await call("PATCH", "/account", { password: password.input.value });
    } catch (error) {
      explain(form, error, "invalid", t("passwort.zu_einfach"));
      return;
    }
    done();
  });
}

const inFours = (text) => text.replace(/\s/g, "").replace(/(.{4})(?=.)/g, "$1 ");

/** Die App mit dem Schlüssel verbinden. Gültig wird sie mit dem ersten richtigen Code. */
export function appForm(t, done) {
  const host = el("div", {});
  patiently(
    host,
    () => call("POST", "/account/factors/totp/start"),
    ({ secret, uri }) => {
      const code = codeField(t("app.code"), { hint: t("app.code_hinweis") });
      return [
        el(
          "ol",
          { class: "p-plain-steps" },
          el("li", {}, t("app.oeffnen")),
          el(
            "li",
            {},
            t("app.bild"),
            el("div", { class: "p-qr-place" }, qrPicture(uri, t("app.bild_name"))),
            el("p", {}, el("a", { href: uri }, t("app.hier_oeffnen"))),
            el("details", {}, el("summary", {}, t("app.von_hand")), el("p", {}, el("code", { class: "p-secret" }, inFours(secret)))),
          ),
          el("li", {}, t("app.eintippen")),
        ),
        formOf(code.node, t("schritt.weiter"), async () => done(await call("POST", "/account/factors/totp", { code: code.read() }))),
      ];
    },
  );
  return host;
}

/** Zehn neue Ersatzcodes. Man sieht sie nur dieses eine Mal, darum fragt die Seite, ob sie abgelegt sind. */
export function recoveryCodes(t, { email = "", label = t("schritt.weiter") } = {}, done) {
  const host = el("div", {});
  patiently(
    host,
    () => call("POST", "/account/factors/recovery"),
    ({ codes }) => {
      const what = t("codes.wofuer", { mail: email, datum: formatDay(new Date().toISOString()) });
      const text = `${what}\n\n${codes.map((entry, index) => `${String(index + 1).padStart(2)}  ${entry}`).join("\n")}\n\n${t("codes.datei")}\n`;
      const safe = el("input", { type: "checkbox", required: true });
      return [
        el(
          "div",
          { class: "p-codes" },
          el("p", {}, what),
          el(
            "ol",
            {},
            codes.map((entry) => el("li", {}, el("code", {}, entry))),
          ),
        ),
        el(
          "div",
          { class: "p-buttons" },
          quietButton(t("codes.laden"), () => saveFile("openahv-ersatzcodes.txt", text)),
          quietButton(t("codes.drucken"), () => window.print()),
          quietButton(t("codes.kopieren"), () => copyText(text)),
        ),
        formOf(el("label", { class: "p-check" }, safe, el("span", {}, t("codes.abgelegt"))), label, async () => done()),
      ];
    },
  );
  return host;
}

// Den Zugang einrichten: Passkey, oder Passwort mit App, und die zehn Ersatzcodes. Beim Eröffnen, nach einem verlorenen Gerät und später im Konto ist es
// derselbe Weg. Jede Funktion gibt einen Knoten zurück und ruft `done` auf, wenn es geklappt hat.
//
// `before` fragt vor jedem Senden, ob es hier noch weitergeht. Sagt es false, zeigt die Seite schon etwas anderes.

import { call } from "../api.js";
import { copyText, el, patiently } from "../bausteine.js";
import { formatDay } from "../zahlen.js";
import { makePasskey } from "./passkey.js";
import { qrPicture } from "./qr.js";
import { codeField, explain, formOf, passwordField, quietButton, saveFile, withDevice } from "./teile.js";

const always = async () => true;

/** Ein Knopf. Den Rest fragt das Gerät. */
export const passkeyForm = (t, done, { before = always } = {}) =>
  formOf(null, t("zugang.passkey_knopf"), async (form) => {
    if (!(await before())) return;
    const factors = await withDevice(t, form, async () => call("POST", "/account/factors/passkey", { name: "", response: await makePasskey() }));
    if (factors) await done(factors);
  });

/** Ein neues Passwort. `email` steht unsichtbar im Formular, damit der Passwortspeicher weiss, wozu es gehört. */
export function passwordForm(t, { email = "", label = t("schritt.weiter"), before = always } = {}, done) {
  const password = passwordField(t, t("passwort.neu"), { hint: t("passwort.hinweis"), isNew: true });
  const owner = el("input", { type: "text", autocomplete: "username", value: email, readonly: true, hidden: true });
  return formOf([owner, password.node], label, async (form) => {
    if (!(await before())) return;
    try {
      await call("PATCH", "/account", { password: password.input.value });
    } catch (error) {
      explain(form, error, "invalid", t("passwort.zu_einfach"));
      return;
    }
    await done();
  });
}

const inFours = (text) => text.replace(/\s/g, "").replace(/(.{4})(?=.)/g, "$1 ");

/** Die App mit dem Schlüssel verbinden. Gültig wird sie mit dem ersten richtigen Code. */
export function appForm(t, done, { before = always } = {}) {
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
            el(
              "details",
              {},
              el("summary", {}, t("app.von_hand")),
              el("p", {}, t("app.von_hand_text")),
              el(
                "p",
                { class: "p-copy" },
                el("code", { class: "p-secret" }, inFours(secret)),
                quietButton(t("codes.kopieren"), () => copyText(secret)),
              ),
            ),
          ),
          el("li", {}, t("app.eintippen")),
        ),
        formOf(code.node, t("schritt.weiter"), async () => {
          if (await before()) await done(await call("POST", "/account/factors/totp", { code: code.read() }));
        }),
      ];
    },
  );
  return host;
}

/** Sagt dem Server, dass die Ersatzcodes von `made_at` abgelegt sind. Bis dahin erinnert das Konto daran. */
const keep = (t, made_at, done) => async (form) => {
  try {
    await call("PUT", "/account/factors/recovery", { made_at });
  } catch (error) {
    explain(form, error, "conflict", t("codes.andere"));
    return;
  }
  await done();
};

/**
 * Zehn neue Ersatzcodes. Man sieht sie nur dieses eine Mal, darum fragt die Seite, ob sie abgelegt sind.
 * @param {{ label?: string, cancel?: () => void }} more cancel: Solange keine da sind, kann man es bleiben lassen. Danach nicht mehr, denn die alten sind weg
 */
export function recoveryCodes(t, { label = t("schritt.weiter"), cancel = null } = {}, done) {
  const host = el("div", {});
  const leave = cancel && quietButton(t("fenster.abbrechen"), cancel);
  patiently(
    host,
    async () => {
      const { email, recovery_codes_left: old } = await call("GET", "/account/factors"); // zuerst, damit danach nichts mehr schiefgeht
      return { email, old, ...(await call("POST", "/account/factors/recovery")) };
    },
    ({ email, old, codes, made_at }) => {
      leave?.remove();
      const what = t("codes.wofuer", { mail: email, datum: formatDay(made_at) });
      const text = `${what}\n\n${codes.join("\n")}\n\n${t("codes.datei")}\n`;
      const safe = el("input", { type: "checkbox", required: true });
      return [
        old > 0 ? el("p", { class: "hinweis" }, t("codes.alte_weg")) : null,
        el(
          "div",
          { class: "p-codes" },
          el("p", {}, what),
          el(
            "ul",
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
        formOf(el("label", { class: "p-check" }, safe, el("span", {}, t("codes.abgelegt"))), label, keep(t, made_at, done)),
      ].filter(Boolean); // ohne alte Codes stünde sonst «null» auf der Seite
    },
  );
  return [host, leave].filter(Boolean);
}

/** Wer die Seite verlor, bevor die Codes abgelegt waren, hat vielleicht keinen. Nochmals zeigen kann sie niemand. */
export const askIfKept = (t, made_at, { done, renew }) =>
  formOf(el("p", {}, t("codes.offen")), t("codes.ja_abgelegt"), keep(t, made_at, done), quietButton(t("codes.neu"), renew));

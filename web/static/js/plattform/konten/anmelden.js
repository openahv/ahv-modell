// Anmelden: mit Passkey ein Klick, sonst Mail, Passwort und der Code aus der App. Dazu die drei Wege, wenn etwas fehlt: zu viele falsche Versuche, Passwort
// vergessen, Gerät verloren. Ob es zu einer Adresse ein Konto gibt, sagt die Seite nie.

import { call } from "../api.js";
import { announce, el, errorText, field, fromStage, showError, startPage } from "../bausteine.js";
import { forgetSignIn, session } from "../sitzung.js";
import { canPasskey, showPasskey } from "./passkey.js";
import {
  codeField,
  explain,
  formOf,
  hasPage,
  linkButton,
  mailInput,
  passwordField,
  progress,
  quietButton,
  signOut,
  targetAfter,
  turnTo,
  welcome,
  withDevice,
} from "./teile.js";

function show({ t, member, place }) {
  const wanted = new URLSearchParams(location.hash.slice(1)).get("weiter");
  let own = false;
  let address = ""; // bleibt beim Wechsel zwischen den Ansichten stehen

  async function isIn() {
    welcome(own);
    const person = await session({ renew: true });
    if (person) location.replace(targetAfter(person, wanted));
    else turnTo(place, t("anmelden.titel"), el("p", { class: "hinweis", role: "alert" }, t("anmelden.ohne_cookie")), back());
  }
  /** @param {boolean} [lost] mit einem Ersatzcode hinein. Läuft der erste Schritt nochmals ab, braucht es wieder einen */
  const setUpAgain = (email, lost = false) => {
    progress.keep({ step: "zugang", email, again: true, lost });
    location.assign("/konto-erstellen");
  };

  // ---- Anmelden -----------------------------------------------------------------------------------------------------------------------------------
  function start(notice = null) {
    const mine = el("input", { type: "checkbox", checked: own, onchange: () => (own = mine.checked) });
    const device = canPasskey()
      ? formOf(null, t("anmelden.passkey"), async (form) => {
          const state = await withDevice(t, form, async () =>
            call("POST", "/session/passkey", { response: await showPasskey(), own_device: own }).catch((error) =>
              explain(form, error, "sign_in_failed", t("passkey.unknown")),
            ),
          );
          if (state) await isIn();
        })
      : null;
    turnTo(
      place,
      t("anmelden.titel"),
      typeof notice === "string" ? el("p", { class: "hinweis", role: "status" }, notice) : null,
      // In Stufe 1 hat nur das Team ein Konto, und dort gelten kürzere Zeiten
      el(
        "label",
        { class: "p-check" },
        mine,
        el("span", {}, t("anmelden.mein_geraet"), el("small", {}, t(fromStage(2) ? "anmelden.mein_geraet_text" : "anmelden.mein_geraet_team"))),
      ),
      device,
      device ? el("p", { class: "p-or" }, t("anmelden.oder")) : null,
      passwordPart(),
      el(
        "ul",
        { class: "p-links" },
        el("li", {}, linkButton(t("vergessen.link"), forgotten), el("small", {}, t("vergessen.link_text"))),
        el("li", {}, linkButton(t("verloren.link"), lost), el("small", {}, t("verloren.link_text"))),
        el("li", {}, el("a", { href: "/konto-erstellen" }, t("anmelden.noch_kein_konto"))),
      ),
    );
  }

  function passwordPart() {
    const mail = mailInput(address);
    mail.autocomplete = "username";
    const readAddress = () => (address = mail.value.trim());
    mail.addEventListener("input", readAddress);
    const password = passwordField(t, t("passwort.feld"));
    const code = codeField(t("entsperren.code"), { name: "mail_code" });
    const host = el("div", {}); // Platz für den Code aus der Mail, falls jemand zu oft falsch getippt hat
    const form = formOf([field(t("mail.feld"), mail, { name: "email" }), password.node, host], t("schritt.weiter"), async () => {
      let state;
      readAddress(); // Nicht jeder Passwortspeicher meldet, dass er etwas eingetragen hat
      try {
        state = await call("POST", "/session", {
          email: address,
          password: password.input.value,
          own_device: own,
          ...(code.node.isConnected ? { mail_code: code.read() } : {}),
        });
      } catch (error) {
        if (error.code === "too_many" && !code.node.isConnected) offerCode();
        throw error;
      }
      if (state.needs.includes("set_up_factor")) setUpAgain(address);
      else askApp();
    });
    // Vielleicht hat jemand anderes falsche Passwörter probiert. Die echte Person kommt mit einem Code aus der Mail trotzdem hinein
    function offerCode() {
      host.replaceChildren(el("div", { class: "hinweis" }, el("p", {}, t("entsperren.text")), quietButton(t("mail.senden"), send)));
    }
    async function send() {
      await call("POST", "/session/code", { email: address, purpose: "unlock" }).then(
        () => {
          host.replaceChildren(el("p", { class: "hinweis", role: "status" }, t("mail.unterwegs")), code.node);
          code.input.focus();
        },
        (error) => host.replaceChildren(el("p", { class: "p-error", role: "alert" }, errorText(error))),
      );
    }
    return form;
  }

  function askApp() {
    const code = codeField(t("app.code"), { hint: t("app.code_hinweis") });
    turnTo(
      place,
      t("app.zweiter_schritt"),
      formOf(
        code.node,
        t("anmelden.fertig"),
        async () => {
          try {
            await call("POST", "/session/second-factor", { code: code.read() });
          } catch (error) {
            if (error.code === "not_signed_in") {
              start(t("anmelden.nochmals"));
              return;
            }
            // Kam nur die Antwort von vorhin nie an, ist die Person schon angemeldet
            const now = error.code === "invalid" ? await call("GET", "/session") : null;
            if (now?.stage !== "full") throw error;
          }
          await isIn();
        },
        quietButton(t("fenster.zurueck"), start),
      ),
      el("p", {}, linkButton(t("verloren.link"), lost)),
    );
    code.input.focus();
  }

  // ---- Wenn etwas fehlt ---------------------------------------------------------------------------------------------------------------------------
  const back = () => quietButton(t("fenster.zurueck"), start);
  /** Ein Feld für die Mail, und danach steht da, dass etwas unterwegs ist. */
  function mailForm(send, next) {
    const mail = mailInput(address);
    return formOf(
      field(t("mail.feld"), mail, { name: "email" }),
      t("mail.senden_kurz"),
      async () => {
        address = mail.value.trim();
        await send();
        next();
      },
      back(),
    );
  }

  function forgotten() {
    turnTo(
      place,
      t("vergessen.titel"),
      el("p", {}, t("vergessen.text")),
      mailForm(
        () => call("POST", "/password/forgot", { email: address }),
        () => turnTo(place, t("vergessen.titel"), el("p", { class: "hinweis", role: "status" }, t("vergessen.unterwegs")), back()),
      ),
    );
  }

  function lost() {
    turnTo(
      place,
      t("verloren.titel"),
      el("p", {}, t("verloren.text")),
      mailForm(askLostCode, lostCode),
      el("details", {}, el("summary", {}, t("verloren.kein_code")), el("p", {}, t("verloren.kein_code_text")), writeToTeam()),
    );
  }
  const writeToTeam = () => (hasPage("/meldung") ? el("p", {}, el("a", { href: "/meldung" }, t("verloren.schreiben"))) : null);
  const askLostCode = () => call("POST", "/session/code", { email: address, purpose: "recovery" });
  function lostCode(notice = null) {
    const code = codeField(t("code.feld"), { name: "mail_code" });
    const spare = el("input", { autocomplete: "off", autocapitalize: "characters", spellcheck: "false", maxlength: 20 });
    const form = formOf(
      [code.node, field(t("verloren.ersatzcode"), spare, { hint: t("verloren.ersatzcode_hinweis"), name: "recovery_code" })],
      t("schritt.weiter"),
      async () => {
        const recovery_code = spare.value.trim();
        try {
          await call("POST", "/session/recovery", { email: address, mail_code: code.read(), recovery_code });
        } catch (error) {
          if (error.code === "code_wrong" && error.field === "recovery_code")
            showError(form, error, t(recovery_code ? "verloren.ersatzcode_falsch" : "verloren.ersatzcode_fehlt"));
          else if (error.code === "too_many" && error.field === "email") showError(form, error, t("verloren.warten"));
          else if (error.code === "blocked")
            turnTo(place, t("verloren.titel"), el("p", { class: "hinweis wichtig" }, t("verloren.gesperrt")), writeToTeam());
          else throw error;
          return;
        }
        setUpAgain(address, recovery_code !== "");
      },
      back(),
    );
    const again = async () => {
      try {
        await askLostCode();
        lostCode(t("code.nochmals_gesendet"));
      } catch (error) {
        showError(form, error);
      }
    };
    turnTo(
      place,
      t("verloren.titel"),
      el("p", { class: "hinweis", role: "status" }, notice ?? t("mail.unterwegs")),
      form,
      el("p", { class: "p-hint" }, linkButton(t("code.nochmals"), again)),
      el("p", { class: "p-hint" }, t("verloren.danach")),
    );
    code.input.focus();
  }

  if (!member) {
    start();
    return;
  }
  // Schon angemeldet, zum Beispiel über einen alten Link. Kommt das Abmelden nicht an, ist die Person noch angemeldet, und das soll sie wissen
  const leave = async () => {
    // Mit dem Abmelden verschwindet vom Gerät, was noch nicht im Konto ist. Darum zuerst fragen, wie beim Knopf oben auf jeder Seite
    const { mayLeave } = await import("../arbeitsplatz/abmelden.js").catch(() => ({ mayLeave: () => true })); // ohne Leitung meldet sich gleich das Abmelden
    if (!(await mayLeave())) return;
    try {
      await signOut();
    } catch (error) {
      announce(errorText(error));
      return;
    }
    forgetSignIn({ signedOut: true });
    start();
  };
  turnTo(
    place,
    t("anmelden.titel"),
    el("p", {}, t("anmelden.schon", { name: member.name })),
    el(
      "div",
      { class: "p-buttons" },
      el("a", { class: "knopf", href: targetAfter(member, wanted) }, t("schritt.weiter")),
      quietButton(t("anmelden.jemand_anderes"), leave),
    ),
  );
}

const page = await startPage("konten");
if (page) show(page);

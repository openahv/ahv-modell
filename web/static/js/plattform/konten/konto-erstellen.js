// Ein Konto in vier Schritten: Mail mit Einwilligung, Code aus der Mail, Zugang mit Ersatzcodes, fertig. Bis Stufe 3 braucht es eine Einladung, ihr Zeichen
// steht in der Adresse nach «#». Dieselbe Seite richtet nach einem verlorenen Gerät den neuen Zugang ein (kommt von anmelden.js).
//
// Auf dem Handy geht unterwegs manches verloren: eine Antwort, die Seite beim Wechsel in die Mail, die Stunde für den ersten Schritt. Darum fragt die Seite
// im Schritt «Zugang» vor jedem Senden den Server, wo die Person steht, und macht dort weiter.

import { call } from "../api.js";
import { clear, el, errorText, field, fromStage, showError, startPage } from "../bausteine.js";
import { onSessionChange, session } from "../sitzung.js";
import { consentBox } from "./einwilligung.js";
import { canPasskey } from "./passkey.js";
import { codeField, explain, formOf, hasPage, linkButton, mailInput, progress, quietButton, turnTo, welcome } from "./teile.js";
import { appForm, askIfKept, passkeyForm, passwordForm, recoveryCodes } from "./zugang.js";

const STEPS = ["mail", "code", "zugang", "fertig"];

async function show({ t, member, place }) {
  const steps = el("ol", { class: "p-steps", "aria-label": t("schritt.alle") });
  const host = el("div", {});
  let state = progress.read();
  if (state.again) {
    // Wer vom Anmelden kommt, hat schon ein Konto. Dass hier eines entsteht, soll dann auch nicht dastehen
    const heading = document.querySelector("main h1");
    if (heading) heading.textContent = t("verloren.neuer_zugang");
    document.title = document.title.replace(/^[^·]+/, `${t("verloren.neuer_zugang")} `);
    document.querySelector("main .vorspann")?.remove();
  }
  const keep = (next) => {
    state = next;
    progress.keep(state);
  };
  const go = (step, title, ...content) => {
    const at = STEPS.indexOf(step);
    steps.replaceChildren(
      ...STEPS.map((name, index) =>
        el("li", { class: index < at ? "p-done" : null, "aria-current": index === at ? "step" : null }, t(`schritt.${name}`)),
      ),
    );
    turnTo(host, title, ...content);
  };

  // ---- 1 Mail -------------------------------------------------------------------------------------------------------------------------------------
  const begin = ({ email, consent, invitation }) => call("POST", "/account", { email, consent, ...(invitation ? { invitation } : {}) });

  async function askMail() {
    const mail = mailInput(state.email);
    const consent = await consentBox("account");
    const form = formOf(
      [field(t("mail.feld"), mail, { hint: t("mail.hinweis"), name: "email" }), consent.node],
      t("mail.senden"),
      async () => {
        const wanted = { email: mail.value.trim(), consent: { text_version: consent.text_version }, invitation: state.invitation };
        try {
          keep({ step: "code", ...wanted, ...(await begin(wanted)) });
        } catch (error) {
          if (error.code === "invitation_needed" && wanted.invitation) {
            keep({ ...state, email: wanted.email });
            comeBack(t("weiter.einladung"));
            return;
          }
          if (!(error.code === "invalid" && error.field === "email" && wanted.invitation)) throw error;
          showError(form, error, t("mail.andere_als_eingeladen"));
          return;
        }
        askCode();
      },
      el("a", { href: "/anmelden" }, t("mail.schon_da")),
    );
    go("mail", t("mail.titel"), form);
  }

  // ---- 2 Code -------------------------------------------------------------------------------------------------------------------------------------
  // Zwei Wege zu einem Code: beim Eröffnen, und wenn es das Konto schon gibt, der Zugang aber noch fehlt (`back`)
  const sendAgain = () => (state.back ? call("POST", "/session/code", { email: state.email, purpose: "recovery" }) : begin(state));
  const enter = (code) =>
    state.back
      ? call("POST", "/session/recovery", { email: state.email, mail_code: code, recovery_code: "" })
      : call("POST", "/account/confirm", { registration: state.registration, code });

  function askCode(notice = null) {
    const code = codeField(t("code.feld"), { name: state.back ? "mail_code" : "code" });
    const again = async () => {
      try {
        keep({ ...state, ...(await sendAgain()) });
        askCode(t("code.nochmals_gesendet"));
      } catch (error) {
        showError(form, error);
      }
    };
    const form = formOf(code.node, t("schritt.weiter"), async () => {
      try {
        await enter(code.read());
      } catch (error) {
        explain(form, error, "code_wrong", t(error.field === "recovery_code" ? "weiter.hat_zugang" : "fehler.code_wrong"));
        return;
      }
      keep({ step: "zugang", again: state.again, email: state.email });
      setUp();
    });
    go(
      "code",
      t("code.titel"),
      el("p", {}, t("code.text", { mail: state.email })),
      notice ? el("p", { class: "hinweis", role: "status" }, notice) : null,
      form,
      el(
        "p",
        { class: "p-hint" },
        t("code.nichts"),
        " ",
        linkButton(t("code.nochmals"), again),
        " ",
        linkButton(t("code.andere_mail"), () => (state.back ? comeBack() : askMail())),
      ),
    );
    code.input.focus();
  }

  // ---- 3 Zugang -----------------------------------------------------------------------------------------------------------------------------------
  /** Geht es hier noch weiter? Sonst zeigt die Seite gleich, wo die Person inzwischen steht. */
  async function stillHere() {
    const now = await call("GET", "/session");
    if (now.needs.includes("set_up_factor")) return true;
    if (now.stage === "full") await isIn();
    else comeBack();
    return false;
  }
  function setUp() {
    const withPassword = linkButton(t("zugang.lieber_passwort"), choosePassword);
    if (!canPasskey()) {
      choosePassword(t("zugang.kein_passkey"));
      return;
    }
    go(
      "zugang",
      t("zugang.titel"),
      el("p", {}, t("zugang.warum")),
      el(
        "div",
        { class: "p-card" },
        el("h3", {}, t("zugang.passkey")),
        el("p", {}, t("zugang.passkey_text")),
        passkeyForm(t, isIn, { before: stillHere }),
      ),
      el("p", { class: "p-gap" }, t("zugang.passwort_text"), " ", withPassword),
    );
  }
  function choosePassword(reason = null) {
    const connect = () => go("zugang", t("app.titel"), el("p", {}, t("app.text")), appForm(t, isIn, { before: stillHere }));
    go(
      "zugang",
      t("passwort.titel"),
      typeof reason === "string" ? el("p", { class: "hinweis" }, reason) : null,
      el("p", {}, t("passwort.text")),
      passwordForm(t, { email: state.email, before: stillHere }, connect),
      canPasskey() ? el("p", {}, linkButton(t("zugang.doch_passkey"), setUp)) : null,
    );
  }
  async function isIn() {
    welcome(false);
    await session({ renew: true }).catch(() => null); // Danach merkt die Seite, wenn sich jemand abmeldet, auch in einem anderen Fenster
    showCodes();
  }
  const showCodes = () => go("zugang", t("codes.titel"), el("p", {}, t("codes.text")), recoveryCodes(t, {}, finish));

  /** Das Konto gibt es schon, aber noch keinen Zugang, und der erste Schritt ist abgelaufen. Anmelden hilft dann nicht, nur ein neuer Code. */
  function comeBack(reason = t("weiter.text")) {
    const signIn = el("p", {}, t("weiter.schon_eingerichtet"), " ", el("a", { href: "/anmelden" }, t("weiter.anmelden")));
    if (state.lost) {
      go("zugang", t("weiter.titel"), el("p", {}, t("weiter.verloren")), signIn);
      return;
    }
    const mail = mailInput(state.email);
    const send = formOf(field(t("mail.feld"), mail, { name: "email" }), t("mail.senden"), async () => {
      keep({ step: "code", back: true, again: state.again, email: mail.value.trim() });
      await sendAgain();
      askCode();
    });
    go("zugang", t("weiter.titel"), el("p", {}, reason), send, signIn);
  }

  // ---- 4 Fertig -----------------------------------------------------------------------------------------------------------------------------------
  async function finish() {
    progress.forget();
    const person = await session().catch(() => null);
    const isTeam = person?.role === "team";
    // Hat das Team den Zugang zurückgesetzt, braucht es keinen Ersatzcode. Am Namen sieht man, dass es das Konto schon länger gibt
    const isBack = state.lost || (state.again && person && person.name !== t("profil.noch_ohne_namen"));
    const way = (address, title, text) => el("li", { class: "p-card" }, el("h3", {}, el("a", { href: address }, title)), el("p", {}, text));
    go(
      "fertig",
      t(isBack ? "fertig.titel_zurueck" : "fertig.titel"),
      el("p", {}, t(isBack ? "fertig.text_zurueck" : isTeam ? "fertig.team" : "fertig.text")),
      el(
        "ul",
        { class: "p-ways" },
        isTeam && hasPage("/verwaltung") ? way("/verwaltung", t("fertig.verwaltung"), t("fertig.verwaltung_text")) : null,
        !isTeam && hasPage("/arbeitsplatz") ? way("/arbeitsplatz", t("fertig.arbeitsplatz"), t("fertig.arbeitsplatz_text")) : null,
        !isTeam && fromStage(2) && !person?.verified ? way("/konto#person", t("fertig.person"), t("fertig.person_text")) : null,
        way("/konto#zugang", t("fertig.konto"), t("fertig.konto_text")),
      ),
    );
  }

  // ---- Wo weitermachen? ---------------------------------------------------------------------------------------------------------------------------
  /** Angemeldet, aber vielleicht ging die Seite verloren, bevor die Ersatzcodes abgelegt waren. */
  async function finishCodes() {
    const { recovery_codes_left: left, recovery_codes_open: open } = await call("GET", "/account/factors");
    if (open) go("zugang", t("codes.titel"), askIfKept(t, open, { done: finish, renew: showCodes }));
    else if (state.step === "zugang" && left === 0) showCodes();
    else {
      progress.forget();
      const account = el("p", {}, el("a", { class: "knopf", href: "/konto" }, t("anmelden.zum_konto")));
      clear(place).append(el("p", {}, t("anmelden.schon", { name: member.name })), account);
    }
  }
  /** Fragt den Server, wo es weitergeht. Schweigt er, bleibt der Stand hier, und die Person versucht es nochmals. */
  async function resume() {
    try {
      if (member) await finishCodes();
      else if (await stillHere()) setUp();
    } catch (error) {
      const again = el("div", { class: "p-buttons" }, quietButton(t("laden.nochmals"), resume));
      go("zugang", t("zugang.titel"), el("p", { class: "hinweis", role: "alert" }, errorText(error)), again);
    }
  }

  // Wer sich später abmeldet, soll mit «Zurück» keine Ersatzcodes mehr finden
  onSessionChange((now, { elsewhere }) => {
    if (now || !elsewhere) return;
    clear(place);
    location.reload();
  });
  // Das Zeichen der Einladung soll nicht in der Adresse stehen bleiben, wenn jemand den Bildschirm teilt.
  const invitation = location.hash.slice(1);
  if (invitation && !member) {
    history.replaceState(null, "", location.pathname);
    // Vielleicht hat die Person damit in einem anderen Fenster schon begonnen
    const now = await call("GET", "/session").catch(() => null);
    keep(now?.needs.includes("set_up_factor") ? { step: "zugang" } : { step: "mail", invitation });
  }
  if (!member && !state.step && !fromStage(3)) {
    place.append(
      el("p", { class: "hinweis" }, errorText({ name: "ApiError", code: "invitation_needed" })),
      el("p", {}, el("a", { href: "/anmelden" }, t("mail.schon_da"))),
    );
    return;
  }
  place.append(steps, host);
  if (member || state.step === "zugang") await resume();
  else if (state.step === "code") askCode();
  else await askMail();
}

const page = await startPage("konten");
if (page) await show(page);

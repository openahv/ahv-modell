// Ein Konto in vier Schritten: Mail mit Einwilligung, Code aus der Mail, Zugang mit Ersatzcodes, fertig. Bis Stufe 3 braucht es eine Einladung, ihr Zeichen
// steht in der Adresse nach «#». Dieselbe Seite richtet nach einem verlorenen Gerät den neuen Zugang ein (kommt von anmelden.js).

import { call } from "../api.js";
import { el, errorText, field, fromStage, showError, startPage } from "../bausteine.js";
import { session } from "../sitzung.js";
import { consentBox } from "./einwilligung.js";
import { canPasskey } from "./passkey.js";
import { codeField, formOf, hasPage, linkButton, mailInput, progress, turnTo, welcome } from "./teile.js";
import { appForm, passkeyForm, passwordForm, recoveryCodes } from "./zugang.js";

const STEPS = ["mail", "code", "zugang", "fertig"];

async function show({ t, member, place }) {
  const steps = el("ol", { class: "p-steps", "aria-label": t("schritt.alle") });
  const host = el("div", {});
  let state = progress.read();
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
  function askCode(notice = null) {
    const code = codeField(t("code.feld"));
    const again = async () => {
      try {
        keep({ ...state, ...(await begin(state)) });
        askCode(t("code.nochmals_gesendet"));
      } catch (error) {
        showError(form, error);
      }
    };
    const form = formOf(code.node, t("schritt.weiter"), async () => {
      await call("POST", "/account/confirm", { registration: state.registration, code: code.read() });
      keep({ step: "zugang", email: state.email });
      setUp();
    });
    go(
      "code",
      t("code.titel"),
      el("p", {}, t("code.text", { mail: state.email })),
      notice ? el("p", { class: "hinweis", role: "status" }, notice) : null,
      form,
      el("p", { class: "p-hint" }, t("code.nichts"), " ", linkButton(t("code.nochmals"), again), " ", linkButton(t("code.andere_mail"), askMail)),
    );
    code.input.focus();
  }

  // ---- 3 Zugang -----------------------------------------------------------------------------------------------------------------------------------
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
      el("div", { class: "p-card" }, el("h3", {}, t("zugang.passkey")), el("p", {}, t("zugang.passkey_text")), passkeyForm(t, isIn)),
      el("p", { class: "p-gap" }, t("zugang.passwort_text"), " ", withPassword),
    );
  }
  function choosePassword(reason = null) {
    go(
      "zugang",
      t("passwort.titel"),
      typeof reason === "string" ? el("p", { class: "hinweis" }, reason) : null,
      el("p", {}, t("passwort.text")),
      passwordForm(t, { email: state.email }, () => go("zugang", t("app.titel"), el("p", {}, t("app.text")), appForm(t, isIn))),
      canPasskey() ? el("p", {}, linkButton(t("zugang.doch_passkey"), setUp)) : null,
    );
  }
  function isIn() {
    const { email } = state;
    welcome(false);
    progress.forget();
    go("zugang", t("codes.titel"), el("p", {}, t("codes.text")), recoveryCodes(t, { email }, finish));
  }

  // ---- 4 Fertig -----------------------------------------------------------------------------------------------------------------------------------
  async function finish() {
    const person = await session({ renew: true }).catch(() => null);
    const isTeam = person?.role === "team";
    const way = (address, title, text) => el("li", { class: "p-card" }, el("h3", {}, el("a", { href: address }, title)), el("p", {}, text));
    go(
      "fertig",
      t("fertig.titel"),
      el("p", {}, t(isTeam ? "fertig.team" : "fertig.text")),
      el(
        "ul",
        { class: "p-ways" },
        isTeam && hasPage("/verwaltung") ? way("/verwaltung", t("fertig.verwaltung"), t("fertig.verwaltung_text")) : null,
        !isTeam && hasPage("/arbeitsplatz") ? way("/arbeitsplatz", t("fertig.arbeitsplatz"), t("fertig.arbeitsplatz_text")) : null,
        !isTeam && fromStage(2) ? way("/konto#person", t("fertig.person"), t("fertig.person_text")) : null,
        way("/konto", t("fertig.konto"), t("fertig.konto_text")),
      ),
    );
  }

  // ---- Wo weitermachen? ---------------------------------------------------------------------------------------------------------------------------
  if (member) {
    place.append(
      el("p", {}, t("anmelden.schon", { name: member.name })),
      el("p", {}, el("a", { class: "knopf", href: "/konto" }, t("fertig.konto"))),
    );
    return;
  }
  // Das Zeichen der Einladung soll nicht in der Adresse stehen bleiben, wenn jemand den Bildschirm teilt.
  const invitation = location.hash.slice(1);
  if (invitation) {
    keep({ step: "mail", invitation });
    history.replaceState(null, "", location.pathname);
  }
  if (!invitation && !state.step && !fromStage(3)) {
    place.append(
      el("p", { class: "hinweis" }, errorText({ name: "ApiError", code: "invitation_needed" })),
      el("p", {}, el("a", { href: "/anmelden" }, t("mail.schon_da"))),
    );
    return;
  }
  place.append(steps, host);
  if (state.step === "zugang") {
    const now = await call("GET", "/session").catch(() => null);
    if (now?.needs.includes("set_up_factor")) {
      setUp();
      return;
    }
    progress.forget();
    state = {};
  }
  if (state.step === "code") askCode();
  else await askMail();
}

const page = await startPage("konten");
if (page) await show(page);

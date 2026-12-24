// Ein neues Passwort setzen, mit dem Link aus der Mail. Sein Zeichen steht nach «#» und kommt so in kein Protokoll.

import { call } from "../api.js";
import { el, showError, startPage } from "../bausteine.js";
import { formOf, passwordField, turnTo } from "./teile.js";

function show({ t, place }) {
  const token = location.hash.slice(1);
  const signIn = (label) => el("p", {}, el("a", { class: "knopf", href: "/anmelden" }, label));
  const expired = () => turnTo(place, t("ruecksetzen.abgelaufen"), el("p", {}, t("ruecksetzen.abgelaufen_text")), signIn(t("ruecksetzen.neu")));
  if (!token) {
    expired();
    return;
  }
  const password = passwordField(t, t("passwort.neu"), { hint: t("passwort.hinweis"), isNew: true });
  const form = formOf(password.node, t("ruecksetzen.knopf"), async () => {
    try {
      await call("POST", "/password/reset", { token, password: password.input.value });
    } catch (error) {
      if (error.code === "gone") expired();
      else if (error.code === "invalid") showError(form, error, t("passwort.zu_einfach"));
      else throw error;
      return;
    }
    history.replaceState(null, "", location.pathname); // Der Link gilt nicht mehr
    turnTo(place, t("ruecksetzen.fertig"), el("p", {}, t("ruecksetzen.fertig_text")), signIn(t("anmelden.knopf")));
  });
  turnTo(place, t("ruecksetzen.titel"), el("p", {}, t("ruecksetzen.text")), form);
}

const page = await startPage("konten");
if (page) show(page);

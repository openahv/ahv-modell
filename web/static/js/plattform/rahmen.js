// Der Kopf jeder Seite, wenn die Plattform eingeschaltet ist: «Hilfe», «Anmelden» oder der eigene Name. Läuft auch auf allen bisherigen Seiten.
//
// Wer kein Konto hat, löst hier keine einzige Anfrage aus. Schweigt der Server, wartet nichts anderes auf ihn.

import { call } from "./api.js";
import { forgetSignIn, isRemembered, onSessionChange, session } from "./sitzung.js";

const byId = (id) => document.getElementById(id);

const help = byId("p-help");
help.hidden = false;
help.addEventListener("click", async () => {
  const { openHelp } = await import("./hilfe/fenster.js"); // lädt erst, wenn es jemand braucht
  openHelp();
});

const signIn = byId("p-sign-in");
const account = byId("p-account");

// Was nur manche etwas angeht. Ob jemand darf, entscheidet immer der Server.
const FITS = {
  team: (member) => member.role === "team",
  profile: (member) => member.verified && member.handle !== null,
};

function showAccount(member) {
  signIn.hidden = member !== null;
  account.hidden = member === null;
  account.open = false;
  if (member === null) return;
  account.querySelector(".p-initial").textContent = [...member.name][0]?.toUpperCase() ?? "";
  byId("p-account-name").textContent = member.name;
  for (const entry of account.querySelectorAll("[data-p-only]")) entry.hidden = !FITS[entry.dataset.pOnly](member);
  const profile = byId("p-profile");
  if (profile && member.handle) profile.href = `/person/${encodeURIComponent(member.handle)}`;
}

async function signOut() {
  try {
    await call("DELETE", "/session");
  } catch (error) {
    if (error.code !== "not_signed_in") {
      const { announce, errorText } = await import("./bausteine.js");
      announce(errorText(error));
      return;
    }
  }
  forgetSignIn({ signedOut: true });
  location.assign("/");
}

// Auf Seiten ohne die Adresse «anmelden» (sie kommt mit dem Baustein «konten») fehlt der ganze Teil.
if (account) {
  const close = (event) => {
    if (account.open && (event.type === "keydown" ? event.key === "Escape" : !account.contains(event.target))) {
      account.open = false;
      if (event.type === "keydown") account.querySelector("summary").focus();
    }
  };
  document.addEventListener("click", close);
  account.addEventListener("keydown", close);
  // Wer mit der Tabulatortaste weitergeht, soll nicht hinter dem offenen Menü landen.
  account.addEventListener("focusout", ({ relatedTarget }) => {
    if (relatedTarget && !account.contains(relatedTarget)) account.open = false;
  });
  byId("p-sign-out").addEventListener("click", signOut);
  onSessionChange(showAccount);
  if (isRemembered()) {
    signIn.hidden = true; // sonst blitzt «Anmelden» kurz auf, obwohl jemand angemeldet ist
    session().then(showAccount, () => showAccount(null));
  }
}

if (byId("p-cards")) import("./start.js");

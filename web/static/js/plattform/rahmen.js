// Der Kopf jeder Seite, wenn die Plattform eingeschaltet ist: «Hilfe», «Anmelden» oder der eigene Name. Läuft auch auf allen bisherigen Seiten.
//
// Wer kein Konto hat, löst hier keine einzige Anfrage aus. Schweigt der Server, wartet nichts anderes auf ihn.

import { ApiError, call } from "./api.js";
import { forgetSignIn, isRemembered, onSessionChange, session } from "./sitzung.js";

const byId = (id) => document.getElementById(id);

// Steht diese Seite noch unter der früheren Adresse, geht es weiter zur neuen. Wer hier Varianten gespeichert hat, kann sie vorher mitnehmen (130).
const [formerHost, newAddress] = (document.body.dataset.umzug ?? "").split(" ");
if (formerHost && location.host === formerHost) import("./umzug.js").then((part) => part.moveOn(newAddress)).catch(console.error);

const help = byId("p-help");
help.hidden = false;
help.addEventListener("click", async () => {
  const { openHelp } = await import("./hilfe/fenster.js"); // lädt erst, wenn es jemand braucht
  openHelp();
});

// Breite Formeln und Tabellen lassen sich seitlich schieben. Mit der Tastatur geht das nur, wenn sie erreichbar sind. Die anderen bleiben aus dem Weg.
const slidable = document.querySelectorAll(".gleichung math, .tabellenrahmen");
const reachWide = () => {
  for (const node of slidable) {
    if (node.scrollWidth > node.clientWidth) node.setAttribute("tabindex", "0");
    else node.removeAttribute("tabindex");
  }
};
if (slidable.length > 0) {
  reachWide();
  addEventListener("resize", reachWide);
}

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
  // Hinweise der Sitzung stehen bei dem Eintrag im Menü, der zu ihnen führt. Fehlt dieser Eintrag noch, gibt es auch keinen Punkt beim Namen.
  const news = new Set(member.notices.map(({ kind }) => kind));
  let any = false;
  for (const entry of account.querySelectorAll("[data-p-news]")) {
    const isNew = entry.dataset.pNews.split(" ").some((kind) => news.has(kind));
    entry.querySelector(".p-dot").hidden = !isNew;
    any ||= isNew;
  }
  byId("p-news").hidden = !any;
  const profile = byId("p-profile");
  if (profile && member.handle) profile.href = `/person/${encodeURIComponent(member.handle)}`;
  takeNotes(member);
}

// Private Notizen gehören dem Arbeitsplatz (130). Sie laden erst, wenn die Seite steht, und wer nicht angemeldet ist, lädt davon nichts.
let hasNotes = false;
function takeNotes(member) {
  const { page, stufe } = document.body.dataset;
  if (hasNotes || !page || Number(stufe) < 2) return;
  hasNotes = true;
  setTimeout(() => import("./arbeitsplatz/ueberall.js").then(({ start }) => start(member)).catch(console.error), 300);
}

// Liegt noch etwas nur auf diesem Gerät, fragt der Arbeitsplatz nach. Lädt sein Skript nicht, fehlt die Leitung, und das Abmelden sagt es gleich selbst.
const mayLeave = () =>
  import("./arbeitsplatz/abmelden.js").then(
    (part) => part.mayLeave(),
    () => true,
  );

// Der Satz dazu steht schon auf der Seite. Ist die Verbindung weg, liesse sich auch kein Skript mehr laden, das ihn zeigt.
async function signOut() {
  const problem = byId("p-sign-out-problem");
  problem.hidden = true;
  if (!(await mayLeave())) return;
  try {
    await call("DELETE", "/session");
  } catch (error) {
    if (!(error instanceof ApiError && error.code === "not_signed_in")) {
      problem.hidden = false;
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

// Auf diesem Gerät liegt noch Ungesendetes von jemandem, der lange nicht mehr da war (arbeitsplatz/geraet.js). Sonst gibt es diese Marke nicht.
function forgetOld() {
  let due = null;
  try {
    due = localStorage.getItem("openahv.andere");
  } catch {} // Der Browser sperrt den Speicher. Dann liegt dort auch nichts
  if (due !== null && Number(due) <= Date.now()) import("./arbeitsplatz/geraet.js").then((part) => part.forgetOld()).catch(console.error);
}
forgetOld();

if (byId("p-cards")) import("./start.js");
const proposal = new URLSearchParams(location.search).get("vorschlag"); // aus «Selbst weiterrechnen»
if (proposal && document.body.dataset.page === "rechner")
  import("./vorschlaege/weiterrechnen.js").then((part) => part.start(proposal)).catch(console.error);
if (byId("suche")) import("./suchen.js"); // bis sie da ist, sucht das Fenster wie ohne Plattform

// Absichtliche Fehler auf den Seiten zu Konto und Anmelden. Aufbau wie in fehler.js.
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: Hier stehen Ausschnitte aus dem Quelltext.

const page = (name, where, from, to, only) => ({
  name: `Seite: ${name}`,
  file: `../web/static/js/plattform/konten/${where}.js`,
  from,
  to,
  tests: ["tests/browser/konten.test.js"],
  only,
});

export const PAGES = [
  // ---- Eröffnen
  page("der Haken ist schon gesetzt", "einwilligung", 'type: "checkbox",', 'type: "checkbox", checked: true,', "ohne Einwilligung"),
  page("die Einwilligung ist freiwillig", "einwilligung", "required: true", "required: false", "ohne Einwilligung"),
  page(
    "das Zeichen der Einladung bleibt in der Adresse",
    "konto-erstellen",
    '    history.replaceState(null, "", location.pathname);\n',
    "",
    "bis Stufe 3",
  ),
  page("ohne Einladung steht das Formular da", "konto-erstellen", "!invitation && !state.step && !fromStage(3)", "false", "bis Stufe 3"),
  page(
    "nach dem Eröffnen bleibt etwas im Browser",
    "konto-erstellen",
    "    welcome(false);\n    progress.forget();",
    "    welcome(false);",
    "mit Passkey braucht",
  ),
  page(
    "nach dem Neuladen beginnt alles von vorn",
    "konto-erstellen",
    'if (state.step === "code") askCode();',
    "if (false) askCode();",
    "mitten im Eröffnen",
  ),
  page(
    "Ersatzcodes ohne Haken",
    "zugang",
    'const safe = el("input", { type: "checkbox", required: true });',
    'const safe = el("input", { type: "checkbox" });',
    "mit Passkey braucht",
  ),
  page("ein Leerzeichen im Code stört", "teile", 'input.value.replace(/\\s/g, "")', "input.value", "mit Passkey braucht"),
  page("ein schlechtes Passwort sagt nichts Eigenes", "zugang", 't("passwort.zu_einfach")', '"Fehler"', "ein häufiges Passwort"),
  page("das Bild der App hat keinen Namen", "zugang", 'qrPicture(uri, t("app.bild_name"))', "qrPicture(uri, null)", "ein häufiges Passwort"),
  // ---- Anmelden
  page(
    "die Adresse in «weiter» gilt ungeprüft",
    "teile",
    'if (url.origin === location.origin && !url.pathname.startsWith("//")) return',
    "return",
    "fremde Adresse",
  ),
  page("«weiter» geht verloren", "teile", 'if (wanted?.startsWith("/")) {', "if (false) {", "woher man kam"),
  page(
    "die Mail geht beim Zurück verloren",
    "anmelden",
    "const mail = mailInput(address);\n    mail.autocomplete",
    "const mail = mailInput();\n    mail.autocomplete",
    "Passwort und App, die Mail",
  ),
  page("kein Weg nach zu vielen Versuchen", "anmelden", "offerCode();\n        throw", "0;\n        throw", "zu vielen falschen"),
  page("der Code aus der Mail geht nicht mit", "anmelden", "code.node.isConnected ? { mail_code: code.read() } : {}", "{}", "zu vielen falschen"),
  page(
    "Abmelden ohne Antwort gilt als abgemeldet",
    "anmelden",
    "      announce(errorText(error));\n      return;",
    "      announce(errorText(error));",
    "schon angemeldet",
  ),
  page("nach dem Ersatzcode geht es nicht weiter", "anmelden", 'progress.keep({ step: "zugang", email });', "", "Gerät verloren"),
  page(
    "das Zeichen für das neue Passwort bleibt in der Adresse",
    "passwort",
    'history.replaceState(null, "", location.pathname);',
    "",
    "neues Passwort mit dem Link",
  ),
  page(
    "ein alter Link sagt nur «Fehler»",
    "passwort",
    'if (error.code === "gone") expired();',
    'if (error.code === "gone") throw error;',
    "neues Passwort mit dem Link",
  ),
  // ---- Konto
  page("löschen ohne das Wort", "konto", 'word.value.trim().toLowerCase() === t("loeschen.wort")', "true", "löschen braucht"),
  page(
    "nach dem Löschen gilt man als angemeldet",
    "konto",
    'turnTo(place, t("loeschen.fertig")',
    'turnTo(place, t("loeschen.titel")',
    "löschen braucht",
  ),
  page("den letzten Zugang kann man entfernen", "konto", "passkeys.length + (app ? 1 : 0) > 1", "true", "den letzten Zugang"),
  page(
    "entfernen ohne Nachfrage",
    "konto",
    '!(await askYesNo(t("zugang.entfernen_frage"',
    '!(await Promise.resolve(true) || await askYesNo(t("zugang.entfernen_frage"',
    "den letzten Zugang",
  ),
  page(
    "Widerruf ohne Nachfrage",
    "konto",
    '!(await askYesNo(t("daten.zurueckziehen")',
    '!(await Promise.resolve(true) || await askYesNo(t("daten.zurueckziehen")',
    "eine Einwilligung zurückziehen",
  ),
  page("ein gesperrtes Konto sieht alles", "konto", 'const isBlocked = !can("save");', "const isBlocked = false;", "gesperrtes Konto"),
  page(
    "ein gesperrtes Konto kommt nicht an seine Daten",
    "frisch",
    "({ passkeys: [null], app: true })",
    "({ passkeys: [], app: false })",
    "gesperrtes Konto",
  ),
  page("Abbrechen lässt die Seite hängen", "frisch", "onClose: () => resolve(shown)", "onClose: () => shown", "heikle Schritte"),
  page("die Mail ändert sich ohne Code", "konto", "{ email, email_code: code.read() }", "{ email }", "die Mail-Adresse ändert sich"),
  // ---- Person
  page("die Seite fragt zweimal nach dem Namen", "person", "    loading = Promise.resolve(profile);\n", "", "zuerst den Namen"),
  page("ein schwacher Beleg genügt scheinbar", "person", 't("beleg.noch_einer")', '""', "allein genügt nicht"),
  page("im Team steht «Person bestätigen»", "person", "!isTeam && fromStage(2)", "fromStage(2)", "im Team gibt es"),
  page("die Bestätigung steht vor Stufe 2 da", "person", "!isTeam && fromStage(2)", "!isTeam", "vor Stufe 2"),
  page("was auf das Team wartet, steht nicht da", "person", 't("profil.wartet"', 't("profil.titel"', "ein neuer Name wartet"),
];

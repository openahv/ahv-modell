// Die Fälle des Bausteins «konten» für gleich.test.js. MAILCODE steht für den Code aus der letzten Mail, LETZTE für die Kennung aus der letzten Antwort.

const G = "beispiel-g"; // bestätigt, hat Passkey, Passwort, App und Ersatzcodes
const A = "beispiel-a"; // bestätigt, nur ein Passkey
const H = "beispiel-h"; // wartet auf das Gespräch
const I = "beispiel-i"; // noch nichts bestätigt
const TEAM = "beispiel-team";
const PASSWORD = "vier Velos im Regen";
const NEW = "neu@beispiel.test";

const factors = ["GET", "/account/factors"];
const change = (body) => ["PATCH", "/account", body];
const open = (more = {}) => ["POST", "/account", { email: NEW, consent: { text_version: "2027-01" }, ...more }];
const profile = (more = {}) => ["PUT", "/profile", { display_name: "Beispielperson G", revision: 1, ...more }];
const proof = (body) => ["POST", "/verifications", body];
const proofs = ["GET", "/verifications"];
const ORG = { method: "org_email", address: "person@beispiel-hochschule.ch" };
/** Das Team verbirgt das Profil. */
const hide = () => [TEAM, ["POST", `/admin/people/${G}`, { decision: "hide", rule: "taeuschung", reason: " Die Stelle gibt es nicht. " }]];
const complete = (body) => ["POST", "/verifications/LETZTE/complete", body];
const newCodes = ["POST", "/account/factors/recovery"];
const keep = (made_at) => ["PUT", "/account/factors/recovery", { made_at }];
const confirm = (code) => ["POST", "/account/confirm", { registration: "LETZTE", code }];
const WRONG = "000000";
const invite = ["POST", "/invitations", { email: "neu@beispiel-hochschule.ch", organisation: "Beispiel-Hochschule" }];

export const ACCOUNT = [
  // ---- Zugang
  ["Zugang mit allem", G, [], factors],
  ["Zugang mit Passkey", A, [], factors],
  ["Zugang als Besuch", "", [], factors],
  ["Zugang entfernen", G, [], ["DELETE", "/account/factors/app"]],
  ["Passkey entfernen", G, [factors], ["DELETE", "/account/factors/LETZTE"]],
  ["den letzten Zugang entfernen", G, [["DELETE", "/account/factors/app"]], ["DELETE", "/account/factors/LETZTE"]],
  ["einen fremden Zugang entfernen", A, [[G, factors]], ["DELETE", "/account/factors/LETZTE"]],
  ["einen Zugang entfernen, den es nicht gibt", G, [], ["DELETE", "/account/factors/gibt-es-nicht"]],
  ["neue Ersatzcodes", G, [], newCodes],
  ["Zugang nach neuen Ersatzcodes", A, [newCodes], factors],
  ["Ersatzcodes abgelegt", A, [newCodes], keep("GEMACHT")],
  ["Zugang nach abgelegten Ersatzcodes", A, [newCodes, keep("GEMACHT")], factors],
  ["Ersatzcodes ablegen, die es nicht mehr gibt", A, [newCodes], keep("2020-01-01T00:00:00.000Z")],
  ["App beginnen", G, [], ["POST", "/account/factors/totp/start"]],
  ["App beginnen ohne Passwort", A, [], ["POST", "/account/factors/totp/start"]],
  ["Passwort wählen", A, [], change({ password: PASSWORD })],
  ["Zugang mit Passwort, aber ohne App", A, [change({ password: PASSWORD })], factors],
  ["Passwort zu häufig", G, [], change({ password: "Passwort123" })],
  ["Passwort zu kurz", G, [], change({ password: "kurz" })],
  ["Passwort und Mail zugleich", G, [], change({ password: PASSWORD, email: NEW })],
  ["nichts zu ändern", G, [], change({})],
  ["neue Mail", A, [], change({ email: NEW })],
  ["neue Mail mit fünf Ziffern", A, [change({ email: NEW })], change({ email: NEW, email_code: "00000" })],
  ["neue Mail mit falschem Code", A, [change({ email: NEW })], change({ email: NEW, email_code: WRONG })],
  ["neue Mail mit Code", A, [change({ email: NEW })], change({ email: NEW, email_code: "MAILCODE" })],
  [
    "neue Mail nochmals, weil die Antwort verloren ging",
    A,
    [change({ email: NEW }), change({ email: NEW, email_code: "MAILCODE" })],
    change({ email: NEW, email_code: WRONG }),
  ],
  ["Zugang nach neuer Mail", A, [change({ email: NEW }), change({ email: NEW, email_code: "MAILCODE" })], factors],
  ["Mail ist keine", G, [], change({ email: "keine" })],
  // ---- Sitzung und Geräte
  ["abmelden", G, [], ["DELETE", "/session"]],
  ["überall abmelden", G, [], ["DELETE", "/session?everywhere=1"]],
  ["abmelden als Besuch", "", [], ["DELETE", "/session"]],
  ["ein Gerät, das es nicht gibt", G, [], ["DELETE", "/account/sessions/gibt-es-nicht"]],
  ["anmelden mit unbekannter Adresse", "", [], ["POST", "/session", { email: "niemand@beispiel.test", password: PASSWORD, own_device: false }]],
  [
    "anmelden mit falschem Code aus der Mail",
    "",
    [],
    ["POST", "/session", { email: "niemand@beispiel.test", password: PASSWORD, own_device: false, mail_code: WRONG }],
  ],
  [
    "Gerät verloren, falscher Code aus der Mail",
    "",
    [],
    ["POST", "/session/recovery", { email: "niemand@beispiel.test", mail_code: WRONG, recovery_code: "1-AAAAA-AAAAA" }],
  ],
  ["Code verlangen", "", [], ["POST", "/session/code", { email: "niemand@beispiel.test", purpose: "recovery" }]],
  ["Passwort vergessen", "", [], ["POST", "/password/forgot", { email: "niemand@beispiel.test" }]],
  ["Passwort neu mit altem Link", "", [], ["POST", "/password/reset", { token: "abgelaufen", password: PASSWORD }]],
  // ---- Eröffnen
  ["eröffnen", "", [], open()],
  ["eröffnen ohne Einwilligung", "", [], ["POST", "/account", { email: NEW }]],
  ["eröffnen mit alter Einwilligung", "", [], open({ consent: { text_version: "2020-01" } })],
  ["eröffnen mit selbst gewählter Rolle", "", [], open({ role: "team" })],
  ["Code zum Eröffnen", "", [open()], confirm("MAILCODE")],
  ["Code zum Eröffnen nochmals, weil die Antwort verloren ging", "", [open(), confirm("MAILCODE")], confirm("MAILCODE")],
  ["Code zum Eröffnen, fünf Ziffern", "", [open()], confirm("00000")],
  ["Code zum Eröffnen, falsch", "", [open()], confirm(WRONG)],
  ["Code zu einer Anfrage, die es nicht gibt", "", [], ["POST", "/account/confirm", { registration: "a".repeat(32), code: "123456" }]],
  // ---- Einwilligungen und eigene Daten
  ["Einwilligungen", G, [], ["GET", "/consents"]],
  ["Einwilligung zurückziehen", G, [], ["DELETE", "/consents/publish?document=EIGEN"]],
  ["Einwilligungen danach", G, [["DELETE", "/consents/publish?document=EIGEN"]], ["GET", "/consents"]],
  ["fremde Einwilligung zurückziehen", G, [], ["DELETE", "/consents/publish?document=FREMD"]],
  ["Einwilligung fürs Konto mit Vorschlag", G, [], ["DELETE", "/consents/account?document=EIGEN"]],
  ["Einwilligung fürs Konto zurückziehen", G, [], ["DELETE", "/consents/account"]],
  ["unbekannter Zweck", G, [], ["DELETE", "/consents/werbung"]],
  ["Konto löschen", G, [], ["DELETE", "/account"]],
  ["gesperrtes Konto löschen", "beispiel-j", [], ["DELETE", "/account"]],
  // ---- Profil
  ["Profil", G, [], ["GET", "/profile"]],
  ["Profil ohne Bestätigung", I, [], ["GET", "/profile"]],
  ["Profil gesperrt", "beispiel-j", [], ["GET", "/profile"]],
  ["Profil verborgen", G, [hide()], ["GET", "/profile"]],
  ["Profil verborgen und gleich geändert", G, [hide()], profile({ about: "Ich rechne gern." })],
  ["Profil verborgen und wieder gezeigt", G, [hide(), [TEAM, ["POST", `/admin/people/${G}`, { decision: "show" }]]], ["GET", "/profile"]],
  ["neuer Name", G, [], profile({ display_name: "Beispielperson Gross" })],
  ["neuer Name vor der Bestätigung", I, [], profile({ display_name: "Beispielperson Klein" })],
  ["Name mit Ziffern", G, [], profile({ display_name: "Person 007" })],
  ["Name mit Leerzeichen aussen", I, [], profile({ display_name: "  Beispielperson   Klein " })],
  ["neue Tätigkeit", G, [], profile({ headline: "Ökonomie, Beispiel-Hochschule" })],
  ["zuerst Tätigkeit, dann Name", G, [profile({ headline: "Ökonomie" })], profile({ display_name: "Beispielperson Gross", revision: 2 })],
  [
    "neue Tätigkeit wieder zurück",
    G,
    [profile({ headline: "Ökonomie" })],
    profile({ headline: "Beratung für Sozialversicherungen, Beispiel-Büro", revision: 2 }),
  ],
  ["Tätigkeit leeren", G, [], profile({ headline: "" })],
  ["spricht für, vor der Bestätigung", I, [], profile({ display_name: "Beispielperson I", speaks_for: "Beispiel-Verband" })],
  ["Webseite ohne https", G, [], profile({ website: "http://beispiel-person.ch" })],
  ["Webseite", G, [], profile({ website: "https://www.beispiel-person.ch/ueber" })],
  ["Interessen", G, [], profile({ interests: [{ group: "party", role: "Vorstand" }] })],
  ["Interessen ohne Aufgabe", G, [], profile({ interests: [{ group: "party", role: " " }] })],
  ["Interessen, unbekannte Art", G, [], profile({ interests: [{ group: "hobby", role: "Mitglied" }] })],
  ["keine Interessen", G, [], profile({ interests: [] })],
  ["Profil ausschalten", G, [], profile({ visible: false })],
  ["dasselbe Profil nochmals, weil die Antwort verloren ging", G, [profile({ about: "Neu" })], profile({ about: "Neu" })],
  ["dieselbe Tätigkeit nochmals, sie wartet schon auf das Team", G, [profile({ headline: "Ökonomie" })], profile({ headline: "Ökonomie" })],
  ["Profil mit altem Stand", G, [profile({ about: "Neu" })], profile({ about: "Alt" })],
  ["Profil mit eigener Adresse", G, [], profile({ handle: "bundesrat" })],
  // ---- Bestätigung
  ["Belege", G, [], proofs],
  ["Belege, es wartet einer", H, [], proofs],
  ["noch keine Belege", I, [], proofs],
  ["Mail der Organisation", I, [], proof(ORG)],
  ["Mail der Organisation, danach die Liste", I, [proof(ORG)], proofs],
  ["Mail der Organisation, falscher Code", I, [proof(ORG)], complete({ code: "00000" })],
  ["Mail der Organisation, ohne Code", I, [proof(ORG)], complete({})],
  ["Mail der Organisation, mit Code", I, [proof(ORG)], complete({ code: "MAILCODE" })],
  ["Mail der Organisation, nochmals nach dem Code", I, [proof(ORG), complete({ code: "MAILCODE" })], complete({ code: "MAILCODE" })],
  ["Gratisadresse", I, [], proof({ method: "org_email", address: "person@gmail.com" })],
  ["Mail ohne Adresse", I, [], proof({ method: "org_email" })],
  ["Mail ist die des Kontos", I, [], proof({ method: "org_email", address: "beispiel-i@beispiel.test" })],
  ["Link, Personenseite", I, [], proof({ method: "back_link", place: "org_page", address: "https://www.beispiel-hochschule.ch/personen/i" })],
  ["Link, eigene Webseite", I, [], proof({ method: "back_link", place: "own_site", address: "https://www.beispiel-person.ch" })],
  ["Link ohne Ort", I, [], proof({ method: "back_link", address: "https://www.beispiel-person.ch" })],
  ["Link ohne https", I, [], proof({ method: "back_link", place: "own_site", address: "http://www.beispiel-person.ch" })],
  ["Link, LinkedIn heisst anders", I, [], proof({ method: "back_link", place: "own_site", address: "https://www.linkedin.com/in/beispiel" })],
  ["Link, ORCID ist keine", I, [], proof({ method: "back_link", place: "orcid", address: "https://www.beispiel-person.ch" })],
  ["Gespräch", I, [], proof({ method: "call" })],
  ["Gespräch zweimal", I, [proof({ method: "call" }), proof({ method: "call" })], proofs],
  ["Gespräch, die Person will es selbst abschliessen", I, [proof({ method: "call" })], complete({})],
  ["unbekannter Weg", I, [], proof({ method: "ausweis" })],
  ["fremder Beleg", G, [[I, proof(ORG)]], complete({ code: "123456" })],
  // ---- Einladungen
  ["einladen", TEAM, [], invite],
  ["einladen ohne Team", G, [], invite],
  ["Einladung zurücknehmen", TEAM, [invite], ["DELETE", "/invitations/LETZTE"]],
  ["Einladung, die es nicht gibt", TEAM, [], ["DELETE", "/invitations/gibt-es-nicht"]],
];

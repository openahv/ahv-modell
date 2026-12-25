// Absichtliche Fehler, je einer an einer heiklen Stelle. «from» muss in der Datei genau einmal vorkommen.
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: Hier stehen Ausschnitte aus dem Quelltext.

import { SIGN_IN } from "./fehler-anmelden.js";
import { WORKPLACE } from "./fehler-begruendung.js";
import { DATA } from "./fehler-daten.js";
import { DOCUMENTS } from "./fehler-dokumente.js";
import { DESK } from "./fehler-flaeche.js";
import { EDITIONS } from "./fehler-fassungen.js";
import { QUESTIONS } from "./fehler-fragen.js";
import { CHARTS } from "./fehler-grafiken.js";
import { REPORTS } from "./fehler-meldungen.js";
import { NOTES } from "./fehler-notizen.js";
import { PERSON } from "./fehler-person.js";
import { PAGES } from "./fehler-seiten.js";
import { SAVING } from "./fehler-speichern.js";
import { PROPOSALS } from "./fehler-vorschlaege.js";

const RIGHTS = ["tests/kern/vertrag.test.js"];
const SESSION = ["tests/kern/sitzung.test.js"];
const LIMIT = ["tests/kern/grenzen.test.js", "tests/kern/vertrag.test.js"];
const DECISIONS = ["tests/konten/entscheide.test.js"];
const LIST = ["tests/kern/loeschliste.test.js"];

const SHIP = { file: "werkzeuge/ausliefern.js", tests: ["tests/werk/ausliefern.test.js"] };

/** `only`: nur die Tests, deren Name dazu passt. Spart Zeit, wo eine Datei lange dauert. */
export const MISTAKES = [
  { name: "Ausliefern: ohne Sicherung geht es auch", from: 'if (target === "echt" && mode === "an" && withoutCopies)', to: "if (false)", ...SHIP },
  { name: "Ausliefern: eine leere Angabe fällt nicht auf", from: 'if (mode === "an" && empty.length)', to: "if (false)", ...SHIP },
  {
    name: "Cookie: Unterschrift wird nicht geprüft",
    file: "src/kern/sitzung.js",
    from: "new TextEncoder().encode(token))) ? token : null",
    to: "new TextEncoder().encode(token))) ? token : token",
    tests: SESSION,
  },
  { name: "Cookie: für Skripte lesbar", file: "src/kern/sitzung.js", from: "Secure; HttpOnly;", to: "Secure;", tests: SESSION },
  {
    name: "Cookie: bleibt auf einem fremden Gerät liegen",
    file: "src/kern/sitzung.js",
    from: "${ownDevice ? `Max-Age",
    to: "${true ? `Max-Age",
    tests: SESSION,
  },
  {
    name: "Sitzung: abgelaufene gelten weiter",
    file: "src/kern/sitzung.js",
    from: "WHERE s.token = ? AND s.expiresAt > ?`",
    to: "WHERE s.token = ? AND ? <> ''`",
    tests: SESSION,
  },
  { name: "Sitzung: keine Höchstdauer", file: "src/kern/sitzung.js", from: ".sort()[0]; // was früher kommt", to: "[0];", tests: SESSION },
  {
    name: "Sitzung: im Team so lange wie sonst",
    file: "src/kern/sitzung.js",
    from: 'role === "team" ? "team" : ownDevice',
    to: "ownDevice",
    tests: SESSION,
  },
  {
    name: "Sitzung: erster Schritt so lange wie eine ganze",
    file: "src/kern/sitzung.js",
    from: 'factorAt === null ? "first" : role',
    to: "role",
    tests: SESSION,
  },
  { name: "Rechte: erster Schritt genügt", file: "src/kern/rechte.js", from: 'right !== "first_step" && !member.full', to: "false", tests: RIGHTS },
  {
    name: "Rechte: Gesperrte dürfen alles",
    file: "src/kern/rechte.js",
    from: 'member.status === "blocked" && !whenBlocked',
    to: "false",
    tests: RIGHTS,
  },
  {
    name: "Rechte: Bestätigung wird nicht verlangt",
    file: "src/kern/rechte.js",
    from: 'right === "verified" && !member.verified',
    to: "false",
    tests: RIGHTS,
  },
  { name: "Rechte: alle sind im Team", file: "src/kern/rechte.js", from: 'right === "team" && member.role !== "team"', to: "false", tests: RIGHTS },
  {
    name: "Rechte: alter Faktor gilt als frisch",
    file: "src/kern/rechte.js",
    from: "const FRESH = { minutes: 10 }",
    to: "const FRESH = { minutes: 60 }",
    tests: RIGHTS,
  },
  {
    name: "Rechte: ohne zweiten Faktor geht jeder heikle Schritt",
    file: "src/kern/rechte.js",
    from: '!(right === "first_step" && member.noFactor)',
    to: "!member.noFactor",
    tests: RIGHTS,
    only: "jede Lage",
  },
  { name: "Grenzen: einer zu viel", file: "src/kern/grenzen.js", from: "AND period > ?) < ?", to: "AND period > ?) <= ?", tests: LIMIT },
  {
    name: "Grenzen: um Mitternacht beginnt alles neu",
    file: "src/kern/grenzen.js",
    from: "new Set([clock.day(), clock.plus({ seconds: -rule.seconds }).slice(0, 10)])",
    to: "new Set([clock.day()])",
    tests: LIMIT,
  },
  { name: "Grenzen: Abgelehntes zählt bei der Adresse mit", file: "src/kern/grenzen.js", from: "    await giveBack();\n", to: "", tests: LIMIT },
  {
    name: "Grenzen: Wieder öffnen vergisst, was vor Mitternacht war",
    file: "src/kern/grenzen.js",
    from: "JSON.stringify(names)]",
    to: "JSON.stringify(names.slice(0, 1))]",
    tests: LIMIT,
    only: "wieder öffnen",
  },
  {
    name: "Grenzen: Adresse im Klartext",
    file: "src/kern/grenzen.js",
    from: ":${subject}`;",
    to: ":${value}`;",
    tests: LIMIT,
  },
  {
    name: "Rechenaufgabe: dieselbe Lösung gilt immer wieder",
    file: "src/kern/raetsel.js",
    from: "return used === 1;",
    to: "return used >= 1;",
    tests: ["tests/kern/raetsel.test.js"],
  },
  {
    name: "Rechenaufgabe: gelöst öffnet sie auch eine feste Grenze",
    file: "src/kern/grenzen.js",
    from: 'if (rule.then === "puzzle" && (await checkPuzzle(puzzle))) continue;',
    to: "if (await checkPuzzle(puzzle)) continue;",
    tests: ["tests/kern/raetsel.test.js"],
    only: "keine feste Grenze",
  },
  { name: "Entscheid über sich selbst", file: "src/konten/entscheide.js", from: "if (id === by.id)", to: "if (false)", tests: DECISIONS },
  {
    name: "Sperren lässt Sitzungen offen",
    file: "src/konten/entscheide.js",
    from: 'const endSessions = (id) => ["DELETE FROM auth_session WHERE userId = ?", id];',
    to: 'const endSessions = (id) => ["DELETE FROM auth_session WHERE userId = ? AND 1 = 0", id];',
    tests: DECISIONS,
  },
  {
    name: "Sperren steht nicht in der Löschliste",
    file: "src/konten/entscheide.js",
    from: '    await rememberGone(person.id, "blocked");\n',
    to: "",
    tests: DECISIONS,
  },
  {
    name: "Entsperren bleibt in der Löschliste",
    file: "src/konten/entscheide.js",
    from: '    await forgetGone(person.id, "blocked");\n',
    to: "",
    tests: DECISIONS,
  },
  {
    name: "Zurücksetzen lässt das Passwort stehen",
    file: "src/konten/anmelden.js",
    from: '  ["DELETE FROM auth_account WHERE userId = ?", memberId],\n',
    to: "",
    tests: DECISIONS,
  },
  {
    name: "Zurücksetzen ohne Wartezeit",
    file: "src/konten/entscheide.js",
    from: "RESET_WAIT = { hours: 72 }",
    to: "RESET_WAIT = { hours: 0 }",
    tests: DECISIONS,
  },
  {
    name: "Entscheid: Die Mail nennt keinen Grund",
    file: "src/konten/entscheide.js",
    from: "reason: reasonOf(decision) });",
    to: 'reason: "" });',
    tests: DECISIONS,
    only: "Weg, sich zu wehren",
  },
  {
    name: "Entscheid: Der Name der Person steht im Protokoll",
    file: "src/konten/entscheide.js",
    from: "withoutNames(reasonOf(decision), person.names)",
    to: "reasonOf(decision)",
    tests: DECISIONS,
    only: "Weg, sich zu wehren",
  },
  {
    name: "Entscheid: Ohne Namen fehlen im Protokoll die Wörter «neue» und «Person»",
    file: "src/konten/entscheide.js",
    from: "filter((name) => name && name !== NEW_NAME)",
    to: "filter(Boolean)",
    tests: DECISIONS,
    only: "noch keinen Namen",
  },
  {
    name: "Entscheid: Der Grund ist zu lang für die Mail",
    file: "src/konten/entscheide.js",
    from: "if (ACCESS.has(decision.decision) && reasonOf",
    to: "if (false && reasonOf",
    tests: DECISIONS,
    only: "passt immer in die Mail",
  },
  {
    name: "Entscheid: Ein Zeilenwechsel im Grund sieht aus wie ein Absatz von uns",
    file: "src/konten/entscheide.js",
    from: '.replace(/[\\s\\p{Cc}]+/gu, " ")',
    to: "",
    tests: DECISIONS,
    only: "Weg, sich zu wehren",
  },
  {
    name: "Entscheid ohne Grund",
    file: "src/konten/entscheide.js",
    from: "if (NEEDS_REASON.has(decision.decision) &&",
    to: "if (false &&",
    tests: DECISIONS,
  },
  {
    name: "Löschliste: Wiedergekommenes fällt nicht auf",
    file: "src/kern/loeschliste.js",
    from: "if (back) throw",
    to: "if (false) throw",
    tests: LIST,
  },
  {
    name: "Löschliste: alles nach einem Monat vergessen",
    file: "src/kern/loeschliste.js",
    from: "KEEP_DAYS = 60",
    to: "KEEP_DAYS = 30",
    tests: LIST,
  },
  {
    name: "Löschliste: ein früherer Zeitpunkt überschreibt den späteren",
    file: "src/kern/loeschliste.js",
    from: " WHERE excluded.at > stop_list.at",
    to: "",
    tests: LIST,
  },
  ...SIGN_IN,
  ...PERSON,
  ...DATA,
  ...DOCUMENTS,
  ...SAVING,
  ...WORKPLACE,
  ...DESK,
  ...NOTES,
  ...CHARTS,
  ...PAGES,
  ...REPORTS,
  ...PROPOSALS,
  ...EDITIONS,
  ...QUESTIONS,
];

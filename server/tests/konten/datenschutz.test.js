// Was der Server über Menschen speichert, steht auf der Datenschutzseite, und zwar ab der Stufe, in der es sich füllt. Dieser Test kennt jede Spalte der
// Datenbank. Kommt eine neue dazu, wird er rot, bis hier steht, welche Worte auf der Seite sie erklären. Fehlen solche Worte, gehören sie zuerst auf die Seite.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";
import { KEEP } from "../../src/konten/aufraeumen.js";
import { db, secondDb } from "../../src/plattform/index.js";
import { confirmedAccount, newAccount, passkeySignIn } from "../hilfe/konto.js";
import { newServer } from "../hilfe/server.js";

const read = (path) => readFileSync(new URL(`../../../web/${path}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const PAGE = read("texts/de/plattform/seiten/datenschutz.md");
/** Die Seite, wie sie in dieser Stufe zu lesen ist. */
const pageAt = (stage) =>
  PAGE.split("\n")
    .filter((line) => [...line.matchAll(/<!--ab (\d)-->/g)].every(([, from]) => Number(from) <= stage))
    .join("\n")
    .replace(/ ?<!--.*?-->/g, "");

const TEAM = "wer was entschieden hat und warum";
const SINCE = "seit wann ein Zugang gilt und welche Ersatzcodes schon gebraucht sind";
const WORK = "Ihre Arbeit. Privat, bis Sie sie teilen oder veröffentlichen.";
// Ab welcher Stufe sich die Tabelle füllt, und zu welchen Worten auf der Seite ihre Spalten gehören. «nichts» sagt nichts über einen Menschen, «leer» bleibt
// immer leer. Ein Stern heisst: die ganze Tabelle.
const TABLES = {
  auth_user: [1, { "Zum Anmelden und für wichtige Nachrichten": "email", leer: "name image", nichts: "id emailVerified createdAt updatedAt" }],
  auth_session: [
    1,
    {
      "Mit Zeit und Namen des Browsers, ohne IP-Adresse": "userAgent createdAt updatedAt expiresAt factorAt",
      "«eigen» oder «fremd» für das Gerät": "ownDevice",
      leer: "ipAddress",
      nichts: "id token userId",
    },
  ],
  auth_account: [
    1,
    {
      "Passwort und Ersatzcodes stehen nur als Prüfwert da": "password",
      [SINCE]: "createdAt updatedAt",
      leer: "accessToken refreshToken idToken accessTokenExpiresAt refreshTokenExpiresAt scope",
      nichts: "id accountId providerId userId",
    },
  ],
  auth_token: [1, { nichts: "id identifier value expiresAt createdAt updatedAt" }], // Links und Aufgaben für Passkeys, nach einer Stunde weg
  auth_totp: [1, { "Der Schlüssel Ihrer App liegt verschlüsselt bei uns": "secret", [SINCE]: "createdAt", nichts: "id userId verified" }],
  auth_passkey: [
    1,
    {
      "einen öffentlichen Schlüssel, den Namen und die Art des Geräts": "name publicKey credentialID counter deviceType backedUp transports aaguid",
      [SINCE]: "createdAt",
      nichts: "id userId",
    },
  ],
  member: [
    1,
    {
      "Wann Sie es eröffnet haben, der Tag Ihres letzten Besuchs, welche Hinweise Sie schon kennen": "created_at last_seen_on notice_seen",
      "ob es gesperrt ist, zum Team gehört oder Dienst hat": "status role reset_from",
      "schreiben wir Ihnen zwei Mails": "unused_mails unused_mailed_on",
      nichts: "id",
    },
  ],
  profile: [
    1,
    {
      "<dt>Name, Tätigkeit, Interessenbindungen</dt>": "display_name handle headline interests interests_updated_at",
      "die Adresse Ihrer Webseite, für wen Sie sprechen und was Sie über sich schreiben": "website speaks_for speaks_for_confirmed_at about",
      "Schaut das Team eine neue Angabe zuerst an, speichern wir auch diese und seine Antwort": "pending pending_since answer text_changed_at",
      [TEAM]: "hidden_at hidden_by hidden_rule hidden_reason",
      nichts: "member_id link_code visible revision updated_at",
    },
  ],
  consent: [
    1,
    {
      "Wozu Sie Ja gesagt haben, zu welchem Wortlaut und wann, auch wann Sie es zurückgezogen haben":
        "purpose object text_version given_at withdrawn_at",
      nichts: "id member_id",
    },
  ],
  recovery_code: [
    1,
    { "Passwort und Ersatzcodes stehen nur als Prüfwert da": "code_hash", [SINCE]: "created_at used_at", nichts: "member_id number kept" },
  ],
  mail_code: [
    1,
    {
      "Brechen Sie das Eröffnen ab, löschen wir Ihre Adresse nach spätestens zwei Stunden": "email data",
      nichts: "id purpose member_id code_hash wrong created_at expires_at",
    },
  ],
  invitation: [
    1,
    {
      "Die Adresse, an die wir geschrieben haben": "email",
      "Welche Organisation wir eingeladen haben, bleibt 60 Tage stehen": "org_domain organisation role created_at expires_at used_at",
      [TEAM]: "invited_by",
      nichts: "id token_hash",
    },
  ],
  security_event: [1, { "<dt>Anmeldungen und Änderungen am Konto</dt>": "kind at device", nichts: "id member_id" }],
  org_domain: [2, { "bei welcher Domain": "domain organisation audience staff_page", [TEAM]: "checked_by checked_at" }],
  verification: [
    2,
    {
      "Wann und auf welchem Weg Sie das Team bestätigt hat, unter welchem Namen und bei welcher Domain":
        "method strength status confirmed_name proof_domain public_label requested_at submitted_at expires_at",
      "<dt>Adresse bei Ihrer Organisation</dt>": "pending_email",
      "<dt>Seite mit Ihrem Link</dt>": "place proof_url findings",
      "<dt>Ein Nein zu Ihrer Bestätigung</dt>": "reason",
      [TEAM]: "decided_at decided_by",
      nichts: "id member_id code_hash code_expires_at code_attempts reminded",
    },
  ],
  mail_queue: [1, { "Zum Anmelden und für wichtige Nachrichten": "template member_id data created_at", nichts: "id ticket_id attempts next_try_at" }],
  counter: [1, { "Gezählt wird mit einem Prüfwert, der jeden Tag anders entsteht": "name period value" }],
  ticket: [
    1,
    {
      "Ihren Text und die Angaben, die Sie vor dem Senden sehen":
        "kind subject document_id about_id case_key context body wants_reply member_id reporter_name reply_email email_confirmed_at",
      "eine Kopie der Stelle": "evidence",
      "unsere Antworten und welche davon Sie gelesen haben": "read_at",
      [TEAM]: "handled_by handled_at decided_by not_by result outcome outcome_public",
      nichts:
        "id code secret_hash client_key state due_at alarms github_issue issue_closed fixed_version created_at updated_at closed_at delete_on person_gone",
    },
  ],
  ticket_message: [1, { "unsere Antworten und welche davon Sie gelesen haben": "author body created_at", nichts: "id ticket_id goes_with_person" }],
  audit_log: [1, { [TEAM]: "at actor_id action object reason", nichts: "id" }],
  setting: [1, { "ob es gesperrt ist, zum Team gehört oder Dienst hat": "value", [TEAM]: "changed_at changed_by", nichts: "name" }],
  switch: [1, { [TEAM]: "changed_at changed_by", nichts: "name is_on" }],
  job_run: [1, { nichts: "*" }],
  d1_migrations: [1, { nichts: "*" }],
  stop_list: [1, { "<dt>Liste des Gelöschten</dt>": "subject what at" }],
  list_change: [1, { nichts: "*" }],
  gate: [1, { nichts: "*" }],
  // Ab Stufe 2 gehört alles zur eigenen Arbeit einer Person
  document: [2, { [WORK]: "*" }],
  document_snapshot: [2, { [WORK]: "*" }],
  note: [2, { [WORK]: "*" }],
  shelf: [2, { [WORK]: "*" }],
  space: [2, { [WORK]: "used notes", nichts: "owner_id" }], // wie viel Platz diese Arbeit braucht. In Stufe 1 steht bei allen null
  edition: [2, { [WORK]: "*" }],
  edition_result: [2, { [WORK]: "*" }],
  link_bar: [2, { [WORK]: "*" }], // wie bei der Fassung die Regel und der Satz des Teams, dazu ein Prüfwert statt des Textes
  precaution: [2, { "Wurde die Stelle verborgen": "*" }],
  link_gate: [2, { [WORK]: "document_id", [TEAM]: "closed_at closed_by rule reason" }],
  tombstone: [2, { nichts: "*" }], // nur die Kennung eines gelöschten Vorschlags
};
/** Diese Tabellen erklärt die Seite noch nicht. Bis dahin darf auch die Stufe nicht offen sein, in der sie sich füllen. */
const OPEN = { statement: 2 }; // Stellungnahmen anderer zu einem Vorschlag, mit Namen. Füllt noch niemand

const allTables = async () => {
  const found = [];
  for (const handle of [db, secondDb])
    for (const { name } of await handle.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"))
      found.push([name, (await handle.all("SELECT name FROM pragma_table_info(?)", name)).map((column) => column.name), handle]);
  return found;
};
const WORDLESS = ["nichts", "leer"];

test("zu jeder Spalte der Datenbank steht hier, welche Worte der Datenschutzseite sie erklären", async () => {
  await newServer();
  const found = await allTables();
  for (const [name, columns] of found) {
    if (name in OPEN) continue;
    assert.ok(TABLES[name], `Neue Tabelle «${name}». Welche Worte auf der Datenschutzseite sagen, was darin steht?`);
    const named = Object.values(TABLES[name][1]).flatMap((list) => list.split(" "));
    if (named.includes("*")) continue;
    assert.deepEqual(named.toSorted(), columns.toSorted(), `«${name}»: Jede Spalte steht hier genau einmal`);
  }
  const names = new Set(found.map(([name]) => name));
  for (const name of [...Object.keys(TABLES), ...Object.keys(OPEN)]) assert.ok(names.has(name), `Die Tabelle «${name}» gibt es nicht mehr`);
});

for (const stage of [1, 2, 3]) {
  test(`in Stufe ${stage} stehen diese Worte auch auf der Datenschutzseite`, () => {
    const page = pageAt(stage);
    for (const [name, [from, words]] of Object.entries(TABLES))
      for (const phrase of Object.keys(words))
        assert.ok(from > stage || WORDLESS.includes(phrase) || page.includes(phrase), `«${phrase}» fehlt. Das erklärt ${name}: ${words[phrase]}`);
  });
}

test("was die Seite noch nicht erklärt, füllt sich auch noch nicht", () => {
  const { plattform_stufe: stage } = parse(read("site.yaml"));
  for (const [name, from] of Object.entries(OPEN)) assert.ok(stage < from, `Zuerst gehört «${name}» auf die Datenschutzseite`);
});

test("was hier «leer» heisst, bleibt bei einem Konto mit allem auch leer", async () => {
  const server = await newServer({ stage: 1 });
  const { browser, device } = await newAccount(server, "person@beispiel.test", { role: "team", app: true, codes: true });
  await passkeySignIn(browser, device);
  for (const [name, , handle] of await allTables()) {
    const empty = TABLES[name]?.[1].leer?.split(" ") ?? [];
    const rows = empty.length ? await handle.all(["SELECT * FROM", name].join(" ")) : [];
    assert.ok(!empty.length || rows.length, `In «${name}» steht in diesem Test nichts`);
    for (const row of rows) for (const column of empty) assert.ok(!row[column], `${name}.${column}: ${row[column]}`);
  }
});

test("Fristen und Cookies auf der Seite stimmen", async () => {
  assert.match(PAGE, new RegExp(`Welche Organisation wir eingeladen haben, bleibt ${KEEP.invitation} Tage stehen`));
  const browser = await confirmedAccount(await newServer({ stage: 1 }), "person@beispiel.test", { role: "team" });
  // Zeigen, dass man es ist, und einrichten: Beides beginnt mit einer Aufgabe, und die steht im dritten Cookie
  for (const path of ["/session/passkey/start", "/account/factors/passkey/start"]) {
    const cookies = (await browser.call("POST", path)).headers.getSetCookie();
    assert.deepEqual(
      cookies.map((cookie) => /Max-Age=(\d+)/.exec(cookie)[1]),
      ["300"],
      path,
    );
  }
  assert.match(pageAt(1), /Richten Sie Finger, Gesicht oder PIN ein oder zeigen Sie damit, dass Sie es sind, kommt kurz vorher ein drittes dazu\./);
  assert.match(pageAt(1), /Danach verschwindet es wieder, spätestens nach fünf Minuten\./);
});

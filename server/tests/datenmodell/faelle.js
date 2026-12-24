// Was in der Datenbank nie gehen darf und was immer gehen muss. Ohne diese Fälle ändert niemand eine Regel in server/migrations/.
//
// Wer eine Tabelle oder eine Regel ändert, lässt vorher und nachher alle Fälle laufen und ergänzt einen, der ohne die Änderung scheitert:
//   npm test                    in SQLite, wenige Sekunden
//   npm run test:gegenprobe     lässt jede Regel einmal weg und schaut, ob ein Fall es merkt
//   npm run test:d1             dieselben Fälle im Motor von D1
//
// Ein Schritt ist [sql, ...werte]. Bei blocks() muss der letzte Schritt scheitern und jeder davor gelingen. Bei works() gelingen alle, und danach
// stimmt, was in der Liste am Schluss steht: [sql, erwarteter Wert].

export const NOW = "2027-03-01T10:00:00.000Z";
const LATER = "2027-03-09T10:00:00.000Z";
const DOC = "d".repeat(26);
const DOC2 = "e".repeat(26);
const COMMIT = "a".repeat(40);

export const CASES = [];
const blocks = (name, ...steps) => CASES.push({ name, allowed: false, steps, after: [] });
const works = (name, steps, after = []) => CASES.push({ name, allowed: true, steps, after });

// Ausgangslage: p1 ist bestätigt und hat einen privaten Vorschlag, p2 ist nicht bestätigt, t1 und t2 sind im Team
const account = (person, role = "member") => [
  ["INSERT INTO auth_user (id, email, createdAt, updatedAt) VALUES (?, ?, ?, ?)", person, `${person}@beispiel.test`, NOW, NOW],
  ["INSERT INTO member (id, role, created_at) VALUES (?, ?, ?)", person, role, NOW],
  ["INSERT INTO profile (member_id, display_name, headline, updated_at) VALUES (?, ?, 'Tätigkeit', ?)", person, `Beispielperson ${person}`, NOW],
];
const verified = (person, { name = null, by = "t2", prefix = "v" } = {}) => [
  "INSERT INTO verification (id, member_id, method, strength, status, confirmed_name, public_label, requested_at, decided_at, decided_by, expires_at) VALUES (?, ?, 'org_email', 'strong', 'confirmed', ?, 'Person bestätigt über …', ?, ?, ?, ?)",
  `${prefix}-${person}`,
  person,
  name ?? `Beispielperson ${person}`,
  NOW,
  NOW,
  by,
  NOW,
];
const document = (id = DOC, code = "K7M2QX", person = "p1") => [
  "INSERT INTO document (id, code, kind, owner_id, title, draft, created_at, updated_at) VALUES (?, ?, 'proposal', ?, 'Titel', '{}', ?, ?)",
  id,
  code,
  person,
  NOW,
  NOW,
];
const consent = (id = "e1", { person = "p1", object = DOC } = {}) => [
  "INSERT INTO consent (id, member_id, purpose, object, text_version, given_at) VALUES (?, ?, 'publish', ?, '2027-01', ?)",
  id,
  person,
  object,
  NOW,
];

export const START = [...account("p1"), ...account("p2"), ...account("t1", "team"), ...account("t2", "team"), verified("p1"), document(), consent()];

const insert = (table, fields) => [
  `INSERT INTO ${table} (${Object.keys(fields).join(", ")}) VALUES (${Object.keys(fields)
    .map(() => "?")
    .join(", ")})`,
  ...Object.values(fields),
];

const submit = (
  number,
  {
    basis = "1",
    title = "Titel eins",
    name = "Beispielperson p1",
    headline = "Tätigkeit",
    speaksFor = "",
    consent: given = "e1",
    doc = DOC,
    ...more
  } = {},
) =>
  insert("edition", {
    document_id: doc,
    number,
    state: "waiting",
    title,
    summary: "kurz",
    content: `{"text": ${number}}`,
    basis: basis.repeat(64),
    author_name: name,
    author_headline: headline,
    author_speaks_for: speaksFor,
    author_interests: "[]",
    consent_id: given,
    submitted_at: NOW,
    ...more,
  });
const compute = (number, { by = "t1", copyOf = null, result = "{}", doc = DOC } = {}) => [
  "INSERT INTO edition_result (document_id, number, model_commit, model_version, data_as_of, card, result, computed_by, computed_at, copied_from) VALUES (?, ?, ?, '1.1', '2026-11-30', '{}', ?, ?, ?, ?)",
  doc,
  number,
  COMMIT,
  result,
  by,
  NOW,
  copyOf,
];
const approve = (number, { by = "t1", at = NOW, doc = DOC } = {}) => [
  "UPDATE edition SET state = 'public', decided_by = ?, decided_at = ?, published_at = coalesce(published_at, ?) WHERE document_id = ? AND number = ?",
  by,
  at,
  at,
  doc,
  number,
];
// So veröffentlicht der Server, wenn nur Text neu ist: ohne Entscheid
const publishAlone = (number) => [
  "UPDATE edition SET state = 'public', published_at = coalesce(published_at, ?) WHERE document_id = ? AND number = ?",
  NOW,
  DOC,
  number,
];
const reject = (number, { by = "t1" } = {}) => [
  "UPDATE edition SET state = 'rejected', reason_code = 'regel', decided_by = ?, decided_at = ? WHERE document_id = ? AND number = ?",
  by,
  NOW,
  DOC,
  number,
];
const hide = (number, { by = "t1" } = {}) => [
  "UPDATE edition SET state = 'hidden', reason_code = 'regel', decided_by = ?, decided_at = ? WHERE document_id = ? AND number = ?",
  by,
  LATER,
  DOC,
  number,
];
const withdraw = (number) => ["UPDATE edition SET withdrawn_at = ? WHERE document_id = ? AND number = ?", LATER, DOC, number];
const report = (id, kind, { about = "p1", from = null, doc = DOC, ...more } = {}) =>
  insert("ticket", {
    id,
    code: `${id}AAAAAA`.slice(0, 6),
    secret_hash: "h",
    client_key: id,
    kind,
    subject: "vorschlag:K7M2QX/1",
    body: "Text",
    due_at: NOW,
    document_id: doc,
    about_id: about,
    member_id: from,
    created_at: NOW,
    updated_at: NOW,
    ...more,
  });

const EXPIRED = ["UPDATE verification SET status = 'expired'"];
const FIRST = [submit(1), compute(1), approve(1)];
const TEXT_ONLY = [submit(2), compute(2, { copyOf: 1 }), publishAlone(2)];
const OWNED = [
  ["member", "id"],
  ["profile", "member_id"],
  ["verification", "member_id"],
  ["consent", "member_id"],
  ["document", "owner_id"],
  ["note", "owner_id"],
];

// Konto und Person
blocks("dieselbe Mail in anderer Schreibweise", [
  "INSERT INTO auth_user (id, email, createdAt, updatedAt) VALUES ('x', 'P1@Beispiel.test', ?, ?)",
  NOW,
  NOW,
]);
blocks("IP-Adresse in der Sitzung", [
  "INSERT INTO auth_session (id, expiresAt, token, createdAt, updatedAt, ipAddress, userId) VALUES ('s', ?, 't', ?, ?, '192.0.2.1', 'p1')",
  NOW,
  NOW,
  NOW,
]);
blocks("Anmeldung über Dritte", [
  "INSERT INTO auth_account (id, accountId, providerId, userId, createdAt, updatedAt) VALUES ('a', 'x', 'linkedin', 'p1', ?, ?)",
  NOW,
  NOW,
]);
blocks("Adresse des Profils mit Sonderzeichen", ["UPDATE profile SET handle = 'beispiel/../b' WHERE member_id = 'p1'"]);
blocks("Interessen als freier Text", ["UPDATE profile SET interests = 'keine' WHERE member_id = 'p1'"]);
blocks("Webseite mit javascript:", ["UPDATE profile SET website = 'javascript:alert(1)' WHERE member_id = 'p1'"]);
blocks("«spricht für den Verband» ohne Bestätigung im Profil", ["UPDATE profile SET speaks_for = 'Beispiel-Verband' WHERE member_id = 'p1'"]);
blocks("Bestätigung ohne Menschen", verified("p2", { by: null }));
blocks("sich selbst bestätigen", verified("p2", { by: "p2" }));
blocks("Mail der Organisation nach dem Entscheid behalten", ["UPDATE verification SET pending_email = 'a@beispiel.test'"]);
blocks(
  "Einwilligung fürs Konto zurückziehen und das Konto behalten",
  ["INSERT INTO consent (id, member_id, purpose, text_version, given_at) VALUES ('k1', 'p1', 'account', '1', ?)", NOW],
  ["UPDATE consent SET withdrawn_at = ? WHERE id = 'k1'", NOW],
);

// Was öffentlich wird
blocks("Entwurf über 200 kB", ["UPDATE document SET draft = ?", `"${"x".repeat(200001)}"`]);
blocks("Dokument beginnt öffentlich", [
  "INSERT INTO document (id, code, kind, owner_id, draft, public_edition, created_at, updated_at) VALUES (?, 'AAAAAA', 'chart', 'p1', '{}', 1, ?, ?)",
  DOC2,
  NOW,
  NOW,
]);
blocks("Fassung ohne Einwilligung", submit(1, { consent: null }));
blocks(
  "Fassung mit der Einwilligung zu einem anderen Dokument",
  document(DOC2, "R4TW8H"),
  consent("e2", { object: DOC2 }),
  submit(1, { consent: "e2" }),
);
blocks("Fassung mit widerrufener Einwilligung", ["UPDATE consent SET withdrawn_at = ?", NOW], submit(1));
blocks("Fassung sofort öffentlich", submit(1, { state: "public", published_at: NOW }));
blocks("Verfasserin trägt sich beim Einreichen als Freigabe ein", submit(1, { decided_by: "p1", decided_at: NOW }));
blocks("öffentlich ohne nachgerechnetes Ergebnis", submit(1), approve(1));
blocks("erste Fassung öffentlich, niemand hat freigegeben", submit(1), compute(1), publishAlone(1));
blocks(
  "abgelehnt, dann nur ein Wort geändert, sofort öffentlich",
  submit(1),
  compute(1),
  reject(1),
  submit(2),
  compute(2, { copyOf: 1 }),
  publishAlone(2),
);
blocks("verborgen, dann nur ein Wort geändert, sofort öffentlich", ...FIRST, hide(1), ...TEXT_ONLY);
blocks("zurückgezogen, dann nur ein Wort geändert, sofort öffentlich", ...FIRST, withdraw(1), ...TEXT_ONLY);
blocks(
  "Zahlen abgelehnt, dieselben Zahlen mit neuem Text",
  ...FIRST,
  submit(2, { basis: "2" }),
  compute(2),
  reject(2),
  submit(3, { basis: "2" }),
  compute(3, { copyOf: 2 }),
  publishAlone(3),
);
blocks(
  "Text abgelehnt, derselbe Text mit den öffentlichen Zahlen",
  ...FIRST,
  submit(2, { title: "Neuer Titel" }),
  reject(2),
  submit(3),
  compute(3, { copyOf: 1 }),
  publishAlone(3),
);
blocks("neuer Titel ohne Freigabe", ...FIRST, submit(2, { title: "Ganz anderer Titel" }), compute(2, { copyOf: 1 }), publishAlone(2));
blocks("neue Tätigkeit ohne Freigabe", ...FIRST, submit(2, { headline: "Mitglied des Nationalrats" }), compute(2, { copyOf: 1 }), publishAlone(2));
blocks("anderer Name als der bestätigte, auch mit Freigabe", submit(1, { name: "Bekannte Person" }), compute(1), approve(1));
blocks("«für den Verband» ohne dessen Ja, auch mit Freigabe", submit(1, { speaksFor: "Beispiel-Verband" }), compute(1), approve(1));
blocks("dringende Meldung offen, nur Text neu", ...FIRST, report("m1", "threat"), ...TEXT_ONLY);
blocks("verborgen, dieselbe Fassung ohne neuen Entscheid wieder öffentlich", ...FIRST, hide(1), publishAlone(1));
blocks("vor dem Erscheinen zurückgenommen, danach freigegeben", submit(1), compute(1), withdraw(1), approve(1));
blocks("Zurückziehen rückgängig machen", ...FIRST, withdraw(1), ["UPDATE edition SET withdrawn_at = NULL"]);
blocks(
  "Person nicht bestätigt, Team gibt trotzdem frei",
  document(DOC2, "R4TW8H", "p2"),
  consent("e2", { person: "p2", object: DOC2 }),
  submit(1, { name: "Beispielperson p2", consent: "e2", doc: DOC2 }),
  compute(1, { doc: DOC2 }),
  approve(1, { doc: DOC2 }),
);
blocks("Person gesperrt, Team gibt trotzdem frei", submit(1), compute(1), ["UPDATE member SET status = 'blocked' WHERE id = 'p1'"], approve(1));
blocks("Bestätigung abgelaufen, neue Fassung", ...FIRST, ["UPDATE verification SET status = 'expired'"], ...TEXT_ONLY);
blocks(
  "Freigabe durch jemanden, der nicht mehr im Team ist",
  submit(1),
  compute(1),
  ["UPDATE member SET role = 'member' WHERE id = 't1'"],
  approve(1),
);
blocks("eigenen Vorschlag freigeben", submit(1), compute(1), approve(1, { by: "p1" }));
const INTO_TEAM = ["UPDATE member SET role = 'team' WHERE id = 'p1'"];
blocks("wer im Team ist, reicht etwas Eigenes ein", INTO_TEAM, submit(1));
blocks("ins Team mit einem öffentlichen Vorschlag", ...FIRST, INTO_TEAM);
blocks("ins Team mit einem wartenden Vorschlag", submit(1), INTO_TEAM);
blocks("veröffentlichten Text ändern", ...FIRST, ["UPDATE edition SET content = '{\"x\": 1}'"]);
blocks("alte Fassung auf einen unbestätigten Namen ändern", ...FIRST, ["UPDATE edition SET author_name = 'Bekannte Person'"]);
blocks(
  "nie erschienen, verborgen, dann nach Ablauf gezeigt",
  submit(1),
  compute(1),
  hide(1),
  EXPIRED,
  approve(1, { at: "2027-03-10T10:00:00.000Z" }),
);
blocks(
  "Bestätigung entzogen, das Team zeigt trotzdem wieder",
  ...FIRST,
  hide(1),
  ["UPDATE verification SET status = 'revoked'"],
  approve(1, { at: "2027-03-10T10:00:00.000Z" }),
);
blocks("eigene Fassung ablehnen", submit(1), reject(1, { by: "p1" }));
blocks("verbergen durch jemanden ohne Rolle im Team", ...FIRST, hide(1, { by: "p2" }));
blocks("die Seite gibt von selbst frei", submit(1), compute(1), approve(1, { by: "system" }));
blocks("die Seite lehnt von selbst ab", submit(1), reject(1, { by: "system" }));
blocks("Entscheid im Nachhinein auf jemand anderen schreiben", ...FIRST, ["UPDATE edition SET decided_by = 'p2'"]);
blocks("Datum des Erscheinens ändern", ...FIRST, ["UPDATE edition SET published_at = ?", LATER]);
blocks("verbergen ohne Regel", ...FIRST, ["UPDATE edition SET state = 'hidden', decided_at = ?", LATER]);
blocks(
  "widerrufen und neu veröffentlicht, dieselbe Nummer mit anderem Text",
  ...FIRST,
  ["UPDATE consent SET withdrawn_at = ?", LATER],
  consent("e9"),
  submit(1, { consent: "e9" }),
);
blocks("Notiz zur Änderung nach dem Erscheinen ändern", ...FIRST, ["UPDATE edition SET change_note = 'anders'"]);
blocks("abgelehnt, zurück auf wartend", submit(1), reject(1), ["UPDATE edition SET state = 'waiting'"]);
blocks("falsche Identität am Profil gemeldet, nur Text neu", ...FIRST, report("m1", "identity", { doc: null, subject: "person" }), ...TEXT_ONLY);
blocks("Bestätigung abgelaufen, neue eigene Worte", ["UPDATE profile SET handle = 'beispielperson-p1' WHERE member_id = 'p1'"], EXPIRED, [
  "UPDATE profile SET about = 'Neu' WHERE member_id = 'p1'",
]);
blocks("Bestätigung abgelaufen, neue Interessen", ["UPDATE profile SET handle = 'beispielperson-p1' WHERE member_id = 'p1'"], EXPIRED, [
  "UPDATE profile SET interests = '[]' WHERE member_id = 'p1'",
]);
blocks("öffentliche Fassung von Hand setzen", ...FIRST, hide(1), ["UPDATE document SET public_edition = 1"]);

// Zahlen
blocks("Ergebnis von einer Person ohne Rolle im Team", submit(1), compute(1, { by: "p2" }));
blocks("Ergebnis zum eigenen Vorschlag", submit(1), compute(1, { by: "p1" }));
blocks("Ergebnis einer Fassung mit anderer Einstellung kopieren", ...FIRST, submit(2, { basis: "2" }), compute(2, { copyOf: 1 }));
blocks("Ergebnis beim Kopieren verändern", ...FIRST, submit(2), compute(2, { copyOf: 1, result: '{"fonds": 99}' }));
blocks("abgelegte Zahl still ändern", ...FIRST, ["UPDATE edition_result SET result = '[]'"]);
const FORGED = compute(1, { result: '{"fonds": 99}' });
blocks("abgelegte Zahl mit INSERT OR REPLACE still ersetzen", ...FIRST, [FORGED[0].replace("INSERT", "INSERT OR REPLACE"), ...FORGED.slice(1)]);
blocks("abgelegte Zahl löschen", ...FIRST, ["DELETE FROM edition_result"]);
blocks("Berichtigung durch eine Person ohne Rolle im Team", ...FIRST, [
  "UPDATE edition_result SET result = '[]', corrected_at = ?, computed_by = 'p2'",
  LATER,
]);

// Meldungen und Verwaltung
blocks("Einspruch entscheidet dieselbe Person", report("m1", "appeal", { not_by: "t1" }), [
  "UPDATE ticket SET state = 'closed', decided_by = 't1', result = 'kept', closed_at = ?, delete_on = ?",
  NOW,
  NOW,
]);
blocks("Meldung zweimal gesendet", report("m1", "feedback"), report("m2", "feedback", { client_key: "m1" }));
blocks("Meldung zu einer Person in der öffentlichen Liste", report("m1", "insult"), ["UPDATE ticket SET outcome_public = 1"]);
blocks("eigenes Profil wieder verbergen oder zeigen", [
  "UPDATE profile SET hidden_at = ?, hidden_by = 'p1', hidden_rule = 'regel' WHERE member_id = 'p1'",
  NOW,
]);
blocks("Profil verbergen ohne Regel", ["UPDATE profile SET hidden_at = ?, hidden_by = 't1' WHERE member_id = 'p1'", NOW]);
blocks(
  "vorläufig verborgen, zweimal dieselbe Fassung",
  ...FIRST,
  ["INSERT INTO precaution (document_id, number, hidden_at) VALUES (?, 1, ?)", DOC, NOW],
  ["INSERT INTO precaution (document_id, number, hidden_at) VALUES (?, 1, ?)", DOC, NOW],
);
blocks("Mail an niemanden", ["INSERT INTO mail_queue (template, created_at, next_try_at) VALUES ('x', ?, ?)", NOW, NOW]);
blocks("KI ohne feste Obergrenze", ["INSERT INTO setting (name, value, changed_at, changed_by) VALUES ('chat_per_day', '5000', ?, 't1')", NOW]);
blocks("unbekannter Schalter", ["INSERT INTO switch (name, is_on, changed_at) VALUES ('alles', 0, ?)", NOW]);
const LOG = [
  "INSERT INTO audit_log (at, actor_id, action, object) VALUES (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 't1', 'edition.approve', 'vorschlag:K7M2QX/1')",
];
blocks("Protokoll ändern", LOG, ["UPDATE audit_log SET reason = 'x'"]);
blocks("Protokoll vor drei Jahren löschen", LOG, ["DELETE FROM audit_log"]);

// Was gehen muss, und was danach gilt
const VISIBLE =
  "SELECT group_concat(number || ':' || is_current || ':' || (withdrawn_at IS NOT NULL), ' ') FROM (SELECT * FROM visible_edition ORDER BY number)";
const HIDDEN = "SELECT group_concat(number, ' ') FROM (SELECT * FROM hidden_edition ORDER BY number)";
const GONE = "SELECT count(*) FROM tombstone WHERE code = 'K7M2QX'";
const REVOKED = ["UPDATE verification SET status = 'revoked'"];
const PROFILE = "SELECT group_concat(handle, ' ') FROM visible_profile";
works("Team gibt die erste Fassung frei", [...FIRST], [[VISIBLE, "1:1:0"]]);
works("nur Text neu, erscheint sofort", [...FIRST, ...TEXT_ONLY], [[VISIBLE, "1:0:0 2:1:0"]]);
works(
  "dasselbe, wenn die rechnende Person das Team verlassen hat",
  [...FIRST, ["UPDATE member SET role = 'member' WHERE id = 't1'"], ...TEXT_ONLY],
  [[VISIBLE, "1:0:0 2:1:0"]],
);
works(
  "wartende Fassung sieht niemand",
  [submit(1)],
  [
    [VISIBLE, null],
    [HIDDEN, null],
  ],
);
works(
  "vor dem Erscheinen zurückgenommen, sieht nie jemand",
  [submit(1), withdraw(1)],
  [
    [VISIBLE, null],
    [HIDDEN, null],
  ],
);
works(
  "verbergen trifft alle Fassungen",
  [...FIRST, ...TEXT_ONLY, hide(2)],
  [
    [VISIBLE, null],
    [HIDDEN, "1 2"],
    ["SELECT public_edition FROM document", null],
  ],
);
works(
  "auch zurückgezogene lassen sich verbergen",
  [...FIRST, ...TEXT_ONLY, withdraw(2), hide(1)],
  [
    [VISIBLE, null],
    [HIDDEN, "1 2"],
  ],
);
works(
  "nach dem Verbergen gibt das Team eine neue Fassung frei, die alte bleibt zu",
  [...FIRST, hide(1), submit(2), compute(2, { by: "t2" }), approve(2, { by: "t2" })],
  [
    [VISIBLE, "2:1:0"],
    [HIDDEN, "1"],
  ],
);
works(
  "danach erscheint nur Text wieder sofort",
  [...FIRST, hide(1), submit(2), compute(2), approve(2, { at: LATER }), submit(3), compute(3, { copyOf: 2 }), publishAlone(3)],
  [[VISIBLE, "2:0:0 3:1:0"]],
);
works(
  "dieselbe Person im Team nimmt ihr Verbergen zurück",
  [...FIRST, hide(1), approve(1, { at: "2027-03-10T10:00:00.000Z" })],
  [[VISIBLE, "1:1:0"]],
);
works(
  "zurückziehen trifft alle, sie bleiben mit Warnband lesbar",
  [...FIRST, ...TEXT_ONLY, withdraw(2)],
  [
    [VISIBLE, "1:0:1 2:0:1"],
    ["SELECT public_edition FROM document", null],
  ],
);
works(
  "dringende Meldung erledigt, nur Text neu",
  [...FIRST, report("m1", "threat", { state: "closed", result: "no_action", decided_by: "t1", closed_at: NOW, delete_on: NOW }), ...TEXT_ONLY],
  [[VISIBLE, "1:0:0 2:1:0"]],
);
works(
  "Stellungnahme bleibt bei der nächsten Fassung",
  [...FIRST, ["INSERT INTO statement VALUES (?, 'Das stimmt so nicht.', 'Beispielperson B', ?)", DOC, NOW], ...TEXT_ONLY],
  [["SELECT statement_by FROM visible_edition WHERE is_current = 1", "Beispielperson B"]],
);
works(
  "gesperrt: alles Öffentliche ist zu",
  [...FIRST, ["UPDATE member SET status = 'blocked' WHERE id = 'p1'"]],
  [
    [VISIBLE, null],
    [HIDDEN, "1"],
  ],
);
const NAMES = "SELECT group_concat(author_name, ' ') FROM visible_edition";
works(
  "neuer bestätigter Name steht von selbst in alten Fassungen",
  [...FIRST, ...TEXT_ONLY, verified("p1", { name: "Neu", prefix: "w" })],
  [[NAMES, "Neu Neu"]],
);
works(
  "neuer Name nach einem späteren Entscheid",
  [
    ...FIRST,
    ["INSERT INTO verification (id, member_id, method, strength, status, requested_at) VALUES ('w', 'p1', 'call', 'strong', 'pending', ?)", NOW],
    [
      "UPDATE verification SET status = 'confirmed', confirmed_name = 'Neu', public_label = 'Person bestätigt über …', decided_by = 't2', decided_at = ?, expires_at = ? WHERE id = 'w'",
      LATER,
      LATER,
    ],
  ],
  [[NAMES, "Neu"]],
);
works(
  "neuer Name erst beantragt, alles bleibt beim alten",
  [
    ...FIRST,
    [
      "INSERT INTO verification (id, member_id, method, strength, status, confirmed_name, requested_at) VALUES ('w', 'p1', 'call', 'strong', 'pending', 'Neu', ?)",
      NOW,
    ],
  ],
  [[NAMES, "Beispielperson p1"]],
);
const AGAIN = approve(1, { at: "2027-03-10T10:00:00.000Z" });
works(
  "vorläufig verborgen, Bestätigung läuft ab, das Team sagt «bleibt sichtbar»",
  [...FIRST, hide(1, { by: "system" }), EXPIRED, AGAIN],
  [[VISIBLE, "1:1:0"]],
);
const FOR_GROUP = ["UPDATE profile SET speaks_for = 'Beispiel-Verband', speaks_for_confirmed_at = ? WHERE member_id = 'p1'", NOW];
works(
  "verborgen, seither spricht die Person nicht mehr für den Verband, wieder gezeigt",
  [
    FOR_GROUP,
    submit(1, { speaksFor: "Beispiel-Verband" }),
    compute(1),
    approve(1),
    hide(1),
    ["UPDATE profile SET speaks_for = '', speaks_for_confirmed_at = NULL WHERE member_id = 'p1'"],
    AGAIN,
  ],
  [[VISIBLE, "1:1:0"]],
);
works(
  "falsche Zahl berichtigen, mit Datum",
  [...FIRST, ["UPDATE edition_result SET result = '{\"fonds\": 109}', corrected_at = ?, computed_by = 't2'", LATER]],
  [["SELECT corrected_at FROM edition_result", LATER]],
);
works(
  "Einwilligung widerrufen: nichts bleibt öffentlich, der Entwurf bleibt privat",
  [...FIRST, ["UPDATE consent SET withdrawn_at = ?", LATER]],
  [
    [VISIBLE, null],
    ["SELECT count(*) FROM edition", 0],
    ["SELECT count(*) FROM edition_result", 0],
    [GONE, 1],
    ["SELECT count(*) FROM document", 1],
  ],
);
works(
  "Papierkorb: Öffentliches und geheimer Link sind weg",
  [...FIRST, ["UPDATE document SET share_token = 'geheim'"], ["UPDATE document SET deleted_at = ?", NOW]],
  [
    ["SELECT count(*) FROM edition", 0],
    [GONE, 1],
    ["SELECT share_token FROM document", null],
  ],
);
works(
  "aus dem Papierkorb geholt und als Fassung 2 neu freigegeben, Fassung 1 bleibt gelöscht",
  [...FIRST, ["UPDATE document SET deleted_at = ?", NOW], ["UPDATE document SET deleted_at = NULL"], submit(2), compute(2), approve(2)],
  [
    [VISIBLE, "2:1:0"],
    ["SELECT group_concat(number) FROM tombstone WHERE code = 'K7M2QX'", "1"],
  ],
);
works(
  "widerrufen, dann als Fassung 2 neu veröffentlicht",
  [...FIRST, ["UPDATE consent SET withdrawn_at = ?", LATER], consent("e9"), submit(2, { consent: "e9" }), compute(2), approve(2)],
  [
    [VISIBLE, "2:1:0"],
    [GONE, 1],
  ],
);
works(
  "Bestätigung entzogen: alles ist zu",
  [...FIRST, REVOKED],
  [
    [VISIBLE, null],
    [HIDDEN, "1"],
  ],
);
const RULE = "SELECT coalesce(rule, 'leer') FROM hidden_edition";
works("verborgen durch das Team: Die Regel steht dabei", [...FIRST, hide(1)], [[RULE, "regel"]]);
works(
  "vorläufig verborgen: ohne Regel",
  [...FIRST, hide(1, { by: "system" })],
  [
    [HIDDEN, "1"],
    [RULE, "leer"],
  ],
);
works("gesperrt: ohne Regel", [...FIRST, ["UPDATE member SET status = 'blocked' WHERE id = 'p1'"]], [[RULE, "leer"]]);
const NUMBERS = "SELECT count(*) FROM visible_result WHERE code = 'K7M2QX'";
works("Zahlen sieht man nur zu Sichtbarem", [...FIRST, submit(2, { basis: "2" }), compute(2)], [[NUMBERS, 1]]);
works("Zahlen verschwinden mit dem Vorschlag", [...FIRST, hide(1)], [[NUMBERS, 0]]);
works(
  "der Satz zur Bestätigung steht auch ohne sichtbares Profil da",
  [...FIRST],
  [
    [PROFILE, null],
    ["SELECT public_label FROM visible_edition", "Person bestätigt über …"],
  ],
);
works(
  "neu bestätigt nach Ablauf: der gültige Satz zählt",
  [...FIRST, EXPIRED, verified("p1", { prefix: "w" })],
  [
    [VISIBLE, "1:1:0"],
    ["SELECT verification FROM visible_edition", "confirmed"],
  ],
);
works(
  "eine Sitzung beginnt ohne Faktor und als fremdes Gerät",
  [["INSERT INTO auth_session (id, expiresAt, token, createdAt, updatedAt, userId) VALUES ('s', ?, 't', ?, ?, 'p1')", NOW, NOW, NOW]],
  [["SELECT ownDevice || ' ' || (factorAt IS NULL) FROM auth_session", "0 1"]],
);
works("ohne eigene Vorschläge ins Team", [INTO_TEAM], [["SELECT role FROM member WHERE id = 'p1'", "team"]]);
works("privaten Entwurf löschen hinterlässt keine Spur", [["DELETE FROM document"]], [[GONE, 0]]);
works(
  "Konto löschen",
  [
    ...FIRST,
    [
      "INSERT INTO note (id, owner_id, document_id, anchor, body, model_version, model_commit, created_at, updated_at) VALUES (?, 'p1', ?, 'jahr:fund_ratio@2045', 'Hier kippt es.', '1.1', ?, ?, ?)",
      "n".repeat(26),
      DOC,
      COMMIT,
      NOW,
      NOW,
    ],
    report("m1", "wrong_number", { evidence: "Beispielperson p1 schreibt …" }),
    report("m2", "insult", { evidence: "Beispielperson p1 schreibt …" }),
    report("m3", "insult", {
      evidence: "Beispielperson p1 schreibt …",
      state: "closed",
      result: "kept",
      decided_by: "t1",
      closed_at: NOW,
      delete_on: NOW,
    }),
    report("m4", "feedback", {
      about: null,
      from: "p1",
      doc: null,
      reporter_name: "Beispielperson p1",
      reply_email: "p1@beispiel.test",
      body: "Freundliche Grüsse, Beispielperson p1",
    }),
    ["INSERT INTO ticket_message VALUES ('n1', 'm4', 'sender', 'Grüsse, Beispielperson p1', ?)", NOW],
    ["DELETE FROM auth_user WHERE id = 'p1'"],
  ],
  [
    ...OWNED.map(([table, field]) => [`SELECT count(*) FROM ${table} WHERE ${field} = 'p1'`, 0]),
    ["SELECT count(*) FROM edition", 0],
    ["SELECT count(*) FROM edition_result", 0],
    [GONE, 1],
    ["SELECT group_concat(id, ' ') FROM (SELECT id FROM ticket WHERE evidence IS NOT NULL ORDER BY id)", "m2"],
    ["SELECT group_concat(id, ' ') FROM (SELECT id FROM ticket WHERE body IS NOT NULL ORDER BY id)", "m2"],
    ["SELECT count(*) FROM ticket_message", 0],
    ["SELECT count(*) FROM ticket WHERE reporter_name IS NOT NULL OR reply_email IS NOT NULL OR member_id IS NOT NULL OR about_id = 'p1'", 0],
  ],
);
const VISIBLE_PROFILE = ["UPDATE profile SET visible = 1, handle = 'beispielperson-p1' WHERE member_id = 'p1'"];
works("Profil ohne öffentlichen Vorschlag sieht niemand", [VISIBLE_PROFILE], [[PROFILE, null]]);
works("Profil mit öffentlichem Vorschlag", [VISIBLE_PROFILE, ...FIRST], [[PROFILE, "beispielperson-p1"]]);
works(
  "Profil verborgen, der Vorschlag bleibt",
  [VISIBLE_PROFILE, ...FIRST, ["UPDATE profile SET hidden_at = ?, hidden_by = 't1', hidden_rule = 'regel' WHERE member_id = 'p1'", NOW]],
  [
    [PROFILE, null],
    [VISIBLE, "1:1:0"],
  ],
);
works(
  "Bestätigung abgelaufen: Öffentliches bleibt, mit Datum",
  [VISIBLE_PROFILE, ...FIRST, ["UPDATE verification SET status = 'expired'"]],
  [
    [PROFILE, "beispielperson-p1"],
    [VISIBLE, "1:1:0"],
    ["SELECT verification FROM visible_profile", "expired"],
  ],
);
const SECRET = "SELECT count(*) FROM shared_draft WHERE share_token = 'geheim'";
const LINK = ["UPDATE document SET share_token = 'geheim'"];
works("geheimer Link", [LINK], [[SECRET, 1]]);
works("geheimer Link, Bestätigung abgelaufen", [LINK, ["UPDATE verification SET status = 'expired'"]], [[SECRET, 0]]);
works("geheimer Link, Person gesperrt", [LINK, ["UPDATE member SET status = 'blocked' WHERE id = 'p1'"]], [[SECRET, 0]]);
works(
  "Profil zeigt nur den bestätigten Namen",
  [VISIBLE_PROFILE, ...FIRST, ["UPDATE profile SET display_name = 'Bekannte Person' WHERE member_id = 'p1'"]],
  [["SELECT display_name FROM visible_profile", "Beispielperson p1"]],
);
works(
  "die Sichten verraten nichts Internes",
  [...FIRST],
  [
    ["SELECT count(*) FROM pragma_table_info('visible_profile') WHERE name IN ('member_id', 'pending', 'hidden_by', 'link_code', 'proof_url')", 0],
    [
      "SELECT count(*) FROM pragma_table_info('visible_edition') WHERE name IN ('draft', 'reason', 'decided_by', 'owner_id', 'share_token', 'consent_id')",
      0,
    ],
  ],
);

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
const UNTIL = "2029-03-01T10:00:00.000Z"; // so lange gilt eine Bestätigung
const AFTERWARDS = "2029-03-01T10:00:00.001Z";
const DOC = "d".repeat(26);
const DOC2 = "e".repeat(26);
const COMMIT = "a".repeat(40);
const STATE_OF_MODEL = "a".repeat(64);

export const CASES = [];
const blocks = (name, ...steps) => CASES.push({ name, allowed: false, steps, after: [] });
const works = (name, steps, after = []) => CASES.push({ name, allowed: true, steps, after });

// Ausgangslage: p1 ist bestätigt und hat einen privaten Vorschlag, p2 ist nicht bestätigt, t1 und t2 sind im Team
const account = (person, role = "member") => [
  ["INSERT INTO auth_user (id, email, createdAt, updatedAt) VALUES (?, ?, ?, ?)", person, `${person}@beispiel.test`, NOW, NOW],
  ["INSERT INTO member (id, role, created_at) VALUES (?, ?, ?)", person, role, NOW],
  ["INSERT INTO profile (member_id, display_name, headline, updated_at) VALUES (?, ?, 'Tätigkeit', ?)", person, `Beispielperson ${person}`, NOW],
];
const verified = (person, { name = null, by = "t2", prefix = "v", until = UNTIL } = {}) => [
  "INSERT INTO verification (id, member_id, method, strength, status, confirmed_name, public_label, requested_at, decided_at, decided_by, expires_at) VALUES (?, ?, 'org_email', 'strong', 'confirmed', ?, 'Person bestätigt über …', ?, ?, ?, ?)",
  `${prefix}-${person}`,
  person,
  name ?? `Beispielperson ${person}`,
  NOW,
  NOW,
  by,
  until,
];
const document = (id = DOC, code = "K7M2QX", person = "p1", kind = "proposal") => [
  "INSERT INTO document (id, code, kind, owner_id, title, draft, created_at, updated_at) VALUES (?, ?, ?, ?, 'Titel', '{}', ?, ?)",
  id,
  code,
  kind,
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
const compute = (number, { by = "t1", copyOf = null, card = "{}", result = "{}", doc = DOC } = {}) => [
  "INSERT INTO edition_result (document_id, number, model_fingerprint, model_version, data_as_of, card, result, computed_by, computed_at, copied_from) VALUES (?, ?, ?, '1.1', '2026-11-30', ?, ?, ?, ?, ?)",
  doc,
  number,
  STATE_OF_MODEL,
  card,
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
const publishAlone = (number, at = NOW) => [
  "UPDATE edition SET state = 'public', published_at = coalesce(published_at, ?) WHERE document_id = ? AND number = ?",
  at,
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

const message = (id, ticket, body, author = "sender") => [
  "INSERT INTO ticket_message (id, ticket_id, author, body, created_at) VALUES (?, ?, ?, ?, ?)",
  id,
  ticket,
  author,
  body,
  NOW,
];

const EXPIRED = ["UPDATE verification SET status = 'expired'"];
const SHARE = ["UPDATE document SET share_token = 'geheim' WHERE id = ?", DOC];
const NEW_LINK = ["UPDATE document SET share_token = 'neu' WHERE id = ?", DOC];
const TRASH = ["UPDATE document SET deleted_at = ? WHERE id = ?", NOW, DOC];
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
blocks(
  "eine ältere Fassung abgelehnt, während eine neuere schon öffentlich ist, danach nur Text neu",
  ...FIRST,
  submit(2, { title: "Neuer Titel" }),
  submit(3),
  compute(3, { copyOf: 1 }),
  publishAlone(3),
  reject(2),
  submit(4),
  compute(4, { copyOf: 3 }),
  publishAlone(4),
);
blocks(
  "die neuere Fassung abgelehnt, dann die ältere wartende freigegeben, danach nur Text neu",
  submit(1),
  compute(1),
  submit(2),
  reject(2),
  approve(1, { at: LATER }),
  submit(3),
  compute(3, { copyOf: 1 }),
  publishAlone(3),
);
blocks(
  "eine ältere Fassung abgelehnt, die öffentliche verborgen und wieder gezeigt, danach nur Text neu",
  ...FIRST,
  submit(2, { title: "Neuer Titel" }),
  submit(3),
  compute(3, { copyOf: 1 }),
  publishAlone(3),
  reject(2),
  hide(3),
  approve(3, { at: "2027-03-10T10:00:00.000Z" }),
  submit(4),
  compute(4, { copyOf: 3 }),
  publishAlone(4),
);
blocks("neuer Titel ohne Freigabe", ...FIRST, submit(2, { title: "Ganz anderer Titel" }), compute(2, { copyOf: 1 }), publishAlone(2));
blocks("neue Tätigkeit ohne Freigabe", ...FIRST, submit(2, { headline: "Mitglied des Nationalrats" }), compute(2, { copyOf: 1 }), publishAlone(2));
blocks("anderer Name als der bestätigte, auch mit Freigabe", submit(1, { name: "Bekannte Person" }), compute(1), approve(1));
blocks("«für den Verband» ohne dessen Ja, auch mit Freigabe", submit(1, { speaksFor: "Beispiel-Verband" }), compute(1), approve(1));
blocks("dringende Meldung offen, nur Text neu", ...FIRST, report("m1", "threat"), ...TEXT_ONLY);
blocks("verborgen, dieselbe Fassung ohne neuen Entscheid wieder öffentlich", ...FIRST, hide(1), publishAlone(1));
blocks("vor dem Erscheinen zurückgenommen, danach freigegeben", submit(1), compute(1), withdraw(1), approve(1));
blocks("Zurückziehen rückgängig machen", ...FIRST, withdraw(1), ["UPDATE edition SET withdrawn_at = NULL"]);
blocks("zurückgezogen, danach gibt das Team die wartende Fassung frei", ...FIRST, submit(2), compute(2), withdraw(1), approve(2));
blocks(
  "zurückgezogen, danach gibt das Team eine früher abgelehnte Fassung frei",
  ...FIRST,
  submit(2),
  compute(2),
  reject(2),
  withdraw(1),
  approve(2, { at: LATER }),
);
blocks("geheimer Link im Papierkorb", TRASH, SHARE);
blocks("aus dem Papierkorb einreichen", TRASH, submit(1));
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
blocks("Datum der Bestätigung vorbei, die Aufgabe dazu lief noch nicht, neue Freigabe", submit(1), compute(1), approve(1, { at: AFTERWARDS }));
blocks(
  "Datum der Bestätigung vorbei, die Aufgabe dazu lief noch nicht, nur Text neu",
  ...FIRST,
  submit(2),
  compute(2, { copyOf: 1 }),
  publishAlone(2, AFTERWARDS),
);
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
blocks("abgelehnt, dann ins Team, dann doch freigegeben", submit(1), compute(1), reject(1), INTO_TEAM, approve(1, { by: "t2", at: LATER }));
blocks("veröffentlichten Text ändern", ...FIRST, ["UPDATE edition SET content = '{\"x\": 1}'"]);
blocks("alte Fassung auf einen unbestätigten Namen ändern", ...FIRST, ["UPDATE edition SET author_name = 'Bekannte Person'"]);
blocks("nie Erschienenes verbergen", submit(1), compute(1), hide(1));
blocks("Erschienenes ablehnen", ...FIRST, reject(1));
blocks("Verborgenes ablehnen", ...FIRST, hide(1), reject(1));
blocks("die Seite macht aus dem Entscheid eines Menschen einen vorläufigen", ...FIRST, hide(1), hide(1, { by: "system" }));
blocks("ein zweiter Mensch überschreibt den Entscheid des ersten", ...FIRST, hide(1), hide(1, { by: "t2" }));
blocks("die Regel im Nachhinein ändern", ...FIRST, hide(1), ["UPDATE edition SET reason_code = 'andere'"]);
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

const slides = (...list) => ({ content: JSON.stringify({ format: 1, slides: list }) });
blocks("Notiz zu einer Folie in einer Fassung", submit(1, slides({ id: "f1", title: "Anfang" }, { id: "f2", title: "", notes: "nur für mich" })));
blocks("leere Notiz zu einer Folie, der Server hat also nichts weggelassen", submit(1, slides({ id: "f1", title: "Anfang", notes: "" })));
works("Folien ohne Notizen", [submit(1, slides({ id: "f1", title: "Anfang" }))]);

// Zahlen
blocks("Vorschlag ohne die Zahlen seiner Karte", submit(1), compute(1, { card: "null" }));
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
blocks("Meldung mit einer Stufe des Alarms, die es nicht gibt", report("m1", "threat", { alarms: 3 }));
blocks("Meldung zu einer Person in der öffentlichen Liste", report("m1", "insult"), ["UPDATE ticket SET outcome_public = 1"]);
blocks("eigenes Profil wieder verbergen oder zeigen", [
  "UPDATE profile SET hidden_at = ?, hidden_by = 'p1', hidden_rule = 'regel' WHERE member_id = 'p1'",
  NOW,
]);
blocks("Profil verbergen ohne Regel", ["UPDATE profile SET hidden_at = ?, hidden_by = 't1' WHERE member_id = 'p1'", NOW]);
blocks("Satz zu einem Profil, das niemand verborgen hat", ["UPDATE profile SET hidden_reason = 'Darum' WHERE member_id = 'p1'"]);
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
  "INSERT INTO audit_log (at, actor_id, action, object, reason) VALUES (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 't1', 'edition.approve', 'vorschlag:K7M2QX/1', 'geprüft')",
];
blocks("Protokoll ändern", LOG, ["UPDATE audit_log SET reason = 'x'"]);
blocks("Protokoll ersetzen", LOG, [
  "INSERT OR REPLACE INTO audit_log (id, at, actor_id, action, object, reason) SELECT id, at, 'x', action, object, reason FROM audit_log LIMIT 1",
]);
blocks("Protokoll vor drei Jahren löschen", LOG, ["DELETE FROM audit_log"]);

// Was gehen muss, und was danach gilt
const VISIBLE =
  "SELECT group_concat(number || ':' || is_current || ':' || (withdrawn_at IS NOT NULL), ' ') FROM (SELECT * FROM visible_edition ORDER BY number)";
const HIDDEN = "SELECT group_concat(number, ' ') FROM (SELECT * FROM hidden_edition ORDER BY number)";
const GONE = "SELECT count(*) FROM tombstone WHERE code = 'K7M2QX'";
const REVOKED = ["UPDATE verification SET status = 'revoked'"];
const PROFILE = "SELECT group_concat(handle, ' ') FROM visible_profile";
const HIDDEN_PROFILE = "SELECT group_concat(handle, ' ') FROM hidden_profile";
const WITH_PROFILE = ["UPDATE profile SET handle = 'beispielperson-p1', visible = 1, interests = '[]' WHERE member_id = 'p1'"];
const LINK = "SELECT group_concat(share_token, ' ') FROM shared_draft";
const BLOCKED = ["UPDATE member SET status = 'blocked' WHERE id = 'p1'"];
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
  "abgelehnt, dann neu freigegeben, danach erscheint nur Text wieder sofort",
  [
    ...FIRST,
    submit(2, { title: "Neuer Titel" }),
    reject(2),
    submit(3),
    compute(3),
    approve(3, { at: LATER }),
    submit(4),
    compute(4, { copyOf: 3 }),
    publishAlone(4),
  ],
  [[VISIBLE, "1:0:0 3:0:0 4:1:0"]],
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
works("nur die wartende Fassung zurückgenommen, die öffentliche bleibt", [...FIRST, submit(2), withdraw(2)], [[VISIBLE, "1:1:0"]]);
works(
  "zurückgezogen, dann neu eingereicht und freigegeben",
  [...FIRST, withdraw(1), submit(2), compute(2), approve(2, { at: LATER })],
  [[VISIBLE, "1:0:1 2:1:0"]],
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
works("verborgen und nach dem Datum der Bestätigung wieder gezeigt", [...FIRST, hide(1), approve(1, { at: AFTERWARDS })], [[VISIBLE, "1:1:0"]]);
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
  "eine Berichtigung gilt für alle Fassungen mit derselben Grundlage",
  [
    ...FIRST,
    ...TEXT_ONLY,
    submit(3),
    compute(3, { copyOf: 2 }),
    submit(4, { basis: "2" }),
    compute(4, { result: '{"andere": 1}' }),
    ["UPDATE edition_result SET card = '[1]', result = '{\"richtig\": 1}', corrected_at = ?, computed_by = 't2' WHERE number = 2", LATER],
  ],
  [
    [
      "SELECT group_concat(number || card || result || computed_by || (corrected_at IS NOT NULL), ' ') FROM (SELECT * FROM edition_result ORDER BY number)",
      '1[1]{"richtig": 1}t21 2[1]{"richtig": 1}t21 3[1]{"richtig": 1}t21 4{}{"andere": 1}t10',
    ],
  ],
);
works(
  "Grafik ohne Karte: Sie zeigt eigene Reihen und nicht die Zahlen eines Vorschlags",
  [
    document(DOC2, "R4TW8H", "p1", "chart"),
    consent("e2", { object: DOC2 }),
    submit(1, { consent: "e2", doc: DOC2 }),
    compute(1, { card: "null", doc: DOC2 }),
    approve(1, { doc: DOC2 }),
  ],
  [["SELECT card FROM visible_result WHERE code = 'R4TW8H'", "null"]],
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
const REVOKED_AGAIN = [EXPIRED, verified("p1", { prefix: "w" }), ["UPDATE verification SET status = 'revoked' WHERE id = 'w-p1'"]];
works(
  "Bestätigung entzogen, eine ältere war abgelaufen: Auch sie hält nichts offen",
  [WITH_PROFILE, ...FIRST, ...REVOKED_AGAIN],
  [
    [VISIBLE, null],
    [HIDDEN, "1"],
    [PROFILE, null],
  ],
);
works("nach dem Entzug neu bestätigt: alles ist wieder da", [...FIRST, REVOKED, verified("p1", { prefix: "w" })], [[VISIBLE, "1:1:0"]]);

// Geheimer Link
works("der geheime Link zeigt den Entwurf", [SHARE], [[LINK, "geheim"]]);
for (const [name, step] of [
  ["abgelaufen", EXPIRED],
  ["entzogen", REVOKED],
  ["gesperrt", BLOCKED],
  ["Papierkorb", TRASH],
])
  works(`${name}: Der geheime Link zeigt nichts`, [SHARE, step], [[LINK, null]]);
works(
  "verborgen: Der geheime Link zeigt nichts, auch kein neuer",
  [SHARE, ...FIRST, hide(1), ["UPDATE document SET share_token = 'neu'"]],
  [[LINK, null]],
);
works("wieder gezeigt: Derselbe Link geht wieder", [SHARE, ...FIRST, hide(1), AGAIN], [[LINK, "geheim"]]);
works(
  "verborgen, dann eine neue Fassung frei: Der Link geht wieder",
  [SHARE, ...FIRST, hide(1), submit(2), compute(2), approve(2)],
  [[LINK, "geheim"]],
);
const TAKEN_BACK = ["UPDATE consent SET withdrawn_at = ?", LATER];
const RESTORED = ["UPDATE document SET deleted_at = NULL"];
const PRECAUTION = ["INSERT INTO precaution (document_id, number, hidden_at) VALUES (?, 1, ?)", DOC, NOW];
const RELEASED = ["UPDATE precaution SET released_at = ?", LATER];
works("verborgen, danach alles zurückgenommen: Der Link zeigt weiterhin nichts", [SHARE, ...FIRST, hide(1), TAKEN_BACK], [[LINK, null]]);
works("verborgen, dann durch den Papierkorb: Auch ein neuer Link zeigt nichts", [...FIRST, hide(1), TRASH, RESTORED, SHARE], [[LINK, null]]);
works(
  "verborgen, eine neue Fassung frei und später zurückgezogen: Der Link ist weg, ein neuer geht",
  [SHARE, ...FIRST, hide(1), submit(2), compute(2), approve(2), withdraw(2), NEW_LINK],
  [[LINK, "neu"]],
);
works(
  "verborgen, eine neue Fassung frei, dann die alte zurückgezogen: Der Link ist weg, ein neuer geht",
  [SHARE, ...FIRST, hide(1), submit(2), compute(2), approve(2), withdraw(1), NEW_LINK],
  [[LINK, "neu"]],
);
works(
  "vorläufig verborgen, alles zurückgenommen: Ein neuer Link zeigt erst etwas, wenn das Team «bleibt sichtbar» sagt",
  [...FIRST, hide(1, { by: "system" }), PRECAUTION, TAKEN_BACK, NEW_LINK, RELEASED],
  [[LINK, "neu"]],
);
works(
  "vorläufig verborgen, alles zurückgenommen: Bis dahin zeigt auch ein neuer Link nichts",
  [...FIRST, hide(1, { by: "system" }), PRECAUTION, TAKEN_BACK, NEW_LINK],
  [[LINK, null]],
);
works("zurückgezogen: Der Link ist sofort weg", [SHARE, ...FIRST, withdraw(1)], [[LINK, null]]);
works("Einwilligung widerrufen: Der Link ist sofort weg", [SHARE, ...FIRST, TAKEN_BACK], [[LINK, null]]);
works("wartende Fassung zurückgenommen: Der Link bleibt", [SHARE, submit(1), withdraw(1)], [[LINK, "geheim"]]);
const LINK_NAME =
  "SELECT author_name || '/' || public_label || '/' || author_headline || '/' || coalesce(author_interests, 'nichts') FROM shared_draft";
works("nach dem Widerruf steht hinter einem neuen Link kein Name", [WITH_PROFILE, ...FIRST, TAKEN_BACK, NEW_LINK], [[LINK_NAME, "///nichts"]]);
works(
  "neu eingewilligt, steht der Name wieder da",
  [...FIRST, TAKEN_BACK, NEW_LINK, consent("e9")],
  [["SELECT author_name FROM shared_draft", "Beispielperson p1"]],
);
const BAR = (at) => ["INSERT INTO link_bar (document_id, seal, because, rule, at) VALUES (?, ?, 'hidden', 'regel', ?)", DOC, "a".repeat(64), at];
works(
  "ein Mensch hat verborgen: Den gesperrten Stand vergleicht der Server, alles andere darf wieder hinter einen Link",
  [...FIRST, hide(1), BAR(LATER), NEW_LINK],
  [[LINK, "neu"]],
);
works(
  "ein älterer Entscheid öffnet nicht, was seither vorläufig verborgen ist",
  [...FIRST, BAR(NOW), hide(1, { by: "system" }), NEW_LINK],
  [[LINK, null]],
);
works(
  "«bleibt sichtbar» allein öffnet den Link nicht, solange die Fassung verborgen ist",
  [SHARE, ...FIRST, hide(1, { by: "system" }), PRECAUTION, RELEASED],
  [[LINK, null]],
);
const HIDE_PROFILE = ["UPDATE profile SET hidden_at = ?, hidden_by = 't1', hidden_rule = 'regel' WHERE member_id = 'p1'", NOW];
works(
  "verborgenes Profil: Tätigkeit und Interessen fehlen auch hinter dem geheimen Link",
  [WITH_PROFILE, SHARE, HIDE_PROFILE],
  [["SELECT author_headline || '/' || coalesce(author_interests, 'nichts') FROM shared_draft", "/nichts"]],
);

// Profile
works(
  "ein Profil sieht man, sobald etwas öffentlich ist",
  [WITH_PROFILE, ...FIRST],
  [
    [PROFILE, "beispielperson-p1"],
    [HIDDEN_PROFILE, null],
  ],
);
works(
  "vorher weiss niemand davon, auch nicht, dass es verborgen ist",
  [WITH_PROFILE, HIDE_PROFILE],
  [
    [PROFILE, null],
    [HIDDEN_PROFILE, null],
  ],
);
for (const [name, step] of [
  ["verborgen", HIDE_PROFILE],
  ["gesperrt", BLOCKED],
  ["entzogen", REVOKED],
])
  works(
    `Profil ${name}: zurzeit nicht sichtbar`,
    [WITH_PROFILE, ...FIRST, step],
    [
      [PROFILE, null],
      [HIDDEN_PROFILE, "beispielperson-p1"],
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
works(
  "vorläufig verborgen, dann von einem Menschen: Die Regel steht dabei, und der Link bleibt zu",
  [SHARE, ...FIRST, hide(1, { by: "system" }), hide(1)],
  [
    [HIDDEN, "1"],
    [RULE, "regel"],
    [LINK, null],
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
works("mit einem früher abgelehnten Vorschlag ins Team", [submit(1), reject(1), INTO_TEAM], [["SELECT role FROM member WHERE id = 'p1'", "team"]]);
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
    message("n1", "m4", "Grüsse, Beispielperson p1"),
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
works("Profil ohne öffentlichen Vorschlag sieht niemand", [WITH_PROFILE], [[PROFILE, null]]);
works(
  "Profil verborgen, der Vorschlag bleibt",
  [WITH_PROFILE, ...FIRST, ["UPDATE profile SET hidden_at = ?, hidden_by = 't1', hidden_rule = 'regel' WHERE member_id = 'p1'", NOW]],
  [
    [PROFILE, null],
    [VISIBLE, "1:1:0"],
  ],
);
works(
  "Bestätigung abgelaufen: Öffentliches bleibt, mit Datum",
  [WITH_PROFILE, ...FIRST, ["UPDATE verification SET status = 'expired'"]],
  [
    [PROFILE, "beispielperson-p1"],
    [VISIBLE, "1:1:0"],
    ["SELECT verification FROM visible_profile", "expired"],
  ],
);
works(
  "Profil zeigt nur den bestätigten Namen",
  [WITH_PROFILE, ...FIRST, ["UPDATE profile SET display_name = 'Bekannte Person' WHERE member_id = 'p1'"]],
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

// Was aus Meldungen wird, wenn die Person ihr Konto löscht (W-41)
const DELETED = ["DELETE FROM auth_user WHERE id = 'p1'"];
const ANSWERED = message("n1", "m1", "Beispielperson p1 sagt …");
const close = (result, id = "m1") => [
  "UPDATE ticket SET state = 'closed', result = ?, decided_by = 't1', closed_at = ?, delete_on = '2030-03-01' WHERE id = ?",
  result,
  NOW,
  id,
];
const LEFT = [
  "SELECT group_concat(id, ' ') FROM ticket WHERE body IS NOT NULL OR evidence IS NOT NULL OR context <> '{}' OR outcome <> '' OR outcome_public = 1",
  "SELECT count(*) FROM ticket_message",
];
const THREAT = report("m1", "threat", { evidence: "Beispielperson p1 schreibt …" });
works(
  "der Rechtsfall war beim Löschen offen und endet ohne Verbergen: Auch er verliert Text und Beleg",
  [THREAT, ANSWERED, DELETED, close("no_action")],
  [
    [LEFT[0], null],
    [LEFT[1], 0],
  ],
);
works(
  "der Rechtsfall endet mit Verbergen: Text und Beleg bleiben fürs Team",
  [THREAT, ANSWERED, DELETED, close("hidden")],
  [
    [LEFT[0], "m1"],
    [LEFT[1], 1],
  ],
);
works(
  "Meldung zu einem Vorschlag, die nicht sagt, von wem er ist",
  [report("m1", "wrong_number", { about: null, body: "Beispielperson p1 rechnet falsch" }), ANSWERED, DELETED],
  [
    [LEFT[0], null],
    [LEFT[1], 0],
  ],
);
works(
  "zuerst den Vorschlag endgültig gelöscht, später das Konto: Auch dann bleibt nichts",
  [report("m1", "rule", { about: null, body: "Beispielperson p1 schreibt …" }), ANSWERED, TRASH, ["DELETE FROM document"], DELETED],
  [
    [LEFT[0], null],
    [LEFT[1], 0],
  ],
);
const COPIES = "SELECT group_concat(id, ' ') FROM ticket WHERE evidence IS NOT NULL";
const ERASED = [TRASH, ["DELETE FROM document"]];
works(
  "nur der Vorschlag ist gelöscht, und der Rechtsfall endet danach ohne Verbergen: Die Kopie der Stelle geht, die Meldung bleibt",
  [THREAT, ...ERASED, close("no_action")],
  [
    [COPIES, null],
    ["SELECT body FROM ticket", "Text"],
  ],
);
works(
  "nur der Vorschlag ist gelöscht, und der Rechtsfall endet mit Verbergen: Die Kopie bleibt",
  [THREAT, ...ERASED, close("hidden")],
  [[COPIES, "m1"]],
);
const SHARED = [report("m1", "threat", { evidence: "Kopie", case_key: "k" }), report("m2", "threat", { case_key: "k" })];
works("eine zweite Meldung im selben Fall ist noch offen: Die Kopie bleibt für sie", [...SHARED, ...ERASED, close("no_action")], [[COPIES, "m1"]]);
works(
  "die erste Meldung war schon vor dem Löschen zu, die zweite ist offen: Die Kopie bleibt für sie",
  [...SHARED, close("no_action"), ...ERASED],
  [[COPIES, "m1"]],
);
works(
  "beide waren vor dem Löschen zu: Die Kopie geht mit dem Vorschlag",
  [...SHARED, close("no_action"), close("no_action", "m2"), ...ERASED],
  [[COPIES, null]],
);
works(
  "die zweite endet erst nach dem Löschen: Dann geht die Kopie",
  [...SHARED, close("no_action"), ...ERASED, close("no_action", "m2")],
  [[COPIES, null]],
);
works("endet auch die zweite, geht die Kopie", [...SHARED, ...ERASED, close("no_action"), close("no_action", "m2")], [[COPIES, null]]);
const BODIES = "SELECT group_concat(id, ' ') FROM ticket WHERE body IS NOT NULL";
const LEAVES = [
  report("m1", "threat", { from: "p2", evidence: "Kopie", case_key: "k" }),
  SHARED[1],
  close("no_action"),
  ["DELETE FROM auth_user WHERE id = 'p2'"],
];
works("wer zuerst gemeldet hat, löscht das Konto, und die zweite Meldung ist offen: Nur die Kopie bleibt für sie", LEAVES, [
  [COPIES, "m1"],
  [BODIES, "m2"],
]);
works("wer zuerst gemeldet hat, ist weg, und auch die zweite Meldung endet: Die Kopie geht", [...LEAVES, close("no_action", "m2")], [[COPIES, null]]);
works(
  "alles war schon zu, als das Konto ging, und der Vorschlag steht noch: Auch die Kopie geht",
  [SHARED[1], close("no_action", "m2"), ...LEAVES.filter((step) => step !== SHARED[1])],
  [[COPIES, null]],
);
const REPORTED_LEAVES = [...SHARED, close("no_action"), DELETED];
works("die gemeldete Person löscht das Konto, und die zweite Meldung ist offen: Nur die Kopie bleibt für sie", REPORTED_LEAVES, [
  [COPIES, "m1"],
  [BODIES, "m2"],
]);
works(
  "die gemeldete Person ist weg, und auch die zweite Meldung endet: Es bleibt nichts",
  [...REPORTED_LEAVES, close("no_action", "m2")],
  [[LEFT[0], null]],
);
works(
  "im selben Fall endet zuerst die Meldung ohne Rechtsgrund: Die Kopie zur offenen Drohung bleibt",
  [SHARED[0], report("m2", "rule", { case_key: "k" }), DELETED, close("no_action", "m2")],
  [[COPIES, "m1"]],
);
works(
  "eine Meldung zu einem Profil hat nie ein Dokument: Ihre Kopie bleibt bis zum Löschtag",
  [report("m1", "threat", { subject: "person", doc: null, evidence: "Kopie" }), close("kept")],
  [[COPIES, "m1"]],
);
works(
  "der Rechtsfall endet ohne Verbergen: Wer gemeldet hat, liest trotzdem noch, was das Team danach schrieb",
  [report("m1", "threat", { from: "p2" }), ANSWERED, DELETED, message("n2", "m1", "Wir haben es geprüft.", "team"), close("no_action")],
  [
    [LEFT[0], null],
    ["SELECT group_concat(id, ' ') FROM ticket_message", "n2"],
  ],
);
works(
  "löscht danach auch die Person ihr Konto, die gemeldet hat, geht auch das",
  [
    report("m1", "threat", { from: "p2" }),
    DELETED,
    message("n2", "m1", "Danke, Beispielperson p2"),
    close("no_action"),
    ["DELETE FROM auth_user WHERE id = 'p2'"],
  ],
  [[LEFT[1], 0]],
);
const OUTCOME_LATER = ["UPDATE ticket SET outcome = 'Beispielperson p1 hat recht' WHERE id = 'm1'"];
blocks("«Was wurde daraus?» zu einer Person, die ihr Konto gelöscht hat", THREAT, DELETED, OUTCOME_LATER);
blocks(
  "«Was wurde daraus?» zu ihr, nachdem auch die Person weg ist, die gemeldet hat",
  report("m1", "threat", { from: "p2" }),
  DELETED,
  ["DELETE FROM auth_user WHERE id = 'p2'"],
  OUTCOME_LATER,
);
const OUTCOME = { state: "closed", result: "fixed", decided_by: "t1", closed_at: NOW, delete_on: NOW, outcome_public: 1 };
works(
  "die öffentliche Antwort zu einem Vorschlag der Person verschwindet mit ihr",
  [report("m1", "wrong_number", { ...OUTCOME, outcome: "Beispielperson p1 hatte recht" }), DELETED],
  [[LEFT[0], null]],
);
works(
  "hat die Person nur gemeldet, bleibt die öffentliche Antwort des Teams stehen",
  [report("m1", "wrong_number", { ...OUTCOME, about: null, doc: null, from: "p1", outcome: "Die Zahl ist berichtigt" }), DELETED],
  [
    ["SELECT outcome FROM ticket", "Die Zahl ist berichtigt"],
    ["SELECT body FROM ticket", null],
  ],
);
works(
  "wer nichts damit zu tun hat, verliert keine Meldung",
  [report("m1", "feedback", { about: null, doc: null, from: "p2" }), DELETED],
  [["SELECT body FROM ticket", "Text"]],
);

// Stand eines eigenen Dokuments (Sicht own_document)
const STATE = "SELECT status FROM own_document";
const CHANGED = "SELECT changed_since_edition FROM own_document";
const same = (number) => ["UPDATE document SET title = 'Titel eins', draft = ? WHERE id = ?", `{"text": ${number}}`, DOC];
works(
  "Stand: privat",
  [],
  [
    [STATE, "private"],
    [CHANGED, 0],
  ],
); // prettier-ignore
works("Stand: mit Link", [SHARE], [[STATE, "link"]]);
works("Stand: wartet, auch neben einer öffentlichen Fassung", [...FIRST, submit(2)], [[STATE, "waiting"]]);
works("Stand: abgelehnt", [submit(1), reject(1)], [[STATE, "rejected"]]);
works("Stand: öffentlich, auch wenn es daneben einen Link gibt", [...FIRST, SHARE], [[STATE, "public"]]);
works("Stand: verborgen geht allem vor", [...FIRST, SHARE, submit(2), hide(1)], [[STATE, "hidden"]]);
works("Stand: zurückgezogen, auch wenn noch eine wartete", [...FIRST, submit(2), withdraw(1)], [[STATE, "withdrawn"]]);
works("Stand: eine wartende zurückgenommen, die erste bleibt öffentlich", [...FIRST, submit(2), withdraw(2)], [[STATE, "public"]]);
works("Stand: was nie erschien, ist zurückgenommen wieder privat", [submit(1), withdraw(1)], [[STATE, "private"]]);
works("Stand: nach dem Papierkorb privat", [...FIRST, SHARE, TRASH, ["UPDATE document SET deleted_at = NULL"]], [[STATE, "private"]]);
works("seit der neusten Fassung nichts geändert", [...FIRST, submit(2), same(2)], [[CHANGED, 0]]);
works("seit der neusten Fassung den Text geändert", [...FIRST, submit(2), same(1)], [[CHANGED, 1]]);
works("seit der neusten Fassung den Titel geändert", [submit(1), same(1), ["UPDATE document SET title = 'Neu'"]], [[CHANGED, 1]]);

// ---- Platz im Konto -------------------------------------------------------------------------------------------------------------------------
// Gezählt wird in Kilobytes, jede Zeile aufgerundet. p1 ist bestätigt und hat schon ein Dokument mit einem Kilobyte, p2 ist nicht bestätigt.

const words = (letters, sign = "x") => JSON.stringify(sign.repeat(letters));
const big = (number, letters = 190_000, person = "p2") =>
  insert("document", {
    id: `dokument-nummer-${1000 + number}`,
    code: `C${10_000 + number}`,
    kind: "proposal",
    owner_id: person,
    draft: words(letters),
    created_at: NOW,
    updated_at: NOW,
  });
const state = (revision, letters, id = DOC) => insert("document_snapshot", { document_id: id, revision, content: words(letters), created_at: NOW });
const noted = (id, body = "Text", more = {}) =>
  insert("note", {
    id: id.repeat(26),
    owner_id: "p1",
    anchor: "entscheid:C-1.4",
    body,
    model_version: "1",
    model_commit: "a",
    created_at: NOW,
    updated_at: NOW,
    ...more,
  });
const FULL = [1, 2, 3, 4, 5].map((number) => big(number)); // 5 mal 186 von 1024
const EMPTIED = "UPDATE note SET deleted_at = ?, body = ' ', anchor = '', model_version = '', model_commit = ''";
const usedBy = (person) => `SELECT used || ' kB, ' || notes || ' Notizen' FROM space WHERE owner_id = '${person}'`;

works("Platz: Jedes Konto beginnt bei null", [], [[usedBy("p2"), "0 kB, 0 Notizen"]]);
works(
  "Platz: Arbeitsfassung und Verlauf zählen zusammen, in Bytes",
  [["UPDATE document SET draft = ?", words(3000, "ä")], state(1, 2000), state(2, 4000), state(3, 9000)],
  [[usedBy("p1"), "21 kB, 0 Notizen"]],
);
works(
  "Platz: Im Papierkorb zählt alles weiter",
  [["UPDATE document SET draft = ?", words(3000)], state(1, 2000), ["UPDATE document SET deleted_at = ?", NOW]],
  [[usedBy("p1"), "5 kB, 0 Notizen"]],
);
works(
  "Platz: Ein Stand weniger gibt seinen Platz frei",
  [state(1, 2000), state(2, 9000), ["DELETE FROM document_snapshot WHERE revision = 2"]],
  [[usedBy("p1"), "3 kB, 0 Notizen"]],
);
works(
  "Platz: Ein Dokument ganz löschen gibt auch Verlauf und Notizen frei, und nichts zweimal",
  [
    document(DOC2, "K7M2QY"),
    state(1, 2000),
    state(2, 9000),
    noted("m", "x".repeat(2000), { document_id: DOC }),
    ["DELETE FROM document WHERE id = ?", DOC],
  ],
  [[usedBy("p1"), "1 kB, 0 Notizen"]],
);
works(
  "Platz: Notizen zählen mit, auch wenn sie wachsen",
  [noted("m"), noted("n"), ["UPDATE note SET body = ? WHERE id = ?", "x".repeat(3000), "n".repeat(26)]],
  [[usedBy("p1"), "5 kB, 2 Notizen"]],
);
works(
  "Platz: Eine gelöschte Notiz braucht keinen mehr, ihre leere Zeile zählt noch als Notiz",
  [noted("m", "x".repeat(3000)), [EMPTIED, NOW]],
  [[usedBy("p1"), "1 kB, 1 Notizen"]],
);
works(
  "Platz: Ist auch die leere Zeile weg, zählt sie nicht mehr",
  [noted("m"), noted("n"), ["DELETE FROM note WHERE id = ?", "m".repeat(26)]],
  [[usedBy("p1"), "2 kB, 1 Notizen"]],
);
blocks("Platz: vor der Bestätigung mehr als 1024 kB", ...FULL, big(6));
works("Platz: Das volle Konto darf kleiner werden und gleich bleiben", [
  ...FULL,
  big(6, 90_000),
  ["UPDATE document SET draft = ? WHERE id = 'dokument-nummer-1001'", words(190_000, "y")],
  ["UPDATE document SET draft = ? WHERE id = 'dokument-nummer-1001'", words(100)],
  big(7, 180_000),
]);
blocks("Platz: im vollen Konto ein Stand mehr", ...FULL, big(6, 90_000), state(1, 9000, "dokument-nummer-1001"));
works("Platz: nach der Bestätigung zehnmal so viel", [verified("p2"), ...Array.from({ length: 50 }, (_, index) => big(index))]);
works("Platz: auch wenn sie danach abläuft", [verified("p2"), ["UPDATE verification SET status = 'expired'"], ...FULL, big(6), big(7)]);
blocks("Platz: bestätigt sind es 10 240 kB", ...Array.from({ length: 56 }, (_, index) => big(index, 190_000, "p1")));
const THOUSAND = [
  `WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1000)
   INSERT INTO note (id, owner_id, anchor, body, model_version, model_commit, created_at, updated_at)
   SELECT 'notiz-nummer-beispiel-' || i, 'p1', '', 'Text', '1', 'a', ?1, ?1 FROM n`,
  NOW,
];
blocks("Platz: eine gelöschte Notiz, die ihren Text behält", noted("m"), [EMPTIED.replace("body = ' ', ", ""), NOW]);
blocks("Platz: Text in der Version des Modells", noted("m", "Text", { model_version: "1".repeat(41) }));
blocks("Platz: Text im Commit des Modells", noted("m", "Text", { model_commit: "a".repeat(65) }));
works("Platz: tausend Notizen", [THOUSAND], [[usedBy("p1"), "1001 kB, 1000 Notizen"]]);
blocks("Platz: eine Notiz mehr als tausend", THOUSAND, noted("m"));

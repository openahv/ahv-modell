-- Fassungen, nachgerechnete Ergebnisse und die Regeln, nach denen etwas öffentlich wird.
-- Die Datenbank erzwingt sie selbst. Ein Fehler im Server kann darum nichts Privates zeigen.

-- Fassungen. «state» sagt, was das Team entschieden hat. «withdrawn_at» sagt, was die Person will. Beides ist unabhängig voneinander.
CREATE TABLE edition (
  document_id        TEXT NOT NULL REFERENCES document (id) ON DELETE CASCADE,
  number             INTEGER NOT NULL CHECK (number >= 1),
  state              TEXT NOT NULL CHECK (state IN ('waiting', 'public', 'rejected', 'hidden')),
  title              TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 160),
  summary            TEXT NOT NULL CHECK (length(summary) <= 400),
  content            TEXT NOT NULL CHECK (json_valid(content) AND length(content) <= 200000), -- eingefroren, ohne private Notizen und ohne «seen»
  basis              TEXT NOT NULL CHECK (length(basis) = 64), -- SHA-256 über alles, was eine gezeigte Zahl bestimmt: Einstellung, Reihen, Jahre, Ziel, Aufteilung in Massnahmen und welche Platzhalter im Text stehen
  author_name        TEXT NOT NULL,                          -- Name, Tätigkeit, «spricht für» und Interessen, wie sie beim Einreichen galten
  author_headline    TEXT NOT NULL DEFAULT '',
  author_speaks_for  TEXT NOT NULL DEFAULT '',
  author_interests   TEXT NOT NULL CHECK (json_valid(author_interests)),
  change_note        TEXT NOT NULL DEFAULT '' CHECK (length(change_note) <= 400),
  license            TEXT NOT NULL DEFAULT 'CC-BY-4.0',
  consent_id         TEXT NOT NULL REFERENCES consent (id) ON DELETE CASCADE, -- ohne ausdrückliches Ja gibt es keine Fassung
  submitted_at       TEXT NOT NULL,
  published_at       TEXT,                                   -- erschienen am. NULL = war nie öffentlich
  withdrawn_at       TEXT,                                   -- von der Person zurückgezogen. Endgültig, danach braucht es eine neue Fassung
  decided_by         TEXT,                                   -- letzter Entscheid: member.id des Teams, «system» beim vorläufigen Verbergen. NULL = nur Text war neu, ohne Freigabe erschienen
  decided_at         TEXT,                                   -- wieder öffentlich wird etwas nur durch einen neuen Entscheid
  reviewed_at        TEXT,                                   -- Nachkontrolle, wenn nur Text neu war
  reason_code        TEXT,                                   -- Regel aus /regeln, steht nach dem Entscheid eines Menschen auch öffentlich (hidden_edition.rule)
  reason             TEXT,                                   -- Grund in einem Satz, sieht nur die Person
  PRIMARY KEY (document_id, number),
  CHECK ((decided_by IS NULL) = (decided_at IS NULL)),
  CHECK (state <> 'public' OR published_at IS NOT NULL),
  CHECK (state NOT IN ('rejected', 'hidden') OR (reason_code IS NOT NULL AND decided_by IS NOT NULL))
) STRICT;
CREATE INDEX edition_state ON edition (state, submitted_at);

-- Notizen zu Folien sieht nur, wer sie schrieb. Der Server lässt sie vorher weg (grafiken/oeffentlich.js). Vergisst er es, kommt die Fassung gar nicht zustande.
CREATE TRIGGER edition_without_notes BEFORE INSERT ON edition
WHEN EXISTS (SELECT 1 FROM json_each(NEW.content, '$.slides') AS slide WHERE json_type(slide.value, '$.notes') IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'edition: private Notizen gehören nicht in eine Fassung'); END;

-- Ergebnis einer Fassung je Stand des Modells. Es kommt nur aus dem Browser einer Person im Team, nie von der Person, die eingereicht hat.
--   proposal: Schema Result (drei Szenarien, Wirkung je Massnahme, wer zahlt, Rente)
--   chart, deck: Schema Stand (Werte je Reihe, Datenstand)
-- Ist nur Text neu, kopiert der Server das Ergebnis der öffentlichen Fassung und nennt sie in «copied_from».
CREATE TABLE edition_result (
  document_id        TEXT NOT NULL,
  number             INTEGER NOT NULL,
  model_fingerprint  TEXT NOT NULL CHECK (length(model_fingerprint) = 64), -- Prüfwert über den Inhalt des Modells. Der Commit steht nur im Ergebnis, er wechselt mit jedem Bau der Seite
  model_version      TEXT NOT NULL,
  data_as_of         TEXT NOT NULL,                          -- Datenstand, zum Beispiel «2026-11-30»
  card               TEXT NOT NULL CHECK (json_valid(card) AND length(card) <= 4000), -- die wenigen Zahlen der Karte. So liest die Liste nie ein ganzes Ergebnis. Bei Grafik und Folien «null»
  result             TEXT NOT NULL CHECK (json_valid(result) AND length(result) <= 200000),
  computed_by        TEXT NOT NULL,                          -- member.id des Teams
  computed_at        TEXT NOT NULL,
  copied_from        INTEGER,                                -- Nummer der Fassung mit gleicher «basis», NULL = selbst gerechnet
  corrected_at       TEXT,                                   -- falsche Zahl ersetzt am. Steht auf der Seite
  PRIMARY KEY (document_id, number, model_fingerprint),
  FOREIGN KEY (document_id, number) REFERENCES edition (document_id, number) ON DELETE CASCADE
) STRICT;

-- Stellungnahme einer betroffenen Person, setzt das Team ein. Sie steht unter dem Vorschlag und nicht an einer Fassung, sonst wäre sie mit der nächsten weg.
CREATE TABLE statement (
  document_id        TEXT PRIMARY KEY REFERENCES document (id) ON DELETE CASCADE,
  body               TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 600),
  by_name            TEXT NOT NULL CHECK (length(by_name) BETWEEN 1 AND 120),
  set_at             TEXT NOT NULL
) STRICT;

-- Was unter einer Adresse stand, die es nicht mehr gibt, je Fassung. Ohne Namen, ohne Titel. Für Personen gibt es keinen Eintrag, weil ihre Adresse der
-- Name ist. Die Datenbank schreibt ihn selbst. Gibt es wieder eine öffentliche Fassung, zeigt die Adresse ohne Nummer auf sie, die gelöschte Nummer bleibt gelöscht.
CREATE TABLE tombstone (
  code               TEXT NOT NULL,
  number             INTEGER NOT NULL,
  kind               TEXT NOT NULL CHECK (kind IN ('proposal', 'chart', 'deck')),
  gone_on            TEXT NOT NULL,
  PRIMARY KEY (code, number)
) STRICT;

-- Für welche Stände es keinen geheimen Link gibt, weil das Team sie wegen einer Regel abgelehnt oder verborgen hat. Hier liegt nur
-- ein Prüfwert, kein Text. Er bleibt, auch wenn die Person danach alle Fassungen löscht. Sonst stünde dieselbe Drohung hinter einem neuen Link wieder da.
CREATE TABLE link_bar (
  document_id        TEXT NOT NULL REFERENCES document (id) ON DELETE CASCADE,
  seal               TEXT NOT NULL CHECK (length(seal) = 64), -- SHA-256 über Titel und Inhalt, ohne Satzzeichen und Abstände (oeffentlich/link.js)
  because            TEXT NOT NULL CHECK (because IN ('rejected', 'hidden')),
  rule               TEXT NOT NULL,                          -- Kennung aus /regeln. Der Satz an die Person steht bei der Fassung
  at                 TEXT NOT NULL,
  PRIMARY KEY (document_id, seal, because)
) STRICT;

CREATE TRIGGER edition_starts_waiting BEFORE INSERT ON edition
WHEN NEW.state <> 'waiting' OR NEW.decided_by IS NOT NULL OR NEW.published_at IS NOT NULL OR NEW.withdrawn_at IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'edition: jede Fassung beginnt wartend und ohne Entscheid'); END;

CREATE TRIGGER edition_number_once BEFORE INSERT ON edition WHEN NEW.number <= (SELECT last_number FROM document WHERE id = NEW.document_id)
BEGIN SELECT RAISE(ABORT, 'edition: diese Nummer gab es schon'); END;
CREATE TRIGGER edition_number_used AFTER INSERT ON edition
BEGIN UPDATE document SET last_number = NEW.number WHERE id = NEW.document_id; END;

CREATE TRIGGER edition_needs_consent BEFORE INSERT ON edition
WHEN NOT EXISTS (SELECT 1 FROM consent c JOIN document d ON d.id = c.object AND d.owner_id = c.member_id
                 WHERE c.id = NEW.consent_id AND c.object = NEW.document_id AND c.withdrawn_at IS NULL)
BEGIN SELECT RAISE(ABORT, 'edition: ohne gültige Einwilligung zu diesem Dokument'); END;

CREATE TRIGGER edition_not_in_trash BEFORE INSERT ON edition WHEN EXISTS (SELECT 1 FROM document WHERE id = NEW.document_id AND deleted_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'edition: das Dokument liegt im Papierkorb'); END;

-- Wer freigibt, veröffentlicht hier selbst nichts. Wer ins Team kommt, darf nichts Öffentliches und nichts Wartendes haben. Was früher abgelehnt wurde,
-- darf bleiben, denn freigeben lässt es sich nicht mehr (edition_needs_person).
CREATE TRIGGER edition_not_by_team BEFORE INSERT ON edition
WHEN EXISTS (SELECT 1 FROM document d JOIN member m ON m.id = d.owner_id AND m.role = 'team' WHERE d.id = NEW.document_id)
BEGIN SELECT RAISE(ABORT, 'edition: wer im Team ist, veröffentlicht nicht'); END;
CREATE TRIGGER member_joins_team BEFORE UPDATE OF role ON member
WHEN NEW.role = 'team' AND OLD.role <> 'team' AND EXISTS (SELECT 1 FROM edition e JOIN document d ON d.id = e.document_id WHERE d.owner_id = NEW.id AND e.state IN ('waiting', 'public', 'hidden'))
BEGIN SELECT RAISE(ABORT, 'member: zuerst alles Eigene löschen'); END;

CREATE TRIGGER edition_needs_result BEFORE UPDATE OF state ON edition
WHEN NEW.state = 'public' AND NOT EXISTS (SELECT 1 FROM edition_result r WHERE r.document_id = NEW.document_id AND r.number = NEW.number)
BEGIN SELECT RAISE(ABORT, 'edition: ohne nachgerechnetes Ergebnis nicht öffentlich'); END;

-- Öffentlich erscheint etwas nur unter dem bestätigten Namen, und «für den Verband» nur, wenn dieser es bestätigt hat. Die Bestätigung gilt bis zu ihrem
-- Datum, auch wenn die Aufgabe, die sie danach auf «abgelaufen» stellt, noch nicht gelaufen ist. Verborgenes wieder zu zeigen, braucht das nicht neu: Dort
-- genügt der bestätigte Name, auch nach Ablauf. Sonst bliebe zu Unrecht Verborgenes für immer zu.
CREATE TRIGGER edition_needs_person BEFORE UPDATE OF state ON edition
WHEN NEW.state = 'public' AND OLD.state <> 'public' AND NOT EXISTS (
  SELECT 1 FROM document d
  JOIN member m ON m.id = d.owner_id AND m.status = 'active' AND m.role = 'member'
  JOIN verification v ON v.member_id = m.id AND v.confirmed_name = NEW.author_name
   AND ((v.status = 'confirmed' AND v.expires_at > coalesce(NEW.decided_at, NEW.published_at)) OR (OLD.state = 'hidden' AND v.status IN ('confirmed', 'expired')))
  LEFT JOIN profile p ON p.member_id = m.id
  WHERE d.id = NEW.document_id AND (NEW.author_speaks_for = '' OR OLD.state = 'hidden'
    OR (p.speaks_for = NEW.author_speaks_for AND p.speaks_for_confirmed_at IS NOT NULL)))
BEGIN SELECT RAISE(ABORT, 'edition: Person oder Organisation nicht bestätigt'); END;

-- Zwei Wege führen in die Öffentlichkeit. Entweder hat jemand aus dem Team neu entschieden. Oder nur der Text unterscheidet sich von der Fassung,
-- die gerade öffentlich ist, seither wurde nichts abgelehnt, und weder zum Vorschlag noch zur Person ist eine dringende Meldung offen. «Seither» heisst
-- nach der Nummer oder nach dem Zeitpunkt, denn das Team kann in beiden Reihenfolgen entscheiden. Es zählt der Tag des Erscheinens. Der letzte Entscheid
-- taugt nicht dafür: Verborgen und wieder gezeigt, wäre er jünger als die Ablehnung.
CREATE TRIGGER edition_needs_approval BEFORE UPDATE OF state ON edition
WHEN NEW.state = 'public' AND OLD.state <> 'public'
 AND NOT (NEW.decided_at IS NOT OLD.decided_at
          AND EXISTS (SELECT 1 FROM member m WHERE m.id = NEW.decided_by AND m.role = 'team' AND m.status = 'active'))
 AND NOT (OLD.state = 'waiting' AND NEW.decided_by IS NULL AND EXISTS (
            SELECT 1 FROM document d JOIN edition e ON e.document_id = d.id AND e.number = d.public_edition
            WHERE d.id = NEW.document_id AND e.basis = NEW.basis AND e.title = NEW.title AND e.author_name = NEW.author_name
              AND e.author_headline = NEW.author_headline AND e.author_speaks_for = NEW.author_speaks_for
              AND NOT EXISTS (SELECT 1 FROM edition x WHERE x.document_id = d.id AND x.state = 'rejected' AND (x.number > e.number OR x.decided_at >= e.published_at))
              AND NOT EXISTS (SELECT 1 FROM ticket t WHERE (t.document_id = d.id OR t.about_id = d.owner_id) AND t.state <> 'closed' AND t.kind IN ('threat', 'private_data', 'identity'))))
BEGIN SELECT RAISE(ABORT, 'edition: wartet auf das Team'); END;

-- Zurückgenommen, bevor sie erschien: Eine solche Fassung wird nie öffentlich. Zurückgezogen bleibt zurückgezogen.
CREATE TRIGGER edition_withdrawn_stays BEFORE UPDATE OF state, withdrawn_at ON edition
WHEN (OLD.withdrawn_at IS NOT NULL AND NEW.withdrawn_at IS NOT OLD.withdrawn_at)
  OR (OLD.withdrawn_at IS NOT NULL AND OLD.published_at IS NULL AND NEW.state = 'public')
BEGIN SELECT RAISE(ABORT, 'edition: zurückgezogen bleibt zurückgezogen'); END;

-- Verbergen trifft immer alle erschienenen Fassungen zusammen. Sonst bliebe dieselbe Stelle in einer älteren lesbar. Zurückziehen trifft auch, was noch
-- wartet oder abgelehnt ist. Sonst gäbe das Team etwas frei, obwohl die Person nichts mehr öffentlich haben will. Auch der geheime Link geht dann zu, einen
-- neuen erstellt nur die Person selbst. Danach steht in document.public_edition
-- die neuste, die noch gilt, und in document.hidden_at, ob etwas verborgen ist.
CREATE TRIGGER edition_moves AFTER UPDATE OF state, withdrawn_at ON edition
BEGIN
  UPDATE edition SET state = 'hidden', decided_by = NEW.decided_by, decided_at = NEW.decided_at, reason_code = NEW.reason_code, reason = NEW.reason
    WHERE NEW.state = 'hidden' AND OLD.state = 'public' AND document_id = NEW.document_id AND state = 'public';
  UPDATE edition SET withdrawn_at = NEW.withdrawn_at
    WHERE NEW.withdrawn_at IS NOT NULL AND OLD.withdrawn_at IS NULL AND NEW.published_at IS NOT NULL
      AND document_id = NEW.document_id AND withdrawn_at IS NULL;
  UPDATE document SET share_token = NULL WHERE id = NEW.document_id AND NEW.withdrawn_at IS NOT NULL AND OLD.withdrawn_at IS NULL AND NEW.published_at IS NOT NULL;
  UPDATE document SET public_edition = (SELECT max(number) FROM edition WHERE document_id = NEW.document_id AND state = 'public' AND withdrawn_at IS NULL)
    WHERE id = NEW.document_id;
  UPDATE document SET hidden_at = CASE NEW.state WHEN 'hidden' THEN NEW.decided_at END WHERE id = NEW.document_id AND NEW.state IN ('hidden', 'public') AND NEW.state <> OLD.state;
END;
CREATE TRIGGER document_public_edition BEFORE UPDATE OF public_edition ON document
WHEN NEW.public_edition IS NOT (SELECT max(number) FROM edition WHERE document_id = NEW.id AND state = 'public' AND withdrawn_at IS NULL)
BEGIN SELECT RAISE(ABORT, 'document: public_edition setzt nur die Datenbank'); END;

CREATE TRIGGER edition_is_frozen BEFORE UPDATE OF document_id, number, title, summary, content, basis, author_headline, author_speaks_for, author_interests, change_note, license, consent_id, submitted_at ON edition
BEGIN SELECT RAISE(ABORT, 'edition: eingefroren'); END;
-- Aus «wartet» wird öffentlich oder abgelehnt. Verbergen lässt sich nur, was öffentlich ist. Abgelehntes und Verborgenes macht nur ein neuer Entscheid
-- öffentlich. Lehnte jemand etwas Erschienenes ab, stünde es in keiner Sicht und auch nicht unter dem Gelöschten.
CREATE TRIGGER edition_state_path BEFORE UPDATE OF state ON edition
WHEN NEW.state NOT IN (OLD.state, 'public') AND NOT (OLD.state = 'waiting' AND NEW.state = 'rejected') AND NOT (OLD.state = 'public' AND NEW.state = 'hidden')
BEGIN SELECT RAISE(ABORT, 'edition: diesen Weg gibt es nicht'); END;
CREATE TRIGGER edition_published_once BEFORE UPDATE OF published_at ON edition WHEN OLD.published_at IS NOT NULL AND NEW.published_at IS NOT OLD.published_at
BEGIN SELECT RAISE(ABORT, 'edition: erschienen ist sie nur einmal'); END;
-- Der Name folgt der Bestätigung, auch in alten Fassungen (Recht auf Berichtigung, Art. 32 DSG). Einen anderen Namen nimmt die Datenbank nicht an.
-- Das Nachführen macht sie selbst. Vergässe es jemand, wären nach einem neuen Namen alle alten Fassungen verschwunden.
CREATE TRIGGER edition_name_follows BEFORE UPDATE OF author_name ON edition
WHEN NOT EXISTS (SELECT 1 FROM document d JOIN verification v ON v.member_id = d.owner_id AND v.status = 'confirmed'
                 WHERE d.id = NEW.document_id AND v.confirmed_name = NEW.author_name)
BEGIN SELECT RAISE(ABORT, 'edition: nur der bestätigte Name'); END;
CREATE TRIGGER verification_new_name AFTER INSERT ON verification WHEN NEW.status = 'confirmed'
BEGIN UPDATE edition SET author_name = NEW.confirmed_name WHERE author_name <> NEW.confirmed_name AND document_id IN (SELECT id FROM document WHERE owner_id = NEW.member_id); END;
CREATE TRIGGER verification_changed_name AFTER UPDATE OF status, confirmed_name ON verification WHEN NEW.status = 'confirmed'
BEGIN UPDATE edition SET author_name = NEW.confirmed_name WHERE author_name <> NEW.confirmed_name AND document_id IN (SELECT id FROM document WHERE owner_id = NEW.member_id); END;
-- Entziehen trifft die Person und nicht nur eine Zeile. Bliebe eine ältere, abgelaufene Bestätigung stehen, hielte sie alles Öffentliche offen (W-46).
CREATE TRIGGER verification_revoked AFTER UPDATE OF status ON verification WHEN NEW.status = 'revoked'
BEGIN UPDATE verification SET status = 'revoked' WHERE member_id = NEW.member_id AND status IN ('confirmed', 'expired'); END;
-- Freigeben, ablehnen, verbergen und wieder zeigen darf nur, wer jetzt im Team ist. Vorläufig verbergen darf auch die Seite selbst («system»).
-- Über Eigenes entscheidet so niemand, denn wer im Team ist, hat keine Fassungen (edition_not_by_team, member_joins_team).
CREATE TRIGGER edition_team_decides BEFORE UPDATE OF decided_by, decided_at ON edition
WHEN (NEW.decided_by IS NOT OLD.decided_by OR NEW.decided_at IS NOT OLD.decided_at)
 AND NOT (NEW.decided_by = 'system' AND NEW.state = 'hidden')
 AND NOT EXISTS (SELECT 1 FROM member m WHERE m.id = NEW.decided_by AND m.role = 'team' AND m.status = 'active')
BEGIN SELECT RAISE(ABORT, 'edition: nur das Team entscheidet'); END;
-- Ein Entscheid steht, bis ein anderer den Zustand ändert. Nur was die Seite vorläufig verborgen hat, übernimmt ein Mensch, ohne dass es dazwischen wieder
-- sichtbar wird. Umgekehrt macht die Seite aus dem Entscheid eines Menschen nie einen vorläufigen. Sonst wären Regel und Einspruch weg.
CREATE TRIGGER edition_decision_stays BEFORE UPDATE OF decided_by, decided_at, reason_code, reason ON edition
WHEN NEW.state = OLD.state
 AND (NEW.decided_by IS NOT OLD.decided_by OR NEW.decided_at IS NOT OLD.decided_at OR NEW.reason_code IS NOT OLD.reason_code OR NEW.reason IS NOT OLD.reason)
 AND NOT (OLD.state = 'hidden' AND OLD.decided_by = 'system' AND NEW.decided_by <> 'system')
BEGIN SELECT RAISE(ABORT, 'edition: der Entscheid steht schon'); END;

-- Ein Ergebnis rechnet jemand aus dem Team, oder es ist die unveränderte Kopie von einer Fassung mit gleicher «basis».
CREATE TRIGGER edition_result_source BEFORE INSERT ON edition_result
WHEN (NEW.copied_from IS NULL AND NOT EXISTS (SELECT 1 FROM member m WHERE m.id = NEW.computed_by AND m.role = 'team' AND m.status = 'active'))
  OR (NEW.copied_from IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM edition_result r
        JOIN edition a ON a.document_id = r.document_id AND a.number = r.number
        JOIN edition b ON b.document_id = NEW.document_id AND b.number = NEW.number AND b.basis = a.basis
        WHERE r.document_id = NEW.document_id AND r.number = NEW.copied_from AND r.model_fingerprint = NEW.model_fingerprint AND r.model_version = NEW.model_version
          AND r.data_as_of = NEW.data_as_of AND r.card = NEW.card AND r.result = NEW.result AND r.computed_by = NEW.computed_by AND r.computed_at = NEW.computed_at))
BEGIN SELECT RAISE(ABORT, 'edition_result: nur aus dem Team oder unverändert kopiert'); END;
CREATE TRIGGER edition_result_card BEFORE INSERT ON edition_result
WHEN NEW.card = 'null' AND EXISTS (SELECT 1 FROM document WHERE id = NEW.document_id AND kind = 'proposal')
BEGIN SELECT RAISE(ABORT, 'edition_result: ein Vorschlag braucht die Zahlen seiner Karte'); END;
-- INSERT OR REPLACE löst in SQLite weder die Regel fürs Ändern noch eine fürs Löschen aus. Darum diese zwei.
CREATE TRIGGER edition_result_once BEFORE INSERT ON edition_result
WHEN EXISTS (SELECT 1 FROM edition_result r WHERE r.document_id = NEW.document_id AND r.number = NEW.number AND r.model_fingerprint = NEW.model_fingerprint)
BEGIN SELECT RAISE(ABORT, 'edition_result: schon abgelegt, ersetzen nur als Berichtigung'); END;
CREATE TRIGGER edition_result_stays BEFORE DELETE ON edition_result
WHEN EXISTS (SELECT 1 FROM edition e WHERE e.document_id = OLD.document_id AND e.number = OLD.number)
BEGIN SELECT RAISE(ABORT, 'edition_result: bleibt bei seiner Fassung'); END;
-- Eine falsche Zahl lässt sich nur als Berichtigung ersetzen. Das Datum steht danach auf der Seite.
CREATE TRIGGER edition_result_is_frozen BEFORE UPDATE ON edition_result
WHEN NEW.corrected_at IS NULL OR NEW.corrected_at IS OLD.corrected_at
  OR NEW.document_id <> OLD.document_id OR NEW.number <> OLD.number OR NEW.model_fingerprint <> OLD.model_fingerprint
  OR NOT EXISTS (SELECT 1 FROM member m WHERE m.id = NEW.computed_by AND m.role = 'team' AND m.status = 'active')
BEGIN SELECT RAISE(ABORT, 'edition_result: eingefroren, ausser als Berichtigung durch das Team'); END;
-- Gleiche «basis» heisst gleiche Zahlen. Eine Berichtigung gilt darum für alle Fassungen damit, sonst bliebe die falsche Zahl in einer Kopie stehen (W-47).
CREATE TRIGGER edition_result_corrected AFTER UPDATE ON edition_result
BEGIN
  UPDATE edition_result SET card = NEW.card, result = NEW.result, data_as_of = NEW.data_as_of, computed_by = NEW.computed_by, computed_at = NEW.computed_at, corrected_at = NEW.corrected_at
    WHERE document_id = NEW.document_id AND model_fingerprint = NEW.model_fingerprint AND corrected_at IS NOT NEW.corrected_at
      AND number IN (SELECT b.number FROM edition a JOIN edition b ON b.document_id = a.document_id AND b.basis = a.basis WHERE a.document_id = NEW.document_id AND a.number = NEW.number);
END;

-- Ohne Einwilligung bleibt nichts öffentlich, auch nicht hinter dem geheimen Link. Die Arbeitsfassung bleibt privat bestehen.
CREATE TRIGGER consent_withdrawn AFTER UPDATE OF withdrawn_at ON consent WHEN NEW.purpose = 'publish' AND NEW.withdrawn_at IS NOT NULL
BEGIN
  DELETE FROM edition WHERE document_id = NEW.object;
  UPDATE document SET share_token = NULL WHERE id = NEW.object;
END;
-- In den Papierkorb legen nimmt alles Öffentliche weg, auch den geheimen Link.
CREATE TRIGGER document_trashed AFTER UPDATE OF deleted_at ON document WHEN NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL
BEGIN
  DELETE FROM edition WHERE document_id = NEW.id;
  UPDATE document SET share_token = NULL WHERE id = NEW.id;
END;
-- Eine Fassung verschwindet einzeln (Widerruf, Papierkorb): Die Adresse sagt danach «gelöscht am».
CREATE TRIGGER edition_gone AFTER DELETE ON edition
BEGIN
  INSERT OR REPLACE INTO tombstone (code, number, kind, gone_on)
    SELECT code, OLD.number, kind, date('now') FROM document WHERE id = OLD.document_id AND OLD.published_at IS NOT NULL;
  UPDATE document SET public_edition = (SELECT max(number) FROM edition WHERE document_id = OLD.document_id AND state = 'public' AND withdrawn_at IS NULL)
    WHERE id = OLD.document_id;
END;
-- Das ganze Dokument verschwindet, auch weil jemand das Konto löscht. Die Kopie einer gemeldeten Stelle bleibt nur in Rechtsfällen.
CREATE TRIGGER document_gone BEFORE DELETE ON document
BEGIN
  INSERT OR REPLACE INTO tombstone (code, number, kind, gone_on)
    SELECT OLD.code, number, OLD.kind, date('now') FROM edition WHERE document_id = OLD.id AND published_at IS NOT NULL;
  -- Löscht die Person später das Konto, wüsste sonst niemand mehr, um wen es in dieser Meldung ging. Beim Löschen des Kontos selbst ist sie schon weg.
  UPDATE ticket SET about_id = OLD.owner_id WHERE document_id = OLD.id AND about_id IS NULL AND EXISTS (SELECT 1 FROM member WHERE id = OLD.owner_id);
  -- Meldungen im selben Fall teilen sich eine Kopie. Sie bleibt, solange eine davon offen ist, sonst fehlte ihr der Beleg. Danach leert sie ticket_copy_gone.
  UPDATE ticket SET evidence = NULL WHERE document_id = OLD.id AND NOT (kind IN ('insult', 'threat', 'private_data', 'identity', 'unlawful')
    AND EXISTS (SELECT 1 FROM ticket t WHERE (t.id = ticket.id OR t.case_key = ticket.case_key) AND (t.state <> 'closed' OR t.result = 'hidden')));
END;

-- Was andere sehen. Jede öffentliche Antwort des Servers liest nur aus diesen sechs Sichten und aus tombstone («gelöscht am»).

-- Die einzige Stelle, aus der Besuchende lesen. Ohne Arbeitsfassung, ohne Gründe, ohne Kennung der Person. Zurückgezogenes trägt ein Warnband.
-- Nur unter einem bestätigten Namen. Eine abgelaufene Bestätigung genügt zum Stehenbleiben, eine entzogene schliesst alles wie eine Sperre.
CREATE VIEW visible_edition AS
SELECT d.code, d.kind, d.id AS document_id, e.number, e.number IS d.public_edition AS is_current, e.withdrawn_at, e.published_at,
       e.title, e.summary, e.content, e.change_note, e.license, e.author_name, e.author_headline, e.author_speaks_for, e.author_interests,
       v.public_label, v.status AS verification, v.expires_at, p.handle, s.body AS statement, s.by_name AS statement_by
FROM edition e
JOIN document d ON d.id = e.document_id AND d.deleted_at IS NULL
JOIN member m ON m.id = d.owner_id AND m.status = 'active'
JOIN verification v ON v.id = (SELECT x.id FROM verification x WHERE x.member_id = m.id AND x.status IN ('confirmed', 'expired') AND x.confirmed_name = e.author_name
                               ORDER BY x.status = 'confirmed' DESC, x.decided_at DESC LIMIT 1)
LEFT JOIN profile p ON p.member_id = m.id
LEFT JOIN statement s ON s.document_id = d.id
WHERE e.state = 'public' AND e.published_at IS NOT NULL;

-- Die nachgerechneten Zahlen dazu, je Stand des Modells. «card» für Liste und Vergleich, «result» für die Seite.
CREATE VIEW visible_result AS
SELECT v.code, v.number, r.model_fingerprint, r.model_version, r.data_as_of, r.card, r.result, r.computed_at, r.corrected_at
FROM visible_edition v JOIN edition_result r ON r.document_id = v.document_id AND r.number = v.number;

-- Adressen, hinter denen etwas verborgen ist («zurzeit nicht sichtbar»). Nur Kennung, Nummer und die Regel. Die Regel steht erst da, wenn ein Mensch
-- entschieden hat. Beim vorläufigen Verbergen, bei Gesperrten und nach einem Entzug bleibt sie leer, sonst stellte die Seite jemanden zu Unrecht bloss.
CREATE VIEW hidden_edition AS
SELECT d.code, d.kind, e.number, CASE WHEN e.state = 'hidden' AND e.decided_by <> 'system' THEN e.reason_code END AS rule
FROM edition e
JOIN document d ON d.id = e.document_id AND d.deleted_at IS NULL
JOIN member m ON m.id = d.owner_id
WHERE e.published_at IS NOT NULL AND (e.state = 'hidden' OR m.status = 'blocked'
  OR NOT EXISTS (SELECT 1 FROM verification v WHERE v.member_id = m.id AND v.status IN ('confirmed', 'expired') AND v.confirmed_name = e.author_name));

-- Dasselbe für Profile. Ein Profil sieht man nur, solange ein Vorschlag dieser Person öffentlich ist. Eine abgelaufene Bestätigung bleibt mit Datum stehen.
CREATE VIEW visible_profile AS
SELECT p.handle, v.confirmed_name AS display_name, p.headline, p.speaks_for, p.about, p.website, p.interests, p.interests_updated_at,
       v.public_label, v.status AS verification, v.expires_at
FROM profile p
JOIN member m ON m.id = p.member_id AND m.status = 'active'
JOIN verification v ON v.id = (SELECT id FROM verification WHERE member_id = p.member_id AND status IN ('confirmed', 'expired') ORDER BY status = 'confirmed' DESC, decided_at DESC LIMIT 1)
WHERE p.visible = 1 AND p.hidden_at IS NULL AND p.handle IS NOT NULL
  AND EXISTS (SELECT 1 FROM document d WHERE d.owner_id = p.member_id AND d.public_edition IS NOT NULL AND d.deleted_at IS NULL);

-- Adressen von Profilen, die man sonst sähe: verborgen, gesperrt oder Bestätigung entzogen. Nur die Adresse, nie der Grund.
CREATE VIEW hidden_profile AS
SELECT p.handle FROM profile p
WHERE p.visible = 1 AND p.handle IS NOT NULL AND p.handle NOT IN (SELECT handle FROM visible_profile)
  AND EXISTS (SELECT 1 FROM document d WHERE d.owner_id = p.member_id AND d.public_edition IS NOT NULL AND d.deleted_at IS NULL);

-- Arbeitsfassung hinter einem geheimen Link. Nur solange die Person bestätigt und nicht gesperrt ist, und nur solange der Vorschlag nicht verborgen ist. Sonst
-- stünde dieselbe Drohung hinter dem Link weiter da, auch nachdem die Person alles zurückgenommen hat. Zeigt das Team ihn wieder oder gibt es eine neue
-- Fassung frei, geht derselbe Link wieder. Was an einem Profil verborgen ist, fehlt auch hier.
CREATE VIEW shared_draft AS
SELECT d.share_token, d.code, d.kind, d.title, d.draft, d.updated_at, v.confirmed_name AS author_name, v.public_label,
       CASE WHEN p.hidden_at IS NULL THEN p.headline ELSE '' END AS author_headline, p.speaks_for AS author_speaks_for,
       CASE WHEN p.hidden_at IS NULL THEN p.interests END AS author_interests
FROM document d
JOIN member m ON m.id = d.owner_id AND m.status = 'active'
JOIN verification v ON v.id = (SELECT id FROM verification WHERE member_id = m.id AND status = 'confirmed' ORDER BY decided_at DESC LIMIT 1)
LEFT JOIN profile p ON p.member_id = m.id
WHERE d.share_token IS NOT NULL AND d.deleted_at IS NULL AND d.hidden_at IS NULL AND NOT EXISTS (SELECT 1 FROM link_gate g WHERE g.document_id = d.id);

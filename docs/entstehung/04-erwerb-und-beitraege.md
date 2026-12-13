# Block 4: Modul B Erwerb und Beiträge

## Ziel

Aus der Bevölkerung von Modul A die Erwerbspersonen, das Erwerbsvolumen, die AHV-pflichtigen Einkommen und die
Beiträge der Versicherten und der Arbeitgebenden rechnen, Jahr für Jahr bis 2130. Das Modul folgt dem Vorgehen, das
das BSV für seine Finanzperspektiven beschreibt: Die Beitragssumme wächst mit der Beschäftigung, den Löhnen und einem
Strukturfaktor. Alle Eingaben sind amtlich, ausser den Fortsetzungen nach dem amtlichen Horizont, wenigen kleinen
Annahmen und einem einzigen Kalibrierungsfaktor.

## Bauauftrag für diesen Block

```text
Baue Modul B «Erwerb und Beiträge» von OpenAHV in src/ahv_model/labour/. Lies zuerst die Entscheide der Gruppe G, die
Entscheide B-1 bis B-4, data/sources.yaml und das Kapitel A des Methodenberichts. Modul A liefert die Bevölkerung.

ZIEL
Erwerbspersonen, Erwerbsvolumen, AHV-pflichtige Einkommen und Beiträge 2025–2130 in drei Szenarien. Das Modul gibt
alle Zwischengrössen aus, damit sich ein Stichjahr in einer Tabellenkalkulation nachrechnen lässt (G-3.5).

EINGABEN UND QUELLEN
- BFS: Szenarien zur Erwerbsbevölkerung 2025–2055 (Erwerbsquoten nach Einzelalter in Köpfen und in
  Vollzeitäquivalenten), Szenarien der ausländischen Grenzgängerinnen und Grenzgänger, Erwerbstätigenstatistik
  (Grenzgänger und Kurzaufenthalter), Lohnindex, Landesindex der Konsumentenpreise, Betriebsrechnung der AHV.
- BSV: exogene Annahmen und Lesehilfe der Finanzperspektiven (Teuerung, reales Lohnwachstum, Strukturfaktoren,
  Beschreibung des Vorgehens), AHV-pflichtiges Einkommen der Sozialversicherungsstatistik, AHV-Statistik.
- Fedlex: AHVG und AHVV (Beitragssätze, erstes beitragspflichtiges Alter, Freibetrag nach dem Referenzalter).

REGELN
- Nur amtliche Werte als Startwerte; jede Annahme hat einen Entscheid und set_by. Amtliche Pfade enden an ihrem
  Horizont (2055 für das BFS, 2040 für das BSV); was danach gilt, ist ein eigener Parameter der Art assumption (Q-2.6,
  Q-2.7).
- Ein einziger Kalibrierungsfaktor, zeitlich fest, bestimmt am Basisjahr als gebuchter Betrag geteilt durch den Betrag
  des Modells ohne Faktor, nie ein Faktor auf den Verlauf des BSV (V-1.4, B-4.3).
- Keine empirischen oder gesetzlichen Werte im Code; Formeln so schreiben, dass man sie neben der Gleichung im
  Methodenbericht wiedererkennt.
- Alles, was nicht im Modell steht, steht als Vereinfachung im Kapitel B und, wo es eine Wirkung hat, mit seinem
  Entscheid (zum Beispiel keine Einkommensverteilung, B-4.4).
- Rechne jede Formel von ein oder zwei Hilfsagenten unabhängig nach (G-4.4); gib ihnen Quelle, Gleichung und Code,
  nicht dein Ergebnis. Routine (Tests nach Vorgabe, Formatierung) gehört an Hilfsagenten mit Claude Sonnet.

ENTSCHEIDE, DIE GELTEN
B-1.1 bis B-1.4 (reales Lohnwachstum als Eingabe, Strukturfaktor je Geschlecht bis 2040 und danach, Teuerung und
Reallohn nach 2040), B-2.1 bis B-2.3 (Erwerbsquoten aus den Szenarien des BFS, höheres Referenzalter, erstes
beitragspflichtiges Alter 18), B-3.1 und B-3.2 (Grenzgänger, Kurzaufenthalter), B-4.1 bis B-4.4 (Beiträge, Freibetrag
nach dem Referenzalter, Kalibrierungsfaktor, keine Einkommensverteilung), L-1.1 (drei Szenarien) und V-1.4.

WAS ZU BAUEN IST
1. Parameter in parameters/base.yaml: Beitragssätze (Arbeitnehmende, Arbeitgebende), Teuerung, reales Lohnwachstum und
   Strukturfaktor je Geschlecht (je mit Fortsetzung nach 2040), AHV-pflichtiges Einkommen 2025 und Anteil der Männer,
   Freibetrag nach dem Referenzalter, erstes beitragspflichtiges Alter, Grenzgänger je Geschlecht (mit Fortsetzung
   nach 2055), Kurzaufenthalter, erstes Alter der Verschiebung der Erwerbsquoten, Kalibrierungsfaktor der Beiträge,
   Tabellen der Erwerbsquoten.
2. scripts/processed_erwerb.py schreibt die zwei Tabellen der Erwerbsquoten (Köpfe, Vollzeitäquivalente; Alter 15 bis
   84, drei Szenarien, acht Stützjahre 2025–2055) nach data/processed/labour/, Zelle für Zelle aus dem Würfel des BFS;
   für die Rückrechnung kommen die Jahre 2016, 2019 und 2022 aus der Arbeitskräfteerhebung dazu (Mittel von je drei
   Jahren). scripts/processed_grenzgaenger.py schreibt die beobachteten Grenzgänger und Erwerbstätigen 1991–2025 aus
   der Erwerbstätigenstatistik. Beide Skripte prüfen mit --check und brechen bei geänderter Dateistruktur ab.
3. participation.py: Erwerbspersonen aus Bevölkerung und Erwerbsquote; nur Personen ab 18 sind beitragspflichtig;
   liegt das Referenzalter eines Jahrgangs höher als im geltenden Recht, gilt ab 55 Jahren die Quote des Alters a
   minus Delta, linear zwischen zwei Altern; Erwerbspersonen nach dem Referenzalter.
4. income.py: Nominallohn aus Teuerung und Reallohn; Erwerbsvolumen mit Grenzgängern und Kurzaufenthaltern in
   Vollzeitäquivalenten; Strukturfaktor je Geschlecht, gewichtet mit dem Anteil am AHV-pflichtigen Einkommen;
   AHV-pflichtige Einkommen mit Freibetrag nach dem Referenzalter; Beiträge gleich Kalibrierungsfaktor mal
   Beitragssatz mal AHV-pflichtige Einkommen.
5. decomposition.py: Zerlegung des Wachstums der Beiträge nach Beschäftigung, Löhnen und Strukturfaktor.
6. Kapitel B des Methodenberichts: Gleichungen mit Codestelle, Annahmen mit Entscheid, Vereinfachungen, Abschnitt
   «Abgleich mit dem BSV» (die Tabellen entstehen aus einem Lauf, sobald run() besteht; Block 6).

PRÜFUNG UND ABSCHLUSS
- Tests pro Formel mit handgerechneten Beispielen in tests/test_labour_formulas.py; Symbole wie im Methodenbericht.
- Die Beiträge 2026–2040 werden gegen die Finanzperspektiven des BSV verglichen, Prüfschwelle ±1 Prozent pro Jahr
  (D-4.1); Abweichungen werden offen ausgewiesen, nie durch einen zweiten Faktor ausgeglichen.
- uv run pytest, ruff, pyright, uv run ahv check und --check beider Skripte sind grün.
- Bericht am Schluss: was steht, was offen ist, welche Daten nicht zu finden waren und wie das Modell ohne sie
  rechnet.
```

## Was dazukommt

Der Commit bringt 17 neue Dateien; `data/sources.yaml`, `parameters/base.yaml` und weitere gemeinsame Dateien wachsen.

- **Code (`src/ahv_model/`):** `labour/` mit `participation.py`, `income.py`, `decomposition.py` und `__init__.py`.
- **Parameter:** 24 neue Parameter in `parameters/base.yaml` (13 amtliche, 10 Annahmen, 1 Kalibrierung).
- **Aufbereitete Daten:** `data/processed/labour/labour_force_participation.csv` und
  `labour_force_participation_fte.csv`.
- **Skripte:** `scripts/processed_erwerb.py`, `scripts/processed_grenzgaenger.py`.
- **Tests:** `tests/test_labour_formulas.py`.
- **Dokumentation:** Kapitel [B Erwerb und Lohnsumme](../methodenbericht/b-erwerb.qmd); die Entscheide B-1 bis B-4 und
  die Seiten L-1 und V-1, auf die Parameter dieses Blocks verweisen.
- **Entstehung:** diese Seite (`docs/entstehung/04-erwerb-und-beitraege.md`)

## Quellen

| Herausgeber | Quelle (ID) | Fundstelle | Wofür | Datei |
|---|---|---|---|---|
| BFS | `bfs_szenarien_2025_erwerbsbevoelkerung` | PX-Würfel «Erwerbsquote und Erwerbsbevölkerung» der Szenarien 2025: Erwerbsquote und Erwerbsquote in Vollzeitäquivalenten nach Szenario, Geschlecht und Einzelalter 15 bis 84, Stützjahre 2025–2055 | Erwerbsquoten (B-2.1) | Repo |
| BFS | `bfs_szenarien_2025_grenzgaenger` | PX-Würfel «ausländische Grenzgänger/innen» der Szenarien 2025: Szenario, Geschlecht, Jahre 2025–2055, Stichtag 31. Dezember | Grenzgänger (B-3.1) | Repo |
| BFS | `bfs_ets_erwerbstaetige_aufenthaltsstatus` | Blatt «Jahreswerte», Jahre 1991–2025 (Zeile 3); Zeile «Kurzaufenthalter», Zelle AJ29 (2025) | Kurzaufenthalter (B-3.2), beobachtete Grenzgänger | Repo |
| BFS | `bfs_lohnindex_t39` | Tabelle T 39, Blätter «2010-2025», «1976-2009», «1942-1975»: Nominallohn-, Reallohn- und Preisveränderung | reales Lohnwachstum bis 2025 | Repo |
| BFS | `bfs_lik_indexierungstabellen` | Blatt «Index_y»: Jahresdurchschnitte des Landesindexes der Konsumentenpreise | Teuerung bis 2025 | Repo |
| BFS | `bfs_ahv_finanzen` | Blatt «2020-2025», Zelle G9: Beiträge der Versicherten und Arbeitgebenden 2025 | Kalibrierung (B-4.3) | Repo |
| BSV | `bsv_fp_2026_exogene_annahmen` | S. 1, Tabelle «Exogene Annahmen, Indikatoren»: Teuerung, Lohnindex, Strukturfaktoren je Szenario, Spalten 2026 bis 2040 | Annahmen 2026–2040 (B-1.1 bis B-1.4) | lokal |
| BSV | `bsv_fp_2026_lesehilfe` | S. 3–5, Kommentar 5 (Strukturfaktor) | Vorgehen des BSV | lokal |
| BSV | `bsv_svs_2026_rahmendaten` | Blatt «VW_EC_3», Zelle CD11: AHV-pflichtiges Einkommen 2025 | Startwert der Einkommen (B-4.1) | lokal |
| BSV | `bsv_ahv_statistik_2025` | S. 6, Text zu Grafik G6: Anteile der Männer (64 Prozent) und der Frauen (36 Prozent) an den Einkommen 2023 | Gewicht des Strukturfaktors (B-1.2) | lokal |
| BFS | `bfs_sake_erwerbsquoten_einzelalter` | Blätter «Erwerbsquoten» und «Erwerbsquoten in VZÄ»: Erwerbsquote nach Einzelalter (15–74), Geschlecht und Nationalität, Mehrjahresmittel 2015–2017, 2018–2020 und 2021–2023 | Stützjahre 2016, 2019 und 2022 für die Rückrechnung (V-2.1) | Repo |
| Fedlex | `ahvg_2015`, `ahvg_2020`, `ahvg_2026` | Art. 5 Abs. 1, Art. 8, Art. 13 (Beitragssätze: 4,2 Prozent 2015–2019, 4,35 Prozent ab 2020); Art. 3 Abs. 2 Bst. a (erstes Alter 18) | Beitragssätze (B-4.1), B-2.3 | Repo |
| Fedlex | `ahvv_2026`, `bbl_2019_6305` | AHVV Art. 6quater Abs. 1 und 4 (Freibetrag von 16’800 Franken im Jahr); Botschaft BBl 2019 6305, S. 6369 | Freibetrag (B-4.2) | Repo |

**Nicht gefunden** (mit dem Entscheid, wie das Modell ohne die Zahl rechnet): eine aktuelle amtliche Verteilung der
AHV-pflichtigen Einkommen ([Entscheid B-4.4 (Ohne Einkommensverteilung)](../entscheidungen/B-4-beitraege.md#b-4-4))
und Beiträge und Renten der Grenzgängerinnen und Grenzgänger ([Entscheid B-3.1 (Grenzgängerinnen und
Grenzgänger)](../entscheidungen/B-3-grenzgaenger-und-kurzaufenthalter.md#b-3-1)).

### Wie gesucht wurde

- **Erwerbsquoten:** Die Arbeitskräfteerhebung des BFS gibt Quoten nur für fünf Altersgruppen; ein höheres
  Referenzalter liesse sich damit nicht abbilden. Im Katalog des BFS fanden sich die Szenarien zur Erwerbsbevölkerung,
  passend zu den Bevölkerungsszenarien 2025, mit Quoten nach Einzelalter ([Entscheid B-2.1 (Erwerbsquoten aus den
  Szenarien des BFS)](../entscheidungen/B-2-erwerbstaetige.md#b-2-1)).
- **Grenzgänger:** Die Grenzgängerstatistik führt der Katalog des BFS ohne Datei und verweist auf die Datenplattform
  `disseminate.stats.swiss`; ihre Datei ändert sich jedes Quartal unter derselben Adresse, und ihre Bedingung
  «OPEN-BY-ASK» verlangt für die kommerzielle Nutzung eine Bewilligung, darum bleibt sie lokal. Die
  Jahresdurchschnitte der Grenzgänger und der Kurzaufenthalter stehen in der Erwerbstätigenstatistik; die Szenarien
  bis 2055 sind ein eigener Würfel des BFS.
- **Beiträge:** Das Vorgehen des BSV (Beschäftigung, Löhne und ein Strukturfaktor, der zu den Entwicklungen addiert
  wird) steht in Kommentar 5 der Lesehilfe zu den Finanzperspektiven. Eine Verteilung der AHV-pflichtigen Einkommen
  nach Perzentilen wurde gesucht, aber in keiner aktuellen amtlichen Publikation gefunden.
- **Zellen:** Jede Zelle, die ein Parameter liest, steht in seinem Feld `at` mit Blatt und Zelle; `uv run ahv check`
  verlangt sie.

## Entscheide

**B-1 Löhne**

- [Entscheid B-1.1 (Reales Lohnwachstum als Eingabe)](../entscheidungen/B-1-loehne.md#b-1-1)
- [Entscheid B-1.2 (Strukturfaktor je Geschlecht bis 2040)](../entscheidungen/B-1-loehne.md#b-1-2)
- [Entscheid B-1.3 (Teuerung und Reallohn nach 2040)](../entscheidungen/B-1-loehne.md#b-1-3)
- [Entscheid B-1.4 (Strukturfaktor nach 2040)](../entscheidungen/B-1-loehne.md#b-1-4)

**B-2 Erwerbstätige**

- [Entscheid B-2.1 (Erwerbsquoten aus den Szenarien des BFS)](../entscheidungen/B-2-erwerbstaetige.md#b-2-1)
- [Entscheid B-2.2 (Erwerbsquoten bei höherem Referenzalter)](../entscheidungen/B-2-erwerbstaetige.md#b-2-2)
- [Entscheid B-2.3 (Erstes beitragspflichtiges Alter)](../entscheidungen/B-2-erwerbstaetige.md#b-2-3)

**B-3 Grenzgänger und Kurzaufenthalter**

- [Entscheid B-3.1 (Grenzgängerinnen und Grenzgänger)](../entscheidungen/B-3-grenzgaenger-und-kurzaufenthalter.md#b-3-1)
- [Entscheid B-3.2 (Kurzaufenthalter)](../entscheidungen/B-3-grenzgaenger-und-kurzaufenthalter.md#b-3-2)

**B-4 Beiträge**

- [Entscheid B-4.1 (Beiträge aus den AHV-pflichtigen Einkommen)](../entscheidungen/B-4-beitraege.md#b-4-1)
- [Entscheid B-4.2 (Freibetrag nach dem Referenzalter)](../entscheidungen/B-4-beitraege.md#b-4-2)
- [Entscheid B-4.3 (Kalibrierungsfaktor der Beiträge)](../entscheidungen/B-4-beitraege.md#b-4-3)
- [Entscheid B-4.4 (Ohne Einkommensverteilung)](../entscheidungen/B-4-beitraege.md#b-4-4)

## Gebaut mit und geprüft mit

**Gebaut mit:** Claude Opus 5.5, Routinearbeit mit Claude Sonnet; Formeln von unabhängigen Hilfsagenten gegengeprüft.
Den Endstand hat Claude Opus 5.5 durchgesehen und überarbeitet (Code-Review, Docstrings, Texte).

**Geprüft mit:** Claude Sonnet 5.5 (mehrere unabhängige Prüfer, ein Skeptiker), dazu `/code-review` von Anthropic und
die automatischen Tests des Blocks (`test_labour_formulas.py`).

## Weiter lesen

- [Methodenbericht, Kapitel B «Erwerb und Lohnsumme»](../methodenbericht/b-erwerb.qmd)
- [Methodenbericht, Kapitel «Datenquellen»](../methodenbericht/datenquellen.qmd)

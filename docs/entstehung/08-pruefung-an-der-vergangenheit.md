# Block 8: Prüfung an der Vergangenheit und «Unklarheiten und Streitpunkte»

## Ziel

Das Modell an der Vergangenheit messen, ohne es daran anzupassen: Was hätte es ab früheren Startjahren mit dem Wissen
der jeweiligen Zeit vorhergesagt, und wie gross wäre sein Fehler neben jenem des BSV gewesen? Dazu die Frage, ob dem
Modell die zu hohe Projektion des BSV von 2024 passiert wäre. Plan und Schwellen sind vor dem ersten Lauf festgelegt und
tragen das Datum ihrer Festlegung (die Reihenfolge belegt die Geschichte des Repos nicht). Verfehlte Schwellen stehen
in Zahlen im Bericht: b1 ist verfehlt, b2 erfüllt, b3 beim Horizont 5 knapp erfüllt, bis Version 1.0 verfehlt ([Entscheid V-3.12 (Urteile zu den
Schwellen b1 bis b3)](../entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12)). Den Schluss bildet das
Kapitel «Unklarheiten und Streitpunkte», das jede eigene Annahme und jeden offenen Punkt mit Wert, Entscheid,
Alternativen und Wirkung nennt, auch als PDF.

## Bauauftrag für diesen Block

```text
Baue die Prüfung an der Vergangenheit von OpenAHV und das Kapitel «Unklarheiten und Streitpunkte». Lies zuerst die
Entscheide der Gruppe G, die Entscheide V-1 bis V-4 und das Kapitel «Validierung» des Methodenberichts. Der
Rechenkern, die Rückrechnung 2015–2025 (Test a, V-2.5) und die Szenarien stehen (Blöcke 6 und 7).

ZIEL
- Test b: Das Modell rechnet ab den Startjahren 2015, 2017, 2019, 2021 und 2023 mit dem Wissen, das damals
  veröffentlicht war, und stellt seinen Fehler neben den der Finanzperspektiven des BSV mit demselben letzten
  Ist-Jahr.
- Test c: Hätte das Modell mit dem Wissen vom 22.5.2024 die Ausgaben 2024–2040 so überschätzt wie das BSV vor seiner
  Korrektur vom 16.9.2024?
- Das Kapitel «Unklarheiten und Streitpunkte» mit PDF, das Glossar und die Seite der Kernzahlen der Läufe.

EINGABEN UND QUELLEN
- BFS: Szenarien der Jahrgänge 2015 und 2020 (Bevölkerung nach Einzelalter, Ziffern, Erwerbsbevölkerung); ältere
  Szenarien haben keine Einzelalter, darum ist 2014 der früheste Start (V-1.5).
- BSV: die Ausgaben der Finanzperspektiven 2016, 2018, 2020 und 2022 und die zwei Fassungen von 2024 (Referenzwerte
  aus Block 2); EDI: der Bericht über die Administrativuntersuchung, nur mit Randziffern zitiert.
- Die Eingaben der Rückrechnung (Block 6): Ist-Bevölkerung, gesetzliche Werte, gemessene Teuerung und Reallöhne.

REGELN
- Die Vergangenheit prüft, sie eicht nicht (V-1.3): Kein Test ändert eine Formel, einen Parameter oder einen
  Kalibrierungsfaktor des Basisfalls. Zeigt ein Test einen Fehler der Mechanik, ist seine Behebung ein eigener
  Entscheid.
- Der Testplan validation/vergangenheit.yaml legt vor dem ersten Lauf Kennzahlen, Startjahre, Eingaben, Reihenfolge
  der Zerlegung und Schwellen fest und trägt das Datum seiner Festlegung (V-1.1). Das Urteil fällt der Lauf nach Plan;
  andere Läufe stehen daneben und ändern kein Urteil (V-3.12).
- Stichtag des Wissens ist das Datum der BSV-Fassung (V-3.2). Was später kam, darf nicht in den Lauf. Ein Test erhöht
  dazu jede Eingabe nach dem Startjahr um 1 Prozent und prüft, dass sich kein Fehler ändert.
- Jede Annahme der Läufe nennt set_by und ihren Entscheid. Zahlen, die kein Lauf rechnet, kommen aus einer
  Nebenrechnung mit Skript und Rechenweg (G-4.6).
- Verfehlte Schwellen stehen genauso offen da wie erreichte; keine Schwelle wird nach dem Lauf geändert (V-1.2).
- Alle Aussagen über Annahmen nennen Wert, wer ihn festgelegt hat, Entscheid, Alternativen mit Quelle und Wirkung
  (L-3.4).

ENTSCHEIDE, DIE GELTEN
V-1.1 bis V-1.5 (Prüfschwellen vorab, Folge einer Überschreitung, die Vergangenheit prüft und eicht nicht,
Kalibrierung, frühestes Startjahr), V-3.1 bis V-3.13 (Startjahre und Fassungen, Stichtag, Rechtsstände und Urteil des
EGMR, Bevölkerung und Erwerb, Minimalrente, Trends, Mehrwertsteuer, Strukturfaktor, Rendite, Lesart und Urteile der
Schwellen, Zerlegung des Fehlers), V-4.1 (Test zur Korrektur von 2024) und L-3.4 (Unklarheiten und Streitpunkte).

WAS ZU BAUEN IST
1. validation/vergangenheit.yaml (Testplan mit Begriffen, Rechtsständen, Eingaben, den Schwellen b1 bis b3 und Test
   c), validation/vergangenheit_tabellen.yaml (Tabellen der BFS-Jahrgänge),
   validation/vergangenheit_nebenrechnungen.yaml (Ergebnisse der Nebenrechnungen mit Rechenweg) und
   validation/reference/eingaben-pruefung-vergangenheit.md (jede amtliche Statistik, die Rückrechnung und Prognose
   lesen, mit Herausgeber, erstem Jahr, Brüchen und Fundstelle).
2. scripts/processed_vergangenheit.py schreibt sechs Tabellen nach data/processed/hindcast/: Bevölkerung der Szenarien
   2015 und 2020 sowie ihre Erwerbsquoten in Köpfen und in Vollzeitäquivalenten, Zelle für Zelle. Ausserdem
   scripts/vergangenheit_eingaben.py (schreibt parameters/scenarios/vergangenheit_2015.yaml bis
   vergangenheit_2023.yaml mit den Eingaben des damaligen Wissens), scripts/vergangenheit_nebenrechnungen.py und
   scripts/kernzahlen_entscheide.py (schreibt docs/entscheidungen/kernzahlen.md, mit --check).
3. src/ahv_model/hindcast.py: die Läufe nach Plan, die Urteile zu b1 bis b3, die Zerlegung des Fehlers (nacheinander
   Gesetz, Bevölkerung, Teuerung und Löhne durch die Eingaben der Rückrechnung ersetzen) und Test c mit den Prüfungen
   c1 (Mechanik am Code), c2 (Ergebnis) und c3 (Erkennbarkeit in der Rückrechnung). Befehl uv run ahv vergangenheit.
4. docs_hindcast.py: Tabellen, Grafik und Zahlen des Abschnitts «Prüfung an der Vergangenheit» im Kapitel
   «Validierung».
5. Kapitel «Unklarheiten und Streitpunkte»: Umgang mit Abweichungen vom BSV, Tabelle aller Annahmen, jeder Streitpunkt
   mit Alternativläufen, Anhang mit den Bezeichnern im Code und dem Verzeichnis der Entscheide (docs_decisions.py).
   Das Kapitel gibt es auch als PDF (uv run ahv pdf). Dazu das Glossar des Methodenberichts.
6. Schluss des Repos: CHANGELOG.md (Keep a Changelog; der Eintrag der Version 1.0 nennt den Datenstand und trennt
   Mechanik, Daten und Resultate), CITATION.cff, die Seiten «Qualitätssicherung» (jede Prüfung am Endstand mit ihrem
   Ergebnis, G-4.8) und «Grenzen und offene Punkte» unter docs/. Dazu drei Prüfwerkzeuge in scripts/: pruefe_links.py
   (jeder relative Verweis in den Markdown- und Quarto-Dateien führt ans Ziel, samt Anker), pruefe_spuren.py (sucht in
   jeder Textdatei Wörter und Muster aus einer Liste ausserhalb des Repos) und vergleich_zweier_staende.py (zwei
   Stände Datei für Datei und jedes Szenario bitgleich vergleichen, G-1.5).

PRÜFUNG UND ABSCHLUSS
- Tests: test_hindcast, test_hindcast_report (hält die Kennzahlen des Laufs nach Plan fest, damit eine Änderung der
  Mechanik kein Urteil still ändert), test_pension_index_levels, test_rules_across_modules, test_pdf; dazu
  test_kernzahlen (die Seite der Kernzahlen stimmt mit einem neuen Lauf überein), test_decision_catalog (Form jeder
  Entscheidseite: zehn Felder, Anker, Kürzel, Verweise), test_report_numbers_by_hand (Zahlen im Bericht, die kein
  Parameter steuert, gegen einen Lauf), test_benefits_docs und test_presentation (erzeugte Tabellen, Grafik und Zahlen
  des Berichts).
- uv run pytest, ruff, pyright, uv run ahv check und die Prüfungen --check der Skripte sind grün.
- uv run python scripts/pruefe_links.py meldet keinen Verweis, der ins Leere führt.
- Bericht am Schluss: Urteile je Schwelle mit Zahlen, Ergebnis von Test c, was die Zerlegung des Fehlers zeigt und was
  offen bleibt.
```

## Was dazukommt

Der Commit bringt 45 neue Dateien; `data/sources.yaml`, `docs/_quarto.yml`, `cli.py`, `docs_build.py`,
`pyproject.toml` und das Kapitel «Validierung» wachsen.

- **Code (`src/ahv_model/`):** `hindcast.py`, `docs_hindcast.py`, `docs_decisions.py`.
- **Prüfplan und Eingaben:** `validation/vergangenheit.yaml`, `validation/vergangenheit_tabellen.yaml`,
  `validation/vergangenheit_nebenrechnungen.yaml`, `validation/reference/eingaben-pruefung-vergangenheit.md` und fünf
  Parametersätze `parameters/scenarios/vergangenheit_2015.yaml` bis `vergangenheit_2023.yaml`.
- **Aufbereitete Daten:** sechs Tabellen in `data/processed/hindcast/` (Bevölkerung und Erwerbsquoten der Szenarien
  2015 und 2020).
- **Skripte:** `scripts/processed_vergangenheit.py`, `scripts/vergangenheit_eingaben.py`,
  `scripts/vergangenheit_nebenrechnungen.py`, `scripts/kernzahlen_entscheide.py` und die Prüfwerkzeuge
  `scripts/pruefe_links.py`, `scripts/pruefe_spuren.py`, `scripts/vergleich_zweier_staende.py`.
- **Tests:** zehn Dateien: `test_hindcast.py`, `test_hindcast_report.py`, `test_pdf.py`,
  `test_pension_index_levels.py`, `test_rules_across_modules.py`, `test_kernzahlen.py`, `test_decision_catalog.py`,
  `test_report_numbers_by_hand.py`, `test_benefits_docs.py` und `test_presentation.py`.
- **Abschluss des Repos:** `CHANGELOG.md`, `CITATION.cff` und die Seiten
  [Qualitätssicherung](../qualitaetssicherung.md) und [Grenzen und offene Punkte](../grenzen-und-offene-punkte.md).
- **Dokumentation:** Kapitel [Unklarheiten und Streitpunkte](../methodenbericht/unklarheiten.qmd),
  [Glossar](../methodenbericht/glossar.qmd), die Seite [Kernzahlen der Läufe](../entscheidungen/kernzahlen.md) und die
  Entscheide V-3 und V-4.
- **Entstehung:** diese Seite (`docs/entstehung/08-pruefung-an-der-vergangenheit.md`)

## Quellen

Die Prüfung nutzt die Referenzwerte von Block 2 (Finanzperspektiven 2016 bis 2022 und 2024, Betriebsrechnung,
Landesindex, Minimalrente) und die Parameter der Rückrechnung von Block 6. Neu kommen die Szenarien früherer Jahrgänge
hinzu; sie dienen nur dieser Prüfung, nicht dem Modell.

| Herausgeber | Quelle (ID) | Fundstelle | Wofür | Datei |
|---|---|---|---|---|
| BFS | `bfs_szenarien_2015_einzelalter`, `bfs_szenarien_2015_ziffern`, `bfs_szenarien_2015_erwerbsbevoelkerung` | PX-Würfel nach Einzelalter und Ziffern (Jahr 2015–2065) und Erwerbsbevölkerung (Jahr 2014–2065), Referenzszenario A-00-2015, publiziert am 22.06.2015 | Bevölkerung, Lebenserwartung bei Geburt und Erwerbsquoten des Wissens von 2015 und 2017 | Repo |
| BFS | `bfs_szenarien_2020_einzelalter`, `bfs_szenarien_2020_ziffern`, `bfs_szenarien_2020_erwerbsbevoelkerung` | dieselben Würfel für den Jahrgang 2020 (Jahr 2019–2070), Referenzszenario A-00-2020, publiziert am 28.05.2020 | Wissen von 2019, 2021 und 2023, Test c | Repo |
| BSV | `bsv_fp_2016`, `bsv_fp_2018`, `bsv_fp_2020`, `bsv_fp_2020_nominal`, `bsv_fp_2022`, `bsv_fp_2022_nominal` | Ausgaben, Einnahmen ohne Ertrag der Anlagen, Umlageergebnis und Kapital der Fassungen 2016, 2018, 2020 und 2022 (Stand Abrechnung 2015, 2017, 2019 und 2021); je Blatt und Zellbereich im Eintrag | Vergleichswerte des BSV mit demselben letzten Ist-Jahr | lokal |
| BSV, EDI | `bsv_fp_2024_vernehmlassung`, `bsv_fp_2024_korrektur` | Tabellen vom 22.5.2024 (Anhang des Erläuternden Berichts, PDF-Seiten 30 und 31) und vom 16.9.2024 (PDF-Seiten 2 und 3), zu Preisen von 2023 | Test c | lokal |
| EDI | `edi_untersuchung_finanzperspektiven_2025` | Randziffern 25–27, 140, 160–163, 166–168, 169 und 173, 171, 268 und 272 | belegt in Test c die zwei Formeln im Programm des BSV und ihre Wirkung | keine Datei |
| BSV | `bsv_hintergrund_finanzperspektiven_2024` | S. 3, Grafik 1 (Ausgaben, Projektion von 2013 gegen die realisierten Werte) und der Text darunter | Einordnung des Prognosefehlers, nur im Text | keine Datei |
| BFS | `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit`, `bfs_ahv_renten_alter` | Würfel der AHV-Statistik, Jahre ab 2001 | Trends der Neurenten und der Renten im Ausland mit Daten bis zum Startjahr (V-3.7) | Repo |

Der Bericht über die Administrativuntersuchung ist ohne Originaldatei im Verzeichnis geführt; das Kapitel
«Validierung» zitiert ihn nur mit Randziffern, und kein Parameter und kein Referenzwert stützt sich auf ihn.

### Wie gesucht wurde

- **Szenarien früherer Jahrgänge:** Der Katalog des BFS führt die Würfel der Szenarien ab 2015 und 2020 mit eigener
  Asset-Nummer; sie haben Einzelalter. Ältere Szenarien des BFS haben keine Einzelalter, darum liegt der früheste
  Start der Prognose mit dem damaligen Wissen bei 2014 ([Entscheid V-1.5 (Frühestes Startjahr der Prüfung an der
  Vergangenheit)](../entscheidungen/V-1-grundsaetze.md#v-1-5)).
- **Finanzperspektiven früherer Jahre:** Die Ausgaben 2016 bis 2022 stammen aus dem Archiv der Finanzperspektiven auf
  der Seite des BSV (`bsv.admin.ch/de/finanzen-ahv`). Die zwei Fassungen von 2024 liegen als Beilagen zu
  Medienmitteilungen auf `newsd.admin.ch`; der Eintrag nennt die Medienmitteilung mit Datum und Titel ([Entscheid
  Q-1.3 (Beilagen auf newsd.admin.ch)](../entscheidungen/Q-1-quellen.md#q-1-3)).
- **Statistiken, die eine Rechnung liest:** Die Tabelle `validation/reference/eingaben-pruefung-vergangenheit.md`
  führt für jede amtliche Statistik Herausgeber, erstes Jahr, Brüche und Fundstelle; daraus folgt das früheste
  Basisjahr.
- **Stichtag des Wissens:** Was am Datum einer Fassung veröffentlicht war, darf in den Lauf, was später kam, nicht
  ([Entscheid V-3.2 (Stichtag des Wissens)](../entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-2)).

## Entscheide

**V-1 Grundsätze**

- [Entscheid V-1.1 (Prüfschwellen vorab festgelegt)](../entscheidungen/V-1-grundsaetze.md#v-1-1)
- [Entscheid V-1.2 (Folge einer Überschreitung)](../entscheidungen/V-1-grundsaetze.md#v-1-2)
- [Entscheid V-1.3 (Die Vergangenheit prüft, sie eicht nicht)](../entscheidungen/V-1-grundsaetze.md#v-1-3)
- [Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](../entscheidungen/V-1-grundsaetze.md#v-1-4)
- [Entscheid V-1.5 (Frühestes Startjahr der Prüfung an der Vergangenheit)](../entscheidungen/V-1-grundsaetze.md#v-1-5)

**V-3 Prognose mit dem damaligen Wissen**

- [Entscheid V-3.1 (Startjahre und Fassungen des BSV)](../entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-1)
- [Entscheid V-3.2 (Stichtag des Wissens)](../entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-2)
- [Entscheid V-3.3 (Rechtsstände und Urteil des EGMR)](../entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-3)
- [Entscheid V-3.4 (Bevölkerung und Erwerb mit dem damaligen Wissen)](../entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-4)
- [Entscheid V-3.5 (Minimalrente nach den bekannten Verordnungen)](../entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-5)
- [Entscheid V-3.6 (Aus Verordnungen abgeleitete Regeln)](../entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-6)
- [Entscheid V-3.7 (Trends nur mit Daten bis zum Startjahr)](../entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-7)
- [Entscheid V-3.8 (Mehrwertsteuer in der Prognose)](../entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-8)
- [Entscheid V-3.9 (Strukturfaktor der Fassung)](../entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-9)
- [Entscheid V-3.10 (Rendite und Fonds in der Prognose)](../entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-10)
- [Entscheid V-3.11 (Lesart der Schwellen)](../entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-11)
- [Entscheid V-3.12 (Urteile zu den Schwellen b1 bis b3)](../entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12)
- [Entscheid V-3.13 (Zerlegung des Fehlers)](../entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-13)

**V-4 Die Korrektur von 2024**

- [Entscheid V-4.1 (Test zur Korrektur von 2024)](../entscheidungen/V-4-die-korrektur-von-2024.md#v-4-1)

Den Entscheid L-3.4 («Unklarheiten und Streitpunkte») setzt dieser Block mit dem gleichnamigen Kapitel um.

## Gebaut mit und geprüft mit

**Gebaut mit:** Claude Opus 5.5; die Angriffe auf die beiden Tests führten mehrere unabhängige Agenten mit Claude
Sonnet. Den Endstand hat Claude Opus 5.5 durchgesehen und überarbeitet (Code-Review, Docstrings, Texte).

**Geprüft mit:** Claude Sonnet 5.5 (mehrere unabhängige Prüfer, ein Skeptiker), dazu `/code-review` von Anthropic und
die automatischen Tests des Blocks (`test_hindcast.py`, `test_hindcast_report.py`, `test_pension_index_levels.py`,
`test_rules_across_modules.py`, `test_pdf.py`, `test_kernzahlen.py`, `test_decision_catalog.py`).

## Weiter lesen

- [Methodenbericht, Kapitel «Validierung», Abschnitt «Prüfung an der
  Vergangenheit»](../methodenbericht/validierung.qmd)
- [Methodenbericht, Kapitel «Unklarheiten und Streitpunkte»](../methodenbericht/unklarheiten.qmd)
- [Methodenbericht, Glossar](../methodenbericht/glossar.qmd)
- [Qualitätssicherung](../qualitaetssicherung.md) und [Grenzen und offene Punkte](../grenzen-und-offene-punkte.md)

# Block 5: Modul C Leistungen

## Ziel

Die Ausgaben der AHV für Renten und Leistungen rechnen: Altersrenten in der Schweiz und im Ausland, Hinterlassenen-,
Kinder- und Zusatzrenten, die 13. Altersrente, den Rentenzuschlag der Übergangsgeneration (AHV 21), die
Hilflosenentschädigung und die übrigen Ausgaben, Jahr für Jahr bis 2130. Gerechnet wird in Minimalrenten: Zahl der
Renten mal Durchschnittsrente, gemessen an der Minimalrente des Jahres. Die meisten Startwerte stammen aus der
AHV-Statistik vom Dezember 2025 und aus der Betriebsrechnung 2025; das Recht des Basisjahres steht in festen amtlichen
Parametern.

## Bauauftrag für diesen Block

```text
Baue Modul C «Leistungen» von OpenAHV in src/ahv_model/benefits/ (ein Teilmodul je Überthema) und src/ahv_model/
reference_age.py. Lies zuerst die Entscheide der Gruppe G, die Entscheide C-1 bis C-7, data/sources.yaml und die
Kapitel A und B des Methodenberichts. Modul A liefert die Bevölkerung, Modul B die Lohn- und Preisindizes.

ZIEL
Die Ausgaben der AHV 2025–2130 in drei Szenarien, in Minimalrenten gerechnet und in Franken ausgewiesen. Das Modul
gibt alle Zwischengrössen aus (G-3.5).

EINGABEN UND QUELLEN
- AHV-Statistik des BFS und des BSV: Zahl und Summe der Renten im Dezember nach Rententyp, Wohnsitzstaat und
  Geschlecht, nach Alter, Hilflosenentschädigung, Rentenhöhe und massgebendes Einkommen, Rentenskalen, Rententabellen.
- Betriebsrechnung der AHV 2025 (ordentliche Renten, Hilflosenentschädigungen, Ausgaben).
- Fedlex: AHVG und AHVV, die Verordnungen zur Rentenanpassung (2015 bis 2027), die Änderungserlasse zu AHV 21 und zur
  13. Altersrente.
- BSV: Methodenbeschrieb des Basismodells der Ausgaben, nur zum Vergleich der Bauweise.

REGELN
- Keine gesetzlichen oder empirischen Werte im Code. Das Recht des Basisjahres steht in amtlichen Parametern ohne
  Regler; die Regler des Referenzalters wirken erst ab 2026 (C-1.3).
- Höchstens ein Kalibrierungsfaktor je Modul, ein einziger Wert für alle Jahre und Szenarien, bestimmt am Basisjahr
  (V-1.4). Hinterlassenen-, Kinder- und Zusatzrenten bleiben an ihre Treiber gebunden, wie die Rückrechnung auch
  ausfällt; ihre Drift wird offen ausgewiesen (C-2.9).
- Trends rechnet das Modell als Ausgleichsgerade über alle Jahre, ausser die Methodik des BSV legt für dieselbe oder
  die nächstverwandte Grösse ausdrücklich etwas anderes fest (C-3.6).
- Was das Modell nicht abbildet (zum Beispiel keine Rentenformel je Person, keine Nationalität), steht als
  ausgewiesene Grenze im Kapitel C (C-3.2).
- Eine einzige Funktion rechnet das Referenzalter je Jahrgang; Demografie, Erwerb und Leistungen lesen dasselbe
  Ergebnis (C-1.1).
- Rechne jede Formel von ein oder zwei Hilfsagenten unabhängig nach (G-4.4), mit Quelle, Gleichung und Code, ohne dein
  Ergebnis. Routine gehört an Hilfsagenten mit Claude Sonnet.

ENTSCHEIDE, DIE GELTEN
C-1 (Referenzalter je Jahrgang, Bezugsquoten, Basisjahr beobachtet), C-2 (Treiber der Witwen-, Witwer-, Waisen-,
Kinder- und Zusatzrenten, Todesfälle, Drift), C-3 (Renten je Jahrgang in Minimalrenten, Verteilung auf Rentenskalen,
Gutschriften, Neurente bis 2040 und danach, Altersfaktor), C-4 (Rentenanpassung nach Mischindex), C-5 (Renten eines
Jahres, Kalibrierung, 13. Altersrente, Rentenzuschlag), C-6 (Renten im Ausland), C-7 (Hilflosenentschädigung, übrige
Ausgaben).

WAS ZU BAUEN IST
1. Parameter in parameters/base.yaml: Referenzalter und Übergang AHV 21 je Jahrgang, Minimalrente mit Rundung und
   Anpassungsregel, Rentenindex mit den Teilständen der letzten Verordnung, Startwerte der Renten und Rentensummen,
   Rentenskalen, Trends der Neurenten und der Renten im Ausland, Treiber der Hinterlassenen- und Kinderrenten,
   Parameter der 13. Altersrente und des Rentenzuschlags, Kalibrierungsfaktor der Renten, Tabellen der Renten nach
   Alter.
2. scripts/processed_leistungen.py schreibt die Tabellen der Altersrenten und Rentensummen nach Alter und der
   Hilflosenentschädigung nach data/processed/benefits/, Zelle für Zelle; scripts/processed_grenzgaenger.py die
   beobachteten Grenzgänger und Erwerbstätigen. Beide prüfen mit --check.
3. scripts/elastizitaet_neurente.py leitet aus der Rentenformel (Art. 34 AHVG) ab, wie stark die mittlere Altersrente
   auf das Einkommen reagiert (C-3.7).
4. Teilmodule in benefits/: start_values, pensioners (Bezugsquoten), pension_level, distribution (Rentenskalen),
   pension_adjustment (Mischindex), yearly_amounts, abroad, survivors, thirteenth, transition_supplement,
   other_expenditure, drivers und yearly_table (Spalten und Prüfung der Jahrestabelle).
5. Rentenanpassung: Bis 2027 gelten die Beträge der Verordnungen; danach passt das Modell auf den 1. Januar an, wenn
   die letzte Erhöhung mindestens zwei Jahre zurückliegt oder die Teuerung des Vorjahres über 4 Prozent lag. Der
   Rentenindex ist das Mittel aus Lohn- und Preisteilstand mit dem gesetzlichen Gewicht von je einem Halb, mit einem
   Jahr Verzögerung; die Minimalrente wird auf 5 Franken gerundet und sinkt nie.
6. Renten eines Jahres: zwölf Monatsrenten mal Bestand im Dezember mal ein fester Faktor (C-5.1, C-5.2). Die
   13. Altersrente ist ein Zwölftel der im Jahr bezogenen Altersrenten (Art. 34ter AHVG).
7. Kapitel C des Methodenberichts: Gleichungen mit Codestelle, Vereinfachungen, Grenzen bei Hinterlassenenrenten und
   Renten im Ausland, Abschnitt «Abgleich mit dem BSV» (Tabellen entstehen aus einem Lauf; Block 6). Glossar
   nachführen.

PRÜFUNG UND ABSCHLUSS
- Tests pro Formel mit handgerechneten Beispielen: tests/test_benefits_formulas.py, test_benefits_other.py,
  test_benefits_pensioners.py.
- Das Parameterschema nimmt an und weist ab, was es soll, und löst Werte je Szenario auf: tests/test_parameters.py,
  jetzt auch gegen die Parameterdatei mit allen Leistungsparametern.
- Prüfe die Treiber und das Recht am Wortlaut der Gesetze (Art. 34ter AHVG wörtlich im Kapitel C) und die Startwerte
  an den Zellen der Originaldateien.
- uv run pytest, ruff, pyright, uv run ahv check und --check der Skripte sind grün.
- Bericht am Schluss: was steht, was offen ist, was die Statistik nicht hergibt (zum Beispiel Voll- und Teilrenten
  nach Rentenskala als Zeitreihe) und wie das Modell ohne die Zahl rechnet.
```

## Was dazukommt

Der Commit bringt 35 neue Dateien; `data/sources.yaml`, `parameters/base.yaml` und weitere gemeinsame Dateien wachsen.

- **Code (`src/ahv_model/`):** `reference_age.py` und `benefits/` mit 13 Teilmodulen (`start_values.py`,
  `pensioners.py`, `pension_level.py`, `distribution.py`, `pension_adjustment.py`, `yearly_amounts.py`, `abroad.py`,
  `survivors.py`, `thirteenth.py`, `transition_supplement.py`, `other_expenditure.py`, `drivers.py`,
  `yearly_table.py`) und `__init__.py`.
- **Parameter:** 88 neue Parameter in `parameters/base.yaml` (65 amtliche, 22 Annahmen, 1 Kalibrierung).
- **Aufbereitete Daten:** fünf Tabellen in `data/processed/benefits/` (`old_age_pensions_switzerland.csv`,
  `old_age_pension_sums_switzerland.csv`, `helplessness_allowance_sums.csv`, `cross_border_commuters_observed.csv`,
  `employed_persons_observed.csv`).
- **Skripte:** `scripts/processed_leistungen.py`, `scripts/elastizitaet_neurente.py`.
- **Tests:** `tests/test_benefits_formulas.py`, `tests/test_benefits_other.py`, `tests/test_benefits_pensioners.py`
  und `tests/test_parameters.py` (Schema der Parameter).
- **Dokumentation:** Kapitel [C Leistungen](../methodenbericht/c-leistungen.qmd) und die Entscheide C-1 bis C-7.
- **Entstehung:** diese Seite (`docs/entstehung/05-leistungen.md`)

## Quellen

| Herausgeber | Quelle (ID) | Fundstelle | Wofür | Datei |
|---|---|---|---|---|
| Fedlex | `ahvg_2026` | Art. 21 (Referenzalter), Art. 33ter (Anpassung), Art. 34 (Mindest- und Höchstrente), Art. 34bis (Rentenzuschlag), Art. 34ter (13. Altersrente), Übergangsbestimmungen AHV 21 | Recht des Basisjahres | Repo |
| Fedlex | `as_2023_92`, `as_2025_704` | AHV 21: Art. 21 Abs. 1 und Art. 34bis (S. 2–4), Referenzalter der Frauen nach Jahrgang (S. 8); 13. Altersrente: Art. 34ter Abs. 1 bis 3 (S. 1), in Kraft ab 1.1.2026 | Referenzalter, Rentenzuschlag, 13. Altersrente | Repo |
| Fedlex | `ahvv_2026` | Art. 51bis und 51ter (Basis des Rentenindexes), Art. 52 (Rentenskalen), Art. 53quater (Rentenzuschlag) | Rentenindex, Zuschlag | Repo |
| Fedlex | `rentenanpassung_2015`, `_2019`, `_2020`, `_2021`, `_2023`, `_2025`, `_2027` | je Art. 3 (Mindestbetrag der vollen Altersrente) und Art. 4 (Rentenindex); 2027: Verordnung vom 2.10.2026, Minimalrente 1280 Franken | Minimalrente und Teilstände des Rentenindexes | Repo |
| BFS | `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` | PX-Würfel «Renten im Dezember nach Rententyp, Wohnsitzstaat und Staatsangehörigkeit»: Zahl, Summe und Mittelwert der Renten im Dezember nach Rententyp, Wohnsitzstaat, Staatsangehörigkeit, Geschlecht, 2001–2025 | Startwerte der Renten, Ausland | Repo |
| BFS | `bfs_ahv_renten_alter` | PX-Würfel «Renten in der Schweiz im Dezember nach Alter»: Renten in der Schweiz im Dezember nach Staatsangehörigkeit, Geschlecht und Alter (65 bis 99, 100 und älter), 2001–2025 | Bezugsquoten, Rentenhöhe | Repo |
| BFS | `bfs_ahv_hilflosenentschaedigung_alter` | PX-Würfel «Hilflosenentschädigungen im Dezember»: Hilflosenentschädigungen im Dezember nach Hilflosigkeitsgrad, Geschlecht und Altersklasse | Hilflosenentschädigung (C-7.1) | Repo |
| BFS | `bfs_ahv_t08_1_rentenhoehe_maenner`, `_t08_2_…_frauen`, `_t08_3_…_ehepaare` | Ein Blatt je Jahr (Dezember 2009–2025): Anzahl nach Rentenhöhe und Zivilstand | Rentenhöhe (C-3) | lokal |
| BFS | `bfs_ahv_t09_2_einkommen_frauen`, `_t09_3_einkommen_paare` | Ein Blatt je Jahr (Dezember 2009–2025): Anzahl nach massgebendem Einkommen | mittlerer Grundzuschlag (C-5.6) | lokal |
| BFS | `bfs_lohnindex_t39`, `bfs_ets_erwerbstaetige_aufenthaltsstatus` | Tabelle T 39; Blatt «Jahreswerte» (Grenzgänger 1991–2025) | Lohnindex, Grenzgänger im Ausland | Repo |
| BSV | `bsv_svs_2026_ahv_finanzen` | Blatt «AHV_AVS_2.2», Zelle CD26 (ordentliche Renten 2025), CD29 (Hilflosenentschädigungen 2025) | Startwerte der Ausgaben | lokal |
| BSV | `bsv_svs_2026_ahv_renten_entwicklung` | Blatt «AHV_AVS_5.1», Minimum und Maximum der Altersrente 1948–2026 | Minimalrente 2011–2014 | lokal |
| BSV | `bsv_altersrenten_uebersicht_2024` | S. 5, Tabelle T3: Rentenbeziehende nach Rentenskala (1–15, 16–30, 31–43, 44), Wohnort, Dezember 2022 | Verteilung auf Rentenskalen (C-3.3) | lokal |
| BSV | `bsv_ahv_statistik_2025`, `bsv_rententabellen_2025`, `bsv_rententabellen_2027`, `bsv_vollrenten_skala_44_2025`, `bsv_vollrenten_skala_44_2027` | AHV-Statistik 2025 (Renten im Dezember 2025); Rententabellen: Skala 44 und Teilrenten (Skalen 43 bis 1) | Startwerte, Rentenskalen | lokal |
| BSV | `bsv_basismodell_2025_methodenbeschrieb` | 29 Seiten: Einleitung, Basismodell, Ausgaben-Szenarien, Anhang Witwerrenten | Vergleich der Bauweise, Trends nach Methodik des BSV | lokal |

### Wie gesucht wurde

- **AHV-Statistik:** Die Würfel und Tabellen des BSV zur AHV liegen im Katalog des BFS. Das BFS gibt die
  Nutzungsbedingung je Datei an; die Tabellen T 8, T 9 und T 16 tragen gar keine Angabe und bleiben darum lokal. Die
  Würfel (Renten nach Rententyp, Wohnsitzstaat und Alter) liegen im Repo.
- **Rentenskalen:** Eine Zeitreihe der Voll- und Teilrenten nach Rentenskala fand sich nicht. Es gibt eine einzige
  amtliche Auszählung vom Dezember 2022 (`bsv_altersrenten_uebersicht_2024`); das Modell verteilt die Altersrenten mit
  ihren Anteilen auf vier Klassen und weist die Verteilung ohne Wirkung auf die Ausgaben aus ([Entscheid C-3.3
  (Verteilung der Altersrenten auf Rentenskalen)](../entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-3)).
- **Recht:** Gesetze und Verordnungen sind bei Fedlex als PDF geholt, je Fassung mit eigenem Pfad; bei Erlassen ist
  die Amtliche Sammlung massgebend. Erfasst sind die Verordnung zur Rentenanpassung jedes Jahres, in dem sich ein Wert
  änderte (2015, 2019, 2020, 2021, 2023, 2025 und 2027), und die Änderungserlasse zu AHV 21 und zur 13. Altersrente.
  Den Wortlaut von Art. 34ter AHVG zitiert das Kapitel C aus dem Bundesgesetz vom 21. März 2025.
- **Bauweise des BSV:** Der Methodenbeschrieb und der Code des Basismodells der Ausgaben sind öffentlich. Der Code
  gehört zu den Finanzperspektiven 2025 und rechnet nur die Ausgaben; kein Parameter stützt sich auf ihn. Der
  Beschrieb dient dem Vergleich der Bauweise und der Trends. Warum das Modell den Code nicht übernimmt, steht in
  [Entscheid G-3.7 (Eigener Rechenweg statt Code des BSV)](../entscheidungen/G-3-technik-und-aufbau.md#g-3-7).

## Entscheide

**C-1 Rentenalter und Rentenbezug**

- [Entscheid C-1.1 (Referenzalter je Jahrgang, einmal für alle Module)](../entscheidungen/C-1-rentenalter-und-rentenbezug.md#c-1-1)
- [Entscheid C-1.2 (Bezugsquoten nach Alter)](../entscheidungen/C-1-rentenalter-und-rentenbezug.md#c-1-2)
- [Entscheid C-1.3 (Basisjahr beobachtet, Regler ab 2026)](../entscheidungen/C-1-rentenalter-und-rentenbezug.md#c-1-3)

**C-2 Hinterlassenen- und Kinderrenten**

- [Entscheid C-2.1 (Treiber der Witwenrenten)](../entscheidungen/C-2-hinterlassenen-und-kinderrenten.md#c-2-1)
- [Entscheid C-2.2 (Treiber der Witwerrenten)](../entscheidungen/C-2-hinterlassenen-und-kinderrenten.md#c-2-2)
- [Entscheid C-2.3 (Witwerrenten nach dem Urteil des EGMR)](../entscheidungen/C-2-hinterlassenen-und-kinderrenten.md#c-2-3)
- [Entscheid C-2.4 (Hinterlassenenrenten im Ausland)](../entscheidungen/C-2-hinterlassenen-und-kinderrenten.md#c-2-4)
- [Entscheid C-2.5 (Treiber der Waisenrenten)](../entscheidungen/C-2-hinterlassenen-und-kinderrenten.md#c-2-5)
- [Entscheid C-2.6 (Treiber der Kinderrenten)](../entscheidungen/C-2-hinterlassenen-und-kinderrenten.md#c-2-6)
- [Entscheid C-2.7 (Zusatzrenten für Ehepartner)](../entscheidungen/C-2-hinterlassenen-und-kinderrenten.md#c-2-7)
- [Entscheid C-2.8 (Todesfälle im Treiber)](../entscheidungen/C-2-hinterlassenen-und-kinderrenten.md#c-2-8)
- [Entscheid C-2.9 (Drift der Hinterlassenen- und Kinderrenten)](../entscheidungen/C-2-hinterlassenen-und-kinderrenten.md#c-2-9)

**C-3 Höhe der Altersrenten**

- [Entscheid C-3.1 (Renten je Jahrgang in Minimalrenten)](../entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-1)
- [Entscheid C-3.2 (Ohne Rentenformel je Person)](../entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-2)
- [Entscheid C-3.3 (Verteilung der Altersrenten auf Rentenskalen)](../entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-3)
- [Entscheid C-3.4 (Erziehungs- und Betreuungsgutschriften)](../entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-4)
- [Entscheid C-3.5 (Neurente bis 2040)](../entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-5)
- [Entscheid C-3.6 (Wie Trends gerechnet werden)](../entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-6)
- [Entscheid C-3.7 (Neurente nach 2040 und Strukturfaktor)](../entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-7)
- [Entscheid C-3.8 (Altersfaktor des Bestands)](../entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-8)

**C-4 Rentenanpassung**

- [Entscheid C-4.1 (Zeitpunkt und Auslöser der Anpassung)](../entscheidungen/C-4-rentenanpassung.md#c-4-1)
- [Entscheid C-4.2 (Rentenindex)](../entscheidungen/C-4-rentenanpassung.md#c-4-2)
- [Entscheid C-4.3 (Stand des Mischindexes seit der letzten Verordnung)](../entscheidungen/C-4-rentenanpassung.md#c-4-3)
- [Entscheid C-4.4 (Verzögerung des Rentenindexes)](../entscheidungen/C-4-rentenanpassung.md#c-4-4)
- [Entscheid C-4.5 (Rundung der Minimalrente)](../entscheidungen/C-4-rentenanpassung.md#c-4-5)

**C-5 Rentensumme, 13. Altersrente und Rentenzuschlag**

- [Entscheid C-5.1 (Renten eines Jahres aus den Beständen im Dezember)](../entscheidungen/C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-1)
- [Entscheid C-5.2 (Kalibrierungsfaktor der Renten)](../entscheidungen/C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-2)
- [Entscheid C-5.3 (13. Altersrente)](../entscheidungen/C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-3)
- [Entscheid C-5.4 (Anspruch auf den Rentenzuschlag: Vorbezug und Jahrgänge)](../entscheidungen/C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-4)
- [Entscheid C-5.5 (Rentenzuschlag: Bemessung und Anpassung)](../entscheidungen/C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-5)
- [Entscheid C-5.6 (Mittlerer Grundzuschlag)](../entscheidungen/C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-6)
- [Entscheid C-5.7 (Kürzung des Rentenzuschlags bei unvollständiger Beitragsdauer)](../entscheidungen/C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-7)

**C-6 Renten im Ausland**

- [Entscheid C-6.1 (Verhältnis zu den Renten in der Schweiz)](../entscheidungen/C-6-renten-im-ausland.md#c-6-1)
- [Entscheid C-6.2 (Zuschlag für Grenzgänger ab 2041)](../entscheidungen/C-6-renten-im-ausland.md#c-6-2)
- [Entscheid C-6.3 (Abstand zwischen Grenzarbeit und Rente)](../entscheidungen/C-6-renten-im-ausland.md#c-6-3)
- [Entscheid C-6.4 (Reihe der Grenzgänger ab 1991)](../entscheidungen/C-6-renten-im-ausland.md#c-6-4)

**C-7 Hilflosenentschädigung und übrige Ausgaben**

- [Entscheid C-7.1 (Hilflosenentschädigung)](../entscheidungen/C-7-hilflosenentschaedigung-und-uebrige-ausgaben.md#c-7-1)
- [Entscheid C-7.2 (Übrige Ausgaben)](../entscheidungen/C-7-hilflosenentschaedigung-und-uebrige-ausgaben.md#c-7-2)

## Gebaut mit und geprüft mit

**Gebaut mit:** Claude Fable 5.2 (Teile mit Claude Opus 5.5 und Claude Sonnet); Formeln von unabhängigen Hilfsagenten
gegengeprüft. Den Endstand hat Claude Opus 5.5 durchgesehen und überarbeitet (Code-Review, Docstrings, Texte).

**Geprüft mit:** Claude Sonnet 5.5 (mehrere unabhängige Prüfer, ein Skeptiker) und zusätzlich Claude Opus 5.5, dazu
`/code-review` von Anthropic und die automatischen Tests des Blocks (`test_benefits_formulas.py`,
`test_benefits_other.py`, `test_benefits_pensioners.py`, `test_parameters.py`).

## Weiter lesen

- [Methodenbericht, Kapitel C «Leistungen»](../methodenbericht/c-leistungen.qmd)
- [Methodenbericht, Kapitel «Datenquellen»](../methodenbericht/datenquellen.qmd)

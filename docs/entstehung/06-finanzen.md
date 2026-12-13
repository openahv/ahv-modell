# Block 6: Modul D Finanzen, Abgleich mit dem BSV, Rückrechnung

## Ziel

Die Einnahmen, das Umlageergebnis, das Anlageergebnis und den Fonds der AHV rechnen und die vier Module A bis D im
einzigen Rechenkern `run()` verbinden. Dann das Modell an den amtlichen Zahlen messen: mit den Prüfschwellen, die vor
dem Vergleich feststanden, an den Finanzperspektiven des BSV bis 2040 und mit einer Rückrechnung der Jahre 2015 bis
2025, für die es Ist-Werte gibt. Der Abgleich mit dem BSV ist nicht erfüllt; das Modell wird mit offen ausgewiesener
Abweichung verwendet ([Entscheid D-4.6 (Abnahme mit ausgewiesener
Abweichung)](../entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-6)).

## Bauauftrag für diesen Block

```text
Baue Modul D «Finanzierung und Fonds» von OpenAHV, verbinde die Module A bis D in run() und gleiche das Modell mit dem
BSV und mit den Ist-Werten ab. Lies zuerst die Entscheide der Gruppe G, die Entscheide D-1 bis D-4, V-1 und V-2,
data/sources.yaml, validation/reference/README.md und die Kapitel A bis C des Methodenberichts.

ZIEL
1. Modul D in src/ahv_model/finance/: Einnahmen (Beiträge aus Modul B, Bundesbeitrag, Mehrwertsteuer,
   Spielbankenabgabe, übrige Einnahmen), Umlageergebnis, Anlageergebnis, Fonds, Schuld der IV, sechs Kennzahlen.
2. Der Rechenkern run(parameters, start) -> Results in src/ahv_model/model.py: lädt die Parameter, rechnet die Module
   A bis D, prüft die Buchhaltung und gibt alle Zwischengrössen aus. load_inputs() lädt Basis, Tief, Hoch oder eine
   Szenariodatei. Alles andere ruft nur diese Funktion auf (G-3.1).
3. Abgleich mit den Finanzperspektiven des BSV 2026–2040 und Rückrechnung 2015–2025 mit Ist-Eingaben.

EINGABEN UND QUELLEN
- Referenzwerte aus Block 2 (validation/reference/): Finanzperspektiven des BSV, Betriebsrechnung 2015–2025.
- Fedlex: BV, AHVG, die Erlasse zur Anhebung der Mehrwertsteuer, das Mehrwertsteuergesetz.
- BSV: Lesehilfe und exogene Annahmen (Bundesbeitrag, reale Rendite, Mehrwertsteuer), Sozialversicherungsstatistik
  (Mehrwertsteuer, Spielbankenabgabe, Kapital, Schuld der IV). compenswiss: Geschäftsbericht (Bilanz der AHV).
- Vergleichswerte zur realen Rendite (Langfristperspektiven der EFV, Ageing Report der Europäischen Kommission), nur
  als Empfindlichkeit, nie als amtlicher Wert (Q-1.8).

REGELN
- Kein Wert im Code. Das Modul D hat keinen Kalibrierungsfaktor: Bundesbeitrag, Mehrwertsteuer, übrige Einnahmen und
  Fonds starten mit ihrem gebuchten Wert 2025.
- Prüfschwellen stehen in validation/tolerances.yaml, bevor verglichen wird, mit ihrem Entscheid; sie ändern sich nur
  durch einen neuen Entscheid, nie nach einem Ergebnis (V-1.1). Eine Überschreitung löst eine Untersuchung und eine
  Überleitung aus, keinen Abbruch; jede Abweichung wird veröffentlicht, auch eine innerhalb der Schwelle (V-1.2).
- Die Vergangenheit prüft, sie eicht nicht: Keine Formel, kein Parameter und kein Faktor wird nach einem Vergleich
  gewählt (V-1.3). Je Modul höchstens ein fester Kalibrierungsfaktor (V-1.4).
- Der Basisfall rechnet mit den veröffentlichten Annahmen des BSV, ohne Faktor auf dessen Verlauf (D-4.3).
- Jede Auswertung mit Werten nach 2040 trägt den festen Hinweis, dass der Abgleich mit dem BSV nicht erfüllt ist
  (D-4.7).
- Ultracode (G-4.4): Mehrere unabhängige Agenten versuchen, die Regeln, den Abgleich und die Befunde zu widerlegen.
  Routine und Gegenprüfung der Formeln gehören an Hilfsagenten mit Claude Sonnet.

ENTSCHEIDE, DIE GELTEN
D-1 (Bundesbeitrag, Mehrwertsteuer bis 2040, im ersten Jahr einer Änderung, nach 2035 und nach 2040, übrige
Einnahmen), D-2 (Fonds und Schuld der IV, Anlageergebnis, reale Rendite nach 2040, negativer Fonds), D-3 (Kennzahlen),
D-4 (Prüfschwellen, Startbestand, Basisfall, Überleitung, BSV-Nachbau, Abnahme, Hinweis nach 2040) und V-2
(Rückrechnung 2015 bis 2025).

WAS ZU BAUEN IST
1. Parameter in parameters/base.yaml: Bundesbeitrag, Punkte der Mehrwertsteuer und ihr Anteil, Ertrag 2025, Verlauf
   nach 2040, Spielbankenabgabe und übrige Einnahmen, Fonds und Schuld der IV Ende 2025, reale Rendite.
2. finance/: revenue.py (Einnahmen), fund.py (Anlageergebnis, Schuld der IV, Fortschreibung des Fonds, Prüfung der
   Buchhaltung), indicators.py (Kennzahlen), drivers.py (Zerlegung des Umlageergebnisses), __init__.py.
3. model.py mit run() und load_inputs(). Die Prüfung check_accounts verlangt: Veränderung des Fonds gleich
   Einnahmeposten minus Ausgabeposten plus Anlageergebnis, aus unabhängigen Summen.
4. validation.py und finance_comparison.py: Vergleich mit den Prüfschwellen, Überleitung der Lücke des Fonds je Jahr
   mit Restzeile (D-4.4). bsv_reconstruction.py: BSV-Nachbau mit allen 729 Kombinationen aus sechs veröffentlichten
   Annahmen, je um minus 0,05, 0 oder plus 0,05 Prozentpunkte verschoben (D-4.5);
   parameters/scenarios/bsv_nachbau.yaml.
5. back_calculation.py: Rückrechnung mit demselben Kern und denselben Faktoren, Basisjahr 2015, mit der
   Ist-Bevölkerung jedes Jahres und den gesetzlichen Werten der Jahre (V-2.1); rollierend mit den Basisjahren 2017,
   2019, 2021 und 2023 (V-2.5); die Parametersätze rueckrechnung_2015 bis rueckrechnung_2023 und
   scripts/processed_rueckrechnung.py, das ihre Startwerte erneut aus den Originaldateien liest und vergleicht. Das
   Modell ohne Kalibrierungsfaktoren steht daneben.
6. Zwölf Alternativen der Ausgaben als Parametersätze ausgaben_01 bis ausgaben_12 (Rentenindex ohne Verzögerung,
   Minimalrente ohne Rundung, Trends der Neurenten und der Renten im Ausland, mittlerer Grundzuschlag), je mit ihrem
   Entscheid, und scripts/abstand_grenzgaenger.py (C-6.3).
7. scripts/key_results.py und scripts/vergleich_mit_main.py: Schlüsselgrössen eines Stands und bitgleicher Vergleich
   aller Szenarien mit einem anderen Stand des Codes (G-4.5).
8. Kapitel D und Kapitel «Validierung» (Prüfstufen, Toleranzen, Referenzwerte, Abgleich mit dem BSV, Rückrechnung,
   Kalibrierungsfaktoren) des Methodenberichts. Jede Zahl im Text kommt aus einem Lauf (G-4.6).

PRÜFUNG UND ABSCHLUSS
- Tests: test_bsv_reconstruction, test_bsv_note, test_back_calculation, test_back_calculation_data,
  test_processed_rueckrechnung, test_drift, test_validation, test_labour_model, test_benefits_model,
  test_reference_age, test_paths (feste Orte des Repos) und test_base_parameters (Jahrespfade der Parameter gegen die
  Würfel des BFS, für alle drei Szenarien und jedes Jahr 2025–2055).
- Ein Wert, der nicht im Katalog steht oder keine Quelle hat, bricht uv run ahv check ab.
- uv run pytest, ruff, pyright, uv run ahv check sind grün; uv run ahv run rechnet Basis, Tief und Hoch.
- Bericht am Schluss: Abgleichstabelle mit allen Abweichungen, Überleitung, Stand der drei Bedingungen des Abgleichs
  mit dem BSV und was die Gegenprüfung gefunden hat.
```

## Was dazukommt

Der Commit bringt 52 neue Dateien; `data/sources.yaml`, `parameters/base.yaml`, `cli.py` und weitere gemeinsame
Dateien wachsen.

- **Rechenkern:** `src/ahv_model/model.py` (`run()`, `load_inputs()`).
- **Modul D:** `src/ahv_model/finance/` mit `revenue.py`, `fund.py`, `indicators.py`, `drivers.py`, `__init__.py`.
- **Abgleich und Rückrechnung:** `validation.py`, `finance_comparison.py`, `bsv_reconstruction.py`,
  `back_calculation.py`; Prüfschwellen in `validation/tolerances.yaml`.
- **Parameter:** 20 neue Parameter in `parameters/base.yaml` (11 amtliche, 9 Annahmen).
- **Parametersätze:** 18 Dateien in `parameters/scenarios/`: `bsv_nachbau.yaml`, `rueckrechnung_2015.yaml` bis
  `rueckrechnung_2023.yaml` (fünf) und `ausgaben_01_…` bis `ausgaben_12_…`.
- **Skripte:** `scripts/processed_rueckrechnung.py`, `scripts/abstand_grenzgaenger.py`, `scripts/key_results.py`,
  `scripts/vergleich_mit_main.py`.
- **Tests:** zwölf Dateien, darunter `test_bsv_reconstruction.py`, `test_back_calculation.py`, `test_validation.py`,
  `test_drift.py`, `test_labour_model.py`, `test_benefits_model.py`, `test_base_parameters.py` und `test_paths.py`.
- **Dokumentation:** Kapitel [D Finanzierung und Fonds](../methodenbericht/d-finanzen.qmd) und
  [Validierung](../methodenbericht/validierung.qmd); die Entscheide D-1 bis D-4.
- **Entstehung:** diese Seite (`docs/entstehung/06-finanzen.md`)

## Quellen

| Herausgeber | Quelle (ID) | Fundstelle | Wofür | Datei |
|---|---|---|---|---|
| BSV | `bsv_fp_2026_geltende_ordnung` | Blatt «Referenzszenario», Zellen G13 bis G27 (Mehrwertsteuer 2026–2040) | Abgleich, Wachstum der Mehrwertsteuer | lokal |
| BSV | `bsv_fp_2026_exogene_annahmen` | S. 1, Zeile «MWST-Entwicklung (sportevent-bereinigt) real», Spalten 2026–2040 je Szenario | reales Wachstum der Mehrwertsteuer (D-1.2) | lokal |
| BSV | `bsv_fp_2026_lesehilfe` | S. 4, Kommentar 7 (Bundesbeitrag ab 2020: 20,2 Prozent) und Kommentar 11 (erwartete reale Rendite 2 Prozent) | Bundesbeitrag, Rendite | lokal |
| BSV | `bsv_svs_2026_ahv_finanzen` | Blatt «AHV_AVS_2.2», Zelle CD11 (Mehrwertsteuer 2025), CD12 (Spielbankenabgabe 2025), CD51 (Kapital 2025) | Startwerte 2025 | lokal |
| BSV | `bsv_svs_2026_iv_finanzen` | Blatt «IV_AI_2.2», Zeile 69 «IV-Schulden bei AHV» | Schuld der IV (D-2.2) | lokal |
| BSV | `bsv_hintergrund_mwst_2026` | S. 2 (Demografieprozent 1999, davon 83 Prozent an die AHV; ab 2020 ganz) und S. 3 (1,4 Punkte der Mehrwertsteuer an die AHV) | Punkte der AHV (D-1.2) | lokal |
| BFS | `bfs_ahv_finanzen` | Blatt «2020-2025», Zelle G29 (Kapital 2025) | Fonds Ende 2025 | Repo |
| compenswiss | `compenswiss_geschaeftsbericht_2025` | S. 70 Bilanz der AHV, Zeile «Darlehen gegenüber IV»; S. 72–73 Erfolgsrechnung; S. 28 und 62–64 neue Rechnungslegung | Schuld der IV, Rechnungslegung | lokal |
| compenswiss | `compenswiss_geschaeftsbericht_2023`, `compenswiss_geschaeftsbericht_2024` | 2023: S. 43 und 47 (Spielbankenabgabe, einmaliger Betrag); 2024: S. 43–45 Bilanz und Erfolgsrechnung der AHV nach alter Rechnungslegung | Rückrechnung | lokal |
| Fedlex | `ahvg_2015`, `as_2019_2395`, `bbl_2019_6305`, `ahvg_2024`, `ahvg_2026` | Art. 103 (Bundesbeitrag: 19,55 Prozent bis 2019, 20,2 Prozent ab 2020, im Wortlaut ab 1.1.2024); Botschaft BBl 2019 S. 6313 und 6394 | Bundesbeitrag (D-1.1) | Repo |
| Fedlex | `bv_2024` | Art. 130 Abs. 3ter (0,4 Prozentpunkte seit 1.1.2024), Art. 196 Ziff. 14 Abs. 1 (Befristung bis Ende 2035) | Mehrwertsteuer (D-1.2, D-1.4) | Repo |
| Fedlex | `mwst_anhebung_ahv_1999`, `mwst_anhebung_ahv_2020`, `bbl_2024_2747` | Art. 1 Bst. a und Art. 2 (Demografieprozent und seine Verwendung); Botschaft S. 23 (1,4 Punkte an die AHV) | Punkte der AHV | Repo |
| Fedlex | `mwstg_2025` | Art. 35 Abs. 1 (Abrechnung vierteljährlich), Art. 86 Abs. 1 (Zahlung innert 60 Tagen) | drei Viertel im ersten Jahr (D-1.3) | Repo |
| BFS | `bfs_bip_lange_serie` | Blatt «BIP, lange Serie», Spalte B: Bruttoinlandprodukt zu laufenden Preisen, 1948–2025 | Treiber der Mehrwertsteuer in der Rückrechnung | Repo |
| BFS | `bfs_lebenserwartung` | eine Zeile je Jahr (2015 = Zeile 13, 2025 = Zeile 23): Lebenserwartung bei Geburt und mit 65 | Ist-Eingabe der Rückrechnung | Repo |
| EFV | `efv_langfristperspektiven_2024` | S. 21, Tabelle 2 (Annahmen des Basisszenarios: Realzins, Teuerung); S. 28 (Sensitivitäten) | Vergleich zur realen Rendite (D-2.4) | lokal |
| Europäische Kommission | `ec_ageing_report_2024_assumptions` | S. 73, Tabelle I.4.1 (Zins); S. 74, Tabelle I.4.2 | Vergleich zur realen Rendite (D-2.4) | keine Datei |

Die Referenzwerte, mit denen das Modell verglichen wird, stehen mit Quelle und Fundstelle in `validation/reference/`
(Block 2). Die Startwerte der Rückrechnung lesen die Skripte aus den Originaldateien der Betriebsrechnung, der
AHV-Statistik und der Erwerbstätigenstatistik.

### Wie gesucht wurde

- **Mehrwertsteuer:** Eine amtliche Zahl für den Ertrag eines Mehrwertsteuer-Prozents liegt nicht vor. Das Modell
  teilt den Ertrag 2025 laut Betriebsrechnung durch die Punkte, die der AHV zufallen, und leitet die Punkte aus dem
  Gesetz ab (Bundesverfassung, Erlasse zur Anhebung der Sätze, Hintergrunddokument des BSV zur Abstimmung vom 29.
  November 2026).
- **Rechnungslegung:** Seit dem 1.1.2025 gilt für die AHV eine neue Rechnungslegung. Für 2024 liegen darum beide
  Fassungen vor: in den Detailtabellen des BSV (zwei Spalten für 2024) und in den Geschäftsberichten von compenswiss
  2024 und 2025. Die Rückrechnung vergleicht jedes Jahr mit der Rechnungslegung, in der es gebucht ist.
- **Schuld der IV:** Die Bilanz der AHV bei compenswiss weist das Darlehen an die IV aus; die Tabelle der IV beim BSV
  zeigt die unveränderte Schuld 2017 bis 2025.
- **Rendite nach 2040:** Es gibt keine amtliche Bandbreite. Vergleichswerte der Langfristperspektiven der EFV und des
  Ageing Reports der Europäischen Kommission dienen nur als Empfindlichkeit von plus und minus einem Prozentpunkt.

## Entscheide

**D-1 Einnahmen**

- [Entscheid D-1.1 (Bundesbeitrag)](../entscheidungen/D-1-einnahmen.md#d-1-1)
- [Entscheid D-1.2 (Mehrwertsteuer bis 2040)](../entscheidungen/D-1-einnahmen.md#d-1-2)
- [Entscheid D-1.3 (Mehrwertsteuer im ersten Jahr einer Änderung)](../entscheidungen/D-1-einnahmen.md#d-1-3)
- [Entscheid D-1.4 (Mehrwertsteuer nach 2035)](../entscheidungen/D-1-einnahmen.md#d-1-4)
- [Entscheid D-1.5 (Mehrwertsteuer nach 2040)](../entscheidungen/D-1-einnahmen.md#d-1-5)
- [Entscheid D-1.6 (Übrige Einnahmen)](../entscheidungen/D-1-einnahmen.md#d-1-6)

**D-2 Fonds und Anlageergebnis**

- [Entscheid D-2.1 (Fonds und Schuld der IV)](../entscheidungen/D-2-fonds-und-anlageergebnis.md#d-2-1)
- [Entscheid D-2.2 (Schuld der IV)](../entscheidungen/D-2-fonds-und-anlageergebnis.md#d-2-2)
- [Entscheid D-2.3 (Anlageergebnis)](../entscheidungen/D-2-fonds-und-anlageergebnis.md#d-2-3)
- [Entscheid D-2.4 (Reale Rendite nach 2040)](../entscheidungen/D-2-fonds-und-anlageergebnis.md#d-2-4)
- [Entscheid D-2.5 (Negativer Fonds)](../entscheidungen/D-2-fonds-und-anlageergebnis.md#d-2-5)

**D-3 Kennzahlen**

- [Entscheid D-3.1 (Kennzahlen)](../entscheidungen/D-3-kennzahlen.md#d-3-1)

**D-4 Abgleich mit dem BSV**

- [Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](../entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-1)
- [Entscheid D-4.2 (Startbestand für den Abgleich mit dem BSV)](../entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-2)
- [Entscheid D-4.3 (Basisfall mit den veröffentlichten Annahmen)](../entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-3)
- [Entscheid D-4.4 (Überleitung je Jahr)](../entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-4)
- [Entscheid D-4.5 (BSV-Nachbau)](../entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-5)
- [Entscheid D-4.6 (Abnahme mit ausgewiesener Abweichung)](../entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-6)
- [Entscheid D-4.7 (Hinweis bei Ergebnissen nach 2040)](../entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-7)

**V-2 Rückrechnung 2015 bis 2025**

- [Entscheid V-2.1 (Rückrechnung mit Ist-Eingaben)](../entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-1)
- [Entscheid V-2.2 (Einmalige Beträge im Startwert)](../entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-2)
- [Entscheid V-2.3 (Prüfschwelle der Rückrechnung und Rechnungslegung)](../entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-3)
- [Entscheid V-2.4 (Beobachteter Strukturfaktor als Diagnose)](../entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-4)
- [Entscheid V-2.5 (Rollierende Rückrechnung)](../entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-5)

## Gebaut mit und geprüft mit

**Gebaut mit:** Claude Opus 5.5 mit Ultracode (Entscheid G-4.4: mehrere unabhängige Agenten mit Claude Sonnet greifen
Regeln und Abgleich an), Routine und Gegenprüfung der Formeln mit Claude Sonnet. Den Endstand hat Claude Opus 5.5
durchgesehen und überarbeitet (Code-Review, Docstrings, Texte).

**Geprüft mit:** Claude Sonnet 5.5 (mehrere unabhängige Prüfer, ein Skeptiker), dazu `/code-review` von Anthropic und
die automatischen Tests des Blocks (unter anderem `test_bsv_reconstruction.py`, `test_back_calculation.py`,
`test_validation.py`, `test_base_parameters.py`).

## Weiter lesen

- [Methodenbericht, Kapitel D «Finanzierung und Fonds»](../methodenbericht/d-finanzen.qmd)
- [Methodenbericht, Kapitel «Validierung»](../methodenbericht/validierung.qmd)
- [Kernzahlen der Läufe](../entscheidungen/kernzahlen.md)

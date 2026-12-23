# Referenzwerte

Hier liegen die amtlichen Zahlen, mit denen das Modell verglichen wird: die Finanzperspektiven des BSV, die
Bevölkerungsszenarien des BFS und Ist-Werte. Der Vergleich misst die Abweichung des Modells von diesen Werten.
Wie gross sie höchstens sein darf, steht in `validation/tolerances.yaml`.

## Regeln

- **Jede Zeile nennt ihre Quelle und die Fundstelle.** `source_id` ist die ID aus `data/sources.yaml`, `at` sagt,
  wo in der Quelle der Wert steht (Blatt und Zelle, Tabelle und Zeile, Seite …). So lässt sich jede Zahl bis zur
  Originaldatei zurückverfolgen.
- **Die Quelle ist amtlich** (Datensatz, Publikation oder Gesetz eines Herausgebers aus `official_publishers`). Eine
  Publikation zählt nur mit ihrer Originaldatei und Prüfsumme. Beispiele, Entscheide und private Studien sind nicht
  zugelassen. Es gilt dieselbe Regel wie für Parameter der Art `official` ([Entscheid Q-2.1 (Arten von Parametern)](../../docs/entscheidungen/Q-2-parameter.md#q-2-1)).
- **Die Dateien erzeugt ein Skript** in `scripts/` aus der Originaldatei in `data/raw/` (oder `data/raw-local/`).
  Niemand ändert sie von Hand. Muss ein Wert aus einem PDF abgetippt werden, steht die Fundstelle (Seite, Tabelle,
  Zeile) genauso in `at`.
- **Eine Datei je Quelle oder Tabelle.** Eine Zeile je Wert.

## Format

CSV, UTF-8 ohne BOM, Komma als Trennzeichen, Kopfzeile, Zeilenende LF. Felder mit Komma stehen in Anführungszeichen
(`"Blatt T1, Zeile 5"`).

| Spalte      | Inhalt                                                                                  | Pflicht |
|-------------|-----------------------------------------------------------------------------------------|---------|
| `quantity`  | Kennung der Grösse, Englisch, z. B. `expenditure`, `population_65_plus`                 | ja      |
| `label`     | Bezeichnung auf Deutsch, wie in der Quelle, z. B. «Total Ausgaben»; nicht leer         | ja      |
| `scenario`  | `base`, `low`, `high` oder `actual` (Ist-Wert); Bedeutung je Quelle, siehe unten        | ja      |
| `year`      | Jahr, ganze Zahl von 1900 bis 2200                                                      | ja      |
| `value`     | Zahl mit Dezimalpunkt, ohne Tausendertrennzeichen und ohne Exponent, nie leer           | ja      |
| `unit`      | Einheit als Text, z. B. «Mio. CHF», «Personen», «%»; nicht leer                         | ja      |
| `source_id` | ID einer amtlichen Quelle aus `data/sources.yaml`                                       | ja      |
| `at`        | Fundstelle in der Quelle, so genau wie bei Parametern (mit Zahl oder Wort wie «Tabelle») | ja      |

Weitere Spalten sind erlaubt, zum Beispiel `variant` oder `price_basis`. Sie sind Text, dürfen leer sein und gehören
zum Schlüssel einer Zeile. Der **Schlüssel** besteht aus allen Spalten ausser `label`, `value`, `unit`, `source_id`
und `at`. Er darf in einer Datei nur einmal vorkommen. Die Spalten stehen in dieser Reihenfolge: `quantity`, `label`,
weitere Spalten, `scenario`, `year`, `value`, `unit`, `source_id`, `at`. Die Zeilen sind nach den weiteren Spalten,
dann nach `scenario` (`base`, `low`, `high`, `actual`), `quantity` und `year` sortiert.

Zahlen stehen mit höchstens 15 signifikanten Stellen in den Dateien. Zellwerte der Originaldateien mit mehr Stellen
(Rundungsreste der Gleitkommazahl) weichen darum um weniger als 1e-14 relativ ab.

**`low` und `high` heissen je Quelle etwas anderes.** In den Dateien des BFS sind es die Szenarien «tief» und
«hoch» des BFS; das sind auch Tief und Hoch des Modells. In den Dateien des BSV
(`bsv_finanzperspektiven_2026.csv`, `bsv_exogene_annahmen_2026.csv`) sind es die Szenarien «tief» und «hoch» des
BSV. Diese verbinden besonders ungünstige und besonders günstige Annahmen, auch zu Wirtschaft und
Durchschnittsrenten, und sind darum **nicht** Tief und Hoch des Modells ([Entscheid Q-3.1 (Referenzwerte und
Preisbasis)](../../docs/entscheidungen/Q-3-referenzwerte.md#q-3-1)). Verglichen wird beim BSV nur `base` (`validation/tolerances.yaml`); die Zeilen `low` und `high`
des BSV dürfen nicht gegen Tief und Hoch des Modells gestellt werden.

## Prüfung

`uv run ahv check` prüft jede CSV-Datei in diesem Ordner: Format, jedes Feld, die Quelle und die Fundstelle jeder
Zeile und den Schlüssel. Ein Problem nennt Datei und Zeile (Kopfzeile = Zeile 1). Der Code steht in
`src/ahv_model/reference.py` (Lesen, Prüfen, Schreiben). Ein Test hält das Format fest: Jede Datei muss genau dem
entsprechen, was `reference_csv` für ihren Inhalt schreibt.

Grundlagen: [Entscheid Q-1.7 (Fundstelle je Wert)](../../docs/entscheidungen/Q-1-quellen.md#q-1-7) und
[Entscheid Q-3.1 (Referenzwerte und Preisbasis)](../../docs/entscheidungen/Q-3-referenzwerte.md#q-3-1).

## Dateien

| Datei | Inhalt | Quelle(n) | Skript | Werte |
|-------|--------|-----------|--------|-------|
| `bsv_finanzperspektiven_2026.csv` | Finanzperspektiven der AHV 2025–2040 (Ausgaben, Einnahmen, Umlageergebnis, Kapital u. a.) und Veränderung der MWST-Einnahmen zum Vorjahr 2026–2040 (`vat_growth`), geltende Ordnung und Finanzierung der 13. Altersrente, konstante und laufende Preise; Referenz-, tiefes und hohes Szenario | `bsv_fp_2026_geltende_ordnung`, `bsv_fp_2026_geltende_ordnung_nominal`, `bsv_fp_2026_finanzierung_13`, `bsv_fp_2026_finanzierung_13_nominal` | `reference_bsv_finanzperspektiven.py` | 2296 |
| `bsv_exogene_annahmen_2026.csv` | Exogene Annahmen und Indikatoren der Finanzperspektiven 2026–2040 (Teuerung, Löhne, Wanderungssaldo, Strukturfaktor, Lebenserwartung u. a.) je Szenario | `bsv_fp_2026_exogene_annahmen` | `reference_bsv_exogene_annahmen.py` | 216 |
| `bfs_szenarien_2025.csv` | Ständige Wohnbevölkerung am 31. Dezember 2024–2055 im Referenz-, hohen und tiefen Szenario des BFS: Total, 0–19, 20–64 und 65 Jahre und älter | `bfs_szenarien_2025_altersklassen` | `reference_bfs_szenarien.py` | 384 |
| `bfs_annahmen_1981_2025.csv` | Gemessene Vergangenheit der Annahmen mit Stützjahren, 1981–2025 (`actual`): Lebenserwartung bei Geburt von Männern und Frauen, zusammengefasste Geburtenziffer, Ein- und Auswanderungen der ständigen Wohnbevölkerung; die Webseite zeigt sie neben den Annahmen ([Entscheid Q-2.14](../../docs/entscheidungen/Q-2-parameter.md#q-2-14)) | `bfs_lebenserwartung`, `bfs_geburten_geburtenziffer`, `bfs_wanderung_staatsangehoerigkeit` | `reference_bfs_annahmen.py` | 173 |
| `bfs_bevoelkerung_2015_2025.csv` | Beobachtete ständige Wohnbevölkerung am 31. Dezember 2015–2025 (`actual`): Total, 0–19, 20–64 und 65 Jahre und älter | `bfs_demografische_bilanz_alter` | `reference_bfs_bevoelkerung.py` | 44 |
| `ahv_betriebsrechnung_2015_2025.csv` | Betriebsrechnung der AHV 2015–2025 (`actual`, laufende Preise): Ausgaben, Beiträge, Bundesbeitrag, MWST und Spielbankenabgabe zusammen, übrige Einnahmen (Regress und andere Erträge, `regress_and_other_revenue`), Einnahmen mit und ohne Anlageergebnis, Anlageergebnis, Umlageergebnis, Rechnungssaldo (Betriebsergebnis), Kapital | `bfs_ahv_finanzen` | `reference_bfs_ahv_finanzen.py` | 121 |
| `ahv_betriebsrechnung_detail_2015_2025.csv` | Betriebsrechnung der AHV im Detail 2015–2025 (`actual`, laufende Preise): MWST und Spielbankenabgabe getrennt, Regress, laufender Kapitalertrag, Kapitalwertänderung, dazu die Ausgabenposten (ordentliche Renten, Hilflosenentschädigungen, Verwaltungskosten u. a.; die Posten sind geschachtelt, nicht alle addieren sich); 2024 in alter und in angepasster Rechnungslegung (Spalte `accounting`) | `bsv_svs_2026_ahv_finanzen` | `reference_bsv_ahv_finanzen_detail.py` | 278 |
| `ahv_einkommen_2014_2025.csv` | AHV-pflichtiges Einkommen 2014–2025 (`actual`, laufende Preise, Mio. Franken; Zeile 11 des Blatts VW_EC_3), Grundlage der Diagnose des beobachteten Strukturfaktors in der Rückrechnung | `bsv_svs_2026_rahmendaten` (nur lokal) | `reference_bsv_ahv_einkommen.py` | 12 |
| `iv_schuld_1993_2025.csv` | Schuld der IV bei der AHV am Jahresende und Zins der IV darauf, 1993–2025 (`actual`, laufende Preise, Mio. Franken; Zeilen 69 und 23 des Blatts IV_AI_2.2, Zins 2025 aus dem Geschäftsbericht von compenswiss). Grundlage für die Schwankung der Rendite in der stochastischen Projektion (Entscheid L-4.3) | `bsv_svs_2026_iv_finanzen` (nur lokal), `compenswiss_geschaeftsbericht_2025` (nur lokal) | `reference_bsv_iv_schuld.py` | 66 |
| `bsv_finanzperspektiven_jahrgaenge.csv` | Frühere Fassungen der Finanzperspektiven der AHV (2016, 2018, 2020, 2022; Spalte `vintage`), Hauptreihe der geltenden Ordnung: Ausgaben, Einnahmen ohne Ertrag der Anlagen, Umlageergebnis und Kapital vom Jahr nach dem letzten Ist-Jahr bis 2025 in Preisen der Fassung und, für 2020 und 2022, zu laufenden Preisen; dazu die Annahmen über Lohnindex, Strukturwandel und Preise in Prozent (Prüfung an der Vergangenheit, Test b) | `bsv_fp_2016`, `bsv_fp_2018`, `bsv_fp_2020`, `bsv_fp_2020_nominal`, `bsv_fp_2022`, `bsv_fp_2022_nominal` (nur lokal) | `reference_bsv_jahrgaenge.py` | 214 |
| `bsv_finanzperspektiven_fruehere.csv` | Fassungen der Finanzperspektiven der AHV vor 2016 (2005 und 2008–2015; Spalte `vintage`), Hauptszenario der geltenden Ordnung: Ausgaben und Beiträge (mit Regress) des letzten Ist-Jahrs (`actual`, laufende Preise) und der Jahre danach bis höchstens 2025 in Preisen der Fassung, dazu die Annahmen über Lohnindex, Strukturwandel und Preise in Prozent; daraus schätzt die stochastische Projektion ihre Reste ([Entscheid L-4.3 (Schätzung aus den Messreihen)](../../docs/entscheidungen/L-4-stochastische-projektion.md#l-4-3)) | `bbl_2006_1957`, `bsv_fp_2008` bis `bsv_fp_2015` (nur lokal) | `reference_bsv_fruehere_fassungen.py` | 413 |
| `lik_jahresmittel_2014_2025.csv` | Landesindex der Konsumentenpreise, Jahresmittel 2014–2025 (`actual`, Juni 1914 = 100); rechnet in der Prüfung an der Vergangenheit das Ist in die Preise einer Fassung des BSV um | `bfs_lik_indexierungstabellen` | `reference_bfs_lik.py` | 12 |
| `bsv_finanzperspektiven_2024.csv` | Finanzperspektiven der AHV vom 22.5.2024 (vor der Korrektur durch das BSV) und vom 16.9.2024 (berichtigte Fassung; [Entscheid V-4.1 (Test zur Korrektur von 2024)](../../docs/entscheidungen/V-4-die-korrektur-von-2024.md#v-4-1)): Ausgaben 2024–2040 mit 13. Altersrente ab 2026, ohne Finanzierung, zu Preisen von 2023; Annahmen über Lohnindex und Preise, Strukturfaktor (Prüfung an der Vergangenheit, Test c) | `bsv_fp_2024_vernehmlassung`, `bsv_fp_2024_korrektur` (Beilagen zu Medienmitteilungen, nur lokal) | `reference_bsv_2024.py` | 65 |
| `ahv_minimalrente_2001_2026.csv` | Minimalrente der AHV (Minimum der Altersrente) 2001–2026 (`actual`, Franken pro Monat); dient in der Prüfung an der Vergangenheit dazu, den Trend der Neurenten aus Daten bis zum Startjahr zu schätzen | `bsv_svs_2026_ahv_renten_entwicklung` (nur lokal) | `reference_bsv_minimalrente.py` | 26 |
| `stochastik_messreihen.csv` | Messreihen der stochastischen Projektion (`actual`): Geburtenziffer 1960, 1970 und 1980–2025, Lebenserwartung bei Geburt 1950–2022, Ein- und Auswanderungen 1981–2025, Veränderung von Nominallöhnen, Konsumentenpreisen und Reallöhnen 1994–2025, Anlageergebnis, Umlageergebnis, Kapital, Ausgaben, Beiträge und übrige Einnahmen der AHV 1948–2025 ([Entscheid L-4.3 (Schätzung aus den Messreihen)](../../docs/entscheidungen/L-4-stochastische-projektion.md#l-4-3)) | `bfs_geburten_geburtenziffer`, `bfs_periodensterbetafeln_2023`, `bfs_wanderung_staatsangehoerigkeit`, `bfs_lohnindex_t39`, `bfs_ahv_finanzen` | `scripts/reference_stochastik.py` | 817 |

Die Summen der Altersgruppen bilden die Skripte aus den Altersklassen oder Einzelaltern des Würfels (die Formel steht
im Docstring des Skripts, die genaue Altersspanne in `at` jeder Zeile). `uv run python scripts/<name>.py --check`
meldet, ob die Datei dem Ergebnis des Skripts entspricht. Im Würfel der Szenarien unterscheiden sich die drei
Szenarien schon im Jahr 2024, und die Werte von 2024 und 2025 weichen von den beobachteten Werten der
Demografischen Bilanz ab.

Für die AHV gilt seit dem 1.1.2025 eine neue Rechnungslegung. Die Jahre bis 2024 und das Jahr 2025 sind darum nicht
voll vergleichbar; unter anderem stehen die Kosten der Fondsverwaltung bis 2024 in den Ausgaben und ab 2025 im
Anlageergebnis. In der Detail-Datei des BSV steht 2024 in beiden Fassungen, unterschieden durch die Spalte `accounting`
(`bis 2024`, `ab 2025 (angepasst)`, `ab 2025`); die Datei des BFS hat 2024 in der alten Rechnungslegung. Die gemeinsamen
Grössen beider Dateien stimmen überein (Test `tests/test_reference_finanzen.py`, nur wenn beide Originaldateien da sind).

Weitere Hinweise zum Lesen der BSV-Dateien:

- **Blätter «Massnahmen …» der Variante `finanzierung_13_altersrente`:** `thirteenth_pension_expenditure`,
  `measure_vat_revenue`, `measure_federal_contribution` und `measure_total_effect` sind die Beträge, die das BSV für die
  13. Altersrente und ihre Finanzierung ausweist. Die Ausgaben für die 13. Altersrente stecken schon in beiden Varianten
  (geltende Ordnung und Finanzierung). Ausgaben, Beiträge, Bundesbeitrag und übrige Einnahmen sind in beiden Varianten
  gleich; die Mehrwertsteuer unterscheidet sich ab 2028, und mit ihr Umlageergebnis, Anlageergebnis und Kapital. Die Spalten sind also keine Differenz «Variante minus
  geltende Ordnung».
- **Spalte «2030-2039» der exogenen Annahmen:** Sie ist ein Mittel über die Periode (das PDF sagt das nicht selbst).
  Es zeigt sich an den Jahreswerten der Mehrwertsteuer in den Tabellen der Finanzperspektiven (Grösse `vat_growth`,
  zu konstanten Preisen 2026–2029 und 2040 gleich wie `vat_real_growth`) und an den Jahreswerten der BFS-Würfel. Zum
  Beispiel ist das Mittel der Jahreswerte 2030–2039 im Referenzszenario für die MWST 1,57 % (Spalte: 1,6 %; 2030 allein:
  1,8 %) und für die Bevölkerung 65+ 1,60 % (Spalte: 1,6 %; 2030 allein: 2,39 %). Im Szenario «hoch» ergeben die auf eine
  Dezimale gerundeten Jahreswerte der MWST im Mittel 1,96 %, gedruckt ist 1,9 %; diese Abweichung von 0,06
  Prozentpunkten ist nicht erklärt. In der Datei steht der Wert mit `year`
  2030 und `period` `2030-2039`; er gilt nicht für das Jahr 2030 allein.
- **Betriebsrechnung:** In der neuen Rechnungslegung ist das Kapital Ende 2024 um rund 470 Mio. Franken höher als in der
  alten (Detail-Datei, Spalte `accounting`: 55’914 gegen 55’444 Mio. Franken). In
  `ahv_betriebsrechnung_2015_2025.csv` steht 2024 in der alten und 2025 in der neuen Fassung; Kapital 2024 plus
  Betriebsergebnis 2025 ergibt dort darum nicht das Kapital 2025 (55’444 + 4’445 = 59’890 gegen 60’359 Mio. Franken).

## Eingaben der Prüfung an der Vergangenheit

`eingaben-pruefung-vergangenheit.md` ist keine Datei mit Referenzwerten, sondern eine Tabelle zum Lesen: jede amtliche
Statistik, die die Rückrechnung und die Prognose mit dem damaligen Wissen lesen, mit Herausgeber, erstem Jahr
(maschinenlesbar und überhaupt), Brüchen, Fundstelle und Stand der Prüfung. Daraus folgt das früheste Basisjahr der
Prüfung an der Vergangenheit
([Entscheid V-1.5 (Frühestes Startjahr der Prüfung an der Vergangenheit)](../../docs/entscheidungen/V-1-grundsaetze.md#v-1-5)).
`uv run ahv check` prüft nur die CSV-Dateien dieses Ordners, nicht diese Tabelle. Ändert sich ein Lauf der Prüfung so, dass er eine neue Statistik liest, oder
veröffentlicht ein Amt eine Reihe weiter zurück, wird die Tabelle mit dem Entscheid nachgeführt.

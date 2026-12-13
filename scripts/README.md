# Skripte

Diese Skripte bereiten Rohdaten auf. Rohdaten holt nur `uv run ahv update-data` (anhand von `data/sources.yaml`).

- Es gibt ein Skript je Quelle oder Aufbereitungsschritt.
- Ein Skript liest nur aus `data/raw/` und `data/raw-local/` (Originaldateien ohne Erlaubnis zur Weitergabe) und
  schreibt nur nach `data/processed/` (aufbereitete Daten) oder `validation/reference/` (Referenzwerte für den
  Abgleich).
- Der Docstring nennt die Quelle (ID in `data/sources.yaml`) und die Tabelle.
- Jedes Skript ist wiederholbar: Gleiche Originaldatei, gleiches Ergebnis. Mit `--check` schreibt es nichts und
  meldet nur, ob die Datei im Repo dem Ergebnis entspricht.
- Aufruf: `uv run python scripts/<name>.py`

## Referenzwerte

Diese Skripte schreiben je eine Datei nach `validation/reference/` (siehe die README dort). Sie teilen sich
`run_reference_script` aus `src/ahv_model/reference.py`: Ohne Argument schreibt ein Skript seine Datei, mit
`--check` vergleicht es sie nur (Exit-Code 0 = geschrieben oder aktuell, 1 = Fehler oder Abweichung). Jedes Skript
hat eine Funktion `build`, in der Auswahl und Rechnung stehen, und wenige inhaltliche Prüfungen (Kopfzeilen und
Beschriftungen, Summenprüfungen der Tabelle, Reihenfolge der Szenarien). Geht eine nicht auf, bricht das Skript ab,
statt falsche Zahlen zu schreiben.

| Skript | Schreibt | Liest (Quellen-ID) |
|--------|----------|--------------------|
| `reference_bsv_finanzperspektiven.py` | `bsv_finanzperspektiven_2026.csv` | vier Excel-Dateien der Finanzperspektiven des BSV (`bsv_fp_2026_geltende_ordnung`, `_geltende_ordnung_nominal`, `_finanzierung_13`, `_finanzierung_13_nominal`) |
| `reference_bsv_exogene_annahmen.py` | `bsv_exogene_annahmen_2026.csv` | PDF der exogenen Annahmen des BSV (`bsv_fp_2026_exogene_annahmen`) |
| `reference_bfs_szenarien.py` | `bfs_szenarien_2025.csv` | PX-Würfel der Bevölkerungsszenarien des BFS (`bfs_szenarien_2025_altersklassen`) |
| `reference_bfs_bevoelkerung.py` | `bfs_bevoelkerung_2015_2025.csv` | PX-Würfel der Demografischen Bilanz des BFS (`bfs_demografische_bilanz_alter`) |
| `reference_bfs_ahv_finanzen.py` | `ahv_betriebsrechnung_2015_2025.csv` | Excel-Datei «Finanzen der AHV» des BFS, T 13.04.01.01 (`bfs_ahv_finanzen`) |
| `reference_bsv_ahv_finanzen_detail.py` | `ahv_betriebsrechnung_detail_2015_2025.csv` | Excel-Datei «AHV 2: Finanzen im Detail» des BSV, Blatt AHV_AVS_2.2 (`bsv_svs_2026_ahv_finanzen`, nur lokal) |
| `reference_bsv_ahv_einkommen.py` | `ahv_einkommen_2014_2025.csv` | Excel-Datei «VW 3: Gesamtwirtschaftliche Rahmendaten» des BSV, Blatt VW_EC_3, Zeile 11 (`bsv_svs_2026_rahmendaten`, nur lokal) |
| `reference_bsv_jahrgaenge.py` | `bsv_finanzperspektiven_jahrgaenge.csv` | Excel-Dateien der Finanzperspektiven 2016, 2018, 2020 und 2022 des BSV (`bsv_fp_2016` bis `bsv_fp_2022_nominal`, nur lokal) |
| `reference_bfs_lik.py` | `lik_jahresmittel_2014_2025.csv` | Indexierungstabellen des Landesindexes der Konsumentenpreise, Blatt «Index_y» (`bfs_lik_indexierungstabellen`) |
| `reference_bsv_2024.py` | `bsv_finanzperspektiven_2024.csv` | PDF der Finanzperspektiven vom 22.5.2024 und 16.9.2024 (`bsv_fp_2024_vernehmlassung`, `bsv_fp_2024_korrektur`, nur lokal) |
| `reference_bsv_minimalrente.py` | `ahv_minimalrente_2001_2026.csv` | Excel-Datei «AHV 5.1: Entwicklung der Renten» des BSV, Blatt AHV_AVS_5.1, Zeile 4 (`bsv_svs_2026_ahv_renten_entwicklung`, nur lokal) |

PX-Dateien (PC-Axis, Format der BFS-Würfel) liest `src/ahv_model/px.py`. Die kleinen Hilfen für Excel-Dateien (Datei
öffnen, Blatt suchen, Zelle als Zahl lesen, Text vergleichbar machen) stehen in `src/ahv_model/excel.py`; was nur zu
einer Datei gehört (Blätter, Zellen, Kopfzeilen), bleibt im Skript dieser Datei.

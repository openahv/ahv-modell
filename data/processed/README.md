# Aufbereitete Daten

Hier liegen Daten, die aus den Rohdaten in `data/raw/` aufbereitet sind.

- Nur Skripte in `scripts/` erzeugen diese Dateien. Sie werden nie von Hand bearbeitet.
- Jede Datei nennt das erzeugende Skript und die Quellen-IDs aus `data/sources.yaml`.
- Lizenz: CC BY 4.0 (`LICENSE-docs`). Die Quellenangabe der Rohdaten bleibt Pflicht.

## Inhalt

| Ordner | Inhalt | Skript | Quellen |
|---|---|---|---|
| `demography/` | Acht Tabellen nach Alter und Geschlecht für Modul A: beobachteter Bestand Ende 2015 bis 2025 (die Jahre vor 2025 für die Rückrechnung), Bestand am Ende des Jahres vor jedem Basisjahr (2014, 2016, 2018, 2020, 2022 und 2024, Entscheid C-5.8), Bestand Ende 2025 in den Szenarien des BFS, die Ältesten im Referenzszenario, Sterbewahrscheinlichkeiten, Geburtenziffern, Einwanderungen, Auswanderungsziffern | `scripts/processed_demografie.py` | `bfs_staendige_wohnbevoelkerung_alter`, `bfs_szenarien_2025_einzelalter`, `bfs_szenarien_2025_ziffern` |
| `labour/` | Zwei Tabellen nach Alter und Geschlecht für Modul B: Erwerbsquoten in Köpfen und in Vollzeitäquivalenten, je Szenario; Stützjahre des BFS 2025 bis 2055 und, für die Rückrechnung, die Zeilen 2016, 2019 und 2022 aus der SAKE (Alter 75–84: Wert 2025 des BFS) | `scripts/processed_erwerb.py` | `bfs_szenarien_2025_erwerbsbevoelkerung`, `bfs_sake_erwerbsquoten_einzelalter` |
| `benefits/` | Fünf Tabellen für Modul C: Altersrenten in der Schweiz nach Alter und Geschlecht (Zahl und Rentensumme, Dezember 2011–2025), Hilflosenentschädigungen nach Altersklasse und Geschlecht (Dezember 2015–2025), Rentensumme nach Rententyp und Zahl der Altersrenten in der Schweiz und im Ausland, je nach Geschlecht (Dezember 2014–2025, für den Stand vor dem Basisjahr, Entscheid C-5.8) | `scripts/processed_leistungen.py` | `bfs_ahv_renten_alter`, `bfs_ahv_hilflosenentschaedigung_alter`, `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` |
| `benefits/` | Zwei Tabellen für Modul C: Grenzgänger und Erwerbstätige nach Geschlecht, Jahresmittel 1991–2025 (Anteil der Grenzgänger vor dem Basisjahr) | `scripts/processed_grenzgaenger.py` | `bfs_ets_erwerbstaetige_aufenthaltsstatus` |
| `benefits/` | Zwei Tabellen für Modul C: Lebendgeburten nach Alter des Vaters und nach Altersklasse der Mutter, 1991 bis 2025 (für die Kinderrenten, Entscheid C-2.10). Bei den Vätern sind es bis 2006 nur eheliche Geburten, das Modell rechnet sie hoch | `scripts/processed_kinderrenten.py` | `bfs_geburten_alter_vater`, `bfs_eheliche_geburten_alter_vater`, `bfs_geburten_geburtenziffer` |
| `hindcast/` | Sechs Tabellen nach Alter und Geschlecht für die Prüfung an der Vergangenheit (Testplan `validation/vergangenheit.yaml`, Tabellen in `validation/vergangenheit_tabellen.yaml`): Bevölkerung am 31. Dezember und Erwerbsquoten in Köpfen und in Vollzeitäquivalenten der Referenzszenarien A-00-2015 (2015–2025) und A-00-2020 (2019–2040) des BFS | `scripts/processed_vergangenheit.py` | `bfs_szenarien_2015_einzelalter`, `bfs_szenarien_2015_erwerbsbevoelkerung`, `bfs_szenarien_2020_einzelalter`, `bfs_szenarien_2020_erwerbsbevoelkerung` |

Die Tabellen enthalten nur amtliche Zellwerte, unverändert. Jede Zeile nennt Quelle (`source_id`) und Fundstelle
(`at`). Welche Tabelle das Modell wie verwendet, steht im Abschnitt `tables:` von `parameters/base.yaml` und im
Methodenbericht, Kapitel «Demografie», «Erwerb und Lohnsumme» und «Leistungen».

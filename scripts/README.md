# Skripte

Diese Skripte bereiten Rohdaten auf, leiten Werte her, schreiben Seiten mit Zahlen aus Läufen und prüfen das Repo. Rohdaten holt nur `uv run ahv update-data`
(anhand von `data/sources.yaml`).

- Es gibt ein Skript je Quelle oder Schritt.
- Die Skripte für Rohdaten (`reference_*` und `processed_*`) lesen aus `data/raw/` und `data/raw-local/` (Originaldateien ohne Erlaubnis zur
  Weitergabe). Sie schreiben nach `validation/reference/` (Referenzwerte für den Abgleich) oder `data/processed/` (aufbereitete Daten).
- Die übrigen schreiben Seiten nach `docs/`, Prognosen nach `validation/prognosen/` oder Szenariodateien nach `parameters/scenarios/`. Manche schreiben nichts und geben nur
  Zahlen aus. Das steht unten bei jedem Skript.
- Der Docstring nennt die Quelle (ID in `data/sources.yaml`) und die Tabelle oder den Entscheid.
- Jedes Skript ist wiederholbar: gleiche Originaldatei, gleiches Ergebnis. Viele kennen `--check`. Damit schreiben sie nichts und
  melden nur, ob die Datei im Repo dem Ergebnis entspricht.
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
| `reference_bfs_annahmen.py` | `bfs_annahmen_1981_2025.csv` | Gemessene Vergangenheit der Annahmen mit Stützjahren für die Webseite (Entscheid Q-2.14): `bfs_lebenserwartung`, `bfs_geburten_geburtenziffer`, `bfs_wanderung_staatsangehoerigkeit` |
| `reference_bfs_bevoelkerung.py` | `bfs_bevoelkerung_2015_2025.csv` | PX-Würfel der Demografischen Bilanz des BFS (`bfs_demografische_bilanz_alter`) |
| `reference_bfs_ahv_finanzen.py` | `ahv_betriebsrechnung_2015_2025.csv` | Excel-Datei «Finanzen der AHV» des BFS, T 13.04.01.01 (`bfs_ahv_finanzen`) |
| `reference_bsv_ahv_finanzen_detail.py` | `ahv_betriebsrechnung_detail_2015_2025.csv` | Excel-Datei «AHV 2: Finanzen im Detail» des BSV, Blatt AHV_AVS_2.2 (`bsv_svs_2026_ahv_finanzen`, nur lokal) |
| `reference_bsv_ahv_einkommen.py` | `ahv_einkommen_2014_2025.csv` | Excel-Datei «VW 3: Gesamtwirtschaftliche Rahmendaten» des BSV, Blatt VW_EC_3, Zeile 11 (`bsv_svs_2026_rahmendaten`, nur lokal) |
| `reference_bsv_jahrgaenge.py` | `bsv_finanzperspektiven_jahrgaenge.csv` | Excel-Dateien der Finanzperspektiven 2016, 2018, 2020 und 2022 des BSV (`bsv_fp_2016` bis `bsv_fp_2022_nominal`, nur lokal) |
| `reference_bsv_fruehere_fassungen.py` | `bsv_finanzperspektiven_fruehere.csv` | Botschaft vom 21.12.2005 (`bbl_2006_1957`, PDF) und Excel-Dateien der Finanzperspektiven 2008 bis 2015 des BSV (`bsv_fp_2008` bis `bsv_fp_2015`, nur lokal); für die Reste der stochastischen Projektion (Entscheid L-4.3) |
| `reference_bfs_lik.py` | `lik_jahresmittel_2014_2025.csv` | Indexierungstabellen des Landesindexes der Konsumentenpreise, Blatt «Index_y» (`bfs_lik_indexierungstabellen`) |
| `reference_bsv_2024.py` | `bsv_finanzperspektiven_2024.csv` | PDF der Finanzperspektiven vom 22.5.2024 und 16.9.2024 (`bsv_fp_2024_vernehmlassung`, `bsv_fp_2024_korrektur`, nur lokal) |
| `reference_bsv_minimalrente.py` | `ahv_minimalrente_2001_2026.csv` | Excel-Datei «AHV 5.1: Entwicklung der Renten» des BSV, Blatt AHV_AVS_5.1, Zeile 4 (`bsv_svs_2026_ahv_renten_entwicklung`, nur lokal) |
| `reference_stochastik.py` | `stochastik_messreihen.csv` | Messreihen der stochastischen Projektion (Entscheid L-4.3): Geburtenziffer, Lebenserwartung (Periodensterbetafeln 2023), Wanderung, Lohn und Teuerung (T 39), Finanzen der AHV (`bfs_geburten_geburtenziffer`, `bfs_periodensterbetafeln_2023`, `bfs_wanderung_staatsangehoerigkeit`, `bfs_lohnindex_t39`, `bfs_ahv_finanzen`) |
| `reference_bsv_iv_schuld.py` | `iv_schuld_1993_2025.csv` | Schuld der IV bei der AHV und Zins darauf 1993–2025, damit die Rendite nur auf dem angelegten Geld gemessen wird (Entscheid L-4.3). Original nur lokal (`data/raw-local/`) |

PX-Dateien (PC-Axis, Format der BFS-Würfel) liest `src/ahv_model/px.py`. Die kleinen Hilfen für Excel-Dateien (Datei
öffnen, Blatt suchen, Zelle als Zahl lesen, Text vergleichbar machen) stehen in `src/ahv_model/excel.py`; was nur zu
einer Datei gehört (Blätter, Zellen, Kopfzeilen), bleibt im Skript dieser Datei.

## Tabellen nach Alter und Geschlecht

`processed_demografie.py` schreibt die acht Tabellen von Modul A nach `data/processed/demography/`: beobachteter
Bestand Ende 2015 bis 2025 (2025 ist der Start der Projektion, die Jahre davor dienen der Rückrechnung), Bestand am Ende des Jahres vor
jedem Basisjahr (Entscheid C-5.8), Bestand der Szenarien des BFS Ende 2025, die Ältesten im Referenzszenario, Sterbewahrscheinlichkeiten,
Geburtenziffern, Einwanderungen und Auswanderungsziffern nach Alter. Es liest drei PX-Würfel des BFS
(`bfs_staendige_wohnbevoelkerung_alter`, `bfs_szenarien_2025_einzelalter`, `bfs_szenarien_2025_ziffern`). Jede Zeile
ist ein unveränderter Zellwert mit Quelle und Fundstelle, im Format der Referenzwerte mit den zwei weiteren Spalten
`sex` und `age`. Nichts wird normiert oder zusammengezählt; das macht der Rechencode (Entscheid Q-2.8). Mit
`--check` vergleicht das Skript alle acht Dateien, ohne zu schreiben. Die Tabellen stehen im Abschnitt `tables:`
von `parameters/base.yaml`; `uv run ahv check` prüft sie.

`processed_erwerb.py` schreibt die zwei Tabellen von Modul B nach `data/processed/labour/`: Erwerbsquoten in Köpfen
und in Vollzeitäquivalenten nach Einzelalter 15 bis 84, Geschlecht und Szenario, für die Stützjahre 2025, 2028, 2030,
2035, 2040, 2045, 2050 und 2055. Es liest den Würfel `bfs_szenarien_2025_erwerbsbevoelkerung`. Die Quoten bleiben in
Prozent, wie das BFS sie publiziert (Entscheid B-2.1). Für die Rückrechnung stehen drei weitere Stützjahre
in beiden Tabellen: 2016, 2019 und 2022, aus der SAKE-Tabelle `bfs_sake_erwerbsquoten_einzelalter` (Mittel der
Jahre 2015–2017, 2018–2020 und 2021–2023, alle drei Szenarien mit demselben beobachteten Wert). Die SAKE kennt nur
die Alter 15 bis 74; für 75 bis 84 gilt in diesen drei Jahren der Wert 2025 des Referenzszenarios des BFS
(Annahme, Entscheid V-2.1; die Fundstelle der Zeile sagt es). Mit `--check` vergleicht es nur.

`processed_leistungen.py` schreibt die Tabellen von Modul C nach `data/processed/benefits/`: Anzahl der
Altersrenten und Rentensumme (Dezember, Wohnsitz Schweiz, alle Staatsangehörigkeiten) nach Einzelalter 65 bis 100
(«100 Jahre und mehr»), Geschlecht und Jahr 2011 bis 2025 (2021 bis 2025 dienen der Projektion, die Jahre davor
der Rückrechnung). Es liest den Würfel `bfs_ahv_renten_alter`. Die
Rentensumme ist ein Monatswert in tausend Franken; die Zellwerte bleiben unverändert, auch mit den Rundungsresten
der Gleitkommazahl, die der Würfel enthält. Es prüft, dass die Alter das Total des Würfels ergeben. Die dritte
Tabelle `helplessness_allowance_sums` (Würfel `bfs_ahv_hilflosenentschaedigung_alter`) hält die Summe der
Hilflosenentschädigungen im Dezember der Jahre 2015 bis 2025 (alle Grade) nach Geschlecht und Altersklasse, und die Spalte `age` nennt
die Klasse (untere Altersgrenze geteilt durch fünf: 12 = 60 bis 64 Jahre, 20 = 100 Jahre und mehr). Die Tabellen
`pension_sums_by_type` und `old_age_pension_counts` (Würfel `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit`) halten die Rentensumme je
Rententyp und die Zahl der Altersrenten in der Schweiz und im Ausland im Dezember 2014 bis 2025. Das Modell braucht sie für den Stand vor dem
Basisjahr (Entscheid C-5.8), die Spalte `age` nennt den Rententyp. Mit `--check` vergleicht es nur.

`processed_grenzgaenger.py` schreibt zwei Tabellen von Modul C nach `data/processed/benefits/`: Grenzgänger und
Erwerbstätige (Inlandkonzept) nach Geschlecht, Jahresmittel 1991 bis 2025 in tausend Personen, aus dem Blatt
«Jahreswerte» der Erwerbstätigenstatistik (`bfs_ets_erwerbstaetige_aufenthaltsstatus`; die Zeilen findet es über
ihre Bezeichnung). Modul C braucht den Anteil der Grenzgänger vor dem Basisjahr für den Zuschlag zu den Renten im
Ausland (Entscheid C-6.4). Es prüft, dass Männer und Frauen das Total der Grenzgänger ergeben. Mit `--check`
vergleicht es nur.

`processed_kinderrenten.py` schreibt zwei Tabellen von Modul C nach `data/processed/benefits/`: Lebendgeburten 1991 bis 2025 nach Alter des Vaters
(`bfs_eheliche_geburten_alter_vater` bis 2006, `bfs_geburten_alter_vater` ab 2007) und nach Altersklasse der Mutter
(`bfs_geburten_geburtenziffer`). Modul C verteilt damit die Kinder auf Eltern im Rentenalter (Entscheid C-2.10). Mit `--check` vergleicht es nur.

## Herleitungen

`abstand_grenzgaenger.py` rechnet den Abstand zwischen der Arbeit eines Grenzgängers in der Schweiz und seiner Rente im Ausland (Entscheid C-6.3)
und gibt ihn aus.

`beitragsjahre.py` leitet her, welcher Teil der Renten das fehlende Beitragsjahr mit Jugendjahren füllt (Entscheid C-3.9), und gibt den Anteil aus.

`gutschriften.py` leitet aus den veröffentlichten Zahlen des Bundes her, wie viel die Erziehungs- und Betreuungsgutschriften zur Neurente beitragen und wie
sie der Kinderzahl folgen (Entscheide C-3.4 und C-3.10), und gibt die Werte aus.

`plafonierung.py` leitet den Höchstbetrag der Renten eines Ehepaars aus den Zahlen des Bundesrates und des BSV her (Entscheid C-3.11) und schreibt
`docs/plafonierung.md`.

`elastizitaet_neurente.py` leitet die Elastizität der Neurente auf den Strukturfaktor her (Parameter
`new_pension_structure_elasticity`, Entscheid C-3.7): aus der Rentenformel (Art. 34 AHVG) und den
Altersrenten nach Höhe im Dezember 2025 (Tabelle T8 der AHV-Statistik, `bfs_ahv_t08_*`, nur lokal). Es gibt die
Zahl aus; ein Test vergleicht sie mit dem Parameter.

`anspruch_ausgewanderte.py` leitet her, welchen Anteil der möglichen Beitragsjahre Ausgewanderte als Rentenanspruch
mitnehmen (Parameter `emigrant_claim_share`, Entscheid C-6.5): aus den Auswanderungen nach Alter seit 1981
(`bfs_demografische_bilanz_alter`) und den Altersrenten im Ausland (`bfs_ahv_renten_wohnsitz_staatsangehoerigkeit`). Es zeigt auch die
Gegenprobe für 2015 und die Spanne; ein Test vergleicht die Zahl mit dem Parameter.

`rueckwirkung.py` setzt die Schätzung von BAK Economics für das BSV, wie drei Massnahmen auf Löhne, Stellen und Preise zurückwirken, in das Modell
ein (`bak_2026_finanzierungsoptionen`, Entscheid L-1.4). Es zeigt, wie viel sich an der Wirkung der Hebel auf den Fonds ändert. Ein Test hält die Zahlen
gegen die Texte.

`erwerbsvolumen_vorjahr.py` rechnet das Wachstum der Vollzeitstellen im Lauf des Startjahrs nach Geschlecht (Parameter
`labour_volume_growth_start_men` und `..._women`, Entscheid C-5.8) aus der Erwerbstätigenstatistik (`bfs_ets_erwerbstaetige_vzae`) und zum
Vergleich aus der Beschäftigungsstatistik (`bfs_besta_vollzeitstellen_geschlecht`), für 2025 und die fünf Startjahre der Rückrechnung. Es
gibt die Zahlen aus; ein Test vergleicht sie mit den Parametern.

## Seiten mit Zahlen aus Läufen

Diese Skripte rechnen Läufe und schreiben die Zahlen, die Entscheide und Texte nennen, auf eine Seite. Niemand ändert die Seiten von Hand.

| Skript | Schreibt | Inhalt |
|--------|----------|--------|
| `kernzahlen_entscheide.py` | `docs/entscheidungen/kernzahlen.md` | Kernzahlen des Basisfalls, der Szenarien und jeder Szenariodatei; ein Test rechnet nach |
| `hebelwirkung.py` | `docs/hebelwirkung.md` | Wirkung eines anderen Mischindexes und Wachstum der Ausgaben (Entscheide L-3.5 und C-4.6) |
| `hebel_empfindlichkeit.py` | `docs/hebel-empfindlichkeit.md` | Die zwei Töpfe «Kapital pro Geburt» und «Solidaritätsfonds für EL» mit anderen Annahmen (Entscheide D-5.1 bis D-6.4) |
| `rentenalter66.py` | `docs/rentenalter-66.md` | Referenzalter 66 neben den Zahlen des Bundesrates (Entscheid C-1.4) |

`vergleich_periodensterbetafeln.py` schreibt die Szenariodatei `parameters/scenarios/lebenserwartung_bfs_periodentafeln.yaml`, einen Vergleichslauf mit der
Lebenserwartung der Periodensterbetafeln 2023 des BFS (Entscheid L-2.4). Mit `--check` vergleicht es nur.

## Bandbreite und Zufallsrechnung

`bandbreite.py` rechnet, wie weit frühere Prognosen danebenlagen (Entscheid V-5.1), und schreibt `validation/prognosen/bandbreite.csv`. Es braucht
rund eine halbe Minute.

`stochastik.py` rechnet das Modell für jedes amtliche Szenario tausendmal mit zufälligen Entwicklungen (Entscheide L-4.4 und L-4.5) und schreibt
`validation/prognosen/stochastik.json` samt Prüfsumme. Es braucht rund zehn Minuten.

## Startwerte der Rückrechnung

`processed_rueckrechnung.py` liest die Startwerte der fünf Basisjahre der Rückrechnung (2015, 2017, 2019, 2021 und
2023) noch einmal aus den Originaldateien und vergleicht sie mit den Zahlen in `parameters/scenarios/rueckrechnung_*.yaml`:
Betriebsrechnung und AHV-pflichtiges Einkommen des BSV (über die Referenzwerte in `validation/reference/`, weil die
BSV-Dateien nur lokal liegen), die Renten im Dezember aus den zwei Würfeln `px-x-1305000000_101` und `_103`, die
Erwerbstätigen nach Aufenthaltsstatus aus der Erwerbstätigenstatistik. Es prüft auch, dass die Fundstelle jedes Werts die
gelesene Zelle oder das Jahr nennt. Mit `--check` vergleicht es nur; ohne Argument schreibt es die Zahlen, die abweichen,
zurück (Zeilen `value:` und `path:`; Kommentare, Quellen und Begründungen bleiben).

## Vergleich mit main

`key_results.py` schreibt die Schlüsselgrössen eines Stands des Modells (Bevölkerung, Beiträge, Ausgaben, Einnahmen,
Umlageergebnis, Fonds für die Szenarien Basis, Tief und Hoch) in eine CSV-Datei. Die CI ruft es für den Stand des Pull
Requests und für `main` auf und vergleicht beide Dateien mit `uv run ahv compare`
([Entscheid G-4.5 (Verschiebung der Ergebnisse in jedem Pull Request)](../docs/entscheidungen/G-4-pruefung-und-freigabe.md#g-4-5)).
Aufruf: `uv run python scripts/key_results.py OUT.csv`.

`vergleich_mit_main.py` prüft, ob eine Änderung, die keine Zahl verschieben soll, alle Szenarien bitgleich lässt:
Basis, Tief, Hoch und jede Szenariodatei (ohne die Eingaben der Prüfung an der Vergangenheit) laufen einmal mit dem
Code und den Dateien eines anderen Checkouts und einmal mit diesem; jede Spalte der Jahrestabelle muss genau gleich
sein. Aufruf: `git worktree add ../ahv-main origin/main`, dann
`uv run python scripts/vergleich_mit_main.py ../ahv-main`.

`prognosen.py` legt die Prognose dieser Version (Basisfall, Jahre nach dem Basisjahr, neun Grössen) als
`validation/prognosen/v<Haupt>.<Neben>.csv` ab und schreibt `treffsicherheit.csv`, die abgelegten Prognosen gegen die
beobachteten Werte aus `validation/reference/`. Mit `--check` schreibt es nichts und meldet, ob beide Dateien dem Lauf
entsprechen ([Entscheid V-1.6](../docs/entscheidungen/V-1-grundsaetze.md#v-1-6)). Aufruf:
`uv run python scripts/prognosen.py`.

## Prüfung an der Vergangenheit

`processed_vergangenheit.py` schreibt sechs Tabellen nach `data/processed/hindcast/`: Bevölkerung am 31. Dezember und
Erwerbsquoten in Köpfen und in Vollzeitäquivalenten der Referenzszenarien A-00-2015 und A-00-2020 des BFS, Zelle für
Zelle aus den Würfeln der Jahrgänge (`bfs_szenarien_2015_*`, `bfs_szenarien_2020_*`).
`vergangenheit_eingaben.py` schreibt die Eingabedateien `parameters/scenarios/vergangenheit_<Jahr>.yaml`: Teuerung,
Lohnindex und Strukturfaktor der Fassung des BSV, Lebenserwartung des BFS-Jahrgangs und die Minimalrente der
Verordnungen bis Ende des Startjahres, alles aus den Originalen gelesen (Entscheid V-3.1). Beide prüfen mit `--check`.

`vergangenheit_nebenrechnungen.py` rechnet, wie viel eine andere Wahl neben dem Testplan ausmachen würde, und schreibt
`validation/vergangenheit_nebenrechnungen.yaml`. Das Kapitel «Validierung» nimmt seine Zahlen von dort. Mit `--check` vergleicht es nur.

`externe_modelle.py` stellt die Ausgaben 2040 von zwei externen Modellen, Demografik und KOF, neben OpenAHV mit denselben Annahmen (Kapitel
«Validierung», Entscheid D-4.6). Es schreibt nichts und gibt die Zahlen aus. Ein Test hält sie gegen die Texte.

## Prüfung des Repos

`pruefe_links.py` prüft jeden Verweis zwischen den Texten des Repos, auch die Sprungmarken.

`pruefe_spuren.py` sucht in allen Textdateien nach Wörtern aus einer Liste, die ausserhalb des Repos liegt, zum Beispiel vor einer Veröffentlichung.

`vergleich_zweier_staende.py` vergleicht zwei Stände des Repos: zuerst jede Datei, dann jede Szenariodatei mit `vergleich_mit_main.py`.

`messung_webseite.js` misst die Seite «Selbst rechnen» im Browser: Wörter im ersten Bildschirm, Abstand bis zur Grafik und ob sie beim Scrollen sichtbar bleibt.

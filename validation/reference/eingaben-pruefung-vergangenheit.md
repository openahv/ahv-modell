# Eingaben der Prüfung an der Vergangenheit und seit wann es sie gibt

Diese Tabelle gehört zu
[Entscheid V-1.5 (Frühestes Startjahr der Prüfung an der Vergangenheit)](../../docs/entscheidungen/V-1-grundsaetze.md#v-1-5). Sie nennt jede amtliche Statistik, die ein Lauf der
Rückrechnung (`parameters/scenarios/rueckrechnung_<Jahr>.yaml`) und der Prognose mit dem damaligen Wissen
(`parameters/scenarios/vergangenheit_<Jahr>.yaml`) liest, und das erste Jahr, ab dem es sie gibt. Daraus folgt das
früheste Basisjahr, ab dem sich das Modell an der Vergangenheit prüfen lässt.

## Wie die Liste entstanden ist

- **Aus dem Code.** Die Läufe `rueckrechnung_2015` und `vergangenheit_2015` (Recht von damals) wurden gerechnet, und
  jeder Zugriff von `run()` auf einen Parameter, eine Tabelle und einen Vorjahreswert wurde aufgezeichnet. Danach wurde
  jede gelesene Grösse um 1 Prozent verschoben: Die Tabelle nennt nur, was Ausgaben, Einnahmen ohne Kapitalertrag,
  Umlageergebnis oder Fonds 2016–2025 ändert, und dazu, was über sein Profil wirkt (Hilflosenentschädigung nach
  Altersklasse, Erwerbsquoten in Vollzeitäquivalenten, Minimalrente der Vorjahre). Was nur nach 2025 wirkt (Zuschlag der
  Grenzgänger, Rentenskalen) oder von der Ist-Bevölkerung ersetzt wird (Geburten, Wanderung, Bevölkerungsszenarien
  2025), fehlt.
- **An der Quelle.** «Datei geöffnet» heisst: Das Jahr ist in der Originaldatei abgelesen (die Dateien des Modells
  liegen mit Prüfsumme in `data/raw/` oder kommen mit `uv run ahv update-data` nach `data/raw-local/`). «Katalog» heisst:
  nur aus der Beschreibung des Herausgebers. Ein anderes KI-Modell hat die Engpässe und die übrigen Zeilen an den Quellen
  nachgeprüft; seine Korrekturen sind eingearbeitet.
- **«maschinenlesbar ab»** heisst Excel, CSV oder Datenwürfel; **«überhaupt ab»** schliesst PDF und Jahrbuch ein.

Was das Basisjahr `s` an Jahren davor braucht, steht im Code:

| Stelle im Code | braucht | Folge |
|---|---|---|
| `benefits/pension_level.py`, `ageing_pairs` ([Entscheid C-3.8](../../docs/entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-8)) | zwei Paare aufeinanderfolgender Dezember vor `s` ohne Rentenanpassung, Altersrenten nach Einzelalter | bei Anpassungen in ungeraden Jahren die Jahre `s − 4` bis `s − 1` |
| `benefits/other_expenditure.py` ([Entscheid C-7.1](../../docs/entscheidungen/C-7-hilflosenentschaedigung-und-uebrige-ausgaben.md#c-7-1)) | Hilflosenentschädigung nach Altersklasse im Basisjahr | Jahr `s` |
| `finance/__init__.py`, Prüfung der Mehrwertsteuer-Punkte | Punkte der AHV im Basisjahr grösser als null | `s ≥ 1999` |
| `reference_age.py`, `reference_age_by_cohort` ([Entscheid C-1.1](../../docs/entscheidungen/C-1-rentenalter-und-rentenbezug.md#c-1-1)) | alle Frauen bis Jahrgang 1960 mit Referenzalter 64 | stimmt, wenn nach `s` nur Jahrgänge ab 1942 ins Referenzalter kommen: `s ≥ 2005` |
| `finance/fund.py`, `carry_fund_forward` | der Fonds ändert sich nur um das Betriebsergebnis | einmalige Buchungen ins Kapital (2007, 2011) fehlen: ohne Ergänzung `s ≥ 2011` |
| `hindcast.py`, `trends_until` (nur Prognose mit dem damaligen Wissen, [Entscheid V-3.7](../../docs/entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-7)) | Renten nach Wohnsitz `s − 10` bis `s`, mittlere Altersrente der 65-Jährigen `s − 5` und `s` | mit den Würfeln des BFS `s ≥ 2011` |

## Startwerte und Vergleich: Finanzen der AHV

| Grösse im Modell | wofür | Statistik (Herausgeber) | maschinenlesbar ab | überhaupt ab | Brüche | Fundstelle | Stand |
|---|---|---|---|---|---|---|---|
| `expenditure_start`, `ordinary_pensions_start`, `helplessness_allowance_start`, `vat_revenue_ahv_start`, `casino_levy_start`, `other_revenue_start`, `fund_start`; Vergleich 2016–2025 | Startwerte der Module C und D; Ist zum Vergleich | Finanzen der AHV im Detail, Tabelle AHV 2.2 der Sozialversicherungsstatistik (BSV) | 1948 (Ausgaben, ordentliche Renten, Kapital); Hilflosenentschädigung 1969; Rückerstattungsforderungen 1964; Regress 1980; Mehrwertsteuer 1999; Spielbankenabgabe 2000 | wie maschinenlesbar | laut Fussnoten (Textfelder des Blatts): 1.5.2002 Renten statt Pauschalabfindungen (bilaterale Verträge); 2003 Kosten der Vermögensverwaltung unter den Verwaltungskosten statt im Kapitalertrag; 2007 Anteil am Nationalbankgold 7038 Mio. Franken ins Kapital; 2008 Kantone fallen weg (Neugestaltung des Finanzausgleichs); 1.1.2011 Übertrag von 5000 Mio. Franken an den neuen IV-Fonds; 2025 neue Rechnungslegung, 2024 in beiden Fassungen | [AHV_AVS_2.xlsx](https://www.bsv.admin.ch/dam/de/sd-web/UpSxJmNJRtKo/AHV_AVS_2.xlsx), Blatt «AHV_AVS_2.2», Zeilen 4–51, Jahre in Zeile 3 | Datei geöffnet |
| Vergleich: Betriebsrechnung in Kurzform | Ist zum Vergleich | Finanzen der AHV 1948–2025, T 13.04.01.01 (BFS, aus der Tabelle AHV 2.2) | 1948 | 1948 | wie AHV 2.2 | [Asset 36530134](https://www.bfs.admin.ch/asset/de/36530134) | Datei geöffnet |
| `iv_debt_to_ahv` | Fonds ohne Ertrag auf der Schuld der IV ([Entscheid D-2.2](../../docs/entscheidungen/D-2-fonds-und-anlageergebnis.md#d-2-2)) | Finanzen der IV im Detail, Tabelle IV 2.2 (BSV), Zeile «IV-Schulden bei AHV» | 1960 | 1960 | Vorzeichen: bis 1973 und 1990–1992 Guthaben der IV; sonst Verlustvortrag der IV im gemeinsamen Fonds, bis 2010 jedes Jahr höher (2010 und 2011: 14 943,8 Mio. Franken); seit 1.1.2011 eigener IV-Fonds (Zeile 68: Kapitaltransfer 5000 Mio. Franken); ab 2012 Rückzahlung. Zinsen: bis 2010 zulasten der IV, 2011–2017 vom Bund getragen, ab 2018 wieder von der IV | [IV_AI_2.xlsx](https://www.bsv.admin.ch/dam/de/sd-web/EWaO6E9LLkrf/IV_AI_2.xlsx), Blatt «IV_AI_2.2», Zeile 69 | Datei geöffnet |
| `ahv_income_start` | Beiträge (Modul B) | Gesamtwirtschaftliche Rahmendaten, Tabelle VW 3 (BSV), Zeile «AHV-pflichtiges Einkommen» | 1948, 1950, 1955, jährlich ab 1960 | wie maschinenlesbar | – | [VW_EC_3.xlsx](https://www.bsv.admin.ch/dam/de/sd-web/Mlap13IVaG9b/VW_EC_3.xlsx), Blatt «VW_EC_3», Zeile 11 | Datei geöffnet |

## Renten und Hilflosenentschädigung (AHV-Statistik)

| Grösse im Modell | wofür | Statistik (Herausgeber) | maschinenlesbar ab | überhaupt ab | Brüche | Fundstelle | Stand |
|---|---|---|---|---|---|---|---|
| `old_age_pensions_abroad_*`, `old_age_pension_sum_abroad_*`, Summen der Witwen-, Witwer-, Waisen-, Kinder- und Zusatzrenten | Startwerte Modul C nach Wohnsitz; Trends der Renten im Ausland (Prognose mit dem damaligen Wissen) | (1) Renten im Dezember nach Rentenart und Wohnsitzstaat, seit 1948 (BSV); (2) Würfel px-x-1305000000_101 (BFS, Daten des BSV), auch nach Staatsangehörigkeit | (1) 1948, 1970–1974 ohne Werte; (2) 2001 | 1948 | bis 2000 Ehepaarrenten im Bestand; seit 1.1.2001 nur Einzelrenten (10. AHV-Revision); Witwerrenten seit 1997; Stichmonat in (1) nicht immer Dezember: bis 1994 März, 1995–2000 Januar (gleich wie die Rentensummen des BFS, je-d-13.04.01.02) | (1) [AHV_Bez_RentSum_RentDurch_D.xlsx](https://www.bsv.admin.ch/dam/de/sd-web/kYfGwzgUUdyA/AHV_Bez_RentSum_RentDurch_D.xlsx), Blatt «1», Jahre in Zeile 3; (2) [Asset 36569357](https://statistik.admin.ch/de/asset/36569357) | Datei geöffnet |
| `old_age_pensions_switzerland`, `old_age_pension_sums_switzerland` (Tabellen), `old_age_pensions_early_*`, `old_age_pension_sum_early_*` | Altersfaktoren aus zwei Dezember-Paaren vor dem Basisjahr, Rentenniveau nach Alter, Trend der Neurenten | Würfel px-x-1305000000_103 (BFS, Daten des BSV), Altersrenten in der Schweiz nach Einzelalter 65 bis 100 und mehr; jüngere nur als Summe (Würfel _101 minus Würfel _103, 2001: 79 564 Renten) | **Dezember 2001** | einzelne Querschnitte als PDF der AHV-Statistik: 1994 und 2004 (Ausgabe 2004, Tabelle T4), 1998 und 2008 (Ausgabe 2008, Tabelle T4); nie zwei aufeinanderfolgende Jahre | Stichmonat der Querschnitte nicht einheitlich, im Würfel Dezember | [Asset 36569354](https://statistik.admin.ch/de/asset/36569354); AHV-Statistik 2004: BFS-Asset 342151, S. 45, T4; AHV-Statistik 2008: BFS-Asset 346600, S. 21, T4 | Datei geöffnet |
| `helplessness_allowance_sums` | Profil der Hilflosenentschädigung nach Altersklasse im Basisjahr | Würfel px-x-1305000000_202 (BFS, Daten des BSV) | **2009** | Januar 2004 und Januar 2008 als PDF (Tabelle T11) | Stichtag Januar, ab 2009 Dezember | [Asset 36569359](https://statistik.admin.ch/de/asset/36569359); BFS-Assets 342151 und 346600, T11 | Datei geöffnet |
| `minimum_pension` (Zeitpfad und Vorjahre) | Rentenhöhe; Wahl der Jahrespaare ohne Anpassung | Entwicklung der Renten, Tabelle AHV 5.1 (BSV); Verordnungen über Anpassungen an die Lohn- und Preisentwicklung (Fedlex, SR 831.108) | 1948 | 1948 | Anpassungen 1990, 1992, 1993, dann alle zwei Jahre in ungeraden Jahren bis 2015, danach 2019, 2021, 2023, 2025 | [AHV_AVS_5.1.xlsx](https://www.bsv.admin.ch/dam/de/sd-web/T7tMdXHL93P7/AHV_AVS_5.1.xlsx), Blatt «AHV_AVS_5.1», Zeile 4 | Datei geöffnet |
| `ahv_income_share_men`, `early_withdrawals_cohort_*` | Aufteilung der Einkommen nach Geschlecht; Vorbezug je Jahrgang | AHV-Statistik (BSV) | nicht maschinenlesbar | Einkommen nach Geschlecht ab 1999 (Die AHV-Einkommen 1999, Tab. A1); Vorbezug Männer ab 1999, Frauen ab 2007 (Bericht «Vorbezug der Altersrente», 2014, Tab. 1) | jeder Lauf nimmt den Wert des Basisfalls (eine Annahme, kein Zeitpfad) | [AHV-Statistik 2025](https://www.bsv.admin.ch/dam/de/sd-web/mPTCwJdi8uqN/ahv_stat_2025_d.pdf), S. 6 | Datei geöffnet |

## Bevölkerung und Erwerb

| Grösse im Modell | wofür | Statistik (Herausgeber) | maschinenlesbar ab | überhaupt ab | Brüche | Fundstelle | Stand |
|---|---|---|---|---|---|---|---|
| `population_observed` | Ist-Bevölkerung jedes Jahres statt Modul A | Ständige Wohnbevölkerung nach Geschlecht und Alter, Würfel px-x-0102030000_101 (BFS) | 1860, Einzelalter bis «99 Jahre und mehr» | 1860 | bis 1980 Schätzungen, 1981–2010 ESPOP, danach STATPOP: zählt auch Personen im Asylprozess mit mindestens zwölf Monaten Aufenthalt; einen Übergang beziffert das BFS nicht | [Asset 36733990](https://statistik.admin.ch/de/asset/36733990) | Datei geöffnet |
| `life_expectancy_at_birth_*` (beobachtet) | Treiber der Hinterlassenenrenten über die Sterblichkeit | Lebenserwartung (BFS) | in der Datei des Modells jährlich ab 2014, davor 1981, 1985 … 2010; jährlich ab 1876 in der Tabelle su-d-01.04.02.02.06 | 1876 | – | [Asset 36837725](https://statistik.admin.ch/de/asset/36837725); [Asset 36837721](https://www.bfs.admin.ch/asset/de/36837721) | Datei geöffnet; Tabelle ab 1876: Katalog |
| `labour_force_participation`, `labour_force_participation_fte` | Erwerbspersonen und Erwerbsvolumen (Modul B) | Erwerbsquoten nach Einzelalter, Arbeitskräfteerhebung SAKE (BFS) | Mittel 1991–1995 (in Vollzeitäquivalenten ab 1996–2000), dann 2001–2005, 2006–2009, 2010–2011, 2012–2014 … | wie maschinenlesbar | bis 2009 2. Quartal, ab 2010 Jahresmittel; das BFS nennt einen Bruch 2009/2010; weiterer Bruch 2020/2021 (Befragung über mehrere Kanäle) und Revision im Juli 2024 | [Asset 32011318](https://www.bfs.admin.ch/asset/de/je-d-03.02.01.07.01.01), Blätter «Erwerbsquoten» und «Erwerbsquoten in VZÄ» | Datei geöffnet |
| `cross_border_commuters_*`, `short_term_residents_*` | Grenzgänger und Kurzaufenthalter (Modul B) | Erwerbstätigenstatistik ETS (BFS) | 1991 | 1991 | Erwerbstätige nach ILO ab 1991 (Bruch 1990/91); Grenzgänger bis zum 1. Quartal 1995 aus dem Zentralen Ausländerregister, ab dem 2. Quartal 1995 aus der Grenzgängerstatistik (Fussnote 2 der Datei) | [Asset 36890725](https://www.bfs.admin.ch/asset/de/je-d-03.02.01.06), Blatt «Jahreswerte», Zeilen 28, 29, 41, 42 | Datei geöffnet |

## Preise, Löhne, Wachstum

| Grösse im Modell | wofür | Statistik (Herausgeber) | maschinenlesbar ab | überhaupt ab | Brüche | Fundstelle | Stand |
|---|---|---|---|---|---|---|---|
| `inflation`; Umrechnung des Ist in Preise einer Fassung | Teuerung, Rentenindex | Landesindex der Konsumentenpreise (BFS) | Index 1914, Jahresteuerung 1915 | 1914 | – | [cc-d-05.02.08](https://www.bfs.admin.ch/asset/de/cc-d-05.02.08), Blatt «Index_y» | Datei geöffnet |
| `real_wage_growth` | Reallöhne, Rentenindex | Lohnindex, Tabelle T 39 (BFS) | 1942 (Index 1939 = 100) | 1939 | – | [je-d-03.04.03.02.01](https://www.bfs.admin.ch/asset/de/je-d-03.04.03.02.01), Blätter «1942-1975» bis «2010-2025» | Datei geöffnet |
| `vat_real_growth` (Rückrechnung) | Mehrwertsteuer wächst wie das nominale BIP ([Entscheid D-1.2](../../docs/entscheidungen/D-1-einnahmen.md#d-1-2)) | BIP, lange Serie (BFS) | 1948 | 1948 | 1995–2024 revidiert, davor zurückgerechnet | [je-d-04.02.01.08](https://www.bfs.admin.ch/asset/de/je-d-04.02.01.08) | Datei geöffnet |

## Gesetz (Zeitpfade)

| Grösse im Modell | Recht | gilt ab | mit Zeitpfaden abbildbar? | Fundstelle |
|---|---|---|---|---|
| `contribution_rate_employee`, `contribution_rate_employer` | 4,2 Prozent je Seite bis 2019, 4,35 Prozent ab 2020 | laufend | ja | AHVG Art. 5 Abs. 1 und Art. 13 (Stand 1.1.2015, `ahvg_2015`); AS 2019 2395 |
| `federal_contribution_rate` | öffentliche Hand in Prozent der Ausgaben: 1999–2007 Bund 16,36 und Kantone 3,64; ab 2008 Bund 19,55, Kantone keine; ab 2020 20,2 | laufend | ja, Bund und Kantone als ein Satz | AHVG Art. 103 (Fassung vom 19.3.1999: 16,36 und 3,64; AS 2007 5779: 19,55; die 20,2 Prozent nennt die Botschaft BBl 2019 6305 und das Gesetz erst ab 2024); Tabelle AHV 2.2, Zeilen 6 und 13 (Bund 2005: 5125, Kantone 1140 von 31 327 Mio. Franken Ausgaben) |
| `vat_*` | Mehrwertsteuer für die AHV: ein Punkt, 83 Prozent an die AHV; ab 2020 ganz; ab 2024 dazu 0,4 Punkte | **1.1.1999** | ja ab 1999; vor 1999 bricht das Modell ab (null Punkte im Basisjahr) | SR 641.203 (AS 1998 1803) |
| `reference_age_women_cohort_1960` und Übergang | Rentenalter der Frauen 62, ab 1.1.2001 63, ab 1.1.2005 64; daraus abgeleitet: Jahrgänge bis 1938 mit 62, 1939–1941 mit 63 (2002–2004), ab 1942 mit 64 (ab 2006) | 1.1.2001 und 1.1.2005 | ja ab Basisjahr 2005; davor braucht es einen zweiten Übergang nach Jahrgang | AS 1996 2466, Schlussbestimmungen lit. d Abs. 1 |
| Einzelrenten mit Plafonierung, Witwerrente, Vorbezug | 10. AHV-Revision; laufende Ehepaar-Altersrenten «vier Jahre nach dem Inkrafttreten», also auf den 1.1.2001, durch Einzelrenten ersetzt; Vorbezug Männer ab 1997 ein Jahr, ab 2001 zwei, Frauen ab 2001, für Frauen bis Jahrgang 1947 mit halbem Kürzungssatz (bis 2009) | 1.1.1997, Bestand ab 2001 | ja ab Bestand 2001; davor andere Mechanik (Ehepaarrenten) | AS 1996 2466, Schlussbestimmungen lit. c Abs. 5 und lit. d Abs. 2–3 |
| Rentenanpassung (Mischindex) | Mittel aus Lohn- und Preisindex, in der Regel alle zwei Jahre | 1979 | ja | AHVG Art. 33ter (AS 1978 391) |
| Fonds und Schuld der IV | gemeinsamer Fonds bis 2010; ab 1.1.2011 eigener IV-Fonds mit 5000 Mio. Franken aus dem AHV-Fonds | 1.1.2011 | nein: eine einmalige Buchung ins Kapital kennt das Modell nicht | SR 831.27 Art. 2 Abs. 1 (AS 2010 3835; in Kraft 1.1.2011, AS 2010 3839); Tabelle AHV 2.2, Fussnote |

## Annahmen statt Statistik

| Grösse im Modell | was gilt in der Prüfung |
|---|---|
| `structural_factor_*` | Rückrechnung: Annahme mit dem Wert des BSV ab 2026, weil das BSV für Ist-Jahre keinen Strukturfaktor veröffentlicht ([Entscheid V-2.1](../../docs/entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-1)); Prognose mit dem damaligen Wissen: «Strukturwandel» der Fassung (in den Fassungen ab 2009) |
| `fund_real_return` | Annahme des Modells, nicht die erzielte Rendite |
| `contribution_calibration`, `pension_calibration` | am Basisjahr 2025 bestimmt, in jedem Lauf gleich ([Entscheid V-1.4](../../docs/entscheidungen/V-1-grundsaetze.md#v-1-4)) |
| Trends der Neurenten und der Renten im Ausland | Rückrechnung: Basisfall; Prognose mit dem damaligen Wissen: mit Daten bis zum Startjahr geschätzt |

## Nur für die Prognose mit dem damaligen Wissen

| Eingabe | Statistik (Herausgeber) | maschinenlesbar ab | überhaupt ab | Brüche | Fundstelle | Stand |
|---|---|---|---|---|---|---|
| Bevölkerung nach Einzelalter und Geschlecht im Szenario des Jahrgangs | Szenarien zur Bevölkerungsentwicklung (BFS) | **Jahrgang 2015** (Würfel px-x-0104000000_102, publiziert 22.6.2015, Bestand ab 1.1.2015) | Jahrgang 2010 nur das Referenzszenario (mit B-00 und C-00) als PDF, in Fünfjahresgruppen für 2005, 2010, 2015, 2020, dann alle zehn Jahre; Jahrgang 2005 online nur als Zusammenfassung | Jahrgang 2010: Zielbevölkerung nach ESPOP; die Varianten, mit denen das BSV 2011–2014 rechnet, stehen nicht im PDF | [Jahrgang 2015](https://dam-api.bfs.admin.ch/hub/api/dam/assets/329270/master); [Jahrgang 2010](https://dam-api.bfs.admin.ch/hub/api/dam/assets/347597/master), Anhang S. 73–80 | Jahrgang 2015: Datei geöffnet; Jahrgang 2010: PDF geöffnet |
| Erwerbsquoten nach Einzelalter im Szenario des Jahrgangs | Szenarien zur Erwerbsbevölkerung (BFS) | **Jahrgang 2015** (Würfel px-x-0301000000_101, Jahre 2014–2065) | Jahrgang 2010 nur als Grafik nach Alter (2009 und 2060) | – | [Jahrgang 2015](https://dam-api.bfs.admin.ch/hub/api/dam/assets/329282/master) | Datei geöffnet |
| Lebenserwartung bei Geburt im Szenario | Szenarien (BFS), Ziffern und Indikatoren | Jahrgang 2015 (px-x-0104000000_103) | Jahrgang 2010 nur die Hypothese für 2060 | – | [Asset 329274](https://dam-api.bfs.admin.ch/hub/api/dam/assets/329274/master) | Datei geöffnet |
| Fassung der Finanzperspektiven mit demselben letzten Ist-Jahr, mit Lohnindex, Preisen und Strukturwandel | Archiv der Finanzperspektiven der AHV (BSV) | Fassung 2008 (Ist 2007), dann jedes Jahr, je zu Preisen des Fassungsjahres; Strukturwandel ab Fassung 2009 | wie maschinenlesbar | Szenario des BFS: Fassungen 2008–2010 Jahrgang 2005, 2011–2014 Varianten des Jahrgangs 2010 nach dem Wanderungssaldo, ab 2015 A-00-2015; Horizont 2025 bis 2045 je nach Fassung | [Finanzen der AHV, Archiv](https://www.bsv.admin.ch/de/finanzen-ahv) | Datei geöffnet |
| Minimalrente der bis zum Startjahr beschlossenen Verordnungen | Verordnungen über Anpassungen (Fedlex, SR 831.108) | jede Anpassung | – | – | [Fedlex](https://www.fedlex.admin.ch/eli/oc/2026/542/de) | Text geöffnet |

# B-4 Beiträge

Teil von [B Erwerb und Beiträge](README.md#b-erwerb-und-beitraege). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Diese Entscheide legen fest, wie das Modell aus
den AHV-pflichtigen Einkommen die Beiträge rechnet: die Formel und ihr Startwert, der Freibetrag nach dem
Referenzalter, der einzige Kalibrierungsfaktor und warum es ohne Verteilung der Einkommen auskommt. Der Vergleich der
Beiträge mit dem BSV steht in [Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](D-4-abgleich-mit-dem-bsv.md#d-4-1).

<a id="b-4-1"></a>

## B-4.1 Beiträge aus den AHV-pflichtigen Einkommen

**Frage:** Wie rechnet das Modell die Beiträge der Versicherten und der Arbeitgebenden?

**Entscheid:** Die Beiträge sind Kalibrierungsfaktor mal Beitragssatz mal AHV-pflichtige Einkommen, gestartet mit dem
Einkommen 2025 des BSV, das Selbstständige und Nichterwerbstätige schon enthält.

1. $C(t) = \kappa_C\,\tau(t)\,L(t)$ mit $L$ = AHV-pflichtige Einkommen und $\tau$ = Satz der Arbeitnehmenden plus jener
   der Arbeitgebenden (8,7 Prozent).
2. Die Einkommen wachsen je Geschlecht mit Erwerbsvolumen, Lohnindex und Strukturfaktor; der Freibetrag nach dem
   Referenzalter geht davon ab. Das Erwerbsvolumen eines Jahres ist das Mittel zweier Jahresenden
   ([Entscheid C-5.8 (Jahresbeträge aus zwei Jahresenden)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-8)).
3. Einen eigenen Term für Selbstständige und Nichterwerbstätige gibt es im Basisfall nicht. Eine unsichere Annahme schaltet ihn ein
   ([Entscheid L-3.6 (Unsichere Annahmen mit einem zweiten Wert)](L-3-sensitivitaet-und-unsicherheit.md#l-3-6)).

**Begründung:** Die AHV erhebt ihre Beiträge als festen Prozentsatz des massgebenden Einkommens, ohne Obergrenze
(Art. 5 und 13 AHVG). Die Summe der Beiträge folgt darum direkt aus der Summe der Einkommen; eine Verteilung braucht
es nicht ([Entscheid B-4.4 (Ohne Einkommensverteilung)](B-4-beitraege.md#b-4-4)). Startwert ist das AHV-pflichtige
Einkommen 2025 der Sozialversicherungsstatistik des BSV, 454’171 Mio. Franken. Es enthält laut seiner Fussnote die
Einkommen der Arbeitnehmenden und der Selbstständigerwerbenden, das beitragsäquivalente Einkommen der
Nichterwerbstätigen und die Kurzarbeits- und Schlechtwetterentschädigungen. Von dort wächst es mit dem Erwerbsvolumen
([Entscheid B-2.1 (Erwerbsquoten aus den Szenarien des BFS)](B-2-erwerbstaetige.md#b-2-1),
[Entscheid B-3.1 (Grenzgängerinnen und Grenzgänger)](B-3-grenzgaenger-und-kurzaufenthalter.md#b-3-1)), dem Lohnindex
([Entscheid B-1.1 (Reales Lohnwachstum als Eingabe)](B-1-loehne.md#b-1-1)) und dem Strukturfaktor
([Entscheid B-1.2 (Strukturfaktor je Geschlecht bis 2040)](B-1-loehne.md#b-1-2)).

Selbstständige zahlen höchstens 8,1 Prozent und auf tiefen Einkommen weniger (Art. 8 AHVG), Nichterwerbstätige einen
Betrag nach Vermögen und Renteneinkommen (Art. 10 AHVG). Was sie zahlen, ist veröffentlicht: 2025 zusammen 2’110 Mio. Franken, 5,4 Prozent der
Beiträge an die AHV. Nach den Meldungen der Ausgleichskassen kommen davon gut drei Viertel von den Selbstständigen (rund 1,6 Milliarden) und knapp ein Viertel von den
Nichterwerbstätigen (rund 0,5 Milliarden Franken). Einen eigenen Term hat der Basisfall trotzdem nicht: Das BSV wendet den Strukturfaktor auf alle Beiträge an, und
offen ist, woran es ihn misst. Wie die Beiträge der zwei Gruppen weiter wachsen, nennt keine Projektion. Bleiben jene der Selbstständigen bis 2040 in Franken
gleich und wachsen jene der Nichterwerbstätigen um 3 Prozent pro Jahr, liegt der Fonds 2040 um 7,1 und 2070 um 38,5 Prozentpunkte einer Jahresausgabe tiefer
(Entscheid L-3.6). Ihre tieferen Sätze und ihr Anteil im Startjahr stecken im Kalibrierungsfaktor
([Entscheid B-4.3 (Kalibrierungsfaktor der Beiträge)](B-4-beitraege.md#b-4-3)); danach wachsen ihre Einkommen wie die
Löhne. Verschiebt sich ihr Anteil, verschiebt sich auch der richtige Faktor, um 0,07 Prozent, wenn der Anteil der Selbstständigen an den Einkommen um einen
Prozentpunkt steigt. Das ist ein Streitpunkt im Kapitel
[«Unklarheiten und Streitpunkte»](../methodenbericht/unklarheiten.qmd#sec-weitere-unklarheiten).

Die Einkommen fliessen über das ganze Jahr, die Bestände der Bevölkerung und der Erwerbsquoten zählen am
31. Dezember. Bis Version 1.0 nahm das Modell für Renten und Beiträge den Bestand am Jahresende. Seit Version 2.0
gilt für beide das Mittel zweier Jahresenden.

**Quellen:**

- `bsv_svs_2026_rahmendaten` (BSV, Sozialversicherungsstatistik, Gesamtwirtschaftliche Rahmendaten), Fundstelle: Blatt
  «VW_EC_3», Zelle CD11 (AHV-pflichtiges Einkommen 2025) mit Fussnote 4 (Abgrenzung).
- `ahvg_2026` (AHVG, Stand 1.1.2026), Fundstelle: Art. 5 Abs. 1 (4,35 Prozent der Arbeitnehmenden), Art. 13 (gleich
  viel der Arbeitgebenden), Art. 8 Abs. 1 (Selbstständige), Art. 10 (Nichterwerbstätige).
- `compenswiss_geschaeftsbericht_2025` (compenswiss, Geschäftsbericht 2025), Fundstelle: S. 72, Zeile «Persönliche Beiträge» (AHV 2025
  2’110,2 Mio. Franken).
- `bsv_ahv_beitraege_2021_2025` (BSV, Durchführung der AHV, Tabelle 3), Fundstelle: Blatt «2025», Zelle F7 und G7 (Selbstständige 76,5
  Prozent, Nichterwerbstätige 23,5 Prozent der persönlichen Beiträge an AHV, IV und EO).

**Verworfene Alternativen:**

- Ein eigener Term für Selbstständige und Nichterwerbstätige im Basisfall: Startwerte gibt es, aber keine Projektion des Wachstums. Das BSV wendet seinen
  Strukturfaktor auf alle Beiträge an (siehe Begründung).
- Start bei der Lohnsumme der Arbeitnehmenden allein: Die Selbstständigen und Nichterwerbstätigen fehlten im
  Wachstum.
- Erwerbsvolumen am 31. Dezember (bis Version 1.0): Der Lohn fliesst über das ganze Jahr. Die Beiträge der letzten Jahre trennen die
  zwei Wege nicht, bei den Renten entscheidet die Rechnung klar für das Mittel, und beide gehören zusammen.

**Wirkung:** Die Beiträge 2025 treffen die Betriebsrechnung (39’313 Mio. Franken) auf 0,01 Mio. Franken. Von 2025 bis
2040 wachsen sie nominal um 47,55 Prozent; die Faktoren, die sich dazu multiplizieren, sind Teuerung 14,72,
Reallohn 9,06, Strukturfaktor 6,39, Bevölkerung 6,07, Erwerbsquoten und Pensen 2,90, Grenzgänger und
Kurzaufenthalter 1,56 und Freibetrag 0,00 Prozent (Kapitel «Erwerb und Lohnsumme», Zerlegung des Wachstums, erzeugt von
`uv run ahv build-docs`). Gegen das Erwerbsvolumen am 31. Dezember liegen die Beiträge 2026 um 0,41 und 2040 um 0,18 Prozent tiefer und
2055 um 0,01 Prozent höher (Lauf im Test `test_mean_of_two_year_ends_lowers_the_first_contributions`,
`tests/test_labour_model.py`).

**Im Modell:** Parameter `ahv_income_start`, `contribution_rate_employee`, `contribution_rate_employer`,
`contribution_calibration`; Gleichungen @eq-lohnsumme und
@eq-beitraege im Kapitel «Erwerb und Lohnsumme»; Funktionen `gross_income_start`, `ahv_income` und `contributions` in
`src/ahv_model/labour/income.py`, `contribution_growth_factors` in `src/ahv_model/labour/decomposition.py`.

**Regler:** ja, `contribution_rate_employee` und `contribution_rate_employer` (je 3 bis 6 Prozent),
`ahv_income_start` (300’000 bis 600’000 Mio. Franken).

**Geprüft:** `tests/test_labour_model.py`, Tests `test_contributions_2025_equal_the_accounts` und
`test_growth_factors_multiply_to_the_growth_of_the_contributions`; `tests/test_labour_formulas.py`, Tests
`test_contributions_are_calibration_times_rate_times_income_of_both_sexes` und
`test_contributions_use_the_calibration_and_rate_of_each_year`. Gegen das BSV gilt ±1 Prozent je Jahr zu Preisen von
2025 als Prüfschwelle, keine Abnahmegrenze
([Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](D-4-abgleich-mit-dem-bsv.md#d-4-1)): Die Beiträge
liegen 2026 bis 2040 um −0,15 bis +1,10 Prozent neben dem BSV, in 14 von 15 Jahren innerhalb der Schwelle (Kapitel
«Erwerb und Lohnsumme», Abgleich mit dem BSV, erzeugt von `uv run ahv build-docs`); die Überleitung je Jahr steht in
[Entscheid D-4.4 (Überleitung je Jahr)](D-4-abgleich-mit-dem-bsv.md#d-4-4).

**Festgelegt von:** der KI (Claude). Die Beitragssätze selbst stehen im AHVG.

<a id="b-4-2"></a>

## B-4.2 Freibetrag nach dem Referenzalter

**Frage:** Wie berücksichtigt das Modell, dass erwerbstätige Rentnerinnen und Rentner nur auf einem Teil ihres
Einkommens Beiträge zahlen?

**Entscheid:** Das Modell zieht je erwerbstätige Person ab dem Referenzalter den Freibetrag von 16’800 Franken im Jahr
von den Einkommen ab, im Jahr des Referenzalters anteilig, und der Freibetrag bleibt nominal, bis die Verordnung ihn
ändert.

1. Anteil des Jahres ab dem Referenzalter: $\rho(d) = \min(1, \max(0, d + \tfrac{1}{2}))$ mit $d$ = Alter am
   31. Dezember minus Referenzalter des Jahrgangs.
2. Das gemessene Einkommen 2025 ist schon nach dem Freibetrag; vor dem Freibetrag wächst es wie die übrigen
   Einkommen, und der Freibetrag des Jahres geht davon ab.
3. Frei ist je Person höchstens das eigene Einkommen
   ([Entscheid B-4.5 (Einkommen unter dem Freibetrag nach dem Referenzalter)](B-4-beitraege.md#b-4-5)).

**Begründung:** Wer nach dem Referenzalter erwerbstätig ist, zahlt Beiträge nur auf dem Einkommen über dem Freibetrag;
im Jahr, in dem das Referenzalter erreicht wird, gilt er anteilig (Art. 4 Abs. 2 Bst. b AHVG, Art. 6quater AHVV). Wer
am 31. Dezember $a$ Jahre alt ist, ist in der Mitte des Jahres im Mittel $a$ Jahre alt; mit dem Referenzalter seines
Jahrgangs
ergibt sich der Anteil des Jahres ab dem Referenzalter in der einfachen Form $\rho(d)$. Wer im Jahr 65 wird, hat so im
Mittel ein halbes Jahr Freibetrag. Für die Frauen der Jahrgänge 1960 bis 1963 gilt das Referenzalter ihres Jahrgangs
(64 bis 64¾ Jahre). Der Freibetrag ist ein fester Betrag in Franken; das Modell lässt ihn nominal, weil ihn nur die
Verordnung ändert, und mit steigenden Löhnen wird er relativ kleiner.

Zwei Vereinfachungen sind ausgewiesen: Jede erwerbstätige Person nach dem Referenzalter hat nur einen Arbeitgeber (der
Freibetrag gilt je Arbeitgeber, Art. 6quater Abs. 1 AHVV) und verzichtet nicht auf den Freibetrag (Abs. 2, 3 und 5).
Grenzgänger und Kurzaufenthalter nach dem Referenzalter erhalten keinen Freibetrag. Es sind wenige: Ende 2025 waren 4’448
Grenzgänger 65 oder älter (Grenzgängerstatistik des BFS), ihr Freibetrag macht rund 0,02 Prozent der Einkommen aus.
Die genaue Form über die Geburtstage des Jahres und der Beginn im Folgemonat ändern die Beiträge in allen drei
Szenarien bis 2130 um weniger als ein Hundertstelprozent; darum gilt die einfache Form.

**Quellen:**

- `ahvv_2026` (AHVV, Stand 1.1.2026), Fundstelle: Art. 6quater Abs. 1 und 4, S. 8 (Freibetrag von 16’800 Franken im
  Jahr), Abs. 2, 3 und 5.
- `ahvg_2026` (AHVG, Stand 1.1.2026), Fundstelle: Art. 4 Abs. 2 Bst. b, S. 5 (Ermächtigung des Bundesrates).

**Verworfene Alternativen:**

- Genaue Form über die Geburtstage und Beginn im Folgemonat: ändert die Beiträge um weniger als ein
  Hundertstelprozent, bei mehr Rechnung.
- Freibetrag mit den Löhnen indexiert: widerspricht der Verordnung, die einen festen Betrag nennt.
- Referenzalter des Kalenderjahres statt des Jahrgangs: verfehlt die Übergangsjahrgänge der Frauen.

**Wirkung:** 2025 macht der Freibetrag 0,43 Prozent der Einkommen vor dem Freibetrag aus, rund 1’970 Mio. Franken
(Lauf im Test `test_allowance_of_working_pensioners_in_2025`, `tests/test_labour_model.py`). Weil er nominal bleibt,
trägt er von 2025 bis 2130 +0,32 Prozent zum Wachstum der Beiträge bei (Kapitel «Erwerb und Lohnsumme», Zerlegung des
Wachstums, erzeugt von `uv run ahv build-docs`).

**Im Modell:** Parameter `pensioner_allowance` (amtlich); Gleichungen @eq-freibetrag und @eq-lohnsumme im Kapitel
«Erwerb und Lohnsumme»; Funktionen `share_of_year_above` und `working_pensioners` in
`src/ahv_model/labour/participation.py`.

**Regler:** ja, `pensioner_allowance` (0 bis 50’000 Franken im Jahr).

**Geprüft:** `tests/test_labour_model.py`, Tests `test_allowance_uses_the_reference_age_of_each_cohort`,
`test_simple_share_of_the_year_changes_the_contributions_by_less_than_a_hundredth`,
`test_allowance_of_working_pensioners_in_2025` und `test_without_allowance_its_growth_factor_is_one`;
`tests/test_labour_formulas.py`, Tests `test_share_of_the_year_above_the_reference_age` und
`test_ahv_income_deducts_the_allowance_of_working_pensioners`.

**Festgelegt von:** der KI (Claude). Der Freibetrag selbst steht in Art. 6quater AHVV.

<a id="b-4-3"></a>

## B-4.3 Kalibrierungsfaktor der Beiträge

**Frage:** Wie trifft das Modell die gebuchten Beiträge im Startjahr?

**Entscheid:** Mit einem einzigen, zeitlich festen Faktor $\kappa_C$ = 0,994952: Beiträge 2025 laut Betriebsrechnung
geteilt durch 8,7 Prozent der AHV-pflichtigen Einkommen 2025.

1. Der Faktor gilt in allen Jahren und Szenarien gleich; in Szenariodateien hat er einen Wert, keinen Zeitpfad.
2. Er liegt unter 1, weil Selbstständige weniger zahlen und die neue Rechnungslegung zwei Posten abzieht, die im Einkommen 2025 fehlen.

**Begründung:** Die Formel der Beiträge setzt alle Einkommen mit dem vollen Satz an. Die Betriebsrechnung bucht aber
weniger: Die Selbstständigen zahlen tiefere Sätze, die Nichterwerbstätigen nach eigener Regel, und Rechnung und
Einkommensstatistik grenzen verschieden ab ([Entscheid B-4.1 (Beiträge aus den AHV-pflichtigen Einkommen)](B-4-beitraege.md#b-4-1)).
Der Faktor $\kappa_C = 39\,313{,}41 / (0{,}087 \cdot 454\,171{,}02)$ bringt das Modell im Basisjahr genau auf die
gebuchten Beiträge. So kalibrieren auch das BSV und andere Projektionen der Altersvorsorge: am letzten Ist-Jahr und
fest, nie am Verlauf einer fremden Projektion ([Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4)). Auf das Wachstum der
Beiträge wirkt er nicht, und die nötigen Lohnprozente hängen nicht davon ab, welches Einkommen 2025 gilt.

Der Abstand zu 1 hat zwei Teile. Ein dauerhafter Teil von 0,99688: So hoch lag das Verhältnis der Beiträge zum vollen
Satz der Einkommen im Mittel 2015 bis 2024 in der alten Rechnungslegung, von Jahr zu Jahr fast gleich. Er kommt zum grössten Teil vom tieferen Satz der
Selbstständigen. Und ein Rest von 0,99807, der nur 2025 vorkommt. Ihn erklären zwei Buchungen der neuen Rechnungslegung: Die Abgrenzung für Löhne, die noch nicht
abgerechnet sind, sank 2025 um 78,6 Mio. Franken, und die Rückstellung für Beitragsverluste kostete 7,2 Mio. Ohne beide ist das Verhältnis 2025 0,997125, 2024 war es in der
alten Rechnungslegung 0,997126. Daraus folgt wohl, dass das BSV das Einkommen 2025 aus den Beiträgen ohne diese Posten hochgerechnet hat. Das BSV sagt es nicht.

Der gebuchte Betrag bleibt der richtige Start, denn die Abgrenzung ordnet die Beiträge dem Jahr zu, in dem die Löhne verdient wurden, und das BSV startet beim selben Betrag. Die
Abgrenzung ist aber eine Schätzung, und sie sank, obwohl die Löhne stiegen. Wäre sie mit den Löhnen gewachsen, lägen die Beiträge aller Jahre rund 0,3 Prozent höher, der Fonds 2040
um 3,0 und 2070 um 10,7 Prozentpunkte einer Jahresausgabe. Diese Unsicherheit zeigt nur nach oben. Mehr dazu im Kapitel
[«Unklarheiten und Streitpunkte»](../methodenbericht/unklarheiten.qmd#sec-kappa-c). Die Prüfschwelle für
Kalibrierungsfaktoren an der Vergangenheit ist für diesen Faktor formal verletzt, weil das Verhältnis mit dem
Einkommenspfad der Rückrechnung schwankt; die Schwelle bleibt
([Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4)).

**Quellen:**

- `bfs_ahv_finanzen` (BFS, Finanzen der AHV 1948–2025), Fundstelle: Blatt «2020-2025», Zelle G9 (Beiträge der
  Versicherten und Arbeitgebenden 2025: 39’313,41 Mio. Franken).
- `bsv_svs_2026_rahmendaten` (BSV, Gesamtwirtschaftliche Rahmendaten), Fundstelle: Blatt «VW_EC_3», Zelle CD11
  (AHV-pflichtiges Einkommen 2025) und Zeile 11 (Einkommen 2015 bis 2024).
- `bsv_svs_2026_ahv_finanzen` (BSV, Finanzen der AHV), Fundstelle: Blatt «AHV_AVS_2.2», Zeile 4 (Beiträge 2015 bis
  2025).
- `compenswiss_geschaeftsbericht_2025` (compenswiss, Geschäftsbericht 2025), Fundstelle: S. 70 (Abgrenzung der Beiträge Ende 2024 1’954,3 und Ende
  2025 1’875,7 Mio. Franken), S. 72 (Rückstellungen für Beitragsverluste 2025 −7,2 Mio.) und S. 62 (Schätzung nach der Chain-Ladder-Methode).

**Verworfene Alternativen:**

- Ein Faktor je Jahr auf die Beiträge des BSV: machte den Vergleich mit dem BSV wertlos und kann Fehler der Mechanik
  verdecken.
- Ein Faktor als Trend: ohne Grundlage; die Verhältnisse 2015 bis 2024 zeigen keinen.
- Kein Faktor (Wert 1): verfehlte die gebuchten Beiträge 2025 um 0,5 Prozent.
- Nur der dauerhafte Teil 0,99688: verfehlte die gebuchten Beiträge 2025.
- Das Verhältnis 2024 in der neuen Rechnungslegung (knapp über 1): ein gemischtes Verhältnis aus zwei
  Rechnungslegungen, kein Beleg für 2025.

**Wirkung:** Mit dem Wert 1 lägen die Beiträge 2026 bis 2040 um +0,36 bis +1,61 Prozent über dem BSV, 12 von 15 Jahren
ausserhalb von ±1 Prozent, und der Fonds 2040 läge 13,4 statt 8,1 Prozent einer Jahresausgabe über dem BSV; mit dem
dauerhaften Teil 0,99688 wären es 10,2 Prozent (Kapitel «Unklarheiten und Streitpunkte», Tabelle des
Kalibrierungsfaktors, erzeugt von `uv run ahv build-docs`). Gegenüber dem Basisfall hebt der Wert 1 das Umlageergebnis
2040, 2070 und 2130 um 0,3, 0,3 und 0,4 und den Fonds um 5,2, 18,6 und 69,7 Prozentpunkte der Ausgaben (dasselbe
Kapitel, Tabelle «Wirkung der Alternativen»). In den fünf rollierenden Rückrechnungen liegen die Beiträge mit dem
Faktor im Mittel −1,04 Prozent neben der Rechnung, mit dem Wert 1 −0,54 Prozent; in 2 der 5 Läufe trifft der Wert 1
besser (dasselbe Kapitel).

**Im Modell:** Parameter `contribution_calibration` (Kalibrierung); Gleichung @eq-kalibrierung im Kapitel «Erwerb und
Lohnsumme»; Funktion `contributions` in `src/ahv_model/labour/income.py`.

**Regler:** ja, `contribution_calibration` (0,985 bis 1,005).

**Geprüft:** `tests/test_labour_model.py`, Test `test_contributions_2025_equal_the_accounts`;
`tests/test_parameters.py`, Test `test_constant_calibration_factors_that_no_scenario_file_changes`;
`tests/test_rules_across_modules.py`, Tests `test_a_time_path_of_a_calibration_factor_is_refused` und
`test_the_back_calculation_with_the_factor_of_the_contributions_at_1`.

**Festgelegt von:** der KI (Claude).

<a id="b-4-4"></a>

## B-4.4 Ohne Einkommensverteilung

**Frage:** Rechnet das Modell mit einer Verteilung der AHV-pflichtigen Einkommen, etwa nach Perzentilen?

**Entscheid:** Nein, weil keine aktuelle amtliche Quelle Perzentile der AHV-pflichtigen Einkommen publiziert und die
geltende Ordnung sie für die Beiträge nicht braucht.

**Begründung:** Die AHV erhebt ihre Beiträge als festen Prozentsatz des Einkommens, ohne Obergrenze. Für die Summe der
Beiträge zählt darum nur die Summe der Einkommen
([Entscheid B-4.1 (Beiträge aus den AHV-pflichtigen Einkommen)](B-4-beitraege.md#b-4-1)). Eine Verteilung brauchte es
erst für Fragen, die an der Höhe des Einkommens hängen: die Rentenformel einzelner Personen oder Reformen, die nach
Einkommen unterscheiden. Die Renten rechnet das Modell je Jahrgang in Minimalrenten
([Entscheid C-3.2 (Ohne Rentenformel je Person)](C-3-hoehe-der-altersrenten.md#c-3-2)).

Eine amtliche Verteilung der AHV-pflichtigen Einkommen ist zuletzt für das Jahr 1999 erschienen und seither nicht
mehr; aktuell gibt es nur die Summe und die Rentnerinnen und Rentner nach massgebendem Einkommen. Ohne amtliche Quelle verwendet das Modell keine Werte
([Entscheid Q-1.1 (Amtliche Quellen als Grundlage)](Q-1-quellen.md#q-1-1)). Die Folge ist eine ausgewiesene
Vereinfachung: Alle Vollzeitstellen eines Geschlechts verdienen gleich viel, in jedem Alter. Nur für den Freibetrag nach dem
Referenzalter rechnet das Modell mit einer Verteilung aus zwei Werten
([Entscheid B-4.5](B-4-beitraege.md#b-4-5)). Verschiebt sich das
Erwerbsvolumen zu Altern mit höheren oder tieferen Löhnen, fängt das nur der Strukturfaktor auf.

**Quellen:** keine aktuelle amtliche Quelle; die letzte Verteilung betrifft das Jahr 1999 und ist nicht im
Quellenverzeichnis erfasst, weil das Modell keinen Wert daraus verwendet.

**Verworfene Alternativen:**

- Eine eigene Verteilung, etwa lognormal: eine Annahme ohne Quelle, die für die geltende Ordnung nichts ändert.
- Die Verteilung von 1999 fortschreiben: über 25 Jahre alt, mit anderem Recht und anderer Erwerbsstruktur.

**Wirkung:** Keine auf die Beiträge der geltenden Ordnung, weil sie proportional zu den Einkommen sind. Für Reformen
nach Einkommen fehlt die Grundlage; sie brauchen ein eigenes Reformmodul mit Quelle
([Entscheid L-1.4 (Geltende Ordnung ohne Reformen)](L-1-szenarien-und-rechtsstand.md#l-1-4)).

**Im Modell:** kein Parameter; Abschnitt «Verteilung der AHV-Einkommen» und Vereinfachung «Gleicher Lohn je VZÄ in
jedem Alter» im Kapitel «Erwerb und Lohnsumme».

**Regler:** nein; es gibt keinen Wert.

**Geprüft:** nicht anwendbar; die Proportionalität prüfen die Tests der Beitragsformel in
`tests/test_labour_formulas.py` (`test_contributions_are_calibration_times_rate_times_income_of_both_sexes`).

**Festgelegt von:** der KI (Claude).

<a id="b-4-5"></a>

## B-4.5 Einkommen unter dem Freibetrag nach dem Referenzalter

**Frage:** Wie rechnet das Modell mit Personen, die nach dem Referenzalter weniger als den Freibetrag verdienen?

**Entscheid:** Je erwerbstätige Person nach dem Referenzalter ist höchstens das eigene Einkommen frei: das Mittel von
Einkommen oder Freibetrag, je nachdem, was kleiner ist, mit einer Verteilung aus zwei Werten.

1. 62 Prozent der Einkommen liegen unter dem Freibetrag von 16’800 Franken, das Mittel aller ist rund 30’000 Franken.
2. Die Einkommen folgen einer Lognormalverteilung und wachsen mit den Löhnen und dem Strukturfaktor.

_Gilt ab Version 2.0._ Vorher zog das Modell jeder Person den ganzen Freibetrag ab.

**Begründung:** Nach Gesetz ist der Freibetrag höchstens das Einkommen selbst. Zieht man jeder Person 16’800
Franken ab, als verdienten alle mindestens so viel, hat das zwei Folgen. Ein höherer Freibetrag wirkt rund
zweieinhalbmal so stark wie beim Bund. Und weil der Freibetrag in Franken fest ist, gewinnt das Modell mit steigenden
Löhnen auch bei jenen Beiträge, die gar nie über dem Freibetrag liegen.

Das Niveau 2025 ändert sich nicht, denn das gemessene Einkommen ist schon nach dem Freibetrag. Das Wachstum ändert sich:
Bei 62 Prozent wächst der freie Teil mit dem Lohn mit. Die Lognormalverteilung ist die übliche einfache Form für
Einkommen und braucht nur die zwei Werte. Der Anteil steht beim Bundesrat, das Mittel ist eine Annahme.

**Quellen:**

- `bundesrat_bericht_erwerbstaetigkeit_2022` (Bericht des Bundesrates vom 16.12.2022 zum Postulat 19.3172), S. 19 und 29:
  62 Prozent unter dem Freibetrag. S. 14: 26 Prozent arbeiten nach dem Referenzalter weiter.
- `ahvv_2026` (AHVV), Art. 6quater: Freibetrag von 16’800 Franken im Jahr.

**Verworfene Alternativen:**

- Den Freibetrag nur bei 38 Prozent der Personen abziehen: trifft den Regler fast gleich gut, aber nicht das Wachstum
  der Einkommen über die Grenze.
- Den ganzen Freibetrag bei allen abziehen (bis Version 1.0): widerspricht der Quelle.

**Wirkung:** Gegen die frühere Rechnung liegen die Beiträge 2040 um 0,07, 2070 um 0,20 und 2130 um 0,27 Prozent tiefer. Der Fonds
liegt 2040 um 0,2, 2070 um 3,8 und 2130 um 24,5 Punkte einer Jahresausgabe tiefer. Ein um die Hälfte höherer Freibetrag kostet 2030
57 statt 166 und 2070 122 statt 217 Mio. Franken im Jahr.

**Im Modell:** Parameter `pensioner_income_below_allowance_share` und `pensioner_income_mean`. Gleichung
@eq-freibetrag-mittel im Kapitel «Erwerb und Lohnsumme». Funktion `exempt_income_per_person` in
`src/ahv_model/labour/income.py`.

**Regler:** nein; Werte der Statistik. Der Freibetrag hat einen Regler
([Entscheid B-4.2 (Freibetrag nach dem Referenzalter)](B-4-beitraege.md#b-4-2)).

**Geprüft:** `tests/test_pensioner_income.py`.

**Festgelegt von:** der KI (Claude).

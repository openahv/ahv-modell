# V-2 Rückrechnung 2015 bis 2025

Teil von [V Prüfung an der Vergangenheit](README.md#v-pruefung-an-der-vergangenheit). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Die Rückrechnung startet das
Modell in einem vergangenen Basisjahr und vergleicht es Jahr für Jahr mit den Betriebsrechnungen der AHV bis 2025. Sie
rechnet mit Eingaben, die heute bekannt sind, und prüft so die Mechanik. Die Prognose mit dem Wissen von damals steht
in [V-3 Prognose mit dem damaligen Wissen](V-3-prognose-mit-dem-damaligen-wissen.md).

<a id="v-2-1"></a>

## V-2.1 Rückrechnung mit Ist-Eingaben

**Frage:** Wie rechnet das Modell die Jahre 2015 bis 2025 nach?

**Entscheid:** Mit demselben Rechenkern und denselben Kalibrierungsfaktoren ab dem Basisjahr 2015, mit der
Ist-Bevölkerung jedes Jahres, den gesetzlichen Werten der Jahre und gemessener Teuerung und Reallöhnen, nicht mit alten
Szenarien.

1. Startwerte kommen aus Betriebsrechnung und AHV-Statistik 2015.
2. Erwerbsquoten nach Einzelalter kommen aus der Schweizerischen Arbeitskräfteerhebung (SAKE); für 75 bis 84 Jahre,
   die sie nicht kennt, gilt der Wert 2025 des BFS-Referenzszenarios.
3. Grenzgänger sind die Jahresmittel der Erwerbstätigenstatistik; die Kurzaufenthalter bleiben fest auf 2015.
4. Die Strukturfaktoren 2016–2025 sind Annahmen: Männer 0,3, Frauen 0,6 Prozent pro Jahr, die Werte des BSV ab 2026.
5. Die Mehrwertsteuer wächst mit dem nominalen BIP ([Entscheid D-1.2 (Mehrwertsteuer bis 2040)](D-1-einnahmen.md#d-1-2)),
   die übrigen Einnahmen bleiben fest auf 2015 ([Entscheid D-1.6 (Übrige Einnahmen)](D-1-einnahmen.md#d-1-6)).

**Begründung:** Die Rückrechnung soll die Mechanik prüfen, nicht die Annahmen von damals. Mit der beobachteten
Bevölkerung, den Gesetzen der Jahre, der gemessenen Teuerung und den gemessenen Reallöhnen sind die wichtigsten
Eingaben bekannt; was bleibt, ist der Fehler des Rechenwegs. Alte Szenarien des BFS prüften die damaligen Annahmen zur
Bevölkerung mit; das ist die Aufgabe der Prognose mit dem damaligen Wissen
([Entscheid V-3.4 (Bevölkerung und Erwerb mit dem damaligen Wissen)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-4)).

Derselbe Rechenkern ([Entscheid G-3.1 (Ein Rechenkern)](G-3-technik-und-aufbau.md#g-3-1)) und dieselben Faktoren
heissen: Geprüft wird das Modell, das auch projiziert, und die Faktoren werden mitgeprüft
([Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4)). Die Erwerbsquoten der SAKE sind
die amtlichen Quoten nach Einzelalter für die Jahre vor 2025; nimmt man sie, prüft die Rückrechnung auch die
Erwerbsquoten als Eingabe von Modul B. Die Zahl der Erwerbstätigen direkt zu nehmen, prüfte sie nicht. Für die
Grenzgänger beginnt der Bestand der Szenarien des BFS erst 2025; die Jahresmittel der Erwerbstätigenstatistik sind die
einzige amtliche Jahresreihe nach Geschlecht für 2015–2025. Das BSV veröffentlicht für 2016–2025 keinen Strukturfaktor;
die Rückrechnung nimmt seine Werte ab 2026 und weist sie als Annahme aus. Der Strukturfaktor, den die Rechnung zeigt,
dient nur der Diagnose ([Entscheid V-2.4 (Beobachteter Strukturfaktor als Diagnose)](V-2-rueckrechnung-2015-bis-2025.md#v-2-4)).
Die Lebenserwartung ist die beobachtete jedes Jahres, damit die Treiber der Hinterlassenenrenten auch den Rückgang der
Sterblichkeit 2015–2025 sehen.

**Quellen:**

- `bsv_svs_2026_ahv_finanzen` (BSV, Finanzen der AHV), Blatt «AHV_AVS_2.2», Spalte BS: Betriebsrechnung 2015
  (Startwerte); Spalten 2016–2025: Vergleich.
- `bfs_staendige_wohnbevoelkerung_alter` (BFS, Ständige Wohnbevölkerung nach Geschlecht und Alter): Bestand am
  31. Dezember 2015–2025 nach Einzelalter (Tabelle `population_observed`).
- `bfs_sake_erwerbsquoten_einzelalter` (BFS, SAKE), Blätter «Erwerbsquoten» und «Erwerbsquoten in VZÄ»: Quoten nach
  Einzelalter 15–74, Mehrjahresmittel bis 2021–2023.
- `bfs_ets_erwerbstaetige_aufenthaltsstatus` (BFS, Erwerbstätigenstatistik), Blatt «Jahreswerte», Zellen Z28 bis AJ28
  und Z41 bis AJ41 (Grenzgänger und Grenzgängerinnen 2015–2025), Zellen Z29 und Z42 (Kurzaufenthalter 2015).
- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen 2026), S. 1, Zeilen «Strukturfaktor Männer» und «Strukturfaktor
  Frauen»: 0,3 und 0,6 Prozent ab 2026.
- `bfs_bip_lange_serie` (BFS, BIP lange Serie), Blatt «BIP, lange Serie», Zellen B72 bis B82.
- `bfs_lik_indexierungstabellen` (BFS, Landesindex der Konsumentenpreise), Blatt «Index_y», Zellen M106 bis M116, und
  `bfs_lohnindex_t39` (BFS, Lohnindex), Blatt «2010-2025», Zellen L19 bis L29: gemessene Teuerung und Reallöhne.

**Verworfene Alternativen:**

- Die Rückrechnung mit den Szenarien des BFS von 2015: prüfte die damaligen Annahmen des BFS mit, nicht nur das
  Modell.
- Das Erwerbsvolumen aus der Erwerbstätigenstatistik statt aus den Erwerbsquoten: prüfte die Erwerbsquoten nicht.
- Ein eigener Rechenkern oder eigene Faktoren für die Rückrechnung: prüfte nicht das Modell, das projiziert.
- Der beobachtete Strukturfaktor als Eingabe: wäre eine Kalibrierung an der Rechnung.

**Wirkung:** Die Ausgaben der Rückrechnung liegen 2016–2025 zwischen −0,66 Prozent (2019) und +0,10 Prozent (2025)
neben der Rechnung, in jedem Jahr innerhalb ±1 Prozent. Die Einnahmen ohne Kapitalertrag liegen 2022 bis 2024 mit
−1,84, −1,72 und −1,32 Prozent ausserhalb, in den übrigen sieben Jahren innerhalb (Tabelle der Rückrechnung,
Kapitel «Validierung»; gerechnet von `uv run ahv build-docs`).

**Im Modell:** Szenariodatei `parameters/scenarios/rueckrechnung_2015.yaml` (Startwerte 2015,
`cross_border_commuters_men`, `cross_border_commuters_women`, `short_term_residents_men`, `short_term_residents_women`,
`vat_real_growth`, `structural_factor_men`, `structural_factor_women`); Tabellen `population_observed`,
`labour_force_participation` und `labour_force_participation_fte` (Stützjahre 2016, 2019 und 2022). Code
`src/ahv_model/back_calculation.py`, Funktionen `back_calculation_inputs` und `compare_back_calculation`, mit `run()` in
`src/ahv_model/model.py`. Kapitel «Validierung», Abschnitt «Rückrechnung 2015–2025».

**Regler:** nein. Die Rückrechnung ist eine Prüfung mit Ist-Eingaben, kein Szenario.

**Geprüft:** `tests/test_back_calculation.py` (`test_comparison_has_every_item_in_every_year_2016_to_2025`,
`test_deviation_of_the_back_calculation`, `test_the_accounts_of_the_comparison`); `tests/test_back_calculation_data.py`;
`tests/test_processed_rueckrechnung.py`.

**Festgelegt von:** der KI (Claude).

<a id="v-2-2"></a>

## V-2.2 Einmalige Beträge im Startwert

**Frage:** Gehören einmalige Beträge der Rechnung in den Startwert eines Basisjahres?

**Entscheid:** Nein, ein einmaliger Betrag ist kein Niveau, das sich fortschreibt, und bleibt aus dem Startwert, auch
wenn die Rechnung des Jahres ihn enthält.

1. Die Spielbankenabgabe 2023 enthält einen einmaligen Betrag von 109,55 Mio. Franken; der Startwert der Rückrechnung
   ab 2023 ist 474,73 minus 109,55, also 365,18 Mio. Franken.
2. Der Vergleich mit der Rechnung behält den Betrag, weil er Ist ist; die Abweichung, die er auslöst, steht beim
   Ergebnis.

**Begründung:** Ein Startwert ist das Niveau, von dem aus eine Einnahme fortgeschrieben wird, nominal fest oder mit
einem Treiber ([Entscheid D-1.6 (Übrige Einnahmen)](D-1-einnahmen.md#d-1-6)). Im Juni 2023 floss wegen der Revision
des Finanzhaushaltgesetzes einmalig ein Betrag von 109,55 Mio. Franken. Stünde er im Startwert, schriebe das Modell ihn
jedes Jahr fort, als käme er wieder. Die Rechnung des Jahres 2023 bleibt dagegen der Massstab des Vergleichs; dort ist
der Betrag tatsächlich geflossen.

**Quellen:**

- `compenswiss_geschaeftsbericht_2023` (compenswiss, Geschäftsbericht 2023), S. 47, Anmerkung 14 «Spielbankenabgabe»:
  einmaliger Betrag von 109,55 Mio. Franken im Juni 2023.
- `bsv_svs_2026_ahv_finanzen` (BSV, Finanzen der AHV), Blatt «AHV_AVS_2.2», Zelle CA12: Spielbankenabgabe 2023
  (474,73 Mio. Franken).

**Verworfene Alternativen:**

- Die Rechnung des Jahres unverändert als Startwert: schriebe den einmaligen Betrag in jedem Jahr fort.

**Wirkung:** Mit dem einmaligen Betrag im Startwert läge die Spielbankenabgabe in der Rückrechnung ab 2023 in jedem
Jahr um diesen Betrag (109,55 Mio. Franken, Betriebsrechnung 2023) höher; einen eigenen Lauf dazu gibt es nicht. In
der Rückrechnung ab 2015, die keinen Posten dafür hat, läge die Abweichung der Einnahmen 2023 ohne den Betrag in der
Rechnung bei −1,51 statt −1,72 Prozent (Kapitel «Validierung», Abschnitt «Was die Rückrechnung zeigt»; gerechnet von
`uv run ahv build-docs`).

**Im Modell:** Parameter `casino_levy_start` in `parameters/scenarios/rueckrechnung_2023.yaml`. Code
`src/ahv_model/back_calculation.py`, Funktion `casino_levy_left_out`.

**Regler:** nein, eine Regel für Startwerte.

**Geprüft:** `tests/test_back_calculation.py` (`test_one_off_casino_levy_2023_is_left_out_of_the_start_only`).

**Festgelegt von:** der KI (Claude).

<a id="v-2-3"></a>

## V-2.3 Prüfschwelle der Rückrechnung und Rechnungslegung

**Frage:** Wie genau muss die Rückrechnung die Betriebsrechnungen treffen, und mit welcher Rechnungslegung wird
verglichen?

**Entscheid:** Die Rückrechnung ab 2015 muss je Jahr 2016 bis 2025 die Ausgaben und die Einnahmen ohne Kapitalertrag auf
±1 Prozent treffen.

1. Verglichen wird 2016–2023 in der alten, 2024 in der angepassten neuen und 2025 in der neuen Rechnungslegung; der
   Bruch 2024 steht als eigene Zeile.
2. Die ordentlichen Renten zählen in beiden Fassungen netto der Rückerstattungsforderungen, wie der Kalibrierungsfaktor
   gemessen ist.
3. Die Schwelle gilt für den Lauf ab 2015; die rollierenden Läufe haben keine
   ([Entscheid V-2.5 (Rollierende Rückrechnung)](V-2-rueckrechnung-2015-bis-2025.md#v-2-5)).
4. Diese Prüfung an der Rechnung zählt mehr als der Vergleich mit den Finanzperspektiven des BSV.

**Begründung:** Ist-Zahlen sind der stärkere Prüfstein als eine fremde Projektion
([Entscheid V-1.1 (Prüfschwellen vorab festgelegt)](V-1-grundsaetze.md#v-1-1)). Die Schwelle ist dieselbe wie bei den
Flüssen gegen das BSV ([Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](D-4-abgleich-mit-dem-bsv.md#d-4-1)),
damit beide Prüfungen gleich streng sind; die Rechnung ist aber ungerundet.

Seit dem 1.1.2025 gilt eine neue Rechnungslegung. Die Kalibrierungsfaktoren sind an der Rechnung 2025 gemessen, also in
der neuen Fassung. Das Jahr 2024 liegt in beiden Fassungen vor; verglichen wird mit der angepassten neuen, damit kein
Bruch innerhalb des Vergleichs liegt, und der Unterschied der Fassungen steht als eigene Zeile. Die alte Fassung bucht
die Rückerstattungsforderungen als eigenen negativen Posten, die neue verrechnet sie mit den Renten; netto gerechnet
sind beide Fassungen vergleichbar, sonst erschiene ein Bruch, der kein Fehler des Modells ist. Auch die Kosten der
Fondsverwaltung stehen seit 2025 im Anlageergebnis statt in den übrigen Ausgaben; für diesen Posten sind 2024 und 2025
mit den Jahren davor nicht vergleichbar.

**Quellen:**

- `bsv_svs_2026_ahv_finanzen` (BSV, Finanzen der AHV), Blatt «AHV_AVS_2.2»: Betriebsrechnungen 2015–2025, für 2024 in
  beiden Rechnungslegungen (Datei `validation/reference/ahv_betriebsrechnung_detail_2015_2025.csv`).
- `compenswiss_geschaeftsbericht_2025` (compenswiss, Geschäftsbericht 2025), S. 73: Kosten der Fondsverwaltung.

**Verworfene Alternativen:**

- 2024 in der alten Rechnungslegung vergleichen: mischte zwei Fassungen im Vergleich.
- Die ordentlichen Renten brutto vergleichen: erzeugte 2024 einen Bruch, der aus der Rechnungslegung kommt.
- Eine lockerere Schwelle für die Jahre der Pandemie: Schwellen werden nicht nach dem Ergebnis gewählt.

**Wirkung:** Die Ausgaben halten die Schwelle in 10 von 10 Jahren, die Einnahmen ohne Kapitalertrag in 7 von 10; 2022
bis 2024 liegen sie bei −1,84, −1,72 und −1,32 Prozent. Ohne die Lücke der Beiträge lägen sie bei +0,19, +0,03 und
+0,16 Prozent. Die Lücke kommt aus dem AHV-pflichtigen Einkommen: Es wuchs 2021 laut Statistik um 3,0 und 2022 um 3,2 Prozent,
im Modell um 0,5 und 1,8 Prozent (Kapitel «Validierung», Abschnitt «Was die Rückrechnung zeigt»; gerechnet von
`uv run ahv build-docs`). Was daraus für den Abgleich folgt, regelt
[Entscheid D-4.6 (Abnahme mit ausgewiesener Abweichung)](D-4-abgleich-mit-dem-bsv.md#d-4-6).

**Im Modell:** `validation/tolerances.yaml`, Einträge `back_calculation_expenditure` und
`back_calculation_revenue_excl_capital_income`. Code `src/ahv_model/back_calculation.py`, Funktionen `accounts`,
`accounting_of`, `compare_back_calculation` und `accounting_break`.

**Regler:** nein.

**Geprüft:** `tests/test_back_calculation.py` (`test_every_year_takes_its_accounting`,
`test_2024_is_the_adjusted_new_accounting_not_the_old_one`,
`test_ordinary_pensions_are_net_of_the_repayment_claims_in_the_old_accounting`, `test_break_2024_by_item`,
`test_expenditure_is_within_the_tolerance_in_every_year`, `test_revenue_misses_the_tolerance_in_2021_to_2024`).

**Festgelegt von:** der KI (Claude).

<a id="v-2-4"></a>

## V-2.4 Beobachteter Strukturfaktor als Diagnose

**Frage:** Was geschieht, wenn die Beiträge der Rückrechnung die Rechnung verfehlen?

**Entscheid:** Der Strukturfaktor, den die Rechnung zeigt, wird aus dem AHV-pflichtigen Einkommen, dem Lohnindex und
dem Erwerbsvolumen nachgerechnet, als Diagnose und nicht als Kalibrierung.

**Begründung:** Die Beiträge sind im Modell der Satz mal das AHV-pflichtige Einkommen mal den Kalibrierungsfaktor. Das
Einkommen wächst mit dem Lohnindex, dem Erwerbsvolumen und dem Strukturfaktor
([Entscheid B-1.2 (Strukturfaktor je Geschlecht bis 2040)](B-1-loehne.md#b-1-2)). Verfehlen die Beiträge die Rechnung,
liegt die Ursache entweder im Einkommenspfad, also in einer Eingabe, oder in der Mechanik. Der beobachtete
Strukturfaktor trennt das: das Wachstum des Einkommens laut Statistik geteilt durch das Wachstum von Lohnindex und
Erwerbsvolumen, minus eins. Stimmt sein Niveau mit dem des Modells überein und zeigt er einzelne Sprünge, liegt die
Abweichung im Einkommen eines Jahres, nicht in der Mechanik von Modul B.

Ihn als Eingabe zu nehmen, wäre eine Eichung an der Rechnung
([Entscheid V-1.3 (Die Vergangenheit prüft, sie eicht nicht)](V-1-grundsaetze.md#v-1-3)), und für die Zukunft gäbe es
ihn ohnehin nicht.

**Quellen:**

- `bsv_svs_2026_rahmendaten` (BSV, Gesamtwirtschaftliche Rahmendaten), Blatt «VW_EC_3», Zeile 11: AHV-pflichtiges
  Einkommen 2014–2025 (Datei `validation/reference/ahv_einkommen_2014_2025.csv`).
- `bfs_lohnindex_t39` (BFS, Lohnindex), Blatt «2010-2025»: Nominallohnindex.

**Verworfene Alternativen:**

- Den Strukturfaktor der Rückrechnung an die Rechnung anpassen: wäre eine Kalibrierung.
- Die Stufe des Einkommens 2021 mit einem Faktor schliessen: deckte eine Eingabe zu, statt sie zu zeigen.

**Wirkung:** Im Mittel 2016–2025 beträgt der Strukturfaktor beobachtet 0,40 Prozent pro Jahr, im Modell 0,39 Prozent.
Einzelne Jahre streuen stark, von −1,13 Prozent (2025) bis +2,86 Prozent (2021, der Sprung des Einkommens); im Modell
liegen sie zwischen 0,381 und 0,404 Prozent (Kapitel «Validierung», Abschnitt «Was die Rückrechnung zeigt»; gerechnet von
`uv run ahv build-docs`).

**Im Modell:** Code `src/ahv_model/back_calculation.py`, Funktionen `observed_structural_factor`, `observed_income` und
`ahv_income_growth`.

**Regler:** nein, eine Diagnose.

**Geprüft:** `tests/test_back_calculation.py` (`test_observed_structural_factor_is_close_to_the_model_on_average`);
`tests/test_validation_numbers.py` (`test_the_growth_of_the_income_is_that_of_the_statistics_and_of_the_model`).

**Festgelegt von:** der KI (Claude).

<a id="v-2-5"></a>

## V-2.5 Rollierende Rückrechnung

**Frage:** Wie gross ist der Fehler der Mechanik je Prognosehorizont, wenn die Eingaben bekannt sind?

**Entscheid:** Die Rückrechnung läuft auch ab den Basisjahren 2017, 2019, 2021 und 2023, je bis 2025, mit Ist-Eingaben
und denselben Faktoren, und daraus entsteht eine Fehlerstatistik nach Horizont (1, 3, 5 und 10 Jahre) ohne eigene
Schwelle.

1. Die Basisjahre sind ungerade, weil die Renten in ungeraden Jahren angepasst wurden und Modul C seine Altersfaktoren
   aus Jahrespaaren ohne Anpassung nimmt ([Entscheid C-3.8 (Altersfaktor des Bestands)](C-3-hoehe-der-altersrenten.md#c-3-8)).
2. Die Fehler nach Horizont sind keine Vorhersagefehler; den Vorhersagefehler misst
   [V-3 Prognose mit dem damaligen Wissen](V-3-prognose-mit-dem-damaligen-wissen.md).

**Begründung:** Ein einzelner Lauf zeigt einen Pfad. Mehrere Läufe ab verschiedenen Jahren zeigen, ob der Fehler mit
dem Horizont wächst, was auf ein Abdriften der Mechanik deutet, oder in jedem Horizont gleich gross bleibt, was auf
einen Startwert deutet. Eine eigene Schwelle gibt es nicht: Hinter jedem Horizont stehen nur ein bis fünf Läufe, deren
Fenster sich überlappen; ein Jahr wie 2021 wirkt in allen gleich. Die Schwelle der Rückrechnung gilt für den Lauf ab
2015 ([Entscheid V-2.3 (Prüfschwelle der Rückrechnung und Rechnungslegung)](V-2-rueckrechnung-2015-bis-2025.md#v-2-3)).

Die Läufe rechnen mit Eingaben, die am Prüfzeitraum selbst geschätzt sind: den Trends der Rentenstatistik, den Mitteln
der SAKE und den Kalibrierungsfaktoren von 2025. Der Fehler nach Horizont ist darum der Fehler der Mechanik mit
bekannten Eingaben, nicht der einer echten Prognose
([Entscheid V-1.3 (Die Vergangenheit prüft, sie eicht nicht)](V-1-grundsaetze.md#v-1-3)).

**Quellen:**

- `bsv_svs_2026_ahv_finanzen` (BSV, Finanzen der AHV), Blatt «AHV_AVS_2.2»: Betriebsrechnungen der Basisjahre
  (Startwerte) und der Vergleichsjahre.

**Verworfene Alternativen:**

- Nur ein Lauf ab 2015: zeigte nicht, ob der Fehler mit dem Horizont wächst.
- Eine eigene Schwelle je Horizont: zu wenige, sich überlappende Läufe für ein Urteil.

**Wirkung:** Der mittlere Betrag des Fehlers der Ausgaben beträgt 0,10 Prozent nach einem Jahr, 0,33 nach drei, 0,43
nach fünf und 0,10 nach zehn Jahren; die Ausgaben driften kaum ab (Trend siehe
[Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4)). Bei den Beiträgen sind es 0,48, 1,31, 2,66 und 0,01
Prozent; das Muster zeigt die Stufe des Einkommens 2021 im Kalender, kein Abdriften (Tabelle «Fehler nach
Prognosehorizont», Kapitel «Validierung»; gerechnet von `uv run ahv build-docs`).

**Im Modell:** Szenariodateien `rueckrechnung_2015.yaml` bis `rueckrechnung_2023.yaml` in `parameters/scenarios/`. Code
`src/ahv_model/back_calculation.py`, Funktionen `rolling_back_calculation`, `error_by_horizon`, `contribution_drift` und
`fixed_effects_slope`.

**Regler:** nein.

**Geprüft:** `tests/test_back_calculation.py` (`test_base_years_are_the_odd_years_2015_to_2023`,
`test_every_run_ends_in_2025_and_no_target_year_lies_after_it`, `test_the_run_from_2015_is_the_back_calculation`,
`test_error_by_horizon`, `test_error_by_horizon_of_made_up_runs`).

**Festgelegt von:** der KI (Claude).

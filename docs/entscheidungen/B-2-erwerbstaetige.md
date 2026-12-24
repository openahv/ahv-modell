# B-2 Erwerbstätige

Teil von [B Erwerb und Beiträge](README.md#b-erwerb-und-beitraege). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Diese Entscheide legen fest, wie viele Personen
der Wohnbevölkerung erwerbstätig sind, wie sich das ändert, wenn das Referenzalter steigt, und ab welchem Alter sie
für die Beiträge zählen. Grenzgänger und Kurzaufenthalter stehen in [B-3](B-3-grenzgaenger-und-kurzaufenthalter.md).

<a id="b-2-1"></a>

## B-2.1 Erwerbsquoten aus den Szenarien des BFS

**Frage:** Woher kommen die Erwerbsquoten nach Alter und Geschlecht, und wie genau gibt das Modell die
Erwerbsbevölkerung des Bundesamts für Statistik (BFS) wieder?

**Entscheid:** Die Erwerbsquoten kommen aus den Szenarien des BFS zur Erwerbsbevölkerung nach Einzelalter 15 bis 84,
Geschlecht und Szenario, in Köpfen und in Vollzeitäquivalenten, mit acht Stützjahren von 2025 bis 2055.

1. Stützjahre 2025, 2028, 2030, 2035, 2040, 2045, 2050 und 2055, dazwischen linear.
2. Die Quoten beziehen sich auf den Bestand am 31. Dezember; ab 85 Jahren gilt die Quote null.
3. Nach 2055 bleiben die Tabellen von 2055, als Annahme mit Verweis auf diesen Entscheid.

**Begründung:** Das BFS rechnet zu jedem Bevölkerungsszenario die Erwerbsbevölkerung, nach Einzelalter, Geschlecht und
Szenario, in Köpfen und in Vollzeitäquivalenten. Diese Szenarien beruhen auf der Schweizerischen Arbeitskräfteerhebung
und sind die einzige amtliche Projektion der Erwerbsbeteiligung. Die Arbeitskräfteerhebung selbst publiziert
Jahreswerte nur in fünf breiten Altersgruppen; mit ihr liesse sich ein höheres Referenzalter nicht abbilden
([Entscheid B-2.2 (Erwerbsquoten bei höherem Referenzalter)](B-2-erwerbstaetige.md#b-2-2)). Die Quoten beziehen sich
auf denselben Stichtag wie die Bevölkerung; mit dem Bestand des BFS gibt das Modell die Erwerbsbevölkerung des
Datenwürfels des BFS (im Folgenden «Würfel») darum direkt wieder.

Acht Stützjahre sind nötig, weil die Frauen von 2025 bis 2028 ins Referenzalter 65 hineinwachsen: Ihre Quoten im
Alter von 63 bis 65 Jahren springen in diesen Jahren, und mit nur drei Stützjahren wichen die Werte zwischen 2025 und
2040 deutlich vom Würfel ab. Mit acht Stützjahren liegt die Erwerbsbevölkerung in keinem Jahr und Szenario mehr als
rund 0,15 Prozent neben dem Würfel. Auch die Werte 2025 sind Szenariowerte des BFS, nicht gemessen; das Modell
verwendet nur die Veränderung ab 2025, weil das Niveau 2025 im gemessenen Einkommen steckt. Das BFS führt ab 85 Jahren
nur eine Klasse; das Modell setzt dort die Quote null, eine kleine, ausgewiesene Vereinfachung.

Nach 2055 bleiben die Quoten nach Alter wie 2055
([Entscheid L-1.5 (Annahmen nach den amtlichen Horizonten)](L-1-szenarien-und-rechtsstand.md#l-1-5)). Der Würfel
nennt zwar Quoten bis 2075, das BFS erläutert die Jahre nach 2055 aber nicht, wie bei den Altersprofilen der
Bevölkerung ([Entscheid A-3.2 (Altersprofile nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-2)). Von 2055 bis 2070 fallen dort die Quoten von 40 bis 54 Jahren
um rund einen Prozentpunkt, im Szenario «tief» um rund zweieinhalb. Jene von 60 bis 64 steigen in der Referenz leicht. Eine Alternative, in der Ältere länger arbeiten,
wenn die Lebenserwartung steigt, ist offen und nicht gebaut.

Ein neues Gesetz kennt das Szenario nicht. Das Volk hat am 8. März 2026 die Individualbesteuerung angenommen, in Kraft spätestens 2032. Die Steuerverwaltung
erwartet dadurch 10’000 bis 44’000 Vollzeitstellen mehr, vor allem bei Verheirateten. Nach eigener Rechnung brächte das der AHV rund 80 bis 370 Mio. Franken
Beiträge im Jahr. Das Szenario des BFS ist vom April 2025. Auch die Finanzperspektiven des BSV erwähnen das Gesetz nicht. Darum steht es nicht im Basisfall.

**Quellen:**

- `bfs_szenarien_2025_erwerbsbevoelkerung` (BFS, Szenarien zur Entwicklung der Erwerbsbevölkerung 2025–2055),
  Fundstelle: Erwerbsquote und Erwerbsquote in Vollzeitäquivalenten nach Szenario-Variante, Geschlecht und Einzelalter
  15 bis 84, Stützjahre 2025 bis 2055 (Tabellen `labour_force_participation`, `labour_force_participation_fte`).
- `bfs_sake_erwerbsquoten_einzelalter` (BFS, Erwerbsquoten nach Geschlecht und Alter), Fundstelle: Mittel der Jahre
  2015–2017, 2018–2020 und 2021–2023 (Stützjahre 2016, 2019 und 2022 für die Rückrechnung).
- `efd_individualbesteuerung_2026` (EFD, Seite zur Volksabstimmung vom 8.3.2026), Fundstelle: erster Absatz (angenommen); Fragen und Antworten (in Kraft
  spätestens 2032, 10’000 bis 44’000 Vollzeitstellen mehr).

**Verworfene Alternativen:**

- Erwerbsquoten aus der Arbeitskräfteerhebung: nur fünf Altersgruppen; ein höheres Referenzalter liesse sich nicht
  abbilden.
- Nur die Stützjahre 2025, 2040 und 2055: verfehlt den Übergang der Frauen ins Referenzalter 65 in den Jahren 2025 bis
  2028.
- Erwerbsquoten des Würfels auch nach 2055: Das BFS erläutert sie nicht. Die Beiträge 2070 lägen in der Referenz 0,3 und im Szenario «tief» 1,0 Prozent
  tiefer (siehe Wirkung).
- Erwerbsquoten nach 2055, die mit der Lebenserwartung steigen: eine eigene Verhaltensannahme ohne amtliche Quelle;
  offen, nicht gebaut.

**Wirkung:** Mit dem Bestand des BFS trifft das Modell die Erwerbsbevölkerung des BFS in Köpfen und
Vollzeitäquivalenten in allen drei Szenarien von 2025 bis 2055 auf 0,2 Prozent, gemessen höchstens rund 0,15 Prozent
(Lauf im Test `test_labour_force_of_the_bfs_is_reproduced`, `tests/test_labour_model.py`). Von 2025 bis 2040 trägt die
Veränderung der Erwerbsquoten und Pensen 2,90 Prozent zum Wachstum der Beiträge bei (Kapitel «Erwerb und Lohnsumme»,
Zerlegung des Wachstums, erzeugt von `uv run ahv build-docs`). Mit den Quoten des Würfels bis 2075 läge der Fonds 2070 um 2,0 («tief»: 5,6, «hoch»: 1,6) und 2100
um 15,7 («tief»: 43,6, «hoch»: 10,8) Prozentpunkte einer Jahresausgabe tiefer.

**Im Modell:** Tabellen `labour_force_participation` und `labour_force_participation_fte` (Felder `horizon`,
`after_horizon`, `set_by`); Gleichung @eq-erwerbspersonen im Kapitel «Erwerb und Lohnsumme»; Funktion `labour_force`
in `src/ahv_model/labour/participation.py`; das Skript `scripts/processed_erwerb.py` schreibt die Tabellen.

**Regler:** nein; die Tabellen geben die Quoten nach Alter. Andere Quoten verlangen einen eigenen Parametersatz; ein
höheres Referenzalter verschiebt sie nach
[Entscheid B-2.2 (Erwerbsquoten bei höherem Referenzalter)](B-2-erwerbstaetige.md#b-2-2).

**Geprüft:** `tests/test_labour_model.py`, Tests `test_labour_force_of_the_bfs_is_reproduced`,
`test_tables_are_used_unchanged_under_current_law`, `test_table_files_are_what_the_script_writes` und
`test_women_aged_64_in_the_transition_to_reference_age_65`; `tests/test_labour_formulas.py`, Test
`test_labour_force_sums_population_times_rate_over_the_ages_of_the_table_only`.

**Festgelegt von:** der KI (Claude).

<a id="b-2-2"></a>

## B-2.2 Erwerbsquoten bei höherem Referenzalter

**Frage:** Wie ändern sich die Erwerbsquoten, wenn das Referenzalter über jenem des geltenden Rechts liegt?

**Entscheid:** Liegt das Referenzalter eines Jahrgangs um $\Delta$ Jahre höher als im geltenden Recht, gilt ab 55
Jahren die Erwerbsquote des Alters $a - \Delta$, linear zwischen zwei Altern, wirksam ab 2026.

1. Im geltenden Recht ist $\Delta = 0$, und die Tabellen gelten unverändert.
2. Liegt das verschobene Alter über 84, gilt die Quote des Alters 84; ab 85 Jahren bleibt die Quote null.
3. Das erste Alter der Verschiebung ist ein Parameter (55 Jahre).

**Begründung:** Die Tabellen des BFS gehören zum geltenden Recht, mit dem Referenzalter je Jahrgang
([Entscheid C-1.1 (Referenzalter je Jahrgang, einmal für alle Module)](C-1-rentenalter-und-rentenbezug.md#c-1-1)).
Steigt das Referenzalter, arbeiten Ältere länger. Die einfachste Regel, die das abbildet, verschiebt das Muster der
Quoten um den Unterschied nach oben: Wer ein Jahr später in Rente geht, verhält sich im Alter $a$ so wie im geltenden
Recht jemand, der ein Jahr jünger ist. Unter 55 Jahren hängt die Erwerbsbeteiligung kaum am Referenzalter. Zwischen 30
und 58 Jahren ändert sich die Quote in der Tabelle `labour_force_participation` von Alter zu Alter nur wenig, viel
weniger als in den Altern um das Referenzalter (2025 bis 2055, alle Szenarien; Nachrechnung ohne Skript im Repo); eine
Verschiebung ändert die Quoten knapp über 55 darum nur wenig, und das erste Alter 55 ist unkritisch. Das Jahr 2025 ist
beobachtet, darum wirkt die Regel ab 2026.

Geprüft ist die Regel am Übergang der Frauen auf das Referenzalter 65 (2025 bis 2028, Unterschied 0,75 Jahre): Regel
plus allgemeiner Anstieg bei den Männern ergeben bei 64 Jahren +11,2 Prozentpunkte, der Würfel des BFS +11,8; bei 63
Jahren +9,1 gegen +10,2, bei 65 Jahren +10,5 gegen +9,4 (Test `test_shift_rule_reproduces_the_transition_of_women_to_65`,
`tests/test_labour_model.py`). Die Regel trifft die Grössenordnung des beobachteten Übergangs.

**Quellen:**

- `bfs_szenarien_2025_erwerbsbevoelkerung` (BFS, Szenarien zur Erwerbsbevölkerung), Fundstelle: Erwerbsquoten der
  Frauen im Alter 63 bis 65, Jahre 2025 und 2028 (Prüfung am Übergang).
- `ahvg_2026` (AHVG, Stand 1.1.2026), Fundstelle: Art. 21 Abs. 1, S. 15 (Referenzalter 65), und
  Übergangsbestimmungen zur Änderung vom 17. Dezember 2021 (AHV 21), Bst. a, S. 84 (Referenzalter der Frauen der
  Jahrgänge 1961 bis 1963).

**Verworfene Alternativen:**

- Die Erwerbsquoten reagieren nicht auf das Referenzalter: Ein höheres Referenzalter brächte keine zusätzlichen
  Beiträge, gegen den Übergang der Frauen, den die Szenarien des BFS zeigen.
- Verschiebung in allen Altern: änderte die Erwerbsbeteiligung Junger ohne Grund.
- Ein Verhaltensmodell des Altersrücktritts: verlangte Daten, die keine amtliche Quelle publiziert.

**Wirkung:** Im Basisfall ohne Wirkung ($\Delta = 0$). Setzt man den Regler des Referenzalters der Frauen ab 2026
auf 66 Jahre (wirksam ab dem Jahrgang 1964, weil das Gesetz die Jahrgänge 1961 bis 1963 festlegt) und folgt das Verhalten dem
Referenzalter ganz (Weitergabe 1), gibt es 2026 11’005 und 2030 35’713 Erwerbspersonen mehr, und die Beiträge 2030 liegen um
0,63 Prozent höher; mit der Voreinstellung der Weitergabe von 0,5 ist es rund die Hälfte davon
([Entscheid C-1.4 (Wirkung eines höheren Referenzalters und Weitergabe an das Verhalten)](C-1-rentenalter-und-rentenbezug.md#c-1-4))
(Lauf im Test `test_reference_age_66_for_women_moves_the_cohorts_from_1964_on`, `tests/test_labour_model.py`).
Das erste Alter 55 ist eine Annahme mit Spielraum, die den Zeitpunkt der Beiträge bestimmt: Rechnet das BSV mit einem Jahr mehr ab 2030, liegen die zusätzlichen
Beiträge des Modells mit 55 im ersten Jahr beim 1,28fachen und von 2030 bis 2040 zusammen gleich hoch. Mit 62 sind es 1,05 im ersten Jahr und 0,86 über alle
Jahre. Der Basisfall bleibt für jedes Alter gleich
([Entscheid C-1.4](C-1-rentenalter-und-rentenbezug.md#c-1-4), Tabelle der Empfindlichkeit).

**Im Modell:** Parameter `participation_shift_first_age` (55); Gleichung @eq-referenzalter-erwerb im Kapitel «Erwerb und
Lohnsumme»; Funktionen `reference_age_shift` und `shift_for_reference_age` in
`src/ahv_model/labour/participation.py`, `reference_ages` und `current_law_reference_ages` in
`src/ahv_model/reference_age.py`.

**Regler:** ja, `participation_shift_first_age` (40 bis 65 Jahre); die Verschiebung selbst folgt aus den Reglern
`reference_age_men` und `reference_age_women`.

**Geprüft:** `tests/test_labour_model.py`, Tests `test_shift_rule_reproduces_the_transition_of_women_to_65`,
`test_higher_reference_age_raises_the_labour_force_of_older_people_only` und
`test_reference_age_66_for_women_moves_the_cohorts_from_1964_on`; `tests/test_labour_formulas.py`, Tests
`test_shift_zero_leaves_the_rates_unchanged_whatever_the_first_shifting_age`,
`test_shift_of_half_a_year_interpolates_linearly_between_two_ages` und
`test_negative_shift_moves_the_rates_to_younger_ages_and_holds_the_last_value`.

**Festgelegt von:** der KI (Claude).

<a id="b-2-3"></a>

## B-2.3 Erstes beitragspflichtiges Alter

**Frage:** Ab welchem Alter zählen Erwerbstätige für die Beiträge?

**Entscheid:** Das Erwerbsvolumen zählt nur Erwerbspersonen, die am 31. Dezember mindestens 18 Jahre alt sind, wie es
Art. 3 Abs. 2 Bst. a AHVG verlangt.

1. Die Erwerbsbevölkerung für den Vergleich mit dem BFS zählt weiter alle Alter ab 15.
2. Die Treiber der Hinterlassenenrenten zählen die Todesfälle ab demselben Alter des jeweiligen Jahres
   ([Entscheid C-2.8 (Todesfälle im Treiber)](C-2-hinterlassenen-und-kinderrenten.md#c-2-8)).

**Begründung:** Erwerbstätige Kinder zahlen keine Beiträge bis zum 31. Dezember des Jahres, in dem sie 17 werden. Am
31. Dezember gezählt, zahlt also, wer mindestens 18 ist. Die Erwerbsquoten des BFS beginnen mit 15 Jahren. Die
Einkommen der 15- bis 17-Jährigen stecken nicht im gemessenen AHV-pflichtigen Einkommen 2025, mit dem die Beiträge
starten ([Entscheid B-4.1 (Beiträge aus den AHV-pflichtigen Einkommen)](B-4-beitraege.md#b-4-1)). Zählte das Modell sie
mit, wüchse das Erwerbsvolumen zu langsam, weil ihr Anteil an den Vollzeitäquivalenten von 2,42 Prozent (2025) auf
2,16 Prozent (2040) sinkt. Der Vergleich mit dem BFS braucht dagegen dieselbe Abgrenzung wie das BFS, ab 15 Jahren.

Der Wert beschreibt, wer im gemessenen Einkommen 2025 steckt. Eine Reform, die Jüngere beitragspflichtig macht oder den Beginn
hinausschiebt, bildet er nicht ab. Ändert er sich erst ab einem Startjahr, zählt das Modell jede junge Vollzeitstelle mit dem
mittleren Einkommen, 2030 über 100’000 Franken. Junge verdienen viel weniger, darum ist die Wirkung in beide Richtungen viel zu
gross. Eine solche Reform braucht ein eigenes Reformmodul mit den Löhnen der Jungen
([Entscheid L-1.4 (Geltende Ordnung ohne Reformen)](L-1-szenarien-und-rechtsstand.md#l-1-4)).

**Quellen:**

- `ahvg_2026` (AHVG, Stand 1.1.2026), Fundstelle: Art. 3 Abs. 2 Bst. a, S. 4 (befreit bis zum 31. Dezember des Jahres,
  in dem das 17. Altersjahr zurückgelegt ist).

**Verworfene Alternativen:**

- Alle Alter ab 15 wie die Erwerbsquoten des BFS: Das Gesetz befreit die Jüngeren, ihre Einkommen fehlen im Startwert,
  und das Erwerbsvolumen wüchse zu langsam.
- Ein festes Alter im Treiber der Hinterlassenenrenten, unabhängig von Modul B: Ein Regler auf dem ersten
  Beitragsalter wirkte dann nicht überall gleich.

**Wirkung:** Zählte das Modell in allen Jahren alle Alter ab 15, lägen die Beiträge 2040 um 0,25 Prozent und 2070 und 2130 um
0,20 Prozent tiefer (Lauf im Test `test_children_below_the_first_contributing_age_are_left_out`,
`tests/test_labour_model.py`). Gälte das Alter 15 erst ab 2030, stiegen die Beiträge 2040 um 2,0 Prozent, und der Fonds läge 2040 um
16,7 und 2070 um 70,0 Punkte einer Jahresausgabe höher. Mit 20 Jahren ab 2030 läge er 2040 um 16,9 und 2070 um 69,2 Punkte tiefer.
Diese zwei Läufe zeigen keine Reform, sie überzeichnen ihre Wirkung stark (Begründung oben).

**Im Modell:** Parameter `contribution_first_age` (amtlich, 18); Gleichung @eq-beitragspflicht im Kapitel «Erwerb und
Lohnsumme»; Funktion `contributing_only` in `src/ahv_model/labour/participation.py`.

**Regler:** ja, technisch und nur für Szenariodateien: `contribution_first_age` (15 bis 25 Jahre). Er wirkt je Jahr in Modul B und
im Treiber der Hinterlassenenrenten. Die Webseite bietet ihn nicht mehr an ([Entscheid Q-2.10 (Regler und
Reglerbereiche)](Q-2-parameter.md#q-2-10), Punkt 7). Für eine richtige Rechnung bräuchte es die Löhne der Lernenden und der jungen
Erwerbstätigen, denn das Modell gibt ihnen sonst den mittleren Lohn einer Vollzeitstelle.

**Geprüft:** `tests/test_labour_model.py`, Test `test_children_below_the_first_contributing_age_are_left_out`;
`tests/test_labour_formulas.py`, Tests `test_contributing_only_sets_the_rates_below_the_first_contributing_age_to_zero`
und `test_contributing_labour_force_counts_the_ages_from_a_b_only`; `tests/test_rules_across_modules.py`, Test
`test_the_first_age_of_the_deaths_may_change_by_year`; `tests/test_typed_results.py` (Läufe mit 15 und 20 Jahren ab 2030).

**Festgelegt von:** der KI (Claude). Die Regel selbst steht in Art. 3 Abs. 2 Bst. a AHVG.

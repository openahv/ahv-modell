# C-1 Rentenalter und Rentenbezug

Teil von [C Leistungen](README.md#c-leistungen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Wer wann eine Altersrente bezieht: das Referenzalter je Jahrgang,
das alle Module gemeinsam lesen, die Bezugsquoten nach dem Abstand zum Referenzalter und die Regel, dass kein Regler
das beobachtete Basisjahr 2025 verschiebt.

<a id="c-1-1"></a>

## C-1.1 Referenzalter je Jahrgang, einmal für alle Module

**Frage:** Wie bestimmt das Modell das Referenzalter einer Person, und rechnen alle Teile des Modells mit demselben
Wert?

**Entscheid:** Eine einzige Funktion rechnet das Referenzalter vor den Modulen je Jahr, Geschlecht und Alter nach dem
Jahrgang, und Demografie, Erwerb und Leistungen lesen dasselbe Ergebnis.

1. Der Jahrgang ist das Kalenderjahr minus das Alter am 31. Dezember.
2. Frauen bis Jahrgang 1960 haben das Referenzalter 64, Jahrgang 1961 64,25, Jahrgang 1962 64,5, Jahrgang 1963
   64,75 Jahre, ab Jahrgang 1964 das allgemeine Referenzalter (AHV 21). Männer haben 65 Jahre.
3. Nennt der Parameter für ein Jahr ein anderes Referenzalter, gilt es für den Jahrgang, der in diesem Jahr 65 wird,
   und für die späteren. Wer das Referenzalter schon erreicht hat, behält seines.

**Begründung:** Das Gesetz legt das Referenzalter je Jahrgang fest, nicht je Kalenderjahr (Art. 21 Abs. 1 AHVG und
Übergangsbestimmungen zu AHV 21, Bst. a). Eine Frau des Jahrgangs 1962 erreicht ihr Referenzalter mit 64 Jahren und
sechs Monaten, in welchem Jahr man auch rechnet. Frauen, die am 31. Dezember 64 Jahre alt sind, haben darum 2025 das
Referenzalter 64,25, 2026 64,5, 2027 64,75 und ab 2028 65 Jahre. Hätte jedes Kalenderjahr ein eigenes
Referenzalter, erhielten die Übergangsjahrgänge in einzelnen Jahren den falschen Wert, und eine Reform verschöbe
auch die Renten jener, die schon beziehen.

Drei Module brauchen das Referenzalter. Die Demografie misst ab ihm die Restlebenserwartung, der Erwerb verschiebt
die Erwerbsquoten und rechnet den Freibetrag nach dem Referenzalter, die Leistungen rechnen die Bezugsquoten, die
Grenze im Treiber der Hinterlassenenrenten und den Rentenzuschlag. Rechnete jedes Modul selbst, könnte ein Regler in
einem Modul wirken und im anderen nicht: Dieselbe Frau wäre im Erwerb noch voll beitragspflichtig und in den
Leistungen schon Rentnerin. Eine Funktion, die vor allen Modulen läuft, schliesst das aus. Sie ist Teil des einen
Rechenkerns ([Entscheid G-3.1 (Ein Rechenkern)](G-3-technik-und-aufbau.md#g-3-1)).

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG, Stand 1.1.2026), Fundstelle: Art. 21 Abs. 1, S. 15; Übergangsbestimmungen zur Änderung
  vom 17.12.2021 (AHV 21), Bst. a, S. 84 (64 Jahre bis Jahrgang 1960, je drei Monate mehr für 1961 bis 1963, 65 ab
  1964).
- `as_2023_92` (Fedlex, AHV 21, AS 2023 92), Fundstelle: S. 2, Art. 21 Abs. 1; S. 8, Übergangsbestimmungen Bst. a.
- `ahvg_2015` (Fedlex, AHVG, Stand 2015), Fundstelle: Art. 21 Abs. 1 Bst. a und b, S. 15 (Männer 65, Frauen 64
  Jahre).

**Verworfene Alternativen:**

- Referenzalter je Kalenderjahr: widerspricht dem Gesetz. Die Frauen der Jahrgänge 1961 bis 1963 erhielten in
  einzelnen Jahren den falschen Wert, und eine Reform träfe auch laufende Renten.
- Jedes Modul rechnet sein Referenzalter selbst: Ein Regler wirkte in den Modulen verschieden, und dieselbe Person
  hätte in zwei Modulen ein anderes Referenzalter.

**Wirkung:** Im Basisfall nennt das Gesetz alle Werte, die Regel ändert dort keine Zahl. Sie sorgt dafür, dass ein
Regler auf dem Referenzalter in einem Lauf zugleich auf Erwerbstätige, Freibetrag, Beiträge, Zahl der Renten,
Hinterlassenenrenten und Restlebenserwartung wirkt. Mit AHV 21 beziehen Frauen ab 2028 erst mit 65 Jahren ohne
Kürzung; insgesamt fällt mit der Reform ein ganzer Jahrgang an Rentnerinnen weg (Methodenbericht, Kapitel «Leistungen»,
Abschnitt «Bezugsquote»).

**Im Modell:** Parameter `reference_age_men`, `reference_age_women`, `reference_age_base_year`,
`reference_age_women_cohort_1960`, `reference_age_women_cohort_1961`, `reference_age_women_cohort_1962`,
`reference_age_women_cohort_1963`, `ahv21_last_cohort_old_reference_age`. Gleichung `@eq-referenzalter` im Kapitel
«Leistungen» des Methodenberichts. Code: `src/ahv_model/reference_age.py`, Funktionen `reference_ages`,
`current_law_reference_ages`, `reference_age_of_cohorts` und `reference_age_by_cohort`.

**Regler:** ja, `reference_age_men` und `reference_age_women` (60 bis 70 Jahre, Schrittweite 0,25), wirksam ab 2026
([Entscheid C-1.3 (Basisjahr beobachtet, Regler ab 2026)](C-1-rentenalter-und-rentenbezug.md#c-1-3)). Die Werte der
Übergangsjahrgänge sind Gesetz und haben keinen Regler.

**Geprüft:** `tests/test_reference_age.py` (unter anderem `test_every_module_reads_the_same_array`,
`test_value_of_a_year_applies_to_the_cohort_turning_65_then`, `test_current_law_has_no_shift`);
`tests/test_benefits_formulas.py` (`test_reference_age_by_cohort_for_women_of_the_transition_in_2025_to_2029`,
`test_reference_age_of_cohorts_keeps_current_law_in_the_base_year`,
`test_reference_age_of_cohorts_moves_the_cohorts_that_follow_not_those_past_the_age`); `tests/test_benefits_model.py`
(`test_reference_age_of_women_by_cohort`, `test_higher_reference_age_moves_the_cohorts_that_follow_only`,
`test_men_who_reached_65_by_2025_keep_their_reference_age`).

**Festgelegt von:** der KI (Claude). Die Werte je Jahrgang stehen im Gesetz.

<a id="c-1-2"></a>

## C-1.2 Bezugsquoten nach Alter

**Frage:** Welcher Anteil der Bevölkerung bezieht in welchem Alter eine Altersrente in der Schweiz?

**Entscheid:** Die Altersrenten in der Schweiz sind Bevölkerung mal Bezugsquote, die Quote hängt von den Jahren seit
dem Referenzalter des Jahrgangs ab und bleibt auf dem Stand vom Dezember 2025.

1. Ab 65 Jahren sind die Quoten beobachtet: Renten der AHV-Statistik geteilt durch die Bevölkerung.
2. Unter 65 Jahren gibt die Statistik je Geschlecht nur eine Zahl:
   - Männer: Sie ergibt die Vorbezugsquote (6,4 Prozent der 63- und 64-Jährigen).
   - Frauen: Die Vorbezugsquote folgt jener der Männer im Verhältnis der Personen eines Jahrgangs, die vorbeziehen
     (7’100 zu 8’600; 5,3 Prozent). Die Zahl ergibt dann die Quote im Jahr des Referenzalters (78,0 Prozent).
3. Der Vorbezug beginnt zwei Jahre vor dem Referenzalter des geltenden Rechts, also mit 63 (siehe Begründung); steigt das
   Referenzalter über das geltende Recht, bleibt er bei 63 Jahren und sein Fenster wird länger ([C-1.4](#c-1-4)).
4. Zwischen ganzen Jahren seit dem Referenzalter ist die Quote linear.
5. Quoten über eins bleiben stehen, sie werden nicht gedeckelt.

**Begründung:** Die Zahl der Renten folgt der Bevölkerung der Demografie. Welcher Anteil eine Rente bezieht, hängt vor
allem davon ab, wie weit jemand vom Referenzalter entfernt ist: Das Gesetz erlaubt den Vorbezug ab dem vollendeten
63. Altersjahr (Art. 40 Abs. 1 AHVG), den Frauen der Übergangsgeneration ab dem vollendeten 62. Altersjahr (Art. 40c
AHVG); nach dem Referenzalter kann man aufschieben. Darum hängt die Quote vom Abstand zum Referenzalter ab, nicht vom
Alter allein. Mit AHV 21 verschiebt sich die Quote der Frauen mit ihrem Referenzalter, und ein Regler auf dem
Referenzalter verschiebt sie ebenso.

Das Gesetz nennt für den Vorbezug ein festes Alter, das Profil der Quote einen Abstand: Es setzt den Beginn zwei Jahre vor
das Referenzalter des geltenden Rechts (`early_withdrawal_years`). Bei einem Referenzalter von 65 Jahren ist das genau das
Alter 63 des Gesetzes. Für die Frauen der Übergangsgeneration (Referenzalter 64,25 bis 65 Jahre) beginnt der Vorbezug im
Modell mit 62,25 bis 63 statt mit 62 Jahren. Ein Regler auf dem Referenzalter lässt das Mindestalter nach dem Wortlaut von
Art. 40 Abs. 1 AHVG bei 63 Jahren; das Fenster wird länger, und die Kürzung gilt für jedes Jahr vor dem Referenzalter
([Entscheid C-1.4 (Wirkung eines höheren Referenzalters und Weitergabe an das Verhalten)](#c-1-4), mit dem Regler
`early_withdrawal_minimum_age_shift` für die andere Wahl des Gesetzgebers).

Die Quoten bleiben auf dem Stand Dezember 2025, wie im Basismodell des BSV. Vorbezug und Aufschub ändern sich
langsam, und eine eigene Prognose des Verhaltens hätte keine amtliche Grundlage. Der Würfel der AHV-Statistik nach
Alter (eine Datentabelle des BFS) beginnt bei 65 Jahren. Für die Jüngeren gibt es nur die Differenz zum Würfel nach
Wohnsitz: 7’306 Männer und 38’112 Frauen im Dezember 2025. Bei den Männern sind das alles Vorbezüge. Bei den Frauen stecken darin auch die Frauen des Jahrgangs
1961, die 2025 mit 64,25 Jahren ihr Referenzalter erreicht hatten. Um die beiden Teile zu trennen, braucht es die Zahl
der Frauen und Männer eines Jahrgangs mit Vorbezug aus der AHV-Statistik. Frauen beziehen im Jahr des Referenzalters
seltener schon eine Rente als Männer (91,2 Prozent der 65-jährigen Männer).

Einzelne Alter haben eine Quote über eins (Frauen mit 93, 95 und 99 Jahren, Männer ab 100), weil Bevölkerung und
Rentenstatistik nicht deckungsgleich sind. Das Modell übernimmt die beobachtete Zahl, damit der Bestand 2025 genau
getroffen ist.

**Quellen:**

- `bfs_ahv_renten_alter` (BFS, AHV-Renten in der Schweiz nach Alter), Fundstelle: Würfel px-x-1305000000_103,
  Anzahl Renten nach Geschlecht und Alter, Dezember 2025 (Tabelle `old_age_pensions_switzerland`).
- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten nach Rententyp und Wohnsitz), Fundstelle: Würfel
  px-x-1305000000_101, Rententyp «Altersrente», Wohnsitzstaat «Schweiz», Anzahl Renten 2025 (810’729 Männer,
  1’007’429 Frauen).
- `bsv_ahv_statistik_2025` (BSV, AHV-Statistik 2025), Fundstelle: Abschnitt «Vorbezug der AHV-Rente», Text unter
  Grafik G13 (rund 8’600 Männer und 7’100 Frauen im aktuellsten Jahrgang).
- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 40 Abs. 1, S. 31 (Vorbezug ab dem vollendeten 63. Altersjahr); Art. 40c,
  S. 32 (Vorbezug der Übergangsgeneration ab dem vollendeten 62. Altersjahr).

**Verworfene Alternativen:**

- Quoten nach Nationalität, wie das BSV: Die Demografie führt keine Staatsangehörigkeit
  ([Entscheid A-1.2 (Ohne Staatsangehörigkeit)](A-1-fortschreibung-der-bevoelkerung.md#a-1-2)).
- Quote nach dem Alter statt nach dem Abstand zum Referenzalter: Mit AHV 21 und mit jedem Regler auf dem
  Referenzalter bezögen die Frauen im falschen Alter.
- Trend der Quoten fortschreiben: eine eigene Prognose des Verhaltens ohne amtliche Grundlage.
- Quote nach Monaten (Anspruch ab dem ersten Tag des Monats nach dem Referenzalter, Art. 21 Abs. 2 AHVG): Das Modell
  rechnet in Jahren; die lineare Quote trifft den Bestand 2025 genau.
- Deckel der Quote bei eins: veränderte den beobachteten Bestand; die Wirkung auf die Ausgaben ist vernachlässigbar.
- Eigene Vorbezugsquote der Übergangsgeneration (Vorbezug ab 62 Jahren mit tieferen Kürzungssätzen, Art. 40c AHVG):
  Ihr Verhalten ist noch nicht beobachtet. Das bleibt ein offener Punkt, nicht gebaut.

**Wirkung:** Die Quoten bestimmen die Zahl der Altersrenten in der Schweiz und damit den grössten Posten der
Ausgaben. Mit AHV 21 sinkt die Zahl der Frauen unter 65 Jahren mit einer Rente bis 2028 auf jene im Vorbezug. Eine
höhere Vorbezugsquote der Übergangsgeneration würde die Ausgaben 2026 bis 2034 erhöhen; sie ist in keinem Lauf des
Repos beziffert (Methodenbericht, Kapitel «Leistungen», Abschnitt «Woher die Abweichung kommt»).

**Im Modell:** Parameter `early_withdrawal_years`, `early_withdrawals_cohort_men`, `early_withdrawals_cohort_women`,
`old_age_pensions_early_men`, `old_age_pensions_early_women`; Tabelle `old_age_pensions_switzerland`. Gleichungen
`@eq-rentner-ch`, `@eq-quote-beobachtet`, `@eq-vorbezug-maenner` und `@eq-vorbezug-frauen` im Kapitel «Leistungen».
Code: `src/ahv_model/benefits/start_values.py`, Funktionen `take_up_from_statistics`, `observed_take_up` und
`rates_past_reference_age`; `src/ahv_model/benefits/pensioners.py`, Funktionen `take_up_rate`, `early_rate`,
`first_rate_from_early_pensions`, `take_up_profile` und `pensioners`.

**Regler:** Die beobachteten Quoten ab 65 Jahren haben keinen Regler, sie sind Statistik. Regler haben die amtlichen
Werte `early_withdrawal_years` (1 bis 5 Jahre), `early_withdrawals_cohort_men` (5’000 bis 30’000),
`early_withdrawals_cohort_women` (0 bis 30’000), `old_age_pensions_early_men` (1’000 bis 20’000 Renten) und
`old_age_pensions_early_women` (10’000 bis 45’000 Renten).

**Geprüft:** `tests/test_benefits_pensioners.py` (`test_offsets_between_points_are_interpolated_linearly`,
`test_early_rate_of_men_is_pensions_over_the_persons_of_the_two_early_years`,
`test_early_rate_of_women_in_the_transition_of_ahv_21`, `test_women_at_age_64_and_65_in_the_transition_of_ahv_21`,
`test_profile_with_the_early_rate_meets_the_observed_pensions_below_65`); `tests/test_benefits_model.py`
(`test_take_up_before_and_at_the_reference_age`, `test_pensioners_2025_are_those_of_the_statistics`,
`test_women_below_65_with_a_pension_fall_to_those_who_draw_early`); `tests/test_benefits_formulas.py`
(`test_observed_take_up_divides_by_the_population_and_the_open_class_by_all_older`).

**Festgelegt von:** der KI (Claude).

<a id="c-1-3"></a>

## C-1.3 Basisjahr beobachtet, Regler ab 2026

**Frage:** Verändern Regler des Referenzalters das Basisjahr 2025?

**Entscheid:** Nein, die Regler des Referenzalters wirken erst ab 2026, das Recht des Basisjahres steht in festen
amtlichen Parametern ohne Regler, und die Renten im Dezember 2025 sind jene der Statistik.

1. Reformregler des Referenzalters sind nur `reference_age_men` und `reference_age_women`.
2. `reference_age_base_year` (65 Jahre), die Werte der Frauen bis Jahrgang 1963 und
   `ahv21_last_cohort_old_reference_age` beschreiben das Recht 2025. Sie haben keinen Regler, und eine Szenariodatei,
   die sie ändert, wird mit einer Meldung abgewiesen.
3. Die Altersrenten 2025 sind auf die Zahlen der Statistik gesetzt. Gerechnet ist 2025 nur der Rentenzuschlag der
   Übergangsgeneration.

**Begründung:** Die AHV-Statistik vom Dezember 2025 ist unter dem Recht von 2025 entstanden, und wer 2025 eine Rente
hat, hat sie nach diesem Recht. Ein Regler, der etwa das Referenzalter der Männer auf 67 setzt, darf darum nicht
Renten von 2025 streichen. Er gilt für die Jahrgänge, die nach 2025 das Referenzalter erreichen
([Entscheid C-1.1 (Referenzalter je Jahrgang, einmal für alle Module)](C-1-rentenalter-und-rentenbezug.md#c-1-1)).
Verschöbe ein Regler das Basisjahr, stimmte der Start nicht mehr mit Statistik und Betriebsrechnung überein, und der
Kalibrierungsfaktor würde an falschen Renten gemessen
([Entscheid C-5.2 (Kalibrierungsfaktor der Renten)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-2)).

Das Recht von 2025 braucht trotzdem eigene Parameter. Alle drei Module müssen wissen, zu welchem Recht ihre Daten
gehören; die Erwerbsquoten des BFS etwa gehören zum geltenden Recht. Diese Werte sind Tatsachen, keine Annahmen, und
haben darum keinen Regler. Eingaben, die nicht zusammenpassen, brechen den Lauf mit einer Meldung ab
([Entscheid Q-2.11 (Unstimmige Eingaben brechen den Lauf ab)](Q-2-parameter.md#q-2-11)), und an den Rändern seines
Bereichs gibt ein Regler ein mögliches Ergebnis oder bricht mit einer Meldung ab
([Entscheid Q-2.10 (Regler und Reglerbereiche)](Q-2-parameter.md#q-2-10)).

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 21 Abs. 1, S. 15; Übergangsbestimmungen zu AHV 21, Bst. a, S. 84.
- `as_2023_92` (Fedlex, AHV 21), Fundstelle: S. 2, Art. 21 Abs. 1.
- `bfs_ahv_renten_alter` und `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten), Fundstelle: Würfel
  px-x-1305000000_103 und px-x-1305000000_101, Dezember 2025.

**Verworfene Alternativen:**

- Regler verschieben auch das Basisjahr: Der Start widerspräche Statistik und Betriebsrechnung.
- Das Recht des Basisjahres als Regler: Ein Regler gäbe einer Tatsache den Anschein einer Annahme; verstellt änderte
  er Grössen des Basisjahres in Demografie und Erwerb (Restlebenserwartung 2025, Erwerbstätige im Rentenalter).
- Das Recht des Basisjahres als Parameter des Erwerbs allein: Alle drei Module brauchen es; es gehört zum gemeinsamen
  Referenzalter.

**Wirkung:** Kein Regler des Referenzalters ändert ein Ergebnis von 2025. Ein anderer Wert der festen Parameter des
Rechts 2025 änderte in den Leistungen nur den Rentenzuschlag 2025, um Bruchteile einer Million Franken
(Beschreibungen der Parameter in `parameters/base.yaml`).

**Im Modell:** Parameter `reference_age_base_year`, `reference_age_women_cohort_1960` bis
`reference_age_women_cohort_1963`, `ahv21_last_cohort_old_reference_age`, `reference_age_men`, `reference_age_women`.
Methodenbericht, Kapitel «Leistungen», Abschnitt «Bezugsquote» (Gleichung `@eq-basisjahr`). Code:
`src/ahv_model/reference_age.py`, Funktion `reference_age_of_cohorts`; `src/ahv_model/benefits/start_values.py`,
Funktionen `fixed_to_statistics` und `take_up_from_statistics` (Abbruch, wenn die Startwerte vor oder im Jahr des
Referenzalters eine Quote unter 0 oder über 1 ergeben); `src/ahv_model/benefits/yearly_table.py`, Funktion
`check_benefits`.

**Regler:** ja für die Reform (`reference_age_men`, `reference_age_women`, 60 bis 70 Jahre, ab 2026); nein für das
Recht des Basisjahres, weil es eine Tatsache beschreibt.

**Geprüft:** `tests/test_reference_age.py` (`test_only_the_two_reform_sliders_have_a_slider`,
`test_no_slider_of_the_reference_age_moves_the_base_year_of_a_module`,
`test_a_time_path_on_the_law_of_the_base_year_is_rejected`,
`test_a_single_value_on_the_law_of_the_base_year_is_rejected_too`); `tests/test_benefits_model.py`
(`test_another_reference_age_leaves_the_base_year_as_observed`,
`test_reference_ages_with_a_slider_do_not_describe_the_base_year`, `test_every_slider_end_gives_possible_results`,
`test_impossible_inputs_stop_with_a_message`).

**Festgelegt von:** der KI (Claude). Das Recht des Basisjahres steht im Gesetz.

<a id="c-1-4"></a>

## C-1.4 Wirkung eines höheren Referenzalters und Weitergabe an das Verhalten

**Frage:** Wie gross ist die Wirkung eines höheren Referenzalters auf die AHV, woraus besteht sie, und stimmt sie mit den
Zahlen des Bundesrates überein?

**Entscheid:** Ein höheres Referenzalter lässt einen Jahrgang im Rentenbestand fehlen und die Jahrgänge länger arbeiten. Davon
kommen zwei Drittel im Verhalten an (Ecoplan); der Vorbezug bleibt ab 63 Jahren und wird gekürzt (Art. 40 AHVG, Art. 56bis AHVV).

1. **Wirkung.** Ein Jahr mehr lässt in jedem Jahr den jüngsten Jahrgang im Rentenbestand fehlen: bei sofortiger Einführung
   und voller Weitergabe im Jahr 2030 3,47 Mrd. Franken (5,3 % der Ausgaben), danach 4,0 bis 4,6 % der Ausgaben bis 2100. Mit den
   Ausgaben wächst auch der Jahrgang, darum hängt der Anteil kaum am Altersquotienten.
2. **Fünf Teile.** Die Wirkung auf den Fonds ist die Summe aus den eingesparten Renten, den zusätzlichen Beiträgen, dem
   tieferen Bundesbeitrag (20,2 % der Ersparnis), der Mehrwertsteuer samt übrigen Einnahmen und den Zinsen auf dem höheren
   Fonds. Die Teile summieren sich bis 2130 ohne Rest ([Methodenbericht](../methodenbericht/c-leistungen.qmd#sec-wirkung-referenzalter), `@eq-wirkung-fonds`).
3. **Weitergabe.** Die Erwerbsquoten ab 55 Jahren (Modul B) und die Zahl der Altersrenten (Modul C) folgen dem Referenzalter
   nur zum Anteil `reference_age_pass_through` der Erhöhung, Voreinstellung 0,66 (Ecoplan für das BSV: das Erwerbsaustrittsalter
   steigt um 0,66 Jahre je Jahr Rentenalter). Was das Gesetz selbst festlegt (Hinterlassenenrenten, Beitragsjahre, Freibetrag nach
   dem Referenzalter), folgt dem vollen Referenzalter. Ohne höheres Referenzalter wirkt der Wert nicht.
4. **Vorbezug nach Gesetz.** Das Gesetz nennt das Mindestalter des Vorbezugs als Zahl, 63 Jahre (Art. 40 Abs. 1 AHVG). Es bleibt, wenn
   das Referenzalter steigt, und das Fenster des Vorbezugs wird länger (bei Referenzalter 66 drei Jahre). Der Regler
   `early_withdrawal_minimum_age_shift` ist der Anteil der Erhöhung, um den das Mindestalter steigt: 0 ist das Gesetz, 1 die zweite Variante der
   Botschaft zur Renteninitiative (Vorbezug höchstens zwei Jahre vor dem Referenzalter). Im längeren Fenster gilt dieselbe Quote
   des Vorbezugs wie im bisherigen.
5. **Kürzung.** Wer vor dem Referenzalter des Gesetzes bezieht, bekommt die Rente ein Leben lang um 6,8 % je Jahr gekürzt, in Schritten von Monaten
   (Art. 40a AHVG, Art. 56bis AHVV). Wer wegen der Weitergabe unter 1 vor dem Referenzalter bezieht, ist gekürzt, auch mit 65 bei Referenzalter 66.
   Die Kürzung geht mit der Neurente in den Jahrgang ein (`@eq-kuerzung` im Methodenbericht).
6. **Knopf.** Das Beispiel «Rentenalter 66» der Webseite erhöht das Referenzalter von Männern und Frauen ab 2030 um je
   3 Monate pro Jahr (wie bei AHV 21), also auf 66 Jahre ab 2033 (wie bei der Renteninitiative), und rechnet mit diesen
   Voreinstellungen. Die obere Grenze (alle gehen ein Jahr später, das Mindestalter steigt mit) steht auf derselben Karte.
7. **Mit 45 Beitragsjahren.** Setzt das Referenzalter 66 sofort ein, hat jeder Jahrgang 45 mögliche Beitragsjahre, und die
   Variante «45 Jahre für die volle Rente» ([C-3.9](C-3-hoehe-der-altersrenten.md#c-3-9)) kürzt nichts. Beim stufenweisen Knopf
   haben die Jahrgänge 2030 bis 2032 weniger als 45 mögliche Jahre (44,25 bis 44,75) und bekommen 98,3 bis 99,4 % der
   Neurente; ab 2033 keine Kürzung.

**Begründung:** *Mechanismus.* Mit einem Referenzalter, das ein Jahr höher liegt, beginnt der Bezug der Altersrente der
Jahrgänge ein Jahr später. Im Rentenbestand fehlt dann in jedem Jahr der jüngste Jahrgang, und mit ihm seine Renten samt
13. Altersrente. Das ist ein Jahrgang der 65-Jährigen (2030 rund 60 000 Männer und 61 000 Frauen) mal Bezugsquote (98,6 und
98,3 % einige Jahre nach dem Referenzalter) mal Neurente (1,573 und 1,442 Minimalrenten) mal Minimalrente (1305 Franken
im Monat) mal 12: 2,81 Mrd. Franken; das Modell zeigt bei den Altersrenten in der Schweiz 2,71 Mrd. Franken. Die Ersparnis ist
kein Anteil am Defizit, sondern am Rentenbestand: Ein Jahrgang gegen die rund zwanzig Jahrgänge im Bestand ist stabil
4 bis 5 % der Ausgaben, auch wenn die Bevölkerung altert. Das Defizit des Basisfalls ist dagegen klein, 2 bis 6 % der
Ausgaben (2030 3,1 %, 2035 5,8 %, 2040 4,0 %, 2070 2,2 %, ab 2088 ein Überschuss), weil die Alterung schon darin steckt. Darum
kehrt ein Jahr mehr den Verlauf um. 2035, wenn das Basisdefizit am grössten ist, bleibt bei sofortiger Einführung und voller
Weitergabe ein kleines Defizit (minus 1,1 %).

*Zerlegung* (Referenzalter 66 sofort, volle Weitergabe, Mrd. Franken, laufende Preise). Im Jahr 2030: Renten minus 3,47 (davon
Altersrenten Schweiz minus 2,71, Ausland minus 0,46, 13. Altersrente minus 0,26, Hinterlassenenrenten plus 0,07), Beiträge
plus 0,81, Bundesbeitrag minus 0,70, Mehrwertsteuer 0,00, Zinsen plus 0,34. Zusammengezählt bis 2040 (Fonds plus 61,8 Mrd.,
von 35,8 auf 111,9 % einer Jahresausgabe): eingesparte Renten plus 47,3, Beiträge plus 12,4, Bundesbeitrag minus 9,6, Zinsen
plus 11,6. Bis 2070 sind von plus 420 Mrd. schon 195 Mrd. Zinsen. Die Mehrwertsteuer wirkt erst ab 2041, weil sie bis
2040 der Entwicklung des BSV und danach den AHV-Einkommen folgt. Die Zinsen auf dem höheren Fonds und auf der
kleineren Schuld im Basisfall haben denselben Satz (Entscheid D-2.5, Zuschlag 0).

*Eichung an Tabelle 5 der Botschaft zur Renteninitiative.* Die Botschaft (Quelle `bbl_2022_1711`, Preise 2022, mit AHV 21)
nennt für Rentenalter 66 in Schritten von 2 Monaten pro Jahr ab 2028 (66 Jahre ab 2033) im Jahr 2030 minus 882 Mio.
Franken Ausgaben und plus 218 Mio. Beiträge, im Jahr 2032 minus 1496 und plus 383 Mio. Das Modell auf demselben Zeitplan,
auf Preise von 2022 umgerechnet und ohne die 13. Altersrente, die die Tabelle von 2022 nicht kennt (Verhältnis Modell zu Bund,
Ausgaben 2030 und 2032):

| Lauf | 2030 | 2032 |
|---|---|---|
| Alle gehen ein Jahr später, das Fenster des Vorbezugs wandert mit, keine Kürzung (das Modell vor diesem Entscheid) | 1,67 | 1,61 |
| Weitergabe 0,66 (Ecoplan) | 1,07 | 1,03 |
| Dazu das Mindestalter des Vorbezugs bleibt bei 63 Jahren (Art. 40 AHVG) | 0,97 | 0,96 |
| Dazu die Kürzung von 6,8 % je Jahr (Art. 56bis AHVV): die Voreinstellung | 1,04 | 1,06 |

Jeder Wert der letzten Zeile steht im Gesetz oder in einer Quelle; keiner ist an die Zahlen des Bundes angepasst. Mit der 13. Altersrente,
wie das Modell sie zahlt, liegt die Voreinstellung bei 1,12 und 1,15. Die Beiträge liegen beim 1,53fachen (2030) und 1,18fachen
(2032) des Bundes. Der Unterschied ist der Zeitpunkt: Das Modell verschiebt die Erwerbsquoten ganzer Jahrgänge ab 55 Jahren
schon vor dem Referenzalter (Entscheid B-2.2), der Bund bleibt in seinen Zahlen bei der Erhöhung des Jahres (die Beiträge 2030 und
2032 des Bundes verhalten sich wie die Erhöhungen, 0,57 zu 0,6; im Modell 0,73). Die zusätzlichen Vollzeitstellen 2033 sind
rund 52 600 und liegen in der Spanne von Ecoplan (36 000 bis 90 000, Botschaft S. 31); bei der oberen Grenze sind es 79 700.
Ein erstes Alter der Verschiebung von 62 statt 55 trifft die Beiträge 2032 auf 0 %; es wird nicht übernommen, weil Ecoplan für die
Erwerbsbeteiligung die über 58-Jährigen nennt.

*Gegenprobe mit den Frauen von AHV 21.* Für ein ganzes Jahr der Frauen (Referenzalter 64 auf 65) nennt der Bund 2030 minus
1230 Mio. Franken (Botschaft zur Renteninitiative, Tabelle 5, Spalten «Referenzalter»; Botschaft AHV 21, Tabelle 4-2: 1243 Mio. in Preisen
von 2019) und plus 204 Mio. Beiträge. Das BSV rechnete 2019 mit einem Vorbezug ab 62 Jahren bei Referenzalter 65, das
Mindestalter blieb also stehen, und mit allen, die später gehen. Mit diesen Annahmen trifft das Modell die Zahl auf 2 %
(minus 1249 Mio. ohne 13. Altersrente); wandert das Mindestalter mit, ist es 8 %. Die Beiträge der Frauen trifft das Modell mit der
Weitergabe 0,66 auf 1 % und mit 1 auf 42 % zu hoch. Die beiden Zahlen des Bundes gehören zu zwei Annahmen über das Verhalten, und das
Modell trifft jede mit der Annahme, die dazu gehört; die jüngere und besser belegte ist die der Renteninitiative, sie ist die Voreinstellung.

*Umlageergebnis nach dem Bericht des BSV.* Der Bericht an die SGK-N vom 25. April 2023 (Quelle `bsv_bericht_renteninitiative_2023`)
gibt das Umlageergebnis mit und ohne Renteninitiative bis 2050 an; die Differenz ist 2030 0,92, 2032 1,58, 2035 2,3 und 2040 3,1 Mrd.
Franken. Das Modell liegt ohne die 13. Altersrente mit der Voreinstellung 17, 12, 14 und 18 % darüber, ohne die Kürzung bei 13, 5, 2 und
minus 2 %, mit der oberen Grenze beim 1,5- bis 1,8fachen. Die Erläuterungen des Bundesrates zur Abstimmung vom 3. März 2024
(Quelle `bundesrat_erlaeuterungen_renteninitiative_2024`) nennen für das Rentenalter 66 ab 2033 rund 2 Mrd. Franken Entlastung der AHV
pro Jahr; das Modell rechnet auf dem Zeitplan der Initiative im Jahr 2033 (Preise 2022) mit 1,9 Mrd. Franken weniger Ausgaben ohne
13. Altersrente.

*Was die Eichung zeigt und was nicht.* Sie zeigt, dass die Voreinstellung die Ausgaben der amtlichen Tabelle trifft, ohne an sie
angepasst zu sein: Weitergabe, Mindestalter des Vorbezugs und Kürzung kommen aus Quelle und Gesetz, und jeder der drei Schritte bewegt das Ergebnis
in die Richtung, die die Sache verlangt. Sie zeigt nicht, wie gross die Kürzung auf lange Sicht ist: Sie wirkt ein Leben lang und
ist darum der grösste Einzelposten nach 2050 (Fonds 2070 beim Knopf: 117 % mit, 57 % ohne Kürzung). Das Modell nimmt den Satz der Verordnung; die um
40 % tieferen Sätze bei kleinen Einkommen (Art. 40a Abs. 3 AHVG) und bei Frauen der Übergangsgeneration (Art. 40c AHVG) fehlen, ebenso höhere Neurenten
durch mehr Beitragsjahre (Entscheid C-3.2); beides macht die Kürzung zu gross, und das BSV liegt in der langen Frist näher an der Rechnung ohne Kürzung.
Der Satz für Vorbezüge über zwei Jahre steht nicht in der Verordnung; das Modell setzt die Gerade fort.

**Quellen:**

- `bbl_2022_1711` (Fedlex, Botschaft zur Renteninitiative), Fundstelle: Seiten der PDF-Datei: S. 20 bis 23 (Zeitplan, Tabellen 1
  und 2), S. 25 f. (Auswirkungen auf die AHV, flexibler Rentenbezug), S. 28 (EL, IV), S. 31 (Szenario «Zentral» von Ecoplan,
  0,66; 36 000 bis 90 000 Vollzeitäquivalente im Jahr 2033), S. 47 bis 51 (Tabellen 1 bis 5).
- `bsv_bericht_renteninitiative_2023` (BSV, Bericht an die SGK-N vom 25. April 2023), Fundstelle: S. 4, Tabelle «Finanzperspektiven
  der AHV: Übersicht»; S. 2 f. (Modell des BSV).
- `bundesrat_erlaeuterungen_renteninitiative_2024` (Erläuterungen des Bundesrates zur Abstimmung vom 3. März 2024), Fundstelle: S. 24
  (rund 2 Mrd. Franken ab 2033, IV rund 200 Mio. Franken).
- `bbl_2019_6305` (Fedlex, Botschaft zur AHV 21), Fundstelle: Tabelle 4-2 (Anhebung des Referenzalters der Frauen, Preise 2019);
  Ziff. 4.1.4.4 (Vorbezug ab 62 Jahren in der Vorlage).
- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 21 Abs. 1, S. 15; Art. 40 Abs. 1, S. 31; Art. 40a, S. 32.
- `ahvv_2026` (Fedlex, AHVV), Fundstelle: Art. 56bis Abs. 1, S. 46 (Kürzungssätze).

**Verworfene Alternativen:**

- Weitergabe 1 als Voreinstellung: Sie liegt bei der Renteninitiative um das 1,6- bis 1,7fache über dem Bund; sie bleibt als obere
  Grenze auf der Karte und als Regler.
- Das Mindestalter des Vorbezugs wandert mit dem Referenzalter (Anteil 1): Das Gesetz nennt 63 Jahre, und die Botschaft zur
  Renteninitiative legt sich nicht fest; es bleibt ein Regler, die Voreinstellung ist das Gesetz.
- Keine Kürzung: Sie liegt in der langen Frist näher am Bericht des BSV, widerspricht aber dem Gesetz; die Rechnung ohne sie steht
  als Vergleich in `docs/rentenalter-66.md`.
- Die versicherungstechnischen Kürzungssätze der Botschaft zu AHV 21 (4,0 %, 7,7 %, 11,1 %): Die Verordnung in Kraft setzt 6,8 % je Jahr.
- Weitergabe nur bei den Erwerbsquoten: erklärte die Ausgaben des Bundes nicht (die Ersparnis an Renten ist nach Abzug des
  Bundesbeitrags rund drei Viertel der Wirkung auf das Umlageergebnis).
- Das erste Alter der Verschiebung der Erwerbsquoten (B-2.2) auf 62 Jahre setzen, um die Beiträge zu treffen: Ecoplan nennt die
  über 58-Jährigen, und die Beiträge sind nicht der Massstab für das Verhalten.
- Vorbezug und Frühpensionierung im Einzelnen: Das BSV selbst modelliert sie in seinem Modell nicht im Detail, und keine amtliche
  Quelle gibt die Daten dazu (Bericht des BSV, S. 1).
- Rückwirkung auf Löhne, Zuwanderung und andere Sozialversicherungen: Das Modell kennt keine Rückwirkungen
  ([Entscheid L-1.4](L-1-szenarien-und-rechtsstand.md#l-1-4)); die Botschaft nennt Mehrkosten ausserhalb der AHV (2032: IV 250
  Mio. Franken, EL zur IV 72 Mio.; EL zur AHV minus 248 Mio.; Sozialhilfe nicht beziffert). Die Entlastung der AHV ist
  darum keine Entlastung des Staates im selben Mass.
- Sofortige Einführung im Knopf: Sie lässt 2026 den ganzen Männerjahrgang 1961 ohne Rente und zeigt die Wirkung eines Hebels, nicht
  die einer Reform. AHV 21 und die Renteninitiative führen stufenweise ein.

**Wirkung:** Der Basisfall bleibt bitgleich (35,8 % im Jahr 2040, −86,4 % im Jahr 2070, Fonds leer im Jahr 2049), ebenso Tief, Hoch und
jedes Szenario ohne höheres Referenzalter. Referenzalter 66, Fonds in % einer Jahresausgabe 2040 und 2070 (Lauf `scripts/rentenalter66.py`, Ergebnis in
[`docs/rentenalter-66.md`](../rentenalter-66.md)):

| Lauf | Fonds 2040 | Fonds 2070 | Fonds unter null im Jahr |
|---|---|---|---|
| Basisfall | 35,8 | −86,4 | 2049 |
| 66 sofort ab 2026, obere Grenze (der frühere Knopf) | 111,9 | 178,4 | nie |
| 66 ab 2033 (ab 2030), obere Grenze | 87,7 | 146,9 | nie |
| 66 ab 2033 (ab 2030), alle später, Mindestalter 63 | 85,4 | 141,5 | nie |
| **Knopf: dasselbe mit den Voreinstellungen** | **72,3** | **116,7** | nie |
| Knopf ohne Kürzung | 67,5 | 57,1 | nie |

**Im Modell:** Parameter `reference_age_pass_through` (Annahme, `set_by: KI (Claude)`), `early_withdrawal_minimum_age_shift` (gesetzlicher Wert 0),
`early_withdrawal_reduction_rate` (Verordnung, 0,068), `reference_age_men`, `reference_age_women`. Gleichungen `@eq-weitergabe`,
`@eq-vorbezug-fenster`, `@eq-kuerzung` und `@eq-wirkung-fonds` im Kapitel «Leistungen» des Methodenberichts (Abschnitt «Wirkung eines höheren
Referenzalters»). Code: `src/ahv_model/reference_age.py`, Funktionen `behavioural_reference_ages` und `early_drawing_extension`;
`take_up_rate` in `src/ahv_model/benefits/pensioners.py`; `early_drawing_reduction` in `src/ahv_model/benefits/pension_level.py`;
`run_labour` und `run_benefits` (Argumente `behaviour_reference_age` und `window_extension`); `src/ahv_model/reference_age_effect.py`
(Zerlegung, Handrechnungen, Zahlen des Bundes); `scripts/rentenalter66.py`; `web/examples.yaml` (Knopf).

**Regler:** ja, `reference_age_pass_through` und `early_withdrawal_minimum_age_shift` (je 0 bis 1, in Hundertsteln).

**Geprüft:** `tests/test_referenzalter_wirkung.py` (unter anderem `test_the_five_parts_add_up_to_the_effect_on_the_fund_to_the_last_year`,
`test_one_cohort_times_the_new_pension_meets_the_saving_of_the_old_age_pensions`,
`test_the_defaults_meet_table_5_of_the_federal_council`,
`test_every_step_from_the_old_model_to_the_defaults_comes_from_the_law_or_a_source`,
`test_the_model_meets_the_figure_of_the_federal_council_for_the_women_of_ahv_21`,
`test_the_base_case_is_the_same_whatever_the_pass_through_and_the_minimum_age`,
`test_the_button_raises_the_reference_age_by_three_months_a_year_from_2030_to_66_in_2033`); Webtest
`tests/test_web_ux.py` (Karte des Beispiels).

**Festgelegt von:** der KI (Claude). Die Zahlen des Bundes stehen in den amtlichen Quellen.

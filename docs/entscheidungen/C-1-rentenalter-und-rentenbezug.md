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
3. Der Vorbezug beginnt zwei Jahre vor dem Referenzalter, als Vereinfachung des Gesetzes (siehe Begründung).
4. Zwischen ganzen Jahren seit dem Referenzalter ist die Quote linear.
5. Quoten über eins bleiben stehen, sie werden nicht gedeckelt.

**Begründung:** Die Zahl der Renten folgt der Bevölkerung der Demografie. Welcher Anteil eine Rente bezieht, hängt vor
allem davon ab, wie weit jemand vom Referenzalter entfernt ist: Das Gesetz erlaubt den Vorbezug ab dem vollendeten
63. Altersjahr (Art. 40 Abs. 1 AHVG), den Frauen der Übergangsgeneration ab dem vollendeten 62. Altersjahr (Art. 40c
AHVG); nach dem Referenzalter kann man aufschieben. Darum hängt die Quote vom Abstand zum Referenzalter ab, nicht vom
Alter allein. Mit AHV 21 verschiebt sich die Quote der Frauen mit ihrem Referenzalter, und ein Regler auf dem
Referenzalter verschiebt sie ebenso.

Das Gesetz nennt für den Vorbezug ein festes Alter, das Modell einen Abstand: Es setzt den Beginn vereinfacht zwei
Jahre vor das Referenzalter (`early_withdrawal_years`). Bei einem Referenzalter von 65 Jahren ist das genau das Alter
63 des Gesetzes. Für die Frauen der Übergangsgeneration (Referenzalter 64,25 bis 65 Jahre) beginnt der Vorbezug im
Modell mit 62,25 bis 63 statt mit 62 Jahren. Ein Regler auf dem Referenzalter verschiebt im Modell auch den Beginn des
Vorbezugs; nach dem Wortlaut von Art. 40 Abs. 1 AHVG bliebe er bei 63 Jahren.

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

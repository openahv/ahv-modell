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

1. Ab 65 Jahren sind die Quoten beobachtet: Renten der AHV-Statistik geteilt durch die Bevölkerung, bei den Frauen ohne
   die Witwen, die diese Statistik mitzählt ([Entscheid C-1.6](#c-1-6)).
2. Unter 65 Jahren gibt die Statistik je Geschlecht nur eine Zahl:
   - Männer: Sie ergibt die Vorbezugsquote (6,4 Prozent der 63- und 64-Jährigen).
   - Frauen: Die Quote im Jahr des Referenzalters folgt jener der Männer (90,6 Prozent). Vor dem Referenzalter beziehen 5,6
     Prozent, in den Jahrgängen 1961 bis 1969 mehr ([Entscheid C-1.6](#c-1-6)).
3. Der Vorbezug beginnt zwei Jahre vor dem Referenzalter des geltenden Rechts, also mit 63, bei den Frauen der Jahrgänge
   1961 bis 1969 mit 62 (siehe Begründung); steigt das Referenzalter über das geltende Recht, bleibt er bei 63 Jahren und
   sein Fenster wird länger ([C-1.4](#c-1-4)).
4. Zwischen ganzen Jahren seit dem Referenzalter ist die Quote linear.
5. Quoten über eins bleiben stehen, sie werden nicht gedeckelt.

_Die Quoten der Frauen gelten so ab Version 2.0._ Vorher kam ihre Vorbezugsquote aus dem Verhältnis der Vorbezüge von Frauen
und Männern (5,3 Prozent), und im Jahr des Referenzalters bezogen nur 78,0 Prozent.

**Begründung:** Die Zahl der Renten folgt der Bevölkerung der Demografie. Welcher Anteil eine Rente bezieht, hängt vor
allem davon ab, wie weit jemand vom Referenzalter entfernt ist: Das Gesetz erlaubt den Vorbezug ab dem vollendeten
63. Altersjahr (Art. 40 Abs. 1 AHVG), den Frauen der Übergangsgeneration ab dem vollendeten 62. Altersjahr (Art. 40c
AHVG); nach dem Referenzalter kann man aufschieben. Darum hängt die Quote vom Abstand zum Referenzalter ab, nicht vom
Alter allein. Mit AHV 21 verschiebt sich die Quote der Frauen mit ihrem Referenzalter, und ein Regler auf dem
Referenzalter verschiebt sie ebenso.

Das Gesetz nennt für den Vorbezug ein festes Alter, das Profil der Quote einen Abstand: Es setzt den Beginn zwei Jahre vor
das Referenzalter des geltenden Rechts (`early_withdrawal_years`). Bei einem Referenzalter von 65 Jahren ist das genau das
Alter 63 des Gesetzes. Die Frauen der Übergangsgeneration haben ein eigenes Fenster ab 62 Jahren und eine eigene Quote
([Entscheid C-1.6](#c-1-6)). Ein Regler auf dem Referenzalter lässt das Mindestalter nach dem Wortlaut von
Art. 40 Abs. 1 AHVG bei 63 Jahren; das Fenster wird länger, und die Kürzung gilt für jedes Jahr vor dem Referenzalter
([Entscheid C-1.4 (Wirkung eines höheren Referenzalters und Weitergabe an das Verhalten)](#c-1-4), mit dem Regler
`early_withdrawal_minimum_age_shift` für die andere Wahl des Gesetzgebers).

Die Quoten bleiben auf dem Stand Dezember 2025, wie im Basismodell des BSV. Vorbezug und Aufschub ändern sich
langsam, und eine eigene Prognose des Verhaltens hätte keine amtliche Grundlage. Der Würfel der AHV-Statistik nach
Alter (eine Datentabelle des BFS) beginnt bei 65 Jahren. Für die Jüngeren nimmt das Modell die Differenz zum Würfel nach
Wohnsitz: 7’306 Männer und 38’112 Frauen im Dezember 2025. Bei den Männern sind das alles Vorbezüge. Bei den Frauen stecken
darin auch jene des Jahrgangs 1961, die 2025 mit 64,25 Jahren ihr Referenzalter erreicht hatten, und es fehlen die Witwen, die
der Würfel nach Alter mitzählt. Wie das Modell die Teile trennt, steht in [Entscheid C-1.6](#c-1-6).

Nach Einzelalter stehen die Renten auch unter 65 Jahren in einem Auszug des Rentenregisters, den das BSV dem Code seines
Basismodells beilegt (`bsv_basismodell_2025_code`). Das Modell übernimmt daraus keine Zahl, weil nicht geklärt ist, ob man sie
weitergeben darf.

Einzelne Alter haben eine Quote über eins (Frauen mit 99 Jahren, Männer ab 100), weil Bevölkerung und
Rentenstatistik nicht deckungsgleich sind. Das Modell übernimmt die beobachtete Zahl, damit der Bestand 2025 genau
getroffen ist.

**Quellen:**

- `bfs_ahv_renten_alter` (BFS, AHV-Renten in der Schweiz nach Alter), Fundstelle: Würfel px-x-1305000000_103,
  Anzahl Renten nach Geschlecht und Alter, Dezember 2025 (Tabelle `old_age_pensions_switzerland`).
- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten nach Rententyp und Wohnsitz), Fundstelle: Würfel
  px-x-1305000000_101, Rententyp «Altersrente», Wohnsitzstaat «Schweiz», Anzahl Renten 2025 (810’729 Männer,
  1’007’429 Frauen).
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

**Wirkung:** Die Quoten bestimmen die Zahl der Altersrenten in der Schweiz und damit den grössten Posten der
Ausgaben. Mit AHV 21 sinkt die Zahl der Frauen unter 65 Jahren mit einer Rente bis 2028 auf jene im Vorbezug.

**Im Modell:** Parameter `early_withdrawal_years`, `old_age_pensions_early_men`, `old_age_pensions_early_women`; Tabelle
`old_age_pensions_switzerland`; für die Frauen die Parameter von [Entscheid C-1.6](#c-1-6). `early_withdrawals_cohort_men` und
`early_withdrawals_cohort_women` haben seither keine Wirkung mehr, sie stehen nur noch als Beleg. Gleichungen
`@eq-rentner-ch`, `@eq-quote-beobachtet`, `@eq-vorbezug-maenner` und `@eq-vorbezug-frauen` im Kapitel «Leistungen».
Code: `src/ahv_model/benefits/start_values.py`, Funktionen `take_up_from_statistics`, `observed_take_up` und
`rates_past_reference_age`; `src/ahv_model/benefits/pensioners.py`, Funktionen `take_up_rate`, `early_rate`,
`first_rate_from_early_pensions`, `take_up_profile` und `pensioners`.

**Regler:** Die beobachteten Quoten ab 65 Jahren haben keinen Regler, sie sind Statistik. Regler haben die amtlichen
Werte `early_withdrawal_years` (1 bis 5 Jahre), `early_withdrawals_cohort_men` (5’000 bis 30’000),
`early_withdrawals_cohort_women` (0 bis 30’000), `old_age_pensions_early_men` (1’000 bis 20’000 Renten) und
`old_age_pensions_early_women` (38’000 bis 45’000 Renten). Die Webseite bietet keinen davon an
([Entscheid Q-2.10 (Regler und Reglerbereiche)](Q-2-parameter.md#q-2-10), Punkt 7): `early_withdrawal_years` liest das Modell nur im
Basisjahr, und Zahl und Summe der Renten unter 65 Jahren gehören zusammen ([Entscheid C-1.6](#c-1-6)).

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

**Entscheid:** Ein höheres Referenzalter lässt einen Jahrgang im Rentenbestand fehlen und die Jahrgänge länger arbeiten. Beim Bezug
kommt es ganz an, beim Erwerb zur Hälfte, wie beim BSV seit Mai 2026. Der Vorbezug bleibt ab 63 Jahren und wird gekürzt.

1. **Wirkung.** Ein Jahr mehr lässt in jedem Jahr den jüngsten Jahrgang im Rentenbestand fehlen: bei sofortiger Einführung ab 2026
   und an der oberen Grenze im Jahr 2030 3,45 Mrd. Franken (5,2 % der Ausgaben), ab 2035 4,0 bis 4,5 % der Ausgaben bis 2100. Mit den
   Ausgaben wächst auch der Jahrgang, darum hängt der Anteil kaum am Altersquotienten.
2. **Fünf Teile.** Die Wirkung auf den Fonds ist die Summe aus den eingesparten Renten, den zusätzlichen Beiträgen, dem
   tieferen Bundesbeitrag (20,2 % der Ersparnis), der Mehrwertsteuer samt übrigen Einnahmen und den Zinsen auf dem höheren
   Fonds. Die Teile summieren sich bis 2130 ohne Rest ([Methodenbericht](../methodenbericht/c-leistungen.qmd#sec-wirkung-referenzalter), `@eq-wirkung-fonds`).
3. **Weitergabe.** Es gibt zwei Anteile. Die Zahl der Altersrenten (Modul C) folgt dem Referenzalter ganz
   (`reference_age_pass_through`, Voreinstellung 1), die Erwerbsquoten ab 55 Jahren (Modul B) folgen ihm zur Hälfte
   (`reference_age_pass_through_labour`, Voreinstellung 0,5). Bis Version 1.0 galten 0,66 für beides, die Annahme des Bundes von
   2022. Was das Gesetz selbst festlegt (Hinterlassenenrenten, Beitragsjahre, Freibetrag nach
   dem Referenzalter), folgt dem vollen Referenzalter. Im geltenden Recht wirken die Werte nicht; für ein tieferes
   Referenzalter gilt [Entscheid C-1.5](#c-1-5).
4. **Vorbezug nach Gesetz.** Das Gesetz nennt das Mindestalter des Vorbezugs als Zahl, 63 Jahre (Art. 40 Abs. 1 AHVG). Es bleibt, wenn
   das Referenzalter steigt, und das Fenster des Vorbezugs wird länger (bei Referenzalter 66 drei Jahre). Der Regler
   `early_withdrawal_minimum_age_shift` ist der Anteil der Erhöhung, um den das Mindestalter steigt: 0 ist das Gesetz, 1 die zweite Variante der
   Botschaft zur Renteninitiative (Vorbezug höchstens zwei Jahre vor dem Referenzalter). Im längeren Fenster gilt dieselbe Quote
   des Vorbezugs wie im bisherigen. Wer schon vor dem Startjahr vorbezieht, behält das alte Mindestalter ([Entscheid C-1.7](#c-1-7)).
5. **Kürzung.** Wer vor dem Referenzalter des Gesetzes bezieht, bekommt die Rente ein Leben lang um 6,8 % je Jahr gekürzt, in Schritten von Monaten
   (Art. 40a AHVG, Art. 56bis Abs. 1 AHVV). Die Sätze gelten seit 1997 und sind in der Fassung der Verordnung vom 1.1.2027 dieselben; der
   Bundesrat passt sie vor der Reform AHV 2030 nicht an, darum bleibt 6,8 % die Voreinstellung für alle Prognosejahre. Wer vorbezieht, hat die
   gekürzte Rente vom ersten Monat an, auch mit 65 bei Referenzalter 66. Dort sind es drei Jahre vor dem Referenzalter, also 20,4 statt 13,6 %.
   Wer vor dem Startjahr begonnen hat, behält die alte Kürzung.
   Ab dem Alter, ab dem alle beziehen, trägt der ganze Jahrgang die Kürzung im Mittel. Bei einer Weitergabe unter 1 kommt für alle die Zeit
   bis zum Referenzalter dazu (`@eq-kuerzung` und `@eq-rente-vor-bezugsalter` im Methodenbericht). Der Fonds 2070 liegt beim Knopf mit dem Satz des
   Gesetzes bei 83 %, mit dem versicherungstechnisch neutralen Satz von 4,0 % bei 70 %, ohne Kürzung bei 53 % (Tabelle unter «Begründung»).
6. **Knopf.** Das Beispiel «Rentenalter 66» der Webseite erhöht das Referenzalter von Männern und Frauen ab 2030 um je
   3 Monate pro Jahr (wie bei AHV 21), also auf 66 Jahre ab 2033 (wie bei der Renteninitiative), und rechnet mit diesen
   Voreinstellungen. Die obere Grenze (alle arbeiten auch ein ganzes Jahr länger, das Mindestalter steigt mit) steht auf derselben Karte, ebenso
   die Antwort auf «Reicht das?» und die Spanne der Kürzung (Fonds 2070 mit dem Satz des Gesetzes, dem neutralen Satz und ohne Kürzung).
7. **Mit 45 Beitragsjahren.** Setzt das Referenzalter 66 sofort ein, hat jeder Jahrgang 45 mögliche Beitragsjahre, und die
   Variante «45 Jahre für die volle Rente» ([C-3.9](C-3-hoehe-der-altersrenten.md#c-3-9)) kürzt nichts. Beim stufenweisen Knopf
   haben die Jahrgänge 2030 bis 2032 weniger als 45 mögliche Jahre (44,25 bis 44,75) und bekommen 99,2 bis 99,7 % der
   Neurente, weil bei gut der Hälfte Jugendjahre das Fehlende füllen; ab 2033 keine Kürzung.

**Begründung:** *Mechanismus.* Mit einem Referenzalter, das ein Jahr höher liegt, beginnt der Bezug der Altersrente der
Jahrgänge ein Jahr später. Im Rentenbestand fehlt dann in jedem Jahr der jüngste Jahrgang, und mit ihm seine Renten samt
13. Altersrente. Das ist ein Jahrgang der 65-Jährigen (2030 rund 60 000 Männer und 61 000 Frauen) mal Bezugsquote (98,6 und
97,1 % einige Jahre nach dem Referenzalter) mal Neurente (1,589 und 1,446 Minimalrenten) mal Minimalrente (1305 Franken
im Monat) mal 12: 2,81 Mrd. Franken. Das Modell zeigt bei den Altersrenten in der Schweiz 2,65 Mrd. Franken. Ein grosser Teil des
Unterschieds kommt davon, dass die Renten der Ehemänner später gekürzt werden, wenn auch die Frauen später beziehen
([Entscheid C-3.12](C-3-hoehe-der-altersrenten.md#c-3-12)). Die Ersparnis ist
kein Anteil am Defizit, sondern am Rentenbestand: Ein Jahrgang gegen die rund zwanzig Jahrgänge im Bestand ist stabil
4 bis 5 % der Ausgaben, auch wenn die Bevölkerung altert. Das Defizit des Basisfalls ist dagegen klein, 2 bis 6 % der
Ausgaben (2030 3,5 %, 2035 6,2 %, 2040 4,2 %, 2070 2,8 %, ab 2090 ein Überschuss), weil die Alterung schon darin steckt. Darum
kehrt ein Jahr mehr den Verlauf um. 2035, wenn das Basisdefizit am grössten ist, bleibt bei sofortiger Einführung und an der oberen
Grenze ein kleines Defizit (minus 1,5 %).

*Zerlegung* (Referenzalter 66 sofort ab 2026, obere Grenze, Mrd. Franken, laufende Preise). Im Jahr 2030: Renten minus 3,45 (davon
Altersrenten Schweiz minus 2,65, Ausland minus 0,45, 13. Altersrente minus 0,26, Rentenzuschlag minus 0,07), Beiträge
plus 0,77, Bundesbeitrag minus 0,70, Mehrwertsteuer 0,00, Zinsen plus 0,30. Zusammengezählt bis 2040 (Fonds plus 59,3 Mrd.,
von 29,8 auf 102,6 % einer Jahresausgabe): eingesparte Renten plus 46,2, Beiträge plus 11,9, Bundesbeitrag minus 9,3, Zinsen
plus 10,6. Bis 2070 sind von plus 408 Mrd. schon 185 Mrd. Zinsen. Die Mehrwertsteuer wirkt erst ab 2041, weil sie bis
2040 der Entwicklung des BSV und danach den AHV-Einkommen folgt. Die Zinsen auf dem höheren Fonds und auf der
kleineren Schuld im Basisfall haben denselben Satz, real 2 Prozent ([Entscheid D-2.5 (Negativer
Fonds)](D-2-fonds-und-anlageergebnis.md#d-2-5)).

*Warum 1 beim Bezug?* Das BSV schreibt am 20. Mai 2026, der Bezug der Rente verschiebe sich in der Schweiz nahezu eins zu eins mit dem Referenzalter,
wenn man besondere Regeln für Übergangsjahrgänge ausklammert. Die AHV-Statistik passt dazu: Mit der normalen Kürzung von 6,8 % beziehen in jedem
Jahrgang nur rund 10 % vor, Frauen mit dem Referenzalter 64 so selten wie Männer mit 65. Als die Frauen nur 3,4 % Kürzung zahlten, war es
rund ein Viertel (Grafik G13). Der Vorbezug hängt also am Preis und am Abstand zum Referenzalter, nicht am Alter. Die Studie hinter der Aussage des
BSV misst dasselbe: Als das Rentenalter der Frauen von 62 auf 64 Jahre stieg, bezogen sie je Jahr 7 bis 8 Monate später, und nochmals 4 Monate, als
die Kürzung auf 6,8 % stieg. Mit 0,66 nähme das Modell an, dass ein Drittel jedes Jahrgangs mit voller Kürzung im Jahr vor dem Referenzalter
geht. Das passt zu keiner Beobachtung. Wer aufhört zu arbeiten, kann die Zeit bis zum Referenzalter mit der zweiten Säule überbrücken.

*Warum 0,5 beim Erwerb?* Das BSV rechnet mit 50 %. Die Studie misst 5 bis 8 Monate späteren Austritt je Jahr Rentenalter und keinen, als nur die Kürzung stieg. Der
Bund nahm 2022 noch 0,66 an (Ecoplan, Botschaft, S. 31). Diese Zahl misst den Austritt aus dem Erwerb, nicht den Bezug der Rente.

*Probe an der Reihe des BSV.* Das BSV rechnet ein Beispiel: Referenzalter 66 für alle, sofort ab 2030, zu Preisen von 2025. Es zählt den Bestand vom
Dezember für das ganze Jahr ([Entscheid C-5.8](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-8)). Zählt das Modell den Dezember gleich, trifft es die
Ersparnis nach Abzug des Bundesbeitrags von 2030 bis 2040 auf 0,3 % (26,7 gegen 26,6 Mrd. Franken) und die zusätzlichen Beiträge auf 1 % (4,5 gegen 4,6
Mrd.). In den einzelnen Jahren liegt es bei der Ersparnis 8 % darunter bis 6 % darüber. Das BSV lässt auch das Mindestalter des Vorbezugs ein
Jahr mitwandern, das Modell lässt es bei 63 Jahren und kürzt dafür mehr. Rechnet das Modell das ebenso wie das BSV, spart es 27,5 Mrd. Franken,
3 % mehr als das BSV. Mit 0,66 für beides wären es bei der Ersparnis 22 % zu wenig und bei den
Beiträgen 29 % zu viel. Das BSV gibt die Reihen nur als Grafik, sie sind auf rund 2 Mio. Franken genau abgelesen. Es nennt sie illustrativ und eine
grobe Obergrenze, weil eine Erhöhung ohne Ausgleich für die ersten Jahrgänge kaum durchsetzbar sei.

*Die Zahlen des Bundes von 2022.* Die Botschaft zur Renteninitiative (Quelle `bbl_2022_1711`, Tabelle 5, Preise 2022, mit AHV 21)
nennt für Rentenalter 66 in Schritten von 2 Monaten pro Jahr ab 2028 (66 Jahre ab 2033) im Jahr 2030 minus 882 Mio.
Franken Ausgaben und plus 218 Mio. Beiträge, im Jahr 2032 minus 1496 und plus 383 Mio. Das Modell auf demselben Zeitplan,
auf Preise von 2022 umgerechnet, mit der Zählweise des Bundes und ohne die 13. Altersrente, die die Tabelle von 2022 nicht kennt (Verhältnis
Modell zu Bund, Ausgaben 2030 und 2032):

| Lauf | 2030 | 2032 |
|---|---|---|
| Alle gehen ein Jahr später, das Fenster des Vorbezugs wandert mit, keine Kürzung | 1,69 | 1,50 |
| Weitergabe 0,66 bei Bezug und Erwerb, die Annahme des Bundes von 2022, das Fenster wandert mit dem Verhalten, keine Kürzung | 1,08 | 0,96 |
| Dazu das Mindestalter des Vorbezugs bleibt bei 63 Jahren (Art. 40 AHVG) | 0,93 | 0,91 |
| Dazu die Kürzung von 6,8 % je Jahr (Art. 56bis AHVV) | 1,08 | 1,08 |
| Voreinstellung (1 beim Bezug, 0,5 beim Erwerb) | 1,55 | 1,52 |

Mit den Annahmen von 2022 liegt das Modell 8 % über den Zahlen von 2022, mit jenen von 2026 trifft es die Zahlen von 2026. Kein Wert ist an die Zahlen des Bundes
angepasst. Mit der Weitergabe allein (zweite Zeile) liegt es 2030 um 8,1 % darüber und verfehlt damit knapp die Prüfschwelle von 8 %. Der Bund rechnete in Tabelle 5 mit angepassten Kürzungssätzen (Anmerkung 3 der Tabelle: «Die Kürzungssätze werden angepasst»); gemeint sind
die tieferen, versicherungstechnisch neutralen Sätze der Botschaft zu AHV 21. Mit ihnen (4,0 % je Jahr) liegt das Modell bei 1,02 und 1,01.

*Beiträge im ersten Jahr: eine bekannte Grenze.* Im ersten Jahr zeigt das Modell 28 % mehr zusätzliche Beiträge als das BSV, danach liegt es in jedem Jahr
auf 5 % genau. Ursache ist der Zeitpunkt: Das Modell verschiebt die Erwerbsquoten ganzer Jahrgänge ab 55 Jahren schon vor dem Referenzalter
(Entscheid B-2.2), beim BSV baut sich die Wirkung auf. Die Verschiebung auf die Jahre nahe am Referenzalter zu beschränken, geht
sauber (`participation_shift_first_age`; der Basisfall bleibt für jeden Wert bitgleich), aber es löst nichts, weil dann die Beiträge der
übrigen Jahre fehlen (Verhältnis Modell zu Bund, die drei Spalten rechts mit der Annahme von 2022):

| Erstes Alter der Verschiebung | Reihe des BSV 2030 | Reihe des BSV 2030 bis 2040 | Renteninitiative 2030 | Renteninitiative 2032 | Frauen von AHV 21 (2030) |
|---|---|---|---|---|---|
| **55 (Voreinstellung)** | **1,28** | **1,00** | **1,47** | **1,15** | **0,94** |
| 58 (Ecoplan nennt die über 58-Jährigen) | 1,24 | 0,97 | 1,41 | 1,12 | 0,91 |
| 60 | 1,18 | 0,93 | 1,32 | 1,06 | 0,86 |
| 62 | 1,05 | 0,86 | 1,14 | 0,96 | 0,79 |

Die Voreinstellung bleibt 55. Die zusätzlichen Vollzeitstellen der Renteninitiative liegen 2033 bei 39 800 (Voreinstellung), 52 600 (Annahme von
2022) und 79 700 (obere Grenze), also in der Spanne von Ecoplan (36 000 bis 90 000, Botschaft S. 31).

*Gegenprobe mit den Frauen von AHV 21.* Für ein ganzes Jahr der Frauen (Referenzalter 64 auf 65) nennt der Bund 2030 minus
1230 Mio. Franken (Botschaft zur Renteninitiative, Tabelle 5, Spalten «Referenzalter»; Botschaft AHV 21, Tabelle 4-2: 1243 Mio. in Preisen
von 2019) und plus 204 Mio. Beiträge. Das BSV rechnete 2019 mit allen, die später gehen, und bucht den leichteren Vorbezug in einer eigenen
Spalte. Gleich gezählt (Mindestalter wandert mit, Dezember für das ganze Jahr, ohne 13. Altersrente) spart das Modell minus 1179 Mio., 4 % weniger als
der Bund. Die Zahl prüft die spätere Kürzung der Ehemänner nicht ([Entscheid C-3.12](C-3-hoehe-der-altersrenten.md#c-3-12)): Ohne sie läge das Modell
7 % darüber, und ob der Bund sie mitrechnete, ist offen. Die Beiträge der Frauen trifft das Modell mit 0,66 auf 6 %, mit 0,5 liegt es 27 % darunter.

*Umlageergebnis nach dem Bericht des BSV von 2023.* Der Bericht an die SGK-N vom 25. April 2023 (Quelle `bsv_bericht_renteninitiative_2023`)
gibt das Umlageergebnis mit und ohne Renteninitiative bis 2050 an; die Differenz ist 2030 0,92, 2032 1,58, 2035 2,3 und 2040 3,1 Mrd.
Franken. Mit der Annahme von 2022 und den neutralen Sätzen, mit denen auch das BSV rechnete, liegt das Modell 15, 8, 8 und 8 % darüber, mit der Kürzung des
Gesetzes 19, 13, 15 und 20 %, mit der Voreinstellung 47, 39, 28 und 32 %. Die Erläuterungen des Bundesrates zur Abstimmung vom 3. März 2024
(Quelle `bundesrat_erlaeuterungen_renteninitiative_2024`) nennen für das Rentenalter 66 ab 2033 rund 2 Mrd. Franken Entlastung der AHV
pro Jahr; mit der Annahme von 2022 und der Zählweise des Bundes sind es im Modell 2,0 Mrd. Franken weniger Ausgaben (2033, Preise 2022, ohne
13. Altersrente), mit der Voreinstellung 2,75 Mrd.

*Was der Abgleich zeigt und was nicht.* Das Modell rechnet aus denselben Annahmen dasselbe wie der Bund. Welche Annahme über das Verhalten stimmt, zeigt er nicht. Dafür
stehen die Beobachtungen oben. Auch die lange Frist prüft er nicht: Die Reihe des BSV reicht bis 2040, und die
Kürzung baut sich erst mit den Jahrgängen auf, die sie trifft.

*Sätze der Kürzung und Rechtsstand.* Das Gesetz lässt den Bundesrat die Sätze nach versicherungsmathematischen Grundsätzen festlegen und alle
zehn Jahre prüfen (Art. 40a Abs. 1 und 2 AHVG). Die Verordnung nennt 6,8 % für ein Jahr und 13,6 % für zwei (Art. 56bis Abs. 1 AHVV, S. 46). Das ist
das Recht von 2022, das Recht von 2026 und nach der Fassung von Fedlex vom 19.12.2026 auch das Recht ab dem 1.1.2027
(Quelle `ahvv_2027`: Die Änderung vom 2.10.2026, AS 2026 541, berührt Art. 56bis nicht; dieselben Sätze nennen die Berechnungsvorschriften des BSV
ab dem 1.1.2027, Abschnitt 6.3.1). Das Parlament hat die Neufestsetzung der Sätze auf frühestens den 1.1.2027 gelegt (Übergangsbestimmung e zur
Änderung vom 17.12.2021, S. 84). Der Bundesrat hat sie nicht vorgenommen und verzichtet darauf, sie vor der Reform AHV 2030 anzupassen
(Erläuternder Bericht vom 20.5.2026, S. 45); diese Reform will die Sätze von der Lebenserwartung lösen und nach Anreizen festlegen, ihr
Ausgang ist offen. Für die Prognosejahre bleibt darum 6,8 % die Voreinstellung, ohne Zeitpfad. Die versicherungstechnisch neutralen Sätze der
Botschaft zu AHV 21 sind 4,0 % für ein Jahr, 7,7 % für zwei und 11,1 % für drei (BBl 2019 6305, Tabelle 4-7, S. 6366); das Modell rechnet sie
als 4,0 % je Jahr.

*Tiefere Sätze bei kleinen Einkommen.* Sie gelten heute nur für die Frauen der Übergangsgeneration (die das Referenzalter in den ersten neun
Jahren nach dem 1.1.2025 erreichen; Art. 34bis Abs. 3, Art. 40c AHVG, Art. 56quater AHVV, befristet bis 2033), als Ausgleich für die Erhöhung
ihres Referenzalters auf 65. Sie gehören darum nicht zu einer allgemeinen Erhöhung auf 66. Art. 40a Abs. 3 AHVG nennt zwar für alle einen um
40 % tieferen Satz bei einem durchschnittlichen Jahreseinkommen bis zur vierfachen Mindestrente (60 480 Franken, Stand 2026), aber er hängt an
der Neufestsetzung der Sätze: Die Verordnung setzt ihn nicht um, und der Bundesrat will die Sätze vor AHV 2030 nicht ändern (Erläuternder
Bericht, S. 45). Das Modell hat diesen Abschlag nicht. Er wäre eine mögliche Begleitmassnahme einer Erhöhung des Referenzalters, kein fehlender
Teil des geltenden Rechts. Der Vorentwurf AHV 2030 sieht für die tiefste Einkommensklasse 2,4 % je Jahr vor (Tabelle 2, S. 46); bekäme jede
vorbeziehende Person diesen Satz, was die obere Grenze der Entlastung ist, läge der Fonds 2070 beim Knopf bei 63 % statt 83 %.

*Empfindlichkeit der Kürzung.* Der Knopf mit den Voreinstellungen bei fünf Sätzen (Zahlen in [`docs/rentenalter-66.md`](../rentenalter-66.md),
Abschnitt 8; Fonds in % einer Jahresausgabe, Verhältnisse Modell zu Bund und zum Bericht des BSV, ohne 13. Altersrente):

| Kürzung je Jahr des Vorbezugs | Fonds 2040 | Fonds 2070 | Fonds 2100 | Mit der Annahme von 2022: Ausgaben 2030 / 2032 gegen Tabelle 5 | Umlageergebnis 2040 gegen das BSV |
|---|---|---|---|---|---|
| **Gesetz: 6,8 % (Voreinstellung)** | **70,8** | **82,6** | **204,4** | **1,08 / 1,08** | **1,20** |
| Versicherungstechnisch neutral: 4,0 % | 69,7 | 70,4 | 173,3 | 1,02 / 1,01 | 1,08 |
| Vorentwurf AHV 2030 im Mittel der Einkommensklassen: 5,1 % | 70,1 | 75,2 | 185,5 | 1,04 / 1,04 | 1,13 |
| Tiefste Klasse des Vorentwurfs AHV 2030: 2,4 %, für alle | 69,0 | 63,4 | 155,7 | 0,98 / 0,97 | 1,02 |
| Keine Kürzung | 68,1 | 53,0 | 129,5 | 0,93 / 0,91 | 0,92 |

Die Kürzung nach Gesetz macht beim Fonds 2070 30 Prozentpunkte aus, 15 % der ganzen Wirkung des Knopfes (194 Prozentpunkte gegenüber dem
Basisfall); bis 2040 sind es nur 2,7 Punkte, weil die Kürzung mit den Jahrgängen wächst, die sie trifft. Warum eine lebenslange Kürzung mehr
sparen kann als ein Jahr späterer Rentenbeginn: Ein Jahr später spart der AHV eine Jahresrente, 4,0 % je Jahr zahlen auf der Grundlage der
Botschaft genau eine Jahresrente zurück, und die gesetzlichen 6,8 % sparen das 1,7fache davon. Im Modell liegen die Altersrenten in der Schweiz
2070 um 6,8 % unter dem Basisfall, wenn alle wie bisher mit 65 gehen und gekürzt sind, und um 4,2 %, wenn alle ein Jahr später und ohne Kürzung
gehen. Mit der Voreinstellung gehen die meisten ein Jahr später. Darum zählt der Satz weniger als mit der Annahme von 2022.

*Wer schon vor dem Startjahr vorbezieht* ([Entscheid C-1.7](#c-1-7), Punkt 7), behält im Modell die alte Kürzung ein Leben lang und das alte
Mindestalter. Beides ist eine Annahme. Bei der AHV 21 galt für laufende Vorbezüge von Frauen das alte Recht nur bis zum Referenzalter, dann wurde ihre
Rente neu berechnet (Übergangsbestimmung c). Das alte Mindestalter von 62 Jahren liess sie nur im Jahr des Inkrafttretens gelten (Übergangsbestimmung d),
das Modell lässt das alte Mindestalter für alle gelten, die vorher beginnen konnten. Zählte das neue Recht für alle Vorbezüge, läge der Fonds beim Knopf
2040 um 0,3 und 2070 um 0,7 Punkte höher.

*Reicht das Referenzalter 66?* Der Knopf verbessert das Umlageergebnis von 2033 bis 2070 jedes Jahr um 3,5 bis 4,3 % der Ausgaben. Ohne Reform fehlen 2,8 bis 6,2 %. Der
Fonds bleibt darum in jedem Jahr über null. Unter einer Jahresausgabe, dem Richtwert von Art. 107 Abs. 3 AHVG, liegt er trotzdem von 2027 bis 2079 (tiefster
Stand 67 % im Jahr 2045), mit dem neutralen Satz bis 2086 und ohne Kürzung bis 2095. Mehrkosten in anderen Kassen sind nicht eingerechnet (siehe «Verworfene
Alternativen», Rückwirkung).

*Rechnet der Satz des Gesetzes auf lange Sicht zu günstig?* Eher ja. Das Gesetz verlangt Sätze «nach versicherungsmathematischen Grundsätzen» und eine Prüfung
mindestens alle zehn Jahre (Art. 40a Abs. 2 AHVG); nach der Botschaft zu AHV 21 wären das 4,0 % und nicht 6,8 %. Auch der Bund nahm in seinen Rechnungen
tiefere Sätze an (Tabelle 5, Anmerkung 3; Bericht des BSV vom 25. April 2023, Fussnote 2: «Änderungen der Kürzungssätze nach 2027»). Der Vorentwurf AHV 2030 geht
einen anderen Weg: 2,4 % bei tiefen, 6,8 % bei mittleren und 7,5 % bei hohen Einkommen (Tabelle 2, S. 46). Der Satz der Zukunft ist also offen, und 6,8 % für alle
liegt am günstigen Rand für die AHV. Im Mittel ergibt der Vorentwurf 5,1 %: Von den Altersrenten in der Schweiz vom Dezember 2025 liegen
42,8 % in der tiefsten, 25,8 % in der mittleren und 31,4 % in der höchsten der drei Einkommensklassen (AHV-Statistik, Tabellen T9.1 bis T9.3).
Dazu kommt, dass das Modell für Vorbezüge über zwei Jahre die Gerade fortsetzt, obwohl die Verordnung dort keinen Satz
nennt, und dass höhere Neurenten durch mehr Beitragsjahre fehlen (Entscheid C-3.2). Die Voreinstellung bleibt trotzdem beim geltenden Recht
([Entscheid L-1.2](L-1-szenarien-und-rechtsstand.md#l-1-2)), aus vier Gründen. Erstens ändert das Modell bei einer Reform nur, was die
Person einstellt; jeder andere Wert bleibt Recht, und 6,8 % ist das Recht jedes Jahres, für das es eines gibt. Zweitens ist kein anderer Satz
besser belegt: 4,0 % war nie in Kraft, der Bundesrat will diesen Weg ausdrücklich nicht mehr gehen (Erläuternder Bericht, S. 45), und sein
Vorentwurf ist eine Vernehmlassungsvorlage. Drittens ändert der Satz die Antwort bis 2050 kaum (Fonds 2040 zwischen 68,1 und 70,8 %, 2050 zwischen 62
und 71 %). Viertens trennen die Zahlen des Bundes die Sätze nicht, weil sie bis 2032 oder 2040 reichen. Darum ist der Satz seit der Kontrolle vom Dezember 2026 ein
Regler, und die Karte nennt die Spanne neben dem Ergebnis (Fonds 2070 83 % nach Gesetz, 75 % im Mittel des Vorentwurfs, 70 % neutral, 53 % ohne
Kürzung). In keinem der fünf Fälle fällt der Fonds unter null.

**Quellen:**

- `bsv_hintergrund_referenzalter_2026` (BSV, Hintergrunddokument vom 20. Mai 2026), Fundstelle: S. 2 (Bezug nahezu eins zu eins), S. 7 (Anteil 50 %
  beim Erwerb), S. 1 und 11 (illustrativ, grobe Obergrenze), Grafiken G.2 (Ersparnis), G.4 (Beiträge) und G.6 (Summe).
- `bsv_ahv_statistik_2025` (BSV, AHV-Statistik 2025), Fundstelle: S. 10 und 11, Grafik G13 (Vorbezug nach Jahrgang und Geschlecht).
- `lalive_magesan_staubli_2020` (Lalive, Magesan, Staubli), Fundstelle: S. 3 und 16, Tabelle 4 (Bezug und Austritt aus dem Erwerb nach der Erhöhung des
  Rentenalters der Frauen). Das BSV stützt sich auf die Fassung von 2023.
- `bbl_2022_1711` (Fedlex, Botschaft zur Renteninitiative), Fundstelle: Seiten der PDF-Datei: S. 20 bis 23 (Zeitplan, Tabellen 1
  und 2), S. 25 f. (Auswirkungen auf die AHV, flexibler Rentenbezug), S. 28 (EL, IV), S. 31 (Szenario «Zentral» von Ecoplan,
  0,66; 36 000 bis 90 000 Vollzeitäquivalente im Jahr 2033), S. 47 bis 51 (Tabellen 1 bis 5).
- `bsv_bericht_renteninitiative_2023` (BSV, Bericht an die SGK-N vom 25. April 2023), Fundstelle: S. 4, Tabelle «Finanzperspektiven
  der AHV: Übersicht»; S. 1, Fussnote 2 (Änderungen der Kürzungssätze nach 2027); S. 2 f. (Modell des BSV).
- `bundesrat_erlaeuterungen_renteninitiative_2024` (Erläuterungen des Bundesrates zur Abstimmung vom 3. März 2024), Fundstelle: S. 24
  (rund 2 Mrd. Franken ab 2033, IV rund 200 Mio. Franken).
- `bbl_2019_6305` (Fedlex, Botschaft zur AHV 21), Fundstelle: Tabelle 4-2 (Anhebung des Referenzalters der Frauen, Preise 2019);
  Ziff. 4.1.4.4 (Vorbezug ab 62 Jahren in der Vorlage); Tabelle 4-7, S. 6366 (versicherungstechnisch neutrale Kürzungssätze 4,0, 7,7 und 11,1 %).
- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 21 Abs. 1, S. 15; Art. 34bis Abs. 3, S. 28; Art. 40 Abs. 1, S. 31; Art. 40a Abs. 1 bis 3, S. 32;
  Art. 40c, S. 31 f. (Frauen der Übergangsgeneration); Übergangsbestimmungen c und d (laufende Vorbezüge, Mindestalter im Jahr des
  Inkrafttretens) und e zur Änderung vom 17.12.2021, S. 84 (Neufestsetzung der Sätze
  frühestens auf den 1.1.2027).
- `ahvv_2026` (Fedlex, AHVV), Fundstelle: Art. 56bis Abs. 1, S. 46 (Kürzungssätze, Stand 1.1.2026).
- `ahvv_2027` (Fedlex, AHVV, Fassung ab 1.1.2027), Fundstelle: Art. 56bis Abs. 1, S. 46 (dieselben Sätze); Art. 56quater, S. 47 (Übergangsgeneration).
- `bsv_ahv2030_erlaeuternder_bericht_2026` (BSV, Erläuternder Bericht zur Vernehmlassung AHV 2030), Fundstelle: S. 45 f., Abschnitt 3.1.2.2 und
  Tabelle 2 (der Bundesrat passt die Sätze nicht vor der Reform an; Entwurf mit 2,4, 6,8 und 7,5 % je nach Einkommen).
- `bfs_ahv_t09_1_einkommen_maenner`, `bfs_ahv_t09_2_einkommen_frauen`, `bfs_ahv_t09_3_einkommen_paare` (BFS, AHV-Statistik), Fundstelle:
  Blatt «2025», Spalte «Total», Einkommensklassen bis 60 480, bis 75 600 und über 75 600 Franken (Mittel der Sätze des Vorentwurfs).

**Verworfene Alternativen:**

- Weitergabe 0,66 für Bezug und Erwerb (bis Version 1.0): die Annahme des Bundes von 2022. Das BSV hat sie 2026 ersetzt, und beim Bezug passt sie nicht
  zur Statistik des Vorbezugs. Wer sie einstellt, bekommt die Zahlen von 2022.
- Beim Bezug 0,55 und beim Erwerb 0,66, wie Ecoplan die ältere Studie zusammenfasst: Damals bekamen die Frauen den Vorbezug neu und zum halben Preis. Heute
  gibt es ihn vor und nach einer Erhöhung zum gleichen Preis.
- Das Mindestalter des Vorbezugs wandert mit dem Referenzalter (Anteil 1): Das Gesetz nennt 63 Jahre, und die Botschaft zur
  Renteninitiative legt sich nicht fest; es bleibt ein Regler, die Voreinstellung ist das Gesetz.
- Keine Kürzung: Sie liegt in der langen Frist näher am Bericht des BSV, widerspricht aber dem Gesetz; die Rechnung ohne sie steht
  als Vergleich in der Tabelle der Empfindlichkeit und in `docs/rentenalter-66.md`.
- Die versicherungstechnisch neutralen Kürzungssätze der Botschaft zu AHV 21 (4,0 %, 7,7 %, 11,1 %) als Voreinstellung: Die Verordnung setzt 6,8 % je Jahr,
  auch in der Fassung vom 1.1.2027, und der Bundesrat ändert sie vor AHV 2030 nicht; als Empfindlichkeit gerechnet (Tabelle oben).
- Die tieferen Sätze bei kleinen Einkommen im Basisfall und im Knopf: Sie gelten heute nur für die Frauen der Übergangsgeneration, und Art. 40a
  Abs. 3 AHVG ist nicht umgesetzt; eine Begleitmassnahme, deren obere Grenze die Zeile mit 2,4 % in der Tabelle oben zeigt.
- Das erste Alter der Verschiebung der Erwerbsquoten (B-2.2) auf 62 Jahre setzen, um die Beiträge des ersten Jahres zu treffen: Dann fehlen 14 % der
  Beiträge aller Jahre (Tabelle oben).
- Vorbezug und Frühpensionierung im Einzelnen: Das BSV selbst modelliert sie in seinem Modell nicht im Detail, und keine amtliche
  Quelle gibt die Daten dazu (Bericht des BSV, S. 1).
- Rückwirkung auf Löhne, Zuwanderung und andere Sozialversicherungen: Das Modell kennt keine Rückwirkungen
  ([Entscheid L-1.4](L-1-szenarien-und-rechtsstand.md#l-1-4)). Die Botschaft nennt Mehrkosten ausserhalb der AHV: in der IV 250
  Mio. Franken im Jahr 2032 und bei den EL zur IV 72 Mio. im Jahr. Bei den EL zur AHV fallen 248 Mio. weg. Die Zahlen zu den EL
  gelten ohne AHV 21, also bei den Frauen für zwei Jahre mehr. Die Sozialhilfe ist nicht beziffert. Die Entlastung der AHV ist
  darum keine Entlastung des Staates im selben Mass.
- Sofortige Einführung im Knopf: Sie lässt 2026 den ganzen Männerjahrgang 1961 ohne Rente und zeigt die Wirkung eines Hebels, nicht
  die einer Reform. AHV 21 und die Renteninitiative führen stufenweise ein.

**Wirkung:** Der Basisfall bleibt bitgleich, ebenso Tief, Hoch und
jedes Szenario ohne höheres Referenzalter. Referenzalter 66, Fonds in % einer Jahresausgabe 2040 und 2070 (Lauf `scripts/rentenalter66.py`, Ergebnis in
[`docs/rentenalter-66.md`](../rentenalter-66.md)):

| Lauf | Fonds 2040 | Fonds 2070 | Geld aufgebraucht im Jahr |
|---|---|---|---|
| Basisfall | 29,8 | −111,8 | 2045 |
| 66 sofort ab 2026, obere Grenze (der frühere Knopf) | 102,6 | 142,5 | nie |
| 66 ab 2033 (ab 2030), obere Grenze | 78,0 | 111,5 | nie |
| 66 ab 2033 (ab 2030), alle beziehen und arbeiten ein Jahr später, Mindestalter 63 | 76,7 | 112,8 | nie |
| **Knopf: dasselbe mit den Voreinstellungen** | **70,8** | **82,6** | nie |
| Knopf mit der Annahme des Bundes von 2022 (0,66 und 0,66) | 64,2 | 88,3 | nie |
| Knopf mit der versicherungstechnisch neutralen Kürzung (4,0 %) | 69,7 | 70,4 | nie |
| Knopf ohne Kürzung | 68,1 | 53,0 | nie |

Die «obere Grenze» gilt bis 2061. Ab 2062 liegt der Fonds mit dem Mindestalter 63 etwas höher (2070 112,8 gegen 111,5 %), weil ein Jahr mehr Vorbezug
mit 6,8 % Kürzung die AHV auf lange Sicht entlastet.

**Im Modell:** Parameter `reference_age_pass_through` und `reference_age_pass_through_labour` (Annahmen, `set_by: KI (Claude)`), `early_withdrawal_minimum_age_shift` (gesetzlicher Wert 0),
`early_withdrawal_reduction_rate` (Verordnung, 0,068, auch ab 1.1.2027), `participation_shift_first_age` (Annahme, 55; Empfindlichkeit oben),
`reference_age_men`, `reference_age_women`. Gleichungen `@eq-weitergabe`,
`@eq-vorbezug-fenster`, `@eq-kuerzung` und `@eq-wirkung-fonds` im Kapitel «Leistungen» des Methodenberichts (Abschnitt «Wirkung eines höheren
Referenzalters»). Code: `src/ahv_model/reference_age.py`, Funktionen `behavioural_reference_ages` und `early_drawing_extension`;
`take_up_rate` in `src/ahv_model/benefits/pensioners.py`; `early_drawing_reduction` in `src/ahv_model/benefits/pension_level.py`;
`run_labour` (Argument `behaviour_reference_age`) und `run_benefits` (Argumente `claiming_reference_age` und `window_extension`); `src/ahv_model/reference_age_effect.py`
(Zerlegung, Handrechnungen, Zahlen des Bundes, Sätze der Empfindlichkeit `NEUTRAL_REDUCTION_RATE`, `DRAFT_REDUCTION_RATE` und
`LOW_INCOME_REDUCTION_RATE`,
`run_paths` mit den Argumenten `reduction_rate` und `first_shifting_age`); `scripts/rentenalter66.py` (Abschnitte 8 und 9 der Zahlenseite);
`web/examples.yaml` (Knopf, `enough`); `fund_floor` und `example_enough` in `web/build.py` (Antwort auf «Reicht das?»).

**Regler:** ja, `reference_age_pass_through`, `reference_age_pass_through_labour` und `early_withdrawal_minimum_age_shift` (je 0 bis 1, in Hundertsteln) und
`early_withdrawal_reduction_rate` (0 bis 10 Prozent je Jahr, in Zehntelprozenten).

**Geprüft:** `tests/test_referenzalter_wirkung.py` (unter anderem `test_the_five_parts_add_up_to_the_effect_on_the_fund_to_the_last_year`,
`test_one_cohort_times_the_new_pension_meets_the_saving_of_the_old_age_pensions`,
`test_the_defaults_meet_the_series_of_the_bsv_of_2026`,
`test_the_shares_of_2022_meet_table_5_of_the_federal_council`,
`test_every_step_to_table_5_comes_from_the_law_or_a_source`,
`test_the_model_meets_the_figure_of_the_federal_council_for_the_women_of_ahv_21`,
`test_the_base_case_is_the_same_whatever_the_pass_through_and_the_minimum_age`,
`test_the_button_raises_the_reference_age_by_three_months_a_year_from_2030_to_66_in_2033`,
`test_the_rates_of_the_cut_are_the_law_and_the_sources`,
`test_each_lower_rate_of_the_cut_saves_less_and_the_difference_grows_with_the_years`,
`test_a_lifelong_cut_saves_more_than_one_year_later_in_the_long_run`,
`test_a_later_first_age_leaves_the_base_case_as_it_is`,
`test_a_later_first_age_meets_the_first_year_and_misses_the_others`,
`test_is_it_enough_the_fund_stays_above_zero_but_long_below_one_yearly_expenditure`,
`test_the_yearly_gain_of_the_button_is_about_as_large_as_the_gap_of_the_base_case`); Webtest
`tests/test_web_ux.py` (Karte des Beispiels).

**Festgelegt von:** der KI (Claude). Die Zahlen des Bundes stehen in den amtlichen Quellen.

<a id="c-1-5"></a>

## C-1.5 Wirkung eines tieferen Referenzalters

**Frage:** Was kostet es, wenn das Referenzalter sinkt, zum Beispiel auf 64 Jahre?

**Entscheid:** Die volle Rente steht ab dem tieferen Alter zu, darum beginnen alle Renten früher. Die Erwerbsquoten folgen nur zur Hälfte, und
die Senkung wirkt nicht vor ihrem Startjahr.

1. **Rente.** Der Bezug folgt dem tieferen Referenzalter ganz, auch wenn die Weitergabe (`reference_age_pass_through`) unter 1 liegt.
2. **Höhe.** Wer ab dem tieferen Alter bezieht, bekommt die ungekürzte Neurente, auch unter 65 Jahren. Wer noch davor bezieht, ist nur für die
   Jahre bis zum tieferen Alter gekürzt ([Entscheid C-1.7](#c-1-7)).
3. **Erwerb.** Die Erwerbsquoten ab 55 Jahren folgen dem Referenzalter wie bei einer Erhöhung zur Hälfte (`reference_age_pass_through_labour`, 0,5).
4. **Vorbezug.** Das Mindestalter bleibt bei 63 Jahren (Art. 40 Abs. 1 AHVG). Das Fenster des Vorbezugs wird kürzer, bei Referenzalter 64 ein
   Jahr, ab 63 Jahren gibt es keines mehr. Die Neurente enthält darum etwas weniger Kürzungen als 2025. Was jemand schon vor dem Startjahr
   vorbezogen hat, bleibt gekürzt. Der Regler für das Mindestalter (`early_withdrawal_minimum_age_shift`) ist ein Anteil einer Erhöhung und wirkt hier
   nicht.
5. **Startjahr.** Bis zum Startjahr gilt das bisherige Alter. Ab dann beziehen alle, die das neue Alter schon erreicht haben.

Gilt ab Version 2.0. Vorher galt die Weitergabe auch für den Bezug, die Renten unter 65 Jahren waren gekürzt wie Vorbezüge, und die Senkung wirkte
bis zu fünf Jahre vor dem Startjahr. Am 23. Dezember 2026 ist Punkt 4 berichtigt: Bis dahin bekamen Jahrgänge auch Kürzungen für Jahre zurück, die sie
schon vor dem Startjahr vorbezogen hatten, und der Regler für das Mindestalter erlaubte den Vorbezug schon mit 62 oder 61 Jahren.

**Begründung:** *Warum der Bezug ganz folgt.* Bei einer Erhöhung kann der Bezug auch nur zum Teil folgen: Wer die Rente vor dem
Referenzalter bezieht, ist dafür ein Leben lang gekürzt ([Entscheid C-1.4](#c-1-4)). Bei einer Senkung ist es umgekehrt: Wer trotzdem später
bezieht, bekommt einen Zuschlag im versicherungsmathematischen Gegenwert (Art. 39 Abs. 3 AHVG). Über die ganze Rente
gerechnet kostet das die AHV gleich viel, wie wenn die Person sofort bezöge. Das Modell zählt darum alle Renten ab dem neuen Alter, welche Weitergabe
auch eingestellt ist.

*Gegenprobe amtlich.* Die Senkung des Referenzalters der Frauen von 65 auf 64 Jahre ab 2030 ist die Umkehr von AHV 21. Der Bund nannte für den
Schritt von 64 auf 65 Jahre im Jahr 2030 1230 Mio. Franken (Botschaft zur Renteninitiative, Tabelle 5, Preise 2022). Zählt das Modell gleich (der Dezember für
das ganze Jahr, ohne 13. Altersrente und ohne den leichteren Vorbezug der Jahrgänge 1961 bis 1969, den der Bund in einer eigenen Spalte bucht), kostet die Senkung
1127 Mio. Franken. Beim Bund wandert das Fenster des Vorbezugs mit, im Modell bleibt das Mindestalter. Diese Vorbezüge kosteten 50 Mio. Franken. Zusammen sind es
1177 Mio., 4 % weniger als beim Bund. *Gegenprobe im Modell.* Referenzalter 64 kostet 2035 3,5 Mrd. Franken, Referenzalter 66 spart
3,4 Mrd.

*Warum nicht vor dem Startjahr.* Der Parameter nennt das Referenzalter des Jahrgangs, der im Jahr 65 wird
([Entscheid C-1.1](#c-1-1)). Bei einer Erhöhung passt das: Der Jahrgang geht später. Bei einer Senkung auf 60 Jahre ab 2030 wäre dieser Jahrgang schon
2025 60 Jahre alt gewesen und hätte die Rente vor dem Gesetz bezogen.

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 39 (Aufschub der Altersrente und Zuschlag im versicherungsmathematischen Gegenwert); Art. 40 Abs. 1,
  S. 31 (Vorbezug ab dem vollendeten 63. Altersjahr).
- `bbl_2022_1711` (Fedlex, Botschaft zur Renteninitiative), Fundstelle: Tabelle 5, Spalte «Referenzalter» (Frauen 64 auf 65: 2030 minus 1230 Mio.
  Franken, Preise 2022); S. 31 (Erwerbsaustrittsalter, 0,66 Jahre je Jahr Rentenalter).

**Verworfene Alternativen:**

- Weitergabe unter 1 auch beim Bezug, ohne Zuschlag für den Aufschub: Bei 0,66 fehlte ein Drittel der Kosten.
- Weitergabe unter 1 beim Bezug und ein lebenslanger Zuschlag für die übrigen: Derselbe Gegenwert mit einem weiteren Satz, den das Modell sonst nicht
  braucht.
- Volle Weitergabe auch bei den Erwerbsquoten: Dafür gibt es keinen Beleg ([Entscheid C-1.4](#c-1-4)).

**Wirkung:** Der Basisfall, Tief, Hoch, alle Szenariodateien und jedes höhere Referenzalter rechnen bitgleich. Referenzalter 64 für alle ab 2030: Fonds 2040
−17,3 statt 29,8 %, 2070 −307,6 statt −111,8 % einer Jahresausgabe (Lauf mit `reference_age_men` und `reference_age_women`, `reform: {value: 64, start: 2030}`).

**Im Modell:** Parameter `reference_age_men`, `reference_age_women`, `reference_age_pass_through_labour`. Gleichungen `@eq-senkung` und `@eq-rente-vor-bezugsalter` im
Kapitel «Leistungen» des Methodenberichts. Code: `reference_age_of_cohorts` und `claiming_reference_ages` in `src/ahv_model/reference_age.py`,
`share_at_reference_age` in `src/ahv_model/benefits/pensioners.py`.

**Regler:** ja, `reference_age_men` und `reference_age_women` (60 bis 70 Jahre).

**Geprüft:** `tests/test_rechenblatt.py` (`test_women_back_to_64_cost_what_the_step_to_65_saved`, `test_a_year_less_costs_about_what_a_year_more_saves`,
`test_a_lower_reference_age_acts_from_its_start_year_on`, `test_the_pass_through_moves_only_the_labour_force_when_the_reference_age_falls`),
`tests/test_early_pensions.py` (`test_a_cut_comes_back_only_for_years_that_nobody_has_drawn`,
`test_with_a_lower_reference_age_the_slider_of_the_earliest_age_does_nothing`) und
`tests/test_referenzalter_wirkung.py` (`test_a_lower_reference_age_is_claimed_in_full_and_the_window_of_early_drawing_shrinks`).

**Festgelegt von:** der KI (Claude).

<a id="c-1-6"></a>

## C-1.6 Witwen in der Rentenstatistik und erleichterter Vorbezug

**Frage:** Wie viele Frauen beziehen vor und im Jahr des Referenzalters eine Altersrente, wenn die Statistik nach Alter auch Witwen zählt und die Jahrgänge 1961 bis 1969 leichter vorbeziehen können?

**Entscheid:** Das Modell nimmt die Witwen ab 65 Jahren aus der Statistik der Altersrenten, leitet die Quote im Jahr des
Referenzalters von den Männern ab und rechnet den Vorbezug der Jahrgänge 1961 bis 1969 mit eigener Quote, eigenem
Fenster ab 62 und eigener Rentenhöhe.

1. Ende 2025 zählt die Statistik nach Alter 11’700 Witwen mit. Sie verteilen sich im gleichen Verhältnis auf alle Alter.
2. Zwischen dem Jahr des Referenzalters und dem Jahr danach steigt die Quote der Frauen wie jene der Männer.
3. Vor dem Referenzalter beziehen 5,6 Prozent der Frauen. In den Jahrgängen 1961 bis 1969 sind es seit dem 1. Januar
   2025, wenn die kleineren Kürzungen beginnen, 8 Prozent und ab 2028 10 Prozent.
4. Eine vorbezogene Rente ist so hoch wie bei den Männern (0,74 der Neurente), in der Übergangsgeneration 0,81.
5. Sinkt das Referenzalter, bleibt der Vorbezug der Übergangsgeneration ab 62 Jahren. Beim Referenzalter 62 gibt es keinen mehr.

_Gilt ab Version 2.0._ Vorher zählte das Modell die Witwen als Altersrentnerinnen, und der Vorbezug der Frauen folgte jenem der Männer.

**Begründung:** Die Statistik nach Alter zählt ab 65 Jahren auch Frauen, die im Rentenalter eine Witwenrente statt einer
Altersrente beziehen. Das steht in ihrer Anmerkung. Die Statistik nach Rentenart zählt sie bei den Witwen. Die Differenz
der beiden ist darum nicht die Zahl der Frauen unter 65 Jahren mit Altersrente, sondern um diese Witwen kleiner. Die
frühere Quote von 78 Prozent im Jahr des Referenzalters war die Folge davon, bei den Männern sind es 91 Prozent.

Wie viele Witwen es sind, folgt aus freien Zahlen. Die Differenz der Statistiken ist die Zahl der 64-jährigen Frauen mal
ihre Quote plus die Vorbezüge minus die Witwen. Mit der Quote der Männer ergibt das für 2015 bis 2023 eine Reihe, die um
525 im Jahr steigt. Der Bundesrat nennt für Dezember 2023 11’518 Witwen ab 64 Jahren. Setzt man diese Zahl ein, folgt eine
Vorbezugsquote von 5,6 Prozent.

Frauen der Jahrgänge 1961 bis 1969 können ab 62 Jahren vorbeziehen, mit kleineren Kürzungen (Art. 40c AHVG). Der Jahrgang
1961 hat 42 Prozent mehr Vorbezüge als der Jahrgang 1960: 10’083 von rund 73’000 versicherten Frauen, also 13,8 Prozent, sobald
alle drei Jahre des Vorbezugs zählen. Aus der Statistik vom Dezember 2025 folgen für das Alter 62 und 63 8 Prozent. Im Mittel der drei
Jahre sind das rund 10 Prozent. Bis Dezember 2024 zeigt die Statistik keinen Unterschied (5,4 und 5,7 Prozent), der leichtere
Vorbezug beginnt also mit dem Gesetz.

**Quellen:**

- `bfs_ahv_renten_alter` (BFS, Würfel px-x-1305000000_103) mit Anmerkung und
  `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, Würfel px-x-1305000000_101), Dezember 2013 bis 2025.
- `bfs_staendige_wohnbevoelkerung_alter` (BFS, Würfel px-x-0102030000_101), Frauen von 62 bis 65 Jahren.
- `ahvg_2026` (AHVG), Art. 24b, Art. 40 und Art. 40c.
- `bsv_ahv_statistik_2025` (AHV-Statistik 2025), S. 11: 7’100 Vorbezüge des Jahrgangs 1960.
- `bbl_2024_2768` (Botschaft zur Anpassung der Hinterlassenenrenten), Tabelle 1-1: Witwen im Rentenalter in der Schweiz,
  Dezember 2023.
- `bsv_chss_flexibler_rentenbezug_2026` (BSV, «AHV 21: Wer nutzt den flexiblen Rentenbezug?», CHSS, 26.5.2026), Grafik 1:
  Vorbezüge der Jahrgänge 1960 und 1961; Text: versicherte Frauen des Jahrgangs 1959.

**Verworfene Alternativen:**

- Die Differenz der Statistiken als Zahl der Frauen unter 65 Jahren: zählt die Witwen doppelt.
- Der Vorbezug der Übergangsgeneration wie bei den übrigen Frauen: Die Statistik von 2025 zeigt schon mehr.
- Der hohe Vorbezug für alle späteren Jahrgänge: Ab Jahrgang 1970 gelten wieder die normalen Kürzungen.

**Wirkung:** Bis 2032 höhere Ausgaben, weil mehr Frauen vorbeziehen, danach tiefere, weil das Modell weniger
Altersrenten an Frauen ab 65 zählt: 2030 184 Mio. Franken mehr, 2040 184 und 2070 385 Mio. weniger. Der Fonds liegt im
Basisfall 2030 um 0,9 Punkte einer Jahresausgabe tiefer, 2040 um 0,1, 2050 um 1,8 und 2070 um 5,7 Punkte höher (Lauf mit
`women_take_up_rule` = 0 zum Vergleich, der Kalibrierungsfaktor der Renten dazu neu gemessen). Am unsichersten sind die 10
Prozent Vorbezug der Übergangsgeneration.

**Im Modell:** Parameter `widows_in_old_age_statistics`, `widows_in_old_age_statistics_growth`,
`widows_in_old_age_statistics_mean`,
`early_withdrawal_rate_women`, `early_withdrawal_rate_transition`, `early_pension_level_transition`,
`transition_new_pension_factor`, `early_withdrawal_transition_start`, `early_withdrawal_transition_first_age`,
`early_withdrawal_transition_last_cohort` und der
Schalter `women_take_up_rule`. Gleichungen `@eq-witwen-statistik` bis `@eq-hoehe-vorbezug-frauen` im Kapitel
«Leistungen». Code `src/ahv_model/benefits/women_take_up.py`.

**Regler:** nein; Werte der Statistik.

**Geprüft:** `tests/test_women_take_up.py`.

**Festgelegt von:** der KI (Claude).

<a id="c-1-7"></a>

## C-1.7 Kürzung beim Vorbezug nach bezogenen Jahren

**Frage:** Um wie viel sinken die Renten eines Jahrgangs, wenn sich das Referenzalter oder der Kürzungssatz beim Vorbezug ändert?

**Entscheid:** Die Kürzung ist der Satz mal alle Jahre, die der Jahrgang vor dem Referenzalter bezieht, minus der Satz mal
diese Jahre im Basisjahr. Das gilt für ein anderes Referenzalter und für einen anderen Satz.

1. Bleibt das Mindestalter bei 63 Jahren, bezieht ein Vorbezüger bei Referenzalter 66 drei statt zwei Jahre vorher.
2. Ein neuer Satz gilt für neue Vorbezüge. Er wirkt ab dem Jahrgang, der ein Jahr nach der Änderung 65 wird. Das ist eine Näherung, ein Teil
   beginnt mit 63, ein Teil mit 64.
3. Der neue Satz ändert auch die vorbezogene Rente selbst, vom ersten Tag an. Wer vor der Änderung begonnen hat, behält
   den alten.
4. Fällt ein Vorbezug weg, weil das Referenzalter sinkt, kommt seine Kürzung zum alten Satz zurück. Was ein Jahrgang schon vor dem
   Startjahr vorbezogen hat, bleibt gekürzt, zum Satz von damals. Gibt es ab dem Referenzalter 63 keinen Vorbezug mehr, ändert der Satz nichts.
5. Frauen der Jahrgänge 1961 bis 1969 behalten ihre eigenen Sätze (Art. 40c AHVG). Kommt mit einem höheren Referenzalter ein Jahr dazu, gilt
   dafür der gewöhnliche Satz. Fällt mit einem tieferen eines weg, kommt nur ihre eigene Kürzung dafür zurück, rund 1,8 Prozent. Von ihnen
   beziehen 10 Prozent vor, von den übrigen Frauen 5,6 ([Entscheid C-1.6](#c-1-6)). Ihr Jahrgang trägt darum die Kürzung dieser 10 Prozent.
6. Solange ein Jahrgang erst vorbezieht, bekommen alle die gekürzte Rente, mit 63 Jahren wie mit 65 bei Referenzalter 66. Gekürzt sind sie für alle
   Jahre vom Mindestalter bis zum Referenzalter, bei 66 also für drei Jahre und bei 64 für eines.
7. Wer vor dem Startjahr eines höheren Referenzalters mit dem Vorbezug beginnt, behält das Mindestalter und die Kürzung von damals. Das neue
   Recht gilt für Jahrgänge, die das bisherige Mindestalter ab dem Startjahr erreichen (63, bei den Frauen von 1961 bis 1969 62). Vor dem
   Startjahr ändert sich keine Rente.

_Gilt ab Version 2.0._ Vorher zählte im längeren Fenster nur ein halbes zusätzliches Jahr, und ein neuer Satz traf nur Vorbezüge, die ein
höheres Referenzalter auslöst. Punkt 6 kam am 23. Dezember 2026 nach der Zweitprüfung dazu. Bis dahin bekam, wer bei Referenzalter 66 mit 65 noch
vorbezog, die mittlere Rente seines ganzen Jahrgangs, und mit 63 und 64 Jahren zählten zwei statt drei Jahre. Am selben Tag kamen der Anteil in
Punkt 5 und Punkt 7 dazu. Vorher trug der Jahrgang der Frauen von 1961 bis 1969 nur die Kürzung von 5,6 Prozent. Die Korrektur zu Punkt 6
kürzte zudem Vorbezüge schon vor dem Startjahr. Bei Referenzalter 66 sofort ab 2030 waren das im Jahr 2029 37 Mio. Franken.

**Begründung:** Das Gesetz kürzt linear, 6,8 Prozent je Jahr. Dann ist die Summe aller Kürzungen der Satz mal die Jahre im
Vorbezug, gleich wer wie lange vorbezieht. Das Modell zahlt den Vorbezügern im längeren Fenster ein ganzes Jahr mehr,
also muss es ihnen auch ein ganzes abziehen. Ab dem Alter, ab dem alle beziehen, verteilt es diese Kürzung auf den ganzen Jahrgang. Davor
beziehen nur die Vorbezüger, und sie tragen sie selbst. Nach Art. 40a Abs. 2 AHVG sind die Sätze einheitlich, ein neuer Satz trifft darum jeden
neuen Vorbezug. Laufende Vorbezüge
behalten den alten Satz, so sieht es auch der Entwurf zur Reform AHV 2030 vor (Übergangsbestimmung e).

*Warum das Recht vom Beginn zählt.* Bei der AHV 21 blieben laufende Vorbezüge während des Vorbezugs beim alten Recht (Übergangsbestimmung c). Mit dem
Erreichen des Referenzalters wurde die Rente neu berechnet, mit den tieferen Sätzen des neuen Rechts. Ein höheres Referenzalter würde die Rente dabei
nachträglich senken. Das Modell lässt darum die alte Kürzung ein Leben lang stehen (Annahme). Es lässt alle Vorbezüger eines Jahrgangs mit dem
Mindestalter beginnen, darum entscheidet das Jahr, in dem der Jahrgang es erreicht. Zählte das neue Recht für alle, läge der Fonds beim Knopf
«Rentenalter 66» 2040 um 0,3 und 2070 um 0,7 Punkte höher.

Die Vorbezüger haben vor der Kürzung etwas tiefere Renten als die übrigen (0,86 der Neurente). Das folgt aus der Statistik:
Ihre Renten sind 0,74 der Neurente, und zwei Jahre Vorbezug kürzen um 13,6 Prozent. Bei einem Satz von 4 Prozent sind es
0,79 der Neurente.

*Zwei Ungenauigkeiten bei einem anderen Satz.* Unter 65 Jahren zählt der Satz des Jahres, in dem der Jahrgang 63 wurde, ab 65 Jahren schon der
Satz des Vorjahres. Gilt ein neuer Satz ab 2030, behalten Männer mit Jahrgang 1966 darum mit 64 den alten und tragen ab 65 den neuen. Dazu ist eine
vorbezogene Rente bei einem Satz von 4 Prozent um 0,3 Prozent zu hoch, weil das Modell sie an der Neurente misst, in der die kleinere Kürzung schon
steckt. Genau gerechnet läge der Fonds mit 4 Prozent ab 2030 im Jahr 2040 um 0,1 und 2070 um 0,2 Punkte höher. Der Basisfall, «tief», «hoch» und der
Knopf «Rentenalter 66» mit dem Satz des Gesetzes sind nicht betroffen. Mit dem neutralen Satz von 4 Prozent stünde der Knopf 2070 um 0,2 und ohne
Kürzung um 0,4 Punkte höher.

Die Reform AHV 2030 zeigt, dass die Grösse möglich ist. Das BSV nennt für seine neuen Sätze Kosten von 3, 8, 19, 29, 40, 50, 60, 70, 80 und
90 Mio. Franken in den Jahren 2031 bis 2040, zusammen 449. Darin steckt auch etwas für den Aufschub. Welcher Satz im Mittel dahintersteht, sagt es
nicht. Im Modell braucht es dafür 4,3 Prozent. Das gibt mit der Zählweise des BSV 5, 16, 25, 33, 42, 49, 58, 65, 74 und 81 Mio. Der Satz ist also aus
der Reihe geschlossen und prüft die Regel nicht. Er liegt zwischen dem tiefsten Satz des Entwurfs (2,4 Prozent, das gäbe 791 Mio.) und dem Mittel
aller Altersrenten (5,1 Prozent, 305 Mio., [Entscheid C-1.4](#c-1-4)). Das passt zur Aussage des BSV, dass die meisten Vorbezüger ein tiefes Einkommen
haben.

**Quellen:**

- `ahvg_2026` (AHVG), Art. 40 Abs. 1, Art. 40a Abs. 1 und 2, Art. 40c, Übergangsbestimmungen zur AHV 21 Bst. c (S. 84).
- `ahvv_2026` (AHVV), Art. 56bis Abs. 1: 6,8 Prozent für ein Jahr, 13,6 Prozent für zwei Jahre.
- `bsv_ahv2030_erlaeuternder_bericht_2026` (Erläuternder Bericht AHV 2030), S. 46 (Sätze), 47 (wer vorbezieht), 48, 87 und 139 (Kosten).

**Verworfene Alternativen:**

- Vom längeren Fenster nur die Hälfte zählen: widerspricht den Renten, die das Modell im Fenster zahlt.
- Den neuen Satz sofort für alle: Laufende Vorbezüge behalten ihren Satz.
- Den neuen Satz ab 65 erst nach zwei Jahren: So wäre es, wenn alle mit 63 begännen, wie das Modell es bei den Renten mit 63 und 64 Jahren und in
  Punkt 7 annimmt. Ein Teil beginnt erst mit 64. Der Unterschied ist klein (siehe oben).
- Die vorbezogene Rente unter 65 Jahren beim alten Satz lassen: Es fehlte ein Drittel der Kosten.
- Vorbezüge ab 65 Jahren mit der mittleren Rente des Jahrgangs zahlen (bis zum 23. Dezember 2026): Bei Referenzalter 66 sprang die Rente
  damit zwischen 64 und 65 Jahren um ein Drittel nach oben, obwohl dieselben Personen beziehen.
- Den Frauen von 1961 bis 1969 bei einem tieferen Referenzalter 6,8 Prozent zurückgeben: Das ist mehr, als ihnen für dieses Jahr gekürzt wurde.

**Wirkung:** Ohne Reform keine. Ein Satz von 4 statt 6,8 Prozent ab 2030 kostet 2040 106 und 2070 513 Mio. Franken, der Fonds
liegt 2040 um 0,6 und 2070 um 7,3 Punkte einer Jahresausgabe tiefer. Ganz ohne Kürzung sind es 1,5 und 17,6 Punkte (Läufe mit
`early_withdrawal_reduction_rate` ab 2030). Mit der früheren Regel änderten beide nichts. Mit Referenzalter 66 stehen die Renten
etwas tiefer als vorher, die Zahlen stehen in [Entscheid C-1.4](#c-1-4). Die Punkte 5 bis 7 zusammen heben den Fonds beim Knopf «Rentenalter 66» 2040 von
69,7 auf 70,8 und 2070 von 78,1 auf 82,6 Prozent. Bei Referenzalter 64 geben sie mit Punkt 4 zusammen 2070 −307,6 statt −307,8 Prozent.

**Im Modell:** Gleichungen `@eq-kuerzung`, `@eq-neues-recht`, `@eq-jahre-kuerzung`, `@eq-hoehe-vorbezug-satz`, `@eq-kuerzung-uebergang`,
`@eq-rente-vor-bezugsalter` und `@eq-rueckgabe` im Kapitel «Leistungen», Schalter `early_cut_by_years_drawn`. Code `src/ahv_model/benefits/pension_level.py`,
Funktionen `cut_for_years_drawn` und `change_of_early_level`, `src/ahv_model/benefits/early_pensions.py`, Funktionen
`with_cut_of_the_transition` und `with_early_pensions_cut`, und `src/ahv_model/reference_age.py`, Funktion `draws_under_the_new_law`.

**Regler:** nein; der Satz selbst hat einen Regler (`early_withdrawal_reduction_rate`).

**Geprüft:** `tests/test_early_cut.py`, `tests/test_early_pensions.py` (Punkte 5 bis 7, von Hand gerechnet) und `tests/test_rechenblatt.py`.

**Festgelegt von:** der KI (Claude).

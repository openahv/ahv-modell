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

<a id="c-1-4"></a>

## C-1.4 Wirkung eines höheren Referenzalters und Weitergabe an das Verhalten

**Frage:** Wie gross ist die Wirkung eines höheren Referenzalters auf die AHV, woraus besteht sie, und stimmt sie mit den
Zahlen des Bundesrates überein?

**Entscheid:** Ein höheres Referenzalter lässt einen Jahrgang im Rentenbestand fehlen und die Jahrgänge länger arbeiten.
Wie viel davon im Verhalten ankommt, ist die Annahme `reference_age_pass_through` (Voreinstellung 1, Bund 0,66); der Knopf
«Rentenalter 66» rechnet mit 0,66.

1. **Wirkung.** Ein Jahr mehr lässt in jedem Jahr den jüngsten Jahrgang im Rentenbestand fehlen: bei sofortiger Einführung
   und Weitergabe 1 im Jahr 2030 3,47 Mrd. Franken (5,3 % der Ausgaben), danach 4,0 bis 4,6 % der Ausgaben bis 2100. Mit den
   Ausgaben wächst auch der Jahrgang, darum hängt der Anteil kaum am Altersquotienten.
2. **Fünf Teile.** Die Wirkung auf den Fonds ist die Summe aus den eingesparten Renten, den zusätzlichen Beiträgen, dem
   tieferen Bundesbeitrag (20,2 % der Ersparnis), der Mehrwertsteuer samt übrigen Einnahmen und den Zinsen auf dem höheren
   Fonds. Die Teile summieren sich bis 2130 ohne Rest ([Methodenbericht](../methodenbericht/c-leistungen.qmd#sec-wirkung-referenzalter), `@eq-wirkung-fonds`).
3. **Weitergabe.** Die Erwerbsquoten ab 55 Jahren (Modul B) und die Zahl der Altersrenten (Modul C) folgen dem Referenzalter
   nur zum Anteil `reference_age_pass_through` der Erhöhung. Was das Gesetz selbst festlegt (Hinterlassenenrenten,
   Beitragsjahre, Freibetrag nach dem Referenzalter), folgt dem vollen Referenzalter. Die Voreinstellung 1 lässt alle Läufe
   gleich; ohne höheres Referenzalter wirkt der Wert nicht.
4. **Knopf.** Das Beispiel «Rentenalter 66» der Webseite erhöht das Referenzalter von Männern und Frauen ab 2030 um je
   3 Monate pro Jahr (wie bei AHV 21), also auf 66 Jahre ab 2033 (wie bei der Renteninitiative), und rechnet mit der
   Weitergabe 0,66. Die obere Grenze (alle gehen später, Weitergabe 1) steht auf derselben Karte.
5. **Mit 45 Beitragsjahren.** Setzt das Referenzalter 66 sofort ein, hat jeder Jahrgang 45 mögliche Beitragsjahre, und die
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
kehrt ein Jahr mehr den Verlauf um. 2035, wenn das Basisdefizit am grössten ist, bleibt bei sofortiger Einführung ein kleines
Defizit (minus 1,1 %).

*Zerlegung* (Referenzalter 66 sofort, Weitergabe 1, Mrd. Franken, laufende Preise). Im Jahr 2030: Renten minus 3,47 (davon
Altersrenten Schweiz minus 2,71, Ausland minus 0,46, 13. Altersrente minus 0,26, Hinterlassenenrenten plus 0,07), Beiträge
plus 0,81, Bundesbeitrag minus 0,70, Mehrwertsteuer 0,00, Zinsen plus 0,34. Zusammengezählt bis 2040 (Fonds plus 61,8 Mrd.,
von 35,8 auf 111,9 % einer Jahresausgabe): eingesparte Renten plus 47,3, Beiträge plus 12,4, Bundesbeitrag minus 9,6, Zinsen
plus 11,6. Bis 2070 sind von plus 420 Mrd. schon 195 Mrd. Zinsen. Die Mehrwertsteuer wirkt erst ab 2041, weil sie bis
2040 der Entwicklung des BSV und danach den AHV-Einkommen folgt. Die Zinsen auf dem höheren Fonds und auf der
kleineren Schuld im Basisfall haben denselben Satz (Entscheid D-2.5, Zuschlag 0).

*Abgleich mit dem Bundesrat.* (a) Die Botschaft zur Renteninitiative (Quelle `bbl_2022_1711`, Tabelle 5, mit AHV 21, Preise
2022) nennt für Rentenalter 66 in Schritten von 2 Monaten pro Jahr ab 2028 (66 Jahre ab 2033) im Jahr 2030 minus 882 Mio.
Franken Ausgaben und plus 218 Mio. Beiträge, im Jahr 2032 minus 1496 und plus 383 Mio. Das Modell auf demselben Zeitplan, auf
Preise von 2022 umgerechnet: Mit Weitergabe 1 minus 1594 und minus 2603 Mio. (1,81 und 1,74 mal der Bund), mit Weitergabe
0,66 minus 1027 und minus 1678 Mio. (1,16 und 1,12 mal). Die Beiträge liegen mit 0,66 2032 beim 1,18fachen, 2030 beim
1,53fachen, weil das Modell die Erwerbsquoten ganzer Jahrgänge ab 55 Jahren schon vor dem Rentenalter verschiebt. (b) Für
ein ganzes Jahr der Frauen (AHV 21, Referenzalter 64 auf 65) nennt der Bund 2030 minus 1230 Mio. Franken (Botschaft AHV 21,
Tabelle 4-2: 1243 Mio. in Preisen von 2019); das Modell rechnet für ein Jahr der Frauen 1438 Mio. (1,17 mal), ohne 13.
Altersrente, die es 2022 nicht gab, 1323 Mio. (1,08 mal). Der Jahrgangsmechanismus trifft also die amtliche Zahl auf 8 bis
17 %. (c) Der Bericht des BSV an die SGK-N vom 25. April 2023 (Quelle `bsv_bericht_renteninitiative_2023`) gibt das
Umlageergebnis mit und ohne Renteninitiative bis 2050 an; die Differenz ist 2030 0,92, 2032 1,58, 2035 2,3 und 2040 3,1 Mrd.
Franken. Das Modell liegt mit Weitergabe 0,66 9 bis 27 % darüber, mit Weitergabe 1 beim 1,6- bis 1,9fachen. (d) Die
Erläuterungen des Bundesrates zur Abstimmung vom 3. März 2024 (Quelle `bundesrat_erlaeuterungen_renteninitiative_2024`)
nennen für das Rentenalter 66 ab 2033 rund 2 Mrd. Franken Entlastung der AHV pro Jahr; das Modell rechnet auf dem Zeitplan der
Initiative im Jahr 2033 (Preise 2022) mit Weitergabe 1 mit 3,1 Mrd. Franken weniger Ausgaben, mit Weitergabe 0,66 mit 2,0 Mrd.

*Warum 1 und 0,66.* Die Rechnung des Bundes für die Frauen in AHV 21 entspricht einer Verschiebung aller Jahrgänge (Weitergabe 1);
die Annahme der Studie von Ecoplan für das BSV zur Renteninitiative (Botschaft, Ziff. 4.2.4, Szenario «Zentral») ist, dass das
Erwerbsaustrittsalter um 0,66 Jahre pro Jahr Rentenalter steigt, und die AHV-Zahlen der Botschaft zur Initiative entsprechen etwa
zwei Dritteln der Jahrgangsrechnung. Die Botschaft nennt für diese Zahlen keine Methode; ein Teil der Personen, der nicht bis
zum neuen Referenzalter arbeiten kann, bezieht die Rente mit Kürzung im bisherigen Alter. Das Modell setzt darum die Spanne offen:
1 ist die obere Grenze, 0,66 die Annahme des Bundes. Der Knopf zeigt die Annahme des Bundes und daneben die obere Grenze. Die
Voreinstellung bleibt 1, damit jede bisherige Rechnung, Tabelle und Zahl gleich bleibt (Basisfall bitgleich); wer die Annahme des
Bundes überall will, stellt 0,66 ein.

**Quellen:**

- `bbl_2022_1711` (Fedlex, Botschaft zur Renteninitiative), Fundstelle: Seiten der PDF-Datei: S. 20 bis 23 (Zeitplan, Tabellen 1
  und 2), S. 25 (Auswirkungen auf die AHV), S. 28 (EL, IV), S. 31 (Szenario «Zentral» von Ecoplan, 0,66; 36 000 bis 90 000
  Vollzeitäquivalente im Jahr 2033), S. 47 bis 51 (Tabellen 1 bis 5).
- `bsv_bericht_renteninitiative_2023` (BSV, Bericht an die SGK-N vom 25. April 2023), Fundstelle: S. 4, Tabelle «Finanzperspektiven
  der AHV: Übersicht»; S. 2 f. (Modell des BSV).
- `bundesrat_erlaeuterungen_renteninitiative_2024` (Erläuterungen des Bundesrates zur Abstimmung vom 3. März 2024), Fundstelle: S. 24
  (rund 2 Mrd. Franken ab 2033, IV rund 200 Mio. Franken).
- `bbl_2019_6305` (Fedlex, Botschaft zur AHV 21), Fundstelle: Tabelle 4-2 (Anhebung des Referenzalters der Frauen, Preise 2019).
- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 21 Abs. 1, S. 15; Art. 40 Abs. 1, S. 31.

**Verworfene Alternativen:**

- Weitergabe 0,66 als Voreinstellung für alle Läufe: Sie änderte jede Rechnung mit einem Regler auf dem Referenzalter, auch jene,
  die im Entscheidkatalog, in den Kernzahlen und in den Tests stehen; die Wahl bleibt der Freigabe überlassen.
- Weitergabe nur bei den Erwerbsquoten: erklärte die Ausgaben des Bundes nicht (die Ersparnis an Renten ist nach Abzug des
  Bundesbeitrags rund drei Viertel der Wirkung auf das Umlageergebnis).
- Vorbezug und Frühpensionierung im Einzelnen: Das BSV selbst modelliert sie in seinem Modell nicht im Detail, und keine amtliche
  Quelle gibt die Daten dazu (Bericht des BSV, S. 1).
- Rückwirkung auf Löhne, Zuwanderung und andere Sozialversicherungen: Das Modell kennt keine Rückwirkungen
  ([Entscheid L-1.4](L-1-szenarien-und-rechtsstand.md#l-1-4)); die Botschaft nennt Mehrkosten ausserhalb der AHV (2032: IV 250
  Mio. Franken, EL zur IV 72 Mio.; EL zur AHV minus 248 Mio.; Sozialhilfe nicht beziffert).
- Sofortige Einführung im Knopf: Sie lässt 2026 den ganzen Männerjahrgang 1961 ohne Rente und zeigt die Wirkung eines Hebels, nicht
  die einer Reform. AHV 21 und die Renteninitiative führen stufenweise ein.

**Wirkung:** Der Basisfall bleibt bitgleich (35,8 % im Jahr 2040, −86,4 % im Jahr 2070, Fonds leer im Jahr 2049). Referenzalter 66,
Fonds in % einer Jahresausgabe 2040 und 2070 (Lauf `scripts/rentenalter66.py`, Ergebnis in [`docs/rentenalter-66.md`](../rentenalter-66.md)):

| Lauf | Fonds 2040 | Fonds 2070 | Fonds unter null im Jahr |
|---|---|---|---|
| Basisfall | 35,8 | −86,4 | 2049 |
| Früherer Knopf: 66 sofort ab 2026, Weitergabe 1 | 111,9 | 178,4 | nie |
| 66 ab 2033 (ab 2030, 3 Monate pro Jahr), Weitergabe 1 | 87,7 | 146,9 | nie |
| Neuer Knopf: dasselbe, Weitergabe 0,66 | 69,3 | 63,8 | nie |

**Im Modell:** Parameter `reference_age_pass_through` (Annahme, `set_by: KI (Claude)`), `reference_age_men`, `reference_age_women`.
Gleichungen `@eq-weitergabe` und `@eq-wirkung-fonds` im Kapitel «Leistungen» des Methodenberichts (Abschnitt «Wirkung eines höheren
Referenzalters»). Code: `src/ahv_model/reference_age.py`, Funktion `behavioural_reference_ages`; `run_labour` und `run_benefits`
(Argument `behaviour_reference_age`); `src/ahv_model/reference_age_effect.py` (Zerlegung, Handrechnungen, Zahlen des Bundes);
`scripts/rentenalter66.py`; `web/examples.yaml` (Knopf).

**Regler:** ja, `reference_age_pass_through` (0 bis 1, in Hundertsteln).

**Geprüft:** `tests/test_referenzalter_wirkung.py` (unter anderem `test_the_five_parts_add_up_to_the_effect_on_the_fund_to_the_last_year`,
`test_one_cohort_times_the_new_pension_meets_the_saving_of_the_old_age_pensions`,
`test_the_model_meets_the_figure_of_the_federal_council_for_the_women_of_ahv_21`,
`test_the_model_with_two_thirds_going_later_meets_the_figures_of_the_federal_council`,
`test_the_base_case_is_the_same_whatever_the_pass_through`,
`test_the_button_raises_the_reference_age_by_three_months_a_year_from_2030_to_66_in_2033`); Webtest
`tests/test_web_ux.py` (Karte des Beispiels).

**Festgelegt von:** der KI (Claude). Die Zahlen des Bundes stehen in den amtlichen Quellen.

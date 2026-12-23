# A-2 Altersprofile und Steuerung

Teil von [A Demografie](README.md#a-demografie). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Diese Entscheide legen fest, woher die Profile nach Alter für
Geburten, Wanderung und Sterblichkeit kommen und wie die Regler auf sie wirken. Die Tabellen geben die Form nach
Alter, die Parameter das Niveau; die Lebenserwartung bei Geburt steuert die Sterblichkeit.

<a id="a-2-1"></a>

## A-2.1 Tabellen je Szenario mit drei Stützjahren

**Frage:** Aus welchen Szenarien und Jahren kommen die Profile nach Alter für Geburten, Wanderung und Sterblichkeit?

**Entscheid:** Geburtenziffern, Einwanderungen und Auswanderungsziffern nach Alter kommen je Szenario des BFS mit den
Stützjahren 2025, 2040 und 2055, die Sterblichkeit aus zwei Tafeln des Referenzszenarios für 2025 und 2055.

1. Geburtenziffern und Einwanderungen teilt das Modell in jedem Stützjahr durch ihre Summe und mittelt danach linear
   zwischen den Stützjahren; bei den Auswanderungsziffern zählen nur die Verhältnisse zwischen den Altern.
2. Vor dem ersten und nach dem letzten Stützjahr bleibt die Tabelle gleich; nach 2055 gilt
   [Entscheid A-3.2 (Altersprofile nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-2).

**Begründung:** Das Modell rechnet ohne Staatsangehörigkeit mit den Ziffern «Total» des BFS
([Entscheid A-1.2 (Ohne Staatsangehörigkeit)](A-1-fortschreibung-der-bevoelkerung.md#a-1-2)). Diese Ziffern sind
Mittel über Gruppen mit verschiedenen Ziffern und hängen darum von der Zusammensetzung der Bevölkerung ab, die sich je
Szenario anders entwickelt. Auch das Alter der Mütter steigt mit der Zeit. Mit den Profilen des Referenzszenarios
allein verfehlt das Modell die Szenarien «tief» und «hoch» bei den 20- bis 64-Jährigen. Darum kommen die drei
Profile je Szenario. Drei Stützjahre reichen: Mit ihnen hält das Modell alle Prüfschwellen gegen das BFS in allen
drei Szenarien.

Bei der Sterblichkeit genügen zwei Tafeln der Referenz. Die Sterbetafeln der Referenz bis 2075 und jene des
Szenarios «tief» liegen fast genau auf der Linie zwischen den Tafeln 2025 und 2055 (Nachrechnung am Würfel des BFS,
ohne Skript im Repo); das Niveau jedes Jahres und Szenarios steuert die Lebenserwartung bei Geburt
([Entscheid A-2.3 (Lebenserwartung bei Geburt steuert die Sterblichkeit)](A-2-altersprofile-und-steuerung.md#a-2-3)).
Im Szenario «hoch» weicht das Muster nach Alter davon ab, je nach Geschlecht und Alter nach oben oder unten: am
stärksten bei Kindern und Jugendlichen, deren Sterbewahrscheinlichkeiten so klein sind, dass winzige Unterschiede
grosse Prozentwerte ergeben, und im hohen Alter bei den Männern deutlich stärker als bei den Frauen. Eine Rechnung im
Repo, die diese Abweichung nach Alter und Geschlecht ausweist, gibt es nicht. Das ist eine ausgewiesene Vereinfachung;
die Lebenserwartung mit 65 Jahren trifft das Modell auch dort (Test
`test_remaining_life_expectancy_is_close_to_the_official_path_at_65`, `tests/test_demography_model.py`).

In den Tabellen stehen nur amtliche Zellwerte, unverändert und mit Fundstelle je Zeile; Normieren und Mitteln macht
der Rechencode ([Entscheid Q-2.8 (Altersprofile als Tabellen)](Q-2-parameter.md#q-2-8)).

**Quellen:**

- `bfs_szenarien_2025_ziffern` (BFS, Ziffern und Indikatoren nach Szenario-Variante, Geschlecht und Alter),
  Fundstelle: Geburtenziffern nach Alter der Mutter und Auswanderungsziffern nach Alter, Jahre 2025, 2040 und 2055
  (Tabellen `fertility_rates`, `emigration_rates`); prospektive Sterbewahrscheinlichkeiten nach Alter, Referenzszenario,
  Jahre 2025 und 2055 (Tabelle `mortality_rates`).
- `bfs_szenarien_2025_einzelalter` (BFS, Bevölkerung und Bewegungen nach Einzelalter), Fundstelle: Einwanderungen nach
  Geschlecht und Einzelalter, Jahre 2025, 2040 und 2055 (Tabelle `immigration_by_age`).

**Verworfene Alternativen:**

- Tabellen für jedes Jahr 2025 bis 2055: träfe das BFS fast genau, wäre aber eine Kopie statt ein Modell und sehr
  gross.
- Profile nur aus dem Referenzszenario: verfehlt die Szenarien «tief» und «hoch» (siehe Wirkung).
- Eigene Sterbetafeln je Szenario: Das Niveau steuert schon die Lebenserwartung; nur das Muster im Szenario «hoch»
  würde genauer, um den Preis zusätzlicher Tafeln je Szenario.

**Wirkung:** Mit den Profilen des Referenzszenarios allein läge die Bevölkerung von 20 bis 64 Jahren im Szenario
«tief» bis −0,69 Prozent und im Szenario «hoch» bis +0,53 Prozent neben dem BFS (Lauf im Test
`test_tables_of_the_reference_scenario_alone_miss_the_other_scenarios`, `tests/test_demography_model.py`). Mit den
Profilen je Szenario liegt sie 2026 bis 2055 höchstens 0,14 Prozent daneben, die Personen ab 65 höchstens
0,20 Prozent (Kapitel «Demografie», Tabelle des Abgleichs mit dem BFS, erzeugt von `uv run ahv build-docs`).

**Im Modell:** Tabellen `fertility_rates`, `immigration_by_age`, `emigration_rates` (je Szenario, Stützjahre 2025,
2040, 2055) und `mortality_rates` (Referenz, 2025 und 2055); Abschnitt «Tabellen nach Alter» im Kapitel «Demografie»;
Funktion `shares` in `src/ahv_model/demography/inputs.py`, Methode `in_years` der Klasse `ResolvedTable` in
`src/ahv_model/parameters.py`; das Skript `scripts/processed_demografie.py` schreibt die Tabellen aus den
Originaldateien.

**Regler:** nein; die Tabellen geben die Form nach Alter, das Niveau setzen die Regler aus
[Entscheid A-2.2 (Regler skalieren die Profile)](A-2-altersprofile-und-steuerung.md#a-2-2). Andere Profile verlangen
einen eigenen Parametersatz.

**Geprüft:** `tests/test_demography_model.py`, Tests
`test_tables_of_the_reference_scenario_alone_miss_the_other_scenarios`,
`test_population_stays_within_the_tolerances_of_the_bfs_comparison` und
`test_table_file_in_the_repository_is_what_the_script_builds`; `tests/test_demography_formulas.py`, Test
`test_shares_sum_to_one_over_sex_and_age_in_every_support_year`; `tests/test_tables.py`, Test
`test_in_years_is_linear_between_two_support_years`.

**Festgelegt von:** der KI (Claude).

<a id="a-2-2"></a>

## A-2.2 Regler skalieren die Profile

**Frage:** Wie wirken die Regler der Demografie auf die Tabellen nach Alter?

**Entscheid:** Die Regler setzen nur Niveaus: Geburtenziffer, Ein- und Auswanderungen skalieren ihre Profile, und die
Lebenserwartung bei Geburt bestimmt einen Faktor je Jahr und Geschlecht, der die Sterblichkeit zwischen den zwei
Tafeln verschiebt.

1. Der Faktor setzt eine Eingabe um; er ist keine Kalibrierung.
2. Die Form nach Alter ändert nur ein eigener Parametersatz mit anderen Tabellen.

**Begründung:** Das BFS formuliert seine Hypothesen als Niveaus: zusammengefasste Geburtenziffer, Zahl der
Einwanderungen, Zahl der Auswanderungen und Lebenserwartung bei Geburt. Die Form nach Alter folgt aus seinen
Tabellen. Ein Regler auf dem Niveau bleibt darum mit dem BFS vergleichbar und für Aussenstehende verständlich: Wer die
Geburtenziffer von 1,40 auf 1,28 setzt, ändert die Zahl der Geburten, nicht das Alter der Mütter.

Für die Sterblichkeit wirkt der Faktor $\xi_s(t)$ auf die Sterbeintensität $\mu = -\ln(1 - q)$:
$\mu_s(a, t) = \mu^{2025}_s(a)\,(\mu^{2055}_s(a) / \mu^{2025}_s(a))^{\xi_s(t)}$. Mit $\xi = 0$ gilt die Tafel 2025, mit
$\xi = 1$ jene von 2055, darüber setzt sich der Rückgang je Alter fort. Das Modell bestimmt $\xi$ so, dass die
Lebenserwartung bei Geburt dem Pfad des Szenarios entspricht. Die Gleichung hat höchstens eine Lösung, weil die
Lebenserwartung mit $\xi$ steigt. Liegt der Pfad ausserhalb dessen, was die zwei Tafeln und die Untergrenze der
Ältesten erreichen, hat sie keine, und der Lauf bricht mit einer Meldung ab
([Entscheid Q-2.11 (Unstimmige Eingaben brechen den Lauf ab)](Q-2-parameter.md#q-2-11)).

Der Faktor ist keine Kalibrierung. Ein Kalibrierungsfaktor richtet ein Ergebnis des Modells an einer beobachteten
Zahl aus und ist darum begrenzt und ausgewiesen
([Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4)). Der Faktor $\xi$ übersetzt eine
gegebene Eingabe, die Lebenserwartung des BFS, in eine Sterbetafel, in jedem Jahr neu und ohne Bezug auf ein
beobachtetes Ergebnis.

Setzt eine Szenariodatei die amtliche Lebenserwartung 2026 bis 2055 auf einen festen Wert weit weg vom Pfad,
springt sie 2056 auf den Pfad nach 2055 zurück, und der Wächter bricht den Lauf ab
([Entscheid A-3.8 (Wächter der Lebenserwartung nach 2075)](A-3-nach-dem-amtlichen-horizont.md#a-3-8)). Die Regler der
Webseite setzen darum Stützpunkte 2055 und 2130, und der Weg dahin ist gleitend
([Entscheid A-3.9 (Lebenserwartung mit Stützpunkten)](A-3-nach-dem-amtlichen-horizont.md#a-3-9)). Gilt ab Version
2.0; vorher setzten auch die Regler der Webseite einen festen Wert ab 2026, und weit weg vom Pfad brach der Lauf ab.

**Quellen:**

- `bfs_szenarien_2025_anhang` (BFS, Anhang mit den Daten der Tabellen), Fundstelle: Blätter T1 (Geburtenhäufigkeit),
  T2 (Lebenserwartung bei Geburt), T4 (Ein- und Auswanderungen): Hypothesen je Szenario als Niveaus.
- `bfs_szenarien_2025_ziffern` und `bfs_szenarien_2025_altersklassen` (BFS), Fundstelle: Jahrespfade der
  Geburtenziffer, der Lebenserwartung bei Geburt und der Ein- und Auswanderungen 2025 bis 2055 (Parameter
  `total_fertility_rate`, `life_expectancy_at_birth_men`, `life_expectancy_at_birth_women`, `immigration`,
  `emigration`).

**Verworfene Alternativen:**

- Regler, die das Profil je Alter verändern: Die Form hätte keine Quelle, und das Ergebnis liesse sich nicht mehr mit
  dem BFS vergleichen.
- Der Faktor der Sterblichkeit als Kalibrierungsfaktor: Er richtet nichts an einer beobachteten Zahl aus, sondern setzt
  eine Eingabe um; als Kalibrierung gezählt, verletzte er ohne Grund die Form eines Kalibrierungsfaktors, der ein
  einziger Wert für alle Jahre und Szenarien ist, denn $\xi$ ändert sich je Jahr und Geschlecht.

**Wirkung:** Setzt man je eine Komponente auf ihren Wert «tief» oder «hoch» des BFS (ab 2026), ändert sich der Fonds
2130 in Prozent der Ausgaben durch die Geburtenziffer um −399,8 und +374,3 Prozentpunkte, durch die Lebenserwartung um
+1’600,7 und −1’228,1, durch die Einwanderungen um −1’758,0 und +1’043,8 und durch die Auswanderungen um +534,6 und
−679,6 Prozentpunkte (mit [Entscheid C-6.5 (Ansprüche der Ausgewanderten)](C-6-renten-im-ausland.md#c-6-5) und
[Entscheid C-6.6 (Beitragsjahre der zusätzlich Gewanderten)](C-6-renten-im-ausland.md#c-6-6); Kapitel «Unsicherheit», Tabelle der Sensitivität, erzeugt von `uv run ahv build-docs`).

**Im Modell:** Parameter `total_fertility_rate`, `immigration`, `emigration`, `life_expectancy_at_birth_men`,
`life_expectancy_at_birth_women`; Gleichungen @eq-geburten, @eq-einwanderung, @eq-auswanderung, @eq-sterblichkeit
und @eq-faktor im Kapitel «Demografie»; Funktionen `shares` in `src/ahv_model/demography/inputs.py`,
`mortality_factor` und `death_probabilities` in `src/ahv_model/demography/mortality.py`, `solve_increasing` in
`src/ahv_model/numerics.py`.

**Regler:** ja, `total_fertility_rate` (0,8 bis 2,5 Kinder je Frau), `immigration` (0 bis 300’000 Personen pro
Jahr), `emigration` (0 bis 250’000 Personen pro Jahr), `life_expectancy_at_birth_men` und
`life_expectancy_at_birth_women` (je 75 bis 95 Jahre). Auf der Webseite setzen sie Stützpunkte
([Entscheid Q-2.12 (Stützpunkte für Entwicklungen)](Q-2-parameter.md#q-2-12)) mit engeren Bereichen bei den
Auswanderungen 2055 und der Lebenserwartung
([Entscheid Q-2.10 (Regler und Reglerbereiche)](Q-2-parameter.md#q-2-10)). Bei extremen Werten der Wanderung greift die
Obergrenze der Auswanderung
([Entscheid A-1.9 (Obergrenze der Auswanderung)](A-1-fortschreibung-der-bevoelkerung.md#a-1-9)). Gilt ab Version
2.0; vorher setzten die Regler der Webseite einen festen Wert ab 2026, mit den ganzen Bereichen.

**Geprüft:** `tests/test_demography_formulas.py`, Tests `test_factor_zero_gives_the_first_table`,
`test_factor_one_gives_the_last_table`, `test_factor_two_continues_the_ratio_beyond_the_last_table`,
`test_mortality_factor_round_trip` und `test_shares_sum_to_one_over_sex_and_age_in_every_support_year`;
`tests/test_demography_model.py`, Test `test_life_expectancy_at_birth_follows_its_path`;
`tests/test_rules_across_modules.py`, Test `test_the_guard_stops_a_path_that_jumps_in_2056`.

**Festgelegt von:** der KI (Claude).

<a id="a-2-3"></a>

## A-2.3 Lebenserwartung bei Geburt steuert die Sterblichkeit

**Frage:** Welche Lebenserwartung bestimmt die Sterbetafel eines Jahres: jene bei Geburt oder jene mit 65 Jahren?

**Entscheid:** Die Lebenserwartung bei Geburt steuert die Sterblichkeit, und die Lebenserwartung mit 65 Jahren dient
bis 2055 als Kontrolle.

**Begründung:** Das BFS formuliert seine Hypothese zur Sterblichkeit als Lebenserwartung bei Geburt und nennt die
Lebenserwartung mit 65 Jahren als Folge daraus. Das Modell steuert also mit derselben Grösse wie das BFS. Die
Lebenserwartung bei Geburt hängt von der Sterblichkeit in jedem Alter ab und legt darum die ganze Tafel fest, auch die
Todesfälle im Erwerbsalter, die das Modell für die Hinterlassenenrenten braucht
([Entscheid C-2.8 (Todesfälle im Treiber)](C-2-hinterlassenen-und-kinderrenten.md#c-2-8)).

Für die AHV zählt die Lebenserwartung mit 65 Jahren am meisten, weil sie die Dauer der Altersrenten bestimmt. Sie
folgt im Modell aus der Form der zwei Tafeln. Weil das BFS sie bis 2055 publiziert, lässt sie sich prüfen: In den
Jahren mit dem Referenzalter 65 liegt sie in allen drei Szenarien weniger als 0,05 Jahre neben dem Pfad des BFS. Für 2056 bis 2075 nennt der Würfel
des BFS die Werte, ohne sie zu erläutern. Dort liegt sie höchstens 0,06 Jahre daneben (eigene Rechnung, ohne Skript im Repo).

**Quellen:**

- `bfs_szenarien_2025_publikation` (BFS, Szenarien zur Bevölkerungsentwicklung 2025–2055), Fundstelle: S. 9
  (Hypothese zur Sterblichkeit als Lebenserwartung bei Geburt).
- `bfs_szenarien_2025_anhang` (BFS, Anhang mit den Daten der Tabellen), Fundstelle: Blatt T2 (Lebenserwartung bei
  Geburt je Szenario).
- `bfs_szenarien_2025_ziffern` (BFS, Ziffern und Indikatoren), Fundstelle: «Lebenserwartung im Alter x», Alter 0 und
  65 Jahre, Jahre 2025 bis 2055.

**Verworfene Alternativen:**

- Die Lebenserwartung mit 65 Jahren steuert: näher an der Grösse, die für die AHV am meisten zählt, aber nicht die
  Grösse, mit der das BFS seine Hypothese formuliert; die Sterblichkeit unter 65 Jahren folgte nur aus der Form der
  Tafeln, ohne Kontrolle.
- Zwei Faktoren, je einer für junge und alte Alter: bräuchte zwei Zielgrössen; das BFS nennt nur eine als Hypothese.

**Wirkung:** Ohne eigenen Lauf der Alternative. Mit der gewählten Steuerung folgt die Lebenserwartung bei Geburt
ihrem Pfad bis 2075 genau (Test `test_life_expectancy_at_birth_follows_its_path`), jene mit 65 bleibt bis 2055 unter
0,05 Jahren am Pfad (Test `test_remaining_life_expectancy_is_close_to_the_official_path_at_65`; beide in
`tests/test_demography_model.py`). Weil beide Pfade bis 2055 getroffen werden,
gäbe eine Steuerung mit 65 Jahren bis dahin kaum andere Tafeln.

**Im Modell:** Parameter `life_expectancy_at_birth_men`, `life_expectancy_at_birth_women` (steuern),
`life_expectancy_at_65_men`, `life_expectancy_at_65_women` (Kontrolle); Gleichung @eq-faktor im Kapitel
«Demografie»; Funktion `mortality_factor` in `src/ahv_model/demography/mortality.py`.

**Regler:** ja, `life_expectancy_at_birth_men` und `life_expectancy_at_birth_women` (je 75 bis 95 Jahre; auf der
Webseite der Stützpunkt 2055 nach
[Entscheid A-3.9 (Lebenserwartung mit Stützpunkten)](A-3-nach-dem-amtlichen-horizont.md#a-3-9)); die Regler der
Lebenserwartung mit 65 sind ohne Wirkung. Gilt ab Version 2.0; vorher setzte der Regler der Webseite einen festen
Wert ab 2026.

**Geprüft:** `tests/test_demography_model.py`, Tests `test_life_expectancy_at_birth_follows_its_path` und
`test_remaining_life_expectancy_is_close_to_the_official_path_at_65`; `tests/test_demography_formulas.py`, Test
`test_mortality_factor_recovers_the_endpoints_of_the_two_tables`.

**Festgelegt von:** der KI (Claude).

<a id="a-2-4"></a>

## A-2.4 Sterblichkeit der offenen Klasse 110+

**Frage:** Mit welcher Sterbewahrscheinlichkeit stirbt die offene Klasse 110+?

**Entscheid:** Die Sterbewahrscheinlichkeit der offenen Klasse ist in jedem Jahr mindestens so hoch wie jene mit
109 Jahren.

**Begründung:** Die Sterblichkeit sinkt im höchsten Alter nicht mit dem Alter; sie steigt oder bleibt auf einem Plateau
([Entscheid A-3.7 (Sterblichkeit der Hochaltrigen)](A-3-nach-dem-amtlichen-horizont.md#a-3-7)). Die Tafeln des BFS
sind dort unruhig, weil diese Alter fast leer sind, und ihr Rückgang zwischen 2025 und 2055 ist von Alter zu Alter
verschieden. Verschiebt der Faktor der Sterblichkeit die Tafeln weit über 2055 hinaus, fiele die Sterblichkeit der
offenen Klasse sonst unter jene jüngerer Alter. Die Klasse füllte sich, weil kaum noch jemand aus ihr stirbt, und die
Lebenserwartung, die die Zeit in der Klasse als geometrische Reihe rechnet, stiege ohne Grund. In den Tafeln 2025 und
2055 des BFS liegt die Sterbewahrscheinlichkeit mit 110 Jahren schon über jener mit 109; die Regel greift erst, wenn
die Sterblichkeit weit über die Tafel 2055 hinaus sinkt.

**Quellen:**

- `bfs_szenarien_2025_ziffern` (BFS, Ziffern und Indikatoren), Fundstelle: Sterbewahrscheinlichkeiten der Alter 105
  bis 110 in den Tafeln 2025 und 2055 (Tabelle `mortality_rates`).

**Verworfene Alternativen:**

- Keine Regel: Die offene Klasse füllte sich weit nach 2055, im Szenario «hoch» am stärksten.
- Eine feste Sterbewahrscheinlichkeit für die offene Klasse: eine eigene Zahl ohne Quelle; die Untergrenze ab 105
  Jahren deckt den Zweck mit Belegen aus der Forschung.

**Wirkung:** Ohne eigenen Lauf; die Klasse 110+ bleibt klein (im Szenario «hoch» 2130 2’173 Personen; Kapitel
«Demografie», Abschnitt Sterblichkeit, erzeugt von `uv run ahv build-docs`).

**Im Modell:** Tabelle `mortality_rates`; Gleichung @eq-offene-klasse im Kapitel «Demografie»; Funktion
`death_probabilities` in `src/ahv_model/demography/mortality.py`.

**Regler:** nein; die Regel schliesst die Tafel ab.

**Geprüft:** `tests/test_demography_formulas.py`, Test
`test_open_class_dies_at_least_as_fast_as_the_age_below_after_the_plateau`.

**Festgelegt von:** der KI (Claude).

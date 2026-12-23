# A-3 Nach dem amtlichen Horizont

Teil von [A Demografie](README.md#a-demografie). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Das BFS erläutert seine Szenarien bis 2055; das Modell rechnet bis
2130. Diese Entscheide legen fest, was für Geburten, Wanderung, Profile und Sterblichkeit nach 2055 gilt, wie sich die
Lebenserwartung nach 2055 verschieben lässt, in welchem Bereich, wie ein Wächter unsinnige Läufe abbricht und wie
Stützpunkte die Lebenserwartung bis 2130 einstellen. Den
Grundsatz für alle Annahmen nach den amtlichen Horizonten nennt
[Entscheid L-1.5 (Annahmen nach den amtlichen Horizonten)](L-1-szenarien-und-rechtsstand.md#l-1-5).

<a id="a-3-1"></a>

## A-3.1 Geburten, Wanderung und Geschlechterverhältnis nach 2055

**Frage:** Welche Geburtenziffer, wie viele Ein- und Auswanderungen und welches Geschlechterverhältnis bei Geburt
gelten nach 2055?

**Entscheid:** Alle vier bleiben je Szenario auf ihrem Wert von 2055, je als eigene Annahme mit Regler.

1. Geburtenziffer: Referenz 1,42, «tief» 1,26, «hoch» 1,57 Kinder je Frau.
2. Einwanderungen: 165’000, 130’000 und 200’000 Personen pro Jahr; Auswanderungen: 120’000, 100’000 und 140’000.
3. Geschlechterverhältnis: 1,05 Knaben je Mädchen in allen Szenarien.

**Begründung:** Das BFS beschreibt seine Hypothesen nur bis 2055
([Entscheid Q-2.7 (Horizonte der amtlichen Quellen)](Q-2-parameter.md#q-2-7)). Für die Zeit danach gibt es keine
amtliche Schweizer Quelle, die eine Entwicklung dieser Grössen nennt. Den Wert von 2055 zu halten, ist die einfachste
Annahme, die nichts Eigenes hinzufügt: Sie schreibt keinen Trend fort, den niemand begründet. So halten es auch die
Würfel des BFS für 2056 bis 2075, und so halten es die Stellen, die ihre Sozialversicherung über Jahrzehnte rechnen:
Die Trustees der USA setzen die Geburtenziffer ab 2050 fest, der kanadische Chefaktuar ab 2033, und die Werte bleiben
nach dem Endjahr gleich. Mit festen Ein- und Auswanderungen bleibt auch die Nettowanderung fest (Referenz 45’000 pro
Jahr).

Jede Annahme ist ein eigener Parameter, der den amtlichen fortsetzt
([Entscheid Q-2.6 (Amtlicher Horizont und Fortsetzung)](Q-2-parameter.md#q-2-6)). So bleibt sichtbar, ab wann ein Wert
eigene Annahme ist, und jeder lässt sich am Regler oder in einer Szenariodatei ändern. Wie stark die Annahmen wirken,
zeigen die Bandbreiten der Sensitivität und die Sätze zur Geburtenziffer
([Entscheid L-2.2 (Geburtenrate alternativ)](L-2-alternative-parametersaetze.md#l-2-2),
[Entscheid L-2.3 (Erholung der Geburtenziffer)](L-2-alternative-parametersaetze.md#l-2-3)).

**Quellen:**

- `bfs_szenarien_2025_ziffern` und `bfs_szenarien_2025_altersklassen` (BFS), Fundstelle: Werte 2055 je Szenario der
  zusammengefassten Geburtenziffer und der Ein- und Auswanderungen (Endpunkt der amtlichen Pfade).
- `ssa_demographic_assumptions_2026` (Social Security Administration, Demographic Assumptions 2026), Fundstelle:
  «Demography, Page 4», Geburtenziffer ab 2050.
- `cpp_actuarial_report_32` (Office of the Chief Actuary Kanada, 32. Bericht zum CPP), Fundstelle: S. 19, Tabelle 1,
  und S. 20, Abschnitt 4.2.1 (Geburtenziffer 1,35 ab 2033).

**Verworfene Alternativen:**

- Trend der Jahre bis 2055 fortschreiben: eine eigene Prognose ohne Quelle; die sinkenden Einwanderungen 2031 bis 2040
  liefen gegen null.
- Geburtenziffer, die zum Ersatzniveau von rund 2,1 zurückkehrt: Keine amtliche Stelle und keine Vergleichsquelle
  erwartet das.
- Einwanderungen als fester Anteil der Bevölkerung: eine eigene Regel ohne Quelle.

**Wirkung:** Gegenüber dem Referenzszenario ändert die Bandbreite der Geburtenziffer nach 2055 (1,2 bis 1,6) den Fonds
2130 um −278,7 und +225,6 Prozentpunkte einer Jahresausgabe, die Bandbreite der Einwanderungen nach 2055
(±15’000) um −403,0 und +353,6 Prozentpunkte; 2040 wirken beide nicht (Kapitel «Unsicherheit», Tabelle der
Sensitivität, erzeugt von `uv run ahv build-docs`).

**Im Modell:** Parameter `total_fertility_rate_after_2055`, `immigration_after_2055`, `emigration_after_2055`,
`sex_ratio_at_birth_after_2055` (je mit `continues`); Abschnitt «Zeit nach 2055» im Kapitel «Demografie»; Funktion
`resolve` in `src/ahv_model/parameters.py`.

**Regler:** ja, `total_fertility_rate_after_2055` (0,8 bis 2,5), `immigration_after_2055` (0 bis 300’000),
`emigration_after_2055` (0 bis 250’000), `sex_ratio_at_birth_after_2055` (1,0 bis 1,1).

**Geprüft:** `tests/test_demography_model.py`, Test `test_fertility_migration_and_sex_ratio_keep_their_value_of_2055`;
`tests/test_horizon.py`, Test `test_resolve_takes_official_values_to_the_horizon_and_the_continuation_after_it`;
`tests/test_longterm.py`, Test `test_ranges_after_the_horizon_have_no_effect_in_2040`.

**Festgelegt von:** der KI (Claude).

<a id="a-3-2"></a>

## A-3.2 Altersprofile nach 2055

**Frage:** Welche Profile nach Alter gelten nach 2055 für Geburten, Wanderung und Sterblichkeit?

**Entscheid:** Alle Tabellen nach Alter bleiben nach 2055 wie im Jahr 2055, als Annahme ohne Regler, und wer sie
ändern will, legt einen eigenen Parametersatz an.

1. Jede Tabelle nennt ihren Horizont 2055 und mit `after_horizon` den Entscheid, der die Zeit danach regelt, mit
   `set_by`.
2. Das Niveau steuern weiter die Parameter (Geburtenziffer, Ein- und Auswanderungen, Lebenserwartung).

**Begründung:** Die Tabellen geben nur die Form nach Alter: das Alter der Mütter, der Einwandernden und der
Auswandernden und das Muster der Sterblichkeit. Im Würfel des BFS ändern sich diese Profile bis 2075 nur noch leicht,
und das BFS erläutert diese Jahre nicht. Eine Form, die nach 2055 weiter wandert, wäre eine eigene Prognose ohne
Quelle. Die konstante Tabelle ist trotzdem eine eigene Annahme und darf nicht still als «amtlich» weiterlaufen; darum
nennt jede Tabelle ihren Horizont und den Entscheid für die Zeit danach, und der Lader, der Programmteil, der die
Parameterdateien liest und prüft, kontrolliert beides
([Entscheid Q-2.8 (Altersprofile als Tabellen)](Q-2-parameter.md#q-2-8)).

Einen Regler bekommen die Tabellen nicht. Ein Regler für eine Form nach Alter hätte keine einfache Bedeutung, und das
Niveau, das für die Finanzen zählt, steuern schon die Parameter mit ihren Reglern. Wer eine andere Form rechnen will,
legt eine Szenariodatei mit eigenen Tabellen an
([Entscheid Q-2.5 (Szenariodateien)](Q-2-parameter.md#q-2-5)).

**Quellen:**

- `bfs_szenarien_2025_ziffern` und `bfs_szenarien_2025_einzelalter` (BFS), Fundstelle: Profile des Jahres 2055 je
  Szenario (Stützjahr 2055 der Tabellen `fertility_rates`, `immigration_by_age`, `emigration_rates`,
  `mortality_rates`).

**Verworfene Alternativen:**

- Die Profile der Würfel für 2056 bis 2075 übernehmen: Das BFS erläutert diese Jahre nicht, und nach 2075 bräuchte es
  trotzdem eine Regel.
- Ein Regler für die Profile: Eine Form nach Alter hat keine einfache Grösse; das Niveau hat seine Regler schon.

**Wirkung:** Ohne eigenen Lauf; die Tabellen tragen nur die Form, deren Wandel bis 2075 im Würfel des BFS klein ist.
Die Wirkung der Niveaus nach 2055 zeigt
[Entscheid A-3.1 (Geburten, Wanderung und Geschlechterverhältnis nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-1).

**Im Modell:** Tabellen `fertility_rates`, `immigration_by_age`, `emigration_rates`, `mortality_rates` (Felder
`horizon`, `after_horizon`, `set_by`, `no_alternative`); Methode `in_years` der Klasse `ResolvedTable` in
`src/ahv_model/parameters.py` (nach dem letzten Stützjahr konstant).

**Regler:** nein; andere Profile verlangen einen eigenen Parametersatz.

**Geprüft:** `tests/test_tables.py`, Tests
`test_in_years_is_constant_before_the_first_and_after_the_last_support_year`,
`test_table_that_runs_on_after_its_horizon_must_name_a_decision` und
`test_table_after_the_horizon_says_who_set_it`; `uv run ahv check` weist eine Tabelle ohne Horizont oder mit
Stützjahr nach dem Horizont ab.

**Festgelegt von:** der KI (Claude).

<a id="a-3-3"></a>

## A-3.3 Lebenserwartung 2056 bis 2075

**Frage:** Welcher Pfad der Lebenserwartung bei Geburt gilt nach 2055, und wozu dient er?

**Entscheid:** Von 2056 bis 2075 gelten die Werte aus dem Würfel des BFS als Annahme mit Fundstelle, und danach dient
der Pfad nur noch als Prüfgrösse.

1. Der Pfad steuert die Sterblichkeit bis 2075, dem Jahr vor den festen Rückgangsraten.
2. Nach 2075 setzt der Pfad die Gerade des mittleren Zuwachses 2065 bis 2075 fort,
   $e(2130) = e(2075) + 55 \cdot (e(2075) - e(2065)) / 10$. Er steuert nichts mehr und ist Bezug für den Wächter
   ([Entscheid A-3.8 (Wächter der Lebenserwartung nach 2075)](A-3-nach-dem-amtlichen-horizont.md#a-3-8)) und den
   Vergleichslauf «Gerade»
   ([Entscheid L-2.4 (Vergleichsläufe zur Lebenserwartung)](L-2-alternative-parametersaetze.md#l-2-4)).

**Begründung:** Die Würfel des BFS enthalten Zahlen bis 2075; die Publikation erläutert die Hypothesen aber nur bis
2055. Als amtlich gelten darum die Werte bis 2055
([Entscheid Q-2.7 (Horizonte der amtlichen Quellen)](Q-2-parameter.md#q-2-7)). Die Werte 2056 bis 2075 hat das BFS
mit demselben Modell gerechnet und publiziert. Sie sind die beste verfügbare Fortsetzung, die zu den Szenarien passt,
und das Modell übernimmt sie als Annahme mit genauer Fundstelle. Die Lebenserwartung bis 2130 als Gerade weiter
steuern zu lassen, wäre im Szenario «hoch» nicht haltbar: Die Sterblichkeit der Ältesten fiele weit unter jede
beobachtete Tafel. Darum gelten ab 2076 feste Rückgangsraten der Sterblichkeit
([Entscheid A-3.6 (Sterblichkeit nach 2075: feste Rückgangsraten)](A-3-nach-dem-amtlichen-horizont.md#a-3-6)), und der
Pfad nach 2075 ist nur noch Prüfgrösse.

**Quellen:**

- `bfs_szenarien_2025_ziffern` (BFS, Ziffern und Indikatoren), Fundstelle: «Lebenserwartung im Alter x», Alter 0, je
  Szenario-Variante und Geschlecht, Jahre 2056 bis 2075.
- `bfs_szenarien_2025_publikation` (BFS, Szenarien 2025–2055), Fundstelle: Kapitel 2 (Hypothesen bis 2055).

**Verworfene Alternativen:**

- Lebenserwartung ab 2056 auf dem Wert von 2055 halten: widerspricht den publizierten Zahlen des BFS, die weiter
  steigen, und brächte den Rückgang der Sterblichkeit 2056 abrupt zum Stillstand.
- Eigener Trend ab 2056: übergeht die publizierten Werte des BFS für dieselben Jahre.
- Lebenserwartung als Gerade bis 2130 steuern: läuft im Szenario «hoch» weit aus den Tafeln; bleibt als Vergleichslauf.

**Wirkung:** Mit den festen Rückgangsraten nach 2075 erreicht die Lebenserwartung bei Geburt 2130 in der Referenz
89,8 Jahre (Männer) und 92,3 Jahre (Frauen), im Szenario «tief» 83,4 und 87,7, im Szenario «hoch» 95,8 und 97,0
(Kapitel «Demografie», Tabelle der Ältesten, erzeugt von `uv run ahv build-docs`). Steuerte die Gerade bis 2130, läge
der Fonds 2130 um 91’066 Mio. Franken tiefer ([Kernzahlen der Läufe](kernzahlen.md#lebenserwartung_gerade), Datei
`lebenserwartung_gerade.yaml`).

**Im Modell:** Parameter `life_expectancy_at_birth_men_after_2055` und `life_expectancy_at_birth_women_after_2055`
(setzen `life_expectancy_at_birth_*` fort); Gleichung @eq-faktor im Kapitel «Demografie»; Funktionen
`mortality_factor` und `check_after_steering` in `src/ahv_model/demography/mortality.py`.

**Regler:** Der Pfad hat einen Reglerbereich (Männer 80,80 bis 99,75, Frauen 84,95 bis 101,95 Jahre; Herkunft in
[Entscheid A-3.5 (Bereich der Lebenserwartung nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-5)). Ein einzelner
Wert setzt aber den ganzen Pfad nach 2055 und springt 2056; der Wächter bricht solche Läufe ab. Für eine andere
Lebenserwartung nach 2055 ist die Verschiebung gedacht
([Entscheid A-3.4 (Verschiebung der Lebenserwartung nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-4)).

**Geprüft:** `tests/test_demography_model.py`, Test `test_life_expectancy_after_2055_is_the_cube_and_then_its_trend`
(Werte 2056 bis 2075 gleich dem Würfel, Wert 2130 nach der Formel); `tests/test_longterm.py`, Test
`test_life_expectancy_meets_its_path_up_to_2075`.

**Festgelegt von:** der KI (Claude).

<a id="a-3-4"></a>

## A-3.4 Verschiebung der Lebenserwartung nach 2055

**Frage:** Wie lässt sich die Lebenserwartung nach 2055 ändern, ohne Sprung 2056 und ohne dass die Änderung nach 2075
zum Trend wird?

**Entscheid:** Ein Regler je Geschlecht verschiebt den Pfad der Lebenserwartung bei Geburt nach 2055 um eine Zahl von
Jahren, linear von 0 im Jahr 2055 bis zur vollen Verschiebung 2075 und danach voll.

1. Die festen Rückgangsraten ab 2076 kommen aus dem unverschobenen Pfad.
2. Mit der Verschiebung 0 bleibt jeder Lauf unverändert.

**Begründung:** Der Pfad nach 2055 steuert die Sterblichkeit bis 2075; danach schreiben die festen Rückgangsraten den
Rückgang der Jahre 2055 bis 2075 fort
([Entscheid A-3.6 (Sterblichkeit nach 2075: feste Rückgangsraten)](A-3-nach-dem-amtlichen-horizont.md#a-3-6)). Ein
Regler, der den ganzen Pfad auf einen Wert setzt, springt 2056 weg vom Pfad bis 2055. Dieser Sprung steckt dann im
Rückgang 2055 bis 2075 und läuft nach 2075 als Trend weiter: Ein Wert unter jenem von 2055 liesse die Lebenserwartung
nach 2075 Jahr für Jahr sinken.

Die Verschiebung vermeidet beides. Sie wächst gleichmässig von 0 im Jahr der letzten Sterbetafel $H = 2055$ bis zum
vollen Wert im Jahr $F - 1 = 2075$:
$e^{\Delta}_s(t) = e_s(t) + \Delta e_s\,\min(1, \max(0, (t - H)/(F - 1 - H)))$. Bis 2075 trifft der Faktor der
Sterblichkeit den verschobenen Pfad. Den jährlichen Schritt danach rechnet das Modell aus dem Faktor des
unverschobenen Pfads. So bleibt die Verschiebung nach 2075 so gross, wie sie eingestellt ist, und die Rampe 2055 bis
2075 wird kein Trend. Mit 0 ist der Pfad unverändert, und der Basisfall bleibt bitgleich.

**Quellen:** keine amtliche Quelle für die Mechanik; Grundlage ist die Rechnung oben. Den Bereich des Reglers belegen
die Quellen in [Entscheid A-3.5 (Bereich der Lebenserwartung nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-5).

**Verworfene Alternativen:**

- Nur ein engerer Bereich für den Regler des ganzen Pfads: Jeder Wert, der 2056 vom Pfad springt, liefe nach 2075 als
  Trend weiter, auch innerhalb eines engen Bereichs.
- Den Rückgang ab 2056 statt ab 2055 messen: Ein Sprung fiele so aus dem Trend, aber der Basisfall änderte sich,
  obwohl er keinen Fehler hat.
- Die volle Verschiebung schon 2056: ein Sprung in einem Jahr, mit denselben Folgen für den Trend.
- Eine Verschiebung, die nach 2075 weiter wächst: wäre selbst ein Trend.

**Wirkung:** Setzt man die Verschiebung auf den Abstand der Szenarien «tief» und «hoch» des BFS zur Basis im Jahr
2075, ändert
sich der Fonds 2130 bei den Männern um +429,6 Prozentpunkte einer Jahresausgabe (−3,98 Jahre) und −403,4
Prozentpunkte (+4,03 Jahre), bei den Frauen um +343,0 (−2,87 Jahre) und −341,1 Prozentpunkte (+3,08 Jahre); 2040
wirkt sie nicht (Kapitel «Unklarheiten und Streitpunkte», Tabelle «Wirkung der Alternativen», erzeugt von
`uv run ahv build-docs`).

**Im Modell:** Parameter `life_expectancy_shift_men` und `life_expectancy_shift_women` (Basis 0); Gleichung
@eq-verschiebung-lebenserwartung im Kapitel «Demografie»; Funktionen `shift_weight` und `factor_by_age` in
`src/ahv_model/demography/mortality.py`.

**Regler:** ja, `life_expectancy_shift_men` und `life_expectancy_shift_women`, für Szenariodateien; Bereich und
Herkunft in [Entscheid A-3.5 (Bereich der Lebenserwartung nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-5). Auf
der Webseite stellen die Stützpunkte 2055 und 2130 den ganzen Pfad ein
([Entscheid A-3.9 (Lebenserwartung mit Stützpunkten)](A-3-nach-dem-amtlichen-horizont.md#a-3-9)); die Verschiebung
bietet sie nicht an, weil eine grosse positive Verschiebung im Szenario «hoch» am Wächter abbricht. Gilt ab Version
1.1; vorher war die Verschiebung auch ein Regler der Webseite.

**Geprüft:** `tests/test_rules_across_modules.py`, Tests
`test_a_shift_moves_the_life_expectancy_by_the_same_years_after_2075` (2 Jahre Verschiebung: 2075 genau 2 Jahre
mehr, 2130 rund 2 Jahre, bis 2055 unverändert) und `test_a_shift_grows_linearly_from_2055_to_2075` (2065 die halbe
Verschiebung).

**Festgelegt von:** der KI (Claude).

<a id="a-3-5"></a>

## A-3.5 Bereich der Lebenserwartung nach 2055

**Frage:** Welche Werte darf der Regler der Verschiebung annehmen, und welche Werte darf ein Pfad der Lebenserwartung
nach 2055 in einer Szenariodatei haben?

**Entscheid:** Der Bereich der Verschiebung ist das 95-Prozent-Intervall der UNO für 2075 um den Pfad der Basis, der
Bereich der Pfade selbst das 95-Prozent-Intervall der UNO von 2055 bis 2100, und `ahv check` weist Werte ausserhalb
ab, auch in Szenariodateien.

1. Verschiebung: Männer −5,35 bis +8,90 Jahre, Frauen −3,90 bis +8,05 Jahre.
2. Pfad: Männer 80,80 bis 99,75 Jahre, Frauen 84,95 bis 101,95 Jahre.
3. Die Grenzen sind nach aussen auf 0,05 Jahre gerundet.

**Begründung:** Ein Regler soll an seinen Rändern mögliche Ergebnisse geben, keine unsinnigen
([Entscheid Q-2.10 (Regler und Reglerbereiche)](Q-2-parameter.md#q-2-10)). Für die Lebenserwartung nach 2055 gibt es
keine amtliche Schweizer Bandbreite. Die UNO rechnet für jedes Land eine probabilistische Projektion und publiziert
deren Intervalle. Ihr 95-Prozent-Intervall für die Schweiz ist die breiteste belegte Spanne dessen, was nach dem
Stand der Forschung möglich ist. Für 2075 reicht es bei den Männern von 81,444 bis 95,667 Jahren, bei den Frauen von
85,841 bis 97,745. Der Pfad der Basis liegt 2075 bei 86,78 und 89,70 Jahren; die Differenzen ergeben den Bereich der
Verschiebung. Für die Pfade selbst nimmt das Modell die äussersten Werte des Intervalls zwischen 2055 und 2100: unten
den Wert 2055 (80,818 und 84,984), oben den Wert 2100 (99,718 und 101,938).

Eurostat liefert für die Schweiz zwei Varianten, die Basis und eine tiefere Sterblichkeit. 2075 liegen sie bei den
Männern bei 87,4 und 89,2 Jahren, bei den Frauen bei 90,5 und 92,3, also im Bereich. UNO und Eurostat sind
Vergleichswerte ohne amtlichen Herausgeber
([Entscheid Q-1.8 (Vergleichszahlen aus dem Ausland und der Forschung)](Q-1-quellen.md#q-1-8)): Sie liefern nur die
Grenzen der Regler, keinen Wert des Modells.

**Quellen:**

- `un_wpp_2024_lebenserwartung_intervalle` (Vereinte Nationen, World Population Prospects 2024, probabilistische
  Projektion), Fundstelle: Dateien `e0Mproj95l.txt`, `e0Mproj95u.txt`, `e0Fproj95l.txt`, `e0Fproj95u.txt`, Zeile
  «Switzerland», Spalten 2055, 2075 und 2100.
- `eurostat_europop_2025_lebenserwartung_varianten` (Eurostat, EUROPOP2025, Lebenserwartung nach Art der
  Projektion), Fundstelle: Schweiz, Alter «Y_LT1», Männer und Frauen, Jahr 2075, Projektionen BSL und LMRT.

**Verworfene Alternativen:**

- Ein Bereich nur aus den Szenarien «tief» und «hoch» des BFS: schlösse Werte aus, die die UNO für möglich hält, und
  liesse keinen Raum für eigene Läufe über die Szenarien hinaus.
- Das 80-Prozent-Intervall der UNO: enger, aber ohne Grund, plausible Werte am Rand auszuschliessen.
- Nur die Varianten von Eurostat: zwei Punkte, kein Intervall.
- Ein freier Bereich: liesse unsinnige Werte zu, etwa eine Lebenserwartung von 75 Jahren im Jahr 2100.

**Wirkung:** Keine auf den Basisfall; der Bereich verhindert Läufe mit Werten ausserhalb des Intervalls. Die Wirkung
einzelner Werte im Bereich zeigt
[Entscheid A-3.4 (Verschiebung der Lebenserwartung nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-4).

**Im Modell:** Feld `slider` der Parameter `life_expectancy_shift_men`, `life_expectancy_shift_women`,
`life_expectancy_at_birth_men_after_2055` und `life_expectancy_at_birth_women_after_2055`; die Verschiebungen nennen
die Quellen der UNO und von Eurostat, die Pfade jene der UNO. Prüfung in `scenario_problems`
(`src/ahv_model/parameters.py`).

**Regler:** Dieser Entscheid legt die Bereiche der Regler fest (siehe Entscheid).

**Geprüft:** `tests/test_rules_across_modules.py`, Test `test_a_scenario_file_outside_the_range_is_refused`
(Verschiebung der Männer 9,0, der Frauen −4,0 und ein Pfad von 75 Jahren werden abgewiesen); `uv run ahv check`.

**Festgelegt von:** der KI (Claude).

<a id="a-3-6"></a>

## A-3.6 Sterblichkeit nach 2075: feste Rückgangsraten

**Frage:** Wie entwickelt sich die Sterblichkeit nach 2075, wenn der Pfad der Lebenserwartung nicht mehr steuert?

**Entscheid:** Ab 2076 gelten die jährlichen Rückgangsraten der Sterblichkeit je Alter und Geschlecht der Jahre 2055
bis 2075 aus den Tafeln des Modells konstant weiter.

1. Das Fenster beginnt mit dem Jahr der letzten Sterbetafel (2055), unabhängig davon, ob der Pfad der Lebenserwartung
   in einem Lauf amtlich ist.
2. Ein Regler vervielfacht den Rückgang nach 2055 (0: kein Rückgang mehr, 2: doppelt so schnell).
3. Das erste Jahr mit festen Raten ist ein Parameter; ein Jahr nach 2130 heisst «nie».

**Begründung:** So rechnen die Stellen, die ihre Sozialversicherung über Jahrzehnte projizieren. Die Trustees der USA
setzen die Rückgangsraten nach Altersgruppe und Todesursache ab 2050 fest (die alters- und geschlechtsbereinigte
Sterberate sinkt 2035 bis 2100 im Mittel um 0,73 Prozent pro Jahr), der
kanadische Chefaktuar ab 2039 (1,0 Prozent unter 90, 0,6 Prozent mit 90 bis 94, 0,2 Prozent ab 95 Jahren), das
britische Statistikamt ab 2049 (1,1 Prozent bis 90 Jahre). Feste Raten je Alter schreiben fort, was die Tafeln zuletzt
zeigen, ohne eine Zielgrösse für die Lebenserwartung festzulegen.

Das Modell verschiebt die Sterblichkeit mit einem Faktor zwischen den zwei Tafeln des BFS
([Entscheid A-2.2 (Regler skalieren die Profile)](A-2-altersprofile-und-steuerung.md#a-2-2)). Der Logarithmus der
Sterbeintensität ist darum linear im Faktor, und eine feste Rate je Alter heisst: Der Faktor wächst ab 2076 jedes Jahr
um denselben Schritt wie im Mittel 2055 bis 2075 (@eq-raten-nach-2075). Die Raten kommen aus den Tafeln des Modells,
die die Lebenserwartung des BFS bis 2075 genau treffen. Das Fenster beginnt mit dem Jahr der letzten Tafel, nicht mit
dem Status eines Parameters; sonst änderte eine Szenariodatei, die die Lebenserwartung zur Annahme macht, die
Sterblichkeit ohne Grund.

**Quellen:**

- `ssa_trustees_2026` (Social Security Administration, Trustees Report 2026), Fundstelle: Abschnitt V.A.2
  «Mortality» (Rückgang nach Altersgruppe und Todesursache, ab 2050 fest) und Abschnitt VI.D.2.
- `cpp_actuarial_report_32` (Office of the Chief Actuary Kanada, 32. Bericht zum CPP), Fundstelle: S. 21,
  Abschnitt 4.2.2 (Verbesserung ab 2039 fest); S. 193, Anhang E.3 (Varianten von null bis zum Doppelten).
- `ons_npp_2024_mortality` (Office for National Statistics, Annahmen zur Sterblichkeit 2024), Fundstelle:
  Abschnitt 1 «Overview» (1,1 Prozent ab 2049).
- `bfs_szenarien_2025_ziffern` (BFS), Fundstelle: Lebenserwartung bei Geburt 2055 bis 2075 je Szenario (Pfad, den die
  Tafeln des Modells treffen).

**Verworfene Alternativen:**

- Die Lebenserwartung als Gerade bis 2130 steuern lassen: Im Szenario «hoch» fiele die Sterblichkeit der Ältesten
  weit unter jede beobachtete Tafel; bleibt als Vergleichslauf
  ([Entscheid L-2.4 (Vergleichsläufe zur Lebenserwartung)](L-2-alternative-parametersaetze.md#l-2-4)).
- Der Zuwachs von UNO und Eurostat (rund 0,1 Jahre pro Jahr) als Basis: Die Raten des BFS bleiben die Grundlage; der
  Zuwachs läuft als Vergleich.
- Die Tafeln der Würfel des BFS 2055 und 2075 als zusätzliche Tabelle: bräuchte eine Tabelle nach dem Horizont, und das Muster
  nach Alter wechselte 2075 von jenem des Modells zu jenem des Würfels; die Lebenserwartung 2130 läge nur wenig anders.
- Das Fenster ab 2056 statt ab 2055: änderte den Basisfall, obwohl er keinen Fehler hat.

**Wirkung:** Der Regler des Rückgangs ändert den Fonds 2130 bei null um +486,3 und bei doppeltem Rückgang um −382,4
Prozentpunkte einer Jahresausgabe, das Umlageergebnis 2130 um +11,5 und −8,8 Prozentpunkte der Ausgaben (Kapitel
«Unsicherheit», Tabelle der Sensitivität, erzeugt von `uv run ahv build-docs`). Mit der Geraden statt der festen Raten
läge der Fonds 2130 um 17,7 Prozentpunkte tiefer ([Kernzahlen der Läufe](kernzahlen.md#lebenserwartung_gerade)).

**Im Modell:** Parameter `mortality_decline_constant_from` (2076) und `mortality_decline_scale` (1); Gleichung
@eq-raten-nach-2075 im Kapitel «Demografie»; Funktionen `factor_by_age` und `decline_weight` in
`src/ahv_model/demography/mortality.py`.

**Regler:** ja, `mortality_decline_scale` (0 bis 2) und `mortality_decline_constant_from` (2060 bis 2131).

**Geprüft:** `tests/test_longterm.py`, Tests `test_after_2075_the_yearly_decline_of_mortality_is_constant_by_age`,
`test_the_window_of_constant_rates_starts_at_the_last_table_whatever_the_status_of_the_path` und
`test_life_expectancy_meets_its_path_up_to_2075`; `tests/test_demography_formulas.py`, Tests
`test_factor_by_age_continues_with_constant_steps_from_the_first_year_with_constant_rates`,
`test_factor_by_age_scales_the_decline_after_the_horizon` und `test_factor_by_age_leaves_years_up_to_the_horizon_alone`.

**Festgelegt von:** der KI (Claude).

<a id="a-3-7"></a>

## A-3.7 Sterblichkeit der Hochaltrigen

**Frage:** Wie stark sinkt die Sterblichkeit im höchsten Alter, und wie tief darf sie fallen?

**Entscheid:** Der Rückgang der Sterblichkeit wird über 90 Jahren linear kleiner und ist mit 110 null, und die
Sterbewahrscheinlichkeit fällt ab 105 Jahren in keinem Jahr unter 0,4.

1. Das Abflachen über 90 gilt mit den festen Raten ab 2076.
2. Die Untergrenze gilt in jedem Jahr; der Faktor der Sterblichkeit wird mit ihr gelöst, die Lebenserwartung des BFS
   bleibt bis 2075 genau getroffen.
3. Der Anteil der Bevölkerung ab 100 Jahren steht als Prüfgrösse neben UNO und Eurostat.

**Begründung:** Im höchsten Alter sinkt die Sterblichkeit langsamer als im übrigen Leben. Das britische Statistikamt
lässt den Rückgang darum ab 90 Jahren linear auf null bei 110 auslaufen, und der kanadische Chefaktuar nimmt für 90
bis 94 und ab 95 Jahren tiefere Raten. Das Modell übernimmt die britische Form, weil sie zur offenen Klasse 110+ passt:
$w(a) = \min(1, \max(0, (\omega - a)/(\omega - a_T)))$ mit $\omega = 110$ und $a_T = 90$.

Die Forschung findet ab etwa 105 Jahren ein Plateau der Sterblichkeit: rund 0,48 pro Jahr ab 105 Jahren in Italien und
0,51 ab 108 Jahren in Italien und Frankreich. Die Untergrenze 0,4 liegt darunter und lässt der Sterblichkeit
Spielraum, bindet aber, wo der Faktor sie sonst weit unter jede Beobachtung drückte. Sie gilt in jedem Jahr, auch vor
2056: Sonst stiege die Sterblichkeit mit 105 Jahren im Jahr 2056 sprunghaft. Weil der Faktor mit der Untergrenze
gelöst wird, ändert sie die Lebenserwartung bis 2075 nicht, nur deren Verteilung über 105 Jahren. Zusammen mit der
Regel für die offene Klasse
([Entscheid A-2.4 (Sterblichkeit der offenen Klasse 110+)](A-2-altersprofile-und-steuerung.md#a-2-4)) schliesst sie
die Tafel ab.

Ob das Ergebnis vernünftig ist, zeigt der Anteil der Hundertjährigen: Für 2100 erwarten die UNO 0,27 Prozent und
Eurostat 0,72 Prozent der Schweizer Bevölkerung; das Referenzszenario des Modells liegt mit 0,44 Prozent dazwischen.

**Quellen:**

- `ons_npp_2024_mortality` (Office for National Statistics), Fundstelle: Abschnitt 1 «Overview» (bis 90 Jahre voll,
  linear auf null zwischen 91 und 110).
- `cpp_actuarial_report_32` (Office of the Chief Actuary Kanada), Fundstelle: S. 21, Abschnitt 4.2.2 (Raten nach
  Altersgruppe).
- `barbi_2018_plateau` (Science, Plateau der Sterblichkeit, 2018), Fundstelle: Tabelle 2 und Absatz danach (0,475 ab
  105 Jahren).
- `belzile_2021_extreme_age` (Royal Society Open Science, Sterblichkeit im extremen Alter, 2021), Fundstelle:
  Abschnitt 3, Text nach Tabelle 1 (0,51 ab 108 Jahren).
- `un_wpp_2024_alter` (Vereinte Nationen, Bevölkerung nach Altersgruppen), Fundstelle: Schweiz, mittlere Variante,
  2100, Altersgruppe «100+» und Total (0,27 Prozent).
- `eurostat_europop_2025` (Eurostat, EUROPOP2025), Fundstelle: Schweiz, Basis, 2100, Alter «Y_GE100» und «TOTAL»
  (0,72 Prozent).

**Verworfene Alternativen:**

- Untergrenze 0,5: liegt näher am Plateau der Forschung, wirkt aber kaum; bleibt als Vergleichslauf
  ([Entscheid L-2.4 (Vergleichsläufe zur Lebenserwartung)](L-2-alternative-parametersaetze.md#l-2-4)).
- Keine Untergrenze: Im Szenario «hoch» fiele die Sterblichkeit der Ältesten weit unter jede Beobachtung, und der
  Anteil der Hundertjährigen läge weit über UNO und Eurostat.
- Untergrenze erst ab 2056: Sprung der Sterblichkeit mit 105 Jahren im Jahr 2056.
- Kein Abflachen über 90: Die Ältesten profitierten gleich stark wie Junge, gegen die Praxis in Grossbritannien und
  Kanada.

**Wirkung:** 2100 sind in der Referenz 0,44 Prozent der Bevölkerung 100 Jahre oder älter, 2130 0,62 Prozent; im
Szenario «tief» 0,12 und 0,13, im Szenario «hoch» 1,07 und 1,60 Prozent (Kapitel «Demografie», Tabelle der Ältesten,
erzeugt von `uv run ahv build-docs`). Bis 2040 ändert die Untergrenze die Ausgaben um höchstens 1,9 Millionstel
(Kapitel «Demografie», Abschnitt Zeit nach 2055). Mit der Untergrenze 0,5 stiege der Fonds 2130 um 4’438 Mio.
Franken ([Kernzahlen der Läufe](kernzahlen.md#sterblichkeit_plateau_0_5), Datei `sterblichkeit_plateau_0_5.yaml`).

**Im Modell:** Parameter `mortality_decline_taper_age` (90), `mortality_plateau` (0,4), `mortality_plateau_age` (105);
Gleichung @eq-raten-nach-2075 mit dem Gewicht $w(a)$ und der Untergrenze im Text darunter (Kapitel «Demografie»);
Funktionen `decline_weight`, `death_probabilities` und `mortality_factor` in `src/ahv_model/demography/mortality.py`;
Anteil ab 100 Jahren in `oldest_share` (`src/ahv_model/docs_longterm.py`).

**Regler:** ja, `mortality_decline_taper_age` (80 bis 109 Jahre), `mortality_plateau` (0 bis 0,6) und
`mortality_plateau_age` (98 bis 110 Jahre). Der Regler des Plateaualters beginnt bei 98, weil mit einer Untergrenze ab
jüngerem Alter die Lebenserwartung des Szenarios «hoch» bei hohem Plateau nicht mehr erreichbar wäre; dann bricht der
Lauf mit einer Meldung ab, die die Parameter nennt.

**Geprüft:** `tests/test_longterm.py`, Tests `test_the_oldest_never_die_slower_than_the_plateau`,
`test_share_aged_100_and_over_lies_near_un_and_eurostat_in_the_reference_scenario`,
`test_the_mortality_sliders_at_their_ends_still_reach_the_life_expectancy_of_high` und
`test_an_unreachable_life_expectancy_stops_with_the_names_of_the_parameters`; `tests/test_demography_formulas.py`,
Tests `test_plateau_raises_low_probabilities_from_the_plateau_age_on`,
`test_decline_weight_is_one_up_to_the_taper_age_then_falls_to_zero_at_the_open_class` und
`test_mortality_factor_round_trip_with_a_plateau_that_binds`.

**Festgelegt von:** der KI (Claude).

<a id="a-3-8"></a>

## A-3.8 Wächter der Lebenserwartung nach 2075

**Frage:** Was geschieht, wenn die gerechnete Lebenserwartung nach 2075 weit vom Pfad abweicht?

**Entscheid:** Weicht die gerechnete Lebenserwartung bei Geburt ab 2076 um mehr als 2 Jahre vom verschobenen Pfad ab,
bricht der Lauf mit einer Meldung ab, die Jahr, Geschlecht und beide Werte nennt.

1. Der Wächter prüft nur bei vollem Rückgang der Sterblichkeit (Regler `mortality_decline_scale` = 1).
2. Die Toleranz von 2 Jahren ist ein Parameter ohne Regler.

**Begründung:** Ab 2076 steuert der Pfad nicht mehr; die Sterblichkeit folgt den festen Rückgangsraten
([Entscheid A-3.6 (Sterblichkeit nach 2075: feste Rückgangsraten)](A-3-nach-dem-amtlichen-horizont.md#a-3-6)). Ein
Pfad, der 2056 springt oder knickt, liefe über diese Raten als Trend weiter und gäbe still unsinnige Ergebnisse. Der
Wächter vergleicht darum in jedem Jahr ab 2076 die gerechnete Lebenserwartung mit dem Pfad
([Entscheid A-3.3 (Lebenserwartung 2056 bis 2075)](A-3-nach-dem-amtlichen-horizont.md#a-3-3)), verschoben um die
eingestellte Verschiebung, und bricht ab, statt ein falsches Ergebnis zu liefern
([Entscheid Q-2.11 (Unstimmige Eingaben brechen den Lauf ab)](Q-2-parameter.md#q-2-11)). Die drei Szenarien des BFS
bleiben innerhalb der Toleranz; ein Pfad, der 2056 um mehr als einige Zehntel springt, liegt bald ausserhalb.

Mit einem anderen Rückgang als dem vollen (Sensitivität null bis doppelt) weicht die Lebenserwartung gewollt vom Pfad
ab. Der Wächter prüft darum nur bei einem Rückgang von 1.

Die Grenzen des Wächters stehen offen:

- Mit einem anderen Rückgang als 1 prüft er nichts; ein Pfad, der springt, bleibt dann unbemerkt.
- Im Szenario «hoch» bricht eine grosse positive Verschiebung ab, weil die Untergrenze der Sterblichkeit der Ältesten
  ([Entscheid A-3.7 (Sterblichkeit der Hochaltrigen)](A-3-nach-dem-amtlichen-horizont.md#a-3-7)) den Zuwachs bremst,
  auch ohne Sprung.
- Ein fester Wert der amtlichen Lebenserwartung 2026 bis 2055 in einer Szenariodatei verträgt nur Werte nahe beim
  Pfad; sonst springt die Lebenserwartung 2056, und der Wächter bricht ab. Die Webseite setzt darum Stützpunkte
  ([Entscheid A-3.9 (Lebenserwartung mit Stützpunkten)](A-3-nach-dem-amtlichen-horizont.md#a-3-9)). Gilt ab Version
  1.1; vorher galt diese Grenze auch für den Regler der Webseite.
- Ist der Rückgang 0, wirkt die Verschiebung nach 2055 nicht.

Ein Wächter, der nicht vom Rückgang abhängt, ist offen, nicht gebaut. Die Grenzen stehen auch im Kapitel
[«Unklarheiten und Streitpunkte»](../methodenbericht/unklarheiten.qmd#sec-langfrist-demografie).

**Quellen:** keine amtliche Quelle; Grundlage ist die Prüfung der eigenen Rechnung. Die Toleranz von 2 Jahren liegt
über dem Abstand, den die drei Szenarien des BFS mit den festen Raten erreichen, und unter den Abständen, die ein
springender Pfad erzeugt (Tests unten).

**Verworfene Alternativen:**

- Kein Wächter: Ein Pfad, der springt, gäbe still unsinnige Ergebnisse bis 2130.
- Den Pfad nach 2075 still kappen oder glätten: veränderte die Eingabe, ohne es zu melden.
- Prüfung auch bei anderem Rückgang: bräche die Läufe der Sensitivität ab, die den Pfad gewollt verlassen.

**Wirkung:** Keine auf Basis, «tief» und «hoch»; der Wächter macht aus einem stillen Fehler einen Abbruch mit
Meldung.

**Im Modell:** Parameter `life_expectancy_tolerance_after_steering` (2 Jahre); Abschnitt «Zeit nach 2055» im Kapitel
«Demografie»; Funktion `check_after_steering` in `src/ahv_model/demography/mortality.py`.

**Regler:** nein; die Toleranz ist eine Prüfregel, keine Annahme über die Zukunft.

**Geprüft:** `tests/test_rules_across_modules.py`, Tests `test_the_guard_stops_a_path_that_jumps_in_2056`
(ein Pfad von 84 Jahren ab 2056 bricht ab) und `test_the_official_scenarios_stay_inside_the_guard` (Basis, «tief»
und «hoch» laufen durch).

**Festgelegt von:** der KI (Claude).

<a id="a-3-9"></a>

## A-3.9 Lebenserwartung mit Stützpunkten

**Frage:** Wie erreicht die Sterblichkeit eine Lebenserwartung, die eine Person mit Stützpunkten 2055 und 2130
einstellt, auch nach 2075, wenn der Pfad die Sterblichkeit nicht mehr steuert?

**Entscheid:** Die Sterblichkeit des Szenarios bekommt in jedem Jahr einen Faktor $\delta_s(t)$ dazu, in jedem Alter
derselbe, so dass die Lebenserwartung bei Geburt genau der Lebenserwartung des Szenarios plus der Abweichung der
Stützpunkte entspricht.

1. $\xi_s(a, t) = \xi^{\text{ref}}_s(a, t) + \delta_s(t)$ mit
   $e\bigl(q(\xi_s(\cdot, t))\bigr) = e^{\text{ref}}_s(t) + D_s(t)$ in jedem Jahr bis 2130
   (@eq-stuetzpunkte-lebenserwartung im Kapitel «Demografie»).
2. $e^{\text{ref}}_s(t)$ ist die Lebenserwartung, die die Sterblichkeit des Szenarios gibt, auch nach 2075 mit den
   festen Rückgangsraten; die Abweichung $D_s(t)$ misst die Stützpunkte an ihr
   ([Entscheid Q-2.12 (Stützpunkte für Entwicklungen)](Q-2-parameter.md#q-2-12)).
3. Die festen Rückgangsraten ab 2076 und der Wächter bleiben die des Szenarios; ein Geschlecht ohne Stützpunkt behält
   seine Sterblichkeit.

**Begründung:** Bis 2075 steuert der Pfad der Lebenserwartung die Sterblichkeit
([Entscheid A-2.3 (Lebenserwartung bei Geburt steuert die Sterblichkeit)](A-2-altersprofile-und-steuerung.md#a-2-3)),
danach sinkt sie mit festen Raten
([Entscheid A-3.6 (Sterblichkeit nach 2075: feste Rückgangsraten)](A-3-nach-dem-amtlichen-horizont.md#a-3-6)). Ein
Stützpunkt 2130 liegt in den Jahren ohne Steuerung, und ein Stützpunkt 2055 wirkt dorthin weiter. Würde die
Abweichung nur in den Pfad geschrieben, bestimmte nach 2075 allein der Rückgang 2055 bis 2075 die Lebenserwartung: Ein
Stützpunkt 2130 würde verfehlt, und eine Abweichung, die 2055 bis 2075 wächst, liefe als Trend weiter. Der Faktor
$\delta_s(t)$ trifft die gewünschte Lebenserwartung dagegen in jedem Jahr genau. Er verschiebt die Sterblichkeit in
jedem Alter gleich, wie der Faktor $\xi$ bis 2075 selbst; bis 2075 ist $\xi^{\text{ref}} + \delta$ darum der Faktor,
der den Pfad plus Abweichung trifft. Die festen Raten des Szenarios bleiben, so wie die Verschiebung nach 2055 die
Raten des unverschobenen Pfads behält
([Entscheid A-3.4 (Verschiebung der Lebenserwartung nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-4)).

Die Abweichung misst die Stützpunkte an der Lebenserwartung, die das Modell für das Szenario rechnet, nicht am Pfad
nach 2075, der dort nur Prüfgrösse ist. So endet die gerechnete Linie genau auf dem eingestellten Wert 2130. Der Wächter
prüft weiter den Pfad des Szenarios; die Abweichung selbst trifft ihr Ziel durch die Rechnung und braucht keinen. Kann
die Untergrenze der Sterblichkeit der Ältesten
([Entscheid A-3.7 (Sterblichkeit der Hochaltrigen)](A-3-nach-dem-amtlichen-horizont.md#a-3-7)) eine so lange
Lebensdauer nicht zulassen, bricht der Lauf mit einer Meldung ab. In den Bereichen nach
[Entscheid A-3.5 (Bereich der Lebenserwartung nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-5) tritt das in
keinem der drei Szenarien ein (Test unten).

**Quellen:** keine amtliche Quelle für die Mechanik; Grundlage sind die Rechnung oben und die Entscheide A-2.3 und
A-3.6. Die Form der Abweichung belegt Entscheid Q-2.12.

**Verworfene Alternativen:**

- Die Abweichung nur in den Pfad schreiben: verfehlt den Stützpunkt 2130 und macht aus einer wachsenden Abweichung nach
  2075 einen Trend.
- Den Pfad bis 2130 steuern, wenn ein Stützpunkt gesetzt ist: verliesse die festen Raten je Alter und damit die
  Annahme zur Sterblichkeit der Hochaltrigen.
- Die Abweichung mit dem Gewicht der festen Raten je Alter verteilen: änderte die Sterblichkeit der Ältesten 2076 in
  einem Sprung.
- Die Stützpunkte am Pfad nach 2075 messen: Die gerechnete Linie endete neben dem eingestellten Wert.

**Wirkung:** keine auf die Kernzahlen des Basisfalls; ohne Stützpunkt rechnet das Modell bitgleich wie vorher.

**Im Modell:** `with_supports` in `src/ahv_model/demography/inputs.py`; `deviation` in
`src/ahv_model/developments.py`; Gleichung @eq-stuetzpunkte-lebenserwartung im Kapitel «Demografie».

**Regler:** ja, die Stützpunkte `life_expectancy_at_birth_men` und `life_expectancy_at_birth_women` (2055; auf der
Webseite 80,80 bis 95 und 84,95 bis 95 Jahre) und `life_expectancy_at_birth_men_after_2055` und
`life_expectancy_at_birth_women_after_2055` (2130; 80,80 bis 99,75 und 84,95 bis 101,95 Jahre).

**Geprüft:** `tests/test_web_sliders.py` (`test_support_points_of_every_development_at_both_ends` für Basis, «tief» und
«hoch», `test_without_a_second_support_point_the_deviation_stays`, `test_the_support_point_2130_is_met`,
`test_life_expectancy_together_with_the_main_sliders`).

**Festgelegt von:** der KI (Claude).

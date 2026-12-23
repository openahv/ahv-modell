# V-3 Prognose mit dem damaligen Wissen

Teil von [V Prüfung an der Vergangenheit](README.md#v-pruefung-an-der-vergangenheit). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Test b rechnet ab den Startjahren
2015, 2017, 2019, 2021 und 2023 mit dem, was damals veröffentlicht war, und stellt den Fehler gegen das Ist neben jenen
der Finanzperspektiven des BSV mit demselben Wissen. Der Prüfplan `validation/vergangenheit.yaml` legt Startjahre,
Eingaben, Lesart und Schwellen fest; diese Seite begründet ihn. Den Test zur Korrektur von 2024 regelt
[V-4 Die Korrektur von 2024](V-4-die-korrektur-von-2024.md).

<a id="v-3-1"></a>

## V-3.1 Startjahre und Fassungen des BSV

**Frage:** Ab welchen Jahren rechnet das Modell mit dem damaligen Wissen, und mit welcher Prognose des Bundesamts für
Sozialversicherungen (BSV) wird verglichen?

**Entscheid:** Startjahr ist das letzte Rechnungsjahr, und die Startjahre 2015, 2017, 2019, 2021 und 2023 werden mit der
Fassung der Finanzperspektiven verglichen, die dasselbe letzte Ist-Jahr kannte.

1. 2015 mit der Fassung 2016 (16.6.2016), 2017 mit 2018 (12.6.2018), 2019 mit 2020 (19.6.2020), 2021 mit 2022
   (25.5.2022), 2023 mit der Fassung vom 22.5.2024.
2. Der Horizont ist das Zieljahr minus das Startjahr; alle Läufe enden mit dem letzten Ist-Jahr 2025.
3. Die Startjahre 2015 und 2019 sind im Plan Pflicht (Feld `required`): Diese zwei Läufe muss die Prüfung in jedem Fall
   enthalten. Die übrigen sind zusätzlich gerechnet und zählen in den Schwellen gleich mit
   ([Entscheid V-3.11 (Lesart der Schwellen)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-11)).

**Begründung:** Der Abgleich mit dem BSV stellt eine Prognose neben eine andere
([D-4 Abgleich mit dem BSV](D-4-abgleich-mit-dem-bsv.md)); die Prognose mit dem damaligen Wissen misst das Modell dagegen am Ist und neben
den früheren Prognosen des BSV. Sie ist nur fair, wenn das Ist, der Jahrgang der Szenarien des BFS und die Fassung des
BSV denselben Wissensstand haben. Jede Fassung des BSV schreibt vom letzten Rechnungsjahr aus
fort; dasselbe tut das Modell, wenn sein Basisjahr dieses Jahr ist. Die Startwerte kommen dann aus der Rückrechnung
desselben Jahres ([Entscheid V-2.5 (Rollierende Rückrechnung)](V-2-rueckrechnung-2015-bis-2025.md#v-2-5)), und es
braucht keinen zweiten Rechenkern. Die rollierende Rückrechnung hat ungerade Basisjahre; an die Stelle von 2022 tritt
darum 2021. Die Läufe enden 2025, weil es danach kein Ist gibt. Den Horizont 10 erreicht so nur das Startjahr 2015, den
Horizont 5 die Startjahre 2015 bis 2019.

**Quellen:**

- `bsv_fp_2016` (BSV, Finanzperspektiven der AHV 2016), Blatt «AHV_gO».
- `bsv_fp_2018` (BSV, Finanzperspektiven der AHV 2018), Blatt «AHV_gO_d».
- `bsv_fp_2020` (BSV, Finanzperspektiven der AHV 2020), Blatt «Finanzperspektiven AHV».
- `bsv_fp_2022` (BSV, Finanzperspektiven der AHV 2022), Blatt «Finanzperspektiven AHV».
- `bsv_fp_2024_vernehmlassung` (BSV, Finanzperspektiven vom 22.5.2024, Anhang des Erläuternden Berichts), Tabelle 2:
  Ausgaben mit der 13. Altersrente ab 2026, ohne Finanzierung.

**Verworfene Alternativen:**

- Das Startjahr als erstes Prognosejahr: Ist, Jahrgang des BFS und Fassung des BSV hätten nicht denselben Wissensstand.
- Gerade Startjahre wie 2022: Die Rückrechnung, aus der die Startwerte kommen, läuft ab ungeraden Basisjahren.

**Wirkung:** Die Schwelle b1 (Ausgaben, Horizonte 1 bis 5 und 10) beurteilt 22 Fehler, b2 (Einnahmen ohne Kapitalertrag,
Horizonte 1 bis 5) 21 ([Entscheid V-3.11 (Lesart der Schwellen)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-11)). Die
Fassung vom 22.5.2024 liegt im Repo nur mit den Ausgaben vor (Kapitel «Validierung», Abschnitt «Schwellen und Ergebnis»;
gerechnet von `uv run ahv build-docs`).

**Im Modell:** `validation/vergangenheit.yaml`, Abschnitt `test_b.runs` (Felder `start_year`, `bsv_vintage`,
`knowledge`, `bfs_vintage`); Szenariodateien `vergangenheit_2015.yaml` bis `vergangenheit_2023.yaml` in
`parameters/scenarios/` (erzeugt von `scripts/vergangenheit_eingaben.py`); Tabellen der Jahrgänge in
`validation/vergangenheit_tabellen.yaml`. Code `src/ahv_model/hindcast.py`, Funktionen `load_plan`, `hindcast_inputs`
und `bsv_forecast`; Befehl `uv run ahv vergangenheit`.

**Regler:** nein, eine Regel des Prüfplans.

**Geprüft:** `tests/test_hindcast.py` (`test_plan_names_every_start_year_with_its_files`,
`test_with_every_input_actual_the_run_is_the_back_calculation`); `tests/test_hindcast_report.py`
(`test_plan_table_names_the_cut_off_date_of_the_knowledge`).

**Festgelegt von:** der KI (Claude).

<a id="v-3-2"></a>

## V-3.2 Stichtag des Wissens

**Frage:** Welches Datum gilt in der Prognose mit dem damaligen Wissen als Stand des Wissens?

**Entscheid:** Stichtag ist das Datum der Fassung der Finanzperspektiven des Bundesamts für Sozialversicherungen, mit der
ein Lauf verglichen wird, und was bis dahin veröffentlicht war, darf in den Lauf, was später kam, nicht.

1. Was trotzdem mit dem Wissen von 2026 bleibt, steht offen in der Liste «Wissen von 2026» des Plans.

**Begründung:** Die Fassung des BSV ist mit dem gerechnet, was an ihrem Datum bekannt war: dem Jahrgang der Szenarien
des BFS, den beschlossenen Verordnungen, den Wirtschaftsannahmen. Mit demselben Stichtag tritt das Modell unter
gleichen Bedingungen an. Das Ende des Startjahres wäre zu früh: Die Fassungen erscheinen im Folgejahr und kennen zum
Beispiel die Verordnung zur Rentenanpassung, die im Herbst des Startjahres beschlossen wurde. Eine Prüfung mit dem
damaligen Wissen braucht für jede Eingabe einen Stichtag; gerade geschätzte Werte tragen leicht Wissen von später in den
Lauf. Was sich nicht auf den Stichtag zurückführen lässt (etwa die Kalibrierungsfaktoren oder die Form der
Sterbetafeln), steht darum in einer Liste.

**Quellen:**

- `bsv_fp_2016`, `bsv_fp_2018`, `bsv_fp_2020`, `bsv_fp_2022` und `bsv_fp_2024_vernehmlassung` (BSV, Fassungen der
  Finanzperspektiven): Datum der Fassung (16.6.2016, 12.6.2018, 19.6.2020, 25.5.2022, 22.5.2024).

**Verworfene Alternativen:**

- Das Ende des Startjahres als Stichtag: Die Fassung des BSV kannte mehr; der Vergleich wäre ungleich.

**Wirkung:** In Worten: Der Stichtag bestimmt, welcher Jahrgang des BFS (2015 für die Startjahre 2015 und 2017, 2020 für
2019 bis 2023), welche Verordnungen und welche Wirtschaftsannahmen ein Lauf nimmt. Die Ausnahmen stehen in der Liste
`knowledge_of_2026` und bei [Entscheid V-3.9 (Strukturfaktor der Fassung)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-9).

**Im Modell:** Feld `knowledge` je Lauf und Liste `knowledge_of_2026` in `validation/vergangenheit.yaml`; Tabelle des
Plans im Kapitel «Validierung», Abschnitt «Testplan, vor dem ersten Lauf festgelegt».

**Regler:** nein.

**Geprüft:** `tests/test_hindcast_report.py` (`test_plan_table_names_the_cut_off_date_of_the_knowledge`);
`tests/test_hindcast.py` (`test_no_observed_value_after_the_start_year_changes_a_run`).

**Festgelegt von:** der KI (Claude).

<a id="v-3-3"></a>

## V-3.3 Rechtsstände und Urteil des EGMR

**Frage:** Mit welchem Recht rechnet die Prognose mit dem damaligen Wissen?

**Entscheid:** Sie rechnet in zwei Rechtsständen, (i) dem Recht der Hauptreihe der Fassung des Bundesamts für
Sozialversicherungen und (ii) dazu dem später bis 2025 beschlossenen Recht, und der Unterschied zeigt, was das Gesetz an
Überraschung brachte.

1. Später beschlossenes Recht sind die Steuerreform und AHV-Finanzierung (STAF) ab 2020, AHV 21 ab 2024 und die
   Witwerrenten nach dem Urteil des Europäischen Gerichtshofs für Menschenrechte (EGMR).
2. Das Urteil des EGMR zählt zum Gesetz: in (i) ab dem Startjahr 2023, in (ii) ab 2023 für alle Startjahre.
3. Eine Reform, die in (i) fehlt, lässt ihre Parameter auf dem Wert des Startjahres.
4. In (ii) fehlt die Verschiebung der Erwerbsquoten der Frauen nach AHV 21; das ist eine ausgewiesene Grenze.

**Begründung:** Ein Modell kann kein Gesetz vorhersehen, das erst nach dem Stichtag beschlossen wurde. Der Rechtsstand
(ii) trennt darum den Fehler aus Mechanik und Eingaben von der Überraschung durch das Gesetz; die Schwellen b1 und b2
urteilen in (ii). Der Rechtsstand (i) rechnet mit dem Recht, das auch die Fassung des BSV kannte; nur so ist der
Vergleich mit dem BSV fair, und b3 urteilt in (i)
([Entscheid V-3.11 (Lesart der Schwellen)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-11)).

Das Urteil des EGMR vom Herbst 2022 gibt Witwern Anspruch auf ihre Rente wie Witwen; das BSV setzt es seither um, im
Rentenregister ab 2023 sichtbar ([Entscheid C-2.3 (Witwerrenten nach dem Urteil des EGMR)](C-2-hinterlassenen-und-kinderrenten.md#c-2-3)).
Es wirkt wie ein Gesetz und gehört darum zum Rechtsstand. Die Szenarien des BFS von 2015 und 2020 kennen das höhere
Referenzalter der Frauen nach AHV 21 nicht; ihre Erwerbsquoten gehören zum alten Referenzalter. In (ii) fehlt darum die
Verschiebung der Erwerbsquoten der Frauen ab 2024. Die Beiträge sind dort eher zu tief und die Urteile zu b2 eher
streng; der Bericht nennt das unter den Grenzen.

**Quellen:**

- `as_2019_2395` (Steuerreform und AHV-Finanzierung, AS 2019 2395), S. 13–14: Änderungen der AHV ab 1.1.2020.
- `as_2023_92` (AHV 21, AS 2023 92), S. 2, Art. 21 Abs. 1: Referenzalter.
- `bsv_basismodell_2025_methodenbeschrieb` (BSV, Methodenbeschrieb zum Basismodell), S. 26–27: Urteil des EGMR im Herbst
  2022, im Rentenregister ab 2023 sichtbar.
- `bfs_szenarien_2015_erwerbsbevoelkerung` und `bfs_szenarien_2020_erwerbsbevoelkerung` (BFS, Szenarien zur
  Erwerbsbevölkerung 2015 und 2020): Erwerbsquoten zum alten Referenzalter.

**Verworfene Alternativen:**

- Nur das Recht von damals: Die Einnahmen verfehlten die Schwelle wegen der STAF, nicht wegen des Modells.
- Nur das später beschlossene Recht: kein fairer Vergleich mit den Fassungen des BSV.

**Wirkung:** Beim Start 2015 senkt das Recht von damals die Einnahmen ohne Kapitalertrag 2025 um 6,63 Prozentpunkte,
beim Modell wie beim BSV, dessen Fassungen 2016 und 2018 die STAF nicht kannten; bei den Ausgaben macht das Gesetz
+0,50 Prozentpunkte aus (Zerlegung im Kapitel «Validierung»; gerechnet von `uv run ahv build-docs`).

**Im Modell:** `validation/vergangenheit.yaml`, Abschnitt `reforms` (`staf`, `ahv21`, `egmr_widowers`) und Feld
`law_then` je Lauf. Code `src/ahv_model/hindcast.py`, Funktion `law_of_then`. Parameter der Reformen, unter anderem
`widower_ruling_first_year`, `reference_age_women_cohort_1961` bis `reference_age_women_cohort_1963`,
`transition_supplement_share`, `federal_contribution_rate` und `vat_ahv_standard_rate_points`.

**Regler:** nein.

**Geprüft:** `tests/test_hindcast.py` (`test_law_of_then_keeps_the_start_year_and_the_old_reference_age`,
`test_law_of_then_keeps_a_reform_the_version_knew`).

**Festgelegt von:** der KI (Claude). Die Reformen und das Urteil gehören zum Recht; der Entscheid regelt, ab wann sie im
Lauf gelten.

<a id="v-3-4"></a>

## V-3.4 Bevölkerung und Erwerb mit dem damaligen Wissen

**Frage:** Woher kommen Bevölkerung, Erwerbsquoten, Lebenserwartung und Grenzgänger in der Prognose mit dem damaligen
Wissen?

**Entscheid:** Bestand, Erwerbsquoten und Lebenserwartung bei Geburt kommen aus dem Referenzszenario des Bundesamts für
Statistik im Jahrgang, den die Fassung des Bundesamts für Sozialversicherungen nutzte, und die Grenzgänger bleiben fest
auf dem Jahresmittel des Startjahres.

1. Jahrgang 2015 für die Startjahre 2015 und 2017, Jahrgang 2020 für 2019, 2021 und 2023.
2. Die Bevölkerung nach Alter und Geschlecht kommt in jedem Jahr aus dem Szenario, nicht aus Modul A.

**Begründung:** Das BSV rechnete mit den Szenarien des BFS seiner Zeit. Nimmt das Modell dieselben, vergleicht b3 die
Mechanik und nicht zwei Bevölkerungen, und die Zerlegung zeigt, wie viel des Fehlers aus der Bevölkerungsprognose kommt.
Die Erwerbsquoten (in Köpfen und in Vollzeitäquivalenten) und die Lebenserwartung bei Geburt, die die Sterblichkeit
steuert ([Entscheid A-2.3 (Lebenserwartung bei Geburt steuert die Sterblichkeit)](A-2-altersprofile-und-steuerung.md#a-2-3)),
kommen aus demselben Jahrgang. Für die Grenzgänger gab es damals keine amtliche Prognose; sie bleiben fest auf dem
Startjahr, wie die Kurzaufenthalter im Basisfall
([Entscheid B-3.2 (Kurzaufenthalter)](B-3-grenzgaenger-und-kurzaufenthalter.md#b-3-2)). Die Eingaben der Rückrechnung zu
übernehmen, brächte Wissen von später in den Lauf: beobachtete Bevölkerung, Erwerbsquoten und Grenzgänger der Jahre
nach dem Startjahr.

**Quellen:**

- `bfs_szenarien_2015_einzelalter` und `bfs_szenarien_2020_einzelalter` (BFS, Szenarien 2015 und 2020 nach
  Einzelalter): Referenzszenario A-00-2015 und A-00-2020, Bestand nach Alter und Geschlecht.
- `bfs_szenarien_2015_erwerbsbevoelkerung` und `bfs_szenarien_2020_erwerbsbevoelkerung` (BFS, Szenarien zur
  Erwerbsbevölkerung): Erwerbsquoten der Referenz in Köpfen und Vollzeitäquivalenten.
- `bfs_szenarien_2020_ziffern` (BFS, Szenarien 2020, Ziffern), Referenzszenario A-00-2020, «Lebenserwartung im Alter
  x», Alter 0; ebenso `bfs_szenarien_2015_ziffern` mit dem Referenzszenario A-00-2015.
- `bfs_ets_erwerbstaetige_aufenthaltsstatus` (BFS, Erwerbstätigenstatistik), Blatt «Jahreswerte»: Jahresmittel der
  Grenzgänger im Startjahr.

**Verworfene Alternativen:**

- Die Eingaben der Rückrechnung unverändert lassen: Erwerbsquoten, Grenzgänger und Lebenserwartung kämen aus der Zeit
  nach dem Startjahr.
- Die Bevölkerung aus Modul A ab dem Bestand des Startjahres: Das BSV rechnete mit den Szenarien des BFS; der Vergleich
  mischte zwei Bevölkerungsmodelle.

**Wirkung:** Die Szenarien erwarteten für 2025 mehr Personen ab 65 Jahren, als es gab: der Jahrgang 2015 5,0 Prozent,
der Jahrgang 2020 1,5 Prozent. Die Bevölkerung trägt 2025 beim Start 2015 +4,66 und beim Start 2017 +3,68 Prozentpunkte
zum Fehler der Ausgaben bei, mehr als jede andere Gruppe (Zerlegung im Kapitel «Validierung»; gerechnet von
`uv run ahv build-docs`).

Bei den Beiträgen zählen auch die festen Grenzgänger. Gemessen stiegen sie von 300’000 (2015) auf 405’000 (2025). Mit den
eingetretenen Löhnen und Preisen lagen die Beiträge 2025 beim Start 2015 3,9 und beim Start 2019 4,5 Prozent zu tief, mit den gemessenen
Grenzgängern wären es 2,0 und 3,2. Im Mittel der fünf Startjahre sind es 0,38 statt 0,57 Prozent zu wenig pro Jahr, rund ein Drittel des
Fehlers. Der Basisfall lässt die Grenzgänger nach dem Szenario des BFS wachsen und kann diesen Fehler so nicht wiederholen (eigene
Nebenrechnung, nicht als Skript im Repo).

**Im Modell:** `validation/vergangenheit_tabellen.yaml` (Bestand und Erwerbsquoten der Jahrgänge);
`life_expectancy_at_birth_men` und `life_expectancy_at_birth_women` in `parameters/scenarios/vergangenheit_*.yaml`.
Code `src/ahv_model/hindcast.py`, Funktionen `hindcast_inputs` und `hindcast_tables`.

**Regler:** nein.

**Geprüft:** `tests/test_hindcast.py` (`test_inputs_of_the_time_replace_what_the_back_calculation_knows_later`,
`test_hindcast_tables_cover_the_years_of_the_runs`, `test_population_with_single_ages_beyond_the_open_class_is_summed`).

**Festgelegt von:** der KI (Claude).

<a id="v-3-5"></a>

## V-3.5 Minimalrente nach den bekannten Verordnungen

**Frage:** Welche Minimalrente gilt in der Prognose mit dem damaligen Wissen?

**Entscheid:** Es gelten alle Verordnungen zur Rentenanpassung, die bis Ende des Startjahres beschlossen waren, auch
für das Folgejahr, und danach passt die Regel des Modells mit Lohn und Teuerung des Laufs an.

1. Daraus folgen diese Minimalrenten:
   - Start 2015: 1’175 Franken bis 2016
   - Start 2017: 1’175 Franken bis 2018
   - Start 2019: 1’185 Franken bis 2020
   - Start 2021: 1’195 Franken bis 2022
   - Start 2023: 1’225 Franken bis 2024

**Begründung:** Der Bundesrat beschliesst die Anpassung im Herbst für das nächste Jahr (Art. 33ter AHVG). Eine Fassung
des BSV, die im Folgejahr erscheint, kennt diese Verordnung; ein Lauf mit dem Stichtag dieser Fassung darf sie darum
auch kennen ([Entscheid V-3.2 (Stichtag des Wissens)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-2)). Mit der
Minimalrente gelten auch Rentenindex und Indexstände der Verordnung. Danach muss das Modell selbst prognostizieren: Die
Regel des Basisfalls passt mit Lohn und Teuerung des Laufs an
([Entscheid C-4.1 (Zeitpunkt und Auslöser der Anpassung)](C-4-rentenanpassung.md#c-4-1)). So misst die Prüfung auch,
wie gut diese Regel die späteren Verordnungen trifft.

**Quellen:**

- `rentenanpassung_2015` (Verordnung 15), Art. 3 Abs. 1: Mindestbetrag 1’175 Franken; Art. 4: Rentenindex und
  Indexstände.
- `rentenanpassung_2019` (Verordnung 19), Art. 3 Abs. 1: 1’185 Franken; Art. 4.
- `rentenanpassung_2021` (Verordnung 21), Art. 3 Abs. 1: 1’195 Franken; Art. 4.
- `rentenanpassung_2023` (Verordnung 23), Art. 3 Abs. 1: 1’225 Franken; Art. 4.
- `ahvg_2026` (AHVG), Art. 33ter: Anpassung der Renten.

**Verworfene Alternativen:**

- Nur die Verordnung, die im Startjahr gilt: übersähe die Anpassung des Folgejahres, die die Fassung des BSV kannte.
- Die Minimalrenten aller späteren Verordnungen: Wissen von später; sie sind die Ist-Eingabe der Zerlegung.

**Wirkung:** In der Zerlegung zeigt die eigene Zeile «Minimalrente», wie die Regel gegenüber den späteren Verordnungen
wirkt: 2025 +0,40 Prozentpunkte beim Start 2015, −0,40 beim Start 2017, −2,40 beim Start 2019, −0,40 beim Start 2021 und
−1,19 beim Start 2023. Beim Horizont 5 trägt sie im Mittel +0,42 Prozentpunkte zum Fehler bei (Kapitel «Validierung»;
gerechnet von `uv run ahv build-docs`).

**Im Modell:** `minimum_pension`, `pension_index`, `pension_index_price_component`, `pension_index_wage_component`,
`pension_index_price_level` und `pension_index_wage_level` in `parameters/scenarios/vergangenheit_*.yaml`. Code
`src/ahv_model/hindcast.py` (Gruppe `minimum_pension`).

**Regler:** nein.

**Geprüft:** `tests/test_hindcast.py` (`test_minimum_pension_stays_on_the_ordinance_of_the_start_year`);
`tests/test_pension_index_levels.py` (`test_every_file_of_the_past_brings_the_levels_of_its_ordinance`).

**Festgelegt von:** der KI (Claude). Die Beträge stehen in den Verordnungen.

<a id="v-3-6"></a>

## V-3.6 Aus Verordnungen abgeleitete Regeln

**Frage:** Bringen die Verzögerung des Rentenindexes und die Rundung der Minimalrente Wissen von später in die Prognose
mit dem damaligen Wissen?

**Entscheid:** Nein, der Bundesrat passte schon vor den Startjahren so an, und weil das Modell beide Regeln aus den
Verordnungen 2025 und 2027 ableitet, zeigt eine Nebenrechnung, wie die Urteile zu den Schwellen darauf reagieren.

**Begründung:** Die Regel der Minimalrente nimmt die Indexstände des Vorjahres
([Entscheid C-4.4 (Verzögerung des Rentenindexes)](C-4-rentenanpassung.md#c-4-4)) und rundet auf 5 Franken
([Entscheid C-4.5 (Rundung der Minimalrente)](C-4-rentenanpassung.md#c-4-5)). Beides galt schon vor 2015: Die
Verordnungen nennen die Indexstände des Vorjahres, und die Minimalrenten 2001–2015 liegen alle auf Schritten von 5
Franken. Es ist also kein Wissen, das erst nach den Startjahren entstand. Abgeleitet hat das Modell beide Regeln aber aus
den Verordnungen 2025 und 2027. Weil die Urteile empfindlich darauf reagieren, rechnet eine Nebenrechnung sie mit
anderen Werten nach und der Bericht nennt das Ergebnis. Die Urteile selbst fällt der Lauf nach Plan, mit Verzögerung und
Rundung wie im Basisfall ([Entscheid V-3.12 (Urteile zu den Schwellen b1 bis b3)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12)).

**Quellen:**

- `rentenanpassung_2025` und `rentenanpassung_2027` (Verordnungen 25 und 27), Art. 4: Indexstände des Vorjahres.
- `rentenanpassung_2015`, `rentenanpassung_2019`, `rentenanpassung_2021` und `rentenanpassung_2023`, je Art. 4 Bst. a
  und b: Landesindex und Nominallohnindex des Vorjahres.
- `bsv_svs_2026_ahv_renten_entwicklung` (BSV, Entwicklung der AHV-Renten), Blatt «AHV_AVS_5.1», Zeile 4: Minimalrenten
  2001–2026 (Datei `validation/reference/ahv_minimalrente_2001_2026.csv`).

**Verworfene Alternativen:**

- Die Läufe ohne Verzögerung oder mit Rundung auf 1 Franken rechnen: widerspräche der Praxis vor den Startjahren; die
  Werte stehen nur als Nebenrechnung.

**Wirkung:** Ohne Verzögerung lägen 10 statt 7 Fehler ausserhalb der Schwelle b1 (grösster +9,75 Prozent), mit zwei
Jahren Verzögerung 6, mit Rundung auf 1 Franken 7. Das Urteil zu b1 bleibt in allen Fällen «verfehlt». b3 wäre ohne
Verzögerung bei zwei Horizonten verfehlt, mit zwei Jahren Verzögerung bei keinem und mit Rundung auf 1 Franken bei
einem, dem Horizont 10; das Urteil zu b3 ist gegen diese Regel nicht robust (Skript
`scripts/vergangenheit_nebenrechnungen.py`, Ergebnisse in `validation/vergangenheit_nebenrechnungen.yaml`; Kapitel
«Validierung», Abschnitt «Ergebnisse zur Mechanik»).

**Im Modell:** Parameter `pension_index_lag_years` und `minimum_pension_rounding`; Nebenrechnung
`scripts/vergangenheit_nebenrechnungen.py`.

**Regler:** nein in der Prüfung an der Vergangenheit, dort gilt der Wert des Basisfalls. Im Modell haben die Parameter
Regler (`pension_index_lag_years` 0 bis 2 Jahre, `minimum_pension_rounding` 0,05 bis 10 Franken).

**Geprüft:** `tests/test_hindcast_report.py` (`test_side_calculations_are_current`,
`test_statements_on_the_side_calculations_hold`).

**Festgelegt von:** der KI (Claude).

<a id="v-3-7"></a>

## V-3.7 Trends nur mit Daten bis zum Startjahr

**Frage:** Mit welchen Daten werden die Trends der Neurenten und der Renten im Ausland in der Prognose mit dem damaligen
Wissen geschätzt?

**Entscheid:** Nach derselben Regel wie im Basisfall, aber nur mit Daten bis zum Startjahr, und die Trends des
Basisfalls laufen als Variante.

1. Neurente: mittlere Veränderung der letzten fünf Jahre bis zum Startjahr (bei den Männern höchstens bis 2024); Renten im Ausland: Ausgleichsgerade der
   elf Jahre bis zum Startjahr ([Entscheid C-3.6 (Wie Trends gerechnet werden)](C-3-hoehe-der-altersrenten.md#c-3-6)).
2. Fehlen Daten vor dem Startjahr, gälte der Trend des Basisfalls, mit Eintrag in der Liste «Wissen von 2026»; die
   Daten reichen bis 2001, kein Trend fällt zurück.

**Begründung:** Die Trends des Basisfalls sind mit Daten bis 2025 geschätzt. Im Lauf ab 2015 brächten sie Wissen von
zehn späteren Jahren in die Prognose. Geschätzte Trends sind die Eingabe, die am leichtesten Wissen von später
mitbringt. Die Regel selbst (Fenster und lineare Fortschreibung) ist zwar ebenfalls mit dem Wissen von 2026 gewählt;
das steht unter den Grenzen. Die Variante mit den Trends des Basisfalls zeigt, wie viel das spätere Wissen ausmacht.

**Quellen:**

- `bfs_ahv_renten_alter` (BFS, AHV-Renten nach Alter) und `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS,
  AHV-Renten nach Wohnsitz und Staatsangehörigkeit): Würfel der AHV-Statistik ab 2001.
- `bsv_svs_2026_ahv_renten_entwicklung` (BSV, Entwicklung der AHV-Renten), Blatt «AHV_AVS_5.1»: Minimalrenten.

**Verworfene Alternativen:**

- Die Trends des Basisfalls im Hauptlauf: beruhen auf Daten bis 2025.

**Wirkung:** Gemessen nur bis 2015 erhöhen die Trends den Fehler der Ausgaben 2025 beim Start 2015 um 1,28
Prozentpunkte; beim Horizont 5 tragen sie im Mittel +0,46 Prozentpunkte bei. Mit den Trends des Basisfalls läge der
mittlere Fehler beim Horizont 5 bei 3,02 statt 3,49 Prozent, b3 hielte mit mehr Platz; b1 bliebe verfehlt, mit 6 statt 7
Fehlern ausserhalb (Kapitel «Validierung», Abschnitt «Schwellen und Ergebnis»; gerechnet von `uv run ahv build-docs`).

**Im Modell:** Parameter `new_pension_trend_men`, `new_pension_trend_women`, `abroad_pension_ratio_trend_men`,
`abroad_pension_ratio_trend_women`, `abroad_pension_count_ratio_trend_men` und `abroad_pension_count_ratio_trend_women`,
je Lauf gesetzt. Code `src/ahv_model/hindcast.py`, Funktion `trends_until`; Plan `validation/vergangenheit.yaml`,
Eingabe `estimated_trends` und Liste `knowledge_of_2026`.

**Regler:** nein.

**Geprüft:** `tests/test_hindcast.py` (`test_trends_by_the_rule_of_the_base_case_reproduce_the_base_case`,
`test_every_start_year_has_all_six_trends_from_its_own_data`, `test_trends_use_no_value_after_the_start_year`,
`test_trends_without_data_are_an_error`, `test_inputs_of_the_time_take_the_trends_up_to_the_start_year`).

**Festgelegt von:** der KI (Claude).

<a id="v-3-8"></a>

## V-3.8 Mehrwertsteuer in der Prognose

**Frage:** Wie wächst die Mehrwertsteuer in der Prognose mit dem damaligen Wissen?

**Entscheid:** Ab dem Jahr nach dem Startjahr wächst der Ertrag eines Prozentpunktes mit den AHV-pflichtigen Einkommen
des Laufs, nach derselben Regel wie im Basisfall nach 2040 und ohne Wissen von später.

**Begründung:** Die Rückrechnung lässt die Mehrwertsteuer mit dem nominalen BIP wachsen
([Entscheid D-1.2 (Mehrwertsteuer bis 2040)](D-1-einnahmen.md#d-1-2)); das BIP der Jahre nach dem Startjahr war damals
aber nicht bekannt. Aus den Fassungen des BSV übernimmt das Repo nur Lohnindex, Teuerung, Strukturwandel und die
verglichenen Werte, kein Wachstum der Mehrwertsteuer. Die Regel des Modells für die Zeit ohne amtliche Annahme
([Entscheid D-1.5 (Mehrwertsteuer nach 2040)](D-1-einnahmen.md#d-1-5)) braucht nur die Einkommen des Laufs, die aus den
Annahmen der Fassung folgen. Sie bringt kein späteres Wissen in den Lauf, und sie wird so selbst an der Vergangenheit
geprüft.

**Quellen:** keine amtliche Quelle für das Wachstum der Mehrwertsteuer in den Fassungen im Repo; Grundlage ist die
Regel von [Entscheid D-1.5 (Mehrwertsteuer nach 2040)](D-1-einnahmen.md#d-1-5).

**Verworfene Alternativen:**

- Mit dem nominalen BIP wie in der Rückrechnung: Das BIP nach dem Startjahr war damals nicht bekannt.

**Wirkung:** Die Wirkung steckt in der Gruppe «Löhne» der Zerlegung (Lohnindex, Strukturfaktor und Treiber der
Mehrwertsteuer) und wird nicht einzeln ausgewiesen
([Entscheid V-3.13 (Zerlegung des Fehlers)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-13)).

**Im Modell:** Parameter `vat_income_link_year`, im Lauf auf das Jahr nach dem Startjahr gesetzt; Plan
`validation/vergangenheit.yaml`, Eingabe `vat`. Code `src/ahv_model/hindcast.py`, Funktion `hindcast_inputs`.

**Regler:** nein.

**Geprüft:** `tests/test_hindcast.py` (`test_inputs_of_the_time_replace_what_the_back_calculation_knows_later`).

**Festgelegt von:** der KI (Claude).

<a id="v-3-9"></a>

## V-3.9 Strukturfaktor der Fassung

**Frage:** Welcher Strukturfaktor gilt in der Prognose mit dem damaligen Wissen?

**Entscheid:** Es gilt der «Strukturwandel» der Fassung des Bundesamts für Sozialversicherungen, für Männer und Frauen
derselbe Wert, und wo die Fassung keinen nennt (2020 und 2022), gelten 0,3 Prozent wie in allen Fassungen, die einen
nennen.

1. Für die Fassung vom 22.5.2024 gilt der Strukturfaktor von 0,3 Prozent, den die Fassung vom 16.9.2024 ausweist; das
   ist eine ausgewiesene Ausnahme vom Stichtag.

**Begründung:** Der Strukturfaktor gehört zu den Lohnannahmen des BSV
([Entscheid B-1.2 (Strukturfaktor je Geschlecht bis 2040)](B-1-loehne.md#b-1-2)). Mit dem Wert der Fassung rechnet das
Modell mit demselben Wissen wie das BSV. Die Fassungen 2016 und 2018 nennen 0,3 Prozent in allen Jahren, für beide
Geschlechter gleich. Die Fassungen 2020 und 2022 nennen keinen; 0,3 Prozent ist der einzige Wert, den eine Fassung
bis dahin veröffentlicht hat. Die Fassung vom 22.5.2024 nennt ebenfalls keinen; der nächste veröffentlichte Wert ist
der der Fassung vom 16.9.2024. Er liegt nach dem Stichtag und steht darum als Ausnahme offen da
([Entscheid V-3.2 (Stichtag des Wissens)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-2)).

**Quellen:**

- `bsv_fp_2016` (BSV, Finanzperspektiven 2016), Blatt «AHV_gO», Zellen M37 bis R37 (Strukturwandel).
- `bsv_fp_2018` (BSV, Finanzperspektiven 2018), Blatt «AHV_gO_d», Zellen M35 bis R35 (Strukturwandel).
- `bsv_fp_2024_korrektur` (BSV, Tabellen Finanzperspektiven vom 16.9.2024), PDF-Seite 2 (gedruckt 1/6), Exogene
  Indikatoren, Hinweis 2: Strukturfaktor 0,3 Prozent.

**Verworfene Alternativen:**

- Die Strukturfaktoren des Basisfalls oder der Rückrechnung (Männer 0,3, Frauen 0,6 Prozent): stammen aus den
  Finanzperspektiven 2026, also Wissen von später.
- Kein Strukturfaktor, wo die Fassung keinen nennt: widerspräche allen Fassungen, die einen Wert veröffentlichen.

**Wirkung:** In Worten: Die Urteile bleiben gleich. Mit beiden verworfenen Alternativen in den Läufen ab 2019 und
2021 (kein Strukturfaktor, Strukturfaktoren des Basisfalls) liegen bei b1 wie im Lauf nach Plan 7 von 22 Fehlern
ausserhalb, b2 bleibt erfüllt, b3 bleibt beim Horizont 5 knapp erfüllt; der Strukturfaktor wirkt über die Einnahmen
(Skript `scripts/vergangenheit_nebenrechnungen.py`, Ergebnisse in `validation/vergangenheit_nebenrechnungen.yaml`;
Kapitel «Unklarheiten und Streitpunkte»). Die Wirkung im Lauf steckt in der Gruppe «Löhne» der Zerlegung
([Entscheid V-3.13 (Zerlegung des Fehlers)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-13)).

**Im Modell:** `structural_factor_men` und `structural_factor_women` in `parameters/scenarios/vergangenheit_*.yaml`; in
`vergangenheit_2019.yaml` und `vergangenheit_2021.yaml` als Annahme mit `set_by`.

**Regler:** nein.

**Geprüft:** `tests/test_hindcast.py` (`test_inputs_of_the_time_replace_what_the_back_calculation_knows_later`);
`tests/test_hindcast_report.py` (`test_statements_on_the_side_calculations_hold`: Urteile mit den Alternativen);
`uv run ahv check` prüft Quellen und Herkunft der Abweichungen.

**Festgelegt von:** der KI (Claude).

<a id="v-3-10"></a>

## V-3.10 Rendite und Fonds in der Prognose

**Frage:** Welche Rendite gilt in der Prognose mit dem damaligen Wissen, und wie wird der Fehler des Fonds beurteilt?

**Entscheid:** Die reale Rendite von 2 Prozent gilt als ausgewiesenes Wissen von 2026, und für Rendite und Fonds gilt
keine Schwelle.

1. Der Fehler des Fonds wird buchhalterisch in Umlageergebnis, Anlageergebnis und Brüche der Rechnungslegung zerlegt.

**Begründung:** Keine Fassung des BSV weist eine Rendite aus. Die 2 Prozent sind die Annahme des BSV von 2026
([Entscheid D-2.3 (Anlageergebnis)](D-2-fonds-und-anlageergebnis.md#d-2-3)) und stehen darum in der Liste «Wissen von
2026». Der Fonds eines Jahres sammelt die Fehler aller Jahre davor und dazu die Schwankungen der Märkte, die das Modell
nicht abbildet. Eine Schwelle für den Fonds urteilte darum über das Glück an den Märkten, nicht über das Modell. Die
buchhalterische Zerlegung zeigt, welcher Teil des Fehlers aus dem Umlageergebnis kommt, welcher aus dem Anlageergebnis
und welcher aus dem Wechsel der Rechnungslegung.

**Quellen:**

- `bsv_fp_2026_lesehilfe` (BSV, Lesehilfe AHV-Tabelle), S. 4, Kommentar 11: reale Rendite 2 Prozent.

**Verworfene Alternativen:**

- Die Rendite je Fassung aus Fonds, Umlageergebnis und Teuerung ableiten: ein zurückgerechneter Wert, keine
  veröffentlichte Annahme; er steht als Nebenrechnung.
- Eine Schwelle für den Fonds: beurteilte Schwankungen der Märkte.

**Wirkung:** Aus den Fassungen abgeleitet, lägen die Renditen zwischen 1,76 und 2,50 Prozent, für die Fassung 2016 bei
2,08 Prozent. Mit diesen Sätzen statt 2 Prozent änderte sich der Fehler des Fonds 2025 um höchstens 2,09 Prozentpunkte
der Ausgaben (Skript `scripts/vergangenheit_nebenrechnungen.py`; Kapitel «Validierung», Abschnitt «Grenzen»).

**Im Modell:** Parameter `fund_real_return` (2 Prozent); Plan `validation/vergangenheit.yaml`, Eingabe `fund_return`
und `decomposition.fund_split`. Code `src/ahv_model/hindcast.py`, Funktionen `fund_split` und `accounting_breaks`.

**Regler:** nein.

**Geprüft:** `tests/test_hindcast.py` (`test_fund_split_adds_up`,
`test_accounting_breaks_lie_only_in_the_year_the_new_accounting_restates`); `tests/test_hindcast_report.py`
(`test_statements_on_the_side_calculations_hold`).

**Festgelegt von:** der KI (Claude).

<a id="v-3-11"></a>

## V-3.11 Lesart der Schwellen

**Frage:** Wie werden die Schwellen b1 bis b3 der Prüfung an der Vergangenheit gelesen?

**Entscheid:** b1 und b2 gelten für jeden einzelnen Fehler mit Horizont 1 bis 5 (b1 auch für Horizont 10) und b3 je
Horizont als Mittel der Beträge über die Startjahre, geurteilt wird in Preisen des Jahrgangs, und die Horizonte 6 bis 9
werden nur ausgewiesen.

1. b1, Ausgaben im Rechtsstand (ii): bis Horizont 5 höchstens ±2 Prozent, bei Horizont 10 höchstens ±4 Prozent.
2. b2, Einnahmen ohne Kapitalertrag im Rechtsstand (ii): bis Horizont 5 höchstens ±3 Prozent; die Jahre 2020–2022
   stehen zusätzlich getrennt.
3. b3, Ausgaben im Rechtsstand (i): mittlerer Betrag des Fehlers je Horizont (1, 3, 5, 10) höchstens 1 Prozentpunkt
   über dem des BSV mit denselben Startjahren.
4. Laufende Preise stehen zur Information daneben.

**Begründung:** «Bis Horizont 5» liesse sich als Mittel lesen. Jeder einzelne Fehler ist die strengere und einfachere
Lesart; ein Mittel hinge an der Zahl der Läufe. Den Horizont 10 hat nur ein Fehler (Start 2015, Jahr 2025). b3 fragt,
ob das Modell systematisch schlechter ist als das BSV; darum vergleicht es das Mittel über die Startjahre, die den
Horizont erreichen und eine Fassung mit Ausgaben haben. Geurteilt wird in Preisen des Jahrgangs, der Preisbasis der
Fassung: So veröffentlicht das BSV, und die Fassungen 2016, 2018 und vom 22.5.2024 gibt es nur so
([Entscheid Q-3.1 (Referenzwerte und Preisbasis)](Q-3-referenzwerte.md#q-3-1)). Das Modell teilt durch seinen eigenen
Preisindex, das Ist wird mit dem Landesindex der Konsumentenpreise umgerechnet. Für die Horizonte 6 bis 9 legt der Plan
keine Schwelle fest; sie werden gezeigt, beurteilt werden sie nicht.

**Quellen:** keine amtliche Quelle; Grundlage ist der Prüfplan `validation/vergangenheit.yaml` (Abschnitte
`thresholds` und `threshold_notes`). Für die Umrechnung des Ist: `bfs_lik_indexierungstabellen` (BFS, Landesindex der
Konsumentenpreise), Blatt «Index_y», Jahresdurchschnitte.

**Verworfene Alternativen:**

- Das Mittel der Fehler bis Horizont 5 statt jedes einzelnen: milder, und es hinge an der Zahl der Läufe.
- Das Urteil zu laufenden Preisen: rechnete die Teuerung 2022 und 2023, die weder das Modell noch das BSV annahmen, in
  den Fehler; drei Fassungen gibt es zudem nur in Preisen des Jahrgangs.

**Wirkung:** Zu laufenden Preisen, nur zur Information, lägen bei b1 4 von 22 und bei b2 4 von 21 Fehlern ausserhalb
(grösster −6,29 Prozent, Start 2019, Jahr 2024). b3 hielte auch dort, beim Horizont 5 knapp (2,78 gegen 2,81 Prozent). Bei den
Horizonten 6 bis 9 liegt der grösste Fehler der Ausgaben bei +10,14 Prozent (Start 2015, Jahr 2024), ohne Schwelle (Kapitel «Validierung»;
gerechnet von `uv run ahv build-docs`).

**Im Modell:** `validation/vergangenheit.yaml`, Abschnitt `test_b.thresholds`. Code `src/ahv_model/hindcast.py`,
Funktionen `errors`, `check_threshold` und `error_statistics`.

**Regler:** nein.

**Geprüft:** `tests/test_hindcast.py` (`test_every_error_counts_each_error_against_the_limit_of_its_horizon`,
`test_mean_absolute_by_horizon_compares_only_start_years_with_both`,
`test_error_statistics_count_the_start_years_of_each_horizon`).

**Festgelegt von:** der KI (Claude).

<a id="v-3-12"></a>

## V-3.12 Urteile zu den Schwellen b1 bis b3

**Frage:** Welcher Lauf entscheidet über das Urteil zu einer Schwelle der Prüfung an der Vergangenheit?

**Entscheid:** Das Urteil fällt der Lauf nach dem vorab festgelegten Plan, und Läufe mit anderen Eingaben oder anderer
Mechanik stehen daneben und ändern kein Urteil.

1. Im Lauf des Plans misst die Regel der Minimalrente Lohn und Preise ab dem Stand des Startjahres; der Lauf mit der
   Regel des Basisfalls, die ab den festen Ständen des Rechts für 100 Punkte misst
   ([Entscheid C-4.3 (Stand des Mischindexes seit der letzten Verordnung)](C-4-rentenanpassung.md#c-4-3)), steht daneben.
2. Ein Test hält die Kennzahlen des Laufs nach Plan fest, damit eine Änderung der Mechanik kein Urteil still ändert.
3. Ändert sich das Modell, urteilt derselbe Plan mit dem geänderten Modell neu. Das frühere Urteil steht daneben.
4. Urteile: b1 verfehlt, b2 erfüllt, b3 beim Horizont 5 knapp erfüllt. Bis Version 1.0 war b3 dort verfehlt.

**Begründung:** Eine Schwelle hat nur Wert, wenn das Urteil nicht von Entscheiden abhängt, die nach dem Blick auf das
Ergebnis fallen ([Entscheid V-1.1 (Prüfschwellen vorab festgelegt)](V-1-grundsaetze.md#v-1-1)). Zeigt eine Prüfung einen
Fehler der Mechanik, wird er durch einen eigenen Entscheid behoben
([Entscheid V-1.3 (Die Vergangenheit prüft, sie eicht nicht)](V-1-grundsaetze.md#v-1-3)), und der Lauf mit der
behobenen Mechanik wird gezeigt. Das Urteil bleibt aber beim Lauf, wie der Plan ihn festlegt. Sonst könnte man jede
Regel so lange ändern, bis eine Schwelle hält.

*b3 hat das Urteil gewechselt.* In Version 1.0 lag der mittlere Fehler beim Horizont 5 bei 3,67 Prozent, über der Grenze von 3,55.
Die Korrekturen der Schlussprüfung vom Dezember 2026 senken ihn auf 3,49 Prozent. Sie kamen, nachdem das erste Urteil bekannt war.
Keine ist an diesem Test gewählt: Sie folgen aus Gesetz, Betriebsrechnung und Statistik, und jede hat ihren eigenen Entscheid. Trotzdem
ist das neue Urteil schwach, denn der Abstand zur Grenze ist kleiner als die Wirkung einzelner Regeln.

Die Läufe daneben zeigen, wie robust ein Urteil ist. b1 ist in jeder Variante verfehlt: nach Plan 7, mit der Regel der
Minimalrente des Basisfalls 5, mit den Trends des Basisfalls 6 und ohne Kalibrierungsfaktoren 6 von 22 Fehlern
ausserhalb. b3 hängt an Regeln: Mit den Trends und mit der Regel der Minimalrente des Basisfalls hält es ebenfalls, ohne
Verzögerung des Rentenindexes oder mit Rundung auf 1 Franken nicht
([Entscheid V-3.6 (Aus Verordnungen abgeleitete Regeln)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-6)). Das steht
offen im Bericht; das Urteil ändert es nicht.

Eine Grenze bleibt: Die Geschichte des öffentlichen Repos zeigt den geprüften Endstand
([Entscheid G-1.5 (Inhalt und Geschichte des öffentlichen Repos)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-5));
aus ihr lässt sich nicht belegen, dass der Plan vor dem Lauf feststand. Was im Repo liegt: der Plan `validation/vergangenheit.yaml` mit seinem Inhalt (Startjahre, Eingaben,
Reihenfolge der Zerlegung, Schwellen mit Wortlaut) und den Feldern `written` und `thresholds_set`, die das Datum seiner
Festlegung und der Festlegung der Schwellen nennen; der Kopf der Datei hält fest, dass Plan und Schwellen nach dem Lauf
nicht mehr geändert werden. Diese Angaben sind Aussagen, kein Beweis der Reihenfolge. Prüfbar ist, dass der Code den Plan
liest und der Test die Ergebnisse des Laufs nach Plan festhält.

**Quellen:** keine amtliche Quelle; Grundlage ist der Prüfplan `validation/vergangenheit.yaml`.

**Verworfene Alternativen:**

- Das Urteil dem Lauf mit der Regel des Basisfalls überlassen: fällte das Urteil nach einem Lauf, dessen Mechanik nicht
  die des Plans ist.
- Plan oder Schwellen nach einem Lauf anpassen: machte die Schwellen wertlos.
- Das Urteil mit den Trends des Basisfalls fällen (b3 klarer erfüllt): enthielte Wissen von später.
- Beim Urteil von Version 1.0 bleiben: beschriebe ein Modell, das es nicht mehr gibt. Der Bericht nennt darum beide.

**Wirkung:** Lauf nach Plan, in Preisen des Jahrgangs: b1 verfehlt, 7 von 22 Fehlern ausserhalb, grösster +6,80 Prozent
(Start 2015, Jahr 2025); b2 erfüllt, 0 von 21 ausserhalb, grösster −2,01 Prozent; b3 erfüllt, beim Horizont 5 knapp (Modell
3,49 Prozent, BSV 2,55 Prozent, Grenze 3,55 Prozent). Daneben, mit der Regel
der Minimalrente des Basisfalls: b1 5 von 22 ausserhalb (grösster +7,64 Prozent), b3 erfüllt, beim Horizont 10 knapp (7,77
gegen 7,90 Prozent); in Test c Ausgaben 2040 von 75’780 statt 74’784 Mio. Franken, c2 bleibt erfüllt (Kapitel
«Validierung», Abschnitte «Schwellen und Ergebnis» und «Ergebnisse zur Mechanik»; gerechnet von `uv run ahv build-docs`).

**Im Modell:** Code `src/ahv_model/hindcast.py`: Das Feld `index_from` des Testplans (`Plan`) wählt die Regel der
Minimalrente, `start_year` im Lauf nach Plan, `last_ordinance` im Lauf mit der Regel des Basisfalls; die Funktionen
`check_threshold`, `decomposition` und `run_test_c` rechnen beide Läufe. Kapitel «Validierung», Abschnitte «Schwellen und
Ergebnis» und «Ergebnisse zur Mechanik»; Kapitel «Unklarheiten und Streitpunkte», Abschnitt «Prüfung an der
Vergangenheit: Schwelle b1 verfehlt» ([Entscheid L-3.4 (Unklarheiten und Streitpunkte)](L-3-sensitivitaet-und-unsicherheit.md#l-3-4)).

**Regler:** nein.

**Geprüft:** `tests/test_hindcast_report.py` (`test_the_run_of_the_plan_gives_its_verdicts`: hält b1, b3 beim Horizont
5 und Test c für beide Läufe fest; `test_closest_error_inside_b1_is_named`); `tests/test_pension_index_levels.py`
(`test_rule_meets_the_ordinances`).

**Festgelegt von:** der KI (Claude).

<a id="v-3-13"></a>

## V-3.13 Zerlegung des Fehlers

**Frage:** Wie wird der Fehler einer Prognose mit dem damaligen Wissen erklärt?

**Entscheid:** Vom Lauf im Recht von damals aus ersetzt die Zerlegung nacheinander Gesetz, Bevölkerung, Teuerung und
Löhne durch die Eingaben der Rückrechnung, und der Rest hat eigene Zeilen für Minimalrente, Trends und den Fehler mit
allen Ist-Eingaben.

1. Die Bevölkerung umfasst Bestand, Erwerbsquoten, Grenzgänger und Lebenserwartung; die Löhne umfassen Lohnindex,
   Strukturfaktor und den Treiber der Mehrwertsteuer. Was die festen Grenzgänger bei den Beiträgen ausmachen, steht in
   [Entscheid V-3.4](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-4).
2. Jede Gruppe wird zur Kontrolle der Reihenfolge auch einzeln ersetzt.
3. Die Teile summieren sich zum Fehler des Laufs; Massstab ist das Ist, nicht das BSV.
4. Jeder Fehler hinter einer verfehlten Schwelle wird einzeln zerlegt. Hält b3 bei allen Horizonten, stehen dort die Fehler des
   Horizonts, der der Grenze am nächsten liegt.

**Begründung:** Wer nacheinander je eine Gruppe von Eingaben durch das Ist ersetzt, erhält Teile, die sich genau zum
Fehler addieren: Jeder Teil ist der Beitrag einer Eingabe von damals. Die Reihenfolge ändert die Teile; darum steht
daneben die Wirkung jeder Gruppe, wenn sie allein ersetzt wird. Der Plan legt die Reihenfolge fest: Gesetz, Bevölkerung,
Teuerung, Löhne. Das Gesetz steht vorn, weil es die grössten bekannten Brüche bringt. Was am Ende bleibt, ist der
Fehler der Rückrechnung mit allen Ist-Eingaben, also der Mechanik
([Entscheid V-2.5 (Rollierende Rückrechnung)](V-2-rueckrechnung-2015-bis-2025.md#v-2-5)). Gemessen wird gegen das Ist,
weil von den Fassungen des BSV im Repo nur Summen vorliegen; den Abstand zum BSV im Einzelnen zerlegt der Test nicht.

**Quellen:** keine amtliche Quelle; Grundlage ist der Prüfplan `validation/vergangenheit.yaml` (Abschnitt
`decomposition`). Die Eingaben und ihre Quellen stehen bei
[Entscheid V-3.4 (Bevölkerung und Erwerb mit dem damaligen Wissen)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-4)
und [Entscheid V-2.1 (Rückrechnung mit Ist-Eingaben)](V-2-rueckrechnung-2015-bis-2025.md#v-2-1).

**Verworfene Alternativen:**

- Gegen das BSV statt gegen das Ist zerlegen: Von den Fassungen liegen nur Summen vor.
- Nur jede Gruppe einzeln ersetzen: Die Teile addierten sich nicht zum Fehler.

**Wirkung:** Beim Start 2015 setzt sich der Fehler der Ausgaben 2025 im Recht von damals, dem Rechtsstand (i), von +6,93
Prozent so zusammen (Prozentpunkte): Gesetz +0,13, Bevölkerung +4,48, Teuerung −0,64, Löhne +1,21, Minimalrente +0,40,
Trends +1,28, Rückrechnung +0,07. Ohne den Teil «Gesetz», also im später beschlossenen Recht, dem Rechtsstand (ii),
bleiben +6,80 Prozent (Handrechnung: 6,93 − 0,13); das ist der grösste Fehler, an dem die Schwelle b1 gemessen wird
([Entscheid V-3.12 (Urteile zu den Schwellen b1 bis b3)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12)). Mit allen
Ist-Eingaben bleibt 2025 und über alle Jahre und Startjahre höchstens 0,68 Prozentpunkte Fehler der Ausgaben; die Mechanik
trifft die Ausgaben, wenn die Eingaben stimmen. Bei den Einnahmen bleiben bis 2,85 Prozentpunkte, der
Sprung des AHV-pflichtigen Einkommens 2021 (Kapitel «Validierung», Abschnitt «Zerlegung des Fehlers»; gerechnet von `uv
run ahv build-docs`).

**Im Modell:** Plan `validation/vergangenheit.yaml` (`decomposition.order`, `decomposition.rest_order`). Code
`src/ahv_model/hindcast.py`, Funktionen `decomposition` und `fund_split`.

**Regler:** nein.

**Geprüft:** `tests/test_hindcast.py` (`test_parts_of_the_decomposition_add_up_to_the_error_of_the_run`);
`tests/test_hindcast_report.py` (`test_cells_cover_every_missed_threshold`, `test_parts_of_a_cell_add_up_to_its_error`).

**Festgelegt von:** der KI (Claude).

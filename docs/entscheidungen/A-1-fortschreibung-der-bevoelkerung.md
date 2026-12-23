# A-1 Fortschreibung der Bevölkerung

Teil von [A Demografie](README.md#a-demografie). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Diese Entscheide legen fest, wie das Modell die ständige
Wohnbevölkerung Jahr für Jahr fortschreibt: Stichtag und Startbestand, Altersgrenze, Wanderung, Geburten und die
Lebenserwartung, die es ausweist. Sie folgen der Kohorten-Komponenten-Methode des BFS: Jeder Jahrgang wird Jahr für
Jahr um ein Jahr älter, und Geburten, Todesfälle, Ein- und Auswanderungen verändern ihn. Die Rechenregeln sind an den
Datenwürfeln der Szenarien 2025 nachgerechnet, den Datentabellen des BFS nach Alter, Geschlecht, Jahr und Szenario.
Was nach 2055 gilt, steht in
[A-3 Nach dem amtlichen Horizont](A-3-nach-dem-amtlichen-horizont.md).

<a id="a-1-1"></a>

## A-1.1 Stichtag, Alter und Startbestand

**Frage:** Zu welchem Stichtag zählt das Modell die Bevölkerung, wie zählt es das Alter, und mit welchem Bestand
beginnt die Projektion?

**Entscheid:** Stichtag ist der 31. Dezember, das Alter zählt in vollendeten Jahren, und die Projektion startet in
allen drei Szenarien mit dem beobachteten Bestand Ende 2025.

1. Das Basisjahr 2025 ist beobachtet; das erste gerechnete Jahr ist 2026.
2. Alle Ergebnisse rechnen mit dem beobachteten Bestand. Nur der Abgleich mit dem BFS startet mit dem Bestand des
   jeweiligen BFS-Szenarios ([Entscheid A-4.2 (Startbestand für den Abgleich mit dem BFS)](A-4-abgleich-mit-dem-bfs.md#a-4-2)).

**Begründung:** Das BFS zählt die ständige Wohnbevölkerung am 31. Dezember und das Alter in vollendeten Jahren, in
der Statistik des Bestands wie in seinen Szenarien. Seine Sterbe-, Geburten- und Auswanderungsziffern sind auf diesen
Stichtag bezogen: Eine Sterbewahrscheinlichkeit gilt für alle, die im Jahr ein bestimmtes Alter erreichen. Rechnet
das Modell mit demselben Stichtag, kann es diese Ziffern unverändert übernehmen und seine Ergebnisse Zelle für Zelle
mit den Würfeln des BFS vergleichen. Ein anderer Stichtag verlangte eine eigene Umrechnung jeder Ziffer, und jede
Umrechnung ist eine Fehlerquelle. Auch die AHV knüpft an das Jahr an, in dem ein Alter erreicht wird: Das
Referenzalter gilt je Jahrgang, und die Beitragspflicht Erwerbstätiger beginnt am 1. Januar nach dem Jahr, in dem
jemand 17 wird (Art. 3 Abs. 2 Bst. a AHVG; [Entscheid B-2.3 (Erstes beitragspflichtiges Alter)](B-2-erwerbstaetige.md#b-2-3)).

Ende 2025 ist der letzte Bestand mit definitiven Ergebnissen des BFS. Die Szenarien des BFS gehen dagegen vom
provisorischen Bestand am 1. Januar 2024 aus und schreiben ihn bis Ende 2025 selbst fort. Für die Ergebnisse ist der
beobachtete Bestand das beste Wissen über die Gegenwart. Er gilt in allen drei Szenarien gleich, weil sich die
Szenarien in ihren Annahmen über die Zukunft unterscheiden, nicht in der Vergangenheit; so stammt jeder Unterschied
zwischen Tief, Basis und Hoch aus den Annahmen.

**Quellen:**

- `bfs_staendige_wohnbevoelkerung_alter` (BFS, Ständige Wohnbevölkerung nach Geschlecht und Alter 1860–2025),
  Fundstelle: Jahr 2025, Geschlecht, Einzelalter bis zur Klasse «99 Jahre und mehr» (Tabelle `population_observed`).
- `bfs_szenarien_2025_publikation` (BFS, Szenarien zur Bevölkerungsentwicklung 2025–2055), Fundstelle: Anhang 1
  (Methode und verwendete Daten, Ausgangsbestand 1.1.2024).

**Verworfene Alternativen:**

- Jahresmittel als Stichtag: weicht vom Bestand und von den Ziffern des BFS ab; jede Ziffer müsste umgerechnet werden,
  und es entstünden kleine, systematische Fehler.
- Start der Ergebnisse mit dem Bestand eines BFS-Szenarios Ende 2025: Dieser Bestand ist vom provisorischen Stand
  Anfang 2024 aus gerechnet und liegt unter dem beobachteten; die Ergebnisse begännen bei einem bekannt falschen
  Niveau.
- Je Szenario ein anderer Startbestand: Unterschiede der Vergangenheit mischten sich in den Vergleich der Annahmen.

**Wirkung:** Der Lauf mit dem beobachteten Bestand liegt im Basisfall 2030 um 0,19 Prozent und 2040 um 0,27 Prozent
über der Bevölkerung des Referenzszenarios des BFS, bei den 20- bis 64-Jährigen 2030 um 0,47 Prozent (Kapitel
«Demografie», Abschnitt Abgleich mit dem BFS, Tabelle zum Lauf mit dem beobachteten Bestand, erzeugt von
`uv run ahv build-docs`). Die Abweichung der Ausgaben vom BSV liegt damit 2026 um 0,03 und 2040 um 0,19 Prozentpunkte
höher als mit dem Bestand des BFS (Kapitel «Leistungen», Abschnitt Abgleich mit dem BSV, Lauf mit dem beobachteten
Bestand, ebenfalls von `uv run ahv build-docs`).

**Im Modell:** Tabelle `population_observed`; Bezeichnungen und Stichtag im Kapitel «Demografie» (Abschnitt
«Bezeichnungen»); Funktionen `observed_population` und `start_population` in
`src/ahv_model/demography/inputs.py`, `project_population` in `src/ahv_model/demography/projection.py`; der Start
wird in `run` (`src/ahv_model/model.py`) gewählt.

**Regler:** nein; der Startbestand ist beobachtet und gilt in jedem Lauf.

**Geprüft:** `tests/test_demography_model.py`, Tests `test_start_population_is_the_observed_one_in_every_scenario` und
`test_start_population_for_the_comparison_is_that_of_the_scenario`; `uv run ahv check` prüft die Tabelle (jedes Jahr,
Geschlecht und Alter genau einmal, Werte im erlaubten Bereich).

**Festgelegt von:** der KI (Claude).

<a id="a-1-2"></a>

## A-1.2 Ohne Staatsangehörigkeit

**Frage:** Rechnet das Modell die Bevölkerung getrennt nach Staatsangehörigkeit, wie das Bundesamt für Statistik (BFS)?

**Entscheid:** Nein, das Modell rechnet mit den Ziffern «Total» des BFS über alle Staatsangehörigkeiten und fängt
deren Abhängigkeit von der Zusammensetzung mit Tabellen je Szenario und drei Stützjahren auf.

**Begründung:** Das BFS rechnet getrennt für Schweizerinnen und Schweizer, Staatsangehörige des EWR und übrige
Staaten, je mit eigenen Ziffern für Geburten, Sterblichkeit und Auswanderung und mit Einbürgerungen zwischen den
Gruppen. Für die AHV zählt die Staatsangehörigkeit nicht: Beiträge und Renten hängen an Wohnsitz, Erwerb und
Beitragsjahren. Eine Rechnung nach Staatsangehörigkeit verlangte zusätzlich Annahmen zu Einbürgerungen, die das BFS
nach 2055 nicht erläutert, und verdreifachte die Tabellen.

Der Preis ist bekannt und gemessen: Die Ziffern «Total» sind Mittel über Gruppen mit verschiedenen Ziffern. Wenn sich
die Zusammensetzung ändert, ändern sich auch die Ziffern «Total», je Szenario und Jahr anders. Mit den Tabellen des
Referenzszenarios allein verfehlt das Modell in den Szenarien «tief» und «hoch» die Prüfschwelle bei den 20- bis
64-Jährigen. Darum kommen Geburtenziffern, Einwanderungen und Auswanderungsziffern je Szenario und mit drei
Stützjahren ([Entscheid A-2.1 (Tabellen je Szenario mit drei Stützjahren)](A-2-altersprofile-und-steuerung.md#a-2-1)).
Damit hält das Modell alle Prüfschwellen gegen das BFS. Für Regler weit weg von den drei Szenarien ist der Fehler
grösser und nicht gemessen.

**Quellen:**

- `bfs_szenarien_2025_publikation` (BFS, Szenarien zur Bevölkerungsentwicklung 2025–2055), Fundstelle: Kapitel 2
  (Hypothesen je Staatsangehörigkeit) und Anhang 1.
- `bfs_szenarien_2025_anhang` (BFS, Anhang mit den Daten der Tabellen), Fundstelle: Blatt T5 (Bürgerrecht).
- `bfs_szenarien_2025_ziffern` (BFS, Ziffern und Indikatoren nach Szenario-Variante und Staatsangehörigkeit),
  Fundstelle: Kategorie «Staatsangehörigkeit - Total».

**Verworfene Alternativen:**

- Rechnung nach Staatsangehörigkeit wie das BFS: braucht eigene Annahmen zu Einbürgerungen nach 2055, die das BFS
  nicht erläutert, ohne Nutzen für die Finanzen der AHV.
- Ziffern «Total» nur aus dem Referenzszenario: verfehlt die Szenarien «tief» und «hoch» (siehe Wirkung).

**Wirkung:** Mit den Tabellen des Referenzszenarios allein läge die Bevölkerung von 20 bis 64 Jahren im Szenario
«tief» bis −0,69 Prozent und im Szenario «hoch» bis +0,53 Prozent neben dem BFS, ausserhalb der Prüfschwelle von
±0,5 Prozent (Lauf im Test `test_tables_of_the_reference_scenario_alone_miss_the_other_scenarios`,
`tests/test_demography_model.py`). Mit den Tabellen je Szenario bleibt die grösste Abweichung 2026 bis 2055 bei
0,20 Prozent (Personen ab 65 im Szenario «tief»; Kapitel «Demografie», Tabelle des Abgleichs mit dem BFS, erzeugt von
`uv run ahv build-docs`).

**Im Modell:** Tabellen `fertility_rates`, `immigration_by_age`, `emigration_rates` je Szenario; Kapitel
«Demografie», Abschnitt «Vereinfachungen»; Funktion `demography_inputs` in `src/ahv_model/demography/inputs.py`.

**Regler:** nein; eine Rechnung nach Staatsangehörigkeit ist eine Frage der Bauweise, kein Wert.

**Geprüft:** `tests/test_demography_model.py`, Tests `test_tables_of_the_reference_scenario_alone_miss_the_other_scenarios`
und `test_population_stays_within_the_tolerances_of_the_bfs_comparison`.

**Festgelegt von:** der KI (Claude).

<a id="a-1-3"></a>

## A-1.3 Altersgrenze der Rechnung: einzeln bis 109, offene Klasse 110+

**Frage:** Bis zu welchem Alter rechnet das Modell jedes Alter einzeln, und was geschieht mit den Ältesten?

**Entscheid:** Das Modell rechnet jedes Alter von 0 bis 109 einzeln und fasst alle ab 110 Jahren in einer offenen
Klasse 110+ zusammen.

1. Bestände und Einwanderungen des BFS für 110 bis 120 Jahre zählt das Modell zur Klasse 110+ zusammen; bei den
   Sterbewahrscheinlichkeiten und Auswanderungsziffern gilt der Wert des Alters 110 für die ganze Klasse.
2. Die Klasse behält ihre Mitglieder von Jahr zu Jahr und stirbt nach der Regel in
   [Entscheid A-2.4 (Sterblichkeit der offenen Klasse 110+)](A-2-altersprofile-und-steuerung.md#a-2-4).

**Begründung:** Das BFS führt in seinen Szenarien Einzelalter bis 120 Jahre. Über 110 Jahren sind diese Alter fast
leer, und die Sterbewahrscheinlichkeiten dort sind unruhig, weil sie auf sehr wenigen Personen beruhen. Einzeln
gerechnet brächten sie keine Information, nur Rauschen. Eine offene Klasse mit einer festen Regel für ihre
Sterblichkeit schliesst die Tafel sauber ab; die Lebenserwartung rechnet die Zeit in dieser Klasse als geometrische
Reihe (Kapitel «Demografie», @eq-restlebenserwartung).

Eine tiefere Grenze reichte nicht. Über 90 Jahren flacht im Modell der Rückgang der Sterblichkeit ab, und ab 105
Jahren gilt eine Untergrenze der Sterbewahrscheinlichkeit
([Entscheid A-3.7 (Sterblichkeit der Hochaltrigen)](A-3-nach-dem-amtlichen-horizont.md#a-3-7)). Beide Regeln wirken
Alter für Alter und brauchen die Einzelalter bis über 105 Jahre; der Regler des Plateaualters reicht bis 110. Zudem
wächst die Zahl der Hundertjährigen: 2130 sind im Referenzszenario 0,62 Prozent der Bevölkerung 100 Jahre oder älter,
im Szenario «hoch» 1,60 Prozent (Kapitel «Demografie», Tabelle der Ältesten, erzeugt von `uv run ahv build-docs`;
siehe [Entscheid A-3.7 (Sterblichkeit der Hochaltrigen)](A-3-nach-dem-amtlichen-horizont.md#a-3-7)). Eine offene
Klasse ab 100 trüge diese ganze Gruppe mit einer einzigen
Sterbewahrscheinlichkeit, und ihre Lebenserwartung hinge an der Annahme der geometrischen Reihe statt an den Tafeln
des BFS.

**Quellen:**

- `bfs_szenarien_2025_einzelalter` (BFS, Bevölkerung und Bewegungen nach Szenario-Variante und Einzelalter),
  Fundstelle: Alter 0 bis 120 Jahre (Tabellen `population_scenarios`, `population_oldest_ages`,
  `immigration_by_age`).
- `bfs_szenarien_2025_ziffern` (BFS, Ziffern und Indikatoren), Fundstelle: prospektive Sterbewahrscheinlichkeiten
  und Auswanderungsziffern nach Alter (der Würfel reicht bis 120 Jahre; Tabellen `mortality_rates` und
  `emigration_rates` mit den Altern 0 bis 110, der Wert mit 110 gilt für die Klasse 110+).

**Verworfene Alternativen:**

- Offene Klasse ab 100 Jahren: Die Regeln für die Hochaltrigen (Abflachen ab 90, Untergrenze ab 105) liessen sich
  nicht Alter für Alter anwenden, und eine wachsende Gruppe trüge eine einzige Sterbewahrscheinlichkeit.
- Offene Klasse ab 105 Jahren: Untergrenze und offene Klasse fielen zusammen, und der Regler des Plateaualters hätte
  oberhalb von 105 keinen Spielraum.
- Einzelalter bis 120 wie das BFS: Die Alter über 110 sind fast leer und ihre Ziffern unruhig; die Rechnung würde
  länger, ohne genauer zu werden.

**Wirkung:** Auf die Finanzen wirkt die Grenze kaum, weil die Klasse 110+ klein bleibt. Im Szenario «hoch» zählt sie
2130 2’173 Personen (Kapitel «Demografie», Abschnitt Sterblichkeit, erzeugt von `uv run ahv build-docs`). Eine
tiefere Grenze ist nicht als Lauf gerechnet.

**Im Modell:** Abschnitt `tables:` in `parameters/base.yaml` (Alter je Tabelle); Gleichungen @eq-jahresanfang und
@eq-restlebenserwartung im Kapitel «Demografie»; Funktionen `sum_oldest_ages` in
`src/ahv_model/demography/inputs.py` und `one_year_older` in `src/ahv_model/demography/projection.py`.

**Regler:** nein; die Grenze ist Teil der Bauweise.

**Geprüft:** `tests/test_demography_formulas.py`, Tests
`test_sum_oldest_ages_puts_all_ages_from_the_open_age_into_one_class`,
`test_one_year_older_shifts_every_age_and_merges_the_open_class` und `test_life_expectancy_in_the_open_class_alone`.

**Festgelegt von:** der KI (Claude).

<a id="a-1-4"></a>

## A-1.4 Aufteilung der Klasse «99 und mehr» im Startbestand

**Frage:** Der beobachtete Bestand nennt die Ältesten nur als eine Klasse «99 Jahre und mehr». Wie verteilt das
Modell sie auf die Alter 99 bis 110+?

**Entscheid:** Das Modell verteilt die Klasse «99 und mehr» jedes Geschlechts so wie das Referenzszenario des BFS am
selben Tag (Ende 2025), mit einer eigenen Tabelle, damit der Startbestand in allen Szenarien derselbe ist.

**Begründung:** Die Statistik des Bestands endet mit einer offenen Klasse ab 99 Jahren; das Modell rechnet einzeln bis
109 ([Entscheid A-1.3 (Altersgrenze der Rechnung: einzeln bis 109, offene Klasse 110+)](A-1-fortschreibung-der-bevoelkerung.md#a-1-3)).
Für den Schritt dazwischen braucht es eine Verteilung. Das Referenzszenario des BFS nennt für denselben Stichtag
Einzelalter bis 120 Jahre. Es kennt damit, was eine Sterbetafel nicht kennt: die Grösse der einzelnen Jahrgänge, die
von Geburtenzahlen und Wanderungen vor rund hundert Jahren abhängt. Die Formel ist
$P_s(a) = P_s(99{+}) \cdot P^{\text{BFS}}_s(a) / \sum_{a' \ge 99} P^{\text{BFS}}_s(a')$; die Summe der Klasse bleibt
genau die beobachtete.

Die Verteilung kommt aus einer eigenen Tabelle mit den Ältesten des Referenzszenarios. Die Tabelle des Bestands je
Szenario liefert in jedem Szenario dessen eigene Zahlen; mit ihr wäre der Startbestand der Ältesten je Szenario
anders, obwohl die Vergangenheit für alle gleich ist
([Entscheid A-1.1 (Stichtag, Alter und Startbestand)](A-1-fortschreibung-der-bevoelkerung.md#a-1-1)).

**Quellen:**

- `bfs_staendige_wohnbevoelkerung_alter` (BFS, Ständige Wohnbevölkerung nach Geschlecht und Alter), Fundstelle: Jahr
  2025, Klasse «99 Jahre und mehr» je Geschlecht.
- `bfs_szenarien_2025_einzelalter` (BFS, Bevölkerung nach Szenario-Variante und Einzelalter), Fundstelle:
  Referenzszenario, Bestand am 31.12.2025, Alter 99 bis 120 Jahre je Geschlecht (Tabelle `population_oldest_ages`).

**Verworfene Alternativen:**

- Aufteilung nach der Sterbetafel: käme ohne eigene Tabelle aus, kennt aber die Grösse der Jahrgänge nicht.
- Extrapolation aus den Altern 90 bis 98: eine eigene Annahme über die Form, obwohl das BFS die Verteilung für
  denselben Tag publiziert.
- Verteilung je Szenario aus der Tabelle des Bestands je Szenario: Der Startbestand wäre je Szenario verschieden.

**Wirkung:** Gering und nicht als eigener Lauf gerechnet: Die Summe der Klasse bleibt die beobachtete, nur ihre
Verteilung auf die Alter 99 bis 110+ folgt dem BFS. Sie wirkt über die Sterblichkeit dieser Alter auf die ersten
Jahre der Projektion.

**Im Modell:** Tabellen `population_observed` und `population_oldest_ages`; Abschnitt «Tabellen nach Alter» im
Kapitel «Demografie»; Funktionen `split_oldest_class` und `observed_population` in
`src/ahv_model/demography/inputs.py`.

**Regler:** nein; die Verteilung ist eine amtliche Zahl des BFS für den Starttag.

**Geprüft:** `tests/test_demography_model.py`, Tests `test_observed_population_of_the_base_case_splits_the_oldest_class`,
`test_start_population_is_the_observed_one_in_every_scenario` und
`test_observed_population_with_another_last_age_is_refused` (eine Tabelle mit anderer oberster Klasse bricht mit
einer Meldung ab); `tests/test_demography_formulas.py`, Test
`test_split_oldest_class_follows_the_key_separately_for_each_sex`.

**Festgelegt von:** der KI (Claude).

<a id="a-1-5"></a>

## A-1.5 Wanderung brutto statt netto

**Frage:** Rechnet das Modell mit der Nettowanderung oder mit Ein- und Auswanderungen getrennt?

**Entscheid:** Das Modell rechnet wie das BFS mit Einwanderungen mal Altersprofil und Auswanderungen nach
Auswanderungsziffer mal Bestand, und die Nettowanderung ist die Differenz der beiden.

1. Einwanderungen: $W^{+}_s(a, t) = N^{+}(t) \cdot \eta_s(a, t)$ mit einem Profil, das sich zu 1 summiert.
2. Auswanderungen: das Total $N^{-}(t)$, verteilt nach Auswanderungsziffer mal Bestand am 1. Januar. Beim Alter 0
   nimmt das Modell die Nulljährigen vom Ende des Vorjahres als Gewicht.
3. Einen eigenen Regler «Wanderungssaldo» gibt es nicht; wer den Saldo ändern will, ändert die Einwanderungen oder die
   Auswanderungen.

**Begründung:** Das BFS nennt als Eingaben seiner Szenarien die Zahl der Einwanderungen, die Auswanderungsziffern und
die Gesamtzahl der Auswanderungen. So gerechnet trifft das Modell die Szenarien genauer. Ein Netto-Profil hat positive
und negative Werte zugleich: Junge kommen, Ältere gehen. Ein solches Profil lässt sich nicht sauber skalieren, und es
sieht nicht, dass die Auswandernden aus dem Bestand kommen und mit ihm älter werden. Getrennt gerechnet bleibt jede
Grösse an ihrer Ursache: Einwanderungen als Zahl mit Profil, Auswanderungen als Anteil des Bestands.

Die Nettowanderung folgt daraus als $N(t) = N^{+}(t) - N^{-}(t)$. Ein eigener Regler für den Saldo ist nicht gebaut;
er verschöbe die Einwanderungen bei gleichen Auswanderungen, wie es die Bandbreite «Wanderung» der Sensitivität tut
([Entscheid L-3.1 (Bandbreiten der Sensitivität)](L-3-sensitivitaet-und-unsicherheit.md#l-3-1)).

Eine Folge ist sichtbar: Weil die Auswanderungen ein festes Total des BFS sind, das nach Ziffer mal Bestand
verteilt wird, wandern bei weniger Kindern rechnerisch mehr Erwachsene aus. Das folgt aus der Regel des BFS und ist
kein Fehler. Setzt jemand die Einwanderungen über Jahrzehnte weit unter die Auswanderungen, schrumpft die Bevölkerung,
bis die Obergrenze der Auswanderung greift
([Entscheid A-1.9 (Obergrenze der Auswanderung)](A-1-fortschreibung-der-bevoelkerung.md#a-1-9)).

**Quellen:**

- `bfs_szenarien_2025_publikation` (BFS, Szenarien zur Bevölkerungsentwicklung 2025–2055), Fundstelle: Anhang 1,
  S. 27–28 (Eingaben der Szenarien).
- `bfs_szenarien_2025_altersklassen` (BFS, Bevölkerung und Bewegungen nach Altersklasse), Fundstelle: Beobachtungseinheiten
  «Einwanderungen» und «Auswanderungen», Total, Jahre 2025 bis 2055 (Parameter `immigration`, `emigration`).
- `bfs_szenarien_2025_einzelalter` und `bfs_szenarien_2025_ziffern` (BFS), Fundstelle: Einwanderungen nach
  Einzelalter und Auswanderungsziffern (Tabellen `immigration_by_age`, `emigration_rates`).

**Verworfene Alternativen:**

- Nettowanderung mal Profil: Das Profil hat beide Vorzeichen, lässt sich nicht skalieren und trifft die Szenarien des
  BFS schlechter.
- Auswanderungen als feste Zahl je Alter: Sie folgten nicht dem Bestand, aus dem sie kommen.

**Wirkung:** Im Satz «Geburtenrate alternativ, Referenz» liegen 2040 die Bevölkerung von 20 bis 64 Jahren um
0,12 Prozent und die Beiträge um 0,11 Prozent unter der Referenz, obwohl die zusätzlich fehlenden Kinder dann noch
nicht arbeiten: Das feste Total der Auswanderungen trifft mehr Erwachsene (Kapitel «Unklarheiten und Streitpunkte»,
Abschnitt Demografie nach dem Horizont, erzeugt von `uv run ahv build-docs`).

**Im Modell:** Parameter `immigration`, `emigration`; Tabellen `immigration_by_age`, `emigration_rates`; Gleichungen
@eq-einwanderung und @eq-auswanderung im Kapitel «Demografie»; Funktion `emigrants_by_age` in
`src/ahv_model/demography/projection.py`.

**Regler:** ja, `immigration` (0 bis 300’000 Personen pro Jahr) und `emigration` (0 bis 250’000 Personen pro Jahr).
An den Rändern greift die Obergrenze der Auswanderung
([Entscheid A-1.9 (Obergrenze der Auswanderung)](A-1-fortschreibung-der-bevoelkerung.md#a-1-9)); vor Version 1.1 brach
der Lauf dort ab.

**Geprüft:** `tests/test_demography_formulas.py`, Tests `test_emigrants_are_spread_in_proportion_to_rate_times_population`
und `test_emigrants_ignore_the_rate_level_and_keep_only_proportions`; `tests/test_demography_model.py`, Test
`test_migration_totals_are_those_of_the_parameters`; `tests/test_longterm.py`, Test
`test_a_lower_birth_rate_lowers_the_adults_through_emigration_before_its_children_work`; `tests/test_benefits_model.py`,
Test `test_every_slider_end_gives_possible_results`.

**Festgelegt von:** der KI (Claude).

<a id="a-1-6"></a>

## A-1.6 Wanderung und Geburten im Lauf des Jahres

**Frage:** Wie lange zählen Zu- und Wegziehende und Neugeborene im Jahr ihres Ereignisses?

**Entscheid:** Zu- und Wegziehende zählen im Wanderungsjahr ein halbes Jahr, die Geburten rechnen mit dem Mittel der
Frauen am Anfang und am Ende des Jahres, und Neugeborene sterben im Geburtsjahr mit der Wahrscheinlichkeit des
Alters 0.

1. Todesfälle: $D_s(a, t) = q_s(a, t)\,\bigl(J_s(a, t) + \tfrac{1}{2}(W^{+}_s(a, t) - W^{-}_s(a, t))\bigr)$.
2. Geburten: zusammengefasste Geburtenziffer mal Profil der Geburtenziffern mal Mittel der Frauen am Jahresanfang
   und am Jahresende.
3. Die Neugeborenen sind der Jahresanfang des Alters 0; für sie gelten Todesfälle und Jahresende wie für jedes Alter.

**Begründung:** Wanderungen und Geburten verteilen sich über das ganze Jahr. Im Mittel ist eine Person, die im Lauf
des Jahres zuzieht, ein halbes Jahr da und ein halbes Jahr dem Sterberisiko ausgesetzt; wer wegzieht, ebenso. Das
halbe Jahr ist die einfachste Annahme, die diesen Mittelwert trifft. Bei den Geburten gilt dasselbe für die Frauen im
gebärfähigen Alter: Das Mittel aus Anfang und Ende des Jahres steht für die Frauen, die im Lauf des Jahres da sind.
Die prospektiven Sterbewahrscheinlichkeiten des BFS gelten beim Alter 0 für Kinder, die im Jahr geboren werden; das
Modell wendet sie darum schon im Geburtsjahr an.

So rechnet das BFS. An den Würfeln der Szenarien 2025 nachgerechnet (von Hand, ohne Skript im Repo), gehen Bestand
und Bilanz des BFS auf; die Regeln für Todesfälle, Geburten und Auswanderungen treffen dessen Werte je
Staatsangehörigkeit bis auf die Rundung auf ganze Personen und beim Total bis auf wenige Personen je Alter. Setzt man Todesfälle und Jahresende ineinander ein,
ergibt sich $P_s(a, t) = (J_s(a, t) + \tfrac{1}{2} W_s(a, t))(1 - q_s(a, t)) + \tfrac{1}{2} W_s(a, t)$ mit
$W = W^{+} - W^{-}$.

**Quellen:**

- `bfs_szenarien_2025_einzelalter` (BFS, Bevölkerung und Bewegungen nach Szenario-Variante und Einzelalter),
  Fundstelle: Bestand, Geburten, Todesfälle, Ein- und Auswanderungen nach Einzelalter (Nachrechnung der Bilanz).
- `bfs_szenarien_2025_ziffern` (BFS, Ziffern und Indikatoren), Fundstelle: prospektive Sterbewahrscheinlichkeiten und
  Geburtenziffern nach Alter.

**Verworfene Alternativen:**

- Zuwandernde zählen das ganze Jahr, Wegziehende gar nicht: weicht vom BFS ab und überschätzt die Todesfälle der
  Zuwandernden.
- Geburten nur aus den Frauen am Jahresanfang: verfehlt die Geburten des BFS systematisch, weil die Frauen, die im
  Lauf des Jahres zuziehen, fehlen.

**Wirkung:** Ohne eigenen Lauf; die Regeln geben die Bilanz des BFS bis auf Rundungen wieder. Andere Regeln gäben
kleine, systematische Abweichungen in jedem Jahr.

**Im Modell:** Gleichungen @eq-todesfaelle, @eq-fortschreibung und @eq-geburten im Kapitel «Demografie»; Funktionen
`deaths_and_end_of_year` und `births_by_sex` in `src/ahv_model/demography/projection.py`; Tabellen
`fertility_rates`, `mortality_rates`.

**Regler:** nein; die Regel ist eine Konvention der Rechnung.

**Geprüft:** `tests/test_demography_formulas.py`, Tests `test_deaths_and_end_of_year_hand_calculation`,
`test_births_hand_calculation`, `test_two_year_projection_hand_calculation` und
`test_projection_with_certain_death_keeps_half_of_the_net_migrants`; die Buchhaltung jedes Laufs prüft
`check_population` (@eq-bilanz).

**Festgelegt von:** der KI (Claude).

<a id="a-1-7"></a>

## A-1.7 Geschlechterverhältnis bei Geburt

**Frage:** Wie teilt das Modell die Geburten auf Knaben und Mädchen auf?

**Entscheid:** Mit 105 Knaben auf 100 Mädchen, als amtlicher Parameter mit Fundstelle und nicht als Zahl im Code.

**Begründung:** In allen drei Szenarien des BFS und in jedem Jahr 2025 bis 2055 ergibt das Verhältnis der Lebendgeburten
von Knaben und Mädchen 1,050, nach Rundung der Geburten auf ganze Personen. Das Modell übernimmt diesen Wert. Er steht
als Parameter `sex_ratio_at_birth` in `parameters/base.yaml`, weil im Rechencode keine empirische Zahl stehen darf
([Entscheid Q-2.1 (Arten von Parametern)](Q-2-parameter.md#q-2-1)); so lässt er sich nachschlagen und
ändern. Die Geburten teilen sich auf als $G_m = G\,\gamma/(1 + \gamma)$ und $G_w = G/(1 + \gamma)$. Nach 2055 setzt eine
eigene Annahme den Wert fort
([Entscheid A-3.1 (Geburten, Wanderung und Geschlechterverhältnis nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-1)).

**Quellen:**

- `bfs_szenarien_2025_einzelalter` (BFS, Bevölkerung und Bewegungen nach Szenario-Variante und Einzelalter),
  Fundstelle: Beobachtungseinheit «Lebendgeburten», Knaben geteilt durch Mädchen, alle drei Szenario-Varianten,
  Jahre 2025 bis 2055 (je 1,050).

**Verworfene Alternativen:**

- Zahl im Code: Im Rechencode stehen nur Formeln; eine Zahl dort wäre nicht nachschlagbar und nicht änderbar.
- Wert je Szenario: Das BFS nimmt in allen drei Szenarien denselben Wert.

**Wirkung:** Ohne eigenen Lauf; der Wert gibt die Geburten des BFS nach Geschlecht wieder.

**Im Modell:** Parameter `sex_ratio_at_birth`; Gleichung @eq-geburten im Kapitel «Demografie»; Funktion
`births_by_sex` in `src/ahv_model/demography/projection.py`.

**Regler:** ja, `sex_ratio_at_birth` (1,0 bis 1,1 Knaben je Mädchen).

**Geprüft:** `tests/test_demography_model.py`, Test `test_sex_ratio_at_birth_is_that_of_the_cube` (Vergleich mit dem
Würfel); `tests/test_demography_formulas.py`, Test `test_births_split_evenly_when_the_sex_ratio_is_one`.

**Festgelegt von:** der KI (Claude). Der Wert selbst stammt aus den Szenarien des BFS.

<a id="a-1-8"></a>

## A-1.8 Restlebenserwartung als Periodenwert

**Frage:** Welche Lebenserwartung weist das Modell aus, und wie rechnet es sie?

**Entscheid:** Das Modell weist die Lebenserwartung als Periodenwert aus den Sterbewahrscheinlichkeiten desselben
Jahres aus, mit der Formel des BFS, und die Restlebenserwartung ab dem Referenzalter des Jahrgangs, der im Jahr 65
wird.

1. Ein Kohortenwert, der die künftige Sterblichkeit einrechnet, entsteht erst, wenn eine Reform ihn braucht.
2. Ist das Referenzalter keine ganze Zahl, mittelt das Modell linear zwischen den zwei ganzen Altern.

**Begründung:** BFS und BSV publizieren die Lebenserwartung als Periodenwert: wie lange Menschen im Mittel noch
lebten, wenn die Sterblichkeit des Jahres für immer gälte. Nur dieser Wert lässt sich mit den amtlichen Zahlen
vergleichen. Die Formel des BFS gibt aus den Sterbewahrscheinlichkeiten des Würfels dessen Lebenserwartung auf
0,01 Jahre genau wieder. Ein Kohortenwert hinge an Annahmen über die Sterblichkeit bis weit nach 2130 und hätte keine
amtliche Vergleichszahl.

Die Restlebenserwartung misst das Modell ab dem Referenzalter des Jahrgangs, der im Jahr 65 wird, also ab dem Alter,
in dem die Altersrente beginnt ([Entscheid C-1.1 (Referenzalter je Jahrgang, einmal für alle Module)](C-1-rentenalter-und-rentenbezug.md#c-1-1)).
Für die Frauen der Übergangsjahrgänge der AHV 21 (Referenzalter 64 bis 64,75 Jahre) liegt der Wert darum 2025 bis
2028 über dem Pfad des BFS, der ab 65 misst. Die Restlebenserwartung steuert nichts; sie ist eine Kennzahl und dient
als Kontrolle der Sterbetafeln
([Entscheid A-2.3 (Lebenserwartung bei Geburt steuert die Sterblichkeit)](A-2-altersprofile-und-steuerung.md#a-2-3)).

**Quellen:**

- `bfs_szenarien_2025_ziffern` (BFS, Ziffern und Indikatoren), Fundstelle: Beobachtungseinheit «Lebenserwartung im
  Alter x», Alter 0 und 65 Jahre, Jahre 2025 bis 2055 (Parameter `life_expectancy_at_65_men`,
  `life_expectancy_at_65_women`).

**Verworfene Alternativen:**

- Kohortenwert der Restlebenserwartung: hängt an Annahmen über die künftige Sterblichkeit und lässt sich nicht mit
  publizierten Werten vergleichen.
- Restlebenserwartung immer ab 65 Jahren: verfehlte für die Übergangsjahrgänge das Alter, in dem die Rente beginnt.

**Wirkung:** Keine auf die Finanzen; die Restlebenserwartung ist eine Kennzahl. Bis 2055 liegt sie in den Jahren mit
dem Referenzalter 65 in allen drei Szenarien weniger als 0,05 Jahre neben dem amtlichen Pfad (Lauf im Test
`test_remaining_life_expectancy_is_close_to_the_official_path_at_65`, `tests/test_demography_model.py`).

**Im Modell:** Gleichungen @eq-ueberlebende und @eq-restlebenserwartung im Kapitel «Demografie»; Funktionen
`life_expectancy` und `life_expectancy_at` in `src/ahv_model/demography/mortality.py`; Parameter
`life_expectancy_at_65_men`, `life_expectancy_at_65_women` (Kontrollpfad).

**Regler:** nein; die Restlebenserwartung ist eine Ausgabe. Die Parameter `life_expectancy_at_65_*` haben einen
Reglerbereich, sind aber ohne Wirkung, weil sie nur Kontrolle sind; die Webseite bietet sie nicht an
([Entscheid Q-2.10 (Regler und Reglerbereiche)](Q-2-parameter.md#q-2-10), Punkt 7).

**Geprüft:** `tests/test_demography_model.py`, Tests `test_life_expectancy_formula_gives_the_values_of_the_bfs` und
`test_remaining_life_expectancy_is_close_to_the_official_path_at_65`; `tests/test_demography_formulas.py`, Tests
`test_life_expectancy_at_birth_hand_calculation`, `test_life_expectancy_at_a_quarter_age_is_interpolated_linearly`
und `test_life_expectancy_at_works_with_a_different_age_in_each_year`.

**Festgelegt von:** der KI (Claude).

<a id="a-1-9"></a>

## A-1.9 Obergrenze der Auswanderung

**Frage:** Was rechnet das Modell, wenn eine eigene Einstellung die Bevölkerung so stark schrumpfen lässt, dass die
feste Zahl der Auswanderungen nicht mehr zu ihr passt?

**Entscheid:** Je Alter und Geschlecht wandern höchstens 2,5-mal so viele Personen aus wie nach den
Auswanderungsziffern des BFS; darüber sinkt die Zahl der Auswanderungen mit der Bevölkerung.

1. $N^{-}_{\text{eff}}(t) = \min\bigl(N^{-}(t),\ \kappa \sum_{s, a} \nu_s(a, t)\, J_s(a, t)\bigr)$ mit $\kappa = 2{,}5$,
   den Ziffern $\nu$ des BFS und dem Bestand $J$ am Jahresanfang.
2. In den Szenarien «Referenz», «tief» und «hoch» greift die Grenze nie; sie rechnen bitgleich wie ohne sie.
3. Die Webseite sagt auf den Karten der Wanderung, ab welchem Jahr weniger Personen auswandern als eingestellt. Die
   Jahrestabelle und die Karte zeigen die gerechnete Zahl.

Gilt ab Version 1.1. Vorher galt die feste Zahl immer; bei wenig Einwanderung oder viel Auswanderung brach der Lauf ab,
und die Webseite bot die Ränder der Regler nicht an.

**Begründung:** Das BFS gibt die Auswanderungen als feste Zahl vor (Referenz 120’000 pro Jahr), passend zur Bevölkerung
seines Szenarios. Das Verhältnis der festen Zahl zu «Ziffer mal Bestand» ist das Vielfache $N^{-} / \sum \nu J$. In
der Referenz liegt es zwischen 0,92 und 1,00, in «tief» zwischen 0,98 und 1,15, in «hoch» zwischen 0,77 und 1,01: Die
Zahl und die Ziffern des BFS sagen dasselbe. Senkt jemand die Einwanderungen stark, schrumpft die Bevölkerung, die Zahl
der Auswandernden aber nicht. Mit 77’500 Einwanderungen pro Jahr stieg das Vielfache bis 2130 auf 4, mit weniger ohne
Ende, bis in einem Alter mehr Personen auswanderten, als dort lebten. Das war die Ursache des Abbruchs: nicht die
Einstellung, sondern eine Zahl, die nicht mit der Bevölkerung sinkt.

Auswandern kann nur, wer da ist; die Auswanderung ist ein Anteil des Bestands. So beschreibt sie auch das BFS mit
seinen Ziffern. Die Grenze setzt diesen Zusammenhang dort durch, wo die feste Zahl ihn verlässt. Mit ihr wandert in
keinem Alter mehr als etwa ein Zehntel im Jahr aus (die höchste Ziffer ist knapp 4 Prozent), und kein Bestand kann
negativ werden.

Warum 2,5? Es gibt keine Messung für eine Schweiz, die stark schrumpft; der Wert ist eine Annahme. Zwei Dinge grenzen
ihn ein. Nach unten: Seit 1981 wanderten je 1000 Einwohner zwischen 10,5 (2003) und 17,1 (1992) Personen im Jahr aus,
2025 waren es 14,8. Das höchste gemessene Jahr liegt also beim 1,16-Fachen von 2025; die Grenze soll klar darüber
liegen, damit sie nichts beschneidet, was schon vorkam. Nach oben: Auf der heutigen Bevölkerung entspricht das
2,5-Fache rund 250’000 (Ziffern von «tief») bis 300’000 Auswanderungen (Referenz), dem oberen Ende des Reglers. Bis
dahin gilt die eingestellte Zahl.

**Quellen:**

- `bfs_szenarien_2025_altersklassen` und `bfs_szenarien_2025_ziffern` (BFS), Fundstelle: Auswanderungen Total je
  Szenario und Auswanderungsziffern nach Alter (Parameter `emigration`, Tabelle `emigration_rates`).
- `bfs_bilanz_wohnbevoelkerung` (BFS, Bilanz der ständigen Wohnbevölkerung), Fundstelle: Blatt «su-d-01.02.04.05»,
  Spalten B (Bestand am 1. Januar) und G (Auswanderungen), Zeilen 126 bis 170 (1981 bis 2025).

**Verworfene Alternativen:**

- Die Ränder der Regler einengen (so bis zu dieser Fassung: Einwanderungen ab 77’500, Auswanderungen 2055 bis 170’000):
  verdeckt die Ursache, und beide Ränder zugleich brachen trotzdem ab.
- Auswanderungen immer als Ziffer mal Bestand: Die Szenarien des BFS änderten sich, die Zahl des BFS gälte nicht mehr.
- Nur verhindern, dass ein Alter ins Minus fällt, und den Rest auf andere Alter verteilen: Die Bevölkerung liefe trotzdem
  leer, nur einige Jahre später.
- Auswanderung sinkt mit, sobald die Einwanderung sinkt: In Wirklichkeit ist das so, weil viele nach wenigen Jahren
  wieder gehen. Dafür bräuchte es die Dauer des Aufenthalts, die das Modell nicht kennt. Der Hinweis auf der Karte rät
  darum, beide Regler einzustellen.
- Still auf die Grenze setzen: verdeckte, dass eine andere Zahl gerechnet wird
  ([Entscheid Q-2.11 (Unstimmige Eingaben brechen den Lauf ab)](Q-2-parameter.md#q-2-11)).

**Wirkung:** Keine auf Basis, «tief» und «hoch» (bitgleich). Mit 77’500 Einwanderungen 2055 und 2130 greift die Grenze in
der Referenz ab 2104; die Bevölkerung 2130 ist 3,3 statt 2,7 Millionen. Ohne Einwanderungen ab 2055 rechnet das Modell
neu bis 2130 durch; die Grenze greift ab 2067. Solche Ergebnisse zeigen, wohin eine extreme Einstellung führt, sie sind
keine Prognose.

**Was dabei fehlt:** Wer auswandert, nimmt seinen Anspruch auf eine AHV-Rente mit. Das Modell zählt diese Renten nicht
je Person: Die Renten im Ausland folgen im Verhältnis den Renten in der Schweiz
([Entscheid C-6.1 (Verhältnis zu den Renten in der Schweiz)](C-6-renten-im-ausland.md#c-6-1)). Mehr Auswanderung senkt
darum beide, obwohl im Ausland mehr Renten anfielen. Mit 180’000 statt 120’000 Auswanderungen ab 2055 liegen die
Renten im Ausland 2070 bei 20,3 statt 25,5 Milliarden Franken; in Wirklichkeit lägen sie eher darüber. Die Ausgaben sind
bei viel Auswanderung also zu tief und der Fonds zu hoch. Bis 2102 steht der Fonds mit mehr Auswanderung trotzdem
schlechter da, ab 2103 besser (2130 bei 461 statt 27 Prozent einer Jahresausgabe). Diese späten Zahlen taugen darum nicht
als Ergebnis. Der Basisfall beruht auf den gemessenen Renten im Ausland und ihrem Trend. Die Webseite sagt es auf der Karte
der Auswanderungen.

**Im Modell:** Parameter `emigration_rate_limit`; Gleichung @eq-auswanderung-grenze im Kapitel «Demografie»; Funktion
`emigrants_by_age` in `src/ahv_model/demography/projection.py`; `emigration_limited_from` in
`src/ahv_model/web_export.py` und der Hinweis `karte.auswanderung_grenze` in `web/static/js/karten.js`.

**Regler:** ja, `emigration_rate_limit` (1,5 bis 5), nur für Szenariodateien und den Rechenkern; die Webseite bietet ihn
nicht an.

**Geprüft:** `tests/test_demography_formulas.py`, Test `test_emigrants_never_exceed_the_limit_times_the_rates`;
`tests/test_demography_model.py`, Tests `test_the_limit_of_the_emigration_never_binds_in_a_scenario_of_the_bfs`,
`test_the_limit_of_the_emigration_keeps_a_population_at_every_slider_end` und
`test_migration_at_a_slider_end_that_empties_the_population_stops_without_the_limit`; `tests/test_web_sliders.py`, Tests
`test_low_immigration_and_high_emigration_together_do_not_stop` und
`test_the_website_says_from_when_fewer_persons_leave_than_the_setting_asks_for`.

**Festgelegt von:** der KI (Claude).

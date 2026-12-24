# L-3 Sensitivität und Unsicherheit

Teil von [L Langfrist und Szenarien](README.md#l-langfrist-und-szenarien). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Diese Entscheide legen fest, wie das Modell
die Unsicherheit seiner Annahmen zeigt: die Bandbreiten der Sensitivität, die Rangfolge der grössten Hebel, die
Zerlegung des Umlageergebnisses nach Treibern und das Kapitel, das alle Annahmen, Streitpunkte und Unklarheiten an
einer Stelle listet.

<a id="l-3-1"></a>

## L-3.1 Bandbreiten der Sensitivität

**Frage:** Welche Annahmen variiert die Sensitivität, in welchen Bandbreiten und ab wann?

**Entscheid:** Die Sensitivität setzt jede Annahme nach dem amtlichen Horizont einzeln tief und hoch, ab 2041
(Wirtschaft) oder 2056 (Bevölkerung), und jede Komponente der Szenarien des Bundesamts für Statistik (BFS) ab 2026 auf
ihre Werte «tief» und «hoch».

1. Bandbreiten der Annahmen nach dem Horizont, je tief bis hoch:
   - Geburtenziffer: 1,2 bis 1,6
   - Rückgang der Sterblichkeit: null bis doppelt
   - Einwanderungen: ±15’000 pro Jahr
   - Reallohn: ±0,5 Prozentpunkte
   - Strukturfaktor: 0 bis 0,7 Prozent
   - Teuerung: 0 bis 2 Prozent
   - reale Rendite: 1 bis 3 Prozent
   - realer Schuldzins, sobald kein Geld mehr angelegt ist: 1 bis 3 Prozent
   - Trend der Mehrwertsteuer: ±0,21 Prozent pro Jahr
   - Elastizität der Neurente: 0 bis 0,513
   - Abstand zwischen Grenzarbeit und Rente: 15 bis 40 Jahre
2. Komponenten des BFS: Geburtenziffer, Lebenserwartung, Einwanderungen, Auswanderungen und Grenzgänger.
3. Gezeigt wird die Wirkung auf Umlageergebnis und Fonds in Prozent der Ausgaben, 2040, 2070, 2100 und 2130; der
   Tornado zeigt das Umlageergebnis 2100 und den Fonds 2070 und 2130.
4. Die Kalibrierungsfaktoren fehlen in der Sensitivität; ihre Wirkung steht in der Tabelle «Alle Annahmen»
   ([Entscheid L-2.1 (Wirkung der Parametersätze und Tabelle «Alle Annahmen»)](L-2-alternative-parametersaetze.md#l-2-1)).

**Begründung:** Eine Annahme nach dem Horizont wirkt über Jahrzehnte; wer das Ergebnis lesen will, muss sehen, wie stark
es an ihr hängt. Jede Bandbreite hat darum einen belegten Grund:

- **Geburtenziffer 1,2 bis 1,6:** umschliesst die Werte des BFS nach 2055 (tief 1,26, Referenz 1,42, hoch 1,57) und
  liegt im 80-Prozent-Intervall der UNO für 2100 (1,18 bis 1,96).
- **Rückgang der Sterblichkeit null bis doppelt:** null heisst Sterblichkeit wie 2055, doppelt heisst doppelt so schnell
  sinkend; so variiert der kanadische Chefaktuar.
- **Einwanderungen ±15’000:** bei gleichen Auswanderungen ändert das die Nettowanderung um ±15’000, wie die Szenarien
  «hohe» und «tiefe Migration» der EFV.
- **Reallohn ±0,5 Prozentpunkte:** wie die EFV die Arbeitsproduktivität variiert.
- **Strukturfaktor 0 bis 0,7 Prozent:** von keinem Zuschlag bis zum gerundeten Wert 2040 des Szenarios «hoch» des BSV
  (0,708); der Wert «tief» liegt bei 0,044.
- **Teuerung 0 bis 2 Prozent:** das Zielband der Nationalbank, in dessen Mitte die Annahme liegt.
- **Reale Rendite 1 bis 3 Prozent:** 2 Prozent des BSV ±1 Prozentpunkt.
- **Schuldzins 1 bis 3 Prozent:** 2 Prozent des Basisfalls ±1 Prozentpunkt; der Realzins der EFV (1,4 Prozent) liegt darin.
  Bis Version 1.0 waren Rendite und Schuldzins eine Bandbreite
  ([Entscheid D-2.5 (Negativer Fonds)](D-2-fonds-und-anlageergebnis.md#d-2-5)).
- Trend der Mehrwertsteuer, Elastizität der Neurente und Abstand der Grenzgänger: Bandbreiten aus ihren Entscheiden
  ([Entscheid D-1.5 (Mehrwertsteuer nach 2040)](D-1-einnahmen.md#d-1-5),
  [Entscheid C-3.7 (Neurente nach 2040 und Strukturfaktor)](C-3-hoehe-der-altersrenten.md#c-3-7),
  [Entscheid C-6.3 (Abstand zwischen Grenzarbeit und Rente)](C-6-renten-im-ausland.md#c-6-3)).

Die Annahmen nach dem Horizont beginnen 2041 oder 2056, weil die Sensitivität nur die Fortsetzungen ändert; die
amtlichen Werte davor bleiben. Die Komponenten des BFS laufen ab 2026 mit ihren amtlichen Werten «tief» und «hoch»; so
sieht man, was jede Komponente eines Szenarios allein ausmacht. Strukturfaktor und Mehrwertsteuer gehören zu den
Annahmen des BSV, nicht zu den Komponenten der Bevölkerung; die Summe der Komponenten gibt darum das Szenario nicht
wieder. Die Kalibrierungsfaktoren sind keine Annahmen über die Zukunft nach dem Horizont, sondern im Basisjahr gemessen;
ihre Wirkung steht mit dem Wert 1 in «Alle Annahmen». Jede Bandbreite wird wie eine Szenariodatei geprüft: Regler,
Art, `set_by` und Quellen.

**Quellen:**

- `un_wpp_2024_tfr_intervalle` (Vereinte Nationen, probabilistische Projektion der Geburtenziffer 2024), Fundstelle:
  Blätter «Lower 80» und «Upper 80», Zeile «Switzerland», Spalte 2100.
- `cpp_actuarial_report_32` (Office of the Chief Actuary Kanada), Fundstelle: S. 193, Anhang E.3, Text «Mortality
  Rates» nach Tabelle 110.
- `efv_langfristperspektiven_2024` (EFV, Langfristperspektiven 2024), Fundstelle: S. 28, Abschnitt 2.4 (Migration
  ±15’000, Arbeitsproduktivität ±0,5 Prozentpunkte); S. 21, Tabelle 2 (Realzins 1,4 Prozent); S. 22 (Teuerung
  1 Prozent in der Mitte des Zielbandes).
- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen 2026), Fundstelle: S. 1, Zeilen «Strukturfaktor Männer» und
  «Strukturfaktor Frauen», Spalte 2040, Blöcke «Szenario tief» und «Szenario hoch».
- `bsv_fp_2026_lesehilfe` (BSV, Lesehilfe), Fundstelle: S. 4, Kommentar 11 (reale Rendite 2 Prozent).

**Verworfene Alternativen:**

- Für alle Annahmen dieselbe relative Bandbreite, etwa ±10 Prozent: ohne Quelle, und die Einheiten der Annahmen sind
  verschieden.
- Die Bandbreiten schon ab 2026: mischte eigene Annahmen in den amtlichen Bereich.
- Die Kalibrierungsfaktoren im Tornado: Sie sind im Basisjahr gemessen; ihre Wirkung steht in «Alle Annahmen».
- Nur stochastische Läufe mit einem Fächer statt einzelner Bandbreiten: Die Sensitivität ordnet jede Wirkung einer
  Annahme zu; den Fächer mit Wahrscheinlichkeiten rechnet das Modell daneben
  ([L-4 Stochastische Projektion](L-4-stochastische-projektion.md)).

**Wirkung:** 2040 wirken die Annahmen nach dem Horizont nicht. Auf den Fonds 2130 wirken ihre Bandbreiten zwischen
+0,2 und −0,2 (reale Rendite) und −1’627,8 und +1’265,7 Prozentpunkten einer Jahresausgabe (Strukturfaktor); die
Rangfolge steht in [Entscheid L-3.2 (Grösste Hebel)](L-3-sensitivitaet-und-unsicherheit.md#l-3-2) (Kapitel
«Unsicherheit», Tabelle der Sensitivität, erzeugt von `uv run ahv build-docs`).

**Im Modell:** Datei `parameters/sensitivity.yaml` (Bandbreiten `fertility`, `mortality_decline`, `migration`,
`real_wage`, `structural_factor`, `inflation`, `real_return`, `debt_interest`, `vat_ratio_trend`,
`new_pension_elasticity`, `commuter_pension_lag`); Parameter `mortality_decline_scale`; Gleichung @eq-tornado im Kapitel «Unsicherheit»;
Funktionen `range_scenarios`, `sensitivity` und `with_one_parameter_of` in `src/ahv_model/scenarios.py`,
`ranges_table` und `sensitivity_markdown` in `src/ahv_model/docs_longterm.py`.

**Regler:** nein; jede Bandbreite liegt im Reglerbereich ihrer Parameter, und `ahv check` prüft das.

**Geprüft:** `tests/test_longterm.py`, Tests `test_every_range_is_checked_like_a_scenario_file`,
`test_ranges_after_the_horizon_have_no_effect_in_2040`, `test_sensitivity_has_the_expected_direction_in_2100`,
`test_the_cross_border_commuters_of_the_bfs_are_a_component_of_their_own`, `test_sensitivity_base_is_the_reference_scenario`,
`test_with_one_parameter_of_takes_only_that_parameter_and_its_continuation` und
`test_ranges_table_lists_every_range_with_its_sources`; `tests/test_charts_v1.py`, Test
`test_tornado_shows_both_values_of_each_assumption_widest_on_top`.

**Festgelegt von:** der KI (Claude).

<a id="l-3-2"></a>

## L-3.2 Grösste Hebel

**Frage:** Welche Annahmen wirken am stärksten auf das langfristige Ergebnis, und wie wird das festgestellt?

**Entscheid:** Die Rangfolge der Hebel rechnet der Code aus der Sensitivität, nach der Spannweite der Wirkung auf den
Fonds 2130, und der Text nennt den grössten Hebel insgesamt und den grössten unter den eigenen Annahmen getrennt.

1. Der Text nennt die Hebel nur über Variablen, die `uv run ahv build-docs` aus der Tabelle der Sensitivität rechnet.
2. Ein Beispiel aus dem heutigen Lauf (Variablen `longterm.lever_first` und `longterm.lever_assumption` in
   `docs/_variables.yml`): Am stärksten wirkt der Strukturfaktor nach 2040, eine eigene Annahme. Von den Komponenten der
   Szenarien des BFS wirkt die Lebenserwartung am stärksten. Massgebend ist die Rechnung, nicht dieses Beispiel.

**Begründung:** Eine Rangfolge von Hand veraltete mit jeder Änderung einer Annahme. Aus derselben Tabelle gerechnet,
die der Bericht zeigt, stimmt sie immer
([Entscheid G-4.6 (Jede Zahl aus einem Lauf)](G-4-pruefung-und-freigabe.md#g-4-6)). Der Fonds 2130 sammelt alle
Wirkungen über 90 Jahre und unterscheidet die Hebel darum am deutlichsten; das Umlageergebnis 2100 zeigt der Tornado
daneben.

Zwei Superlative stehen getrennt, weil sie Verschiedenes sagen können. Im heutigen Lauf fallen sie zusammen: Der grösste Hebel ist der
Strukturfaktor nach 2040, eine eigene Annahme
([Entscheid B-1.4 (Strukturfaktor nach 2040)](B-1-loehne.md#b-1-4)). Bei ihm zählt die eigene Wahl am meisten. Bis Version 1.0 lag die
Lebenserwartung der Szenarien «tief» und «hoch» des BFS vorn, eine amtliche Komponente ab 2026. Sie folgt jetzt knapp dahinter. Ändert
sich eine Annahme, nennt der Text über die Variablen den neuen Hebel. Die Lebenserwartung der Referenz liegt 2100
unter jener von UNO und Eurostat, und die Periodensterbetafeln 2023 des BFS steigen nach 2055 schneller; für die AHV
ist die Referenz damit eher günstig
([Entscheid L-2.4 (Vergleichsläufe zur Lebenserwartung)](L-2-alternative-parametersaetze.md#l-2-4)).

**Quellen:** keine amtliche Quelle; Grundlage ist die Tabelle der Sensitivität
([Entscheid L-3.1 (Bandbreiten der Sensitivität)](L-3-sensitivitaet-und-unsicherheit.md#l-3-1)).

**Verworfene Alternativen:**

- Eine Rangfolge von Hand im Text: veraltete still mit jeder Änderung.
- Nur ein Superlativ: verdeckte, ob der grösste Hebel amtlich ist oder aus einer eigenen Annahme kommt.
- Rangfolge nach dem Umlageergebnis eines Jahres: sammelt weniger Wirkung als der Fonds; der Tornado zeigt es trotzdem.

**Wirkung:** Im heutigen Lauf wirkt auf den Fonds 2130 der Strukturfaktor nach 2040 mit −1’627,8 und +1’265,7, die
Lebenserwartung (BFS tief und hoch) mit +1’600,7 und −1’228,1 und die Einwanderungen (BFS tief und hoch) mit −1’758,0
und +1’043,8 Prozentpunkten einer Jahresausgabe; das sind die drei breitesten Spannweiten (Kapitel «Unsicherheit»,
Tabelle der Sensitivität, erzeugt von `uv run ahv build-docs`).

**Im Modell:** Funktion `lever_variables` in `src/ahv_model/docs_longterm.py`; Variablen `longterm.lever_first`,
`lever_second`, `lever_third`, `lever_assumption` und `lever_year` in `docs/_variables.yml`; Abschnitt «Sensitivität»
im Kapitel «Unsicherheit».

**Regler:** nein; die Rangfolge ist eine Ausgabe.

**Geprüft:** `tests/test_longterm.py`, Test `test_the_largest_levers_on_the_fund_are_ranked_by_the_width_of_their_range`.

**Festgelegt von:** der KI (Claude).

<a id="l-3-3"></a>

## L-3.3 Zerlegung des Umlageergebnisses

**Frage:** Woraus entsteht die Veränderung des Umlageergebnisses von 2040 bis 2130?

**Entscheid:** Im Referenzszenario zerlegt das Modell die Veränderung des Umlageergebnisses 2040 bis 2130 nach Treibern,
genau aufgehend und ohne Anlageertrag, weil das Umlageergebnis per Definition ohne Kapitalertrag ist.

1. Treiber der Beiträge: $C/A = (C/L)\,(V/N)\,(L/(V\,W))\,(W/R)\,(R\,N/A)$, also Beitragssatz, Erwerbsvolumen je
   Altersrente (Demografie), Einkommen je Vollzeitstelle gegenüber dem Lohnindex (Strukturfaktor), Lohnindex gegenüber
   der Minimalrente (Mischindex) und Ausgaben je Altersrente in Minimalrenten.
2. Die Veränderung wird im Verhältnis der Logarithmen auf die Faktoren verteilt; Mehrwertsteuer und übrige Einnahmen
   zählen mit der Veränderung ihres Anteils an den Ausgaben, der Bundesbeitrag ist ein fester Anteil.
3. Zeiträume 2040–2070, 2070–2100, 2100–2130 und 2040–2130; die Zerlegung steht auch im Kapitel des PDF.

**Begründung:** Das langfristige Ergebnis hängt an wenigen Treibern, die sich teilweise aufheben. Erst die Zerlegung
zeigt, woher es kommt und welche Annahme es trägt. Die gewählte Form geht genau auf: Weil der Anteil der Beiträge an den
Ausgaben ein Produkt der Faktoren ist, ist sein Logarithmus eine Summe, und die Verteilung mit dem logarithmischen Mittel
lässt keinen Rest. Eine Reihenfolge der Faktoren braucht es nicht. Das Anlageergebnis gehört nicht in die Zerlegung,
weil das Umlageergebnis die Einnahmen ohne Kapitalertrag minus die Ausgaben ist; der Ertrag wirkt nur über den Fonds
([Entscheid D-2.3 (Anlageergebnis)](D-2-fonds-und-anlageergebnis.md#d-2-3)). Zur Zerlegung gehört der feste Satz der
geltenden Ordnung ohne Reformen
([Entscheid L-1.4 (Geltende Ordnung ohne Reformen)](L-1-szenarien-und-rechtsstand.md#l-1-4)).

**Quellen:** keine amtliche Quelle; Grundlage ist die Rechnung mit den Ergebnissen des Modells.

**Verworfene Alternativen:**

- Anlageertrag in der Zerlegung: Er gehört per Definition nicht zum Umlageergebnis.
- Eine Zerlegung, die die Treiber nacheinander einsetzt: Das Ergebnis hinge an der Reihenfolge.
- Eine Zerlegung des Fonds: mischte Zins und Zinseszins in jeden Treiber.

**Wirkung:** Von 2040 bis 2130 steigt das Umlageergebnis im Referenzszenario von −4,2 auf 10,6 Prozent der Ausgaben
(+14,9 Prozentpunkte). Die Demografie senkt es um 24,2 Prozentpunkte, der Strukturfaktor hebt es um 27,1, der
Mischindex um 14,0, Mehrwertsteuer und übrige Einnahmen um 1,7; Rentenhöhe, Hinterlassene und übrige Ausgaben senken es um 3,8 (Kapitel
«Unsicherheit», Zerlegung des Umlageergebnisses, erzeugt von `uv run ahv build-docs`).

**Im Modell:** Funktion `drivers_of_share` in `src/ahv_model/finance/drivers.py`, Tabelle `share_drivers_table` in
`src/ahv_model/docs_longterm.py`; Abschnitt «Annahmen nach dem amtlichen Horizont» im Kapitel «Unsicherheit» und
Abschnitt «Zerlegung und Wertung» im Kapitel «Unklarheiten und Streitpunkte».

**Regler:** nein; die Zerlegung ist eine Ausgabe.

**Geprüft:** `tests/test_longterm.py`, Tests `test_drivers_of_the_share_add_up_to_its_change`,
`test_drivers_of_an_unchanged_share_are_the_logarithms_times_the_share`,
`test_demography_weighs_on_the_result_and_the_mixed_index_lifts_it_after_2040`, `test_drivers_need_two_different_years`
und `test_drivers_table_names_every_part_and_the_periods`.

**Festgelegt von:** der KI (Claude).

<a id="l-3-4"></a>

## L-3.4 Unklarheiten und Streitpunkte

**Frage:** Wo stehen alle Annahmen, offenen Punkte, Streitpunkte und Grenzen des Modells an einer Stelle?

**Entscheid:** Ein Kapitel «Unklarheiten und Streitpunkte», auch als PDF, listet jede eigene Annahme mit Wert, wer sie
festgelegt hat, Entscheid, Alternativen mit Quelle und Wirkung, dazu jeden Streitpunkt und jede Unklarheit mit Verweis
auf seinen Entscheid.

1. Die Tabellen der Annahmen entstehen aus den Parameterdateien; nichts steht dort von Hand.
2. «Festgelegt von» nennt den Wert des Feldes `set_by`: `KI (Claude)` oder `Projekt OpenAHV`
   ([Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)](Q-2-parameter.md#q-2-9)).
3. Jeder Streitpunkt nennt, was strittig ist, die Basis, die Alternative mit Quelle, ihre Wirkung und wie das Modell
   damit umgeht.
4. Das PDF erzeugt `uv run ahv pdf`.

**Begründung:** Fachleute sollen jede Stelle finden, an der das Modell etwas annehmen muss, an der eine Quelle unklar
ist oder an der Fachleute uneinig sind, und sehen, was eine andere Wahl bewirkte. Jede Annahme mit Parameter lässt sich
ersetzen, im Parameter selbst oder in einer Szenariodatei; das Kapitel zeigt, wo und mit welcher Wirkung. Weil die
Tabellen aus den Parameterdateien entstehen, sind sie vollständig und auf dem Stand des Modells: Wer eine Annahme
hinzufügt, erweitert damit die Tabelle, und wo eine Annahme keine Alternative hat, steht der Grund aus dem Feld
`no_alternative`. Jeder Eintrag verweist auf seinen Entscheid, wo die Begründung steht
([Entscheid G-4.7 (Das «Warum» im Repo)](G-4-pruefung-und-freigabe.md#g-4-7)).

Das Kapitel hat diese Teile: wie das Modell mit Abweichungen vom BSV umgeht
([Entscheid D-4.6 (Abnahme mit ausgewiesener Abweichung)](D-4-abgleich-mit-dem-bsv.md#d-4-6)); die Tabellen «Alle
Annahmen» und «Wirkung der Alternativen»
([Entscheid L-2.1 (Wirkung der Parametersätze und Tabelle «Alle Annahmen»)](L-2-alternative-parametersaetze.md#l-2-1));
die Streitpunkte, etwa der Strukturfaktor
([Entscheid B-1.2 (Strukturfaktor je Geschlecht bis 2040)](B-1-loehne.md#b-1-2)) und der Kalibrierungsfaktor der
Beiträge ([Entscheid B-4.3 (Kalibrierungsfaktor der Beiträge)](B-4-beitraege.md#b-4-3)); die Demografie nach dem
Horizont mit ihren Vergleichsläufen
([Entscheid L-2.4 (Vergleichsläufe zur Lebenserwartung)](L-2-alternative-parametersaetze.md#l-2-4)); Renten,
Mehrwertsteuer und Grenzgänger nach 2040 mit der Zerlegung des Umlageergebnisses
([Entscheid L-3.3 (Zerlegung des Umlageergebnisses)](L-3-sensitivitaet-und-unsicherheit.md#l-3-3)); die verfehlte
Schwelle der Prüfung an der Vergangenheit
([Entscheid V-3.12 (Urteile zu den Schwellen b1 bis b3)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12)); und eine
Tabelle weiterer Unklarheiten, etwa die Beiträge der Selbstständigen und Nichterwerbstätigen
([Entscheid B-4.1 (Beiträge aus den AHV-pflichtigen Einkommen)](B-4-beitraege.md#b-4-1)).

**Quellen:** keine amtliche Quelle; Grundlage sind die Parameterdateien und die Entscheide dieses Katalogs.

**Verworfene Alternativen:**

- Annahmen nur verstreut in den Kapiteln nennen: Es gäbe keinen Überblick, und Lücken fielen nicht auf.
- Tabellen von Hand führen: veralteten mit jeder Änderung eines Parameters.
- «Festgelegt von» mit Namen von Personen oder mit mehr als zwei Werten: Das Repo nennt keine Personen
  ([Entscheid G-1.4 (Vertrauliches und Personendaten)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-4)), und zwei
  Werte genügen, um Annahmen der KI von Entscheiden des Projekts zu trennen.

**Wirkung:** Keine auf die Ergebnisse; das Kapitel zeigt die Wirkung jeder Alternative in Zahlen aus den Läufen
(Kapitel «Unklarheiten und Streitpunkte», erzeugt von `uv run ahv build-docs`).

**Im Modell:** Kapitel `docs/methodenbericht/unklarheiten.qmd`; Funktionen `assumptions_table`, `alternatives` und
`scenario_files_table` in `src/ahv_model/docs_build.py`; Felder `set_by` und `no_alternative` der Parameter (Schema in
`src/ahv_model/parameters.py`); Befehl `ahv pdf` in `src/ahv_model/cli.py`.

**Regler:** nein; es geht um die Darstellung.

**Geprüft:** `tests/test_presentation.py`, Test `test_build_docs_writes_tables_chart_and_numbers` (jede Annahme nennt
Alternativen oder den Grund, «Festgelegt von» hat nur die erlaubten Werte); `tests/test_parameters.py`, Tests
`test_every_assumption_of_the_repository_says_who_set_it` und `test_set_by_with_unknown_name_is_rejected`;
`tests/test_pdf.py`, Test `test_the_real_chapter_uses_only_the_two_shortcodes_the_command_resolves`.

**Festgelegt von:** der KI (Claude).

<a id="l-3-5"></a>

## L-3.5 Wirkung je Einstellung und Zusammenwirken

**Frage:** Wie zeigt die Webseite, was jede Einstellung für sich bewirkt, wenn jemand mehrere Regler verstellt?

**Entscheid:** Das Modell rechnet jede Einstellung (jede Karte) allein gegen das Ausgangsszenario und zeigt getrennt, was
sich in einem Jahr ändert, was sich seit dem Start zusammenzählt und wo der Fonds ohne und mit der Einstellung steht.

1. Ein Hebel ist eine Karte der Webseite. Parameter, die zusammengehören (Stützpunkt am Horizont, Stützpunkt 2130 und
   naher Stützpunkt einer Entwicklung; Betrag und Startjahr eines Hebels), sind ein Hebel. Eine Ausnahme: Der Schalter
   «Ab dem Messwert beginnen» einer Entwicklung ([Entscheid Q-2.12](Q-2-parameter.md#q-2-12), Punkt 6) ist ein Hebel
   für sich. Die Karte rechnet allein mit dem Start beim Pfad des Szenarios, der Schalter allein mit dem Start beim
   Messwert; beide ergeben mit dem Zusammenwirken die Gesamtwirkung.
2. Die Wirkung $\Delta_k$ eines Hebels ist der Unterschied zwischen dem Lauf mit nur seinen Einstellungen und dem
   Ausgangsszenario; die Gesamtwirkung $\Delta$ ist der Unterschied des Laufs mit allen Einstellungen. Das Zusammenwirken
   ist $Z = \Delta - \sum_k \Delta_k$ (@eq-wirkung-zerlegung im Kapitel «Unsicherheit»). Die Wirkungen und $Z$ ergeben
   die Gesamtwirkung ohne Rest.
3. Das Modell verteilt $Z$ nicht auf die Hebel; es steht als eigene Zeile.
4. Jede Karte zeigt drei Blöcke mit eigener Überschrift und Einheit:
   - pro Jahr (Mrd. Franken): Ausgaben, Einnahmen ohne Kapitalertrag, Zinsen des Fonds, Ergebnis des Jahres (Einnahmen
     minus Ausgaben plus Zinsen);
   - zusammengezählt seit dem ersten Jahr mit einer Wirkung (Mrd. Franken): Einnahmen minus Ausgaben, Zinsen, Änderung des
     Fonds, dazu eine Zeile «Anderer Startwert», wenn die Einstellung den Fonds im Basisjahr ändert;
   - den Stand der Grösse, die auch die Grafik zeigt, ohne und mit der Einstellung. Eine Differenz in Prozentpunkten gibt es
     nicht mehr.

   Die Tabelle aller Einstellungen zeigt eine dieser Zahlen je Hebel, voreingestellt den Stand.
5. Rechnet das Modell einen Hebel allein nicht (die Werte passen nur zusammen), hat er keine Zahl, und das
   Zusammenwirken entfällt mit Hinweis.
6. Die Jahre folgen dem Zeitraum der Grafik: höchstens fünf, auf dem Handy vier, mit dem ersten Jahr mit einer Wirkung vorn.
7. Zu Preisen von 2025 zählen die Zinsen nach Abzug der Teuerung, so wie das BSV sein Kapital entwertet. Nur so ergeben die
   zusammengezählten Zeilen die Änderung des Fonds (@eq-wirkung-zins).

_Punkte 4, 6 und 7 gelten ab Version 2.0._ Vorher zeigte die Tabelle Ausgaben, Einnahmen, Umlageergebnis und den Fonds als
Differenz in Prozentpunkten, für feste Jahre.

**Begründung:** Eine Person mit drei oder fünf Einstellungen sieht eine Linie und kann nicht sagen, welcher Hebel sie
bewegt. Ein Beispiel: Gewicht der Löhne 25 Prozent ab 2029, Bundesbeitrag 24,8 Prozent ab 2028 und eine Geburtenziffer
von 1,2 zusammen heben den Fonds 2070 auf 220,1 Prozent (Basisfall: −111,8). Allein bringt der Mischindex +126,9 Punkte,
der Bundesbeitrag +238, die Geburtenziffer −25 und ihr Start beim Messwert −14; das Zusammenwirken ist +5. Wer die Linie nur als Ganzes sieht,
schreibt sie dem falschen Hebel zu.

Es gibt zwei Gründe für ein Zusammenwirken. Erstens hängen Einnahmen an Ausgaben: Der Bund zahlt einen festen Anteil
der Ausgaben der AHV (20,2 Prozent), eine Ersparnis senkt also auch seinen Beitrag; ein höherer Bundesanteil wirkt
darum auf einem tieferen Ausgabenniveau anders. Zweitens ist der Fonds ein Bestand mit Zins (Ersparnisse tragen Zins)
und der Prozentwert ein Verhältnis zweier Grössen, die sich beide ändern: Er ist nicht linear in den Einstellungen.
Bei Beträgen eines Jahres ist $Z$ klein (der Mischindex und die Geburtenziffer 2070: unter 2 Prozent der Gesamtwirkung der
Ausgaben), beim Fonds und seinem Prozentwert gross.

*Pro Jahr und zusammengezählt.* Die frühere Tabelle war missverständlich, aus drei Gründen. Beim Bundesbeitrag von
26 Prozent ab 2029 stand 2030 +3,7 Milliarden, ohne zu sagen, dass es nur dieses eine Jahr ist. Der Fonds stieg 2100 um
«+626,2» Prozentpunkte, während die Grafik daneben einen Stand in Prozent zeigt; die Zahl liess sich als Milliarden lesen.
Und bei einer Rendite von 2,2 statt 2 Prozent standen Ausgaben, Einnahmen und Ergebnis auf 0,00, der Fonds änderte sich
trotzdem, weil die Zeile mit den Zinsen fehlte. Jetzt steht 2030 +3,7 pro Jahr und +7,3
zusammen seit 2029 (3,63 und 3,68), mit Zinsen +7,5, und der Fonds steht bei 99,0 statt 87,2 Prozent. Bei der Rendite steht
alles in der Zeile der Zinsen.

Die Verteilung von $Z$ auf die Hebel hat keine eindeutige Lösung. Shapley-Werte teilen $Z$ gerecht auf, brauchen aber
$2^n$ Läufe (mit acht Hebeln 256 Läufe zu je 0,12 bis 0,25 Sekunden im Browser). Die Wirkung eines Hebels «zuletzt» (alle
anderen sind schon gesetzt) hängt von der Reihenfolge ab. Die eigene Zeile ist ehrlich und rechnet mit $n + 2$ Läufen;
jeder Lauf bleibt gemerkt, ein verschobener Regler kostet einen Lauf.

*Der Fonds in Prozent.* Der Prozentwert ist der Bestand dividiert durch die Ausgaben desselben Jahres. Ein Hebel, der
die Ausgaben um 1 Milliarde pro Jahr senkt, gibt dem Fonds nach zehn Jahren rund 10 Milliarden samt Zins; das sind bei
Ausgaben von 85 Milliarden etwa 12 Prozentpunkte, nicht einer. Dass auch der Nenner sinkt, verstärkt das nur wenig:
Beim Mischindex mit 25 Prozent Löhnen kommen 2040 von 9,8 Punkten +9,2 vom Bestand und +0,7 von den Ausgaben
([Fonds in Prozent: Zähler und Nenner](../hebelwirkung.md#der-fonds-in-prozent-zähler-und-nenner)). Die Webseite
zeigt darum den Stand ohne und mit der Einstellung und daneben die Änderung in Milliarden Franken.

**Quellen:** keine amtliche Quelle; es ist eine Darstellung der Läufe des Modells. Die Gegenprobe der Zahlen steht im
[Entscheid C-4.6 (Wachstum der Ausgaben und Wirkung des Mischindexes)](C-4-rentenanpassung.md#c-4-6).

**Verworfene Alternativen:**

- Nur die Gesamtwirkung zeigen: Man sieht nicht, welcher Hebel sie bewegt.
- Den Rest nach Shapley verteilen: $2^n$ Läufe, im Browser zu langsam.
- Jeden Hebel «zuletzt» (auf allen anderen) rechnen: hängt von der Reihenfolge ab und gibt Zahlen, die nicht zur
  Gesamtwirkung addieren.
- Den Rest weglassen und die Wirkungen proportional hochrechnen: verbirgt, wo sich Hebel beeinflussen.
- Den Fonds als Differenz in Prozentpunkten zeigen: passt nicht zur Grafik daneben und wird als Milliarden gelesen.
- Die Zinsen zu Preisen von 2025 ohne Abzug der Teuerung: Die Zeilen ergäben zusammengezählt nicht die Änderung des Fonds.
- Die Wirkung mit der Faustregel (Änderung des Gewichts mal Reallohnwachstum) schätzen: unterschätzt (siehe C-4.6) und
  gilt nur für den Mischindex.

**Wirkung:** keine auf die Ergebnisse; die Webseite rechnet mehr Läufe, damit sie die Wirkung je Einstellung zeigt. Die
Zahlen des Beispiels stammen aus dem Lauf der drei Einstellungen (`tests/test_hebelwirkung.py`,
`test_the_effects_of_the_levers_and_the_rest_add_up_to_the_total`).

**Im Modell:** Gleichungen @eq-wirkung-zerlegung und @eq-wirkung-zins im Kapitel «Unsicherheit», Abschnitt «Wirkung je
Einstellung»; Code: `src/ahv_model/effects.py`, Funktionen `account_columns`, `lever_groups`, `split_levers` und `lever_effects`; `src/ahv_model/web_export.py`, Funktionen
`effects`, `effect_steps` und `effects_json`; Webseite: `web/static/js/wirkung.js`, `web/static/js/rechner.js`,
`web/static/js/karten.js`.

**Regler:** nein; es geht um die Darstellung.

**Geprüft:** `tests/test_hebelwirkung.py` (`test_the_effects_of_the_levers_and_the_rest_add_up_to_the_total`,
`test_the_start_at_the_measured_value_is_a_lever_of_its_own`,
`test_the_switch_alone_is_the_whole_effect_of_the_start_at_the_measured_value`,
`test_the_continuation_alone_has_no_switch_lever_and_the_switch_comes_on_its_own`,
`test_the_total_is_the_run_with_all_settings_minus_the_reference`, `test_one_lever_has_no_rest`,
`test_independent_levers_have_a_small_rest_and_dependent_ones_a_visible_one`, `test_levers_are_the_cards_of_the_website`,
`test_a_lever_the_model_refuses_alone_gives_no_effect_and_no_rest`,
`test_the_fund_ratio_gains_more_than_the_fund_alone_because_the_denominator_falls`,
`test_the_saving_of_one_year_is_not_the_gain_of_the_fund`,
`test_the_lines_of_the_card_add_up_in_both_price_bases`, `test_the_federal_contribution_of_26_percent_explains_itself`,
`test_a_better_return_shows_in_the_interest_and_never_hurts`); `tests/test_web_site.py`
(`test_the_years_of_the_effect_follow_the_figure`).

**Festgelegt von:** der KI (Claude).

<a id="l-3-6"></a>

## L-3.6 Unsichere Annahmen mit einem zweiten Wert

**Frage:** Wie zeigt das Modell grosse Annahmen, für die es einen zweiten belegten Wert gibt?

**Entscheid:** Der Basisfall bleibt. Zu jeder grossen unsicheren Annahme führt das Modell den am besten belegten anderen
Wert und rechnet ihn auf Wunsch, allein, mit jeder Reform zusammen und in zwei Gesamtläufen.

1. Eine Annahme kommt dazu, wenn beide Werte einen Beleg mit Fundstelle haben. Werte, Belege und der Monat, seit dem die
   Frage offen ist, stehen in `parameters/assumptions.yaml`; die Regeln sind jene einer Szenariodatei.
2. Eine Alternative ist eine Einstellung wie jeder Regler (`assumption.<kennung>`). Sie gilt darum auch für die Wirkung je
   Einstellung, die Szenariodatei und den Link. Stellt jemand einen Regler derselben Annahme selbst ein, gilt der Regler.
3. Werte, die nur zum Szenario Basis passen (`base_only`), gibt es nur dort: Sie sind am Referenzszenario des BFS gemessen, oder
   «tief» und «hoch» rechnen dort mit eigenen Werten. 0,3 Prozent beim Strukturfaktor ist tiefer als im Szenario Basis
   (0,408), aber höher als in «tief» (0,044).
4. Die Auswahl ist neutral: Sie zeigt auch Alternativen, die den Fonds heben. Gibt es Belege in beide Richtungen, stehen
   beide.
5. Wirkungen zählt niemand zusammen. Wo zwei Annahmen zum Teil dieselbe Lücke beschreiben (`overlap`), steht ein Hinweis.
6. Die Gesamtläufe «vorsichtig» und «günstig» sind je ein eigener Lauf mit allen Alternativen, die den Fonds 2070 senken
   oder heben, und mit nur einer Annahme aus jeder Überschneidung.
7. Ab 5 Prozentpunkten einer Jahresausgabe im Jahr 2070 bekommt eine Annahme eine eigene Karte, kleinere stehen zusammen.

**Begründung:** Eine Prüfung aller Teile des Modells im Dezember 2026 fand Stellen, an denen gute Quellen Verschiedenes
sagen. Wer nur einen Wert sieht, hält die Rechnung für genauer, als sie ist. Wer dagegen den Basisfall je nach Quelle
wechselt, verliert den Vergleich mit dem BSV. Darum bleibt der Basisfall, und der andere Wert ist einen Klick entfernt.

*Persönliche Beiträge.* Selbstständige und Nichterwerbstätige rechnen ihre Beiträge selbst ab. Das waren 2016 2184 und
2025 2110 Millionen Franken. In den Zahlen der Ausgleichskassen sinken jene der Selbstständigen von 2021 bis 2025 um 0,9
Prozent pro Jahr, jene der Nichterwerbstätigen wachsen um 3,0 Prozent. Der zweite Wert hält die ersten bis 2040 in Franken
fest und lässt die anderen um 3 Prozent wachsen, zusammen 0,82 Prozent pro Jahr (@eq-persoenliche-beitraege).

*Stellen.* Prognosen nennen das Wachstum im Mittel eines Jahres. Im Basisfall wächst das Mittel 2026 nur um 0,60 Prozent,
weil die Beschäftigung im Lauf des Jahres 2025 kaum zunahm ([Entscheid C-5.8 (Jahresbeträge aus zwei
Jahresenden)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-8)). Der Abstand zum Pfad des Modells ist
das Verhältnis der beiden Jahresmittel (@eq-stellen-abstand). Die Prognose des Bundes vom Dezember 2026 hebt die Stellen und
senkt die Löhne; nur beides zusammen ist richtig. Ob die zusätzlichen Stellen bleiben, sagt niemand, darum stehen beide
Fälle da.

*Pflege im Alter.* Der Basisfall hält den Betrag der Hilflosenentschädigung je Person und Altersklasse fest ([Entscheid
C-7.1 (Hilflosenentschädigung)](C-7-hilflosenentschaedigung-und-uebrige-ausgaben.md#c-7-1)). Verschiebt sich der Beginn
mit der Lebenserwartung, kostet eine Person von 80 Jahren später so viel wie heute eine jüngere (@eq-pflege-beginn). Die
Beträge der Jahre 2013 bis 2023 passen im Mittel am besten zur halben Verschiebung.

*Übrige Annahmen.* Sie brauchen keine neue Formel; die Begründung jedes Werts steht in `parameters/assumptions.yaml`.

**Quellen:**

- `compenswiss_jahresbericht_2017`, S. 26, und `compenswiss_geschaeftsbericht_2025`, S. 72: persönliche Beiträge der AHV
  2016, 2017, 2024 und 2025.
- `bsv_ahv_beitraege_2021_2025`, Blatt «2021 - 2025»: Anteile der Selbstständigen und der Nichterwerbstätigen.
- `seco_konjunkturprognose_2026_12`, Zeile «Vollzeitäquivalente Beschäftigung», und `efv_eckwerte_2026_12`, Zeilen
  «Konsumentenpreise (LIK)» und «Lohnwachstum (SLI)».
- `bsv_fp_2026_exogene_annahmen`, S. 1, Zeile «Veränderung Erwerbsbevölkerung in VZÄ».
- `bfs_ahv_hilflosenentschaedigung_alter`: Summe der Leistungen nach Altersklasse.
- Alle weiteren mit Fundstelle in `parameters/assumptions.yaml`.

**Verworfene Alternativen:**

- Die Annahmen nur in einem Bericht nennen: Niemand kann nachrechnen, was sie mit einer Reform zusammen bewirken.
- Je Annahme eine Szenariodatei: lässt sich auf der Webseite nicht mit Reglern und Reformen verbinden.
- Den Basisfall auf den jeweils neusten Wert stellen: Die Annahmen des BSV vom Juli 2026 gehören zusammen, und die Prognosen
  des Bundes änderten sich 2026 zweimal.
- Eine Spanne aus der Summe der Wirkungen: zählt Überschneidungen doppelt und ist keine Rechnung des Modells.
- Die Prognose der Stellen auf den Bestand am Jahresende anwenden: Der Bestand wächst 2026 im Basisfall um 1,03 Prozent, das
  Jahresmittel um 0,60; die Prognose gilt für das Mittel.
- Den Gewinn an Lebenszeit beim Referenzalter messen: Er sinkt, wenn das Referenzalter steigt, obwohl niemand kürzer lebt.

**Wirkung:** keine auf den Basisfall, er rechnet bitgleich. Fonds in Prozent der Ausgaben eines Jahres, in Klammern der
Unterschied zum Basisfall in Prozentpunkten, und das Jahr, in dem das Geld im Fonds aufgebraucht ist
(`scripts/unsichere_annahmen.py`):

<!-- Tabelle aus scripts/unsichere_annahmen.py -->

| Annahme | Zweiter Wert | 2030 | 2040 | 2050 | 2070 | Aufgebraucht |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Basisfall |  | 87,2 | 29,8 | −15,2 | −111,8 | 2045 |
| `neue_renten` | `lang` | 87,0 (−0,2) | 27,2 (−2,6) | −24,1 (−8,9) | −144,1 (−32,3) | 2043 |
| `neue_renten` | `kurz` | 87,6 (+0,4) | 35,0 (+5,2) | 3,1 (+18,3) | −44,6 (+67,2) | 2048 |
| `strukturfaktor` | `tiefer` | 87,2 (0,0) | 29,8 (0,0) | −19,7 (−4,5) | −150,6 (−38,8) | 2044 |
| `selbststaendige` | `eigener_weg` | 86,4 (−0,8) | 22,7 (−7,1) | −31,7 (−16,5) | −150,4 (−38,5) | 2042 |
| `stellen_2026` | `bund_dezember` | 89,2 (+2,0) | 38,6 (+8,8) | 1,1 (+16,3) | −77,2 (+34,6) | 2048 |
| `stellen_2026` | `bund_dezember_voruebergehend` | 88,5 (+1,2) | 30,3 (+0,6) | −15,4 (−0,3) | −113,7 (−1,8) | 2045 |
| `stellen_2026` | `bsv` | 86,8 (−0,4) | 27,8 (−1,9) | −18,8 (−3,6) | −119,4 (−7,5) | 2044 |
| `mehrwertsteuer` | `langsamer` | 87,2 (0,0) | 29,8 (0,0) | −18,6 (−3,4) | −141,3 (−29,5) | 2044 |
| `bevoelkerung` | `eurostat` | 87,4 (+0,2) | 31,2 (+1,5) | −8,0 (+7,2) | −88,8 (+23,0) | 2045 |
| `stellen_2025` | `betriebe` | 88,7 (+1,5) | 34,3 (+4,5) | −7,2 (+8,0) | −95,7 (+16,1) | 2046 |
| `schuldzins` | `bund` | 87,2 (0,0) | 29,8 (0,0) | −14,4 (+0,8) | −101,3 (+10,5) | 2045 |
| `pflege` | `halb` | 87,3 (+0,1) | 30,4 (+0,6) | −13,7 (+1,5) | −107,0 (+4,8) | 2045 |
| `pflege` | `ganz` | 87,5 (+0,2) | 31,0 (+1,2) | −12,2 (+3,0) | −102,7 (+9,1) | 2045 |
| `zins_der_iv` | `ein_prozent` | 86,5 (−0,7) | 27,5 (−2,2) | −18,8 (−3,6) | −118,0 (−6,1) | 2044 |
| `rendite` | `tiefer` | 85,5 (−1,7) | 26,4 (−3,4) | −18,8 (−3,6) | −116,2 (−4,3) | 2044 |
| `spielbanken` | `fest` | 87,2 (0,0) | 29,8 (0,0) | −15,7 (−0,5) | −115,8 (−4,0) | 2044 |
| mehrere zugleich | `vorsichtig` | 84,2 (−3,1) | 19,9 (−9,9) | −42,9 (−27,7) | −232,2 (−120,4) | 2042 |
| mehrere zugleich | `guenstig` | 90,0 (+2,8) | 46,6 (+16,9) | 30,3 (+45,5) | 24,3 (+136,1) | nie |

**Im Modell:** `parameters/assumptions.yaml`; neue Parameter `personal_contribution_share`, `personal_contribution_link_year`,
`personal_contribution_growth`, `labour_volume_deviation` und `helplessness_onset_shift`; Gleichungen
@eq-persoenliche-beitraege, @eq-stellen-abstand und @eq-pflege-beginn im Kapitel «Unsicherheit», Abschnitt «Unsichere
Annahmen»; Code: `src/ahv_model/assumptions.py` (`load_assumptions`, `overrides_of`), `src/ahv_model/web_assumptions.py`,
`src/ahv_model/labour/income.py` (`personal_contribution_factor`), `src/ahv_model/benefits/other_expenditure.py`
(`later_onset`). Texte: `web/texts/de/unsicher.yaml`; Export: `daten/unsicher.json`; Abschnitt im Rechner:
`web/static/js/unsicher.js`.

**Regler:** ja, als Wahl zwischen dem Wert des Basisfalls und dem zweiten Wert. Die neuen Parameter haben keinen eigenen
Regler auf der Webseite. In Szenariodateien sind sie frei, ausser dem gemessenen Anteil `personal_contribution_share`.

**Geprüft:** `tests/test_assumptions.py` (Werte aus den Quellen nachgerechnet, Basisfall unverändert, jede Alternative wirkt,
Gesamtläufe ohne Doppelzählung, Tabelle oben gleich dem Lauf). Drei Rechenwege mit einer unabhängigen Rechnung ausserhalb des
Modells verglichen (persönliche Beiträge, Pflege, Beschäftigung 2025), Abweichung höchstens 0,2 Punkte im Jahr 2070.
`tests/test_web_varianten.py`: Eine andere Annahme bleibt in Link und Datei erhalten und fällt mit «tief» und «hoch» weg, wo
sie nur zum Szenario Basis passt.

**Festgelegt von:** der KI (Claude).

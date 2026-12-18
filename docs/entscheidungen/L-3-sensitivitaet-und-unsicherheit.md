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
- **Reale Rendite 1 bis 3 Prozent:** 2 Prozent des BSV ±1 Prozentpunkt; der Realzins der EFV (1,4 Prozent) liegt darin.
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
+82,6 und −185,2 (reale Rendite) und −1’641,0 und +1’299,1 Prozentpunkten einer Jahresausgabe (Strukturfaktor); die
Rangfolge steht in [Entscheid L-3.2 (Grösste Hebel)](L-3-sensitivitaet-und-unsicherheit.md#l-3-2) (Kapitel
«Unsicherheit», Tabelle der Sensitivität, erzeugt von `uv run ahv build-docs`).

**Im Modell:** Datei `parameters/sensitivity.yaml` (Bandbreiten `fertility`, `mortality_decline`, `migration`,
`real_wage`, `structural_factor`, `inflation`, `real_return`, `vat_ratio_trend`, `new_pension_elasticity`,
`commuter_pension_lag`); Parameter `mortality_decline_scale`; Gleichung @eq-tornado im Kapitel «Unsicherheit»;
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
   `docs/_variables.yml`): Am stärksten wirkt die Lebenserwartung der Szenarien des BFS, unter den eigenen Annahmen
   nach dem Horizont der Strukturfaktor nach 2040. Massgebend ist die Rechnung, nicht dieses Beispiel.

**Begründung:** Eine Rangfolge von Hand veraltete mit jeder Änderung einer Annahme. Aus derselben Tabelle gerechnet,
die der Bericht zeigt, stimmt sie immer
([Entscheid G-4.6 (Jede Zahl aus einem Lauf)](G-4-pruefung-und-freigabe.md#g-4-6)). Der Fonds 2130 sammelt alle
Wirkungen über 90 Jahre und unterscheidet die Hebel darum am deutlichsten; das Umlageergebnis 2100 zeigt der Tornado
daneben.

Zwei Superlative stehen getrennt, weil sie Verschiedenes sagen. Im heutigen Lauf ist der grösste Hebel die
Lebenserwartung der Szenarien «tief» und «hoch» des BFS, eine amtliche Komponente ab 2026 und keine eigene Annahme.
Unter den eigenen Annahmen nach dem Horizont wirkt dort der Strukturfaktor nach 2040 am stärksten
([Entscheid B-1.4 (Strukturfaktor nach 2040)](B-1-loehne.md#b-1-4)); bei ihm zählt die eigene Wahl am meisten. Ändert
sich eine Annahme, nennt der Text über die Variablen den neuen Hebel. Die Lebenserwartung der Referenz liegt 2100
unter jener von UNO und Eurostat, und die Periodensterbetafeln 2023 des BFS steigen nach 2055 schneller; für die AHV
ist die Referenz damit eher günstig
([Entscheid L-2.4 (Vergleichsläufe zur Lebenserwartung)](L-2-alternative-parametersaetze.md#l-2-4)).

**Quellen:** keine amtliche Quelle; Grundlage ist die Tabelle der Sensitivität
([Entscheid L-3.1 (Bandbreiten der Sensitivität)](L-3-sensitivitaet-und-unsicherheit.md#l-3-1)).

**Verworfene Alternativen:**

- Eine Rangfolge von Hand im Text: veraltete still mit jeder Änderung.
- Nur ein Superlativ: verdeckte, dass der grösste Hebel amtlich ist und nicht aus einer eigenen Annahme kommt.
- Rangfolge nach dem Umlageergebnis eines Jahres: sammelt weniger Wirkung als der Fonds; der Tornado zeigt es trotzdem.

**Wirkung:** Im heutigen Lauf wirkt auf den Fonds 2130 die Lebenserwartung (BFS tief und hoch) mit +1’746,3 und
−1’285,8, der Strukturfaktor nach 2040 mit −1’641,0 und +1’299,1 und das reale Lohnwachstum nach 2040 mit −1’124,0
und +806,9 Prozentpunkten einer Jahresausgabe; das sind die drei breitesten Spannweiten (Kapitel «Unsicherheit»,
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

**Wirkung:** Von 2040 bis 2130 steigt das Umlageergebnis im Referenzszenario von −4,0 auf 11,4 Prozent der Ausgaben
(+15,4 Prozentpunkte). Die Demografie senkt es um 24,4 Prozentpunkte, der Strukturfaktor hebt es um 27,5, der
Mischindex um 14,4, die Mehrwertsteuer um 1,6; Rentenhöhe, Hinterlassene und übrige Ausgaben senken es um 3,7 (Kapitel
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
([Entscheid L-3.3 (Zerlegung des Umlageergebnisses)](L-3-sensitivitaet-und-unsicherheit.md#l-3-3)); die verfehlten
Schwellen der Prüfung an der Vergangenheit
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

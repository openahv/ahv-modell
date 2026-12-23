# L-2 Alternative Parametersätze

Teil von [L Langfrist und Szenarien](README.md#l-langfrist-und-szenarien). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Neben den drei Szenarien des BFS rechnet das
Modell markierte Parametersätze, die einzelne Annahmen ersetzen. Diese Entscheide legen fest, wie ihre Wirkung gezeigt
wird und welche Sätze es zur Geburtenziffer und zur Lebenserwartung gibt. Weitere Sätze gehören zu ihren Modellteilen,
etwa der Strukturfaktor ([Entscheid B-1.4 (Strukturfaktor nach 2040)](B-1-loehne.md#b-1-4)) oder die Mehrwertsteuer
([D-1 Einnahmen](D-1-einnahmen.md)).

<a id="l-2-1"></a>

## L-2.1 Wirkung der Parametersätze und Tabelle «Alle Annahmen»

**Frage:** Wie wird die Wirkung eines alternativen Parametersatzes gezeigt, und wo sieht man alle Annahmen mit ihren
Alternativen?

**Entscheid:** Die Wirkung eines Satzes wird gegen das Szenario gerechnet, von dem er ausgeht, und die Tabelle «Alle
Annahmen» nennt für jede Annahme ihre Alternativen.

1. Gezeigt wird die Wirkung auf Umlageergebnis und Fonds 2040, 2070 und 2130.
2. Die Kernzahlen jedes Satzes stehen mit der Differenz zum Ausgangsszenario auf der Seite
   [Kernzahlen der Läufe](kernzahlen.md).
3. Alternativen sind die Werte «tief» und «hoch» einer Annahme, die Bandbreiten der Sensitivität, die Szenariodateien
   und einzelne Varianten; die zwei Kalibrierungsfaktoren stehen mit dem Wert 1.
4. Die Tabelle nennt zu jeder Alternative ihre Wirkung. Hat eine Annahme keine Alternative, nennt der Parameter den
   Grund im Feld `no_alternative`.

**Begründung:** Ein Satz enthält nur seine Abweichungen von einem Szenario des BFS (`based_on`). Seine Wirkung ist darum
der Unterschied zu genau diesem Szenario: «Geburtenrate alternativ, hoch» geht von «BFS hoch» aus und wird mit «BFS hoch»
verglichen. Gegen die Basis gerechnet, mischte sich der Unterschied der Szenarien in die Wirkung der Annahme.
Umlageergebnis und Fonds sind die Kennzahlen, an denen die Finanzierung der AHV hängt
([Entscheid D-3.1 (Kennzahlen)](D-3-kennzahlen.md#d-3-1)); die Beiträge allein übersähen jede Wirkung auf die
Ausgaben. Die Jahre 2040 (Ende der Annahmen des BSV), 2070 und 2130 zeigen kurze, mittlere und lange Frist.

Die Tabelle «Alle Annahmen» im Kapitel «Unklarheiten und Streitpunkte» macht jede eigene Annahme an einer Stelle
prüfbar: Wert, Einheit, wer sie festgelegt hat, Entscheid, Alternativen mit Quelle und Wirkung
([Entscheid L-3.4 (Unklarheiten und Streitpunkte)](L-3-sensitivitaet-und-unsicherheit.md#l-3-4)). Sie entsteht aus den
Parameterdateien; wer eine Annahme oder einen Satz hinzufügt, erweitert damit die Tabelle. Die Kalibrierungsfaktoren fehlen in
der Sensitivität ([Entscheid L-3.1 (Bandbreiten der Sensitivität)](L-3-sensitivitaet-und-unsicherheit.md#l-3-1)); ihre
Wirkung steht darum hier, mit dem Wert 1 als Alternative.

**Quellen:** keine amtliche Quelle; Grundlage sind die Parameterdateien `parameters/base.yaml`,
`parameters/sensitivity.yaml` und `parameters/scenarios/`.

**Verworfene Alternativen:**

- Jeden Satz gegen die Basis rechnen: Für Sätze, die von «tief» oder «hoch» ausgehen, mischte sich der Unterschied der
  Szenarien in die Wirkung.
- Nur die Wirkung auf die Beiträge zeigen: übersähe die Wirkung auf Ausgaben, Umlageergebnis und Fonds.
- Alternativen nur im Text beschreiben: nicht vollständig prüfbar, und Zahlen ohne Lauf wären nicht nachvollziehbar.

**Wirkung:** Ohne Wirkung auf die Ergebnisse; der Entscheid legt fest, wie Wirkungen gezeigt werden. Beispiel: Der Satz
«Geburtenrate alternativ, tief» senkt gegenüber «BFS tief» das Umlageergebnis 2070 und 2130 um 1,5 und 2,1 und den Fonds
um 26,7 und 419,4 Prozentpunkte der Ausgaben (Kapitel «Unklarheiten und Streitpunkte», Tabelle der Parametersätze,
erzeugt von `uv run ahv build-docs`).

**Im Modell:** Feld `based_on` jeder Szenariodatei, Feld `no_alternative` der Parameter; Funktionen `alternatives`,
`assumptions_table` und `scenario_files_table` in `src/ahv_model/docs_build.py`, `cases_table` und `variant_scenario` in
`src/ahv_model/docs_longterm.py`; das Skript `scripts/kernzahlen_entscheide.py` schreibt die Kernzahlen.

**Regler:** nein; es geht um die Darstellung.

**Geprüft:** `tests/test_presentation.py`, Test `test_build_docs_writes_tables_chart_and_numbers` (ein Satz, der von
«hoch» ausgeht, wird mit «BFS hoch» verglichen; jede Annahme nennt Alternativen oder den Grund);
`tests/test_kernzahlen.py`, Test `test_page_matches_a_new_run`; `tests/test_longterm.py`, Test
`test_every_additional_set_is_in_the_table_of_additional_sets`.

**Festgelegt von:** der KI (Claude).

<a id="l-2-2"></a>

## L-2.2 Geburtenrate alternativ

**Frage:** Was, wenn die Geburtenziffer in jedem Szenario auf einem festen Wert unter dem Pfad des Bundesamts für
Statistik (BFS) bleibt, und wie bleibt dabei die Rangfolge der Szenarien erhalten?

**Entscheid:** Ein markierter Satz je Szenario setzt die zusammengefasste Geburtenziffer ab 2026 fest: 1,28 mit der
Referenz, 1,15 mit «tief» und 1,40 mit «hoch».

1. Je Szenario eine eigene Datei mit `based_on`; 2025 bleibt der beobachtete Wert 1,28.
2. Der Wert gilt auch nach 2055; der Satz ändert darum auch die Fortsetzung.

**Begründung:** Die Geburtenziffer der Schweiz ist seit zehn Jahren gesunken und lag 2025 bei 1,28. Die Referenz des BFS
nimmt 1,40 bis 1,42 an, das Szenario «hoch» 1,53 bis 1,57, das Szenario «tief» 1,25 bis 1,28. Ein Arbeitspapier der EFV
hält höhere Geburtenraten in entwickelten Ländern für eher unwahrscheinlich. Es sagt aber auch, dass die Geburtenziffer die Kinderzahl
unterschätzt, solange Geburten in ein höheres Alter verschoben werden. Frauen mit Jahrgang 1988 bekommen nach dieser Schätzung im Mittel 1,54 Kinder. Andere Stellen haben ihre Annahmen zuletzt
gesenkt: Kanada auf 1,35 (vorher 1,54), die USA auf 1,75 (vorher 1,90); Grossbritannien rechnet mit 1,42. Der Satz zeigt
darum, was es heisst, wenn die beobachtete Geburtenziffer bleibt. Mit der Referenz ist das 1,28, der Ist-Wert. Mit
«tief» ist es 1,15, der Wert der Variante «tiefere Fertilität» von Eurostat für die Schweiz 2055. Mit «hoch» ist es
1,40, der Wert der Referenz des BFS. So bleibt die Rangfolge der Szenarien erhalten, und jede Variante liegt unter ihrem
Szenario.

Je Szenario braucht es eine eigene Datei, weil eine Szenariodatei genau ein `based_on` hat
([Entscheid Q-2.5 (Szenariodateien)](Q-2-parameter.md#q-2-5)). Weil der Satz einen amtlichen Wert durch eine eigene
Annahme ersetzt, gilt die Geburtenziffer in keinem Jahr mehr als amtlich, und die Fortsetzung nach 2055 ändert sich mit.

**Quellen:**

- `bfs_geburten_geburtenziffer` (BFS, Lebendgeburten und zusammengefasste Geburtenziffer 1960–2025), Fundstelle:
  Blatt «2020-2025», Zelle G25 (2025: 1,28).
- `efv_wp30_geburtenraten_2026` (EFV, Working Paper Nr. 30 zu niedrigen Geburtenraten), Fundstelle: S. 41,
  Abschnitt 6.2, erster Satz; S. 12 (Aufschub der Geburten, Jahrgang 1988).
- `cpp_actuarial_report_32` (Office of the Chief Actuary Kanada), Fundstelle: S. 19, Tabelle 1, Zeile «Total fertility
  rate».
- `ssa_demographic_assumptions_2026` (Social Security Administration), Fundstelle: «Demography, Page 4», Zeile
  «Ultimate annual total fertility rate for years 2050 and later».
- `ons_npp_2024_fertility` (Office for National Statistics), Fundstelle: Abschnitt 3; Tabelle 2, Zeile «United Kingdom».
- `eurostat_europop_2025_geburtenziffer` (Eurostat, EUROPOP2025), Fundstelle: Projektion LFRT, Jahr 2055 (1,15).
- `bfs_szenarien_2025_ziffern` (BFS), Fundstelle: zusammengefasste Geburtenziffer je Szenario 2025 bis 2055.

**Verworfene Alternativen:**

- Ein Satz mit Werten für alle drei Szenarien: Eine Szenariodatei hat genau ein `based_on`; eine Änderung des Schemas
  bräuchte einen eigenen Entscheid.
- Die beobachtete 1,28 in allen drei Szenarien: höbe die Rangfolge der Szenarien auf, weil «tief» dann über seinem
  eigenen Wert läge.
- Der Satz als Basis: Die Szenarien des BFS sind die amtliche Grundlage; der Satz zeigt eine Alternative.

**Wirkung:** Mit der Referenz liegt der Fonds 2070 um 46’765 Mio. Franken und 2130 um 1’615’734 Mio. Franken unter dem
Basisfall (−28,8 und −349,0 Prozentpunkte einer Jahresausgabe;
[Kernzahlen der Läufe](kernzahlen.md#geburtenrate_alternativ_basis), Datei `geburtenrate_alternativ_basis.yaml`).
Gegenüber ihrem Szenario senkt die Variante «tief» den Fonds 2130 um 419,4 Prozentpunkte
([Kernzahlen](kernzahlen.md#geburtenrate_alternativ_tief)) und die Variante «hoch» um 333,6 Prozentpunkte
([Kernzahlen](kernzahlen.md#geburtenrate_alternativ_hoch)). Weniger Geburten senken Jahrzehnte
später auch die Erziehungsgutschriften der Neurenten
([Entscheid C-3.10 (Gutschriften folgen der Geburtenziffer)](C-3-hoehe-der-altersrenten.md#c-3-10)) und die Kinderrenten
([Entscheid C-2.10](C-2-hinterlassenen-und-kinderrenten.md#c-2-10)). Die Bevölkerung von 20 bis 64 Jahren liegt mit der Referenz
2070 bei 5’851’000 statt 6’032’000 Personen (Kapitel «Unsicherheit», Tabelle der Sätze, erzeugt von
`uv run ahv build-docs`).

**Im Modell:** Dateien `parameters/scenarios/geburtenrate_alternativ_basis.yaml`, `geburtenrate_alternativ_tief.yaml`
und `geburtenrate_alternativ_hoch.yaml`, je mit Abweichungen von `total_fertility_rate` und
`total_fertility_rate_after_2055`.

**Regler:** nein; der Satz ist eine Szenariodatei. Denselben Wert erreicht man mit dem Regler `total_fertility_rate`
(0,8 bis 2,5) zusammen mit `total_fertility_rate_after_2055`.

**Geprüft:** `tests/test_longterm.py`, Tests `test_alternative_birth_rate_is_constant_from_2026_and_changes_nothing_else`
und `test_fewer_births_mean_fewer_people_aged_20_to_64_in_2070`; `tests/test_kernzahlen.py`, Test
`test_page_matches_a_new_run`; `uv run ahv check` prüft die Dateien.

**Festgelegt von:** der KI (Claude).

<a id="l-2-3"></a>

## L-2.3 Erholung der Geburtenziffer

**Frage:** Was, wenn sich die Geburtenziffer langfristig erholt?

**Entscheid:** Ein Satz «Erholung» lässt die Geburtenziffer von 1,28 im Jahr 2026 linear auf 1,55 im Jahr 2100 steigen
und danach fest bleiben, zwischen den Werten von Eurostat (1,54) und den Vereinten Nationen (UNO, 1,58) für die Schweiz
2100.

1. Der Satz geht von der Referenz aus.
2. Die Gerade ist $1{,}28 + 0{,}27 \cdot (t - 2026) / 74$; sie läuft über den Horizont 2055 hinweg ohne Knick.

**Begründung:** Eurostat und die UNO erwarten für die Schweiz eine leichte Erholung der Geburtenziffer: Eurostat bis
2100 auf 1,54, die UNO in der mittleren Variante auf 1,58. Der Satz zeigt diese Sicht neben der Referenz des BFS und
neben dem Satz, der die heutige Geburtenziffer festhält
([Entscheid L-2.2 (Geburtenrate alternativ)](L-2-alternative-parametersaetze.md#l-2-2)). Er beginnt beim beobachteten
Wert 1,28, damit er an die Gegenwart anschliesst, und erreicht 2100 einen Wert zwischen den beiden Vergleichsquellen.
Weil er bei 1,28 beginnt, liegt er bis etwa 2064 unter der Referenz (1,40 bis 1,42) und erst danach darüber; das prägt
seine Wirkung. UNO und Eurostat sind Vergleichswerte ohne amtlichen Herausgeber
([Entscheid Q-1.8 (Vergleichszahlen aus dem Ausland und der Forschung)](Q-1-quellen.md#q-1-8)); der Satz ist darum
eine Alternative, nicht die Basis.

**Quellen:**

- `eurostat_europop_2025_geburtenziffer` (Eurostat, EUROPOP2025), Fundstelle: Projektion BSL, Jahr 2100 (1,53555).
- `un_wpp_2024` (Vereinte Nationen, World Population Prospects 2024), Fundstelle: Zeile «Switzerland», Variante
  «Medium», Jahr 2100, Spalte «TFR» (1,5771).
- `bfs_geburten_geburtenziffer` (BFS), Fundstelle: Blatt «2020-2025», Zelle G25 (2025: 1,28).

**Verworfene Alternativen:**

- Erholung auf den Wert der UNO (1,58) oder von Eurostat (1,54) allein: Der Satz liegt bewusst zwischen beiden
  Vergleichsquellen.
- Erholung bis zum Ersatzniveau von rund 2,1: Keine Vergleichsquelle erwartet das.
- Eine schnellere Erholung, etwa bis 2055: ohne Quelle; beide Vergleichsquellen rechnen mit einem langsamen Anstieg bis
  2100.

**Wirkung:** Der Fonds 2130 liegt um 266’550 Mio. Franken unter dem Basisfall (−56,5 Prozentpunkte einer Jahresausgabe),
weil die Geburtenziffer bis gegen 2064 unter der Referenz liegt; das Umlageergebnis 2130 liegt dagegen um 13’031 Mio.
Franken höher, weil später mehr Menschen im Erwerbsalter sind ([Kernzahlen der Läufe](kernzahlen.md#geburtenrate_erholung),
Datei `geburtenrate_erholung.yaml`).

**Im Modell:** Datei `parameters/scenarios/geburtenrate_erholung.yaml` mit Abweichungen von `total_fertility_rate`
(bis 2055) und `total_fertility_rate_after_2055` (ab 2056).

**Regler:** nein; der Satz ist eine Szenariodatei mit einem Zeitpfad.

**Geprüft:** `tests/test_longterm.py`, Test `test_recovery_rises_linearly_from_1_28_in_2026_to_1_55_in_2100_and_stays`;
`tests/test_kernzahlen.py`, Test `test_page_matches_a_new_run`.

**Festgelegt von:** der KI (Claude).

<a id="l-2-4"></a>

## L-2.4 Vergleichsläufe zur Lebenserwartung

**Frage:** Wie stark hängt das Ergebnis an der Regel für die Lebenserwartung nach dem amtlichen Horizont?

**Entscheid:** Vier Vergleichsläufe zeigen andere Regeln: Lebenserwartung als Gerade, Zuwachs wie bei den Vereinten
Nationen (UNO) und Eurostat, Zuwachs der Periodensterbetafeln 2023 des Bundesamts für Statistik (BFS) und Untergrenze
der Sterblichkeit von 0,5.

1. Gerade: Die Lebenserwartung steuert bis 2130, nach 2075 mit dem mittleren Zuwachs 2065 bis 2075.
2. UNO und Eurostat: nach 2075 plus 0,1 Jahre pro Jahr.
3. Periodensterbetafeln: ab 2055 der Zuwachs der Tafeln, aufgesetzt auf den Pfad der Referenz, nicht ihr Niveau.
4. Untergrenze der Sterblichkeit ab 105 Jahren 0,5 statt 0,4.

**Begründung:** Die Regel nach 2075, feste Rückgangsraten je Alter
([Entscheid A-3.6 (Sterblichkeit nach 2075: feste Rückgangsraten)](A-3-nach-dem-amtlichen-horizont.md#a-3-6)), und
die Untergrenze der Ältesten ([Entscheid A-3.7 (Sterblichkeit der Hochaltrigen)](A-3-nach-dem-amtlichen-horizont.md#a-3-7))
sind eigene Annahmen. Wie viel an ihnen hängt, zeigen Läufe mit den naheliegenden anderen Regeln:

- **Gerade.** Die Lebenserwartung als Gerade fortzuschreiben, ist die einfachste Alternative; sie lässt im Szenario
  «hoch» die Sterblichkeit der Ältesten weit unter jede Tafel fallen und bleibt darum nur Vergleich.
- **Zuwachs wie UNO und Eurostat.** Beide schreiben die Lebenserwartung der Schweiz nach 2055 weiter fort, leicht
  abgeflacht: 2055 bis 2100 Eurostat 0,09 bis 0,10, die UNO 0,11 Jahre pro Jahr. Der Lauf nimmt rund 0,1 Jahre pro Jahr.
- **Periodensterbetafeln 2023 des BFS.** Das BFS publiziert in einem anderen Modell Tafeln bis 2150. Der Lauf übernimmt
  ihren Zuwachs ab 2055 und setzt ihn auf den Pfad der Referenz. Ihr Niveau zu nehmen, gäbe 2056 einen Sprung gegen den
  amtlichen Pfad.
- **Untergrenze 0,5.** Sie liegt näher am Plateau, das die Forschung findet (rund 0,48 bis 0,51).

Die Lebenserwartung der Referenz liegt 2100 unter jener von UNO und Eurostat, und die Periodensterbetafeln des BFS
steigen nach 2055 schneller. Für die AHV ist die Referenz damit eher günstig; die Läufe zeigen, wie viel das ausmacht.

**Quellen:**

- `un_wpp_2024` (Vereinte Nationen, World Population Prospects 2024), Fundstelle: Zeilen «Switzerland», Variante
  «Medium», 2055 und 2100, Spalte «LEx» (0,109 Jahre pro Jahr).
- `eurostat_europop_2025_lebenserwartung` (Eurostat, EUROPOP2025), Fundstelle: Alter «Y_LT1», Männer und Frauen, 2055 und
  2100 (0,098 und 0,089 Jahre pro Jahr).
- `bfs_periodensterbetafeln_2023` (BFS, Periodensterbetafeln für die Schweiz 1876–2150), Fundstelle: Geschlecht, Alter
  «0 Jahre», «Lebenserwartung (ex)», Jahre 2055 bis 2130.
- `barbi_2018_plateau` und `belzile_2021_extreme_age` (Forschung zum Plateau der Sterblichkeit), Fundstelle: wie in
  [Entscheid A-3.7 (Sterblichkeit der Hochaltrigen)](A-3-nach-dem-amtlichen-horizont.md#a-3-7).

**Verworfene Alternativen:**

- Niveau der Periodensterbetafeln ab 2056: gäbe 2056 einen Sprung gegen den amtlichen Pfad des BFS.
- Eine der Alternativen als Basis: Die Raten der Tafeln des BFS bleiben die Grundlage; die Alternativen sind Vergleich.
- Die Periodensterbetafeln nur erwähnen, ohne Lauf: Ihre Wirkung wäre nicht beziffert.

**Wirkung:** Gegenüber dem Basisfall liegt der Fonds 2130 mit der Geraden um 91’066 Mio. Franken tiefer (−17,7
Prozentpunkte einer Jahresausgabe), mit dem Zuwachs wie UNO und Eurostat um 917’636 Mio. Franken (−166,1), mit dem
Zuwachs der Periodensterbetafeln um 1’501’746 Mio. Franken (−280,0); mit der Untergrenze 0,5 liegt er um 4’438 Mio.
Franken höher (+0,9) ([Kernzahlen der Läufe](kernzahlen.md#lebenserwartung_gerade),
[UNO und Eurostat](kernzahlen.md#lebenserwartung_uno_eurostat),
[Periodensterbetafeln](kernzahlen.md#lebenserwartung_bfs_periodentafeln),
[Untergrenze 0,5](kernzahlen.md#sterblichkeit_plateau_0_5)). Die Lebenserwartung bei Geburt 2130 liegt in diesen Läufen
bei 90,0 und 92,6, 92,3 und 95,2, 92,1 und 94,0 sowie 89,8 und 92,3 Jahren (Männer und Frauen), in der Referenz bei
89,8 und 92,3 (Kapitel «Unklarheiten und Streitpunkte», Abschnitt «Langfrist: Demografie nach dem Horizont», erzeugt
von `uv run ahv build-docs`).

**Im Modell:** Dateien `parameters/scenarios/lebenserwartung_gerade.yaml`, `lebenserwartung_uno_eurostat.yaml`,
`lebenserwartung_bfs_periodentafeln.yaml` und `sterblichkeit_plateau_0_5.yaml` (Abweichungen von
`mortality_decline_constant_from`, `life_expectancy_at_birth_men_after_2055`,
`life_expectancy_at_birth_women_after_2055` und `mortality_plateau`); das Skript
`scripts/vergleich_periodensterbetafeln.py` schreibt die Datei der Periodensterbetafeln aus dem Würfel (der
Datentabelle) des BFS.

**Regler:** nein; die Läufe sind Szenariodateien. Ähnliche Fragen beantworten die Regler
`mortality_decline_constant_from` (2131 heisst: die Lebenserwartung steuert bis 2130) und `mortality_plateau`.

**Geprüft:** `tests/test_longterm.py`, Tests `test_the_straight_line_reproduces_the_linear_rule` (mit
`mortality_decline_constant_from` = 2131 folgt die Lebenserwartung bis 2130 ihrer Geraden) und
`test_un_eurostat_run_adds_a_tenth_of_a_year_per_year_after_2075`; `tests/test_kernzahlen.py`, Test
`test_page_matches_a_new_run`.

**Festgelegt von:** der KI (Claude).

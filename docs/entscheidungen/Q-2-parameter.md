# Q-2 Parameter

Teil von [Q Quellen und Daten](README.md#q-quellen-und-daten). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Jede Annahme des Modells ist ein Parameter in
`parameters/base.yaml`, mit Quelle, Einheit, Szenariowerten und Reglerbereich. Diese Entscheide regeln die Arten von
Parametern, wie Werte und Zeitpfade geschrieben sind, wo Tief und Hoch stehen, was zusätzliche Parametersätze dürfen,
wie amtliche Reihen nach ihrem Horizont weitergehen, wie Annahmen markiert sind und welche Grenzen die Regler haben.

<a id="q-2-1"></a>

## Q-2.1 Arten von Parametern

**Frage:** Welche Arten von Parametern gibt es, und was muss jede Art belegen?

**Entscheid:** Ein Parameter ist amtlich (`official`), eine Annahme (`assumption`) oder eine Kalibrierung
(`calibration`), und Annahmen und Kalibrierungen brauchen einen Entscheid, der sie begründet.

1. `official`: Jeder Wert (Basis, Tief, Hoch) hat eine amtliche Quelle; eine Publikation trägt einen amtlichen Wert nur
   mit ihrer Originaldatei und Prüfsumme.
2. Gesetzliche Werte sind amtliche Parameter mit einer Quelle der Art Gesetz.
3. `assumption` und `calibration` zitieren einen Entscheid als Quelle; Kalibrierungen werden immer ausgewiesen.
4. Im Rechencode stehen nur mathematische Konstanten und Umrechnungen.
5. Tabellen nach Alter enthalten nur amtliche Werte ([Entscheid Q-2.8 (Altersprofile als Tabellen)](Q-2-parameter.md#q-2-8)).

**Begründung:** Wer eine Zahl des Modells liest, muss sofort sehen, ob sie vom Bund stammt oder ob das Modell sie
setzt. Die Art sagt das. Damit ein eigener Wert nie als «amtlich» erscheint, verlangt die Art `official` für jeden
einzelnen Wert eine amtliche Fundstelle: Es genügt nicht, dass die Basis amtlich ist, wenn Tief, Hoch oder eine
Fortsetzung selbst gesetzt sind. Ein Bericht als PDF trägt einen amtlichen Wert nur mit seiner Originaldatei, weil das
Amt die Datei sonst still ersetzen könnte.

Gesetzliche Werte wie Beitragssätze oder der Bundesbeitrag stehen nicht im Code, sondern als amtliche Parameter mit dem
Artikel des Gesetzes. So lassen sie sich per Szenariodatei ändern, etwa für eine Reform, und jede Person sieht, woher
sie kommen. Auch scheinbar feste Zahlen wie das Geschlechterverhältnis bei der Geburt sind Parameter mit Fundstelle. Im
Code bleiben nur Zahlen wie 12 Monate pro Jahr oder 100 für Prozent. Eine Kalibrierung gleicht das Modell im Basisjahr
an die Rechnung an; sie ist eigens ausgewiesen, damit niemand sie für eine Annahme über die Zukunft hält
([Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4)).

**Quellen:** keine amtliche Quelle für die Regel; Beispiele: `ahvg_2026` (AHVG, Art. 5 Abs. 1, Art. 8, Art. 13 für die
Beitragssätze) und `bfs_szenarien_2025_altersklassen` (Bevölkerungsszenarien des BFS) als amtliche Quellen.

**Verworfene Alternativen:**

- Eine amtliche Quelle für den ganzen Parameter genügt: Tief, Hoch oder eine eigene Fortschreibung könnten unbelegt
  als amtlich erscheinen.
- Gesetzliche Konstanten im Code: versteckt, nicht per Szenariodatei änderbar und ohne Fundstelle.
- Eine Art für vorläufige Platzhalter: Im Modell steht kein erfundener Wert.

**Wirkung:** keine auf die Kernzahlen. Die Art erscheint bei jedem Parameter im Kapitel «Parameter» und in der Tabelle
«Alle Annahmen» ([Entscheid L-2.1 (Wirkung der Parametersätze und Tabelle «Alle Annahmen»)](L-2-alternative-parametersaetze.md#l-2-1)).

**Im Modell:** Feld `kind` jedes Parameters; `ParameterKind`, `_check_kind`, `_kind_problems` und
`carries_official_value` in `src/ahv_model/parameters.py`.

**Regler:** nein, Regel des Schemas.

**Geprüft:** `tests/test_parameters.py` (`test_official_parameter_needs_an_official_source`,
`test_own_values_need_a_decision`, `test_official_value_from_a_publication_needs_its_original_file`,
`test_module_code_contains_no_empirical_or_legal_numbers`).

**Festgelegt von:** der KI (Claude).

<a id="q-2-2"></a>

## Q-2.2 Schreibweise der Werte und Einheiten

**Frage:** Wie sind Werte, Einheiten und Jahre in den Parameterdateien geschrieben?

**Entscheid:** Raten stehen als Dezimalbruch mit ausdrücklicher Einheit, Zahlen als Zahlen und Stützjahre als ganze
Zahlen je einmal, und Basisjahr und letztes Jahr stehen im Kopf der Parameterdatei.

1. Eine Rate von 2 Prozent steht als `0.02`; die Einheit sagt es, zum Beispiel «Anteil pro Jahr (0,006 = 0,6 %)».
2. `true`, `"0.5"` oder ein doppelt geschriebenes Stützjahr werden abgewiesen.
3. Jeder Parameter hat eine deutsche Bezeichnung (`label`), eine Erklärung (`description`) und eine Einheit (`unit`).
4. Der Kopf von `parameters/base.yaml` nennt `years: {start: 2025, end: 2130}`; eine Szenariodatei mit eigenem Basisjahr
   nennt ihre eigenen `years`.

**Begründung:** Raten in Prozent zwängen jede Formel, durch 100 zu teilen; ein vergessenes Teilen ist einer der
häufigsten Fehler in Rechenmodellen. Als Dezimalbruch geschrieben, gehen Raten direkt in die Formeln ein, wie in den
offenen Modellen der *Policy Simulation Library*. Damit niemand 0,02 als 0,02 Prozent liest, nennt die Einheit die
Schreibweise mit einem Beispiel.

Die strenge Prüfung der Zahlen verhindert, dass ein Tippfehler still als Text oder Wahrheitswert gelesen wird. Jedes
Stützjahr nur einmal schliesst aus, dass zwei Werte für dasselbe Jahr gelten. Basisjahr und letztes Jahr stehen im Kopf
der Datei, damit alle Module dieselben Jahre rechnen und eine Aktualisierung auf ein neues Basisjahr an einer Stelle
beginnt ([Entscheid Q-1.9 (Jährliche Aktualisierung der Daten)](Q-1-quellen.md#q-1-9)).

**Quellen:** keine amtliche Quelle; Grundlage ist das Schema der Parameter (`src/ahv_model/parameters.py`) und der
Aufbau der Parameter in `parameters/base.yaml` (Bezeichnung, Einheit, Art, Quellen mit Fundstelle, Begründung).

**Verworfene Alternativen:**

- Raten in Prozent: Jede Formel müsste durch 100 teilen, eine häufige Fehlerquelle.
- Zahlen in Anführungszeichen zulassen: Ein Tippfehler würde still als Text gelesen.
- Jahre je Modul festlegen: Module könnten verschiedene Jahre rechnen.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** Typen `Number`, `Year`, `TimePath` und Klasse `ModelYears` in `src/ahv_model/parameters.py`; Felder
`label`, `description`, `unit`, `value`, `path` jedes Parameters; Kopf `years` in `parameters/base.yaml`.

**Regler:** nein, Regel des Schemas.

**Geprüft:** `tests/test_parameters.py` (`test_numbers_years_and_equal_values_are_strict`,
`test_schema_fields_cover_the_required_fields`).

**Festgelegt von:** der KI (Claude).

<a id="q-2-3"></a>

## Q-2.3 Verlauf zwischen und ausserhalb der Stützjahre

**Frage:** Welchen Wert hat ein Parameter mit Zeitpfad in den Jahren zwischen, vor und nach seinen Stützjahren?

**Entscheid:** Zwischen zwei Stützjahren gilt der lineare Übergang, vor dem ersten und nach dem letzten Stützjahr bleibt
der Wert konstant.

1. Ein Sprung von einem Jahr aufs nächste steht als zwei benachbarte Stützjahre, zum Beispiel ein neuer Beitragssatz ab
   2020 mit den Stützjahren 2019 und 2020.
2. Ein amtlicher Pfad endet an seinem Horizont; was danach gilt, regelt
   [Entscheid Q-2.6 (Amtlicher Horizont und Fortsetzung)](Q-2-parameter.md#q-2-6).

**Begründung:** Ein Zeitpfad nennt Werte für einzelne Jahre, die Stützjahre. Für die Jahre dazwischen braucht es eine
Regel. Der lineare Übergang ist die einfachste Regel, die ohne Sprung von einem Wert zum nächsten führt:

$$\theta(t) = \theta(t_j) + \frac{t - t_j}{t_{j+1} - t_j}\,\bigl(\theta(t_{j+1}) - \theta(t_j)\bigr)$$

Er bleibt immer zwischen den beiden Nachbarwerten, lässt sich von Hand nachrechnen und gibt amtliche Reihen exakt
wieder, wenn die Stützjahre dort stehen, wo sich der Wert ändert. Ein Sprung, etwa ein neuer Beitragssatz, lässt sich
mit zwei benachbarten Stützjahren genau abbilden. Vor dem ersten und nach dem letzten Stützjahr bleibt der Wert
konstant: Das Modell erfindet keinen Trend, den die Quelle nicht nennt. Ein Pfad, der weitergehen soll, braucht dafür ein
weiteres Stützjahr oder eine Fortsetzung mit eigenem Entscheid.

**Quellen:** keine amtliche Quelle; Grundlage ist die Gleichung `@eq-zeitpfad` im Kapitel «Unsicherheit» des
Methodenberichts. Beispiel: `contribution_rate_employee` mit den Quellen `ahvg_2015` (Art. 5 Abs. 1, 4,2 Prozent bis
2019) und `ahvg_2020` (Art. 5 Abs. 1, 4,35 Prozent ab 1.1.2020).

**Verworfene Alternativen:**

- Stufen (Wert gilt bis zum nächsten Stützjahr): Ein Pfad mit wenigen Stützjahren spränge in einem Jahr und erzeugte
  künstliche Brüche in den Ergebnissen.
- Glatte Kurven (Spline): können zwischen den Stützjahren über die Nachbarwerte hinausschiessen und sind von Hand kaum
  nachzurechnen.
- Den Trend nach dem letzten Stützjahr fortschreiben: Ein amtlicher Pfad liefe still über seinen Horizont hinaus.

**Wirkung:** Mit dieser Regel geben die Pfade der Parameter die Datenwürfel des BFS (Datentabellen nach Jahr,
Szenario und weiteren Merkmalen) in jedem Jahr genau wieder
(`tests/test_base_parameters.py`). Zwischen weit auseinanderliegenden Stützjahren mit verschiedenen Werten bestimmt die
Regel den Verlauf: In `parameters/scenarios/strukturfaktor_auslaufen_2070.yaml` hat der Strukturfaktor nach 2040 nur
die Stützjahre 2041 und 2070 und sinkt dazwischen gleichmässig auf null; als Stufe bliebe er bis 2069 auf dem Wert von
2041 und fiele erst 2070 auf null.

**Im Modell:** `interpolate_path` und `evaluate` in `src/ahv_model/parameters.py`; Feld `path` jedes Parameters.

**Regler:** nein, Regel des Schemas.

**Geprüft:** `tests/test_parameters.py` (`test_time_path_hand_example`,
`test_time_path_hits_support_years_and_stays_within_bounds`, `test_constant_value_is_the_same_every_year`);
`tests/test_base_parameters.py` (`test_parameter_equals_the_cube_in_every_year`).

**Festgelegt von:** der KI (Claude).

<a id="q-2-4"></a>

## Q-2.4 Szenariowerte im Parameter

**Frage:** Wo stehen die Werte eines Parameters für die Szenarien Tief und Hoch?

**Entscheid:** Im Pflichtfeld `scenarios` des Parameters, immer beide Werte oder `{}` für «in allen Szenarien gleich»,
und «gleich wie die Basis» heisst ausdrücklich `base`.

1. Ein vergessener Wert wird abgewiesen.
2. Ein Szenariowert, der in jedem Modelljahr gleich ist wie die Basis, wird abgewiesen; dort steht `base`.
3. Jeder Szenariowert hat seine eigene Fundstelle (`for: [low, high]`).

**Begründung:** Wer einen Parameter liest, soll auf einen Blick sehen, wie stark er zwischen den Szenarien schwankt.
Darum stehen Basis, Tief und Hoch beim Parameter selbst und nicht in drei getrennten Dateien. Die Szenarien des Modells
sind die drei Szenarien des BFS ([Entscheid L-1.1 (Drei Szenarien des BFS)](L-1-szenarien-und-rechtsstand.md#l-1-1));
ein Parameter, für den der Bund keine Szenariowerte nennt, gilt in allen gleich.

Ein fehlender Wert dürfte nie still «wie die Basis» bedeuten: Ein vergessener Eintrag gäbe sonst falsche Ergebnisse für
Tief oder Hoch, ohne dass es jemand merkt. Darum verlangt das Schema beide Werte oder `{}`, und wer «gleich wie die
Basis» meint, schreibt `base`. Umgekehrt weist das Schema einen Wert ab, der die Basis nur wiederholt, damit jede Zahl
im Feld `scenarios` eine echte Abweichung ist.

$$\theta^{(\sigma)}_i(t) = \theta^{\text{Basis}}_i(t) \text{ bei } \{\} \text{ oder «base», sonst der eigene Wert}$$

**Quellen:** keine amtliche Quelle für die Regel; die Werte tragen ihre Quellen, zum Beispiel `total_fertility_rate`
mit `bfs_szenarien_2025_ziffern` (Würfel px-x-0104000000_103, Referenzszenario, «tiefes» und «hohes» Szenario, Jahre
2025 bis 2055). Gleichung `@eq-szenario` im Kapitel «Unsicherheit».

**Verworfene Alternativen:**

- Tief und Hoch als eigene Dateien: Beim Lesen eines Parameters sähe man nicht, wie stark er schwankt.
- Fehlender Wert heisst «wie Basis»: Ein vergessener Eintrag gäbe still falsche Ergebnisse.

**Wirkung:** Die Szenariowerte ergeben die Läufe Tief und Hoch. Fonds 2040: Tief −609, Basis 30’946, Hoch
61’791 Mio. Franken ([Kernzahlen der Läufe](kernzahlen.md), Abschnitt «Basisfall und die Szenarien Tief und Hoch»).

**Im Modell:** Feld `scenarios`; `Parameter.own_specs`, `Parameter.spec_for` und die Prüfungen in
`Parameter._check_value_and_range` und `load_parameter_set` (`src/ahv_model/parameters.py`).

**Regler:** nein; Tief, Basis und Hoch wählt man als ganzes Szenario.

**Geprüft:** `tests/test_parameters.py` (`test_incomplete_scenarios_are_rejected`,
`test_base_marks_a_side_that_equals_the_base`, `test_same_time_path_as_base_is_rejected`,
`test_official_scenarios_use_parameter_values`).

**Festgelegt von:** der KI (Claude).

<a id="q-2-5"></a>

## Q-2.5 Szenariodateien

**Frage:** Was darf ein zusätzlicher Parametersatz neben Tief, Basis und Hoch ändern?

**Entscheid:** `parameters/scenarios/` enthält nur zusätzliche Sätze mit genau einem Ausgangsszenario (`based_on`) und
echten Abweichungen, und einen amtlichen Wert ersetzt nur eine amtliche Quelle, sonst wird die Abweichung eine Annahme
mit Entscheid.

1. Jede Abweichung nennt Quellen mit Fundstelle und eine Begründung; eine Annahme nennt `set_by`.
2. Eine Abweichung, die in jedem Jahr gleich ist wie das Ausgangsszenario, wird abgewiesen, ausser sie ändert die Art.
3. Ändert eine Datei einen amtlichen Parameter, den eine Annahme fortsetzt, muss sie auch die Fortsetzung ändern; kein
   Stützjahr liegt nach dem Horizont.
4. Werte liegen im Reglerbereich; feste Parameter und Zeitpfade auf Kalibrierungsfaktoren sind ausgeschlossen
   ([Entscheid Q-2.10 (Regler und Reglerbereiche)](Q-2-parameter.md#q-2-10)).
5. Ein neuer Satz braucht keine Änderung am Code. Die Bandbreiten in `parameters/sensitivity.yaml` werden gleich geprüft.

**Begründung:** Zusätzliche Sätze zeigen, was eine andere Annahme bewirkt: eine andere Geburtenrate, eine andere
Rendite, ein Vergleichslauf zur Lebenserwartung. Sie enthalten nur ihre Abweichungen, damit man sofort sieht, was sie
ändern, und damit sie nicht veralten, wenn sich ein anderer Wert der Basis ändert.

Eine Abweichung darf einen amtlichen Wert nur mit einer amtlichen Quelle ersetzen, etwa einem späteren Beschluss; sonst
wird sie zur Annahme mit Entscheid. So erscheint ein eigener Wert nie als amtlich, auch nicht in einem Zusatzsatz. Eine
Abweichung endet nie still am Horizont: Ersetzte eine Datei die Geburtenziffer nur bis 2055 und nicht ihre Fortsetzung,
liefe ab 2056 ohne Meldung wieder die Basis. Genau ein `based_on` hält das Schema einfach: eine Datei, ein Lauf. Wer
eine Massnahme in allen drei Szenarien rechnen will, legt je Szenario eine Datei mit derselben Abweichung an.

**Quellen:** keine amtliche Quelle für die Regel; jede Abweichung trägt ihre Quellen, zum Beispiel
`parameters/scenarios/alternative_rendite_minus_1.yaml` mit `bsv_fp_2026_lesehilfe` (S. 4, Kommentar 11, reale Rendite
von 2 Prozent als Ausgangswert).

**Verworfene Alternativen:**

- Tief und Hoch als Szenariodateien: siehe
  [Entscheid Q-2.4 (Szenariowerte im Parameter)](Q-2-parameter.md#q-2-4).
- Ein Satz mit Werten für alle drei Szenarien: brauchte ein zweites Schema; drei Dateien leisten dasselbe.
- Abweichungen ohne Prüfung des Horizonts: Eine Alternative endete still am Horizont.

**Wirkung:** Jede Szenariodatei hat einen eigenen Lauf mit der Differenz zu ihrem Ausgangsszenario
([Kernzahlen der Läufe](kernzahlen.md), Abschnitt «Zusätzliche Parametersätze»), ausser den Dateien `rueckrechnung_*`
und `vergangenheit_*`; die Tabelle «Alle Annahmen» zeigt die Wirkung auf Umlageergebnis und Fonds. Die ausgenommenen
Dateien beginnen in einem früheren Basisjahr und sind die Eingaben der Rückrechnung und der Prüfung an der
Vergangenheit; ihre Ergebnisse stehen im Kapitel «Validierung».

**Im Modell:** Klassen `Scenario` und `Override`, `load_scenario`, `scenario_problems`, `_check_override_kind` und
`_check_override_horizon` in `src/ahv_model/parameters.py`; `range_scenarios` in `src/ahv_model/scenarios.py`.

**Regler:** nein; eine Szenariodatei setzt mehrere Werte zugleich.

**Geprüft:** `tests/test_parameters.py` (`test_scenario_file_names_its_base_and_differs_somewhere`,
`test_official_parameter_in_a_scenario_file_needs_an_official_source`,
`test_assumption_in_a_scenario_file_needs_a_decision`, `test_same_values_pass_only_when_the_kind_changes`);
`tests/test_horizon.py` (Abweichungen am Horizont: `test_deviation_of_an_official_path_alone_is_rejected`,
`test_deviation_with_a_support_year_after_the_horizon_is_rejected`); `tests/test_longterm.py`
(`test_every_range_is_checked_like_a_scenario_file`).

**Festgelegt von:** der KI (Claude).

<a id="q-2-6"></a>

## Q-2.6 Amtlicher Horizont und Fortsetzung

**Frage:** Wie geht eine amtliche Reihe nach dem letzten Jahr weiter, für das die Quelle einen Wert nennt?

**Entscheid:** Ein amtlicher Parameter ohne Gesetzesquelle nennt seinen Horizont (`horizon`), und was danach gilt, ist
ein eigener Parameter der Art Annahme mit `continues`, Regler und Entscheid.

1. Kein Stützjahr eines amtlichen Parameters liegt nach seinem Horizont, kein Stützjahr der Fortsetzung im amtlichen
   Bereich (bis und mit Horizont).
2. Die Fortsetzung hat dieselbe Einheit, ist nie amtlich, und jeder amtliche Parameter hat höchstens eine.
3. Fehlt eine Fortsetzung, hat der Parameter nach dem Horizont keinen Wert, und `uv run ahv check` nennt ihn.
4. Ein Wert aus einem Gesetz braucht keinen Horizont: Er gilt, bis das Gesetz geändert wird.
5. Die Ergebnisse führen das letzte amtliche Jahr jedes Parameters mit, damit Berichte und Grafiken den Bereich danach
   abheben.

**Begründung:** Die amtlichen Projektionen enden früher als das Modell: die Finanzperspektiven des BSV 2040, die
Bevölkerungsszenarien des BFS 2055 ([Entscheid Q-2.7 (Horizonte der amtlichen Quellen)](Q-2-parameter.md#q-2-7)). Für
die Jahre danach braucht das Modell eigene Annahmen. Liefe der letzte amtliche Wert einfach weiter, sähe er bis 2130
amtlich aus, obwohl er eine Annahme ist. Darum trennt das Modell beides in zwei Parameter: bis zum Horizont amtlich,
danach eine Annahme, die ihren eigenen Regler und Entscheid hat und als solche erscheint
([Entscheid L-1.5 (Annahmen nach den amtlichen Horizonten)](L-1-szenarien-und-rechtsstand.md#l-1-5)).

Der Lader, der Programmteil, der die Parameterdateien liest und prüft, tut das selbst, statt sich auf Sorgfalt zu
verlassen: Ein amtliches Stützjahr nach dem Horizont oder eine Fortsetzung, die in den amtlichen Bereich greift, wird
abgewiesen. Ein Gesetz hat keinen Horizont, weil es gilt, bis es geändert wird; eine Änderung des Rechts ist eine
Reform ([Entscheid L-1.4 (Geltende Ordnung ohne Reformen)](L-1-szenarien-und-rechtsstand.md#l-1-4)).

**Quellen:** keine amtliche Quelle für die Regel; Beispiel: `total_fertility_rate` (amtlich bis 2055, Quelle
`bfs_szenarien_2025_ziffern`, Würfel px-x-0104000000_103, Jahre 2025 bis 2055) und `total_fertility_rate_after_2055`
(Fortsetzung, begründet in
[Entscheid A-3.1 (Geburten, Wanderung und Geschlechterverhältnis nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-1)).

**Verworfene Alternativen:**

- Der letzte amtliche Wert gilt still weiter: sähe bis 2130 amtlich aus.
- Der Lader prüft den Horizont nicht: Ein vergessener Pfad liefe still als amtlich weiter.
- Ein Parameter für beide Bereiche: Amtlicher Teil und Annahme hätten dieselbe Art und denselben Regler.

**Wirkung:** in Worten: Teuerung, reales Lohnwachstum, Strukturfaktoren, reales Wachstum der Mehrwertsteuer und reale
Rendite gehen nach 2040, Geburtenziffer, Lebenserwartung bei Geburt, Wanderung, Geschlechterverhältnis und Grenzgänger
nach 2055 als Fortsetzungen mit eigenem Entscheid weiter; Grafiken markieren diesen Bereich als «eigene
Fortschreibung».

**Im Modell:** Felder `horizon` und `continues`; `_check_horizons`, `ParameterSet.continuation_of`,
`ParameterSet.without_continuation` und `ResolvedParameters.official_until` in `src/ahv_model/parameters.py`.

**Regler:** Die Fortsetzungen haben je einen eigenen Regler; die Regel selbst hat keinen.

**Geprüft:** `tests/test_horizon.py` (`test_official_parameter_without_horizon_is_rejected`,
`test_support_year_after_the_horizon_is_rejected`, `test_support_year_inside_the_official_range_is_rejected`,
`test_resolve_takes_official_values_to_the_horizon_and_the_continuation_after_it`,
`test_resolve_without_continuation_gives_nan_after_the_horizon`).

**Festgelegt von:** der KI (Claude).

<a id="q-2-7"></a>

## Q-2.7 Horizonte der amtlichen Quellen

**Frage:** Bis zu welchem Jahr gelten Werte des Bundesamts für Statistik (BFS) und des Bundesamts für
Sozialversicherungen (BSV) als amtlich?

**Entscheid:** Werte des BFS gelten bis 2055 als amtlich, Werte des BSV bis 2040 und Startwerte bis zum Basisjahr 2025,
und die publizierten, aber nicht erläuterten Werte des BFS für 2056 bis 2075 übernimmt das Modell nur als Annahme.

**Begründung:** Ein Wert ist so weit amtlich, wie der Herausgeber ihn erläutert und vertritt. Das BFS nennt seine
Szenarien «2025–2055» und beschreibt seine Hypothesen zu Geburten, Sterblichkeit und Wanderung für diese Jahre. Seine
Datenwürfel enthalten zwar Zahlen bis 2075, aber für die Jahre nach 2055 gibt es keine Erläuterung. Wo das Modell diese
Zahlen braucht, etwa für die Lebenserwartung 2056 bis 2075, übernimmt es sie mit Fundstelle als eigene Annahme
([Entscheid A-3.3 (Lebenserwartung 2056 bis 2075)](A-3-nach-dem-amtlichen-horizont.md#a-3-3)). Die Finanzperspektiven
des BSV reichen bis 2040. Startwerte beschreiben das Basisjahr; ihr Horizont ist das Basisjahr selbst.

**Quellen:**

- `bfs_szenarien_2025_publikation` (BFS, Szenarien zur Bevölkerungsentwicklung 2025–2055), Fundstelle: Kapitel 2
  (Hypothesen, Tabellen T1–T6).
- `bfs_szenarien_2025_altersklassen` (BFS), Fundstelle: Feld `table` (Würfel mit den Jahren 2024–2075).
- `bsv_fp_2026_geltende_ordnung` (BSV), Fundstelle: Blätter «Referenzszenario», «Szenario tief», «Szenario hoch»,
  Zeilen 12–27 (Jahre 2025–2040).

**Verworfene Alternativen:**

- Horizont 2075 als amtlich: Das BFS erläutert die Jahre nach 2055 nicht.
- Die Werte 2056 bis 2075 gar nicht verwenden: Das Modell hätte für diese Jahre keine Grundlage, die näher bei der
  Methode des BFS liegt.

**Wirkung:** in Worten: Was nach 2040 (Finanzen) und nach 2055 (Demografie) folgt, ist als Annahme markiert; jede
Auswertung nach 2040 trägt zudem den Hinweis zum Abgleich mit dem BSV
([Entscheid D-4.7 (Hinweis bei Ergebnissen nach 2040)](D-4-abgleich-mit-dem-bsv.md#d-4-7)).

**Im Modell:** Feld `horizon` der amtlichen Parameter (2025, 2040 oder 2055) und der Tabellen.

**Regler:** nein, Eigenschaft der Quellen.

**Geprüft:** `tests/test_base_parameters.py` (`test_the_last_support_year_is_the_official_horizon`);
`tests/test_horizon.py` (`test_official_parameter_without_horizon_is_rejected`,
`test_support_year_after_the_horizon_is_rejected`).

**Festgelegt von:** der KI (Claude).

<a id="q-2-8"></a>

## Q-2.8 Altersprofile als Tabellen

**Frage:** Wie liegen Werte nach Alter und Geschlecht im Repo?

**Entscheid:** Altersprofile sind Tabellen in `data/processed/` mit unveränderten amtlichen Zellwerten und je Zeile
Quelle und Fundstelle, erzeugt von einem Skript mit `--check`, und Normieren und Skalieren macht der Rechencode.

1. Der Abschnitt `tables:` in `parameters/base.yaml` führt jede Tabelle mit Datei, Szenarien, Stützjahren,
   Geschlechtern, Altern, erlaubtem Wertebereich und Quellen.
2. Jede Tabelle nennt ihren Horizont; gilt sie danach weiter, nennt sie in `after_horizon` den Entscheid dafür und in
   `set_by`, wer ihn festgelegt hat.
3. Tabellen haben keinen Regler; Regler skalieren sie nur
   ([Entscheid A-2.2 (Regler skalieren die Profile)](A-2-altersprofile-und-steuerung.md#a-2-2)).

**Begründung:** Sterbewahrscheinlichkeiten, Geburtenziffern, Wanderung und Erwerbsquoten nach Alter umfassen Tausende
Werte. Als einzelne Parameter wären sie unlesbar; als Tabellen bleiben sie überschaubar und prüfbar. In den Tabellen
stehen nur die Zellwerte der amtlichen Dateien, unverändert: Wer eine Zeile prüft, findet dieselbe Zahl an der
genannten Stelle der Quelle. Alles, was daraus gerechnet wird (Normieren, Zusammenzählen, Skalieren), macht der
Rechencode, wo es getestet ist und im Methodenbericht steht. Ein Skript schreibt die Tabellen aus den Originaldateien;
mit `--check` zeigt es, ob eine Tabelle noch zur Originaldatei passt. Auch Tabellen enden an ihrem Horizont, damit eine
Tabelle von 2055 nicht still bis 2130 als amtlich gilt ([Entscheid A-3.2 (Altersprofile nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-2)).

**Quellen:** keine amtliche Quelle für die Regel; die Zeilen nennen ihre Quellen, zum Beispiel
`bfs_szenarien_2025_ziffern` (Sterbewahrscheinlichkeiten, Geburten- und Auswanderungsziffern),
`bfs_szenarien_2025_einzelalter` (Bestände und Einwanderungen nach Einzelalter) und `bfs_ahv_renten_alter`
(Altersrenten nach Alter); Fundstelle je Zeile in der Spalte `at`.

**Verworfene Alternativen:**

- Normierte Profile in den Tabellen: Die Zahlen liessen sich nicht mehr in der Quelle nachschlagen.
- Altersprofile als Regler: Tausende Regler wären nicht bedienbar; wer eine Tabelle ändern will, legt einen eigenen
  Parametersatz an.
- Tabellen ohne Horizont: Die Fortsetzung nach 2055 erschiene als amtlich.

**Wirkung:** keine auf die Kernzahlen; die Tabellen sind die amtlichen Eingaben der Module A bis C.

**Im Modell:** Abschnitt `tables:` in `parameters/base.yaml`; Klasse `Table` und `_check_table_horizons` in
`src/ahv_model/parameters.py`; `load_tables`, `check_table_files` und `check_table` in `src/ahv_model/tables.py`;
Skripte `scripts/processed_demografie.py`, `scripts/processed_erwerb.py`, `scripts/processed_leistungen.py`,
`scripts/processed_grenzgaenger.py`.

**Regler:** nein, siehe Teilregel 3.

**Geprüft:** `tests/test_tables.py` weist fehlende oder doppelte Kombinationen, Werte ausserhalb des Bereichs und
Zeilen ohne Fundstelle oder mit nicht amtlicher Quelle ab (`test_missing_combination_is_rejected`,
`test_combination_with_two_values_is_rejected`, `test_value_outside_the_bounds_is_rejected`,
`test_file_with_a_row_without_location_is_rejected`,
`test_file_with_a_row_from_a_source_that_is_not_official_is_rejected`); `tests/test_demography_model.py`
(`test_table_file_in_the_repository_is_what_the_script_builds`) und `tests/test_labour_model.py`
(`test_table_files_are_what_the_script_writes`) vergleichen die Tabellen der Module A und B mit dem, was ihr Skript aus
den Originaldateien baut, wo diese vorliegen. Für die Tabellen von Modul C zeigen `scripts/processed_leistungen.py` und
`scripts/processed_grenzgaenger.py` mit `--check`, ob sie noch zu den Originaldateien passen.

**Festgelegt von:** der KI (Claude).

<a id="q-2-9"></a>

## Q-2.9 Herkunft und Markierung der Annahmen

**Frage:** Woran erkennt man bei jeder Annahme, wer sie festgelegt hat und wo die Begründung steht?

**Entscheid:** Jede Annahme und Kalibrierung nennt im Feld `set_by` genau einen von zwei Werten, `KI (Claude)` oder
`Projekt OpenAHV`, und Werte aus Gesetz, Verordnung oder amtlicher Quelle haben kein `set_by`.

1. `KI (Claude)`: jede Modellannahme und Kalibrierung, die die KI festgelegt hat, mit der Begründung im Entscheid, den
   der Parameter zitiert.
2. `Projekt OpenAHV`: eine Annahme, die die Menschen des Projekts selbst festgelegt haben.
3. Ein amtlicher Wert trägt seine Quelle, kein `set_by`.
4. Die Regel gilt auch für Abweichungen in Szenariodateien und für Tabellen, die nach ihrem Horizont weiter gelten.

**Begründung:** OpenAHV ist mit der KI Claude gebaut. Wo es für eine Frage keine amtliche Zahl gibt, etwa für die
Jahre nach den amtlichen Horizonten, für Verteilungen, die der Bund nicht veröffentlicht, oder für die Bauweise einer
Formel, musste jemand eine Annahme treffen. «Festgelegt von der KI (Claude)» heisst: Claude hat den Wert nach Forschung
und Fachpraxis festgelegt. Massstab war, wie BSV, BFS, Statistikämter und Rentenbehörden anderer Länder und die
Fachliteratur die Frage behandeln, und welche Annahme die realistischste Projektion ergibt. Dazu gelten drei
Grundsätze: so genau, wie Statistik und Wissenschaft es erlauben; faire Annahmen und Vergleiche; jede Annahme
nachvollziehbar und veränderbar. Die Begründung steht ausführlich im Entscheid, den der Parameter als Quelle nennt, mit
Quellen, verworfenen Alternativen und Wirkung. Jede solche Annahme ist ersetzbar: per Regler oder mit einer
Szenariodatei, ohne den Code anzufassen.

Die Markierung sagt Leserinnen und Lesern, was sie vor sich haben: einen amtlichen Wert mit Quelle oder eine Annahme
mit Begründung. Das Kapitel «Unklarheiten und Streitpunkte» listet jede Annahme mit Wert, Alternativen und Wirkung
([Entscheid L-3.4 (Unklarheiten und Streitpunkte)](L-3-sensitivitaet-und-unsicherheit.md#l-3-4)). Zwei Werte genügen:
Wer eine Annahme prüft, braucht ihre Begründung, nicht den Namen einer Person, und Texte nennen ohnehin Rollen statt
Namen ([Entscheid G-1.4 (Vertrauliches und Personendaten)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-4)).

**Quellen:** keine amtliche Quelle; die Begründung jeder einzelnen Annahme steht in ihrem Entscheid (Quelle der Art
`decision`, [Entscheid Q-1.4 (Arten von Quellen)](Q-1-quellen.md#q-1-4)).

**Verworfene Alternativen:**

- Namen von Personen in `set_by`: für die Prüfung nicht nötig und gegen die Regel «Rollen statt Namen».
- Feinere Rollen der KI-Sitzungen: Für Aussenstehende wäre der Unterschied nicht zu erkennen; die Begründung steht in
  jedem Fall im Entscheid.
- Keine Markierung: Eine Annahme sähe aus wie ein amtlicher Wert.

**Wirkung:** keine auf die Kernzahlen; die Markierung ändert keinen Wert.

**Im Modell:** Feld `set_by`; `SetBy`, `set_by_problem` und die Prüfungen in `Parameter`, `Table` und `Override`
(`src/ahv_model/parameters.py`); Tabelle «Alle Annahmen» im Kapitel «Unklarheiten und Streitpunkte».

**Regler:** nein, Markierung. Die markierten Annahmen haben ihre eigenen Regler.

**Geprüft:** `uv run ahv check` weist andere Werte und ein fehlendes oder überzähliges `set_by` ab;
`tests/test_parameters.py` (`test_assumption_without_set_by_is_rejected`, `test_set_by_with_unknown_name_is_rejected`,
`test_official_value_names_no_set_by`, `test_deviation_that_is_an_assumption_says_who_set_it`,
`test_every_assumption_of_the_repository_says_who_set_it`).

**Festgelegt von:** der KI (Claude).

<a id="q-2-10"></a>

## Q-2.10 Regler und Reglerbereiche

**Frage:** Welche Parameter haben einen Regler, und wie weit reicht er?

**Entscheid:** Jeder Parameter hat einen Regler ausser dem Recht des Basisjahres und den Wächtern der Rechnung, und
jeder Bereich ist so begrenzt, dass ein Lauf mit einem Regler an dessen Rand ein mögliches Ergebnis gibt oder mit einer
Meldung abbricht.

1. Ohne Regler sind das Referenzalter des Basisjahres und die Werte je Jahrgang der Übergangsbestimmungen von AHV 21;
   sie haben nur `value` und `scenarios: {}`, und keine Szenariodatei darf sie ändern.
2. Ohne Regler sind auch die Wächter, Prüfgrössen ohne Annahme über die Zukunft, heute die Toleranz
   `life_expectancy_tolerance_after_steering`
   ([Entscheid A-3.8 (Wächter der Lebenserwartung nach 2075)](A-3-nach-dem-amtlichen-horizont.md#a-3-8)).
3. Jeder Wert, jeder Punkt eines Zeitpfads und jeder Szenariowert liegt im Bereich, auch in Szenariodateien.
4. Kalibrierungsfaktoren haben einen Wert für alle Jahre, nie einen Zeitpfad, und einen Regler von rund ±1 Prozent um
   den gemessenen Wert.
5. Ein einzelner Wert auf einem Parameter mit Zeitpfad gilt ab dem Jahr nach dem Basisjahr
   ([Entscheid C-1.3 (Basisjahr beobachtet, Regler ab 2026)](C-1-rentenalter-und-rentenbezug.md#c-1-3)).
6. Zwei Ränder geben kein mögliches Ergebnis: Ohne Einwanderungen (`immigration` = 0) oder mit 250’000 Auswanderungen
   pro Jahr (`emigration`) wird der Bestand einzelner Alter vor 2130 negativ, und der Lauf bricht mit einer Meldung ab,
   die das Jahr nennt ([Entscheid A-1.5 (Wanderung brutto statt netto)](A-1-fortschreibung-der-bevoelkerung.md#a-1-5)).

**Begründung:** Die Regler machen jede Annahme veränderbar, auf der Webseite wie in einer Szenariodatei. Das Recht des
Basisjahres ist aber keine Annahme: Die Statistik des Basisjahres ist unter diesem Recht entstanden. Ein anderes
Referenzalter für 2025 würde Grössen des Basisjahres ändern, die unter dem geltenden Recht beobachtet sind, etwa die
Erwerbstätigen im Rentenalter. Darum sind diese
Parameter fest; wer das Referenzalter ändern will, nutzt die Reformregler `reference_age_men` und
`reference_age_women`, die ab 2026 wirken ([Entscheid C-1.1 (Referenzalter je Jahrgang, einmal für alle Module)](C-1-rentenalter-und-rentenbezug.md#c-1-1)).

Ein Regler, an dessen Rand das Modell negative Renten oder einen leeren Bestand rechnet, führte Nutzerinnen und Nutzer
in die Irre. Darum ist jeder Bereich so gewählt, dass ein Regler für sich an beiden Rändern ein mögliches Ergebnis gibt;
wo Annahmen aus dem Ausland einen Bereich begründen, folgt er ihnen, etwa den 95-Prozent-Intervallen der UNO für die
Lebenserwartung ([Entscheid A-3.5 (Bereich der Lebenserwartung nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-5)).
Wo ein Rand kein mögliches Ergebnis gibt, bricht der Lauf mit einer Meldung ab, statt ein unmögliches Ergebnis zu
zeigen ([Entscheid Q-2.11 (Unstimmige Eingaben brechen den Lauf ab)](Q-2-parameter.md#q-2-11)). Bekannt sind zwei
solche Ränder, beide bei der Wanderung (Teilregel 6): Über Jahrzehnte ohne Einwanderungen oder mit sehr vielen
Auswanderungen wandern aus einzelnen Altern mehr Personen aus, als dort leben. Ebenso bricht der Wächter der
Lebenserwartung den Lauf ab, wenn der Regler der amtlichen Lebenserwartung 2026 bis 2055 weit vom Pfad liegt, weil die
Lebenserwartung dann 2056 auf den Pfad danach zurückspringt
([Entscheid A-2.2 (Regler skalieren die Profile)](A-2-altersprofile-und-steuerung.md#a-2-2)).

Ein Kalibrierungsfaktor misst im Basisjahr eine Differenz zwischen Statistik und Rechnung von unter einem Prozent und
bleibt danach fest ([Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4)). Ein Zeitpfad
würde ihn zu einer Annahme über die Zukunft machen, die einem fremden Verlauf folgen und Fehler der Mechanik verdecken
könnte. Ein Regler von rund ±1 Prozent zeigt, wie empfindlich die Ergebnisse auf den Faktor sind, ohne ihn zur
Stellschraube zu machen.

**Quellen:** keine amtliche Quelle für die Regel; die festen Werte tragen ihre Gesetzesquelle, zum Beispiel
`reference_age_base_year` mit `ahvg_2026` (Art. 21 AHVG). Die Bereiche nennen ihre Quellen beim Parameter.

**Verworfene Alternativen:**

- Regler auch für das Recht des Basisjahres: Ein Regler änderte das beobachtete Basisjahr.
- Bereiche ohne Grenzen: Extreme Werte gäben unmögliche Ergebnisse, ohne dass es jemand merkt.
- Kalibrierungsfaktoren mit Zeitpfad: Der Faktor folgte einem Verlauf statt einer Messung im Basisjahr.

**Wirkung:** keine auf die Kernzahlen des Basisfalls; die Regel begrenzt, welche Werte Regler und Szenariodateien
setzen können.

**Im Modell:** Feld `slider` (`min`, `max`, `step`); `Slider` und die Prüfungen in `Parameter._check_value_and_range`
und `scenario_problems` (`src/ahv_model/parameters.py`); Parameter ohne Regler: `reference_age_base_year`,
`reference_age_women_cohort_1960` bis `reference_age_women_cohort_1963`, `ahv21_last_cohort_old_reference_age`,
`life_expectancy_tolerance_after_steering`; Kalibrierungsfaktoren `pension_calibration` und
`contribution_calibration` (Regler 0,985 bis 1,005).

**Regler:** Dieser Entscheid legt die Regler fest; er hat selbst keinen.

**Geprüft:** `tests/test_benefits_model.py` (`test_every_slider_end_gives_possible_results` rechnet jeden Regler an
beiden Rändern und erwartet an den zwei Rändern der Wanderung den Abbruch;
`test_reference_ages_with_a_slider_do_not_describe_the_base_year`); `tests/test_reference_age.py`
(`test_every_reference_age_parameter_is_a_slider_or_law_of_the_base_year`,
`test_only_the_two_reform_sliders_have_a_slider`); `tests/test_parameters.py`
(`test_constant_calibration_factors_that_no_scenario_file_changes`).

**Festgelegt von:** der KI (Claude).

<a id="q-2-11"></a>

## Q-2.11 Unstimmige Eingaben brechen den Lauf ab

**Frage:** Was geschieht, wenn Parameter, Regler oder Szenariodateien nicht zusammenpassen?

**Entscheid:** Eingaben, die nicht zusammenpassen, brechen den Lauf mit einer Meldung ab, die das Problem und, wo
möglich, die betroffenen Parameter nennt, statt still ein falsches Ergebnis zu rechnen.

1. Beim Laden weist das Schema jede unstimmige Datei ab und nennt alle Probleme auf einmal.
2. Im Lauf brechen Prüfungen ab, wenn eine Grösse keinen möglichen Wert hat. Beispiele: negative
   Mehrwertsteuer-Punkte der AHV ([Entscheid D-1.2 (Mehrwertsteuer bis 2040)](D-1-einnahmen.md#d-1-2)), eine
   Bezugsquote unter 0 oder über 1 ([Entscheid C-1.2 (Bezugsquoten nach Alter)](C-1-rentenalter-und-rentenbezug.md#c-1-2)),
   zu wenige Jahrespaare für den Altersfaktor
   ([Entscheid C-3.8 (Altersfaktor des Bestands)](C-3-hoehe-der-altersrenten.md#c-3-8)), zwei Regler, die zusammen vor
   den Beginn der Reihe der Grenzgänger greifen
   ([Entscheid C-6.4 (Reihe der Grenzgänger ab 1991)](C-6-renten-im-ausland.md#c-6-4)), oder ein Bestand, der negativ
   wird ([Entscheid A-1.5 (Wanderung brutto statt netto)](A-1-fortschreibung-der-bevoelkerung.md#a-1-5)).
3. Buchhaltungsregeln (Fondsfortschreibung, Bevölkerungsbilanz) prüft jeder Lauf.

**Begründung:** Ein einzelner Regler gibt an seinen Rändern ein mögliches Ergebnis, ausser an den zwei bekannten
Rändern der Wanderung, an denen der Lauf abbricht
([Entscheid Q-2.10 (Regler und Reglerbereiche)](Q-2-parameter.md#q-2-10)). Mehrere Regler zugleich können aber
Kombinationen ergeben, die nicht zusammenpassen. Ein Beispiel: Nach dem letzten Jahr der Trends
([Entscheid C-3.5 (Neurente bis 2040)](C-3-hoehe-der-altersrenten.md#c-3-5)) wachsen die Renten im Ausland zusätzlich
mit dem Anteil der Grenzgänger an den Erwerbstätigen, wie er eine bestimmte Zahl von Jahren früher war
([Entscheid C-6.2 (Zuschlag für Grenzgänger ab 2041)](C-6-renten-im-ausland.md#c-6-2)). Diese Zahl von Jahren ist der
Abstand zwischen Grenzarbeit und Rente
([Entscheid C-6.3 (Abstand zwischen Grenzarbeit und Rente)](C-6-renten-im-ausland.md#c-6-3)). Stellt man das letzte
Jahr der Trends früh und den Abstand gross ein, bräuchte die Rechnung Grenzgänger aus einem Jahr, in dem die
beobachtete Reihe noch nicht beginnt; mit dem letzten Trendjahr 2025 und einem Abstand von 40 Jahren wäre das 1985,
die Reihe beginnt 1991 ([Entscheid C-6.4 (Reihe der Grenzgänger ab 1991)](C-6-renten-im-ausland.md#c-6-4)). Ein Modell
könnte in solchen Fällen den Wert an den Rand setzen oder den letzten bekannten Wert festhalten; das Ergebnis sähe
gültig aus, wäre es aber nicht. Auf einer Webseite, auf der jede Person die Regler verschiebt, würde eine solche Zahl
als Ergebnis gelesen. Ein Abbruch mit einer klaren Meldung, die die betroffenen Parameter nennt, ist ehrlicher: Wer die
Werte gewählt hat, sieht, was nicht zusammenpasst, und kann sie ändern. Läuft die Bevölkerung leer, nennt die
Meldung Jahr, Geschlecht und Alter des negativen Bestands und die Ein- und Auswanderungen des Jahres. Nur wo die
Ursache keinem Parameter gehört, etwa bei einer verletzten Bevölkerungsbilanz, nennt sie das Problem und das Jahr.

**Quellen:** keine amtliche Quelle; Grundlage ist Stufe 2 der Validierung (Kapitel «Validierung»: Buchhaltungsregeln
in jedem Lauf).

**Verworfene Alternativen:**

- Werte still auf den Rand setzen: verdeckt unstimmige Kombinationen.
- Den letzten bekannten Wert einer Reihe festhalten: gäbe ein Ergebnis, das keiner Annahme entspricht.
- Grenzen nur dokumentieren: Wer einen Regler bewegt, liest die Dokumentation nicht.

**Wirkung:** keine auf die Kernzahlen des Basisfalls; betroffen sind nur unstimmige Kombinationen von Eingaben.

**Im Modell:** `ParameterError` beim Laden (`load_parameter_set`, `load_scenario` in `src/ahv_model/parameters.py`);
Prüfungen im Lauf: `_check_vat_points` (`src/ahv_model/finance/__init__.py`), `check_accounts`
(`src/ahv_model/finance/fund.py`), `check_benefits` (`src/ahv_model/benefits/__init__.py`), `ageing_pairs`
(`src/ahv_model/benefits/pension_level.py`), `commuter_supplement` (`src/ahv_model/benefits/other_benefits.py`),
`check_no_negative_stock` und `check_population` (`src/ahv_model/demography/projection.py`), `check_after_steering`
(`src/ahv_model/demography/mortality.py`).

**Regler:** nein, Prüfregel.

**Geprüft:** `tests/test_parameters.py` (`test_all_problems_are_reported_at_once`); `tests/test_finance.py`
(`test_vat_points_at_real_slider_edges_stop_with_a_message_when_negative`); `tests/test_benefits_survivors.py`
(`test_a_slider_pair_that_reaches_before_the_series_stops_the_run`, letztes Trendjahr 2025 und Abstand 40 Jahre);
`tests/test_ageing_pairs.py` (`test_too_few_pairs_stop_the_model_with_a_message`); `tests/test_benefits_model.py`
(`test_every_slider_end_gives_possible_results`, `test_impossible_inputs_stop_with_a_message`);
`tests/test_demography_formulas.py` (`test_projection_stops_in_the_first_year_with_a_negative_stock`);
`tests/test_demography_model.py` (`test_migration_at_a_slider_end_that_empties_the_population_stops_with_a_message`,
Einwanderung 0 und Auswanderung 250’000).

**Festgelegt von:** der KI (Claude).

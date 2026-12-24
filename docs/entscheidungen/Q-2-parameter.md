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

**Wirkung:** Die Szenariowerte ergeben die Läufe Tief und Hoch. Fonds 2040: Tief −5’604, Basis 25’721, Hoch
56’236 Mio. Franken ([Kernzahlen der Läufe](kernzahlen.md), Abschnitt «Basisfall und die Szenarien Tief und Hoch»).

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
5. Ausnahme: Eine Szenariodatei mit den Einstellungen einer Person auf der Webseite (`website_settings: true`) nennt
   kein `set_by`, denn ihre Werte hat weder die KI noch das Projekt festgelegt; eine solche Datei liegt nie im Repo
   ([Entscheid Q-2.12 (Stützpunkte für Entwicklungen)](Q-2-parameter.md#q-2-12)). Gilt ab Version 2.0; vorher gab es
   solche Dateien nicht.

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

**Entscheid:** Jeder Parameter hat einen Regler, ausser festen Werten des Rechts und des Basisjahres und den Wächtern. Jeder Regler der
Webseite gibt in seinem ganzen Bereich ein mögliches Ergebnis; ein Abbruch ist nur bei Szenariodateien zulässig.

1. Ohne Regler sind das Referenzalter des Basisjahres und die Werte je Jahrgang der Übergangsbestimmungen von AHV 21;
   sie haben nur `value` und `scenarios: {}`, und keine Szenariodatei darf sie ändern. Dasselbe gilt für drei Regeln des Gesetzes, die niemand als Reform
   vorschlägt: das Alter, ab dem Beitragsjahre zählen, den Mindestbeitrag der Nichterwerbstätigen und den Anteil des Bundes an den Ergänzungsleistungen
   zur AHV. Fest ist auch der Anteil der persönlichen Beiträge an den Beiträgen 2025, ein gemessener Wert.
2. Ohne Regler sind auch die Wächter, Prüfgrössen ohne Annahme über die Zukunft, heute die Toleranz
   `life_expectancy_tolerance_after_steering`
   ([Entscheid A-3.8 (Wächter der Lebenserwartung nach 2075)](A-3-nach-dem-amtlichen-horizont.md#a-3-8)).
3. Jeder Wert, jeder Punkt eines Zeitpfads und jeder Szenariowert liegt im Bereich des Reglers, auch in
   Szenariodateien.
4. Kalibrierungsfaktoren haben einen Wert für alle Jahre, nie einen Zeitpfad, und einen engen Regler um
   den gemessenen Wert: bei den Renten 0,985 bis 1,015, bei den Beiträgen 0,985 bis 1,005.
5. Ein einzelner Wert auf einem Parameter mit Zeitpfad gilt ab dem Jahr nach dem Basisjahr
   ([Entscheid C-1.3 (Basisjahr beobachtet, Regler ab 2026)](C-1-rentenalter-und-rentenbezug.md#c-1-3)). Auf der
   Webseite setzt der Regler einer Entwicklung stattdessen einen Stützpunkt
   ([Entscheid Q-2.12 (Stützpunkte für Entwicklungen)](Q-2-parameter.md#q-2-12)) und der Regler eines Gesetzes eine
   Reform mit Startjahr und Übergang
   ([Entscheid Q-2.13 (Reformen mit Startjahr und Übergang)](Q-2-parameter.md#q-2-13)).
6. Gibt ein Rand auf der Webseite kein mögliches Ergebnis, ist der Bereich dort enger, mit Begründung im Feld
   `slider.site` des Parameters. Heute: Auswanderungen 2055 höchstens 180’000 pro Jahr (bis dahin erreicht das Modell den
   eingestellten Wert in allen drei Szenarien), Lebenserwartung 2055 mindestens 80,80 Jahre (Männer)
   und 84,95 Jahre (Frauen), die Untergrenze nach
   [Entscheid A-3.5 (Bereich der Lebenserwartung nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-5).
7. Nicht an bietet die Webseite (`slider.site.offered: false`, mit Begründung am Parameter):
   - Regler, die nur Fachleute brauchen und die ein anderer Regler ersetzt: die Verschiebungen der Lebenserwartung
     nach 2055
     ([Entscheid A-3.4 (Verschiebung der Lebenserwartung nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-4)), die
     Herleitung des Plafonds und der Gutschriften, die festen Werte und Stände, an denen der Rentenindex hängt
     ([Entscheid C-4.3 (Stand des Mischindexes seit der letzten Verordnung)](C-4-rentenanpassung.md#c-4-3));
   - einzelne Werte der Statistik im Basisjahr, die kein Gesetz ändert, und Annahmen ohne amtliche Quelle, die keine Stellgrösse einer Reform sind, zum
     Beispiel die Witwen in der Rentenstatistik, das Wachstum der Vollzeitstellen oder die Geburten nach Alter des Vaters. Die Startwerte der
     Rechnung, etwa Fonds, Ausgaben und Einkommen von 2025, stehen dagegen unter «Mehr Regler: alle übrigen», ausser jenen der
     Altersrenten unter 65 Jahren;
   - Regeln des Gesetzes für die Frauen von 1961 bis 1969, die schon gelten;
   - Werte, für die sie eine unsichere Annahme mit zwei belegten Werten anbietet, zum Beispiel den Beginn der Pflege und den Zins der IV
     ([Entscheid L-3.6 (Unsichere Annahmen mit einem zweiten Wert)](L-3-sensitivitaet-und-unsicherheit.md#l-3-6));
   - Schalter, mit denen Fachleute das Modell mit und ohne eine Regel vergleichen;
   - Regler, die in keiner Kombination eine Zahl der Webseite ändern: die
     Lebenserwartung mit 65 Jahren, die Verteilung der Renten auf Skalen und Höhen, die Jahre des Vorbezugs;
   - den Faktor der Maximalrente: Im Modell ist sie nur eine Obergrenze, ein höherer Faktor änderte nichts, obwohl
     die Renten in Wirklichkeit stiegen;
   - das erste beitragspflichtige Alter: Das Modell zählt jede junge Vollzeitstelle mit dem mittleren Einkommen. Ein anderes
     Alter ab einem Startjahr wirkt darum viel zu stark ([Entscheid B-2.3 (Erstes beitragspflichtiges Alter)](B-2-erwerbstaetige.md#b-2-3)).

   Jeder Regler der Webseite wirkt allein oder zusammen mit einem anderen, und ein Test nennt, in welche Richtung.
8. Das gilt für jeden Regler allein, für die beiden Stützpunkte jeder Entwicklung zusammen und für die Paare
   Lebenserwartung × Referenzalter und Lebenserwartung × Einwanderung. «Mögliches Ergebnis» heisst: Der Lauf bricht
   nicht ab, kein Bestand der Bevölkerung ist negativ, und die Lebenserwartung 2130 liegt im Bereich nach
   Entscheid A-3.5.
9. Nicht jede Kombination von Reglern ist geprüft. Bricht ein Lauf ab, gilt auf der Webseite
   [Entscheid Q-2.11 (Unstimmige Eingaben brechen den Lauf ab)](Q-2-parameter.md#q-2-11): Die letzte gültige Grafik
   bleibt stehen. Einwanderungen am unteren und Auswanderungen am oberen Rand zugleich rechnen durch, seit die
   Auswanderung eine Obergrenze hat
   ([Entscheid A-1.9 (Obergrenze der Auswanderung)](A-1-fortschreibung-der-bevoelkerung.md#a-1-9)).
10. Neben jedem Regler einer Entwicklung, einer Rate oder eines Gesetzes steht, was dazu bekannt ist, jede Zahl mit Quelle: die
    Messwerte oder die früheren Werte des Gesetzes, der letzte, tiefste und höchste davon, das Mittel über 10 und 30 Jahre (nur wenn
    jedes Jahr gemessen ist), der Trend, und womit BFS und BSV rechnen. Veröffentlicht das BSV eine verwandte, aber andere
    Grösse, sagt die Karte das.

Gilt ab Version 2.0. Vorher setzte jeder Regler der Webseite einen festen Wert ab 2026, auch bei Entwicklungen, und an
den Rändern der Wanderung und weit weg vom Pfad der Lebenserwartung brach der Lauf auf der Webseite mit einer Meldung
ab.

**Begründung:** Die Regler machen jede Annahme veränderbar, auf der Webseite wie in einer Szenariodatei. Das Recht des
Basisjahres ist aber keine Annahme: Die Statistik des Basisjahres ist unter diesem Recht entstanden. Ein anderes
Referenzalter für 2025 würde Grössen des Basisjahres ändern, die unter dem geltenden Recht beobachtet sind, etwa die
Erwerbstätigen im Rentenalter. Darum sind diese Parameter fest; wer das Referenzalter ändern will, nutzt die
Reformregler `reference_age_men` und `reference_age_women`, die frühestens ab 2026 wirken
([Entscheid C-1.1 (Referenzalter je Jahrgang, einmal für alle Module)](C-1-rentenalter-und-rentenbezug.md#c-1-1)).

Auf der Webseite verschiebt jede Person die Regler, und eine Fehlermeldung voller Parameternamen hilft ihr nicht. Sie
soll an jedem Regler sehen, wie sich die Grafik ändert. Darum gibt jeder Regler der Webseite in seinem ganzen Bereich
ein mögliches Ergebnis. Ein Test rechnet jeden Regler am unteren und am oberen Rand, bei 25 und 75 Prozent seines
Bereichs und beim Wert des Basisfalls. Er verlangt, dass der Wert des Basisfalls nichts ändert und der Fonds sich in die
erwartete Richtung bewegt. Dazu kommen Startjahr und Übergang jeder Reform, die Stützpunkte jeder Entwicklung an beiden
Rändern in allen drei Szenarien und alle Paare der Karten an ihren Rändern: Jeder Hebel behält dort seine Richtung,
welchen Wert der andere auch hat (drei begründete Ausnahmen, zum Beispiel weniger Druck durch das Lohngewicht, wenn die
Reallöhne sinken). Wo Annahmen aus dem Ausland einen Bereich
begründen, folgt er ihnen, etwa den 95-Prozent-Intervallen der UNO für die Lebenserwartung
([Entscheid A-3.5 (Bereich der Lebenserwartung nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-5)).

Bei der Wanderung gab es früher zwei Ränder ohne mögliches Ergebnis: Über Jahrzehnte mit wenigen Einwanderungen oder
sehr vielen Auswanderungen wanderten aus einzelnen Altern mehr Personen aus, als dort lebten. Die Webseite bot diese
Ränder nicht an. Die Ursache lag im Modell und ist dort behoben
([Entscheid A-1.9 (Obergrenze der Auswanderung)](A-1-fortschreibung-der-bevoelkerung.md#a-1-9)); die Regler gehen
wieder über den ganzen Bereich. Nur der Stützpunkt 2055 der Auswanderungen endet bei 180’000: Darüber greift die
Obergrenze im Szenario «tief» schon vor 2055, und die Linie läge unter dem eingestellten Wert. Ebenso liegt die Lebenserwartung 2055 auf der
Webseite nicht unter der Untergrenze nach Entscheid A-3.5, der Untergrenze des 95-Prozent-Intervalls der UNO für
2055: Tiefer läge schon der Stützpunkt ausserhalb dessen, was die UNO für möglich hält. In Szenariodateien bleibt der
ganze Bereich offen; was dort nicht zusammenpasst, bricht mit einer Meldung ab
([Entscheid Q-2.11 (Unstimmige Eingaben brechen den Lauf ab)](Q-2-parameter.md#q-2-11)).

Wer eine Annahme selbst setzt, macht eine Prognose. Dafür braucht er dasselbe, was BFS und BSV vor sich haben: die Messreihe und die
Annahmen der andern. Ohne sie sagt ein Regler nur, wie weit er sich schieben lässt, nicht, was ein Wert bedeutet.

Ein Kalibrierungsfaktor misst im Basisjahr eine Differenz zwischen Statistik und Rechnung von unter einem Prozent und
bleibt danach fest ([Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4)). Ein Zeitpfad
würde ihn zu einer Annahme über die Zukunft machen, die einem fremden Verlauf folgen und Fehler der Mechanik verdecken
könnte. Ein Regler von ein bis zwei Prozent zeigt, wie empfindlich die Ergebnisse auf den Faktor sind, ohne ihn zur
Stellschraube zu machen.

**Quellen:** keine amtliche Quelle für die Regel; die festen Werte tragen ihre Gesetzesquelle, zum Beispiel
`reference_age_base_year` mit `ahvg_2026` (Art. 21 AHVG). Die Bereiche nennen ihre Quellen beim Parameter, die engeren
Bereiche der Webseite ihre Begründung im Feld `slider.site`.

**Verworfene Alternativen:**

- Regler auch für das Recht des Basisjahres: Ein Regler änderte das beobachtete Basisjahr.
- Bereiche ohne Grenzen: Extreme Werte gäben unmögliche Ergebnisse, ohne dass es jemand merkt.
- Auch auf der Webseite abbrechen und die Meldung zeigen: Laien sähen statt einer Grafik Parameternamen.
- Werte am Rand still festhalten: verdeckte, dass der Wert nicht gerechnet wurde.
- Den Bereich auch für Szenariodateien verengen: nähme Fachleuten Rechnungen, die sie bewusst wählen.
- Kalibrierungsfaktoren mit Zeitpfad: Der Faktor folgte einem Verlauf statt einer Messung im Basisjahr.

**Wirkung:** keine auf die Kernzahlen des Basisfalls; die Regel begrenzt, welche Werte Regler und Szenariodateien
setzen können.

**Im Modell:** Feld `slider` (`min`, `max`, `step`, `site`); `Slider`, `SiteRange` und die Prüfungen in
`Parameter._check_value_and_range` und `scenario_problems` (`src/ahv_model/parameters.py`); `slider_problems` in
`src/ahv_model/web_export.py`; die Statistik der Karten in `src/ahv_model/web_statistics.py`; Parameter ohne Regler: `reference_age_base_year`, `reference_age_women_cohort_1960` bis
`reference_age_women_cohort_1963`, `ahv21_last_cohort_old_reference_age`, `contribution_count_first_age`,
`minimum_contribution_non_employed`, `el_ahv_federal_share`, `personal_contribution_share`,
`life_expectancy_tolerance_after_steering`;
Kalibrierungsfaktoren `pension_calibration` (Regler 0,985 bis 1,015) und `contribution_calibration` (0,985 bis 1,005).

**Regler:** Dieser Entscheid legt die Regler fest; er hat selbst keinen.

**Geprüft:** `tests/test_every_slider.py` (`test_every_slider_has_an_expected_direction`,
`test_a_slider_over_its_range`, `test_the_value_of_the_base_case_changes_nothing`,
`test_a_slider_without_effect_alone_acts_with_its_partner`, `test_near_and_far_support_points_at_the_ends`,
`test_two_levers_at_their_ends`); `tests/test_web_sliders.py`
(`test_every_card_gives_a_possible_result_with_the_financing_need`,
`test_support_points_of_every_development_at_both_ends`, `test_life_expectancy_together_with_the_main_sliders`,
`test_settings_the_website_does_not_offer_are_refused`, `test_a_range_of_the_website_outside_the_slider_is_refused`);
`tests/test_benefits_model.py`
(`test_every_slider_end_gives_possible_results` rechnet jeden Regler an beiden Rändern seines ganzen Bereichs;
`test_reference_ages_with_a_slider_do_not_describe_the_base_year`); `tests/test_reference_age.py`
(`test_every_reference_age_parameter_is_a_slider_or_law_of_the_base_year`,
`test_only_the_two_reform_sliders_have_a_slider`); `tests/test_parameters.py`
(`test_constant_calibration_factors_that_no_scenario_file_changes`); `tests/test_web_stages.py`
(`test_the_past_of_a_rate_is_the_published_series_as_a_share`,
`test_the_measured_rates_agree_with_the_base_case_from_2017_on`,
`test_the_past_of_a_law_and_since_when_its_value_holds`, `test_the_summary_names_the_extremes_and_only_complete_means`,
`test_the_view_of_the_bsv_says_whether_it_is_the_same_quantity`).

**Festgelegt von:** der KI (Claude).

<a id="q-2-11"></a>

## Q-2.11 Unstimmige Eingaben brechen den Lauf ab

**Frage:** Was geschieht, wenn Parameter, Regler oder Szenariodateien nicht zusammenpassen?

**Entscheid:** Eingaben, die nicht zusammenpassen, brechen den Lauf mit einer Meldung ab, die das Problem und wo
möglich die Parameter nennt, statt still falsch zu rechnen; auf der Webseite bleibt dann die letzte gültige Grafik.

1. Beim Laden weist das Schema jede unstimmige Datei ab und nennt alle Probleme auf einmal.
2. Im Lauf brechen Prüfungen ab, wenn eine Grösse keinen möglichen Wert hat. Beispiele: negative
   Mehrwertsteuer-Punkte der AHV ([Entscheid D-1.2 (Mehrwertsteuer bis 2040)](D-1-einnahmen.md#d-1-2)), eine
   Bezugsquote unter 0 oder über 1 ([Entscheid C-1.2 (Bezugsquoten nach Alter)](C-1-rentenalter-und-rentenbezug.md#c-1-2)),
   zu wenige Jahrespaare für den Altersfaktor
   ([Entscheid C-3.8 (Altersfaktor des Bestands)](C-3-hoehe-der-altersrenten.md#c-3-8)), zwei Regler, die zusammen vor
   den Beginn der Reihe der Grenzgänger greifen
   ([Entscheid C-6.4 (Reihe der Grenzgänger ab 1991)](C-6-renten-im-ausland.md#c-6-4)), oder ein Bestand, der negativ
   wird (nur noch mit einer sehr hohen Obergrenze der Auswanderung,
   [Entscheid A-1.9](A-1-fortschreibung-der-bevoelkerung.md#a-1-9)).
3. Buchhaltungsregeln (Fondsfortschreibung, Bevölkerungsbilanz) prüft jeder Lauf.
4. Auf der Webseite bleiben bei einem Abbruch die letzte gültige Grafik und die letzten gültigen Werte der Regler
   stehen; ein Satz in einfachen Worten sagt, dass die Einstellung kein mögliches Ergebnis gibt, und die Meldung des
   Modells steht darunter, aufklappbar.

Gilt ab Version 2.0. Vorher zeigte die Webseite bei einem Abbruch statt der Grafik die Meldung des Modells.

**Begründung:** Ein einzelner Regler der Webseite gibt in seinem Bereich ein mögliches Ergebnis
([Entscheid Q-2.10 (Regler und Reglerbereiche)](Q-2-parameter.md#q-2-10)). Mehrere Regler zugleich und
Szenariodateien können aber Kombinationen ergeben, die nicht zusammenpassen. Ein Beispiel: Nach dem letzten Jahr der
Trends ([Entscheid C-3.5 (Neurente bis 2040)](C-3-hoehe-der-altersrenten.md#c-3-5)) wachsen die Renten im Ausland
zusätzlich mit dem Anteil der Grenzgänger an den Erwerbstätigen, wie er eine bestimmte Zahl von Jahren früher war
([Entscheid C-6.2 (Zuschlag für Grenzgänger ab 2041)](C-6-renten-im-ausland.md#c-6-2)). Diese Zahl von Jahren ist der
Abstand zwischen Grenzarbeit und Rente
([Entscheid C-6.3 (Abstand zwischen Grenzarbeit und Rente)](C-6-renten-im-ausland.md#c-6-3)). Stellt man das letzte
Jahr der Trends früh und den Abstand gross ein, bräuchte die Rechnung Grenzgänger aus einem Jahr, in dem die
beobachtete Reihe noch nicht beginnt; mit dem letzten Trendjahr 2025 und einem Abstand von 40 Jahren wäre das 1985,
die Reihe beginnt 1991 ([Entscheid C-6.4 (Reihe der Grenzgänger ab 1991)](C-6-renten-im-ausland.md#c-6-4)). Ein Modell
könnte in solchen Fällen den Wert an den Rand setzen oder den letzten bekannten Wert festhalten; das Ergebnis sähe
gültig aus, wäre es aber nicht. Ein Abbruch mit einer klaren Meldung, die die betroffenen Parameter nennt, ist
ehrlicher: Wer die Werte gewählt hat, sieht, was nicht zusammenpasst, und kann sie ändern. Läuft die Bevölkerung leer,
nennt die Meldung Jahr, Geschlecht und Alter des negativen Bestands und die Ein- und Auswanderungen des Jahres. Nur wo
die Ursache keinem Parameter gehört, etwa bei einer verletzten Bevölkerungsbilanz, nennt sie das Problem und das Jahr.

Auf der Webseite liest eine Person die Grafik, nicht die Meldung. Verschwände die Grafik bei einem Abbruch, sähe sie
nichts mehr und wüsste nicht, welcher Regler zu weit ging. Darum bleiben die letzte gültige Grafik und die letzten
gültigen Werte stehen: Der Regler springt zurück, und ein Satz sagt warum. Die Meldung des Modells mit den
Parameternamen bleibt für Fachleute zugänglich, aufklappbar unter dem Satz.

**Quellen:** keine amtliche Quelle; Grundlage ist Stufe 2 der Validierung (Kapitel «Validierung»: Buchhaltungsregeln
in jedem Lauf).

**Verworfene Alternativen:**

- Werte still auf den Rand setzen: verdeckt unstimmige Kombinationen.
- Den letzten bekannten Wert einer Reihe festhalten: gäbe ein Ergebnis, das keiner Annahme entspricht.
- Grenzen nur dokumentieren: Wer einen Regler bewegt, liest die Dokumentation nicht.
- Auf der Webseite die Grafik leeren und die Meldung zeigen: Laien sähen Parameternamen statt eines Ergebnisses.

**Wirkung:** keine auf die Kernzahlen des Basisfalls; betroffen sind nur unstimmige Kombinationen von Eingaben.

**Im Modell:** `ParameterError` beim Laden (`load_parameter_set`, `load_scenario` in `src/ahv_model/parameters.py`);
Prüfungen im Lauf: `_check_vat_points` (`src/ahv_model/finance/__init__.py`), `check_accounts`
(`src/ahv_model/finance/fund.py`), `check_benefits` (`src/ahv_model/benefits/__init__.py`), `ageing_pairs`
(`src/ahv_model/benefits/pension_level.py`), `commuter_supplement` (`src/ahv_model/benefits/abroad.py`),
`check_no_negative_stock` und `check_population` (`src/ahv_model/demography/projection.py`), `check_after_steering`
(`src/ahv_model/demography/mortality.py`); auf der Webseite `calculate` und `showProblem` in
`web/static/js/rechner.js`.

**Regler:** nein, Prüfregel.

**Geprüft:** `tests/test_parameters.py` (`test_all_problems_are_reported_at_once`); `tests/test_finance.py`
(`test_vat_points_at_real_slider_edges_stop_with_a_message_when_negative`); `tests/test_benefits_survivors.py`
(`test_a_slider_pair_that_reaches_before_the_series_stops_the_run`, letztes Trendjahr 2025 und Abstand 40 Jahre);
`tests/test_ageing_pairs.py` (`test_too_few_pairs_stop_the_model_with_a_message`); `tests/test_benefits_model.py`
(`test_every_slider_end_gives_possible_results`, `test_impossible_inputs_stop_with_a_message`);
`tests/test_demography_formulas.py` (`test_projection_stops_in_the_first_year_with_a_negative_stock`);
`tests/test_demography_model.py`
(`test_migration_at_a_slider_end_that_empties_the_population_stops_without_the_limit`, Einwanderung 0 und Auswanderung
250’000 ohne Obergrenze). Das Verhalten der Webseite bei einem Abbruch ist nicht automatisch geprüft.

**Festgelegt von:** der KI (Claude).

<a id="q-2-12"></a>

## Q-2.12 Stützpunkte für Entwicklungen

**Frage:** Wie verändert ein Regler der Webseite eine Entwicklung wie die Lebenserwartung, die Geburtenziffer oder die
Wanderung, ohne dass der Pfad springt oder knickt?

**Entscheid:** Der Regler einer Entwicklung setzt einen Stützpunkt: den Wert am amtlichen Horizont (2055 beim BFS,
2040 beim BSV) oder im Jahr 2130. Die eigene Linie ist der amtliche Pfad plus eine Abweichung, die gleitend vom letzten gemessenen Wert zu
den Stützpunkten geht.

1. Eine Entwicklung ist ein amtlicher Parameter mit Horizont, den eine Annahme danach fortsetzt, zusammen mit dieser
   Annahme. Der Regler des amtlichen Parameters setzt den Stützpunkt am Horizont, der Regler der Fortsetzung den
   Stützpunkt im letzten Jahr der Rechnung.
2. Die Abweichung $D(t)$ geht durch $d_k = L_k - S(y_k)$, den Abstand des Stützpunkts $L_k$ zum Pfad $S$ im Jahr
   $y_k$, und beginnt im Basisjahr bei $d_0 = M - S(y_0)$ mit dem letzten gemessenen Wert $M$ (Feld `measured` des
   Parameters; ohne Messwert $d_0 = 0$): im ersten Abschnitt ab dem Basisjahr mit $g_0(x) = 1 - (1 - x)^2$, in jedem späteren mit
   $g_k(x) = 3x^2 - 2x^3$ (@eq-stuetzpunkte im Kapitel «Unsicherheit»). Jeder Abschnitt kommt flach an seinem
   Stützpunkt an: kein Sprung, kein Knick.
3. Ohne zweiten Stützpunkt bleibt die Abweichung des ersten bis 2130, aber der Wert 2130 bleibt im Bereich des
   Reglers der Fortsetzung. Ohne ersten Stützpunkt gilt der amtliche Pfad bis zum Horizont unverändert, bitgleich
   (ausser der Schalter nach Punkt 6 ist an).
4. In einer Szenariodatei heisst die Form `support: {Jahr: Wert}`. Ein einzelner Wert (`value`) gilt dort weiter fest
   ab dem Jahr nach dem Basisjahr ([Entscheid Q-2.10 (Regler und Reglerbereiche)](Q-2-parameter.md#q-2-10)), und
   genaue Pfade (`path`) bleiben möglich.
5. Jede Einstellung der Webseite lässt sich als Szenariodatei speichern und mit dem Code im Repo bitgleich
   nachrechnen (`uv run ahv run --scenario <Datei>`). Die Datei trägt `website_settings: true`: Ihre Werte sind die
   Einstellungen einer Person, keine Annahmen des Projekts, darum ohne `set_by`
   ([Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)](Q-2-parameter.md#q-2-9)), und keine solche Datei liegt
   im Repo.
6. **Messwert als Anfang, mit Schalter.** Der eigene Weg kann beim letzten gemessenen Wert beginnen, nicht beim amtlichen
   Pfad. Das BFS rechnet 2025 mit 1,40 Kindern je Frau; gemessen wurden 1,28 (BFS, Tabelle T 01.04.01.01). Wer den
   Stützpunkt 2055 tiefer setzt, soll die Linie schon ab 2025 senken können und nicht von 1,40 aus gleiten. Das ist ein
   Schalter der Karte, «Ab dem Messwert beginnen», und eine eigene Einstellung: Er erscheint in «Ihre Einstellungen»
   als Chip, in der Wirkung je Einstellung als eigene Zeile
   ([Entscheid L-3.5 (Wirkung je Einstellung und Zusammenwirken)](L-3-sensitivitaet-und-unsicherheit.md#l-3-5)), und
   man stellt ihn in beide Richtungen um. Die Voreinstellung ist **an**, sobald der Stützpunkt am Horizont oder ein
   naher Stützpunkt gesetzt ist (der Fall, in dem der Messwert die Linie erkennbar prägt), und **aus**, wenn nur der Wert
   2130 gesetzt ist: Dann folgt die Linie bis zum Horizont dem Pfad des Szenarios, bitgleich, und ein Satz auf der Karte
   sagt es. Allein eingeschaltet (ohne Stützpunkt) beginnt die Linie beim Messwert und kehrt bis zum Horizont zum Pfad
   des Szenarios zurück. Die Regel gilt für alle fünf Entwicklungen der Webseite (Lebenserwartung beider
   Geschlechter, Geburtenziffer, Ein- und Auswanderung) einheitlich, auch wenn der Abstand bei der Lebenserwartung klein
   ist (2025: 82,70 gemessen, 82,75 amtlich, Männer). In der Einstellung heisst der Schalter `from_measured`
   (`true` oder `false`), neben `support` oder allein (`{"from_measured": true}`); in der Szenariodatei steht dasselbe
   Feld in der Abweichung mit `support` (ohne Stützpunkt auf einem anderen Wert als dem des Szenarios steht dort ein
   Stützpunkt am Horizont auf dem Wert des Szenarios). Ohne Angabe gilt die Voreinstellung; ein Wert, der dem des
   Szenarios gleicht und keinen Messwert-Start einschaltet, ist keine Einstellung. Die Werte stehen im Feld
   `measured` des amtlichen Parameters; Quelle und Fundstelle stehen in
   `validation/reference/bfs_annahmen_1981_2025.csv` (Quellen `bfs_geburten_geburtenziffer`, `bfs_lebenserwartung`,
   `bfs_wanderung_staatsangehoerigkeit` in `data/sources.yaml`, mit Prüfsumme), und ein Test vergleicht beide. Die Karte
   der Webseite nennt unter dem Diagramm, wo die Linie beginnt. Macht der Start allein beim Fonds 2040 mindestens einen Punkt einer
   Jahresausgabe aus, steht unter den Kennzahlen des Rechners, was der eigene Wert und was der Start je allein ergeben. Ohne diesen
   Satz schien weniger Zuwanderung dem Fonds zu helfen (120’000 im Jahr 2055: Fonds 2040 32,0 statt 29,8 Prozent, der Wert allein 15,8,
   der Start allein 45,9).
7. **Weitere Stützpunkte.** Zusätzlich zum Stützpunkt am Horizont kann man beliebig viele Punkte in anderen Jahren
   setzen, zum Beispiel 2030 und 2040, um den Verlauf genau zu formen, vor dem Horizont und danach. In der Einstellung
   heissen sie `near: [{year, level}, …]`, beim amtlichen Parameter mit Jahren nach dem Basisjahr und vor dem Horizont,
   bei seiner Fortsetzung mit Jahren nach dem Horizont und vor dem letzten; in der Szenariodatei sind es weitere Einträge in
   `support`. Jeder Wert liegt im Bereich des Reglers, jedes Jahr kommt einmal vor. Die Punkte gelten auch ohne einen am
   Horizont; danach bleibt der Abstand zum Pfad des Szenarios gleich (Punkt 3). Weicht ein früherer Punkt ab, ist ein
   Punkt auf dem Wert des Szenarios ein Knoten: Dort kehrt die Linie zum Szenario zurück. Links von früher mit einem
   einzelnen Punkt (`near: {year, level}`) rechnen gleich wie zuvor. Die Schnellwahl «BFS tief» bleibt.

Gilt ab Version 2.0. Vorher setzte jeder Regler einer Entwicklung einen festen Wert ab 2026 (bis zum Horizont oder ab
dem Jahr danach). Der Schalter «Ab dem Messwert beginnen» (Punkt 6) gilt ebenfalls ab Version 2.0.

**Begründung:** Das BFS baut seine Varianten so: Sie unterscheiden sich durch andere Werte im Zieljahr 2055, und der
Weg dahin ist gleitend. Bei der Lebenserwartung nennt es für jede Hypothese den Wert 2025 und 2055 und beschreibt eine
Zunahme, die sich mit der Zeit verlangsamt (Quelle unten). Die Jahreswerte im Würfel zeigen die Form des Abstands: Die
Lebenserwartung der Männer liegt im Szenario «hoch» 2025 um 0,72 Jahre über der Referenz, 2030 um 1,33, 2040 um 2,12
und 2055 um 2,99 Jahre (Werte in `parameters/base.yaml`). Der Abstand wächst zuerst schnell und dann langsamer; im
ersten Jahr legt er 6,6 Prozent des Wegs von 2025 bis 2055 zurück (2026: 0,87 Jahre). Die Form $g_0(x) = 1 - (1 - x)^2$
macht dasselbe: im ersten Jahr 6,6 Prozent, flach am Ende. Ein fester Wert ab 2026 dagegen springt im ersten Jahr auf den ganzen Abstand und
2056 auf den Pfad danach zurück; bei der Lebenserwartung schreiben die festen Rückgangsraten ab 2076 diesen Sprung als
Trend fort ([Entscheid A-3.6 (Sterblichkeit nach 2075: feste Rückgangsraten)](A-3-nach-dem-amtlichen-horizont.md#a-3-6)).

Nach dem Horizont gibt es keinen amtlichen Pfad mehr, nur die eigene Fortsetzung. Ein zweiter Stützpunkt 2130 setzt
die lange Frist; dazwischen beginnt und endet die Abweichung flach ($g_k$), damit am Horizont kein Knick entsteht. Ohne
zweiten Stützpunkt bleibt die Abweichung des Horizonts, so wie das Modell nach dem Horizont den Wert des Szenarios
weiterführt ([Entscheid A-3.1 (Geburten, Wanderung und Geschlechterverhältnis nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-1)).
Würde der Wert 2130 so den Bereich verlassen, den der Regler der Fortsetzung zulässt, endet die Linie am Rand dieses
Bereichs.

Mit einem einzigen Zwischenpunkt liess sich eine eigene Prognose nur grob formen. Wer selbst prognostiziert, denkt in mehreren
Etappen («bis 2032 wie zuletzt gemessen, dann langsam hinauf»), und er soll das neben den Messwerten und den Szenarien von BFS
und BSV tun können. Die Formel gilt schon für beliebig viele Punkte; neu ist nur, dass die Webseite sie anbietet.

Die Szenariodatei der Webseite macht jede Einstellung prüfbar: Wer eine Grafik der Webseite zeigt, kann die Datei
weitergeben, und jede Person rechnet mit dem Code im Repo dieselben Zahlen nach. Die Werte gehören der Person, die sie
eingestellt hat; Entscheid Q-2.9 kennt dafür keinen der zwei Werte von `set_by`, und die Markierung
`website_settings` sagt es ausdrücklich.

**Quellen:**

- `bfs_szenarien_2025_publikation` (BFS, Szenarien zur Bevölkerungsentwicklung der Schweiz und der Kantone
  2025–2055), Fundstelle: Kapitel 2.2.2 «Erläuterungen zur Wahl der Hypothesen», S. 9 (PDF-Seite 11), und Tabelle
  T 2 (Lebenserwartung je Hypothese 2025 und 2055).
- `bfs_szenarien_2025_ziffern` (BFS, Würfel px-x-0104000000_103), Fundstelle: Lebenserwartung bei Geburt, Männer,
  Referenzszenario A-00-2025 und «hohes» Szenario B-00-2025, Jahre 2025 bis 2055 (die Abstände oben).

**Verworfene Alternativen:**

- Der eigene Weg beginnt weiter beim amtlichen Pfad: Wer das Szenario «tief» des BFS nachstellt, sieht 2025 die
  Messung (1,28), die eigene Linie aber bei 1,40.
- Der Messwert-Start als Nebenwirkung jeder Einstellung, auch eines Werts nur für 2130: Dann änderte ein Wert für 2130
  auch die Jahre davor, ohne dass man es merkt (Einwanderungen 2130 auf 120’000: Fonds 2040 45,9 statt 29,8 Prozent,
  weil 2025 204’261 gemessen wurden und das Szenario mit 180’000 rechnet), und die Wirkung dieser Karte würde dem Wert
  2130 zugerechnet statt dem Start. Darum ein eigener Schalter, der nur bei einem Stützpunkt bis zum Horizont von
  selbst eingeschaltet ist.
- Der Messwert gilt nur, wenn die Einstellung den amtlichen Abschnitt ändert, ohne Schalter: Die Regel wäre unsichtbar
  («warum beginnt die Linie hier anders?») und liesse sich nicht umstellen.
- Ein neuer Ist-Wert je Entwicklung ausserhalb von `base.yaml` (nur in der Referenzdatei): Die Rechnung im Browser
  kennt die Referenzdatei nicht; der Wert gehört zum Parameter, ein Test hält beide gleich.
- Fester Wert ab 2026 auf der Webseite: springt 2026 und am Horizont.
- Lineare Rampe bis zum Stützpunkt: knickt am Stützpunkt, und bei der Lebenserwartung würde der Knick nach 2075 zum
  Trend.
- Abweichung im Verhältnis zum Zuwachs des amtlichen Pfads: behält die Form, endet aber am Horizont mit einer Steigung
  und knickt dort, wenn die Abweichung danach bleibt.
- $g_k(x) = 3x^2 - 2x^3$ schon ab dem Basisjahr: beginnt flach, während die Varianten des BFS sofort auseinandergehen.
- Ein gemeinsamer Regler für beide Geschlechter: Das BFS setzt die Lebenserwartung je Geschlecht verschieden
  (Referenz 2025 bis 2055: Männer +2,8 Jahre, Frauen +2,4 Jahre, Tabelle T 2); eine gemeinsame Regel müsste den
  Abstand auf die Geschlechter aufteilen, ohne Quelle dafür.
- `set_by: Projekt OpenAHV` in der gespeicherten Datei: Das Projekt hat die Werte nicht festgelegt.

**Wirkung:** keine auf die Kernzahlen des Basisfalls; ohne Stützpunkt rechnet das Modell bitgleich wie vorher. Die
Wirkung einer Einstellung zeigt die Webseite selbst.

**Im Modell:** Feld `support` einer Abweichung (`Override`), `Scenario.website_settings`, `is_development`,
`override_unchanged` und `_apply_supports` in `src/ahv_model/parameters.py`; `Supports`, `deviation`, `ease_out` und
`smooth_step` in `src/ahv_model/developments.py`; `support_year`, `scenario_file` und `scenario_file_json` in
`src/ahv_model/web_export.py`; Gleichung @eq-stuetzpunkte im Kapitel «Unsicherheit». Für die Lebenserwartung:
[Entscheid A-3.9 (Lebenserwartung mit Stützpunkten)](A-3-nach-dem-amtlichen-horizont.md#a-3-9).

**Regler:** ja; die Regler der Entwicklungen setzen Stützpunkte, mit den Bereichen ihrer Parameter und den engeren
Bereichen der Webseite nach Entscheid Q-2.10.

**Geprüft:** `tests/test_web_sliders.py` (`test_a_deviation_has_no_jump_and_no_kink`,
`test_without_a_second_support_point_the_deviation_stays`, `test_the_support_point_2130_is_met`,
`test_only_the_support_point_2130_leaves_the_path_up_to_2055`,
`test_the_implied_value_2130_stays_inside_the_range_of_the_continuation`,
`test_a_support_point_on_the_value_of_the_scenario_changes_nothing`,
`test_support_points_of_every_development_at_both_ends`, `test_the_first_segment_follows_the_variants_of_the_bfs`,
`test_settings_of_the_website_as_a_scenario_file_give_the_same_numbers`,
`test_settings_of_the_website_name_no_set_by`, `test_a_scenario_file_with_a_form_that_does_not_fit_is_refused`,
`test_check_refuses_settings_of_the_website_in_the_repository`); für Messwert und nahen Stützpunkt
`tests/test_rueckmeldung_104.py` (`test_the_own_path_starts_at_the_last_measured_value`,
`test_the_continuation_alone_leaves_the_official_stretch_untouched`,
`test_a_setting_that_equals_the_scenario_leaves_the_official_path_everywhere`,
`test_the_switch_alone_starts_the_path_at_the_measured_value`, `test_the_switch_off_alone_changes_nothing`,
`test_a_support_point_starts_at_the_measured_value_unless_the_switch_is_off`,
`test_the_switch_with_the_continuation_starts_at_the_measured_value`,
`test_the_switch_with_a_near_point_keeps_the_near_point`, `test_a_bad_switch_is_a_named_problem`,
`test_the_switch_is_in_the_scenario_file_and_gives_the_same_numbers`,
`test_a_switch_that_changes_nothing_is_no_deviation`,
`test_measured_value_of_a_development_is_the_one_of_the_reference_file`,
`test_a_near_support_point_shapes_the_path_up_to_the_horizon`,
`test_a_bad_near_point_is_a_named_problem`, `test_no_stop_with_a_near_point_at_the_ends_of_the_range`); für mehrere
Punkte `tests/test_web_stages.py` (`test_the_own_path_passes_through_every_point_before_and_after_the_horizon`,
`test_one_point_without_brackets_is_the_list_with_that_point`,
`test_points_without_one_at_the_horizon_keep_their_distance_to_the_scenario`,
`test_a_later_point_on_the_value_of_the_scenario_brings_the_path_back`,
`test_a_bad_list_of_points_is_a_named_problem`).

**Nachführung (Bereiche der Wanderung):** Der Messwert am Anfang und der nahe Stützpunkt hatten zwei Ränder der Webseite
verengt, weil dort die Bevölkerung früher leer lief. Mit der Obergrenze der Auswanderung
([Entscheid A-1.9 (Obergrenze der Auswanderung)](A-1-fortschreibung-der-bevoelkerung.md#a-1-9)) entfällt der Grund; die
Einwanderungen gehen wieder ab 0, die Auswanderungen 2055 bis 180’000 und 2130 bis 250’000.

**Festgelegt von:** der KI (Claude).

<a id="q-2-13"></a>

## Q-2.13 Reformen mit Startjahr und Übergang

**Frage:** Wie stellt man auf der Webseite und in einer Szenariodatei eine Reform eines Gesetzes ein, etwa ein höheres
Referenzalter?

**Entscheid:** Eine Reform hat einen Wert, ein Startjahr und einen Übergang: Ab dem Startjahr bewegt sich der Wert vom
Wert des Vorjahres um höchstens einen festen Schritt pro Jahr zum neuen Wert, oder er gilt sofort.

1. Formel: $R(t) = r_0 + \operatorname{sign}(v - r_0)\,\min(|v - r_0|,\, s\,(t - t_0 + 1))$ ab dem Startjahr $t_0$,
   mit dem Wert des Vorjahres $r_0$, dem neuen Wert $v$ und dem Schritt $s$ pro Jahr (@eq-reform-uebergang im Kapitel
   «Unsicherheit»); ohne $s$ gilt $v$ sofort. Bei der Minimalrente ist $r_0$ der Betrag der letzten Verordnung (2027),
   weil auch $v$ zum Stand dieses Jahres gilt ([Entscheid C-4.5 (Rundung der Minimalrente)](C-4-rentenanpassung.md#c-4-5)).
2. Das Startjahr liegt nach dem Basisjahr; der Schritt ist ein ganzes Vielfaches des Reglerschritts, beim
   Referenzalter also 3, 6 oder 12 Monate pro Jahr.
3. Eine Reform gibt es für Gesetze: amtliche Werte ohne Horizont, keine Entwicklung und kein Kalibrierungsfaktor. In
   einer Szenariodatei heisst die Form `reform: {value: …, start: …, per_year: …}`.
4. Der feste Wert ab dem Jahr nach dem Basisjahr ist der Sonderfall «sofort ab 2026»; die Webseite sendet dafür den
   einzelnen Wert wie vorher. Das Modell liest eine einzelne Zahl auf einem Gesetz als Reform ab dem Jahr nach dem
   Basisjahr: Das Basisjahr behält das Gesetz. Das gilt auf der Webseite (`_as_reform`) und seit der Kontrolle vom Dezember
   2026 auch in Szenariodateien (`resolve`).
5. **Mischindex.** Das Gewicht der Löhne `pension_index_wage_weight` ist ein Reformhebel mit Startjahr und
   Übergang. Bis 2027 gelten die Beträge der Verordnung; eine Änderung wirkt darum frühestens ab 2028, auch bei einem
   früheren Startjahr. Ändert sich das Gewicht, setzt der Index vom Stand des Vorjahres mit dem neuen Gewicht fort und
   springt nicht ([Entscheid C-4.2 (Rentenindex)](C-4-rentenanpassung.md#c-4-2)). Die Karte zeigt beide Anteile
   gekoppelt, «Löhne 25 % · Preise (LIK) 75 %»: Man tippt einen der beiden, der andere passt sich an, die Summe
   bleibt 100 %.
6. **Vorschlag für das Startjahr.** Der Rechner schlägt für jede neue Reform 2030 vor, sofort (`REFORM_START` in
   `src/ahv_model/web_export.py`); die Beispiele der Startseite und der Finanzierungsbedarf beginnen im selben Jahr. Das Jahr
   steht ausgeschrieben im Link. Eine einzelne Zahl in einem Link heisst weiter «sofort ab 2026» (Punkt 4), alte Links rechnen
   darum gleich wie bisher.
7. **Mehrere Stufen.** Eine Reform kann mehrere Stufen haben, jede mit eigenem Wert, Startjahr und Übergang, zum Beispiel
   Referenzalter 66 ab 2030 und 67 ab 2036. Jede Stufe beginnt nach der Stufe davor und wendet dieselbe Formel auf den Pfad der
   früheren Stufen an: $r_0$ ist der Wert, der im Jahr davor erreicht ist, auch mitten in einem Übergang. Die erste Stufe steht wie
   bisher in `reform`, die weiteren darunter in `then: [{value: …, start: …, per_year: …}, …]`; mit einer Stufe rechnet das
   Modell bitgleich wie vorher.

Gilt ab Version 2.0. Vorher setzte jeder Regler eines Gesetzes den Wert sofort ab 2026.

**Begründung:** Gesetze ändern sich an einem Datum, oft mit einem Übergang. Die Reform AHV 21 hebt das Referenzalter
der Frauen in Schritten von drei Monaten pro Jahrgang an (Übergangsbestimmungen, Quelle unten). Ein Regler, der den
neuen Wert sofort ab 2026 setzt, zeigt die Wirkung eines Hebels, nicht die einer Reform, die frühestens einige Jahre
nach einer Abstimmung gilt und schrittweise kommt. Mit Startjahr und Übergang lässt sich eine Reform so einstellen,
wie sie vorgeschlagen wird, etwa «Referenzalter 67, ab 2030, +3 Monate pro Jahr»: 65 bis 2029, 65,25 im Jahr 2030 und
67 ab 2037. Der Vorschlag 2030 lässt Zeit für Botschaft, Parlament, Abstimmung und Verordnung: Bei AHV 21 vergingen vom Beschluss des
Parlaments (17. Dezember 2021) bis zum Inkrafttreten (1. Januar 2024) gut zwei Jahre, ohne die Beratung davor. Ein Start 2026 wäre schon vorbei. Der Übergang bewegt sich auf den Schritten des Reglers, damit jeder Wert des Pfads einer ist, den der
Regler auch einstellen kann. Das Referenzalter eines Jahres gilt für den Jahrgang, der in diesem Jahr das Referenzalter
des geltenden Rechts erreicht ([Entscheid C-1.1 (Referenzalter je Jahrgang, einmal für alle Module)](C-1-rentenalter-und-rentenbezug.md#c-1-1)).

**Quellen:**

- `ahvg_2026` (Bundesgesetz über die Alters- und Hinterlassenenversicherung), Fundstelle: Übergangsbestimmungen zur
  Änderung vom 17. Dezember 2021 (AHV 21), Bst. a, S. 84 (Referenzalter der Frauen je Jahrgang).

**Verworfene Alternativen:**

- Nur ein fester Wert ab 2026: zeigt keine Reform, wie sie vorgeschlagen wird.
- Übergang als Zahl von Jahren: ergäbe bei einem Referenzalter Werte zwischen den Schritten des Reglers.
- Ein gemeinsames Startjahr für alle Reformen: Reformen einzelner Gesetze beginnen verschieden.
- Nur eine Stufe je Gesetz: Vorschläge haben oft mehrere Etappen (AHV 21 hob das Referenzalter der Frauen in Schritten an), und wer
  sie nachstellt, müsste sie zu einem einzigen Übergang verbiegen.
- Reformen auch für Entwicklungen und Kalibrierungsfaktoren: Eine Entwicklung ändert sich gleitend
  ([Entscheid Q-2.12 (Stützpunkte für Entwicklungen)](Q-2-parameter.md#q-2-12)), ein Kalibrierungsfaktor hat einen
  Wert für alle Jahre ([Entscheid Q-2.10 (Regler und Reglerbereiche)](Q-2-parameter.md#q-2-10)).

**Wirkung:** keine auf die Kernzahlen des Basisfalls; die Wirkung einer Reform zeigt die Webseite.

**Im Modell:** Feld `reform` einer Abweichung (`Override`, `Reform`, `ReformStage`) und die Prüfungen in `_form_problems`
(`src/ahv_model/parameters.py`); `reform_path` und `staged_reform_path` in `src/ahv_model/developments.py`; `is_law`, `_as_reform` und `slider_problems` in
`src/ahv_model/web_export.py`; Gleichung @eq-reform-uebergang im Kapitel «Unsicherheit».

**Regler:** ja; Startjahr und Übergang bei den Reglern der Gesetze auf der Webseite.

**Geprüft:** `tests/test_web_sliders.py` (`test_the_reference_age_rises_by_three_months_per_year`,
`test_a_reform_at_once_from_the_first_year_equals_the_plain_value`,
`test_settings_the_website_does_not_offer_are_refused`,
`test_a_scenario_file_with_a_form_that_does_not_fit_is_refused`); `tests/test_every_slider.py`
(`test_a_reform_acts_from_its_start_year_on`, `test_a_transition_lies_between_the_law_and_the_reform_at_once`);
`tests/test_web_stages.py` (`test_every_stage_starts_from_the_value_reached_the_year_before`,
`test_a_stage_that_starts_in_the_middle_of_a_transition_goes_on_from_there`,
`test_a_reform_with_one_stage_is_the_path_of_before`, `test_a_bad_stage_is_a_named_problem`,
`test_a_scenario_file_holds_all_stages_and_all_points`).

**Festgelegt von:** der KI (Claude).

<a id="q-2-14"></a>

## Q-2.14 Tempo und Trend der Entwicklungen

**Frage:** Wie schnell ändert sich eine Entwicklung zwischen ihren Stützpunkten, und wie schnell hat sie sich in der
Vergangenheit geändert?

**Entscheid:** Das Tempo ist die mittlere Änderung pro Jahr zwischen zwei Stützpunkten, der Trend der Vergangenheit die
Steigung der Ausgleichsgeraden 1996 bis 2025; beides rechnet das Modell und gibt es mit der gemessenen Reihe aus.

1. Tempo: $(x_{y_1} - x_{y_0}) / (y_1 - y_0)$ zwischen Basisjahr, Horizont und 2130, aus der Jahrestabelle des Laufs
   (bei der Lebenserwartung die gerechnete). Wer das Tempo eintippt, bekommt den Stützpunkt, mit dem die eigene Linie
   genau dieses Tempo hat: Sie beginnt beim Messwert oder beim Pfad des Szenarios, je nach Schalter der Karte, und geht
   durch einen Zwischenwert ([Entscheid Q-2.12 (Stützpunkte für Entwicklungen)](Q-2-parameter.md#q-2-12), Punkte 6
   und 7).
2. Trend: $b = \sum_t (t - \bar t)(x_t - \bar x) / \sum_t (t - \bar t)^2$ über alle gemessenen Jahre im Fenster
   (@eq-trend-vergangenheit im Kapitel «Unsicherheit»).
3. Die gemessenen Reihen 1981 bis 2025 kommen mit Quelle und Zelle aus den Originaldateien des BFS im Repo:
   Lebenserwartung bei Geburt, Geburtenziffer, Ein- und Auswanderungen.

**Begründung:** Wer einen Stützpunkt setzt, soll sehen, was er bedeutet: Wie schnell müsste die Lebenserwartung
steigen, und wie schnell ist sie gestiegen? Die Webseite rechnet nichts selbst
([Entscheid G-4.6 (Jede Zahl aus einem Lauf)](G-4-pruefung-und-freigabe.md#g-4-6)); darum kommen Tempo und Trend aus
dem Modell. Der Trend ist eine Ausgleichsgerade über alle Jahre des Fensters, nicht der Unterschied zwischen zwei
Randjahren: Ein einzelnes Jahr wie 2015 (Grippewelle) oder 2020 (Pandemie) verschöbe sonst den Trend stark, wenn es am
Rand liegt. Das Fenster ist so lang wie der Weg vom Basisjahr zum Stützpunkt 2055, 30 Jahre; so vergleicht die
Webseite gleich lange Strecken der Vergangenheit und der Zukunft. Die Lebenserwartung meldet das BFS bis 2014 nur
für einzelne Jahre (2000, 2005, 2010); die Ausgleichsgerade nimmt die gemessenen Jahre, wie sie sind.

**Quellen:**

- `bfs_lebenserwartung` (BFS, Lebenserwartung 1981–2025), Fundstelle: Spalten B und C «Bei der Geburt», Zeilen 5
  bis 23.
- `bfs_geburten_geburtenziffer` (BFS, Lebendgeburten nach Alter der Mutter und zusammengefasste Geburtenziffer),
  Fundstelle: Zeile 25 der Blätter «2020-2025», «2002-2020», «1990-2001» und «1960-1989».
- `bfs_wanderung_staatsangehoerigkeit` (BFS, Internationale Wanderung der ständigen Wohnbevölkerung), Fundstelle:
  Spalten B (Einwanderung, Total) und E (Auswanderung, Total), Zeilen 4 bis 48.

**Verworfene Alternativen:**

- Trend als Unterschied zwischen erstem und letztem Jahr: hängt an zwei einzelnen Jahren.
- Ein kürzeres Fenster, etwa zehn Jahre: Die Jahre 2015 und 2020 wögen schwer.
- Das ganze Fenster ab 1981: mischt Jahrzehnte mit anderem Tempo in den Trend der Gegenwart.
- Tempo und Trend im Browser rechnen: Die Seite würde selbst rechnen, und die Zahlen wären nicht im Repo geprüft.

**Wirkung:** keine auf die Kernzahlen; Tempo und Trend sind Ausgaben für die Webseite. Bis zu dieser Fassung rechnete die
Eingabe des Tempos immer ab dem Pfad des Szenarios (1,40), obwohl die eigene Linie beim Messwert (1,28) beginnt: Wer
−0,005 Kinder pro Jahr eintippte, bekam eine Linie mit −0,001. Jetzt ist es −0,005 (Stützpunkt 2055: 1,13 statt 1,25).

**Im Modell:** `past_trend`, `pace`, `pace_support`, `cards`, `card_runs`, `CARDS` und `TREND_YEARS` in `src/ahv_model/web_export.py`;
gemessene Reihen in `validation/reference/bfs_annahmen_1981_2025.csv`, geschrieben von
`scripts/reference_bfs_annahmen.py`.

**Regler:** nein; Tempo und Trend folgen aus den Stützpunkten und den Messungen.

**Geprüft:** `tests/test_web_sliders.py` (`test_the_trend_of_the_past_is_a_line_through_every_year`,
`test_every_card_has_its_past_with_source_and_its_trend`); `tests/test_web_sheet.py`
(`test_the_pace_a_reader_types_is_the_pace_of_the_line`); `uv run ahv check` prüft die Referenzdatei.

**Festgelegt von:** der KI (Claude).

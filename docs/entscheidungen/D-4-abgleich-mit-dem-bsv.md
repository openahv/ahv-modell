# D-4 Abgleich mit dem BSV

Teil von [D Finanzen](README.md#d-finanzen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Das Modell wird an den Finanzperspektiven des BSV vom 2.7.2026 gemessen
(geltende Ordnung, Referenzszenario, 2026–2040). Diese Seite regelt die Prüfschwellen, den Startbestand, wie eine
Abweichung erklärt und geprüft wird, was gilt, wenn das Modell eine Schwelle verfehlt, und wie Ergebnisse nach 2040
gekennzeichnet sind. Die Grundsätze jeder Prüfung stehen in [V-1 Grundsätze](V-1-grundsaetze.md).

<a id="d-4-1"></a>

## D-4.1 Prüfschwellen gegen die Finanzperspektiven

**Frage:** Wie genau muss das Modell die Finanzperspektiven des Bundesamts für Sozialversicherungen (BSV) treffen?

**Entscheid:** Im Referenzszenario 2026 bis 2040 gilt je Jahr ±1 Prozent bei Ausgaben, Einnahmen ohne Kapitalertrag und
Beiträgen, ±1 Prozent einer Jahresausgabe beim Umlageergebnis und ±5 Prozent einer Jahresausgabe beim Fonds, als
Prüfschwellen und nicht als Abnahmegrenzen.

1. Ausgaben, Einnahmen, Umlageergebnis und Fonds werden zu laufenden Preisen verglichen, die Beiträge zu Preisen von
   2025; der BSV-Nachbau prüft alle in beiden Preisbasen.
2. Eine Jahresausgabe ist die Ausgabe des BSV im selben Jahr.
3. Die Schwellen gelten nur für das Referenzszenario; die Szenarien «tief» und «hoch» des BSV sind kein Ziel.
4. Die Schwellen stehen in `validation/tolerances.yaml`
   ([Entscheid V-1.1 (Prüfschwellen vorab festgelegt)](V-1-grundsaetze.md#v-1-1)).

**Begründung:** Das Modell rechnet mit denselben Eingaben wie das BSV: seinen veröffentlichten Annahmen
([Entscheid D-4.3 (Basisfall mit den veröffentlichten Annahmen)](D-4-abgleich-mit-dem-bsv.md#d-4-3)) und, für den
Abgleich, derselben Bevölkerung ([Entscheid D-4.2 (Startbestand für den Abgleich mit dem BSV)](D-4-abgleich-mit-dem-bsv.md#d-4-2)).
Eine Abweichung kommt dann aus der Mechanik, aus der Rundung der Annahmen oder aus der nicht veröffentlichten Bauweise
des BSV. Die Schwellen sollen einen Fehler der Mechanik erkennen. Das BSV rundet seine Annahmen auf 0,1 Prozentpunkte;
schon eine Abweichung von 0,05 Prozentpunkten pro Jahr in einer Wachstumsrate ergibt nach 15 Jahren rund 0,75 Prozent
(Handrechnung: 15 mal 0,05 Prozentpunkte). ±1 Prozent je Jahr bei den Flüssen lässt diese Rundung zu, aber kaum mehr.

Das Umlageergebnis ist die Differenz zweier Grössen mit je ±1 Prozent; ohne eigene Schwelle liessen Ausgaben und
Einnahmen zusammen fast das Doppelte zu. Es wird darum in Prozent der Ausgaben gemessen, mit ±1 Prozent. Der Fonds
sammelt die Abweichungen aller Jahre seit 2026. Eine Schwelle von ±1 Prozent wäre nach einigen Jahren kaum zu halten,
auch wenn jeder Fluss stimmt; ±5 Prozent einer Jahresausgabe sind 2040 rund 4,3 Mrd. Franken (Ausgaben des BSV 2040:
85’700 Mio. Franken). Die Beiträge haben eine eigene Schwelle, weil sie die grösste Einnahme sind und ihr Weg über
Erwerbsvolumen, Lohn und Strukturfaktor eine eigene Überleitung hat (Kapitel «Erwerb und Lohnsumme»).

Die Szenarien «hoch» und «tief» des BSV verbinden die Bevölkerungsszenarien des BFS mit gegenläufigen Annahmen zur
Höhe der Renten, damit die Spanne des Umlageergebnisses gross wird. Die Szenarien des Modells übernehmen diese
Verbindung nicht ([Entscheid L-1.1 (Drei Szenarien des BFS)](L-1-szenarien-und-rechtsstand.md#l-1-1)); ihre Tabellen
liegen als Referenzwerte vor, ohne Schwelle. Dass die Schwellen Prüfschwellen sind, regelt
[Entscheid V-1.2 (Folge einer Überschreitung)](V-1-grundsaetze.md#v-1-2).

**Quellen:**

- `bsv_fp_2026_geltende_ordnung_nominal` (BSV, Finanzperspektiven zu laufenden Preisen), Blatt «Referenzszenario»,
  2026–2040: Ausgaben, Einnahmen, Umlageergebnis, Kapital.
- `bsv_fp_2026_geltende_ordnung` (BSV, Finanzperspektiven zu konstanten Preisen 2025), Blatt «Referenzszenario»,
  2026–2040: dieselben Grössen und die Beiträge.
- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen 2026), S. 1, Tabelle «Exogene Annahmen, Indikatoren»: Annahmen
  auf 0,1 Prozentpunkte gerundet.
- `bsv_basismodell_2025_methodenbeschrieb` (BSV, Methodenbeschrieb zum Basismodell der AHV-Ausgaben), S. 24: Bau der
  Szenarien «hoch» und «tief».

**Verworfene Alternativen:**

- Einheitlich ±1 Prozent auch für den Fonds: zu streng, weil sich kleine jährliche Abweichungen über 15 Jahre
  aufsummieren.
- Keine eigene Schwelle für das Umlageergebnis: Ausgaben und Einnahmen liessen zusammen fast das Doppelte zu.
- Eine harte Abnahmegrenze von ±1 Prozent: liesse sich nur mit einem Faktor halten, der dem Verlauf des BSV folgt
  ([Entscheid D-4.3 (Basisfall mit den veröffentlichten Annahmen)](D-4-abgleich-mit-dem-bsv.md#d-4-3)).
- Schwellen auch für die Szenarien «tief» und «hoch» des BSV: anders gebaut als die Szenarien des Modells.

**Wirkung:** Ergebnis 2026–2040 mit dem Bestand des BFS-Szenarios zu laufenden Preisen: Ausgaben in 15 von 15 Jahren
innerhalb (grösste Abweichung +0,69 Prozent, 2040), Einnahmen ohne Kapitalertrag in 15 von 15 (+0,90 Prozent, 2040),
Umlageergebnis in 15 von 15 (+0,95 Prozent einer Jahresausgabe, 2033), Fonds in 8 von 15 (+8,15 Prozent einer
Jahresausgabe, 2040); die Beiträge zu Preisen von 2025 in 14 von 15 (+1,10 Prozent, 2040) (Kapitel «Validierung»,
Abschnitt «Abgleich mit dem BSV»; gerechnet von `uv run ahv build-docs`). Was daraus folgt, regelt
[Entscheid D-4.6 (Abnahme mit ausgewiesener Abweichung)](D-4-abgleich-mit-dem-bsv.md#d-4-6).

**Im Modell:** `validation/tolerances.yaml`, Einträge `expenditure`, `revenue_excl_capital_income`,
`pay_as_you_go_result`, `fund` und `contributions`. Code `src/ahv_model/validation.py` (`load_tolerances`,
`tolerance_of`, `compare_contributions_with_bsv`) und `src/ahv_model/finance_comparison.py` (`compare_finances_with_bsv`,
`finance_deviations`). Kapitel «Validierung», Abschnitt «Toleranzen» (die Tabelle entsteht aus der Datei).

**Regler:** nein. Prüfschwellen sind keine Annahmen des Modells; sie ändern sich nur durch einen neuen Entscheid.

**Geprüft:** `tests/test_validation.py` (`test_repository_file_is_valid`, `test_repository_file_names_its_decisions`);
`tests/test_back_calculation.py` (`test_the_gap_of_2040_is_the_one_the_tolerance_is_measured_on`);
`tests/test_reference_finanzen.py` (`test_bsv_values_come_from_the_right_cells`).

**Festgelegt von:** der KI (Claude).

<a id="d-4-2"></a>

## D-4.2 Startbestand für den Abgleich mit dem BSV

**Frage:** Mit welcher Bevölkerung startet das Modell, wenn es mit dem Bundesamt für Sozialversicherungen (BSV) verglichen
wird?

**Entscheid:** Für den Abgleich mit dem Bundesamt für Sozialversicherungen starten die Module B, C und D mit dem Bestand
Ende 2025 aus dem Referenzszenario des Bundesamts für Statistik, wie die Finanzperspektiven, und ein Lauf mit dem
beobachteten Bestand steht daneben.

1. Der Unterschied der beiden Läufe ist eine eigene Zeile der Überleitung.
2. Der Basisfall und alle Ergebnisse rechnen mit dem beobachteten Bestand
   ([Entscheid A-1.1 (Stichtag, Alter und Startbestand)](A-1-fortschreibung-der-bevoelkerung.md#a-1-1)); die
   Rückrechnung nimmt die Ist-Bevölkerung jedes Jahres.

**Begründung:** Die Finanzperspektiven des BSV beruhen auf den Bevölkerungsszenarien des BFS. Diese gehen vom
provisorischen Bestand Anfang 2024 aus und weichen Ende 2025 schon vom beobachteten Bestand ab. Startet das Modell mit
dem beobachteten Bestand, misst der Abgleich auch diesen Unterschied der Bevölkerung, nicht nur die Mechanik. Mit
derselben Bevölkerung wie das BSV misst die Abweichung, was das Modell anders rechnet. So vergleicht auch der Abgleich
mit dem BFS ([Entscheid A-4.2 (Startbestand für den Abgleich mit dem BFS)](A-4-abgleich-mit-dem-bfs.md#a-4-2)), und so
setzen Fachleute die Eingaben eines Vergleichsmodells in ihr eigenes ein ([Entscheid D-4.4 (Überleitung je Jahr)](D-4-abgleich-mit-dem-bsv.md#d-4-4)).

Die Wahl folgt nicht dem besseren Treffer: Mit dem beobachteten Bestand läge die Lücke des Fonds 2040 kleiner. Der Lauf
mit dem beobachteten Bestand bleibt sichtbar, damit der Unterschied im Startbestand nicht verschwindet.

**Quellen:**

- `bfs_szenarien_2025_einzelalter` (BFS, Szenarien 2025–2055 nach Einzelalter), Referenzszenario A-00-2025: Bestand
  Ende 2025 (Tabelle `population_scenarios`).
- `bsv_basismodell_2025_methodenbeschrieb` (BSV, Methodenbeschrieb zum Basismodell), S. 24: Szenarien des BSV auf den
  Bevölkerungsszenarien des BFS.

**Verworfene Alternativen:**

- Der beobachtete Bestand für den Abgleich: bessere Information über 2025, aber der Abgleich mässe dann auch den
  Unterschied der Bevölkerung; er bleibt als Zeile der Überleitung sichtbar.

**Wirkung:** Die Lücke des Fonds 2040 beträgt mit dem Bestand des BFS-Szenarios +8,15 und mit dem beobachteten Bestand
+6,68 Prozent einer Jahresausgabe; die Zeile «Startbestand» der Überleitung macht 2040 −1,47 Prozentpunkte aus. Ausgaben und
Umlageergebnis liegen in beiden Läufen in 15 von 15 Jahren innerhalb der Schwelle (grösste Abweichung der Ausgaben +0,69 gegen +0,88
Prozent), der Fonds in 8 gegen 9 Jahren (Kapitel «Finanzierung und Fonds», Abschnitt «Abgleich mit dem BSV»;
gerechnet von `uv run ahv build-docs`).

**Im Modell:** Tabelle `population_scenarios` in `parameters/base.yaml`. Code `src/ahv_model/validation.py`, Konstante
`START_FOR_BSV`; Spalte «Startbestand» der Überleitung in `src/ahv_model/finance_comparison.py`, Funktion
`explain_fund_gap_by_cause`.

**Regler:** nein, eine Regel des Abgleichs.

**Geprüft:** `tests/test_back_calculation.py` (`test_causes_with_the_observed_start`);
`tests/test_bsv_reconstruction.py` (`test_reconstruction_compares_with_the_reference_scenario_of_the_bsv`).

**Festgelegt von:** der KI (Claude).

<a id="d-4-3"></a>

## D-4.3 Basisfall mit den veröffentlichten Annahmen

**Frage:** Darf der Basisfall an die Ergebnisse des Bundesamts für Sozialversicherungen (BSV) angepasst werden, damit er
die Prüfschwellen hält?

**Entscheid:** Nein, der Basisfall rechnet mit den veröffentlichten Annahmen des Bundesamts für Sozialversicherungen, ohne
Faktor auf dessen Verlauf und ohne eine Formel, die nach dessen Ergebnissen gewählt ist.

1. Der BSV-Nachbau ([Entscheid D-4.5 (BSV-Nachbau)](D-4-abgleich-mit-dem-bsv.md#d-4-5)) läuft als markierter
   Parametersatz daneben, nie als Basisfall.
2. Kalibrierungsfaktoren messen nur das Basisjahr an der Rechnung
   ([Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4)).

**Begründung:** Die amtliche Zahl geht vor ([Entscheid Q-1.1 (Amtliche Quellen als Grundlage)](Q-1-quellen.md#q-1-1)),
und die Ergebnisse des BSV sind selbst eine Prognose. Würde das Modell sie nachbilden, übernähme es die nicht
veröffentlichte Bauweise des BSV samt ihren Schwächen. Wie gross dieses Risiko ist, zeigen die Finanzperspektiven vom Mai
2024, die auf lange Sicht zu hoch lagen: Die Parameter zweier Formeln wurden so gewählt, dass die Projektionen zu früheren Projektionen passten
(Bericht über die Administrativuntersuchung, Rz. 140); der Bericht nennt das methodisch fragwürdig (Rz. 141). Ein Modell
auf eine fremde Prognose zu eichen, ist das grössere Risiko als eine ausgewiesene Abweichung.

In der Fachpraxis ist der Abgleich mit Ist-Werten der Normalfall. Die EU hält die implizite Beitragsrate des Basisjahres
fest, ausser das Gesetz ändert sie; Kanada leitet seine Faktoren aus dem Vergleich mit Ist-Werten ab und legt sie offen. Es gibt Ausnahmen: Das
britische Government Actuary's Department glich einen Teil der Beiträge 2021/22 an eine Schätzung der Steuerbehörde an, weil die Pandemie das letzte
Ist-Jahr verzerrt hatte.
Das Congressional Budget Office setzt die Eingaben der Trustees der US-Sozialversicherung in sein eigenes Modell und
erklärt so 81 Prozent (gemessen am BIP) und 85 Prozent (gemessen an der beitragspflichtigen Lohnsumme) der Differenz der
Bilanz über 75 Jahre; den Rest weist es als anderen Ansatz aus (Dezember 2019, Tabelle 3). Das Modell hält es ebenso: Es
erklärt die Abweichung ([Entscheid D-4.4 (Überleitung je Jahr)](D-4-abgleich-mit-dem-bsv.md#d-4-4)) und lässt sie stehen.

**Quellen:**

- `edi_untersuchung_finanzperspektiven_2025` (EDI, Bericht über die Administrativuntersuchung), Rz. 140 (S. 46) und
  Rz. 141 (S. 47).
- `ec_ageing_report_2024_assumptions` (Europäische Kommission, Ageing Report 2024), Teil II, Abschnitt 1.3.5 (S. 94):
  implizite Beitragsrate des Basisjahres fest.
- `cpp_actuarial_report_32` (Chefaktuar Kanada, 32. Bericht zum CPP), Anhang B, Abschnitt B.7.1 (S. 137): Faktoren aus
  dem Vergleich mit Ist-Werten.
- `gad_quinquennial_review_2020` (Government Actuary's Department, Quinquennial Review of the National Insurance Fund as at April 2020),
  Anhang E, Ziffern E.9 bis E.12 (S. 43): Beiträge der Klasse 1 an eine Schätzung angeglichen.
- `cbo_social_security_comparison_2019` (Congressional Budget Office, Vergleich mit den Projektionen der Trustees,
  Dezember 2019), S. 8, Tabelle 3: Mit den Eingaben der Trustees verschwinden 81 und 85 Prozent der Differenz, der Rest
  kommt aus dem Ansatz.

**Verworfene Alternativen:**

- Den Basisfall auf den BSV-Nachbau setzen: Dessen Werte sind aus dem Ergebnis des BSV zurückgerechnet.
- Ein Faktor auf den Verlauf des BSV, je Jahr oder als Trend: kann Fehler der Mechanik verdecken und ist das Vorgehen
  hinter den zu hohen Ausgaben von 2024.
- Eine Formel nach dem BSV biegen, zum Beispiel das Anlageergebnis mit zwei geschätzten Werten
  ([Entscheid D-2.3 (Anlageergebnis)](D-2-fonds-und-anlageergebnis.md#d-2-3)) oder den Anteil des ersten Jahres der
  Mehrwertsteuer aus der Variante des BSV
  ([Entscheid D-1.3 (Mehrwertsteuer im ersten Jahr einer Änderung)](D-1-einnahmen.md#d-1-3)).
- Die Schwellen lockern: widerspricht [Entscheid V-1.1 (Prüfschwellen vorab festgelegt)](V-1-grundsaetze.md#v-1-1).

**Wirkung:** Der Basisfall bleibt bei den veröffentlichten Annahmen, und die Lücke zum BSV bleibt offen
([Entscheid D-4.6 (Abnahme mit ausgewiesener Abweichung)](D-4-abgleich-mit-dem-bsv.md#d-4-6)). Wie viel schon die Rundung der
Annahmen bewirken kann, zeigt der Nachbau: Mit vier Annahmen je 0,02 Prozentpunkte tiefer steht der Fonds 2040 bei 22’747 statt
25’721 Mio. Franken ([Kernzahlen der Läufe](kernzahlen.md#bsv_nachbau)), und alle Schwellen halten.

**Im Modell:** Die Annahmen des BSV als amtliche Parameter mit ihren veröffentlichten Werten: `inflation`,
`real_wage_growth`, `structural_factor_men`, `structural_factor_women`, `vat_real_growth`, `fund_real_return`. Die
Kalibrierungsfaktoren `contribution_calibration` und `pension_calibration` haben je einen einzigen Wert; die Prüfung
der Parameter in `src/ahv_model/parameters.py` weist einen Zeitpfad eines Kalibrierungsfaktors ab. Der Nachbau steht in
`parameters/scenarios/bsv_nachbau.yaml`.

**Regler:** nein, ein Grundsatz. Die Annahmen selbst haben Regler
([Entscheid B-1.1 (Reales Lohnwachstum als Eingabe)](B-1-loehne.md#b-1-1)).

**Geprüft:** `tests/test_rules_across_modules.py` (`test_a_time_path_of_a_calibration_factor_is_refused`);
`tests/test_bsv_reconstruction.py` (`test_the_file_is_the_reconstruction`); die Prüfung c1 der Mechanik am
Code ([Entscheid V-4.1 (Test zur Korrektur von 2024)](V-4-die-korrektur-von-2024.md#v-4-1)) fand keinen Faktor, der auf eine
frühere Projektion geeicht ist; Ergebnis und geprüfte Teile stehen im Kapitel «Validierung», Abschnitt «Test c: Hätten wir
die Ausgaben 2024 auch zu hoch projiziert?».

**Festgelegt von:** der KI (Claude).

<a id="d-4-4"></a>

## D-4.4 Überleitung je Jahr

**Frage:** Wie wird eine Abweichung des Modells von den Finanzperspektiven des Bundesamts für Sozialversicherungen (BSV)
erklärt?

**Entscheid:** Eine Überleitung zerlegt die Lücke des Fonds je Jahr in Teile und Ursachen, mit einem Rest und mit
eigenen Zeilen für das, was sich aus den Veröffentlichungen des Bundesamts für Sozialversicherungen nicht herleiten
lässt.

1. Teile: Beiträge, Bundesbeitrag, Mehrwertsteuer, übrige Einnahmen, Ausgaben, Zins auf der Lücke, Rest des
   Anlageergebnisses und Rundung des BSV.
2. Ursachen der Beiträge: Erwerbsvolumen gegen die Vollzeitäquivalente des BSV, «nicht veröffentlichte Bauweise oder
   Annahmen des BSV» und Rest; Ursachen der Ausgaben: 13. Altersrente und «von keiner Annahme erklärt»; dazu der
   Startbestand als eigene Spalte.
3. Die Zwischengrössen (Erwerbsvolumen, Lohnsumme, Strukturfaktor) stehen in der Jahrestabelle
   ([Entscheid G-3.5 (Zwischengrössen für die Nachrechnung)](G-3-technik-und-aufbau.md#g-3-5)).

**Begründung:** Der Fonds des Modells und der des BSV folgen derselben Gleichung, $F(t) = F(t-1) + E(t) - A(t) + K(t)$.
Die Lücke eines Jahres setzt sich darum genau aus den Lücken ihrer Teile zusammen, dazu dem Zins auf der Lücke des
Vorjahres und dem Rest des Anlageergebnisses (die Formel des Modells auf den Zahlen des BSV minus dessen
Anlageergebnis). Die Summen der Teile seit 2026 ergeben die Lücke selbst; nichts bleibt unerklärt, ausser in den
ausgewiesenen Restzeilen. Die Lücke der Beiträge wird wie ihr Verhältnis zum BSV aufgeteilt, jeder Faktor mit dem Anteil
seines Logarithmus, damit sich die Ursachen genau addieren. Das BSV veröffentlicht die Ausgaben nur als Summe und als
13. Altersrente; feiner lässt sich die Lücke der Ausgaben nicht teilen.

Zwei Zeilen sagen offen, was das Modell nicht erklären kann. Die veröffentlichten Annahmen des BSV zu
Vollzeitäquivalenten, Reallohn und Strukturfaktor ergeben aus seinen Beiträgen 2025 mehr Beiträge, als es ausweist
(Kapitel «Erwerb und Lohnsumme»); wie es sie verbindet, ist nicht veröffentlicht. Und die Ausgaben des BSV haben einen
Verlauf, den keine veröffentlichte Annahme erklärt; das BSV schreibt, sein neues Modell hebe die Renten kurz- und
mittelfristig und gleiche das bis 2040 aus. Beide Zeilen sind Streitpunkte
([Entscheid L-3.4 (Unklarheiten und Streitpunkte)](L-3-sensitivitaet-und-unsicherheit.md#l-3-4)).

So zerlegen auch andere ihre Abweichungen: das Congressional Budget Office gegenüber den Trustees der
US-Sozialversicherung, die Trustees ihre Änderungen von Jahr zu Jahr, das britische Office for Budget Responsibility die
Abweichung seiner Prognosen vom Ist und das BSV seine Fassung 2026 gegenüber 2025, je in Ursachen und einen Rest.
Erklären statt anpassen hält das Modell unabhängig
([Entscheid D-4.3 (Basisfall mit den veröffentlichten Annahmen)](D-4-abgleich-mit-dem-bsv.md#d-4-3)).

**Quellen:**

- `bsv_fp_2026_geltende_ordnung_nominal` (BSV, Finanzperspektiven zu laufenden Preisen), Blatt «Referenzszenario»,
  2026–2040: alle Teile des Fonds.
- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen 2026), S. 1: Annahmen zu Vollzeitäquivalenten, Reallohn und
  Strukturfaktor.
- `bsv_fp_2026_veraenderungsanalyse` (BSV, AHV-Finanzperspektiven 2026 gegenüber 2025), S. 1–3: neues Modell verteilt
  die Ausgaben um; S. 2–4: Zerlegung der Änderung in Ursachen.
- `ssa_trustees_2026` (Trustees der US-Sozialversicherung, Bericht 2026), Tabelle IV.B9 (S. 84): Zerlegung der
  Änderungen.
- `cbo_social_security_comparison_2019` (Congressional Budget Office, Vergleich mit den Projektionen der Trustees,
  Dezember 2019), S. 8, Tabelle 3: Differenz nach Eingaben und Ansatz zerlegt.
- `obr_forecast_evaluation_2026` (Office for Budget Responsibility, Forecast evaluation report, Juni 2026), Ziffern 2.20
  (S. 11), 3.23 (S. 30) und 3.28 (S. 34): Abweichungen der Prognosen vom Ist nach Ursachen zerlegt.

**Verworfene Alternativen:**

- Die Abweichung anpassen statt erklären: siehe
  [Entscheid D-4.3 (Basisfall mit den veröffentlichten Annahmen)](D-4-abgleich-mit-dem-bsv.md#d-4-3).
- Die Ausgaben feiner zerlegen: Das BSV veröffentlicht keine Teile ausser der 13. Altersrente.
- Ursachen nur in Worten: nicht nachrechenbar; die Zerlegung muss sich zur Lücke addieren.

**Wirkung:** Die Lücke des Fonds 2040 von +8,15 Prozent einer Jahresausgabe setzt sich so zusammen (Prozentpunkte):
Beiträge aus dem Erwerbsvolumen +2,44, aus der nicht veröffentlichten Bauweise oder den Annahmen des BSV +4,96, Rest der
Beiträge −1,58, 13. Altersrente +0,64, Ausgaben, die keine Annahme erklärt, +0,75, Bundesbeitrag −0,34, Mehrwertsteuer
und übrige Einnahmen −0,41, Zins, Rest des Anlageergebnisses und Rundung +1,68; der beobachtete Startbestand änderte
sie um −1,47 (Kapitel «Finanzierung und Fonds», Überleitung nach Ursachen; gerechnet von `uv run ahv build-docs`).

**Im Modell:** Code `src/ahv_model/finance_comparison.py`, Funktionen `explain_fund_gap_with_bsv`,
`explain_fund_gap_by_cause` und `cumulated_fund_gap`; `src/ahv_model/validation.py`, Funktionen
`explain_contribution_gap_with_bsv` und `explain_expenditure_gap_with_bsv`. Gleichung der Fortschreibung `@eq-fonds` im
Kapitel «Finanzierung und Fonds».

**Regler:** nein, eine Auswertung.

**Geprüft:** `tests/test_back_calculation.py` (`test_parts_of_a_year_add_up_to_the_change_of_the_gap`,
`test_sums_since_2026_add_up_to_the_gap`, `test_causes_add_up_to_the_gap_of_the_fund`, `test_causes_of_2040`,
`test_causes_with_the_observed_start`).

**Festgelegt von:** der KI (Claude).

<a id="d-4-5"></a>

## D-4.5 BSV-Nachbau

**Frage:** Liegt eine Abweichung von den Finanzperspektiven des Bundesamts für Sozialversicherungen (BSV) in der Rundung
seiner veröffentlichten Annahmen oder in der Mechanik des Modells?

**Entscheid:** Ein markierter Parametersatz verschiebt jede veröffentlichte Annahme des Bundesamts für
Sozialversicherungen, die das Modell nutzt, ab 2026 fest um −0,05, 0 oder +0,05 Prozentpunkte: Hält eine Kombination
alle Schwellen, erklärt die Rundung die Abweichung.

1. Verschoben werden Teuerung, reales Lohnwachstum, Strukturfaktor der Männer und der Frauen, reales Wachstum der
   Mehrwertsteuer und reale Rendite; die Fortsetzungen nach 2040 gehen mit.
2. Gerechnet wird zuerst das volle Raster, 3⁶ = 729 Läufe.
3. Eine Kombination hält, wenn alle Schwellen 2026–2040 zu laufenden Preisen und zu Preisen von 2025 halten.
4. Hält eine, folgt ein Raster von 0,01 Prozentpunkten. Es gilt die Kombination mit der kleinsten grössten Verschiebung, bei
   Gleichstand die mit der kleinsten Summe der Beträge, dann die mit der kleinsten Auslastung einer Schwelle.
5. Hält keine, zeigt die Datei den besten Versuch.

**Begründung:** Das BSV veröffentlicht seine Annahmen auf 0,1 Prozentpunkte gerundet; die wahren Werte können also bis
0,05 Prozentpunkte daneben liegen. Eine feste Verschiebung in allen Jahren ist die einfachste Abweichung, die zur
Rundung passt. Eine Verschiebung je Jahr wäre ein Pfad, der nach den Ergebnissen des BSV gewählt ist. Verschoben werden
nur Annahmen, die das Modell als Eingabe nutzt; die Annahme zu den Vollzeitäquivalenten ist keine, weil das
Erwerbsvolumen aus den Szenarien des BFS kommt
([Entscheid B-2.1 (Erwerbsquoten aus den Szenarien des BFS)](B-2-erwerbstaetige.md#b-2-1)); ihr Unterschied steht in
der Überleitung. Die Beiträge zeigen nur die Summe der Wirkungen von Lohnwachstum und Strukturfaktoren, nicht ihre
Aufteilung; darum gehen alle Annahmen ins Raster, nicht nur die Strukturfaktoren.

Das volle Raster macht keine Annahme darüber, in welche Richtung eine Schwelle sich bewegt; eine Suche Annahme um
Annahme könnte eine haltende Kombination übersehen. Die Auswahlregel nimmt von der Rundung so wenig wie möglich in
Anspruch. Beide Preisbasen gelten, weil das BSV beide veröffentlicht
([Entscheid Q-3.1 (Referenzwerte und Preisbasis)](Q-3-referenzwerte.md#q-3-1)). Die Werte des Satzes folgen aus der
Regel und sind nicht frei gewählt. Findet sich keine Kombination, liegt die Abweichung nicht allein in der Rundung;
dann muss die Rückrechnung zeigen, ob die Mechanik stimmt
([Entscheid D-4.6 (Abnahme mit ausgewiesener Abweichung)](D-4-abgleich-mit-dem-bsv.md#d-4-6)).

Das feine Raster hat bis zu 1,8 Millionen Kombinationen. Jede zu rechnen, brauchte Tage. Die Suche schätzt darum vor und bestätigt mit echten
Läufen. Die Minimalrente ist auf 5 Franken gerundet und macht Sprünge. Sie hängt an Teuerung und Reallohn, darum gibt es für jedes
Paar dieser zwei einen echten Lauf. In den übrigen vier Annahmen ist das Modell fast gerade: Auf dem groben Raster irrt die Schätzung
höchstens um 0,02 der Schwelle. Jede Kombination, die mit diesem Rand noch halten könnte, rechnet das Modell ganz.

Der Nachbau beweist nicht, dass die wahren Annahmen des BSV so liegen. Er zeigt, dass die Abweichung nicht grösser ist, als die Rundung
zulässt. Er ist knapp: Der Fonds braucht 99 Prozent seiner Schwelle.

**Quellen:**

- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen 2026), S. 1, Tabelle «Exogene Annahmen, Indikatoren»:
  Teuerung, Lohnindex real, Strukturfaktoren und Mehrwertsteuer, auf 0,1 Prozentpunkte gerundet.
- `bsv_fp_2026_lesehilfe` (BSV, Lesehilfe AHV-Tabelle), S. 4, Kommentar 11: reale Rendite 2 Prozent.
- `bfs_lik_indexierungstabellen` (BFS, Landesindex der Konsumentenpreise), Blatt «Index_y», Zellen M106 bis M116, und
  `bfs_lohnindex_t39` (BFS, Lohnindex), Blatt «2010-2025», Zellen L19 bis L29: gemessene Werte bis 2025, unverschoben.

**Verworfene Alternativen:**

- Eine Suche Schritt für Schritt, Annahme um Annahme: folgt nicht der Auswahlregel und kann haltende Kombinationen
  übersehen.
- Nur die Strukturfaktoren verschieben: Die Beiträge trennen sie nicht vom Lohnwachstum; allein bräuchten sie die
  ganze Rundung.
- Eine Verschiebung je Jahr: wäre ein Pfad nach den Ergebnissen des BSV.
- Auch die Annahme zu den Vollzeitäquivalenten verschieben: ist keine Eingabe des Modells.
- Ein Nachbau nur für die Beiträge, mit derselben Verschiebung der drei Lohnannahmen und nur an den Schwellen geprüft,
  die die Beiträge betreffen: prüfte nicht das ganze Modell; der Nachbau gilt für alle Schwellen von Modul B bis D.
- Den Nachbau als Basisfall: siehe [Entscheid D-4.3 (Basisfall mit den veröffentlichten Annahmen)](D-4-abgleich-mit-dem-bsv.md#d-4-3).

**Wirkung:** 35 der 729 Kombinationen halten alle Schwellen. Jede senkt mindestens zwei der drei Annahmen zu Reallohn und Strukturfaktoren. Auf dem feinen Raster
hält mit höchstens 0,01 Prozentpunkten keine. Die kleinste Verschiebung, die hält, ist −0,02 Prozentpunkte bei Teuerung, Reallohn und
beiden Strukturfaktoren. Mehrwertsteuer und Rendite bleiben. Der Fonds liegt 2040 damit 4,7 statt 8,1 Prozent einer Jahresausgabe über dem
BSV (Schwelle 5 Prozent), im Lauf mit dem beobachteten Bestand bei 22’747 statt 25’721 Mio. Franken
([Kernzahlen der Läufe](kernzahlen.md#bsv_nachbau)). Bis Version 1.0 hielt keine Kombination.

**Im Modell:** Szenariodatei `parameters/scenarios/bsv_nachbau.yaml` (Abweichungen bei `inflation`, `real_wage_growth`,
`structural_factor_men`, `structural_factor_women` und ihren Fortsetzungen nach 2040). Code `src/ahv_model/bsv_reconstruction.py`,
Funktionen `shifted`, `attempt`, `grid`, `best_attempt`, `finer_search` und `search`.

**Regler:** nein. Der Nachbau ist ein Parametersatz, der sich als Lauf wählen lässt.

**Geprüft:** `tests/test_bsv_reconstruction.py` (`test_the_grid_has_every_combination_of_three_steps`,
`test_35_of_729_combinations_keep_every_threshold`,
`test_the_reconstruction_is_the_smallest_shift_that_keeps_every_threshold`,
`test_the_finer_search_follows_the_rule_in_a_hand_example`,
`test_without_a_combination_that_holds_there_is_no_reconstruction`, `test_the_file_is_the_reconstruction`,
`test_measured_values_up_to_2025_stay`).

**Festgelegt von:** der KI (Claude).

<a id="d-4-6"></a>

## D-4.6 Abnahme mit ausgewiesener Abweichung

**Frage:** Was gilt, wenn das Modell den Abgleich mit dem Bundesamt für Sozialversicherungen (BSV) verfehlt und keine
Prüfung einen Fehler der Mechanik findet?

**Entscheid:** Das Modell gilt als abgenommen, mit offen ausgewiesener Abweichung, die Prüfschwellen bleiben
unverändert, und der Bericht nennt, welche Bedingungen des Abgleichs erfüllt sind und welche nicht.

1. Der Abgleich ist erfüllt, wenn (a) eine Überleitung je Jahr die Abweichung mit Rest zerlegt, (b) ein BSV-Nachbau alle
   Schwellen hält und (c) die Rückrechnung ±1 Prozent hält.
2. Fehlen (b) oder (c), ist die Abnahme nur zulässig, wenn unabhängige Prüfungen und die rollierende Rückrechnung keinen
   Fehler der Mechanik finden.
3. Das Verfehlen steht im Kapitel «Validierung», in der Kurzfassung, im Kapitel «Unklarheiten und Streitpunkte» und
   als Hinweis bei jeder Auswertung nach 2040
   ([Entscheid D-4.7 (Hinweis bei Ergebnissen nach 2040)](D-4-abgleich-mit-dem-bsv.md#d-4-7)).
4. «Abgenommen» heisst: intern zur Prüfung freigegeben. Die Prüfungen am Endstand haben andere KI-Modelle gemacht. Die Prüfung durch Fachleute, die
   das Modell nicht gebaut haben, steht aus.

**Begründung:** Stand der drei Bedingungen, aus den Läufen:

- **(a) erfüllt.** Die Überleitung zerlegt die Lücke des Fonds je Jahr nach Teilen und nach Ursachen und weist den Rest
  aus ([Entscheid D-4.4 (Überleitung je Jahr)](D-4-abgleich-mit-dem-bsv.md#d-4-4)).
- **(b) erfüllt.** Vier Annahmen des BSV um je 0,02 Prozentpunkte tiefer, innerhalb ihrer Rundung, und alle Schwellen halten
  ([Entscheid D-4.5 (BSV-Nachbau)](D-4-abgleich-mit-dem-bsv.md#d-4-5)). Bis Version 1.0 hielt keine Kombination.
- **(c) teilweise erfüllt.** Die Ausgaben der Rückrechnung liegen in 10 von 10 Jahren innerhalb ±1 Prozent, die
  Einnahmen ohne Kapitalertrag in 7 von 10; 2022 bis 2024 liegen sie darunter, weil das AHV-pflichtige Einkommen 2021 und 2022
  stärker wuchs, als das Modell es rechnet
  ([Entscheid V-2.3 (Prüfschwelle der Rückrechnung und Rechnungslegung)](V-2-rueckrechnung-2015-bis-2025.md#v-2-3)).

Gegen das BSV liegen die Flüsse in allen 15 Jahren innerhalb der Schwellen, die Beiträge in 14 von 15 und der Fonds
in 8 von 15; 2040 liegt er 8,1 Prozent einer Jahresausgabe über dem BSV (Schwelle 5 Prozent). Die
grösste Ursache sind Beiträge, die sich aus den Veröffentlichungen des BSV nicht herleiten lassen
([Entscheid D-4.4 (Überleitung je Jahr)](D-4-abgleich-mit-dem-bsv.md#d-4-4)).

Die Fachstandards sagen zweierlei. Eine Abweichung von einem Vergleichsmodell muss kein Fehler sein, sie gehört aber untersucht. Und liegen die Ergebnisse
gegen das Ist dauernd neben der Schwelle, braucht es eine Untersuchung, eine Anpassung oder einen engeren Gebrauch (SR 11-7, S. 15, und SR 26-2, S. 9). OpenAHV
wählt die Untersuchung und weist die Abweichung aus. Zusätzlich verlangen die Standards eine Prüfung durch Leute, die das Modell nicht gebaut haben (SR 11-7, S. 9;
AQuA Book, Kapitel 3). Darum steht Punkt 4 im Entscheid.

Gründe für die Abnahme: Erstens ist eine andere Projektion kein Beweis (SR 11-7, S. 13, seit April 2026 ersetzt durch SR 26-2, das den Satz nicht mehr enthält); unabhängige Modelle weichen
voneinander ab und werden mit einer Überleitung veröffentlicht, nicht angeglichen. Zweitens zählt die Rückrechnung gegen
das Ist mehr als der Vergleich mit dem BSV
([Entscheid V-1.1 (Prüfschwellen vorab festgelegt)](V-1-grundsaetze.md#v-1-1)), und sie trifft die Ausgaben in jedem
Jahr; die Einnahmen verfehlt sie nur wegen eines Sprungs des Einkommens. Drittens ist die aufsummierte Schwelle des
Fonds strenger, als die Schwellen der Flüsse zulassen: 15 Jahre mit je knapp 1 Prozent einer Jahresausgabe im
Umlageergebnis ergäben weit mehr als 5 Prozent. Viertens finden die Prüfungen, die im Repo nachvollziehbar sind, keinen
Fehler, den ein Faktor zudeckt oder der die Lücke erklärt: Die Prüfung c1 am Code findet keinen Faktor, der auf eine
frühere Projektion geeicht ist (Kapitel «Validierung», Abschnitt «Test c: Hätten wir die Ausgaben 2024 auch zu hoch
projiziert?»), in der rollierenden Rückrechnung driften die Ausgaben nur um rund 0,05 Prozentpunkte im Jahr
([Entscheid V-2.5 (Rollierende Rückrechnung)](V-2-rueckrechnung-2015-bis-2025.md#v-2-5)), und die Nachrechnung des
Stichjahres 2030 ohne Code führte ihre Abweichungen auf Konventionen zurück, die der Methodenbericht seither nennt, und
auf einen kleinen Rest (Kapitel «Validierung», Tabelle der Prüfstufen, Stufe 5). Die übrigen Prüfungen am Endstand nennt
die Seite «Qualitätssicherung» ([Entscheid G-4.8 (Qualitätssicherung am Endstand)](G-4-pruefung-und-freigabe.md#g-4-8)).
Fünftens zeigt die Korrektur von 2024, dass das Angleichen an eine Projektion das grössere Risiko ist (Bericht über die
Administrativuntersuchung, Rz. 140–141); derselbe Bericht bemängelt, dass beim BSV eine Rückrechnung gegen Ist-Werte
fehlte (Rz. 133 und 310). Das BSV selbst gibt für seine Projektion von 2013 einen Fehler der Ausgaben von 6 Prozent nach
zehn Jahren an und schreibt, mit Abweichungen dieser Grössenordnung sei oft zu rechnen (Hintergrunddokument vom
6.8.2024, S. 3). Sechstens prüft die Prognose mit dem damaligen Wissen das Modell zusätzlich an den früheren Prognosen
des BSV ([V-3 Prognose mit dem damaligen Wissen](V-3-prognose-mit-dem-damaligen-wissen.md)). Siebtens stützen zwei externe Modelle die
Ausgaben: Demografik und die KOF der ETH Zürich liegen 2040 mit denselben Annahmen je 2,3 Prozent unter OpenAHV (Kapitel «Validierung»,
Abschnitt «Vergleich mit zwei externen Modellen»). Über Einnahmen und Fonds sagen sie nichts. Was die Lücke verursacht,
bleibt ein Streitpunkt ([Entscheid L-3.4 (Unklarheiten und Streitpunkte)](L-3-sensitivitaet-und-unsicherheit.md#l-3-4)).

**Quellen:**

- `edi_untersuchung_finanzperspektiven_2025` (EDI, Bericht über die Administrativuntersuchung), Rz. 133 und 310
  (fehlende Rückrechnung), Rz. 140 (S. 46) und 141 (S. 47).
- `bsv_fp_2026_geltende_ordnung_nominal` und `bsv_fp_2026_geltende_ordnung` (BSV, Finanzperspektiven), Blatt
  «Referenzszenario», 2026–2040.
- `bsv_svs_2026_ahv_finanzen` (BSV, Finanzen der AHV), Blatt «AHV_AVS_2.2»: Betriebsrechnungen 2016–2025.
- `fed_sr_11_7` (Federal Reserve Board und Office of the Comptroller of the Currency, SR 11-7), S. 13: Ein
  Vergleichsmodell ist selbst eine Prognose; S. 13–15: Abweichungen werden untersucht; S. 9: Prüfung durch Unbeteiligte.
  `fed_sr_26_2` (Nachfolger seit 17.4.2026), Attachment, S. 9.
- `aqua_book_2025` (britische Regierung, The AQuA Book), Kapitel 3: Wer prüft, ist unabhängig von jenen, die gerechnet haben.
- `bsv_hintergrund_finanzperspektiven_2024` (BSV, Hintergrunddokument: Finanzperspektiven für die AHV, 6.8.2024), S. 3,
  Grafik 1 und Text darunter: Fehler der Ausgaben nach zehn Jahren 6 Prozent.
- `demografik_2024_vergleichsmodell` (Demografik für das BSV, Vergleichsmodell zu den AHV-Ausgaben), S. 15 und S. 16, Tabelle 6;
  `kof_2024_parsimonious_model` (KOF ETH Zürich für das BSV, A Parsimonious Model of AHV Expenditures), S. 26 und S. 27, Abbildung 10.

**Verworfene Alternativen:**

- Die Schwellen lockern oder die Fondsschwelle nachträglich ändern: widerspricht
  [Entscheid V-1.1 (Prüfschwellen vorab festgelegt)](V-1-grundsaetze.md#v-1-1).
- Ein Faktor auf den Verlauf des BSV oder eine Formel nach dem BSV biegen: siehe
  [Entscheid D-4.3 (Basisfall mit den veröffentlichten Annahmen)](D-4-abgleich-mit-dem-bsv.md#d-4-3).
- Jede Überschreitung als Fehler der Mechanik werten und abbrechen: Eine andere Projektion ist kein Beweis, und ohne
  Rechnung liesse sich keine Ursache finden.
- Ergebnisse nach 2040 sperren, bis eine Ursache beim BSV belegt ist: Die Bauweise des BSV ist nicht veröffentlicht; die
  Frage lässt sich aus veröffentlichten Quellen nicht klären, und das Modell bliebe ohne Langfristteil.

**Wirkung:** Die Zahlen stehen im Kapitel «Validierung» (Abschnitte «Toleranzen» und «Abgleich mit dem BSV») und in
`docs/_variables.yml`, gerechnet von `uv run ahv build-docs`: Fonds 2040 +8,1 Prozent einer Jahresausgabe über dem BSV,
im Nachbau +4,7 Prozent, Rückrechnung der Einnahmen in 7 von 10 Jahren innerhalb. Der
Nachbau als Lauf: [Kernzahlen der Läufe](kernzahlen.md#bsv_nachbau).

**Im Modell:** Kapitel «Validierung», Abschnitte «Toleranzen» und «Abgleich mit dem BSV»; Kapitel «Unklarheiten und
Streitpunkte», Abschnitt «Abgleich mit dem BSV: nicht erfüllt, abgenommen mit ausgewiesener Abweichung». Code
`src/ahv_model/finance_comparison.py` (`compare_finances_with_bsv`, `explain_fund_gap_by_cause`),
`src/ahv_model/bsv_reconstruction.py` (`search`) und `src/ahv_model/back_calculation.py` (`compare_back_calculation`).

**Regler:** nein.

**Geprüft:** `tests/test_bsv_reconstruction.py` (`test_the_file_is_the_reconstruction`);
`tests/test_back_calculation.py` (`test_expenditure_is_within_the_tolerance_in_every_year`,
`test_revenue_misses_the_tolerance_in_2022_to_2024`, `test_the_gap_of_2040_is_the_one_the_tolerance_is_measured_on`);
`tests/test_external_models.py` (`test_both_studies_lie_below_openahv_with_the_same_assumptions`); Nachrechnung eines Stichjahres ohne Code (Kapitel «Validierung», Stufe 5;
[Entscheid G-4.8 (Qualitätssicherung am Endstand)](G-4-pruefung-und-freigabe.md#g-4-8)).

**Festgelegt von:** der KI (Claude).

<a id="d-4-7"></a>

## D-4.7 Hinweis bei Ergebnissen nach 2040

**Frage:** Wie kennzeichnet das Modell Ergebnisse nach 2040, dem letzten Jahr des Abgleichs mit dem Bundesamt für
Sozialversicherungen (BSV)?

**Entscheid:** Jede Auswertung mit Werten nach 2040 trägt einen festen Hinweis, dass der Abgleich mit dem Bundesamt für
Sozialversicherungen nicht erfüllt ist, und die lange Form nennt die Lücke des Fonds 2040 und ihre Ursachen.

1. `uv run ahv run` zeigt alle Jahre bis 2130 und darunter den Hinweis; Tabellen und Grafiken mit Werten nach 2040 und
   der Vergleich zweier Stände tragen den kurzen Satz.
2. Der Wortlaut steht im Textkatalog ([Entscheid G-2.2 (Textkatalog und Übersetzung)](G-2-sprachen-und-texte.md#g-2-2));
   Lücke und Ursachen rechnet der Lauf.

**Begründung:** Werte nach 2040 beruhen auf der Mechanik, die den Abgleich nur teilweise erfüllt, und auf eigenen
Annahmen nach den amtlichen Horizonten
([Entscheid L-1.5 (Annahmen nach den amtlichen Horizonten)](L-1-szenarien-und-rechtsstand.md#l-1-5)). Wer sie liest,
soll das an der Stelle sehen, an der er die Zahl sieht, nicht nur im Bericht. Die Jahre auszublenden, nähme dem Modell
seinen Zweck, die Projektion bis 2130; das Modell ist mit ausgewiesener Abweichung abgenommen
([Entscheid D-4.6 (Abnahme mit ausgewiesener Abweichung)](D-4-abgleich-mit-dem-bsv.md#d-4-6)). Ein fester Wortlaut aus
dem Textkatalog ist überall gleich und übersetzbar. Die Lücke und ihre Ursachen kommen aus dem Lauf, damit sie nie
veralten ([Entscheid G-4.6 (Jede Zahl aus einem Lauf)](G-4-pruefung-und-freigabe.md#g-4-6)). Der Hinweis nennt das
Referenzszenario, weil nur dieses abgeglichen ist; er gilt für alle Szenarien.

**Quellen:** keine amtliche Quelle; Grundlage ist das Ergebnis des Abgleichs
([Entscheid D-4.6 (Abnahme mit ausgewiesener Abweichung)](D-4-abgleich-mit-dem-bsv.md#d-4-6)). Die Tabellen des BSV
enden 2040 (`bsv_fp_2026_geltende_ordnung_nominal`, Blatt «Referenzszenario», Jahre 2025 bis 2040).

**Verworfene Alternativen:**

- Werte nach 2040 nicht zeigen: Das Modell verlöre seinen langen Horizont, obwohl die Abweichung ausgewiesen ist.
- Den Hinweis nur im Bericht: Wer `ahv run`, Grafiken oder die Webseite nutzt, sähe ihn nicht.
- Lücke und Ursachen von Hand in den Text schreiben: veralteten beim nächsten Lauf.

**Wirkung:** Der Hinweis ändert keine Zahl. Auf dem heutigen Stand nennt er eine Lücke des Fonds 2040 von +8,1 Prozent
einer Jahresausgabe und ihre Ursachen nach der Überleitung. Jeder Lauf von `uv run ahv run` rechnet sie neu; dieselbe
Zahl steht in `docs/_variables.yml`, gerechnet von `uv run ahv build-docs`
([Entscheid D-4.6 (Abnahme mit ausgewiesener Abweichung)](D-4-abgleich-mit-dem-bsv.md#d-4-6)).

**Im Modell:** Textkatalog `src/ahv_model/texts/de.yaml`, Schlüssel `note_after_bsv`, `note_after_bsv_gap` und
`note_after_bsv_causes`. Code `src/ahv_model/finance_comparison.py`, Funktionen `last_year_of_bsv_comparison`,
`short_note_after_bsv_comparison` und `note_after_bsv_comparison`; `src/ahv_model/charts.py`, Funktion `chart_notes`;
Befehle `uv run ahv run` und `uv run ahv compare`.

**Regler:** nein.

**Geprüft:** `tests/test_bsv_note.py` (`test_note_names_the_decision_the_gap_of_the_fund_and_every_cause`,
`test_run_shows_the_years_after_the_comparison_with_the_note`, `test_run_of_the_back_calculation_has_no_note`,
`test_compare_adds_the_note_for_years_after_the_comparison`).

**Festgelegt von:** der KI (Claude).

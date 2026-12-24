# Qualitätssicherung

> **Bisher nur von KI geprüft; eine Prüfung durch Fachleute steht aus.** OpenAHV ist mit der KI Claude gebaut. Alle
> Prüfungen am Endstand stammen von KI-Modellen, von Tests und von Nachrechnungen. Fachleute für die AHV, für
> Demografie oder für Finanzperspektiven haben das Modell noch nicht geprüft. Sie sind ausdrücklich eingeladen, es zu
> tun: Wie Fragen, Einwände und Prüfungen ins Modell kommen, steht in [Mitarbeit](../CONTRIBUTING.md)
> ([Entscheid G-4.8 (Qualitätssicherung am Endstand)](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-8),
> [Entscheid G-1.8 (Weiterentwicklung ab Version 1.0)](entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-8)).

Diese Seite nennt jede Prüfung am Endstand mit ihrem Ergebnis und dem Ort im Repo. Verfehlte Ziele stehen genauso
offen da wie erreichte. Was das Modell nicht kann und was noch offen ist, steht auf der Seite
[Grenzen und offene Punkte](grenzen-und-offene-punkte.md). Jede Zahl auf dieser Seite stammt aus einem Entscheid, dem
Methodenbericht oder einem Befehl, der im Text steht
([Entscheid G-4.6 (Jede Zahl aus einem Lauf)](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-6)).

## Überblick

| Prüfung | Ergebnis | Entscheid |
|---|---|---|
| [Tests](#qs-tests) (`uv run pytest`) | rund 5’500 Tests, davon rund 500 der Webseite: alle bestanden, gut 50 übersprungen | [G-4.8](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-8) |
| [Stil und Typen](#qs-stil-und-typen) (`ruff`, `pyright`) | ohne Meldung | [G-3.3](entscheidungen/G-3-technik-und-aufbau.md#g-3-3) |
| [`uv run ahv check`](#qs-ahv-check) | ohne Fehler | [Q-1.5](entscheidungen/Q-1-quellen.md#q-1-5), [Q-1.7](entscheidungen/Q-1-quellen.md#q-1-7) |
| [Buchhaltung in jedem Lauf](#qs-buchhaltung) | Bilanzen gehen auf, sonst bricht der Lauf ab | [G-4.8](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-8) |
| [Zweites Rechenblatt, alle Jahre, Szenarien und Hebel](#qs-nachrechnung) | stimmt mit dem Modell überein (auf ein Millionstel); läuft bei jeder Änderung | [G-3.5](entscheidungen/G-3-technik-und-aufbau.md#g-3-5) |
| [Nachrechnung des Stichjahres 2030 ohne Code](#qs-nachrechnung) | Stand Version 1.0: Abweichungen erklärt; Tabelle dazu nicht im Repo | [G-3.5](entscheidungen/G-3-technik-und-aufbau.md#g-3-5) |
| [Abgleich mit dem BFS](#qs-bfs) (bis 2055) | **erfüllt** in allen drei Szenarien | [A-4.1](entscheidungen/A-4-abgleich-mit-dem-bfs.md#a-4-1) |
| [Abgleich mit dem BSV](#qs-bsv) (bis 2040) | **nicht erfüllt**, abgenommen mit ausgewiesener Abweichung | [D-4.1](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-1), [D-4.6](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-6) |
| [Vergleich mit zwei externen Modellen](#qs-externe-modelle) (Ausgaben bis 2040) | mit denselben Annahmen je 2,3 % unter OpenAHV, keine Schwelle festgelegt | [D-4.6](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-6) |
| [Rückrechnung 2016 bis 2025](#qs-rueckrechnung) | Ausgaben in 10 von 10 Jahren innerhalb, Einnahmen in 7 von 10 | [V-2.3](entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-3) |
| [Prüfung an der Vergangenheit](#qs-vergangenheit) | b2 und c2 erfüllt, b3 knapp erfüllt, **b1 verfehlt** | [V-3.12](entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12) |
| [Prüfung durch KI-Modelle](#qs-ki-pruefung) | gefundene Fehler behoben, Annahmen und Grenzen mit Wirkung genannt. Ein anderes Modell hat die zehn wichtigsten neuen Regeln geprüft, nicht den übrigen Code, die Rückrechnung und die Webseite | [G-4.2](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-2) |
| Prüfung durch Fachleute | **steht aus** | [G-4.8](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-8) |

## Automatische Prüfungen

Jeder Schritt dieses Abschnitts läuft bei jeder Änderung in der CI (`.github/workflows/ci.yml`): Lint, Format, Typen,
`uv run ahv check` und die Tests, dazu der Vergleich der Ergebnisse mit dem Hauptzweig und der Bau des Methodenberichts
([Entscheid G-4.1 (Freigabe durch Menschen)](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-1),
[Entscheid G-4.5 (Verschiebung der Ergebnisse in jedem Pull Request)](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-5)).

<a id="qs-tests"></a>

### Tests

`uv run pytest` führt die Tests aus, rund 5’500, davon rund 500 der Webseite (Stand Dezember 2026). Alle bestehen.
Gut 50 sind übersprungen, fast alle, weil eine Originaldatei ohne Erlaubnis zur Weitergabe nur lokal liegt
(`data/raw-local/`), einer, weil er nur unter Linux und macOS läuft, und einer, solange die Laufzeit für das
Rechnen im Browser nicht geholt ist (`web/fetch_pyodide.py`). Sie liegen unter [`tests/`](../tests/) und prüfen:

- **Formeln mit handgerechneten Beispielen**, für die Module A bis D (Stufe 1 der Validierung, Kapitel
  [Validierung](methodenbericht/validierung.qmd#sec-validierung)).
- **Die Rechenzeit:** Ein ganzer Lauf dauert unter 0,1 Sekunden
  (`tests/test_demography_model.py`, `test_full_run_takes_less_than_100_ms`;
  [Entscheid G-3.4 (Rechenzeit)](entscheidungen/G-3-technik-und-aufbau.md#g-3-4)).
- **Daten und Texte:** Quellen, Parameter, Tabellen, Referenzwerte und der Textkatalog.
- **Zahlen im Bericht:** Die Seite der [Kernzahlen der Läufe](entscheidungen/kernzahlen.md) muss mit einem neuen Lauf
  übereinstimmen (`tests/test_kernzahlen.py`); Zahlen, die kein Parameter steuert und die darum von Hand im Bericht
  oder in den Entscheiden stehen, hält meist ein Test gegen einen Lauf fest (`tests/test_report_numbers_by_hand.py`,
  `tests/test_typed_results.py`, `tests/test_validation_numbers.py`, `tests/test_benefits_docs.py`;
  [Entscheid G-4.6 (Jede Zahl aus einem Lauf)](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-6)).
- **Die Urteile der Prüfung an der Vergangenheit:** `tests/test_hindcast_report.py` hält die Kennzahlen des Laufs nach
  Plan fest, damit eine Änderung der Mechanik kein Urteil still ändert
  ([Entscheid V-3.12 (Urteile zu den Schwellen b1 bis b3)](entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12)).
- **Den Schutz des Hauptzweigs:** `tests/test_guard_hook.py`
  ([Entscheid G-4.1 (Freigabe durch Menschen)](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-1)).

<a id="qs-stil-und-typen"></a>

### Stil und Typen

- `uv run ruff check .` und `uv run ruff format --check .`: ohne Meldung. Regeln: E, F, W, I, B, UP, SIM, N, D und RUF,
  Zeilenlänge 100, Docstrings nach numpy (`pyproject.toml`, Abschnitt `[tool.ruff]`).
- `uv run pyright`: 0 Fehler, 0 Warnungen, im Modus «standard» über Code, Tests und Hooks
  (`pyproject.toml`, Abschnitt `[tool.pyright]`).

Werkzeuge und ihre Wahl: [Entscheid G-3.3 (Werkzeuge)](entscheidungen/G-3-technik-und-aufbau.md#g-3-3).

<a id="qs-ahv-check"></a>

### `ahv check`

`uv run ahv check` prüft jede Eingabe des Modells und rechnet jeden Parametersatz einmal. Am Endstand endet der Befehl
mit Exit-Code 0; seine Ausgabe nennt:

| Teil | Was geprüft wird | Ergebnis |
|---|---|---|
| Quellen | Herausgeber, Adresse, Abrufdatum und Nutzungsbedingungen jedes Eintrags in [`data/sources.yaml`](../data/sources.yaml) | 304 Einträge |
| Originaldateien und Prüfsummen | Jede Originaldatei ist vorhanden, und ihre SHA-256-Prüfsumme stimmt | 254 Quellen mit Datei |
| Entscheidkatalog | Jedes Kürzel in Quellen, Parametern, Szenariodateien und Toleranzen steht im Katalog | 222 Entscheide |
| Parameter | Jeder Wert in [`parameters/base.yaml`](../parameters/base.yaml) nennt Quelle mit Fundstelle oder Entscheid und, bei Annahmen, wer sie festgelegt hat | 238 Parameter |
| Tabellen | Altersprofile und Zeitreihen unter `data/processed/`, in `parameters/base.yaml` mit Quelle erklärt | 19 Dateien, 22’962 Werte |
| Szenariodateien und Sensitivität | Reglerbereiche, Art, Quellen und Entscheide der 45 Dateien unter `parameters/scenarios/` und der Bandbreiten in `parameters/sensitivity.yaml` | alle in Ordnung |
| Unsichere Annahmen | Zweiter Wert jeder grossen unsicheren Annahme mit Beleg in [`parameters/assumptions.yaml`](../parameters/assumptions.yaml) ([Entscheid L-3.6](entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-6)) | 12 Annahmen |
| Läufe | Jeder Parametersatz läuft einmal durch den Rechenkern (Basis, Tief, Hoch, Szenariodateien, Bandbreiten, unsichere Annahmen) | 81 Parametersätze gerechnet |
| Toleranzen | Prüfschwellen in [`validation/tolerances.yaml`](../validation/tolerances.yaml) mit Entscheid | 10 Toleranzen |
| Referenzwerte | Dateien unter `validation/reference/` | 15 Dateien, 5’137 Werte |

Zwei Arten von Hinweisen sind kein Fehler: Originaldateien, deren Nutzungsbedingungen die Weitergabe nicht erlauben
(unter anderem die Finanzperspektiven des BSV), liegen nicht im Repo; `uv run ahv update-data --only <Quelle> --apply`
holt sie, und ihre Prüfsumme gilt dann ([Entscheid Q-1.6 (Nutzungsbedingungen)](entscheidungen/Q-1-quellen.md#q-1-6)).
Der Abgleich läuft auch ohne sie, weil die Referenzwerte als Auszug im Repo liegen. Und zwei amtliche Parameter, die
Lebenserwartung mit 65 Jahren für Männer und Frauen, enden mit dem amtlichen Horizont 2055 ohne Fortsetzung: Sie sind
Vergleichswerte, keine Treiber, denn die Lebenserwartung bei Geburt steuert die Sterblichkeit
([Entscheid A-2.3 (Lebenserwartung bei Geburt steuert die Sterblichkeit)](entscheidungen/A-2-altersprofile-und-steuerung.md#a-2-3)).

Die Fundstelle eines Werts prüft der Befehl nur in der Form; ob die Zahl dort steht, prüfen Stichproben von Hand
([Entscheid Q-1.7 (Fundstelle je Wert)](entscheidungen/Q-1-quellen.md#q-1-7)).

<a id="qs-buchhaltung"></a>

### Buchhaltung in jedem Lauf

Jeder Lauf prüft sich selbst: Die Bevölkerung verändert sich genau um Geburten, Todesfälle und Wanderung, kein Bestand
wird negativ (`check_population` in `src/ahv_model/demography/projection.py`), und der Fonds verändert sich genau um
die Einnahmeposten minus die Ausgabeposten plus das Anlageergebnis (`check_accounts` in
`src/ahv_model/finance/fund.py`). Verletzt eine Eingabe eine dieser Regeln, bricht der Lauf mit einer Meldung ab, statt
eine falsche Zahl zu zeigen
([Entscheid Q-2.11 (Unstimmige Eingaben brechen den Lauf ab)](entscheidungen/Q-2-parameter.md#q-2-11)).

<a id="qs-nachrechnung"></a>

## Nachrechnung ohne Code

**Zweites Rechenblatt (Dezember 2026).** Eine eigene KI-Sitzung hat das ganze Modell ein zweites Mal geschrieben, von der Bevölkerung bis
zum Fonds, nur nach den Gleichungen des Methodenberichts und bevor es den Code las (`tests/rechenblatt.py`). Das Blatt nimmt nichts aus dem Modell, nur die
Parameterdatei und die Tabellen. Es trifft die Referenz, «tief» und «hoch» in jedem Jahr bis 2130 und in jedem Posten auf ein Millionstel. Dasselbe
gilt für jeden Reformhebel allein und für Kombinationen. Der Vergleich läuft als Test bei jeder Änderung (`tests/test_rechenblatt.py`).

Damit ist belegt, dass der Code rechnet, was der Bericht sagt. Ob der Bericht das Richtige sagt, zeigt der Vergleich nicht; dafür
stehen die amtlichen Abgleiche unten. Das Blatt fand drei Fehler bei Hebeln, keinen im Basisfall: beim Mischindex mit neuem Gewicht ab 2026 bis
2028 ([C-4.2](entscheidungen/C-4-rentenanpassung.md#c-4-2)), beim tieferen Referenzalter
([C-1.5](entscheidungen/C-1-rentenalter-und-rentenbezug.md#c-1-5)) und bei festen Werten auf Gesetzen in Szenariodateien
([Q-2.13](entscheidungen/Q-2-parameter.md#q-2-13)). Alle drei sind behoben.

**Seit den Regeln vom 23. Dezember 2026 ist das Blatt weniger unabhängig.** Die Jahresbeträge aus zwei Jahresenden, den Zins der IV, den Vorbezug der
Frauen, die Kinderrenten, den Höchstbetrag der Ehepaare und die Beitragsjahre hat dieselbe Sitzung im Bericht, im Code und im Blatt geschrieben. Ein
Denkfehler steckt dann in allen dreien, und der Vergleich zeigt ihn nicht. Zwei andere KI-Sitzungen haben diese Regeln darum mit eigenen Rechnungen
geprüft. Sie fanden mehrere solche Fehler, die inzwischen behoben sind. Eine weitere Sitzung desselben KI-Modells hat danach alle
Gleichungen der Kapitel A bis D noch einmal mit eigenem Code geschrieben, nach dem Text des Berichts und jedes Kapitel für sich. Basis, Tief und
Hoch und die Hebel auf Renten, Rentenalter, Wanderung und Geburten stimmen in jedem Posten auf höchstens 0,04 Prozent. Dieser Code liegt nicht im
Repo.

**Stichjahr 2030.** Zuvor wurde ein Stichjahr, 2030, ohne Blick in den Code allein aus dem Methodenbericht, den Parametern und den Daten
nachgerechnet, in allen Spalten der Module B bis D (Modul A nicht)
([Entscheid G-3.5 (Zwischengrössen für die Nachrechnung)](entscheidungen/G-3-technik-und-aufbau.md#g-3-5)). Diese Nachrechnung gilt dem Stand
von Version 1.0. Mit den Regeln ab Version 2.0 ist sie nicht wiederholt, dort prüft das zweite Rechenblatt.

**Ergebnis** (Methodenbericht, Kapitel [Validierung](methodenbericht/validierung.qmd#sec-validierung), Tabelle der
Prüfstufen, Stufe 5): Die Abweichungen erklären vier Konventionen, die die Kapitel des Methodenberichts beschreiben (das
Referenzalter je Jahrgang im Freibetrag, die Bezugsbevölkerung der Hinterlassenenrenten, der Rentenzuschlag und das Alter
ab 100), und ein kleiner Rest. Die Nachrechnung rechnet das Referenzalter je Kalenderjahr, das Modell je Jahrgang, wie
das Gesetz: Das trifft 6 von 57 Kennzahlen von Modul B nicht. Die Abweichung ist erklärt; die Nachrechnung auf das
Referenzalter je Jahrgang umzustellen, ist offen
([Register «Geprüft und bewusst so belassen», Punkt G13](entscheidungen/gepruefte-punkte.md)).

**Was noch fehlt:** Die Nachrechnung von Hand für 2030 ist gemacht; eine Vorlage, mit der Fachleute ein Stichjahr
selbst nachrechnen können, liegt noch nicht bei und folgt als offener Punkt
([Grenzen und offene Punkte](grenzen-und-offene-punkte.md)).

**Einladung an Fachleute:** Wer ein Stichjahr selbst nachrechnen will, braucht nur den Methodenbericht, die Parameter
unter `parameters/` und die Daten. `uv run ahv run --csv <Datei>` schreibt zu jedem Szenario alle Zwischengrössen der
Jahrestabelle, damit sich eine Abweichung einem Schritt zuordnen lässt: den Beiträgen, den Renten oder dem
Anlageergebnis. Ergebnisse und Abweichungen sind als Issue willkommen
([Mitarbeit](../CONTRIBUTING.md)).

<a id="qs-bfs"></a>

## Abgleich mit dem BFS

Das Modell rechnet die Bevölkerung der drei Szenarien des BFS (tief, Referenz, hoch) für 2026 bis 2055 und vergleicht
sie je Jahr mit dem BFS. Die Schwellen standen vor dem Vergleich fest und sind nie geändert worden
([Entscheid V-1.1 (Prüfschwellen vorab festgelegt)](entscheidungen/V-1-grundsaetze.md#v-1-1)).

| Grösse | Schwelle | Grösste Abweichung 2026 bis 2055 |
|---|---|---|
| Ständige Wohnbevölkerung, total | ±0,5 % | −0,04 % (Szenario «tief», 2055) |
| Bevölkerung von 20 bis 64 Jahren | ±0,5 % | −0,14 % (Szenario «tief», 2053) |
| Personen ab 65 Jahren | ±1 % | +0,20 % (Szenario «tief», 2052) |

**Ergebnis: erfüllt**, in allen drei Szenarien und in jedem Jahr. Quelle: [Entscheid A-4.1 (Prüfschwellen gegen die
Bevölkerungsszenarien)](entscheidungen/A-4-abgleich-mit-dem-bfs.md#a-4-1), Schwellen in
[`validation/tolerances.yaml`](../validation/tolerances.yaml), Tabellen im Kapitel
[Demografie](methodenbericht/a-demografie.qmd#sec-abgleich-bfs).

Der Vergleich startet mit dem Bestand des jeweiligen BFS-Szenarios Ende 2025, damit er die Mechanik prüft und nicht den
Startpunkt. Mit dem gezählten Bestand Ende 2025 lägen die 20- bis 64-Jährigen im Szenario «tief» bis +1,22 % (2038)
neben dem BFS, also ausserhalb der Schwelle; diesen Lauf weist das Kapitel Demografie daneben aus
([Entscheid A-4.2 (Startbestand für den Abgleich mit dem BFS)](entscheidungen/A-4-abgleich-mit-dem-bfs.md#a-4-2)).

<a id="qs-bsv"></a>

## Abgleich mit dem BSV

Das Modell rechnet mit den veröffentlichten Annahmen des BSV und vergleicht Ausgaben, Einnahmen ohne Kapitalertrag,
Umlageergebnis, Fonds und Beiträge mit den Finanzperspektiven vom 2.7.2026 für das Referenzszenario, 2026 bis 2040. Es
startet mit dem Bestand des BFS-Referenzszenarios ([Entscheid D-4.2 (Startbestand für den Abgleich mit dem BSV)](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-2)).
Die Prüfschwellen sind vorab festgelegt, sie sind keine Abnahmegrenzen und werden nicht nachjustiert
([Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-1),
[Entscheid D-4.3 (Basisfall mit den veröffentlichten Annahmen)](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-3)).

| Grösse | Schwelle je Jahr | Jahre innerhalb (von 15) | Grösste Abweichung |
|---|---|---|---|
| Ausgaben | ±1 % | 15 | +0,69 % (2040) |
| Einnahmen ohne Kapitalertrag | ±1 % | 15 | +0,90 % (2040) |
| Umlageergebnis | ±1 % einer Jahresausgabe | 15 | +0,95 % einer Jahresausgabe (2033) |
| Fonds | ±5 % einer Jahresausgabe | 8 | +8,15 % einer Jahresausgabe (2040) |
| Beiträge (Preise von 2025) | ±1 % | 14 | +1,10 % (2040) |

Quelle: [Entscheid D-4.1](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-1), Wirkung; Tabellen je Jahr in den Kapiteln
[Validierung](methodenbericht/validierung.qmd#sec-abgleich-bsv-validierung),
[Finanzierung und Fonds](methodenbericht/d-finanzen.qmd#sec-abgleich-bsv-finanzen),
[Erwerb](methodenbericht/b-erwerb.qmd#sec-abgleich-bsv) und
[Leistungen](methodenbericht/c-leistungen.qmd#sec-abgleich-bsv-leistungen).

**Ergebnis: nicht erfüllt.** Der Abgleich gilt als erfüllt, wenn drei Bedingungen halten
([Entscheid D-4.6 (Abnahme mit ausgewiesener Abweichung)](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-6)):

- **(a) erfüllt.** Eine Überleitung zerlegt die Lücke des Fonds je Jahr nach Teilen und Ursachen und weist den Rest aus
  ([Entscheid D-4.4 (Überleitung je Jahr)](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-4)).
- **(b) erfüllt.** Ein BSV-Nachbau mit Teuerung, Reallohn und beiden Strukturfaktoren je 0,02 Prozentpunkte tiefer, innerhalb der
  Rundung des BSV, hält alle Schwellen, den Fonds knapp
  ([Entscheid D-4.5 (BSV-Nachbau)](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-5)).
- **(c) teilweise erfüllt.** Die Rückrechnung hält ±1 % bei den Ausgaben in 10 von 10 Jahren, bei den Einnahmen ohne
  Kapitalertrag in 7 von 10 (siehe unten).

Der Fonds liegt 2040 um +8,1 % einer Jahresausgabe über dem BSV (Schwelle ±5 %). Die Überleitung zerlegt diese Lücke
(Prozent einer Jahresausgabe; Befehl `uv run ahv run`, Hinweis unter der Tabelle): Beiträge, nicht veröffentlichte
Bauweise oder Annahmen des BSV +5,0; Erwerbsvolumen des Modells gegen die Vollzeitäquivalente des BSV +2,4; Zins auf der
Lücke, Rest des Anlageergebnisses und Rundung des BSV +1,7; Ausgaben, von keiner Annahme erklärt, +0,8; 13. Altersrente
+0,6; Beiträge, Start 2025 und Rechnung je Geschlecht, −1,6; Bundesbeitrag −0,3; Mehrwertsteuer und übrige
Einnahmen −0,4. Mit dem gezählten statt dem BFS-Bestand läge die Lücke bei +6,68 %.

Das Modell ist trotzdem mit offen ausgewiesener Abweichung abgenommen: Die Prüfungen, die im Repo nachvollziehbar sind,
finden keinen Fehler der Mechanik, und die Rückrechnung gegen das Ist zählt mehr als der Vergleich mit einer anderen
Projektion. Die Gründe stehen im [Entscheid D-4.6](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-6) und im Kapitel
[Unklarheiten und Streitpunkte](methodenbericht/unklarheiten.qmd#sec-abnahme). **Jede Auswertung mit Werten nach 2040
trägt darum einen festen Hinweis** ([Entscheid D-4.7 (Hinweis bei Ergebnissen nach 2040)](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-7)).

<a id="qs-externe-modelle"></a>

## Vergleich mit zwei externen Modellen

Für das Jahr 2024 führt das BSV zwei externe Modelle der Ausgaben auf, jenes von Demografik und jenes der KOF der ETH Zürich. OpenAHV rechnet für
den Vergleich mit deren Annahmen: Preise und Löhne des BSV vom September 2024, das Szenario des BFS von 2020, die 13. Altersrente und keine AHV 21
(`uv run python scripts/externe_modelle.py`).

**Ergebnis:** Die Ausgaben 2040 liegen in beiden Studien 2,3 % unter OpenAHV. Bei der KOF kommt der Abstand von den Renten im Ausland. Die
Finanzperspektiven des BSV vom 16.9.2024 weichen mit denselben Annahmen in jedem Jahr von 2024 bis 2040 höchstens 0,6 % ab. Eine Schwelle war für diesen
Vergleich nicht festgelegt. Über Einnahmen, Fonds und die Zeit nach 2040 sagt er nichts. Kapitel
[Validierung](methodenbericht/validierung.qmd#sec-externe-modelle), Test `tests/test_external_models.py`.

<a id="qs-rueckrechnung"></a>

## Rückrechnung 2016 bis 2025

Derselbe Rechenkern rechnet ab dem Basisjahr 2015 mit der beobachteten Bevölkerung und den gesetzlichen Werten der
Jahre und vergleicht mit den Betriebsrechnungen der AHV 2016 bis 2025, mit ±1 % je Jahr als Schwelle
([Entscheid V-2.1 (Rückrechnung mit Ist-Eingaben)](entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-1),
[Entscheid V-2.3 (Prüfschwelle der Rückrechnung und Rechnungslegung)](entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-3)).

- **Ausgaben: erfüllt.** In 10 von 10 Jahren innerhalb ±1 %, zwischen −0,66 % (2019) und +0,10 % (2025) neben der
  Rechnung.
- **Einnahmen ohne Kapitalertrag: teilweise erfüllt.** In 7 von 10 Jahren innerhalb. 2022 bis 2024 liegen sie mit
  −1,84, −1,72 und −1,32 % ausserhalb. Ohne die Lücke der Beiträge lägen sie bei +0,19, +0,03 und
  +0,16 %. Die Lücke kommt aus dem AHV-pflichtigen Einkommen, das 2021 laut Rechnung um 3,0 % wuchs, im Modell um 0,5 %;
  die Ursache dieser Stufe ist nicht belegt, und das Modell wird nicht angepasst.
- **Rollierende Rückrechnung: keine Drift der Ausgaben.** Der mittlere Betrag des Fehlers der Ausgaben beträgt 0,10 %
  nach einem Jahr, 0,33 nach drei, 0,43 nach fünf und 0,10 nach zehn Jahren, gerechnet von jedem ungeraden Basisjahr
  2015 bis 2023 aus ([Entscheid V-2.5 (Rollierende Rückrechnung)](entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-5)).

Die Fehler der Rückrechnung sind keine Vorhersagefehler: Die Eingaben sind am Prüfzeitraum selbst geschätzt. Dafür gibt
es die Prüfung an der Vergangenheit. Alle Tabellen und Befunde: Kapitel
[Validierung](methodenbericht/validierung.qmd#sec-rueckrechnung).

<a id="qs-vergangenheit"></a>

## Prüfung an der Vergangenheit

Das Modell rechnet Prognosen so, als hätte es zum Startjahr gerechnet: ab den Startjahren 2015, 2017, 2019, 2021 und
2023 nur mit dem, was damals veröffentlicht war, und stellt den Fehler neben den der Finanzperspektiven des BSV mit demselben
Wissen ([Entscheid V-3.1](entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-1)).
Plan und Schwellen stehen in [`validation/vergangenheit.yaml`](../validation/vergangenheit.yaml) und waren vor dem
ersten Lauf festgelegt. Die Vergangenheit dient der Prüfung, nicht dem Anpassen: Kein Test ändert eine Formel, einen
Parameter oder einen Kalibrierungsfaktor
([Entscheid V-1.3 (Die Vergangenheit prüft, sie eicht nicht)](entscheidungen/V-1-grundsaetze.md#v-1-3)).

Die Ergebnisse rechnet `uv run ahv vergangenheit` (Tabelle «Ergebnis je Schwelle»; dieselben Zahlen im Kapitel
[Validierung](methodenbericht/validierung.qmd#sec-vergangenheit)):

| Schwelle | Wortlaut | Erreicht | Urteil |
|---|---|---|---|
| **b1** | Ausgaben in Preisen des Jahrgangs, mit dem später beschlossenen Recht: Fehler bis Horizont 5 höchstens ±2 %, bei Horizont 10 höchstens ±4 % | 22 Fehler, **7 ausserhalb**; der grösste ist +6,80 % (Start 2015, Jahr 2025, Horizont 10, Schwelle dort ±4 %) | **verfehlt** |
| b2 | Einnahmen ohne Kapitalertrag, mit dem später beschlossenen Recht: Fehler bis Horizont 5 höchstens ±3 % | 21 Fehler, 0 ausserhalb; der grösste ist −2,01 % (Start 2017, Jahr 2021) | erfüllt |
| b3 | Nicht schlechter als das BSV: mittlerer absoluter Fehler der Ausgaben je Horizont höchstens 1 Prozentpunkt über dem des BSV mit demselben Startjahr | Horizont 1: Modell 0,24 %, BSV 0,09 %, Grenze 1,09 % (ja); Horizont 3: 2,18 %, 2,14 %, 3,14 % (ja); **Horizont 5: Modell 3,49 %, BSV 2,55 %, Grenze 3,55 % (ja, um 0,06 Prozentpunkte)**; Horizont 10: 6,93 %, 6,90 %, 7,90 % (ja) | knapp erfüllt |
| c2 | Test c («Hätten wir die Ausgaben 2024 auch zu hoch projiziert?»): Ausgaben 2040 näher an 76’900 als an 82’650 Mio. Franken, reales Wachstum 2033 bis 2040 näher an 1,6 als an 2,1 % pro Jahr | Ausgaben 2040: 74’784 Mio. Franken; reales Wachstum 1,43 % pro Jahr | erfüllt |

Eine von drei vorab festgelegten Schwellen ist verfehlt, b1. b3 hält beim Horizont 5 nur knapp. Bis Version 1.0 war sie dort verfehlt
(3,67 %). Gedreht haben das Urteil die Korrekturen der Schlussprüfung vom Dezember 2026, von denen keine an diesem Test gewählt ist.
Die Schwellen wurden nicht angepasst. Die Urteile fallen im
Lauf nach dem Plan; Läufe mit anderen Eingaben oder anderer Mechanik stehen daneben und ändern kein Urteil
([Entscheid V-3.12 (Urteile zu den Schwellen b1 bis b3)](entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12)):

- **b1 ist in jeder Variante verfehlt:** nach Plan 7 von 22 Fehlern ausserhalb, mit der Regel der Minimalrente des
  Basisfalls 5 (grösster +7,64 %), mit den Trends des Basisfalls 6 (grösster +5,44 %) und ohne Kalibrierungsfaktoren 6.
- **b3 hängt an Regeln:** Mit den Trends des Basisfalls läge der Horizont 5 bei 3,02 % (Grenze 3,55 %). Mit der Regel der Minimalrente
  des Basisfalls hielte b3 ebenfalls, am knappsten beim Horizont 10 (7,77 % gegen 7,90 %). Ohne Verzögerung des Rentenindexes oder mit
  Rundung auf 1 Franken wäre b3 verfehlt. Die Regel der Minimalrente erklärt die verfehlte Schwelle b1 also nicht.
- **Warum die Ausgaben zu hoch ausfallen:** Das Modell hätte die Ausgaben nach mehreren Jahren meist zu hoch geschätzt,
  vor allem weil die damaligen Bevölkerungsszenarien mehr Menschen im Rentenalter erwarteten, als es heute gibt; das
  BSV rechnete mit denselben Szenarien. Die Zerlegung des Fehlers steht im Kapitel
  [Unklarheiten und Streitpunkte](methodenbericht/unklarheiten.qmd#sec-streit-vergangenheit)
  ([Entscheid V-3.13 (Zerlegung des Fehlers)](entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-13)).
- **Eine Grenze bleibt:** Dass der Plan vor dem ersten Lauf feststand, belegt bisher nur der Plan selbst (Felder
  `written` und `thresholds_set`); ein unabhängiger Beleg der Reihenfolge fehlt
  ([Entscheid V-3.12](entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12)).

<a id="qs-ki-pruefung"></a>

## Prüfung durch KI-Modelle

OpenAHV ist mit der KI Claude gebaut, und Fachleute haben das Modell noch nicht geprüft. Darum prüfen
KI-Modelle, nach festen Regeln
([Entscheid G-4.2 (Wahl der KI-Modelle für Bau und Prüfung)](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-2),
[Entscheid G-4.4 (Gegenprüfung beim Bau)](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-4)):

- **Ein anderes Modell als beim Bau.** Die Rechnung jedes Bauschritts bis Version 1.0 prüfte ein anderes Claude-Modell als jenes, das sie
  gebaut hat: Claude Sonnet 5.5 mit mehreren unabhängigen Prüfern und einem Skeptiker, der jeden gemeldeten Fehler
  selbst nachrechnet, bei Bauten von Claude Fable 5.2 auch Claude Opus 5.5. Routinearbeit von Claude Sonnet prüfte in vier Bauschritten
  Sonnet selbst, Claude Opus 5.5 sah danach den Endstand durch. Die späteren Teile der Webseite hatte bei Version 1.0 noch kein anderes
  Modell geprüft.
- **Änderungen vom Dezember 2026.** Gebaut vor allem mit Claude Opus 5.6 und zuerst von demselben Modell kontrolliert.
  Claude Sonnet 5.6 hat danach den Stand vom 22. Dezember an sieben Schwerpunkten mit eigenen Nachrechnungen und am
  Gesetzestext geprüft: die zwei Töpfe, Rendite und Schuldzins, Rentenalter und Kürzung beim Vorbezug, Mischindex,
  Beitragsjahre, Gutschriften und Plafond, die Obergrenze der Auswanderung und die Streuung der Zufallsrechnung. Nicht
  Zeile für Zeile geprüft sind der übrige Code und die Webseite.
- **Schlussprüfung vom 23. Dezember 2026.** Prüfer gingen das ganze Modell Gebiet um Gebiet mit eigenen Rechnungen durch. Gegenprüfer
  versuchten, ihre Befunde zu widerlegen, und zwei weitere Prüfer nahmen die Korrekturen auseinander. Alle waren frische Sitzungen von
  Claude Opus 5.6, und dasselbe Modell hat die Korrekturen gebaut. Nach der eigenen Regel des Projekts genügt das nicht. Claude Sonnet
  5.6 hat darum die zehn wichtigsten neuen Regeln mit eigenen Rechnungen geprüft: Jahresbeträge, Rentenindex und Minimalrente, Neurenten
  der Männer, Kinderrenten, Bezug und Kürzung, Freibetrag, Fonds, Wanderung, Zufallsrechnung und die geänderten Gleichungen. Im Basisfall
  fand es keinen Rechenfehler. Bei einem anderen Referenzalter fand es mehrere. Den grössten hatten alle früheren Prüfungen übersehen:
  Wer bei Referenzalter 66 mit 65 Jahren vorbezog, bekam fast die ungekürzte Rente. Alle sind behoben, und Sonnet hat jede Korrektur
  nachgerechnet ([Entscheid C-1.4](entscheidungen/C-1-rentenalter-und-rentenbezug.md#c-1-4)). Nicht von einem anderen Modell geprüft sind der übrige
  Code, die Rückrechnung und die Webseite.
- **Alle Zahlen in den Texten.** Am 23. Dezember 2026 hat eine weitere Sitzung von Claude Opus 5.6 die Zahlen in 60 Dateien einzeln geprüft: in
  den Entscheiden mit dem Register, im Methodenbericht, im README und auf den Seiten in `docs/`. Von 9’103 Zahlen waren 8’745 richtig und
  86 falsch. 272 liessen sich nicht prüfen, weil die Quelle nicht im Repo liegt oder der Lauf sich nicht nachstellen lässt. Die falschen sind
  berichtigt. Fast alle waren letzte Stellen oder stammten aus einem früheren Stand, keine ändert den Basisfall.
- **Dazu `/code-review`**, das Werkzeug von Anthropic, das den Code auf Fehler durchsieht.
- **Ergebnis:** Eindeutige Fehler der Rechnung sind behoben. Annahmen und Grenzen stehen mit ihrer Wirkung in den Kapiteln
  [Unklarheiten und Streitpunkte](methodenbericht/unklarheiten.qmd) und [Grenzen](methodenbericht/grenzen.qmd). Was bewusst so belassen wurde,
  steht mit Grund und Entscheid im Register [Geprüft und bewusst so belassen](entscheidungen/gepruefte-punkte.md).
- **Wie das im Einzelnen ablief:** Je Bauschritt nennt die Seite [Entstehung](entstehung/README.md), welches Modell
  gebaut und welches geprüft hat.

Das ist keine unabhängige Prüfung im strengen Sinn: Bau und Prüfung stammen vom selben Hersteller, bei der Schlussprüfung zuerst
sogar vom selben Modell. Unabhängig ist erst
die Prüfung durch Fachleute
([Register, Punkte G1 und G2](entscheidungen/gepruefte-punkte.md)).

## Was fehlt

- **Die Prüfung durch Fachleute.** Sie ist die letzte Stufe der Prüfung. Möglich ist sie ab Version 1.0 am veröffentlichten
  Repo, und sie steht aus
  ([Entscheid G-4.8 (Qualitätssicherung am Endstand)](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-8),
  [Entscheid G-1.6 (Zeitpunkt der Veröffentlichung)](entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-6)).
- **Eine Vorlage zur Nachrechnung eines Stichjahres** für Fachleute (siehe oben).
- **Was das Modell nicht kann, die verfehlten Ziele und die offenen Punkte** stehen mit ihrem Entscheid auf der Seite
  [Grenzen und offene Punkte](grenzen-und-offene-punkte.md).

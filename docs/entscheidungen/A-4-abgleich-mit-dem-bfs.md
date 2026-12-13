# A-4 Abgleich mit dem BFS

Teil von [A Demografie](README.md#a-demografie). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Diese Entscheide legen fest, wie genau das Modell die
Bevölkerungsszenarien des BFS treffen muss und mit welchem Bestand der Vergleich startet. Die Grundsätze für alle
Prüfschwellen stehen in [Entscheid V-1.1 (Prüfschwellen vorab festgelegt)](V-1-grundsaetze.md#v-1-1), der Abgleich mit
dem BSV in [D-4 Abgleich mit dem BSV](D-4-abgleich-mit-dem-bsv.md).

<a id="a-4-1"></a>

## A-4.1 Prüfschwellen gegen die Bevölkerungsszenarien

**Frage:** Wie genau muss das Modell die Bevölkerungsszenarien des Bundesamts für Statistik (BFS) treffen, in welchen
Szenarien und Jahren?

**Entscheid:** In allen drei Szenarien und in jedem Jahr 2026 bis 2055 darf die Bevölkerung des Modells beim Total
höchstens 0,5 Prozent, bei den 20- bis 64-Jährigen höchstens 0,5 Prozent und bei den Personen ab 65 höchstens
1 Prozent vom BFS abweichen.

1. Verglichen wird «Modell minus BFS» in Prozent des Werts des BFS, je Jahr.
2. Die Schwellen stehen in `validation/tolerances.yaml`; Validierungscode und Methodenbericht lesen dieselbe Datei.
3. Jede Abweichung wird veröffentlicht, auch innerhalb der Schwelle.

**Begründung:** Modul A soll die Mechanik des BFS nachbilden. Mit gleichen Eingaben und gleichem Startbestand misst die
Abweichung darum die Mechanik, nicht die Annahmen. Die Schwellen sind vor dem Abgleich festgelegt, damit sich keine
Abweichung im Nachhinein als «nahe genug» erklären lässt
([Entscheid V-1.1 (Prüfschwellen vorab festgelegt)](V-1-grundsaetze.md#v-1-1)).

Das Total und die Bevölkerung im Erwerbsalter bekommen dieselbe enge Schwelle. Die 20- bis 64-Jährigen tragen die
Beiträge; ein Fehler dort ginge direkt in die Einnahmen, und ohne eigene Schwelle könnten sich Fehler der Jungen und
der Alten im Total aufheben. Für die Personen ab 65 gilt das Doppelte: Ihre Zahl hängt vor allem an der Sterblichkeit, die
das Modell aus zwei Tafeln der Referenz und einem Faktor je Jahr bildet, während das BFS je Szenario und
Staatsangehörigkeit eigene Tafeln rechnet
([Entscheid A-2.1 (Tabellen je Szenario mit drei Stützjahren)](A-2-altersprofile-und-steuerung.md#a-2-1)).

Die Schwellen gelten für alle drei Szenarien, weil das Modell die drei Szenarien des BFS als Ganzes übernimmt
([Entscheid L-1.1 (Drei Szenarien des BFS)](L-1-szenarien-und-rechtsstand.md#l-1-1)). Beim BSV gilt der Abgleich nur
für das Referenzszenario, weil dessen Szenarien «tief» und «hoch» anders gebaut sind
([Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](D-4-abgleich-mit-dem-bsv.md#d-4-1)). Verglichen wird
bis 2055, so weit das BFS seine Szenarien erläutert.

**Quellen:**

- `bfs_szenarien_2025_altersklassen` (BFS, Bevölkerung nach Szenario-Variante und Altersklasse), Fundstelle: Bestand
  am 31. Dezember, Total und Altersklassen, drei Szenario-Varianten, Jahre 2026 bis 2055 (Referenzwerte in
  `validation/reference/bfs_szenarien_2025.csv`, geschrieben von `scripts/reference_bfs_szenarien.py`).

**Verworfene Alternativen:**

- Schwellen erst nach dem Abgleich festlegen: lädt dazu ein, sie den Ergebnissen anzupassen.
- Schwellen nur für das Referenzszenario: Die Szenarien «tief» und «hoch» des BFS sind gleich gebaut und gehören zum
  Modell; ein Fehler dort bliebe unbemerkt.
- Keine eigene Schwelle für die 20- bis 64-Jährigen: Fehler im Erwerbsalter könnten sich im Total verstecken.

**Wirkung:** Alle Schwellen halten. Die grösste Abweichung 2026 bis 2055 liegt beim Total bei −0,04 Prozent
(Szenario «tief», 2055), bei den 20- bis 64-Jährigen bei −0,14 Prozent (Szenario «tief», 2053) und bei den Personen ab 65 bei
+0,20 Prozent (Szenario «tief», 2052) (Kapitel «Demografie», Tabelle des Abgleichs mit dem BFS, erzeugt von
`uv run ahv build-docs`).

**Im Modell:** Einträge `population_total`, `population_20_64` und `population_65_plus` in
`validation/tolerances.yaml`; Abschnitt «Abgleich mit dem BFS» im Kapitel «Demografie»; Funktion
`compare_population_with_bfs` in `src/ahv_model/validation.py`.

**Regler:** nein; eine Prüfschwelle ändert sich nur durch einen neuen Entscheid.

**Geprüft:** `tests/test_demography_model.py`, Test `test_population_stays_within_the_tolerances_of_the_bfs_comparison`
(alle drei Szenarien, alle Jahre 2026 bis 2055); `tests/test_validation.py`, Test `test_repository_file_names_its_decisions`.

**Festgelegt von:** der KI (Claude).

<a id="a-4-2"></a>

## A-4.2 Startbestand für den Abgleich mit dem BFS

**Frage:** Mit welchem Bestand startet der Vergleich mit den Szenarien des Bundesamts für Statistik (BFS)?

**Entscheid:** Der Abgleich startet mit dem Bestand des jeweiligen BFS-Szenarios Ende 2025, und der Lauf mit dem
beobachteten Bestand wird daneben gegen das BFS ausgewiesen, ohne Prüfschwelle.

**Begründung:** Die Szenarien des BFS gehen vom provisorischen Bestand am 1. Januar 2024 aus. Ende 2025 liegt der
beobachtete Bestand beim Total um 0,19 Prozent und bei den 20- bis 64-Jährigen um 0,40 Prozent über dem
Referenzszenario (Quotient der Referenzwerte für 2025 in `validation/reference/bfs_bevoelkerung_2015_2025.csv` und
`validation/reference/bfs_szenarien_2025.csv`). Mit dem beobachteten Bestand als
Start wäre die Schwelle schon im ersten Jahr fast aufgebraucht, ohne dass das etwas über die Mechanik des Modells
sagt: Der Unterschied liegt im Startbestand, nicht in der Fortschreibung. Startet das Modell mit dem Bestand des
Szenarios, rechnet es mit denselben Eingaben wie das BFS, und die Abweichung misst nur noch die Mechanik.

Die Ergebnisse des Modells rechnen weiter mit dem beobachteten Bestand
([Entscheid A-1.1 (Stichtag, Alter und Startbestand)](A-1-fortschreibung-der-bevoelkerung.md#a-1-1)). Damit der
Unterschied sichtbar bleibt, steht auch dieser Lauf gegen das BFS im Methodenbericht. Für den Abgleich mit dem BSV gilt
eine eigene Regel ([Entscheid D-4.2 (Startbestand für den Abgleich mit dem BSV)](D-4-abgleich-mit-dem-bsv.md#d-4-2)).

**Quellen:**

- `bfs_szenarien_2025_einzelalter` (BFS, Bevölkerung nach Szenario-Variante und Einzelalter), Fundstelle: Bestand am
  31.12.2025 je Szenario, Geschlecht und Alter 0 bis 120 (Tabelle `population_scenarios`).
- `bfs_staendige_wohnbevoelkerung_alter` (BFS, Ständige Wohnbevölkerung nach Geschlecht und Alter), Fundstelle: Bestand
  2025 (Tabelle `population_observed`).
- `bfs_szenarien_2025_publikation` (BFS, Szenarien 2025–2055), Fundstelle: Anhang 1 (Ausgangsbestand 1.1.2024,
  provisorisch).

**Verworfene Alternativen:**

- Abgleich mit dem beobachteten Bestand: misst den Unterschied im Startbestand statt der Mechanik, verfehlte die
  Schwellen in den Szenarien «tief» und «hoch» und läge auch im Basisfall gerundet genau auf der Schwelle (siehe
  Wirkung).
- Nur ein Lauf mit dem Bestand des BFS: Der Unterschied zwischen beobachtetem und projiziertem Bestand verschwände aus
  dem Bericht.

**Wirkung:** Mit dem beobachteten Bestand läge die Bevölkerung von 20 bis 64 Jahren im Basisfall bis +0,50 Prozent
(2038, gerundet gleich der Schwelle von ±0,5 Prozent), im Szenario «tief» bis +1,22 Prozent (2038) und im Szenario «hoch» bis −0,60 Prozent (2047) neben dem BFS; das
Total im Szenario «tief» bis +0,99 Prozent (Kapitel «Demografie», Tabelle zum Lauf mit dem beobachteten Bestand,
erzeugt von `uv run ahv build-docs`). Mit dem Bestand des BFS liegen alle Abweichungen unter 0,21 Prozent
([Entscheid A-4.1 (Prüfschwellen gegen die Bevölkerungsszenarien)](A-4-abgleich-mit-dem-bfs.md#a-4-1)).

**Im Modell:** Tabelle `population_scenarios`; Start `bfs_scenario` in `run` (`src/ahv_model/model.py`); Funktion
`compare_population_with_bfs` in `src/ahv_model/validation.py`; Abschnitt «Abgleich mit dem BFS» im Kapitel
«Demografie».

**Regler:** nein; der Startbestand des Abgleichs ist eine Regel der Prüfung.

**Geprüft:** `tests/test_demography_model.py`, Tests `test_start_population_for_the_comparison_is_that_of_the_scenario`
und `test_run_with_the_observed_population_is_compared_as_well`.

**Festgelegt von:** der KI (Claude).

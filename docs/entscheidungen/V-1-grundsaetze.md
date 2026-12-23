# V-1 Grundsätze

Teil von [V Prüfung an der Vergangenheit](README.md#v-pruefung-an-der-vergangenheit). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Diese Grundsätze gelten für jede
Prüfung des Modells an Ist-Zahlen und an amtlichen Projektionen: Schwellen stehen vorab fest, eine Überschreitung löst
eine Untersuchung aus, die Vergangenheit prüft das Modell, eicht es aber nicht, Kalibrierungsfaktoren sind eng
begrenzt, und V-1.5 sagt, ab welchem Jahr die Daten eine Prüfung zulassen. Die Abgleiche mit dem BFS und dem BSV stehen bei ihren Modellteilen
([A-4 Abgleich mit dem BFS](A-4-abgleich-mit-dem-bfs.md), [D-4 Abgleich mit dem BSV](D-4-abgleich-mit-dem-bsv.md)).

<a id="v-1-1"></a>

## V-1.1 Prüfschwellen vorab festgelegt

**Frage:** Wann werden Prüfschwellen festgelegt, und wie dürfen sie sich ändern?

**Entscheid:** Jede Prüfschwelle steht fest, bevor verglichen wird, an einem Ort und mit ihrem Entscheid, und sie
ändert sich nur durch einen neuen Entscheid, nie nach einem Ergebnis.

1. Die Schwellen gegen BFS, BSV und die Betriebsrechnungen stehen in `validation/tolerances.yaml`, der Plan der
   Prognose mit dem damaligen Wissen in `validation/vergangenheit.yaml`.
2. Code und Methodenbericht lesen dieselben Dateien; jede Schwelle nennt das Kürzel ihres Entscheids und ihr Datum.
3. Eine andere Projektion ist kein Beweis; den Ausschlag gibt der Vergleich mit Ist-Zahlen.

**Begründung:** Ohne Schwelle, die vorher feststeht, lässt sich jede Abweichung im Nachhinein als «nahe genug»
erklären. Die Fachstandards für Modelle empfehlen darum, Genauigkeit und Fehlermarge im Voraus festzulegen und die
Ergebnisse mit diesen Toleranzen zu vergleichen. So halten es die Bankenaufsicht in den USA (SR 11-7, S. 13–15;
seit 17.4.2026 gilt SR 26-2, das Ergebnisanalyse und Schwellen auf S. 9 weiterführt), das AQuA Book der britischen
Regierung (Abschnitte 6.2 und 8.2.1) und der Financial Reporting Council (Technical Actuarial Guidance: Models,
Ziffern 4.13, 5.7 und 5.10).

Die Bankenaufsicht in den USA hielt zudem fest, dass die Abweichung von einem Vergleichsmodell nicht heisst, das eigene Modell
sei falsch; das Vergleichsmodell ist selbst eine Prognose (SR 11-7, S. 13). SR 26-2 enthält diesen Satz nicht mehr. Der Standard der amerikanischen Aktuare für
Modelle zählt den Vergleich mit Ist-Werten und den mit anderen Modellen als mögliche Prüfungen auf, ohne Rangfolge (ASOP No. 56,
Abschnitt 3.6.2, Buchstaben a und e). Die Expertengruppe des Social Security Advisory Board empfiehlt, frühere Annahmen regelmässig
mit dem Ist zu vergleichen (Technical Panel 2019, Empfehlung 9). Der Bericht über die Administrativuntersuchung zu den
Finanzperspektiven der AHV bemängelt, dass beim BSV eine solche Rückrechnung fehlte (Rz. 133 und 310). Darum zählt die
Rückrechnung mehr als der Vergleich mit dem BSV
([Entscheid V-2.3 (Prüfschwelle der Rückrechnung und Rechnungslegung)](V-2-rueckrechnung-2015-bis-2025.md#v-2-3)).

Eine Datei für alle Schwellen verhindert, dass Code und Bericht verschiedene Zahlen nennen. Weil jede Schwelle ihren
Entscheid und ihr Datum trägt, ist eine spätere Änderung sichtbar.

**Quellen:**

- `edi_untersuchung_finanzperspektiven_2025` (EDI, Bericht über die Administrativuntersuchung), Rz. 133 und 310:
  fehlende Rückrechnung beim BSV.
- `fed_sr_11_7` (Federal Reserve Board und Office of the Comptroller of the Currency, Supervisory Guidance on Model Risk
  Management, SR 11-7), S. 13: Vergleichsmodell selbst eine Prognose; S. 13–15: Ergebnisanalyse, Back-Testing,
  vorab festgelegte Schwellen.
- `fed_sr_26_2` (Federal Reserve Board, Federal Deposit Insurance Corporation und Office of the Comptroller of the
  Currency, SR 26-2, ersetzt SR 11-7), Attachment, S. 9, Abschnitt «Outcomes Analysis».
- `aqua_book_2025` (britische Regierung, The AQuA Book), Abschnitte 6.2 und 8.2.1: annehmbare Genauigkeit und
  Fehlermarge im Voraus vereinbart.
- `frc_tag_models_2024` (Financial Reporting Council, Technical Actuarial Guidance: Models), Ziffer 4.13 (S. 11),
  Ziffern 5.7 und 5.10 (S. 16): Toleranzen und Auslöser.
- `asop_56` (Actuarial Standards Board, ASOP No. 56: Modeling), Abschnitt 3.6.2, Buchstaben a und e (S. 8).
- `ssab_technical_panel_2019` (Social Security Advisory Board, Technical Panel 2019), Empfehlung 9 (S. 32).

**Verworfene Alternativen:**

- Schwellen erst nach dem Vergleich festlegen: lädt dazu ein, sie den Ergebnissen anzupassen.
- Schwellen nach einem Verfehlen lockern: machte jede Schwelle wertlos.
- Schwellen im Code oder in mehreren Dateien: Code und Bericht könnten auseinanderlaufen.

**Wirkung:** Keine Zahl ändert sich; verfehlte Schwellen bleiben verfehlt und stehen offen da: der Fonds gegen das BSV
([Entscheid D-4.6 (Abnahme mit ausgewiesener Abweichung)](D-4-abgleich-mit-dem-bsv.md#d-4-6)), die Einnahmen der
Rückrechnung ([Entscheid V-2.3 (Prüfschwelle der Rückrechnung und Rechnungslegung)](V-2-rueckrechnung-2015-bis-2025.md#v-2-3))
und die Schwelle b1 ([Entscheid V-3.12 (Urteile zu den Schwellen b1 bis b3)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12)).

**Im Modell:** `validation/tolerances.yaml` (Felder `decision` und `decided` je Schwelle) und
`validation/vergangenheit.yaml` (Abschnitt `thresholds`). Code `src/ahv_model/validation.py`, Funktionen
`load_tolerances`, `check_tolerances` und `tolerance_of`; `src/ahv_model/hindcast.py`, Funktion `load_plan`. Kapitel
«Validierung», Abschnitt «Toleranzen» (die Tabelle entsteht aus der Datei). `uv run ahv check` meldet ein Kürzel, das
nicht im Katalog steht.

**Regler:** nein. Prüfschwellen sind keine Annahmen des Modells.

**Geprüft:** `tests/test_validation.py` (`test_repository_file_is_valid`, `test_repository_file_names_its_decisions`,
`test_decision_missing_in_the_catalog_is_reported`, `test_old_or_unknown_header_is_rejected`);
`tests/test_hindcast.py` (`test_plan_names_every_start_year_with_its_files`).

**Festgelegt von:** der KI (Claude).

<a id="v-1-2"></a>

## V-1.2 Folge einer Überschreitung

**Frage:** Was folgt, wenn das Modell eine Prüfschwelle überschreitet?

**Entscheid:** Eine Überschreitung löst eine Untersuchung und eine Überleitung aus, keinen Abbruch, und jede Abweichung
wird veröffentlicht, auch eine innerhalb der Schwelle.

1. Die Untersuchung sucht einen Fehler der Mechanik; findet sie einen, ist seine Behebung ein eigener Entscheid; findet
   sie keinen, bleibt die Abweichung mit ihrer Überleitung stehen.
2. Verfehlte Schwellen der Prüfung an der Vergangenheit stehen auch in der Kurzfassung und im Kapitel «Grenzen des
   Modells».

**Begründung:** Die Fachstandards behandeln eine Überschreitung als Anlass zur Untersuchung und zu einem begründeten,
festgehaltenen Entscheid, nicht als automatische Ablehnung (SR 11-7, S. 13–15; Financial Reporting Council, Ziffern 5.7
und 5.10). Ein Abbruch fände die Ursache nicht: Um sie zu suchen, braucht es
gerade die Rechnung, die Überleitung und die Rückrechnung. Ob eine Abweichung ein Fehler der Mechanik ist, zeigt erst
die Untersuchung; ist sie es, behebt ein eigener Entscheid sie mit einer Begründung aus Gesetz oder Daten
([Entscheid V-1.3 (Die Vergangenheit prüft, sie eicht nicht)](V-1-grundsaetze.md#v-1-3)).

Auch Abweichungen innerhalb der Schwelle werden veröffentlicht. Sie zeigen Muster, die eine Schwelle allein verdeckt,
etwa den Verlauf der Ausgaben gegenüber dem BSV: 2032 liegen sie 0,66 Prozent darunter und 2040 0,69 Prozent darüber, alle Jahre
innerhalb ±1 Prozent. Wer das Modell prüft, soll selbst urteilen können. Verfehlte Schwellen der Prüfung an der
Vergangenheit stehen auch dort, wo eilige Leser nachsehen: in der Kurzfassung und bei den Grenzen.

**Quellen:**

- `fed_sr_11_7` (Federal Reserve Board und Office of the Comptroller of the Currency, SR 11-7), S. 13–15: Abweichungen
  lösen eine Untersuchung aus; erst dauernde Abweichungen ausserhalb der Schwellen führen zu Anpassung oder
  Neuentwicklung.
- `frc_tag_models_2024` (Financial Reporting Council, Technical Actuarial Guidance: Models), Ziffern 5.7 und 5.10
  (S. 16): Wirkung messen, mit Auslösern vergleichen, Massnahme wählen.

**Verworfene Alternativen:**

- Abbruch bei jeder Überschreitung: Eine andere Projektion ist kein Beweis, und ohne die Rechnung liesse sich keine
  Ursache finden.
- Nur Überschreitungen veröffentlichen: verdeckte Muster innerhalb der Schwellen.
- Verfehlte Schwellen nur im Kapitel «Validierung»: Leser der Kurzfassung sähen sie nicht.

**Wirkung:** In Worten: Der Abgleich mit dem BSV zeigt alle 15 Jahre mit Abweichung und Urteil je Grösse (Kapitel
«Finanzierung und Fonds»), die Rückrechnung alle Jahre 2016–2025 (Kapitel «Validierung»), die Prüfung an der
Vergangenheit jeden Fehler mit Horizont, auch ohne Schwelle. Jeder Fehler hinter einer verfehlten Schwelle ist einzeln
zerlegt ([Entscheid V-3.13 (Zerlegung des Fehlers)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-13)).

**Im Modell:** Kapitel «Validierung» (`docs/methodenbericht/validierung.qmd`), «Unklarheiten und Streitpunkte»
(`unklarheiten.qmd`), «Grenzen des Modells» (`grenzen.qmd`) und die Kurzfassung (`einfach.qmd`, `summary.qmd`).

**Regler:** nein.

**Geprüft:** `tests/test_hindcast_report.py` (`test_cells_cover_every_missed_threshold`,
`test_parts_of_a_cell_add_up_to_its_error`); `tests/test_back_calculation.py`
(`test_the_two_items_with_a_tolerance_have_a_verdict`).

**Festgelegt von:** der KI (Claude).

<a id="v-1-3"></a>

## V-1.3 Die Vergangenheit prüft, sie eicht nicht

**Frage:** Darf das Modell an die Ist-Zahlen der Vergangenheit oder an eine fremde Prognose angepasst werden?

**Entscheid:** Nein, die Vergangenheit dient der Prüfung, und keine Formel, kein Parameter und kein Faktor wird nach dem
Ergebnis eines Vergleichs mit der Vergangenheit oder mit einer anderen Prognose gewählt.

1. Zeigt ein Vergleich einen Fehler der Mechanik, ist seine Behebung ein eigener Entscheid mit einer Begründung aus
   Gesetz oder Daten, nicht aus dem besseren Treffer.
2. Eine neue Datenreihe dient der Prüfung; als Eingabe nur mit eigenem Entscheid, wie die Reihe der Grenzgänger ab
   1991 ([Entscheid C-6.4 (Reihe der Grenzgänger ab 1991)](C-6-renten-im-ausland.md#c-6-4)).
3. Was am Prüfzeitraum selbst gemessen ist, prüft nicht unabhängig; das steht beim Ergebnis. Das gilt auch für das Mittel zweier
   Jahresenden, das an der Rechnung von 2005 bis 2025 gemessen ist
   ([Entscheid C-5.8 (Jahresbeträge aus zwei Jahresenden)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-8)).

**Begründung:** Ein Modell, dessen Werte so gewählt sind, dass es die Vergangenheit trifft, sieht genau aus und kann
trotzdem falsch rechnen; der Fehler zeigt sich erst in der Prognose. Diese Überanpassung ist der Kern des Fehlers der
Finanzperspektiven von 2024: Die Parameter zweier Formeln wurden so gewählt, dass die Projektionen zu früheren
Projektionen passten (Bericht über die Administrativuntersuchung, Rz. 140), was der Bericht methodisch fragwürdig nennt
(Rz. 141). Mehr Datenreihen helfen nur, wenn jede begründet und an Daten geprüft ist.

Etwas anderes ist die Kreuzvalidierung, mit der das BSV im Basismodell die Zeiträume seiner Trends wählt. Sie ist eine
anerkannte Methode und misst an den tatsächlichen Ausgaben der Vergangenheit, nicht an früheren Projektionen. Auch sie
braucht aber die Vergangenheit zum Einstellen; als unabhängiger Test steht diese danach nicht mehr frei. Das Modell
legt die Zeiträume seiner Trends darum vorher fest
([Entscheid G-3.7 (Eigener Rechenweg statt Code des BSV)](G-3-technik-und-aufbau.md#g-3-7)).

Das Modell hält sich daran auch dort, wo ein anderer Wert besser träfe. Der Anteil des ersten Jahres der
Mehrwertsteuer bleibt bei drei Vierteln aus dem Gesetz
([Entscheid D-1.3 (Mehrwertsteuer im ersten Jahr einer Änderung)](D-1-einnahmen.md#d-1-3)). Die Treiber der
Hinterlassenen- und Kinderrenten stehen vor dem Test fest, ihre Drift steht offen da
([Entscheid C-2.9 (Drift der Hinterlassenen- und Kinderrenten)](C-2-hinterlassenen-und-kinderrenten.md#c-2-9)). Der
Kalibrierungsfaktor der Beiträge bleibt, obwohl die rollierende Rückrechnung mit dem Wert 1 im Mittel näher an der Rechnung läge
([Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4)). Und wo Eingaben am
Prüfzeitraum gemessen sind, etwa Trends der Rentenstatistik oder die Faktoren selbst, nennt der Bericht die Fehler nicht
Vorhersagefehler ([Entscheid V-2.5 (Rollierende Rückrechnung)](V-2-rueckrechnung-2015-bis-2025.md#v-2-5)).

**Quellen:**

- `edi_untersuchung_finanzperspektiven_2025` (EDI, Bericht über die Administrativuntersuchung), Rz. 140 (S. 46) und
  Rz. 141 (S. 47).

**Verworfene Alternativen:**

- Formeln oder Werte an die Rückrechnung anpassen, zum Beispiel den Strukturfaktor kalibrieren
  ([Entscheid V-2.4 (Beobachteter Strukturfaktor als Diagnose)](V-2-rueckrechnung-2015-bis-2025.md#v-2-4)) oder den
  Anteil des ersten Jahres der Mehrwertsteuer auf rund 0,62 oder 0,86 setzen: wäre eine Eichung an der Rechnung.
- Einen Treiber nach seiner Drift wählen, etwa den Trend des Verhältnisses 2015–2025: träfe die Rückrechnung per Bau
  und prüfte nichts.
- Den Kalibrierungsfaktor der Beiträge auf 1 setzen, weil die Rückrechnung damit im Mittel besser trifft: wählte den Wert nach
  dem Ergebnis.

**Wirkung:** In Worten: Die verfehlten Schwellen bleiben verfehlt. Beispiel mit Zahl: In den fünf rollierenden Läufen
liegen die Beiträge mit dem Kalibrierungsfaktor im Mittel −1,04 Prozent neben der Rechnung, mit dem Wert 1 −0,54
Prozent, und der Wert 1 trifft in 2 von 5 Läufen besser; der Faktor bleibt (Kapitel «Unklarheiten und Streitpunkte»,
Abschnitt «Herleitung des Kalibrierungsfaktors der Beiträge»; gerechnet von `uv run ahv build-docs`).

**Im Modell:** Grundsatz im Kopf von `validation/vergangenheit.yaml`; Kapitel «Validierung», Abschnitt «Prüfung an der
Vergangenheit». Ein Test stellt sicher, dass kein beobachteter Wert nach dem Startjahr einen Lauf der Prognose mit dem
damaligen Wissen ändert.

**Regler:** nein, ein Grundsatz.

**Geprüft:** `tests/test_hindcast.py` (`test_no_observed_value_after_the_start_year_changes_a_run`,
`test_trends_use_no_value_after_the_start_year`); `tests/test_hindcast_report.py`
(`test_the_run_of_the_plan_gives_its_verdicts`: die Urteile ändern sich nicht still).

**Festgelegt von:** der KI (Claude).

<a id="v-1-4"></a>

## V-1.4 Kalibrierungsfaktoren und Startwerte

**Frage:** Welche Kalibrierungsfaktoren sind erlaubt, und wie werden sie bestimmt?

**Entscheid:** Je Modul gibt es höchstens einen Kalibrierungsfaktor, einen einzigen Wert für alle Jahre und Szenarien,
bestimmt am Basisjahr als gebuchter Betrag geteilt durch den Betrag des Modells ohne Faktor und begründet aus der
Tabelle «ohne Kalibrierung».

1. Modul B hat einen Faktor auf die Beiträge
   ([Entscheid B-4.3 (Kalibrierungsfaktor der Beiträge)](B-4-beitraege.md#b-4-3)), Modul C einen auf die Renten
   ([Entscheid C-5.2 (Kalibrierungsfaktor der Renten)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-2));
   Modul A und Modul D haben keinen.
2. In Szenariodateien steht ein Faktor nur als ein Wert, nie als Zeitpfad; sein Regler reicht bei den Beiträgen von 0,985 bis 1,005 und bei den
   Renten von 0,985 bis 1,015.
3. Die Rückrechnung und die Prognose mit dem damaligen Wissen nehmen dieselben Werte.
4. Startwerte aus der Rechnung und die Umsetzung einer Eingabe sind keine Kalibrierung; Startwerte stehen mit ihrem
   Verhältnis zur Statistik in derselben Tabelle wie die Faktoren, alle mit Wert, Herleitung und Ergebnis der
   Rückrechnung im Kapitel «Validierung».
5. Jeder Faktor muss sich in der Rückrechnung ohne Trend und ohne Sprung zeigen, sonst wird er als Hinweis auf einen
   Fehler ausgewiesen; seine Wirkung auf Umlageergebnis und Fonds steht in der Tabelle «Alle Annahmen». Gemessen wird
   über die rollierenden Läufe das Verhältnis der Rechnung zum Modell ohne Faktor: Mindestens 90 Prozent der
   Verhältnisse liegen innerhalb ±0,5 Prozentpunkte um den Faktor, und die Steigung über den Horizont, mit eigenem
   Niveau je Lauf, beträgt höchstens 0,05 Prozentpunkte je Jahr. Hält ein Faktor das nicht, prüft dieselbe Spanne
   das Verhältnis zur beobachteten Grundlage; hält es dort, liegt die Ursache in einer Eingabe der Rückrechnung, und
   der Bericht weist das so aus.

**Begründung:** Die Statistik und die Rechnung messen nicht genau dasselbe. Die Rentenstatistik zeigt den Bestand im
Dezember, die Rechnung bucht ein ganzes Jahr mit Zu- und Abgängen, Nachzahlungen und Rückforderungen. Auch das Mittel zweier Dezember trifft
die Rechnung darum nicht ganz. Die Beiträge
folgen nicht genau dem Satz mal dem AHV-pflichtigen Einkommen, weil Selbstständige tiefere Sätze haben und
Nichterwerbstätige Beiträge zahlen. Ein Faktor am Basisjahr schliesst diesen Unterschied, damit das Modell im Basisjahr
die Rechnung trifft. So halten es die Fachleute: Das BSV verankert die Beiträge im letzten Abrechnungsjahr; die EU hält
die implizite Beitragsrate des Basisjahres fest; Kanada leitet seine Faktoren aus dem Vergleich mit Ist-Werten ab und legt sie offen. Das
britische Government Actuary's Department gleicht die Beiträge der Selbstständigen an das letzte verwendbare Datenjahr an. Bei jenen
der Angestellten nahm es 2021/22 eine Schätzung der Steuerbehörde, weil die Pandemie das letzte Ist-Jahr verzerrt hatte.

Jeder Faktor ist ein eigener, ausgewiesener Parameter der Art «calibration», nie eine Zahl im Code. Ein Faktor je Jahr
oder als Trend könnte jeden Fehler der Mechanik zudecken; darum ist er ein einziger Wert, und ein Zeitpfad bräuchte
einen eigenen Entscheid mit Beleg aus der Rückrechnung. Höchstens einer je Modul hält die Zahl der Stellschrauben klein;
auch der Financial Reporting Council rät, Anpassungen ausserhalb eines Modells in ihrer Gesamtheit zu beurteilen (Ziffer
5.10). Der Regler von rund ±1 Prozent reicht, um die Empfindlichkeit zu zeigen, ohne den Faktor zu einem Hebel für
beliebige Ergebnisse zu machen. Dass die Rückrechnung dieselben Werte nimmt, prüft den Faktor: Deckt er nur den
Unterschied zwischen Statistik und Rechnung, zeigt sich in der Rückrechnung dasselbe Niveau; ein Trend oder Sprung weist
auf einen Fehler. Startwerte (ein Posten startet mit seinem gebuchten Betrag und wächst mit einem Treiber,
[Entscheid C-7.1 (Hilflosenentschädigung)](C-7-hilflosenentschaedigung-und-uebrige-ausgaben.md#c-7-1)) und die Umsetzung
einer Eingabe (der Faktor der Sterblichkeit, der die Lebenserwartung des Szenarios trifft,
[Entscheid A-2.3 (Lebenserwartung bei Geburt steuert die Sterblichkeit)](A-2-altersprofile-und-steuerung.md#a-2-3))
gleichen keinen Unterschied aus und sind darum keine Kalibrierung.

Was die Rückrechnung zeigt: Beim Faktor der Renten liegt das Verhältnis der gebuchten Renten zum Mittel zweier Dezember 2016 bis 2024 zwischen
1,0032 und 1,0051. In den fünf Läufen der Rückrechnung sinkt es mit dem Horizont um 0,047 ± 0,010 Prozentpunkte je Jahr. Das ist ein kleiner, aber
gesicherter Trend, knapp unter der Grenze von 0,05. Beim Faktor der Beiträge ist der dauerhafte Teil das
Mittel 2015–2024 (0,99688, alle Jahre zwischen 0,99659 und 0,99716); 2025 kommt ein Rest von 0,99807 dazu, den zwei Buchungen der neuen
Rechnungslegung erklären ([Entscheid B-4.3 (Kalibrierungsfaktor der Beiträge)](B-4-beitraege.md#b-4-3)). In der Rückrechnung schwankt sein Verhältnis mit dem Einkommenspfad, einer Eingabe, nicht mit der Mechanik
von Modul B.

Die Zahlen in Teilregel 5 machen «ohne Trend und ohne Sprung» prüfbar. Eine halbe Prozentpunkt-Spanne ist eng genug,
dass ein Fehler der Mechanik von der Grösse eines Faktors auffällt, und weit genug für das Rauschen der Rechnung von
Jahr zu Jahr; 90 Prozent lassen einzelne Ausreisser wie einen Bruch der Rechnungslegung zu. Eine Steigung von 0,05
Prozentpunkten je Jahr ergibt über zehn Jahre Horizont höchstens eine halbe Spanne. Der zweite Schritt trennt, was
die Regel allein nicht trennt: Zeigt das Verhältnis zum Modell ohne Faktor Trend oder Sprung, das Verhältnis zur
beobachteten Grundlage (bei den Beiträgen: Satz mal beobachtetes AHV-pflichtiges Einkommen) aber nicht, kommt das Muster
aus einer Eingabe der Rückrechnung und nicht aus der Mechanik. Das Ergebnis steht offen da
([Entscheid L-3.4 (Unklarheiten und Streitpunkte)](L-3-sensitivitaet-und-unsicherheit.md#l-3-4)).

**Quellen:**

- `bsv_fp_2026_veraenderungsanalyse` (BSV, AHV-Finanzperspektiven 2026 gegenüber 2025), S. 2–4: Beiträge im letzten
  Abrechnungsjahr verankert.
- `ec_ageing_report_2024_assumptions` (Europäische Kommission, Ageing Report 2024), Teil II, Abschnitt 1.3.5 (S. 94).
- `cpp_actuarial_report_32` (Chefaktuar Kanada, 32. Bericht zum CPP), Anhang B, Abschnitt B.7.1 (S. 137).
- `bsv_svs_2026_ahv_finanzen` (BSV, Finanzen der AHV), Blatt «AHV_AVS_2.2», Zeile 4 (Beiträge) und Zelle CD26
  (ordentliche Renten 2025); `bsv_svs_2026_rahmendaten` (BSV, Rahmendaten), Blatt «VW_EC_3», Zeile 11 (AHV-pflichtiges
  Einkommen).
- `gad_quinquennial_review_2020` (Government Actuary's Department, Quinquennial Review of the National Insurance Fund
  as at April 2020), Anhang E, Ziffern E.9 bis E.14 (S. 43): Beiträge an das letzte verwendbare Datenjahr angeglichen, jene der
  Klasse 1 an eine Schätzung der Steuerbehörde (E.9 bis E.12).
- `frc_tag_models_2024` (Financial Reporting Council, Technical Actuarial Guidance: Models), Ziffer 5.10 (S. 16):
  Anpassungen ausserhalb des Modells auch in ihrer Gesamtheit beurteilen.

**Verworfene Alternativen:**

- Ein Zeitpfad oder ein Faktor je Jahr: kann Fehler der Mechanik verdecken.
- Mehrere Faktoren je Modul, etwa je Rentenart: zu viele Stellschrauben; die Rückrechnung prüfte dann wenig.
- Ein Faktor auf den Verlauf des BSV: siehe
  [Entscheid D-4.3 (Basisfall mit den veröffentlichten Annahmen)](D-4-abgleich-mit-dem-bsv.md#d-4-3).
- Die Faktoren in jedem Lauf der Rückrechnung im Startjahr neu messen: eichte die Prüfung an den Prüfjahren; steht nur
  als Nebenrechnung der Prüfung an der Vergangenheit.
- Ohne Faktoren rechnen (Wert 1): Das Modell verfehlte die Rechnung schon im Basisjahr.

**Wirkung:** Mit dem Wert 1 statt des Faktors der Renten läge das Umlageergebnis 2040, 2070 und 2130 um je 0,3
Prozentpunkte der Ausgaben höher, der Fonds um 4,3, 14,5 und 53,3 Prozentpunkte; mit dem Wert 1 statt des Faktors der
Beiträge läge das Umlageergebnis um 0,3, 0,3 und 0,4 Prozentpunkte höher, der Fonds um 5,2, 18,6 und 69,7 Prozentpunkte
(Kapitel «Unklarheiten und Streitpunkte», Tabelle «Alle Annahmen»). Ohne den Faktor der Renten lägen die Ausgaben 2025
um 0,34 Prozent unter der Rechnung. In der Prognose mit dem damaligen Wissen lägen ohne Faktoren 6 statt 7 Fehler
ausserhalb der Schwelle b1, mit den Faktoren des Startjahres ebenfalls 7 (Kapitel «Validierung»). Alle Zahlen rechnet
`uv run ahv build-docs`. Teilregel 5 über die fünf rollierenden Läufe: Der Faktor der Renten erfüllt sie knapp (27 von 30
Verhältnissen innerhalb der Spanne, Steigung −0,047 Prozentpunkte je Jahr). Der Faktor der Beiträge verfehlt sie (6 von
30, Steigung +0,31 Prozentpunkte je Jahr); zur beobachteten Grundlage liegt sein Verhältnis 2015–2023 höchstens 0,22
Prozentpunkte daneben, die Ursache liegt also in der Eingabe, dem Einkommenspfad, und ist im Kapitel «Unklarheiten und
Streitpunkte» offen ausgewiesen (Skript `scripts/vergangenheit_nebenrechnungen.py`, Funktion `trend_and_jump`, Werte in
`validation/vergangenheit_nebenrechnungen.yaml`).

**Im Modell:** Parameter `contribution_calibration` (0,994952) und `pension_calibration` (1,003481). Kapitel
«Validierung», Abschnitt «Kalibrierungsfaktoren» (Tabellen der Faktoren und Startwerte und «Modell ohne
Kalibrierungsfaktoren»). Code `src/ahv_model/back_calculation.py`, Funktionen `without_calibration`,
`residuals_without_calibration`, `calibration_ratios`, `check_calibration` und `contribution_drift`; die Prüfung der
Parameter in `src/ahv_model/parameters.py` weist einen Zeitpfad eines Kalibrierungsfaktors in einer Szenariodatei ab.
Teilregel 5 für beide Faktoren über die fünf rollierenden Läufe: Skript `scripts/vergangenheit_nebenrechnungen.py`
(Funktion `trend_and_jump`), Kapitel «Unklarheiten und Streitpunkte», Abschnitt «Herleitung des Kalibrierungsfaktors
der Beiträge».

**Regler:** ja, `contribution_calibration` von 0,985 bis 1,005 und `pension_calibration` von 0,985 bis 1,015.

**Geprüft:** `tests/test_rules_across_modules.py` (`test_a_time_path_of_a_calibration_factor_is_refused`);
`tests/test_back_calculation.py` (`test_residuals_without_calibration`); `tests/test_validation_numbers.py`
(`test_the_ratio_of_the_contributions_to_the_rate_has_the_two_parts_of_the_factor`,
`test_the_pensions_booked_against_the_stock_of_december`,
`test_a_larger_factor_misses_the_contributions_of_the_bsv_in_more_years`); `tests/test_hindcast_report.py`
(`test_statements_on_the_side_calculations_hold`: Teilregel 5 über die fünf Läufe).

**Festgelegt von:** der KI (Claude).

<a id="v-1-5"></a>

## V-1.5 Frühestes Startjahr der Prüfung an der Vergangenheit

**Frage:** Ab welchem Jahr kann das Modell an der Vergangenheit geprüft werden, und warum beginnt die Prüfung 2015?

**Entscheid:** 2015 ist eine Wahl, keine Grenze: Die Rückrechnung ginge ab dem Basisjahr 2011, mit kleinen Ergänzungen
ab 2005 und frühestens ab 2003; die Prognose mit dem damaligen Wissen ginge ab 2014, weil ältere Szenarien des BFS keine
Einzelalter haben.

1. **Rückrechnung mit Ist-Eingaben**
   ([Entscheid V-2.1 (Rückrechnung mit Ist-Eingaben)](V-2-rueckrechnung-2015-bis-2025.md#v-2-1)):
   - *sofort* (nur neue Szenariodateien, Zeitpfade und Tabellenzeilen aus Dateien der Ämter): ab dem Basisjahr 2011;
   - *mit Ergänzungen*: ab 2005, mit einer kleinen Mechanik für einmalige Buchungen ins Kapital und einer zweiten Statistik für die
     Vollzeitstellen;
   - *frühestens*: ab 2003, dazu mit einem Jahrespaar für die Altersfaktoren statt zwei und einem zweiten Übergang beim
     Referenzalter der Frauen.
2. **Prognose mit dem damaligen Wissen**
   ([Entscheid V-3.1 (Startjahre und Fassungen des BSV)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-1)):
   - *sofort*: ab dem Startjahr 2014, mit der Fassung 2015 der Finanzperspektiven (letztes Ist-Jahr 2014) und dem
     Jahrgang 2015 der Szenarien des BFS;
   - 2010 bis 2013 nur eingeschränkt: Vom Jahrgang 2010 gibt es nur das Referenzszenario als PDF, in Fünfjahresgruppen
     und Fünfjahresschritten; die Varianten, mit denen die Fassungen 2011 bis 2014 rechnen, und die Erwerbsquoten nach
     Alter gibt es nicht als Zahl;
   - vor 2010 nicht: Den Jahrgang 2005 gibt es online nur als Zusammenfassung, und vor der Fassung 2008 (Ist 2007)
     liegt keine Fassung der Finanzperspektiven im Archiv des BSV.
3. **Rechtsstand**: Mit der heutigen Mechanik und Zeitpfaden ist das Recht ab dem Basisjahr 2011 abgebildet, mit zwei
   kleinen Ergänzungen ab 2001. Vor 2001 braucht es eine andere Mechanik, weil der Bestand noch Ehepaarrenten enthielt.
4. Die heutigen Startjahre, Schwellen und Urteile bleiben, denn sie standen vor dem ersten Lauf fest
   ([Entscheid V-1.1 (Prüfschwellen vorab festgelegt)](V-1-grundsaetze.md#v-1-1)). Ein Ausbau auf frühere Jahre ist eine
   eigene Prüfung mit eigenem Plan, der vor ihrem ersten Lauf festgeschrieben wird, und steht neben der heutigen.
5. Jede Eingabe mit Statistik, Herausgeber, erstem Jahr, Brüchen und Fundstelle steht in der Tabelle
   [`validation/reference/eingaben-pruefung-vergangenheit.md`](../../validation/reference/eingaben-pruefung-vergangenheit.md).

**Begründung:** Wie weit zurück das Modell rechnen kann, hängt an den Statistiken, die ein Lauf liest, und an den
Stellen des Codes, die Jahre vor dem Basisjahr brauchen. Beides ist aus dem Code erhoben, nicht aus dem Gedächtnis: Die
Läufe `rueckrechnung_2015` und `vergangenheit_2015` wurden gerechnet und jeder Zugriff auf einen Parameter, eine Tabelle
oder einen Vorjahreswert aufgezeichnet; dann wurde jede gelesene Grösse um 1 Prozent verschoben, um zu sehen, ob sie die
verglichenen Grössen 2016–2025 ändert. Das erste Jahr jeder Statistik ist an der Originaldatei abgelesen
([Tabelle der Eingaben](../../validation/reference/eingaben-pruefung-vergangenheit.md)).

*Rückrechnung.* Fast alles, was die Rückrechnung liest, gibt es lange zurück: die Finanzen der AHV seit 1948 (Tabelle
AHV 2.2 des BSV), die Schuld der IV seit 1960, das AHV-pflichtige Einkommen jährlich seit 1960, die Bevölkerung nach
Einzelalter seit 1860, die Teuerung seit 1914, den Lohnindex seit 1942, die Grenzgänger seit 1991, die Erwerbsquoten
nach Einzelalter als Mittel seit 1991–1995 und die Renten nach Rentenart und Wohnsitz seit 1948. Vier Dinge reichen
weniger weit:

- **Die Altersrenten nach Einzelalter** gibt es lückenlos erst ab Dezember 2001 (Würfel px-x-1305000000_103 des BFS mit
  den Daten der AHV-Statistik, Alter 65 bis 100 und mehr). Das Modell misst, wie sich die mittlere Rente eines Jahrgangs von einem Dezember zum
  nächsten ändert, und nimmt dafür die zwei letzten Paare aufeinanderfolgender Dezember vor dem Basisjahr, zwischen
  denen die Renten nicht angepasst wurden
  ([Entscheid C-3.8 (Altersfaktor des Bestands)](C-3-hoehe-der-altersrenten.md#c-3-8)). Die Renten stiegen von 1995 bis
  2015 jedes zweite Jahr, in den ungeraden Jahren (Tabelle AHV 5.1 des BSV). Für ein ungerades Basisjahr sind die
  Paare also die vier Jahre davor; das erste Basisjahr mit zwei Paaren in der Statistik ist 2005 (Paare 2001/02 und
  2003/04), mit einem Paar 2003. Vor 2001 gibt es Renten nach Alter nur als einzelne Querschnitte in den Heften der
  AHV-Statistik (1994, 1998, 2000, dazu 2004 und 2008), nie zwei aufeinanderfolgende Jahre.
- **Die Hilflosenentschädigung nach Altersklasse** gibt es als Datei erst ab 2009 (Würfel px-x-1305000000_202); davor
  nur die Querschnitte Januar 2004 und Januar 2008 als PDF. Das Modell braucht davon nur das Profil nach Alter im
  Basisjahr ([Entscheid C-7.1 (Hilflosenentschädigung)](C-7-hilflosenentschaedigung-und-uebrige-ausgaben.md#c-7-1)); für
  2005 bis 2008 reicht das Profil eines dieser Querschnitte, eine kleine, ausgewiesene Annahme.
- **Das Kapital der AHV** ändert sich im Modell genau um das Betriebsergebnis
  ([Entscheid D-2.1 (Fonds und Schuld der IV)](D-2-fonds-und-anlageergebnis.md#d-2-1)). Zweimal ging Geld ausserhalb
  des Betriebsergebnisses ins oder aus dem Kapital: 2007 der Anteil am Nationalbankgold (7038 Mio. Franken) und am
  1.1.2011 das Startkapital des neuen IV-Fonds (5000 Mio. Franken; das Kapital sank von 44 158 auf 40 146 Mio. Franken
  bei einem Betriebsergebnis von 988 Mio.). Ab dem Basisjahr 2011 liegen beide vor dem Start; davor braucht es einen
  Parameter für einmalige Buchungen ins Kapital, sonst verfehlt der Fonds die Rechnung um diese Beträge.
- **Das Wachstum der Vollzeitstellen im Basisjahr** misst die Erwerbstätigenstatistik nach Geschlecht erst ab 2010. Damit rechnet das Modell
  seit Version 2.0 das Erwerbsvolumen am Ende des Vorjahres zurück
  ([Entscheid C-5.8 (Jahresbeträge aus zwei Jahresenden)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-8)). Für das Basisjahr
  2011 reicht das. Davor müsste die Beschäftigungsstatistik einspringen, die 1991 beginnt.

Was Version 2.0 sonst noch vor dem Basisjahr liest, reicht weiter zurück: die Bevölkerung und die Rentensummen am Ende des Vorjahres und die
Geburten der 24 Jahre davor nach Alter der Eltern (bei den Vätern ab 1979, bis 2006 nur eheliche Geburten).

Ab dem Basisjahr 2011 reichen darum Szenariodateien, Zeitpfade (Minimalrente der Jahre davor, Schuld der IV) und neue
Zeilen in den Tabellen. Mit dem Parameter für einmalige Buchungen, dem Beitrag der Kantone bis 2007 im Satz der
öffentlichen Hand, dem Profil der Hilflosenentschädigung und den Vollzeitstellen der Beschäftigungsstatistik geht es bis 2005.

*Weiter zurück als 2003 geht es nicht*, weil die Altersrenten nach Einzelalter (AHV-Statistik des BSV, Würfel
px-x-1305000000_103 des BFS) erst ab Dezember 2001 lückenlos vorliegen und das Modell mindestens ein Paar
aufeinanderfolgender Dezember ohne Rentenanpassung vor dem Basisjahr braucht, um die Altersfaktoren der Renten zu
messen. Zudem enthielt der Rentenbestand bis Ende 2000 noch Ehepaarrenten, die das Modell nicht kennt.

*Prognose mit dem damaligen Wissen.* Sie ersetzt die Ist-Bevölkerung durch die Bevölkerung des Szenarios, das damals galt,
nach Einzelalter und Geschlecht, mit seinen Erwerbsquoten nach Einzelalter
([Entscheid V-3.4 (Bevölkerung und Erwerb mit dem damaligen Wissen)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-4)),
und vergleicht mit der Fassung der Finanzperspektiven mit demselben letzten Ist-Jahr. Die Fassungen des BSV liegen ab
2008 als Excel im Archiv, je mit Lohnindex und Preisen, ab 2009 auch mit dem Strukturwandel. Der Engpass sind die
Szenarien des BFS: Der Jahrgang 2015 ist der erste mit Bevölkerung und Erwerbsquoten nach Einzelalter in einer Datei.
Das BSV rechnet mit ihm ab der Fassung 2015 (Version vom 22.6.2015, letztes Ist-Jahr 2014). Die Fassungen 2011 bis 2014
rechnen mit Varianten des Jahrgangs 2010 nach dem Wanderungssaldo. Davon gibt es nur das Referenzszenario als PDF, in
Fünfjahresgruppen und nur für jedes fünfte Jahr, und die Erwerbsquoten nach Alter nur als Grafik. Damit liesse sich die
Bevölkerung von damals nur mit einer eigenen Aufteilung auf Einzelalter und Jahre nachbilden, die Erwerbsquoten von
damals gar nicht. *Mit dem damaligen Wissen geht es darum nicht weiter zurück als 2014*, weil die
Szenarien des BFS vor dem Jahrgang 2015 nicht nach Einzelalter vorliegen.

*Rechtsstand.* Die heutige Mechanik rechnet Einzelrenten mit Plafonierung, Witwerrenten, Vorbezug, Referenzalter nach
Jahrgang, Mischindex und Mehrwertsteuer für die AHV. Dieses Recht gilt seit der 10. AHV-Revision (in Kraft 1.1.1997,
AS 1996 2466); die bestehenden Ehepaarrenten wurden auf den 1.1.2001 in Einzelrenten umgewandelt (Schlussbestimmungen
lit. c). Beitragssätze, Bundesbeitrag (bis 2007 mit den Kantonen) und Mehrwertsteuer-Punkte sind Zeitpfade. Zwei Stellen
brauchen vor 2011 eine Ergänzung: die einmaligen Buchungen ins Kapital (oben) und das Referenzalter der Frauen. Die
Mechanik gibt allen Frauen bis Jahrgang 1960 das Referenzalter 64
([Entscheid C-1.1 (Referenzalter je Jahrgang, einmal für alle Module)](C-1-rentenalter-und-rentenbezug.md#c-1-1)). Das
Rentenalter der Frauen stieg am 1.1.2001 von 62 auf 63 und am 1.1.2005 auf 64 (Schlussbestimmungen lit. d). Daraus
folgt: Die Jahrgänge 1939–1941 gingen mit 63 in Rente (2002–2004), erst die Jahrgänge ab 1942 mit 64 (ab 2006). Ab dem
Basisjahr 2005 kommen nur noch Jahrgänge ab 1942 ins Referenzalter, und die Mechanik stimmt. Die Mehrwertsteuer für die AHV gibt es seit dem
1.1.1999 (SR 641.203); ein Basisjahr ohne Mehrwertsteuer-Punkte bricht das Modell ab, weil es den Ertrag eines Punktes
nicht bestimmen kann.

*Warum 2015.* Dass die Prüfung 2015 beginnt, ist eine Wahl. Was für sie spricht, lässt sich belegen: 2015 ist das
früheste ungerade Startjahr, ab dem auch die Prognose mit dem damaligen Wissen vollständig möglich ist (Jahrgang 2015
des BFS, Fassung 2016 des BSV); die Startwerte beider Prüfungen kommen aus derselben Rückrechnung
([Entscheid V-2.5 (Rollierende Rückrechnung)](V-2-rueckrechnung-2015-bis-2025.md#v-2-5)), wenn beide im selben Jahr
beginnen. Was dagegen spricht: Den Horizont
von 10 Jahren erreicht nur ein Lauf, und die Rückrechnung liesse sich mit wenig Aufwand bis 2011 und mit kleinen
Ergänzungen bis 2005 verlängern, mit Horizonten bis 20 Jahre und mit Jahren wie der Finanzkrise 2008. Weil die Startjahre
und Schwellen vor dem ersten Lauf feststanden, bleiben sie; ein Ausbau kommt als eigene Prüfung daneben, nie als
Anpassung der heutigen ([Entscheid V-1.3 (Die Vergangenheit prüft, sie eicht nicht)](V-1-grundsaetze.md#v-1-3)).

**Quellen:**

- `bfs_ahv_renten_alter` (BFS, AHV-Renten in der Schweiz nach Alter), Würfel px-x-1305000000_103: Jahre 2001–2025.
- AHV-Statistik 2004 (BSV, im Katalog des BFS als Asset 342151), Tabelle T4: Altersrenten nach Einzelalter 1994 und
  2004; AHV-Statistik 2008 (Asset 346600), Tabelle T4: 1998 und 2008.
- `bfs_ahv_hilflosenentschaedigung_alter` (BFS), Würfel px-x-1305000000_202: Jahre 2009–2025.
- `bfs_ets_erwerbstaetige_vzae` (BFS, Erwerbstätigenstatistik), Vollzeitäquivalente (UM_2) nach Geschlecht: Quartale ab 2010.
  `bfs_besta_vollzeitstellen_geschlecht` (BFS, Beschäftigungsstatistik): Quartale ab 1991.
- `bfs_eheliche_geburten_alter_vater` (BFS, eheliche Geburten nach Alter des Vaters): 1979–2018. `bfs_geburten_alter_vater`: alle Geburten ab 2007.
- `bsv_svs_2026_ahv_finanzen` (BSV, Finanzen der AHV im Detail), Blatt «AHV_AVS_2.2», Zeile 11 (Mehrwertsteuer ab 1999),
  Zeile 51 (Kapital 2010: 44 158, 2011: 40 146), Zeile 50 (Betriebsergebnis 2011: 988), Zeilen 6 und 13 (Bund und
  Kantone); Fussnoten in den Textfeldern des Blatts (Nationalbankgold 2007, Übertrag an die IV 1.1.2011).
- `bsv_svs_2026_iv_finanzen` (BSV, Finanzen der IV im Detail), Blatt «IV_AI_2.2», Zeile 69: Schuld der IV 1960–2025
  (2010 und 2011 je 14 943,8 Mio. Franken); Zeile 68: Kapitaltransfer 2011 von 5000 Mio. Franken.
- `bsv_svs_2026_ahv_renten_entwicklung` (BSV, Entwicklung der Renten), Blatt «AHV_AVS_5.1», Zeile 4: Minimalrente
  1948–2026, daraus die Jahre der Anpassungen.
- `bsv_ahv_renten_seit_1948` (BSV, Renten nach Rentenart und Wohnsitzstaat), Blatt «1»: 1948–2025.
- `bfs_szenarien_2015_einzelalter` (BFS, Szenarien ab 2015), Würfel px-x-0104000000_102, und
  `bfs_szenarien_2015_erwerbsbevoelkerung`, Würfel px-x-0301000000_101: erster Jahrgang nach Einzelalter.
- BFS, Szenarien zur Bevölkerungsentwicklung der Schweiz 2010–2060
  ([Asset 347597](https://dam-api.bfs.admin.ch/hub/api/dam/assets/347597/master)), Anhang S. 73–80: Tabellen nur für die
  Szenarien A-00, B-00 und C-00, Bevölkerung in Fünfjahresgruppen für 2005, 2010, 2015, 2020 und danach alle zehn
  Jahre; Erwerbsquoten nach Alter nur als Grafik G 52 (2009 und 2060).
- BSV, Archiv der Finanzperspektiven der AHV ([Finanzen der AHV](https://www.bsv.admin.ch/de/finanzen-ahv)): Excel ab
  der Fassung 2008, je zu Preisen des Fassungsjahres; je Fassung Stand der Abrechnung und Szenario des BFS im Blatt
  (2008–2010 Jahrgang 2005, 2011–2014 Varianten des Jahrgangs 2010, ab 2015 A-00-2015).
- 10. AHV-Revision, AS 1996 2466, Schlussbestimmungen lit. c (Ehepaarrenten) und lit. d (Referenzalter der Frauen).
- `mwst_anhebung_ahv_1999` (Fedlex, SR 641.203, Stand 1.1.1999), Art. 1 und 2.
- Bundesgesetz über die Sanierung der Invalidenversicherung, SR 831.27 (AS 2010 3835), Art. 2 Abs. 1: 5 Milliarden
  Franken aus dem AHV-Fonds an den neuen IV-Fonds; in Kraft seit 1.1.2011 (AS 2010 3839).

**Verworfene Alternativen:**

- 2015 als Grenze ausweisen: falsch; die Rückrechnung ginge früher.
- Die heutige Prüfung auf ein früheres Startjahr verlegen: änderte den Plan nach dem ersten Lauf
  ([Entscheid V-1.1 (Prüfschwellen vorab festgelegt)](V-1-grundsaetze.md#v-1-1)).
- Die Prognose mit dem damaligen Wissen ab 2010 mit dem Referenzszenario 2010 des BFS: Bevölkerung nur in
  Fünfjahresgruppen und Fünfjahresschritten, Erwerbsquoten nach Alter fehlen, und das BSV rechnete mit anderen
  Varianten; der Test wäre nur teilweise mit dem damaligen Wissen gerechnet.
- Altersrenten nach Einzelalter vor 2001 aus den PDF-Querschnitten: nie zwei aufeinanderfolgende Jahre, und im Bestand
  bis 2000 noch Ehepaarrenten.

**Wirkung:** Keine auf Zahlen. Startjahre, Schwellen und Urteile der Prüfung bleiben, die Ergebnisse sind bitgleich. Ein
Ausbau gäbe der Rückrechnung die Basisjahre 2011 und 2013 sofort, mit Horizonten bis 14 Jahre, und mit den Ergänzungen
2005, 2007 und 2009, mit Horizonten bis 20 Jahre; der Prognose mit dem damaligen Wissen das Startjahr 2014 mit dem
Horizont 11.

**Im Modell:** Tabelle `validation/reference/eingaben-pruefung-vergangenheit.md` (Abschnitt im README dieses Ordners).
Die Stellen, die Jahre vor dem Basisjahr brauchen: `src/ahv_model/benefits/pension_level.py` (`ageing_pairs`),
`src/ahv_model/benefits/other_expenditure.py` (Profil der Hilflosenentschädigung), `src/ahv_model/finance/__init__.py`
(Prüfung der Mehrwertsteuer-Punkte im Basisjahr), `src/ahv_model/reference_age.py` (`reference_age_by_cohort`),
`src/ahv_model/finance/fund.py` (`carry_fund_forward`), `src/ahv_model/hindcast.py` (`trends_until`). Plan:
`validation/vergangenheit.yaml`; Szenariodateien `rueckrechnung_<Jahr>.yaml` und `vergangenheit_<Jahr>.yaml`. Kapitel
«Grenzen», Abschnitt «Unsicherheit und Prüfung». Auf der Webseite die Seite «Daten und seit wann es sie gibt».

**Regler:** nein, eine Regel des Prüfplans.

**Geprüft:** Die Liste der Eingaben ist aus den Läufen `rueckrechnung_2015` und `vergangenheit_2015` erhoben
(aufgezeichnete Zugriffe, jede Grösse um 1 Prozent verschoben); das erste Jahr jeder Statistik ist an der Originaldatei
abgelesen; ein anderes KI-Modell hat die Engpässe und die übrigen Zeilen an den Quellen nachgeprüft. Die
Form des Entscheids prüft `tests/test_decision_catalog.py`.

**Festgelegt von:** der KI (Claude).


<a id="v-1-6"></a>

## V-1.6 Archiv der Prognosen

**Frage:** Wie lässt sich später prüfen, wie gut eine frühere Version des Modells die Zukunft getroffen hat?

**Entscheid:** Jede neue Neben- oder Hauptversion legt ihre Prognose des Basisfalls im Repo ab, und mit jedem neuen Ist-Jahr
stellt eine Tabelle die alten Prognosen den beobachteten Werten gegenüber; angepasst wird nichts.

1. `uv run python scripts/prognosen.py` schreibt `validation/prognosen/v<Haupt>.<Neben>.csv` aus einem Lauf des Basisfalls:
   neun Grössen (Bevölkerung, Beiträge, Bundesbeitrag, Einnahmen ohne Kapitalertrag, Ausgaben, Anlageergebnis,
   Umlageergebnis, Fonds), alle Jahre nach dem Basisjahr, mit Version, Basisjahr und Datenstand.
2. Die Datei einer früheren Version bleibt unverändert. Ändert sich der Basisfall, gehört dazu eine neue Neben- oder
   Hauptversion mit neuer Datei; nur ein Patch, der einen Fehler behebt, ersetzt die Datei seiner Version und steht im CHANGELOG.
3. `validation/prognosen/treffsicherheit.csv` (Funktion `accuracy_table`) setzt jede abgelegte Prognose neben den
   beobachteten Wert desselben Jahres aus den Referenzwerten (Betriebsrechnung der AHV und Bevölkerungsbilanz): Prognose,
   Ist, Differenz, Differenz in Prozent und Jahre Vorlauf. Solange kein Ist-Jahr nach dem Basisjahr vorliegt, ist sie leer.
4. Die Tabelle misst und ändert nichts: Keine Formel, kein Parameter und kein Faktor wird nach ihr gewählt
   ([Entscheid V-1.3 (Die Vergangenheit prüft, sie eicht nicht)](V-1-grundsaetze.md#v-1-3)).

**Begründung:** Die Prüfung an der Vergangenheit ([Entscheid V-3.1 (Startjahre und Fassungen des
BSV)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-1)) zeigt, wie das Modell mit dem Wissen früherer Jahre gerechnet hätte.
Das ist eine Rückrechnung. Der ehrlichere Test ist die Prognose, die das Projekt tatsächlich abgegeben hat, bevor das Jahr
bekannt war. Sie lässt sich nur prüfen, wenn sie aufbewahrt ist, und zwar so, wie sie damals war und nicht neu gerechnet. Mit
jedem Ist-Jahr wächst die Tabelle um eine Zeile je Version und Grösse, und mit den Jahren zeigt sich, ob das Modell zu hoch
oder zu tief liegt und wie der Fehler mit dem Vorlauf wächst. Eine Prüfung, die den Fehler nur anzeigt und nie zurückspielt,
hält das Modell vor der Überanpassung, die V-1.3 beschreibt.

Der Basisfall steht im Archiv, nicht die Szenarien Tief und Hoch: Sie sind Bandbreiten und keine Prognosen. Die Grössen sind
die, für die es beobachtete Werte in den Referenzwerten gibt; kommen weitere dazu, ist das ein neuer Entscheid.

**Quellen:** die Referenzwerte `ahv_betriebsrechnung_*.csv` (Quelle `bfs_ahv_finanzen`) und `bfs_bevoelkerung_*.csv` (Quelle
`bfs_demografische_bilanz_alter`) in `validation/reference/`; keine eigene amtliche Quelle für die Regel.

**Verworfene Alternativen:**

- Die alten Prognosen jedes Mal mit dem Code der alten Version neu rechnen: Das setzt voraus, dass dieser Stand mit den
  damaligen Dateien noch läuft, und beweist nicht, was damals veröffentlicht war.
- Die Tabelle nutzen, um Parameter nachzuführen, die ein Ist-Jahr schlecht treffen: wäre eine Eichung an der Vergangenheit
  (V-1.3).
- Auch Tief und Hoch ablegen: Sie wären als Prognosen lesbar, die sie nicht sind.
- Nur die Kernzahlen weniger Jahre ablegen: Spätere Fragen, die heute niemand stellt, liessen sich nicht mehr beantworten.

**Wirkung:** keine auf die Kernzahlen. Die Datei `v1.0.csv` hält zum Beispiel für 2040 einen
Fonds von 30’946 Mio. Franken und Ausgaben von 86’364 Mio. Franken fest. Version 2.0 rechnet für 2040 mit 25’721 und 86’454 Mio. Franken
und bekommt eine eigene Datei. Ein Vergleich mit Ist-Werten ist erst mit dem Ist-Jahr 2026 möglich.

**Im Modell:** `validation/prognosen/`; `src/ahv_model/forecast_archive.py` (`build_archive`, `load_archives`, `accuracy_table`,
`check_archive`); `scripts/prognosen.py` (`--check` schreibt nichts).

**Regler:** nein, ein Verfahren der Prüfung.

**Geprüft:** `tests/test_forecast_archive.py` (die Datei der Version gleicht einem Lauf des Basisfalls, nur künftige Jahre,
Gegenüberstellung mit Ist-Werten, leere Tabelle bis zum nächsten Ist-Jahr, Skript mit `--check`).

**Festgelegt von:** der KI (Claude).

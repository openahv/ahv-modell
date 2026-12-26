# Änderungsprotokoll

Alle wichtigen Änderungen an OpenAHV stehen in dieser Datei.

Das Format folgt [Keep a Changelog](https://keepachangelog.com/de/1.1.0/). Die Versionen folgen der
Semantischen Versionierung (SemVer). Jede Version nennt zusätzlich den Datenstand,
zum Beispiel «Daten BSV 07/2026». Die Einträge trennen Mechanik (Formeln und Code), Daten (Quellen und
Parameterwerte) und Resultate (Auswirkungen auf die Ergebnisse).

## [Unveröffentlicht]

Kleine Verbesserungen an der Webseite. Am Modell und an seinen Zahlen ändert sich nichts.

- **Rechner.** Beim Laden steht, dass der erste Besuch rund 25 MB braucht. Hängt etwas, kommt ein Knopf «Neu laden». Die Felder für Jahr
  und Tempo sagen, was nicht geht, und zeigen danach, womit gerechnet wird. Was der Start beim Messwert ausmacht, steht sofort beim
  Ergebnis. Der eigene Fächer nennt, wie lange er noch braucht, und sagt, wenn eine Änderung ihn beendet hat.
- **Varianten.** «Kopieren und weiter ändern» steht direkt über dem Ergebnis. Auf der Seite «Vorstellen» heisst eine Reform nicht mehr
  Annahme, und die Folien gelten alle für den gewählten Zeitraum.
- **Grafiken und Tabellen.** Jede Grafik lässt sich als Bild mit Quelle sichern. Die Tabelle darunter zeigt ihre Beschreibung ganz.
  CSV-Dateien zeigen in Excel die Umlaute richtig.
- **Achsen.** Neben jedem Strich steht genau sein Wert. Bisher rundete die Seite manche Zahl an der Achse, zum Beispiel stand «13» beim
  Strich für 12,5. Linien, Tabellen und Ergebnisse waren davon nicht betroffen.
- **Texte.** Die Startseite sagt im ersten Absatz nur noch, wann das Geld im Fonds aufgebraucht ist. Seiten heissen überall gleich,
  und Fachwörter wie Mischindex oder Vorbezug sind beim Antippen erklärt.
- **Womit das Modell rechnet.** Die Zeilen zum Aufklappen gehen besser mit der Tastatur und dem Vorleseprogramm. In der Kopfzeile stehen
  die Entscheide nur noch mit ihrer Kennung, der Link steht in der geöffneten Zeile. Kurze Links sind grösser und leichter zu treffen.

## [2.0.0] – 2026-12-24

- **Nachgerechnet.** Das ganze Modell ist noch einmal geprüft. Fehler sind behoben, und geltendes Recht, das fehlte, ist jetzt dabei.
- **Ergebnis.** Ohne Reform ist das Geld im AHV-Fonds 2045 aufgebraucht statt 2047. Ende 2040 steht der Fonds bei 29,8 statt 35,8
  Prozent der Ausgaben eines Jahres.
- **Selbst rechnen.** Im Rechner lassen sich viel mehr Annahmen Jahr für Jahr einstellen. Eigene Varianten lassen sich speichern,
  vergleichen und als Geschichte mit Grafiken vorstellen.
- **Unsicheres.** Wo auch ein anderer Wert begründet ist, lässt er sich im Rechner einschalten. Die Seite zeigt, was er ausmacht.
- **Vergleichen.** Ergebnisse aus Version 1.0 und Version 2.0 lassen sich nicht direkt vergleichen, weil sich auch Formeln geändert
  haben.

### Schlussprüfung

Eine Hauptversion ist es, weil sich Formeln ändern und nicht nur Daten (Entscheid G-1.8). Der Basisfall ändert sich nur mit dieser
Schlussprüfung. Was jede ihrer Änderungen allein ausmacht, steht in der zweiten Tabelle. Die übrigen Einträge weiter unten lassen
ihn unverändert. Ihre Zahlen stammen vom Stand vor der Schlussprüfung, wo nichts anderes steht.

Das ganze Modell ist noch einmal nachgerechnet. Eindeutige Fehler, fehlendes geltendes Recht und zu grobe Methoden sind behoben.
Annahmen bleiben, wie sie sind, und stehen mit ihrer Wirkung im Kapitel «Unklarheiten und Streitpunkte». Jede neue Regel des
Basisfalls lässt sich über ihre Parameter ausschalten. Sind alle aus und gelten die alten Werte, rechnet das Modell Basis, Tief und
Hoch auf jeder Stelle wie vorher, ebenso die meisten Reformen. Sechs Berichtigungen haben keinen Schalter. Sie wirken nur bei
eigenen Einstellungen: Regeln nur für neue Renten (C-3.11), Gutschriften zusammen mit einem höheren Höchstbetrag der Ehepaare
(C-3.13), eine andere Minimalrente ab 2026 oder 2027 (C-4.5), ein anderer Strukturfaktor vor 2041 (C-3.7), das Mindestalter des
Vorbezugs bei einem tieferen Referenzalter (C-1.5) und eine andere Wanderung zusammen mit einem anderen Referenzalter (C-6.5).

| Fonds in Prozent einer Jahresausgabe | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 | Geld aufgebraucht |
|---|---:|---:|---:|---:|---:|---:|---|
| Basis vorher | 89,4 | 35,8 | −4,1 | −86,4 | −150,6 | 27,2 | 2047 |
| **Basis neu** | **87,2** | **29,8** | **−15,2** | **−111,8** | **−213,8** | **−98,7** | **2045** |
| Tief neu | 83,5 | −6,8 | −124,3 | −500,7 | −1’384,3 | −2’654,8 | 2039 |
| Hoch neu | 90,8 | 62,5 | 77,0 | 180,7 | 502,0 | 1’247,3 | nie |

**Basisfall.** Die Wirkung jeder Änderung allein, in Prozentpunkten einer Jahresausgabe. Zusammen sind es 2040 −6,0 und 2070 −25,4.

| Änderung | Fonds 2040 | Fonds 2070 | Entscheid |
|---|---:|---:|---|
| Renten und Beiträge eines Jahres kommen aus dem Mittel zweier Jahresenden statt aus dem Dezember. Das Wachstum der Vollzeitstellen 2025 ist gemessen. Der Faktor der Renten ist neu 1,003481 | −4,5 | −18,8 | C-5.8, C-5.2 |
| Mit AHV 21 beziehen die Frauen später. Die Renten ihrer Männer werden darum später gekürzt (Höchstbetrag der Ehepaare) | −1,2 | −2,8 | C-3.12 |
| Kinderrenten folgen den Geburten nach dem Alter der Eltern | −0,8 | −2,6 | C-2.10 |
| Der Trend der Neurente der Männer endet 2024 und enthält damit keine Wirkung von AHV 21 | −0,2 | −2,1 | C-3.5, C-3.6 |
| Wer nach dem Referenzalter weniger als den Freibetrag verdient, hat nur das eigene Einkommen frei | −0,2 | −3,8 | B-4.5 |
| Die IV zahlt 2,1 Prozent Zins auf ihrer Schuld, Geld im Betrieb bringt keine Rendite, und die Verwaltung des Fonds kostet | −0,1 | −3,2 | D-2.6 |
| Witwen zählen nicht mehr als Altersrentnerinnen, 90,6 statt 78,0 Prozent der Frauen beziehen im Jahr des Referenzalters, und die Jahrgänge 1961 bis 1969 beziehen leichter vor | +0,1 | +5,7 | C-1.6 |
| Der Rentenindex misst ab dem festen Anfang des Gesetzes. Die Minimalrente 2039 und 2040 ist 1’490 statt 1’495 Franken, wie beim BSV | +0,6 | +1,8 | C-4.3 |

**Nur bei Reformen und eigenen Einstellungen sichtbar.** Basis, Tief und Hoch ändern sich damit nicht.

- *Rentenalter.* Wird das Referenzalter ein Jahr höher, beziehen alle ein Jahr später und arbeiten ein halbes Jahr länger, wie es das
  BSV seit Mai 2026 rechnet. Vorher waren es für beides zwei Drittel. Der Knopf «Rentenalter 66» gibt den Fonds 2040 bei 70,8 und 2070
  bei 82,6 Prozent. Vor der Schlussprüfung waren es 72,3 und 116,7. Mit zwei Dritteln für beides wären es heute 64,2 und 88,3 (C-1.4).
- *Vorbezug vor einem höheren Referenzalter.* Wer bei Referenzalter 66 mit 65 Jahren schon bezieht, bekommt jetzt dieselbe gekürzte
  Rente wie mit 63 oder 64. Vorher zahlte das Modell ab 65 die mittlere Rente des Jahrgangs, bei den Männern 2040 1,57 statt 1,08
  Minimalrenten. Wer schon vor dem Startjahr vorbezieht, behält die alte Kürzung und das alte Mindestalter. Der Jahrgang der Frauen
  von 1961 bis 1969 trägt die Kürzung aller seiner Vorbezügerinnen, 10 statt 5,6 Prozent. Zusammen hebt das den Fonds bei
  Referenzalter 66 ab 2030 im Jahr 2040 um 1,1 und 2070 um 4,5 Punkte. Gefunden hat den ersten Fehler die Zweitprüfung mit einem
  anderen KI-Modell (C-1.7).
- *Vorbezug vor einem tieferen Referenzalter.* Zurück kommt die Kürzung nur für Jahre, die ab dem Startjahr wegfallen. Der Regler für
  das Mindestalter ist ein Anteil einer Erhöhung und wirkt bei einem tieferen Referenzalter nicht mehr. Referenzalter 64 ab 2030 gibt
  den Fonds 2070 bei −307,6 statt −307,9 Prozent (C-1.5).
- *Regeln nur für neue Renten.* Ein Plafond nur für neue Renten, andere Gutschriften und 45 Beitragsjahre gelten für Jahrgänge, die ab
  dem Startjahr zu beziehen beginnen. Vorher zählte das Jahr, in dem ein Jahrgang 65 wird. Das ändert Ergebnisse nur, wenn zugleich das
  Referenzalter ändert oder die Regel vor 2029 beginnt. Mit Referenzalter 66 ab 2028 und einem Plafond von 200 Prozent für neue Renten
  ab 2030 liegt der Fonds 2040 um 2,7 und 2070 um 6,4 Punkte tiefer, mit 64 um 2,5 und 6,5 Punkte höher (C-3.11).
- *Kürzung beim Vorbezug.* Sie zählt die bezogenen Jahre, und ihr Regler wirkt auch ohne höheres Referenzalter. 4 statt 6,8 Prozent ab
  2030 senken den Fonds 2040 um 0,6 und 2070 um 7,3 Punkte, vorher um nichts (C-1.7).
- *Kinderrenten.* Eine tiefere Altersgrenze und ein höheres Referenzalter wirken stärker. Kinderrenten nur bis 18 ab 2030 heben den
  Fonds 2070 um 13,4 statt 6,0 Punkte (C-2.10).
- *Höchstbetrag der Ehepaare.* Gilt er nur für neue Renten, folgen die Kosten der neuen Reihe des BSV vom 9. Dezember 2026. Fällt er ab
  2030 weg, steht der Fonds 2070 bei −253,7 statt −263,8 Prozent (C-3.11). Fallen zugleich die Gutschriften weg, spart das mehr, weil
  sie ohne Höchstbetrag mehr wert wären: 2070 −215,4 statt −261,8 Prozent (C-3.13).
- *Wanderung.* Wer mehr oder weniger wandert als im Szenario, ändert die Renten um die Beitragsjahre, die dazukommen oder wegfallen.
  180 000 Auswanderungen, erreicht 2055, geben 2070 −460,7 statt −348,8 Prozent, 200 000 Einwanderungen 151,3 statt 82,5. Mit einem anderen
  Referenzalter zählen die Jahre bis dorthin (C-6.6).
- *Strukturfaktor.* Wer ihn vor 2041 verstellt, ändert neu auch die Neurenten (C-3.7).
- *Minimalrente.* Beginnt eine Reform 2026 oder 2027, wirkt sie jetzt dauerhaft, wie bei jedem späteren Beginn (C-4.5).
- *Erstes Jahr.* Ein höheres Referenzalter und eine Regel nur für neue Renten zählen im ersten Jahr halb, weil sie sich über das Jahr
  aufbauen. Regeln für alle Renten zählen ganz (C-5.8).

**Zufallsrechnung (L-4.2 bis L-4.5).** Die Reste der Renten und der Beiträge werden zusammen gezogen, weil sie in früheren Prognosen
zusammen vorkamen. Die Rendite ist nur am angelegten Geld gemessen. Der 80-Prozent-Fächer des Fonds 2040 ist 257 statt 227 Punkte
breit. In der Hälfte der Läufe ist das Geld spätestens 2045 aufgebraucht, in einem von zehn schon 2034, in 36 Prozent bis 2130 nie.

**Vergleiche.** Keine Schwelle ist angepasst.

- *BSV.* Ausgaben, Einnahmen und Umlageergebnis liegen in 15 von 15 Jahren innerhalb der Schwelle, die Beiträge in 14 und der Fonds in 8.
  2040 liegt der Fonds 8,1 statt 14,3 Prozent einer Jahresausgabe über dem BSV (Schwelle 5). Nimmt man vier Annahmen des BSV um je
  0,02 Prozentpunkte tiefer an, also innerhalb ihrer Rundung, halten alle Schwellen (D-4.5). Das zeigt, dass der Abstand an der Rundung
  liegen kann. Es beweist nicht, dass er daran liegt.
- *Rückrechnung ab 2015.* Die Ausgaben halten in 10 von 10 Jahren, die Einnahmen in 7 statt 6. 2022 bis 2024 liegen die Einnahmen 1,3
  bis 1,8 Prozent zu tief. Das Verhältnis der gebuchten zu den gerechneten Renten sinkt um 0,047 Prozentpunkte je Jahr, knapp unter
  der Grenze von 0,05. Vorher waren es 0,030 (V-1.4, V-2.3).
- *Prognose mit dem Wissen von damals.* Die Schwelle b3 hält neu knapp (3,49 gegen 3,55 Prozent, vorher 3,67), b1 bleibt verfehlt (V-3.12).

**Webseite.** Der Finanzierungsbedarf nennt richtig, um wie viel die Ausgaben sinken müssten: Mit ihnen sinkt auch der Bundesbeitrag
(D-3.2). Jede Beispielkarte zeigt 2040 und 2070 und sagt es, wenn die Wirkung dreht. Die Weitergabe des Referenzalters hat zwei
Regler. «Woher?» zeigt die Töpfe eigens. Die Seite «Grenzen» nennt Gesetze und Vorlagen, die das Modell noch nicht rechnet.

**Regler, die die Webseite nicht mehr anbietet.** Es sind noch 139 statt 142. Die drei Parameter bleiben im Modell, Szenariodateien können sie
weiter setzen.

- *Erstes beitragspflichtiges Alter.* Der Regler wirkte viel zu stark, weil das Modell Lernenden und jungen Erwerbstätigen den mittleren Lohn
  einer Vollzeitstelle gibt. 15 statt 18 Jahre ab 2030 hoben den Fonds 2040 um 16,7 und 2070 um 70,0 Punkte. Der Text sagte das Gegenteil
  (B-2.3).
- *Lohnindex des Basisjahres.* Er ist ein gemessener Stand, an dem der Rentenindex hängt, und keine Stellgrösse einer Reform (C-4.3, Q-2.10).
- *Preisindex des Basisjahres.* Für ihn gilt dasselbe (C-4.3, Q-2.10).

**Texte.** Berichtigt sind Aussagen, die nicht stimmten: Die Beiträge der Selbstständigen und das Alter der Renten im Ausland sind
veröffentlicht. Die Untersuchung im Auftrag des EDI fand 2024 beim BSV keinen Rechenfehler. Der Bau des Berichts prüft neu, ob das Wort
neben einer eingesetzten Zahl noch zu ihr passt (G-4.6), und `ahv compare` zählt Werte eigens, die nur auf einer Seite stehen (G-4.5).

**Wer geprüft hat.** Gebaut und zuerst geprüft hat Claude Opus 5.6, in getrennten Sitzungen. Danach hat ein anderes KI-Modell, Claude
Sonnet 5.6, die zehn wichtigsten Änderungen mit eigenen Rechnungen geprüft (G-4.2). Im Basisfall fand es keinen Fehler, beim geänderten
Referenzalter mehrere. Sie sind behoben. Eine Prüfung durch Fachleute steht aus (G-4.8).

### Mechanik

- **Selbst rechnen ausgebaut (Entscheide Q-2.10, Q-2.12, Q-2.13 und G-3.6).** Der Basisfall, «tief» und «hoch» rechnen bitgleich, alte
  Links auch.
  - *Eigene Prognose je Regler.* Eine Entwicklung geht durch beliebig viele eigene Punkte (`near` als Liste, vor und nach dem amtlichen Horizont),
    eine Reform hat beliebig viele Stufen mit eigenem Startjahr und Übergang (`reform.then`). Beides gilt auch in Szenariodateien. Für eine
    neue Reform schlägt der Rechner 2030 vor statt 2026. Neu trifft die Linie einen Punkt auf dem Wert des Szenarios, wenn ein früherer Punkt davon abweicht (bisher blieb der Abstand).
  - *Mehr Transparenz auf jeder Karte.* Das Diagramm zeigt die Messwerte (neu auch Teuerung, Reallohn und Rendite seit 1994 und die Gesetzeswerte seit
    2015), die Szenarien von BFS oder BSV und die eigene Linie; darunter stehen die Annahmen der andern in Zahlen, der tiefste und höchste gemessene Wert, die
    Mittelwerte und der Trend (`src/ahv_model/web_statistics.py`). Punkte und Stufen lassen sich ziehen, eintippen oder von Hand zeichnen.
    Die Linie des Fonds geht beim Ziehen mit: Das Modell rechnet dann nur den Lauf selbst, der Finanzierungsbedarf folgt beim Loslassen.
  - *Unsichere Annahmen umstellen.* Ein Abschnitt im Rechner zeigt zu jeder unsicheren Annahme (Entscheid L-3.6) die Frage, alle belegten Werte mit dem Fonds
    2040 und 2070, den Grund, die Quellen und wer es klären könnte. Ein Klick rechnet mit dem anderen Wert, auch zusammen mit einer Reform. Jede
    Annahme steht in der Suche und hat einen eigenen Link (`rechner.html#u-<kennung>`).
  - *Das Ergebnis eines Links steht sofort da.* Für jede unsichere Annahme und die Links aus `web/links.yaml` rechnet der Bau das Ergebnis voraus.
    Rechner und «Vorstellen» zeigen es, bis das Modell geladen ist (Entscheid G-3.6, Punkt 8).
  - *Ein Link führt zu dem, worum es geht.* `regler=` öffnet die Karte eines Reglers, neu auch in einem Tab, in dem der Rechner schon offen ist.
    `topf=birth_capital` und `topf=solidarity_fund` zeigen die Grafik des Topfs. Ein Link auf eine unsichere Annahme öffnet deren Karte. Auf dem
    Handy bleibt das Ziel im Bild, auch wenn darüber noch etwas dazukommt.
  - *Ein fremder Link überschreibt nichts Eigenes.* Wer eine Variante gespeichert hatte und danach einen fremden Link öffnete, sah ihn als «geänderte»
    eigene Variante, und «Speichern» überschrieb sie. Jetzt ist nach einem Link keine Variante offen, und auch der letzte eigene Stand bleibt.
  - *Kleinere Berichtigungen aus der Abnahme im Browser.* Eine Reform mit Übergang heisst «66 (schrittweise ab 2030)» statt «66 ab 2030». Bei der Einlage in
    einen Topf steht «laufende Preise». Der Nullstrich einer Achse heisst «0 %» statt «0,0000 %», ein Tempo von null «bleibt gleich». Das Infofeld
    der Grafik nennt mit eingeschaltetem Fächer, wo 8 von 10 Läufen liegen. «Vorführen» wartet, bis alle Folien gerechnet sind.
  - *Die Karte eines Gesetzes sagt nur, was belegt ist.* Auf 16 Karten stand, der Wert habe sich seit 2015 nicht geändert, auch bei der
    13. Altersrente, die es erst seit 2026 gibt. Ohne Reihe früherer Werte steht das nicht mehr da. Ein Gesetz mit Verlauf zeigt, ab wann sein
    Wert gilt («1’280 ab 2027»), oder «je nach Jahr». Der Rentenzuschlag der Übergangsgeneration lässt sich darum neu auch auf der Karte
    abschaffen, zum Beispiel ab 2030, und nicht nur mit einem Link.
  - *Eine Kopie bleibt eine Kopie.* Nach «Kopieren und weiter ändern» und einem Neuladen war das Original offen, und die nächste Änderung ging
    dorthin. Jetzt bleibt die Kopie offen.
  - *Letzte Kontrolle aller Regler.* Ein leerer Wert in einem Link (`immigration=`) zählt nicht mehr als null, der Hinweis nennt ihn. Im Jahr seiner
    ersten Auszahlung sagt der Solidaritätsfonds auch, was schon ausbezahlt ist. «Regler suchen» kennt dieselben Alltagswörter wie die Suche der
    Seite («Rentenalter», «Zuwanderung», «Lohnbeitrag»). Die Tabelle aller Varianten passt beim Drucken auf A4 hoch.
  - *Zwei Hälften des Lohnbeitrags.* Der Regler «Beitragssatz der Arbeitnehmenden» ändert nur ihren Satz. Auf der Karte stand, die
    Arbeitgebenden zahlten gleich viel dazu. Wer dort 4,6 statt 4,35 Prozent einstellte, bekam darum ohne Hinweis die halbe Wirkung. Beide
    Karten sagen es jetzt zuoberst und nennen den Satz der anderen Seite, und ein Knopf überträgt den Wert.
  - *Löhne nach 2040.* Der zweite Wert dieser unsicheren Annahme (0,3 Prozent im Jahr) gilt nur noch mit «BFS Referenz». Mit «BFS tief» ist er höher
    als der Wert des Szenarios (0,044) und hob den Fonds, obwohl die Karte das Gegenteil sagte (Entscheid L-3.6).
  - *Start beim Messwert.* Weniger Zuwanderung schien dem Fonds 2040 zu helfen, weil die eigene Linie beim hohen Messwert von 2025 beginnt. Unter
    den Kennzahlen steht jetzt, was der eigene Wert und was dieser Start allein ergeben.
  - *Kleineres.* Es gibt eine Seite für Adressen, die nicht existieren. Das Wort «null» ist aus der Suche und der Seite «Annahmen»
    verschwunden. Die Seite «Fragen» nennt, was ein Mehrwertsteuer-Punkt und ein Lohnprozent bringen. Das Beispiel «länger leben»
    vergleicht beide Werte im selben Jahr.
  - *Stand der Prüfung.* «Fragen» und «Über» sagten, jede Änderung prüfe ein anderes KI-Modell. Das gilt nur für die wichtigsten.
  - *Kein altes Ergebnis als fertiges.* Wer etwas ändert, während das Modell noch rechnet, sah kurz das Ergebnis der vorigen Einstellung mit dem
    Status «bereit». Jetzt bleibt «rechnet» stehen, auch beim Finanzierungsbedarf, beim Szenario und nach dem Zurücksetzen (Punkt 9).
  - *Punkte im Diagramm genau ziehen, auch mit dem Finger.* Beim ersten Schritt rutschte das Diagramm weg, weil oben Schilder dazukamen, und der Wert
    sprang (Einwanderung: 162'500 auf 187'500, obwohl nach unten gezogen). Auf dem Handy brach das Ziehen nach zwei Schritten ab, weil der
    Browser die Seite schob. Beides ist behoben. Ein Punkt lässt sich auch knapp daneben anfassen, und nach dem Ziehen gehen die Pfeiltasten
    zum Feinstellen.
  - *Töpfe direkt unter dem AHV-Fonds.* Ist das Kapital pro Geburt oder der Solidaritätsfonds eingeschaltet, folgt seine Grafik gleich nach jener des
    AHV-Fonds, darunter die Kennzahlen (Rückmeldung einer Fachperson).
  - *Meine Varianten.* Einstellungen lassen sich unter einem Namen speichern, vergleichen, kopieren und als Link oder Datei weitergeben. Sie liegen nur im
    Browser.
  - *Neue Seite «Vorstellen».* Sie macht aus den gespeicherten Varianten eine Geschichte mit Grafiken, zum Vorführen, Drucken und Teilen.
- **Unsichere Annahmen mit einem zweiten Wert (Entscheid L-3.6).** **Basis, Tief, Hoch und alle Läufe rechnen
  bitgleich.** Zu zwölf Annahmen führt das Modell einen zweiten belegten Wert, zum Beispiel zur Höhe der neuen Renten, zu den Löhnen
  nach 2040, zu Geburten und Zuwanderung oder zum Beginn der Pflege im Alter. Er ist eine Einstellung wie ein Regler
  (`assumption.<kennung>`), lässt sich mit jeder Reform verbinden und steht mit Belegen in `parameters/assumptions.yaml`. Zwei
  Gesamtläufe zeigen alle vorsichtigen und alle günstigen Werte zugleich. Neu im Export: `daten/unsicher.json`. Neue Parameter ohne
  Wirkung im Basisfall: `personal_contribution_share`, `personal_contribution_link_year`, `personal_contribution_growth`,
  `labour_volume_deviation` und `helplessness_onset_shift`. Eine Szenariodatei darf einen amtlichen Pfad neu auch vorübergehend
  ändern, ohne die Fortsetzung danach zu nennen, wenn er am Horizont wieder den amtlichen Wert hat.
- **«Aufgebraucht» heisst überall dasselbe (Entscheid D-2.1).** **Basis, Tief, Hoch und alle Läufe rechnen bitgleich.**
  Bisher hiess der Fonds «leer», sobald er mit dem Darlehen an die Invalidenversicherung (IV) unter null lag. Mit diesem Darlehen kann
  die AHV aber keine Renten zahlen. Jetzt nennt die Seite das Jahr, an dessen Ende der Fonds ohne das Darlehen unter null liegt: im
  Basisfall 2045, mit «BFS tief» 2039 (mit dem Darlehen gezählt 2047 und 2040). Dazu nennt sie das Jahr, nach dem nichts mehr angelegt ist und
  die AHV Geld leihen müsste, im Basisfall Ende 2042. Prozentzahlen und Linien zählen das Darlehen weiter mit, wie das BSV; eine
  Marke in der Grafik zeigt das Jahr. Neu im Export: `fund_used_up_first`, `fund_used_up_last`, `fund_used_up_years` und
  `fund_debt_interest_first`, das erste Jahr mit Schuldzins. Der Rechner sagt darum nicht mehr «nie leer», wo das Modell Schuldzins
  rechnet. Die Regel gilt auch für die Monte-Carlo-Simulation.
- **Kapital pro Geburt: Die Dauer der Anlage ist einstellbar (Entscheid D-5.3, neuer Parameter `birth_capital_payout_shift`).**
  Der Topf kann seine Rente bis 10 Jahre vor oder nach dem Referenzalter zu zahlen beginnen. Die Vorgabe 0 folgt dem
  Referenzalter wie bisher, auch bei 66. **Basis, Tief, Hoch und alle Läufe mit der Vorgabe rechnen bitgleich.** Vor dem
  Referenzalter kommt die Rente zusätzlich, danach ersetzt sie AHV-Rente; beginnt sie später, zahlt die AHV bis dahin die ganze
  Rente. Aus 30’000 Franken werden pro Kind 246’561 (Auszahlung ab 60), 295’113 (ab 65) und 353’226 Franken (ab 70, Preise von
  2025), der AHV-Fonds steht 2130 bei 54,5, 229,8 und 193,6 Prozent. Grafik, Marke, Kennzahlen, die Tabelle «Wer zahlt was?» und
  ein Satz auf der Karte folgen der Einstellung. Neue Tabelle in `docs/hebel-empfindlichkeit.md`.
- **Zwei Töpfe: wer zahlt, wie lange, und die Gutschriften (Entscheide D-5.2 und D-6.4).** **Alle Läufe mit den Vorgaben rechnen
  bitgleich.** (1) Die Einlagen können neu auch Bund und Kantone zahlen, im Verhältnis der Ergänzungsleistungen (Bund 30,5,
  Kantone 69,5 Prozent, Art. 13 ELG): Wert 2 von `birth_capital_financed_by_ahv` und `solidarity_fund_financed_by_ahv`, neue
  Spalten `*_payments_cantons`. Für den AHV-Fonds wirkt das wie «Bund zahlt». Karte und Grafik nennen bei jeder Wahl, wer wie viel
  trägt. (2) Der Solidaritätsfonds zahlt eine einstellbare Zahl von Jahren nach der ersten Einlage aus (Vorgabe 65, also 2095):
  `solidarity_fund_payout_after_years` ersetzt `solidarity_fund_payout_start_year`. Beginnen die Einlagen später, geht die
  Auszahlung mit. Alte Links mit einem Auszahlungsjahr geben weiter dieses Jahr. (3) Die Tabelle «Wer zahlt was?» nennt die
  Erziehungs- und Betreuungsgutschriften: kein eigener Topf, sie stecken in der AHV-Rente.
- **Zweitprüfung der Änderungen vom Dezember 2026** (Stand 22. Dezember) mit einem anderen KI-Modell (Claude Sonnet
  5.6): sieben Schwerpunkte und vier Zusatzstellen mit eigenen Nachrechnungen. **Basis, Tief, Hoch und die Beispiele der
  Seite rechnen wie vorher.** Behoben ist ein Fehler bei zwei Hebeln zusammen: Mit einem Referenzalter unter 65 und mehr
  als 44 Beitragsjahren für die volle Rente war die Kürzung nur etwa halb so gross wie richtig (Entscheid C-3.9).
  Referenzalter 64 und 45 Jahre ab 2030: Fonds 2070 −243,4 statt −268,4 %. Beginnen die 45 Jahre vor 2030, trifft es auch
  die Frauen der Übergangsjahrgänge (Start 2027: Fonds 2070 −56,6 statt −57,0 %). Dazu nachgeführt: der Stand der Prüfung,
  zwei Sätze auf der Seite «Fragen» und eine neue Grenze bei den Ergänzungsleistungen.
- **Ausgewanderte nehmen ihren Rentenanspruch mit (neuer Entscheid C-6.5, Parameter `emigrant_claim_share` 0,38).** **Basis, Tief und
  Hoch rechnen bitgleich.** Ändert eine Einstellung die Ein- oder Auswanderungen, folgen die Renten im Ausland der Bevölkerung mit der
  Wanderung des Szenarios, und die zusätzlich Ausgewanderten bringen ihre Ansprüche nach Jahrgang dazu. Vorher senkte mehr Auswanderung
  die Renten im Ausland. Der Anteil 0,38 der möglichen Beitragsjahre folgt aus amtlichen Zahlen des BFS (`scripts/anspruch_ausgewanderte.py`).
  Fonds 2130 mit 60’000, 120’000 und 180’000 Auswanderungen: 666, 27 und −1422 Prozent der Ausgaben (vorher −85, 27 und 461). Betroffen sind alle
  Läufe mit eigener Wanderung, auch die Komponenten der Szenarien in der Sensitivität und die Monte-Carlo-Simulation. Neue Spalte
  `old_age_pensions_abroad_emigrants` der Jahrestabelle.
- **Reformen beginnen im Rechner 2030 statt 2026 (Entscheid Q-2.13, Punkt 6).** Das ist nur der Vorschlag, das Jahr bleibt frei. Alte Links
  rechnen gleich wie bisher: Eine einzelne Zahl im Link heisst weiter «sofort ab 2026». Die Beispiele «Lohnbeiträge», «Mehrwertsteuer» und
  «Mischindex» beginnen ebenfalls 2030.
- **Monte-Carlo: zwei Reste aus zehn statt fünf Startjahren (Entscheide L-4.2 bis L-4.6).** Der Basisfall, «tief»
  und «hoch» rechnen bitgleich.
  - *Quellen.* Neun ältere Prognosen des BSV: die Tabelle der Botschaft vom 21.12.2005 (Abrechnung 2004) und die Fassungen 2008
    bis 2015 der Finanzperspektiven. Neu: `validation/reference/bsv_finanzperspektiven_fruehere.csv`,
    `scripts/reference_bsv_fruehere_fassungen.py`, `ahv_model.forecast_errors`, `validation/prognosen/stochastik_rest.csv`;
    `stochastik_wirtschaft.csv` fällt weg.
  - *Schätzung.* Es zählt der Fehler, der bleibt, wenn man in die alte Prognose die eingetretenen Löhne, Preise und
    Rentenbeträge einsetzt. Der Rest der Renten sinkt dadurch von 0,0059 auf 0,0039 je Jahr. Neu ist ein Rest der Beiträge
    (0,0093 je Jahr, wächst bis 2037): Dort lagen die früheren Prognosen gut doppelt so weit daneben, und der Fächer kannte
    diesen Fehler nicht.
  - *Prüfung.* Schwelle und Vergleiche sind unverändert. Der Fächer hält alle 21 Vergleiche mit dem Recht von heute, beim Fonds
    neu auch das Band früherer Prognosen in jedem Jahr (2033 0,91 statt 0,98, Grenze 0,975). Unabhängig ist diese Prüfung nicht: Der Rest der
    Beiträge kam erst dazu, nachdem der Fächer ohne ihn zu schmal war, und er ist zum Teil aus denselben Prognosen geschätzt.
  - *Wirkung.* Der 80-Prozent-Fächer des Fonds 2040 ist 227 statt 146 Prozentpunkte breit. 2040 liegt der Fonds in 57 statt 62
    Prozent der Läufe unter der Hälfte einer Jahresausgabe, 2050 in 51 statt 54 Prozent im Minus; in 40 statt 29 Prozent liegt er
    bis 2130 nie unter null (mit dem Darlehen an die IV gezählt).
  - *Ziehung (L-4.4).* Die Läufe kommen in Paaren mit umgekehrten Vorzeichen; der Zufall der Ziehung verschiebt die Mitte des
    Fächers kaum mehr.
- **Beispiel «Weniger Zuwanderung» berichtigt.** Die Linie begann beim Messwert von 2025 (204’261 Einwanderungen), der über dem Pfad des BFS
  (180’000) liegt; bis 2030 kamen darum mehr Menschen als im Referenzszenario, und der Fonds stand 2040 besser da (36,9 statt 35,8 Prozent).
  Das Beispiel beginnt jetzt beim Pfad des BFS: Fonds 2040 22,5 Prozent (mit den Ansprüchen der Ausgewanderten nach C-6.5), Geld aufgebraucht ab 2042. Der Regler selbst ist unverändert (Entscheid Q-2.12).
- **Kontrolle des Rechenkerns.** Ein zweites Rechenblatt, nur nach dem Methodenbericht geschrieben (`tests/rechenblatt.py`), trifft das
  Modell in allen drei Szenarien, in jedem Jahr und bei jedem Hebel auf ein Millionstel und läuft jetzt als Test. **Basis, Tief, Hoch und alle
  Szenariodateien rechnen bitgleich.** Behoben sind vier Fehler bei Hebeln: (1) *Mischindex.* Ein neues Gewicht der Löhne ab 2026, 2027 oder 2028
  senkte die Renten zusätzlich um 0,19 Prozent auf Dauer, weil der Index den Unterschied zur Schätzung der letzten Verordnung nicht mehr nachholte
  (25/75 sofort: Fonds 2070 51,3 statt 57,3 Prozent; ab 2029 unverändert; Entscheid C-4.2). (2) *Tieferes Referenzalter.* Die Weitergabe 0,66 galt
  auch für den Bezug der Rente, die Renten unter 65 Jahren waren gekürzt, und die Senkung wirkte vor ihrem Startjahr (64 für alle ab 2030: Fonds 2070
  −292,9 statt −229,9 Prozent; neuer Entscheid C-1.5). Die mittlere Neurente bleibt dabei höchstens die
  Maximalrente. (3) *Feste Werte auf Gesetzen in Szenariodateien* änderten auch das beobachtete Basisjahr:
  Ein Plafond von 200 Prozent blieb ohne Wirkung, ohne Freibetrag sank der Fonds. Jetzt behält 2025 das Gesetz, wie auf der Webseite (Entscheid
  Q-2.13). (4) *Kapital pro Geburt:* Der Deckel der Entlastung misst die Rente, wie die AHV sie bezahlt (mit dem Kalibrierungsfaktor; Wirkung unter
  0,002 Prozent der Ausgaben). Neu ist ein Regler für die Kürzung beim Vorbezug (`early_withdrawal_reduction_rate`); die Voreinstellung bleibt beim Gesetz, 6,8
  Prozent (Entscheid C-1.4).
- **Früheres Feedback zu Geburten, Mischindex und Unsicherheit nachgeprüft.** Der Basisfall, «tief» und
  «hoch» rechnen bitgleich. Geändert sind:
  - *Obergrenze der Auswanderung (neuer Entscheid A-1.9, Parameter `emigration_rate_limit` 2,5).* Die Auswanderungen sind
    eine feste Zahl; schrumpfte die Bevölkerung durch eine eigene Einstellung, wanderten am Schluss mehr aus, als da waren,
    und der Lauf brach ab. Jetzt wandern je Alter höchstens 2,5-mal so viele Personen aus wie nach den Ziffern des BFS. Die
    Regler der Webseite gehen wieder über den ganzen Bereich: Einwanderungen ab 0 statt ab 77’500, Auswanderungen 2055 bis
    180’000 statt 170’000 und 2130 bis 250’000 statt 225’000. Beide Ränder zugleich rechnen durch. Die Karte sagt, ab wann
    weniger Menschen auswandern als eingestellt. Neu als Grenze des Modells genannt, auch auf der
    Karte: Mehr Auswanderung gibt nicht mehr Renten im Ausland, der Fonds ist dann langfristig zu hoch (behoben mit
    Entscheid C-6.5, siehe oben).
  - *Tempo eintippen (Q-2.14).* Die Umrechnung ging vom amtlichen Wert aus, obwohl die eigene Linie beim Messwert beginnt:
    −0,005 Kinder pro Jahr gaben eine Linie mit −0,001. Jetzt hat die Linie das eingetippte Tempo, auch mit Zwischenwert.
  - *Mischindex (C-4.6).* Gegenrechnung nur aus Zahlen des BSV und der Verordnung 2027, ohne das Modell: 25 statt 50 Prozent
    Löhne ab 2029 sparen im Mittel 2030 bis 2040 0,82 Milliarden Franken pro Jahr (Modell 0,81). Einzelne Jahre schwanken um
    eine Rundungsstufe der Minimalrente; «rund 1,7 Milliarden 2040» war eine Stufe zu viel (ohne Rundung 1,5).
  - *Monte-Carlo (L-4.3, L-4.5, L-4.6).* Der Rest zählte Schwankungen von Lohn, Teuerung und Rendite doppelt; berichtigt
    (0,0059 statt 0,0066 je Jahr) ist der 80-Prozent-Fächer des Fonds 2040 146 statt 158 Prozentpunkte breit, die
    Wahrscheinlichkeiten verschieben sich um höchstens 2 Punkte. Die Prüfschwelle steht vor der Rechnung fest, beide
    Schwellen und jeder verfehlte Vergleich stehen im Entscheid. Neu: Prüfung des Rests an ausgelassenen Startjahren und
    fünf Rechnungen mit anderer Methode (`sensitivity`). Die Webseite nennt Häufigkeiten («in 1 von 10 Läufen») statt
    Median und Perzentil.
  - *Band früherer Prognosen (V-5.1).* Die Webseite sagt jetzt, dass der Fonds ab dem vierten Jahr in 28 von 28 Vergleichen
    höher lag als die Prognose; das Band selbst bleibt gleich.
- **Jeder Regler geprüft (Entscheide Q-2.10 und C-4.5).** Alle Regler der Webseite sind über ihren ganzen Bereich
  gerechnet, dazu Startjahr und Übergang jeder Reform, nahe und ferne Stützpunkte und alle 300 Paare der Karten an ihren
  Rändern. Zwei Fehler sind behoben: (1) Die Reform «Minimalrente» mit Start ab 2028 änderte keine Zahl; jetzt gilt der Betrag
  zum Stand von 2027 und hebt die Renten ab dem Startjahr um denselben Anteil (1500 statt 1280 Franken ab 2030: 1530 statt
  1305 Franken). (2) Der Regler «Rentenindex» mit spätem Startjahr hielt alle Renten bis dorthin fest (240 Punkte ab 2045:
  Fonds 2050 bei 159 statt −4 Prozent). Er und 22 weitere Regler, die nichts oder etwas Falsches zeigten, stehen nicht mehr auf
  der Webseite (`slider.site.offered: false`, je mit Begründung); in Szenariodateien bleiben sie. Neuer Test
  `tests/test_every_slider.py`: Jeder Regler hat eine erwartete Richtung, der Wert des Basisfalls ändert nichts, und kein
  Regler ist ohne Wirkung. Jede Bewegung eines Reglers rechnet rund doppelt so schnell (Tabellen einmal je Szenario, Einstellung
  einmal aufgelöst). Webseite: Sprungmarken und der Link im Feld «Woher?» löschen die eigenen Einstellungen nicht mehr, und ein
  Link nennt die Werte, die der Rechner weglässt.
  **Basis, Tief, Hoch und alle Szenariodateien rechnen bitgleich.**

- **Webseite: schnellerer Rechner, klarere Bedienung (Entscheid G-3.6).** (1) Der Rechner ist auf
  einem Laptop nach rund 9 statt 15 Sekunden bereit: Der Bau übersetzt die Pakete und das Modell vorab (`web/translate_packages.py`) und gibt mit, was er schon gelesen
  und geprüft hat (`ahv_model.web_start`, gültig nur für Dateien mit derselben Prüfsumme); Laufzeit, Pakete und Modell laden
  gleichzeitig. (2) Das Ergebnis jedes fertigen Beispiels steht sofort da. Für jede andere Einstellung steht «…», bis das
  Modell gerechnet hat; vorher standen dort die Zahlen ohne Einstellung, und bei den Töpfen nannte ein Satz den Bund statt der
  AHV. (3) Ein Klick auf ein Beispiel lädt die Seite nicht mehr neu. (4) Rechner: Kennzahlen und Grafik im ersten Bildschirm;
  auf der Karte zuerst der Regler, dann seine Wirkung, dann der Verlauf; Seltenes unter «Genauer einstellen»; auf dem Handy
  sind die Karten offen und die Beispiele ganz lesbar. (5) Die Karten von Rendite, Teuerung und Löhnen zeigen die eigene Linie,
  auch nach 2040 (`calculate` liefert neu `rates`). (6) Alle Grafiken: Vergleichsreihen, Herkunft und Hinweise unter «Mehr zu
  dieser Grafik». (7) Das Verzeichnis der Entscheide ist zugeklappt (Handy: 3’900 statt 48’200 Pixel hoch). (8) Einfachere
  Wörter, Beschriftungen für Vorleseprogramme. Alle Läufe rechnen bitgleich.

- **Beitragsjahre 44 auf 45 richtig ausgelegt (Entscheid C-3.9).** «45 Jahre für die volle Rente» kürzt nicht mehr alle Neurenten: Wer keine
  anderen Lücken hat und mit 18 bis 20 gearbeitet hat, füllt das fehlende Jahr mit einem Jugendjahr (Art. 52b AHVV). Das sind 53 % der Rentensumme (neue Annahme
  `youth_years_fill_share`, hergeleitet aus der Statistik des BSV und den Erwerbsquoten des BFS, `scripts/beitragsjahre.py`); bei 0 gilt die frühere Rechnung als obere
  Grenze. «Beitragsjahre zählen ein Jahr früher» bringt nur noch die Mindestbeiträge der Nichterwerbstätigen (rund 12 Mio. Franken im Jahr), weil Erwerbstätige schon ab 18 zahlen; neu
  `minimum_contribution_non_employed`, der geschätzte Wert `young_income_ratio` ist weg. Verschiebung bei Start 2030 sofort: Fonds 2070 mit 45 Jahren −60,6 statt
  −30,8 %, mit früherer Zählung −85,6 statt −81,7 %. Das Beispiel der Webseite führt die 45 Jahre ab 2030 in Schritten von drei Monaten ein. Der Basisfall bleibt bitgleich.
- **Höherer Plafond der Ehepaare nur für neue Renten (Entscheid C-3.11).** Neuer Schalter `couple_cap_new_pensions_only`, neues Altersprofil
  `couple_cap_age_decline` (3,1 % weniger je Altersjahr), am Bundesrat für 2035 ausgerichtet (37,4 % der Kosten für alle Renten) und für 2030 geprüft (7,7 gegen 8,7 %). Alle Läufe ohne den
  Schalter bleiben bitgleich.
- **Gutschriften: Spanne ausgewiesen (Entscheide C-3.4 und C-3.10).** Mit 50 oder 100 statt 75 Franken ist die Wirkung einer Änderung um ein Drittel kleiner oder grösser.
- **Alle Rückmeldungen auf der Seite nachgespielt.** Neu im Rechner: der Satz «Reicht das?» zur
  eigenen Einstellung, gemessen am Richtwert im Gesetz (Art. 107 Abs. 3 AHVG); eine kurze Erklärung zuoberst auf den Karten
  zu Beitragsjahren, Gutschriften und zum Höchstbetrag für Ehepaare; im Infofeld des Fonds in Prozent steht der Zuwachs der
  Ausgaben in Franken und woher er kommt. Neu auf der Seite «Fragen»: wer was zahlt (AHV, Ergänzungsleistungen, zwei Töpfe)
  und warum die AHV nicht spart, wenn die Ergänzungsleistungen sinken. Keine Zahl des Modells ändert sich.
- **Rendite und Schuldzins getrennt, Wirkungstabelle neu, Finanzierungsbedarf amtlich geprüft (Entscheide
  D-2.4, D-2.5, D-3.2 und L-3.5).** (1) Der Zins auf einem leeren Fonds ist eine eigene Annahme (`fund_debt_real_interest`,
  real 2 Prozent, eigene Karte); er ersetzt den Zuschlag `fund_real_return_spread_when_negative`. Vorher verstellte der Regler
  der Rendite auch den Schuldzins, und eine bessere Rendite senkte den Fonds, sobald er leer war (2,2 statt 2 Prozent: 2100
  −10,6 Punkte, jetzt +2,3). Eine höhere Rendite senkt den Fonds jetzt in keinem Jahr. (2) Die Karte trennt «pro Jahr»,
  «zusammengezählt seit …» und den Stand ohne und mit der Einstellung, in der Grösse und für die Jahre der Grafik; die Zinsen
  des Fonds haben eine eigene Zeile, und die Zeilen gehen auf. Differenzen in Prozentpunkten gibt es nicht mehr. (3) Knöpfe
  «tief» und «hoch» nur, wo sie sich von der Referenz unterscheiden, und kein Hinweis auf eine Spanne, wo es keine gibt.
  (4) Ein Mehrwertsteuer-Punkt und ein Lohnprozent bringen 2040 so viel wie im Bericht des Bundesrates zu AHV 2030
  (Abweichung 0,6 und 0,8 bis 1,1 Prozent), und der Finanzierungsbedarf trifft dessen Variante 3b (Fonds 2040: 97 gegen 96
  Prozent). (5) Neu erklärt: warum die Linie in Stufen fällt, was ein Fonds unter null heisst, was ein Mehrwertsteuer-Punkt
  ist. (6) Auf dem Handy bleibt im Rechner nur noch die Grafik stehen; der ganze Ergebnisblock verdeckte die Karten, sobald
  etwas eingestellt war. Neue Szenariodateien `alternative_schuldzins_minus_1.yaml` und `alternative_schuldzins_plus_1.yaml`.
  **Basis, Tief, Hoch und alle bisherigen Szenariodateien rechnen bitgleich, ausser `alternative_rendite_minus_1` und
  `alternative_rendite_plus_1`** (Fonds 2130: 25,2 statt 109,8 und 29,3 statt −158,1 Prozent), die jetzt nur noch die Rendite
  ändern.

- **Zwei eigene Töpfe: Kapital pro Geburt und Solidaritätsfonds (Entscheide D-5.1 bis D-5.4, D-6.1, D-6.2, D-6.4).**
  Beide Töpfe sind jetzt vom AHV-Fonds getrennt und haben eine eigene Rendite aus drei einzeln einstellbaren Teilen: 5 % nominal,
  1 % Teuerung, 0,3 % Kosten, real 3,66 % (Parameter `*_nominal_return`, `*_inflation`, `*_cost_rate`; `*_return_difference`
  entfällt). Der Solidaritätsfonds zahlt in der Vorgabe dauerhaft so viel, dass sein Wert zu festen Preisen gleich bleibt
  (`solidarity_fund_lasting_payout`); der Weg «alle EL, bis er leer ist» bleibt als Einstellung. Die Einlagen zahlt in der
  Vorgabe die AHV; sie stehen in ihren Ausgaben, und der Bund trägt davon 20,2 % (Art. 103 AHVG, umschaltbar mit
  `*_in_federal_base`). Webseite: unter dem AHV-Fonds je eine Grafik für jeden eingeschalteten Topf (Kapital pro Geburt
  geschichtet nach Geburtsjahren) mit Kennzahlen, die Tabelle «Wer zahlt was?» und Karten, die sagen, dass Bund und Kantone
  die Ergänzungsleistungen zahlen. Neu: `ahv_model.web_pots`, Spalten `solidarity_fund_relief_federal`,
  `solidarity_fund_relief_cantons` und `*_payments_outside_federal_base`. Gegenproben: die Rechnung aus der Fachdiskussion
  (99,6 Mrd. Fr. im Jahr 2095, 3,6 Mrd. pro Jahr), die Rente des Jahrgangs 2030 mit der Lehrbuchformel, die EL gegen die
  Finanzperspektiven des BSV bis 2030. **Der Basisfall, Tief, Hoch und alle Szenariodateien rechnen bitgleich**; es ändern
  sich nur Läufe mit einem der beiden Hebel (Verschiebung im Entscheid D-5.2 und in `docs/hebel-empfindlichkeit.md`).

- **Wirkung eines höheren Referenzalters geprüft, mit dem Bundesrat abgeglichen und geeicht (Entscheid C-1.4).**
  Die Wirkung von Referenzalter 66 auf die AHV ist nachgerechnet: ein Jahrgang weniger im Rentenbestand, jedes Jahr, 2030
  3,47 Mrd. Franken (5,3 % der Ausgaben), danach 4,0 bis 4,6 %; das Defizit des Basisfalls ist 2 bis 6 % der Ausgaben, darum
  kehrt ein Jahr den Verlauf um. Die Wirkung zerfällt ohne Rest in eingesparte Renten, Beiträge, tieferen Bundesbeitrag
  (20,2 % der Ersparnis), Mehrwertsteuer und Zinsen; Handrechnung auf 4 bis 9 % (`scripts/rentenalter66.py`,
  `docs/rentenalter-66.md`). Das Modell rechnet ein höheres Referenzalter jetzt nach Gesetz und Quelle: der Vorbezug bleibt ab
  63 Jahren (Art. 40 AHVG), sein Fenster wird länger (bei 66 drei Jahre, Regler `early_withdrawal_minimum_age_shift`), jede
  Rente vor dem Referenzalter ist ein Leben lang um 6,8 % je Jahr gekürzt (Art. 56bis AHVV, `early_withdrawal_reduction_rate`),
  und die Erwerbsquoten und die Zahl der Renten folgen dem Referenzalter zu zwei Dritteln (Ecoplan für das BSV,
  `reference_age_pass_through`, Voreinstellung 0,66). Eichung an Tabelle 5 der Botschaft zur Renteninitiative (BBl 2022 1711), im
  Zeitplan der Initiative, Ausgaben 2030 und 2032 ohne die 13. Altersrente, die es 2022 nicht gab: Verhältnis Modell zu Bund
  vorher 1,67 und 1,61, jetzt 1,04 und 1,06, ohne dass ein Wert an die Zahlen angepasst ist (die Frauen von AHV 21 trifft das
  Modell mit den Annahmen des BSV von 2019 auf 2 %; das Umlageergebnis des Berichts an die SGK-N 12 bis 18 % darüber, die
  Beiträge 2032 auf das 1,18fache). Neue Quellen `bbl_2022_1711`, `bsv_bericht_renteninitiative_2023`,
  `bundesrat_erlaeuterungen_renteninitiative_2024`; Modul `ahv_model.reference_age_effect`. **Der Basisfall, Tief, Hoch und alle
  Szenariodateien rechnen bitgleich** (geprüft gegen `main`); es ändern sich nur Läufe mit einem höheren Referenzalter, die
  Verschiebung steht im Entscheid (Knopf Fonds 2040 und 2070: 72,3 und 116,7 %; 66 sofort: 111,9 und 178,4 % mit der oberen
  Grenze, 92,2 und 147,8 % mit den Voreinstellungen).

- **Kürzung beim Vorbezug: Rechtsstand 2027 geprüft, Empfindlichkeit ausgewiesen (Entscheid C-1.4).** Die Sätze der
  Verordnung (6,8 % je Jahr, Art. 56bis AHVV) sind in der Fassung von Fedlex vom 1. Januar 2027 unverändert (neue Quelle
  `ahvv_2027`); das Parlament lässt eine Neufestsetzung frühestens auf diesen Tag zu, der Bundesrat verzichtet darauf, sie vor der
  Reform AHV 2030 anzupassen (Erläuternder Bericht, S. 45). Die Voreinstellung bleibt 6,8 %, ohne Zeitpfad. Tiefere Sätze bei kleinen
  Einkommen gelten heute nur für die Frauen der Übergangsgeneration (Art. 40c AHVG); der allgemeine Abschlag von 40 % (Art. 40a Abs. 3
  AHVG) ist nicht umgesetzt und eine mögliche Begleitmassnahme, kein fehlender Teil. Neu ausgewiesen (`docs/rentenalter-66.md`,
  Abschnitt 8): Fonds 2070 beim Knopf mit der Kürzung des Gesetzes 116,7 %, mit dem versicherungstechnisch neutralen Satz (4,0 %, BBl
  2019 6305, Tabelle 4-7) 91,9 %, ohne Kürzung 57,1 %. Die Beiträge der Renteninitiative 2030 und 2032 (1,53 und 1,18 des Bundes) sind
  eine bekannte Grenze: Ein höheres erstes Alter der Verschiebung senkt sie, senkt aber auch die Beiträge der Frauen von AHV 21 von 0,99
  auf 0,84 (Abschnitt 9). Richtiggestellt: Der Bund rechnete in Tabelle 5 mit angepassten Kürzungssätzen (Anmerkung 3); mit 4,0 % trifft das
  Modell sie auf 1 und 2 %. Auf lange Sicht rechnen die 6,8 % darum eher zu günstig für die AHV. Und die 0,66 von Ecoplan messen den Austritt
  aus dem Erwerb; dass der Bezug der Rente im selben Mass folgt, ist eine Annahme des Modells. Neu `run_paths(..., first_shifting_age=...)`. **Alle Läufe ohne höheres Referenzalter und alle Zahlen der
  Voreinstellung bleiben gleich.**

- **«Nur Rentenalter 66, und die ganze Kurve steigt? Reicht das?» (Entscheid C-1.4).** Die Karte «Referenzalter 66» und die Seite
  «Fragen» beantworten es: Der Gewinn pro Jahr (3 bis 5 % der Ausgaben) ist etwa so gross wie die Lücke ohne Reform (2 bis 6 %), der Fonds bleibt
  über null, liegt aber bis 2063 unter einer Jahresausgabe (Art. 107 Abs. 3 AHVG), und Mehrkosten in anderen Kassen fehlen. Die Karte zeigt neu die Spanne der
  Kürzung beim Vorbezug (Fonds 2070: 117, 92 und 57 %).

- **Knopf «Rentenalter 66» stufenweise.** Der Knopf wirkte sofort ab 2026 für alle (2026 fiel der ganze
  Männerjahrgang 1961 aus). Er erhöht das Referenzalter jetzt ab 2030 um 3 Monate pro Jahr (66 ab 2033, wie die
  Renteninitiative und im Schritt von AHV 21) und rechnet mit den Voreinstellungen des Modells; die Karte zeigt die obere
  Grenze «alle gehen später, das Mindestalter des Vorbezugs steigt mit» und, woraus die Ersparnis im Jahr 2040 besteht. Fonds
  2040 und 2070: früher 111,9 und 178,4 %, jetzt 72,3 und 116,7 % (obere Grenze: 87,7 und 146,9 %). Beispiele der Webseite
  können eine Reform mit Startjahr und Übergang enthalten (`web/examples.yaml`).

- **Monte-Carlo-Simulation mit Fächer und Wahrscheinlichkeiten (Entscheide L-4.1 bis L-4.6).** Neun Grössen
  schwanken um den Pfad eines Szenarios: Geburtenziffer, Lebenserwartung, Ein- und Auswanderungen, Reallohn, Teuerung und
  Rendite als AR(1) bzw. Zufallsweg mit eigenem Mittelwert je Lauf, geschätzt aus gemessenen Reihen, dazu ein Rest für die
  früheren Fehler des Modells bei den Ausgaben. 1000 Läufe je amtlichem Szenario mit festem Startwert, gespeichert mit
  Prüfsumme in `validation/prognosen/stochastik.json`; geprüft gegen das Band früherer Prognosen (V-5.1) und an der
  Vergangenheit. Webseite: Schalter «Unsicherheit (Monte-Carlo)» im Rechner und auf «Szenarien», Kennzahlen «Fonds
  leer» und Wahrscheinlichkeiten, je «unter den Annahmen des Modells», und ein Fächer für die eigene Einstellung im
  Browser. Neu: `ahv_model.stochastic`, `ahv_model.web_stochastic`, `scripts/stochastik.py`,
  `scripts/reference_stochastik.py`, Kapitel «Unsicherheit», Abschnitt «Stochastische Projektion». Der Basisfall und
  alle bestehenden Läufe rechnen bitgleich.

- **Höchstbetrag der Renten eines Ehepaars (Entscheid C-3.11).** Der Plafond der beiden Renten eines Ehepaares
  (Art. 35 AHVG, 150 Prozent der Maximalrente) wirkt jetzt als Reformhebel auf die Ausgaben: Regler von 150 bis 200 Prozent, Gesetz
  mit Startjahr und Übergang, Karte «Höchstbetrag der Renten eines Ehepaars» in der Gruppe «Gesetz». Das Modell kennt keine Ehepaare;
  es hebt die Durchschnittsrenten je Geschlecht um h(f) · π · d. Die Form h kommt aus den Kosten des Bundesrates für 160 bis 190
  Prozent (Botschaft des Bundesrates zur Volksinitiative, 2025), der Anteil π der plafonierten Ehepaarrenten aus der AHV-Statistik 2025 mit dem
  Trend 2015 bis 2024, die mittlere Kürzung d ist so gewählt, dass die Aufhebung 2030 wie beim Bundesrat 6,10 Prozent der Ausgaben
  kostet (Gegenprobe: 297 Franken je plafonierte Rente, BSV «rund 300 Franken»). Neu: `ahv_model.benefits.couple_cap`,
  `scripts/plafonierung.py`, `docs/plafonierung.md`, Spalten `couple_cap_lift_men` und `couple_cap_lift_women`. Der Basisfall und
  alle Szenariodateien rechnen bitgleich.

- **Wirkung der Hebel nachvollziehbar.** (1) Der Start der eigenen Linie beim gemessenen Wert ist ein eigener Schalter «Ab dem Messwert
  beginnen» auf der Karte jeder Entwicklung (Entscheid Q-2.12): an, sobald der Stützpunkt am Horizont oder ein naher
  Stützpunkt gesetzt ist, aus bei einem Wert nur für 2130 (dann bleibt der Pfad bis zum Horizont bitgleich der des
  Szenarios), in beide Richtungen umstellbar, in «Ihre Einstellungen» ein eigener Chip. Die Karte sagt unter dem
  Diagramm, wo die Linie beginnt, und markiert den Anfang; der nahe Stützpunkt (Jahr und Wert) steht jetzt immer
  sichtbar unter dem Regler.
  (2) Neu die Wirkung je Einstellung (Entscheid L-3.5): Jede Karte zeigt, was ihre Einstellung allein bewirkt (Ausgaben,
  Einnahmen, Jahresergebnis, Fonds in Prozent für 2030, 2040, 2050, 2070 und 2100), und bei mehreren Einstellungen eine
  Tabelle mit jedem Hebel allein (auch dem Start beim Messwert), dem Zusammenwirken als Rest und der Summe. (3) Neu die Zerlegung des Wachstums der
  Ausgaben in Teuerung, Rentenanpassung über die Teuerung hinaus, mehr Altersrenten, höhere Durchschnittsrente,
  13. Altersrente und Übriges (Entscheid C-4.6), im Infofeld des Fonds in Prozent und unter «Woher?». Die Wirkung des
  Mischindexes ist nachgerechnet: Handrechnung, Eichwert des Bundesrates (Anpassung 2027: 940 Millionen Franken, Modell
  943) und Expertise der KOF stimmen; das Modell ist nicht zu hoch ([docs/hebelwirkung.md](docs/hebelwirkung.md)). Neu:
  `ahv_model.effects`, `ahv_model.expenditure_growth`, `scripts/hebelwirkung.py`, zwei Quellen. Der Basisfall rechnet
  bitgleich.

- **Erziehungs- und Betreuungsgutschriften (Entscheide C-3.4 und C-3.10).** Das Modell weist die Gutschriften jetzt
  als Teil der Neurente aus (0,046 Minimalrenten, rund 3 Prozent; neue Spalten `new_pension_credits_men` und
  `new_pension_credits_women`) und verknüpft sie mit zwei Reglern: der Höhe der Gutschriften (`credit_effect_factor`, Gesetz
  mit Startjahr und Übergang, Karte in der Gruppe «Gesetz») und der Geburtenziffer (`credit_fertility_elasticity`: weniger
  Geburten, Jahrzehnte später weniger Gutschriftsjahre, tiefere Neurenten; erst ab 2042 und gemessen am Pfad des Szenarios).
  Der Entscheid C-3.4 sagte bis Version 1.0, der Bund weise die Wirkung nicht aus; das stimmte nur halb: BSV und Bundesrat nennen
  eine Spanne (50 bis 100 Franken im Monat). Neu: `ahv_model.benefits.credits`, `ResolvedParameters.scenario_paths`,
  `scripts/gutschriften.py`, zwei Szenariodateien (`gutschriften_halbe_hoehe`, `gutschriften_anderthalbfache_hoehe`). Der
  Basisfall und «tief» und «hoch» rechnen bitgleich.

- **Feinschliff nach der Gesamtprüfung.** Der Rechner zeigt kein «null» mehr unter den Knöpfen, der Grafiktitel bricht
  auf dem Handy um, die zweite Kachel wiederholt bei «bis 2040» nicht mehr 2040. Kapital pro Geburt und Solidaritätsfonds nennen
  unter «Ihre Einstellungen», dass sie erst ab 2095 wirken, mit einem Knopf für den ganzen Zeitraum; die Einlagen bei den Geburten
  sind eine eigene Grösse der Grafik. Vier neue Beispiele (45 Beitragsjahre, Mischindex 25 %, Kapital pro Geburt mit
  Solidaritätsfonds, weniger Geburten), je mit eigenem Wirkungsjahr. Neu erklärt: warum der Fonds nach 2095 wieder steigt und wie
  stark der Zins auf der Schuld wirkt (Entscheid D-2.5, Methodenbericht, «Woher?»; `tests/test_fund_course.py`). Neue Spalten
  `birth_capital_payments_2025_prices` und `solidarity_fund_payments_2025_prices`; der Basisfall rechnet bitgleich.

- **Bandbreite früherer Prognosen.** Die Webseite zeigt um die Linie «Referenz» und um die eigene Einstellung einen
  hellen Schatten: wie weit frühere Prognosen (Modell mit dem damaligen Wissen und BSV, Startjahre 2015 bis 2023)
  bei diesem Horizont daneben lagen, bis 2033. Das ist keine Wahrscheinlichkeit
  ([Entscheid V-5.1](docs/entscheidungen/V-5-bandbreite-frueherer-prognosen.md#v-5-1)). Neu: `ahv_model.bandwidth`,
  `scripts/bandbreite.py`, `validation/prognosen/bandbreite.csv`. Der Basisfall rechnet bitgleich.

- **Korrekturen nach der Rückmeldung einer Fachperson.** Der eigene Weg einer Entwicklung beginnt beim
  letzten gemessenen Wert (Geburtenziffer 2025: 1,28 statt 1,40) und lässt sich mit einem nahen Stützpunkt formen
  (Entscheid Q-2.12); das Infofeld nennt zu «Fonds in % der Ausgaben» das Jahr und den Betrag, den 100 % bedeuten, und die
  Grafik «AHV-Fonds in Mrd. Franken» heisst jetzt so; die Karte des Mischindexes zeigt Löhne und Preise gekoppelt; ein
  geändertes Gewicht wirkt frühestens ab 2028 und lässt den Rentenindex nicht springen (Entscheid C-4.2). Zwei Ränder der
  Webseite sind enger (Einwanderungen mindestens 77’500, Auswanderungen 2055 höchstens 170’000). Der Basisfall rechnet
  bitgleich.
- **Reformhebel «Beitragsjahre für eine volle Rente» (Entscheid C-3.9).** Zwei Regler mit Startjahr und Übergang: die Zahl der
  Beitragsjahre für eine volle Rente (44 oder mehr, kürzt die Neurenten) und der um Jahre frühere Beginn der
  Beitragspflicht (mehr Beiträge der Jüngsten). Neue Parameter `full_pension_contribution_years`,
  `contribution_years_earlier`, `contribution_count_first_age` und die Annahme `young_income_ratio`. Der Basisfall
  rechnet bitgleich.

- **Reformhebel «Kapital pro Geburt» und «Solidaritätsfonds für EL», Modellteil Ergänzungsleistungen zur AHV.** Zwei
  Hebel, im Basisfall aus (Basis, Tief und Hoch rechnen bitgleich): ein Kapital pro Geburt, das ab dem Referenzalter
  eine lebenslange Rente zahlt und AHV-Rente ersetzt ([Entscheide D-5.1 bis D-5.4](docs/entscheidungen/D-5-kapital-pro-geburt.md)),
  und ein Fonds, der ab 2095 Ergänzungsleistungen zahlt. Neu eine eigene Linie «EL zur AHV (Bund und Kantone)» mit
  den Zahlen des BSV, ohne Einfluss auf den AHV-Fonds
  ([Entscheide D-6.1 bis D-6.4](docs/entscheidungen/D-6-ergaenzungsleistungen-und-solidaritaetsfonds.md)). Zwei Karten in
  der Gruppe «Gesetz» und fünf neue Grössen für die Grafik der Webseite; Empfindlichkeit in
  [docs/hebel-empfindlichkeit.md](docs/hebel-empfindlichkeit.md).

- **Webseite für Laien.** Der Rechner zeigt Grafik, Kennzahlen und die eigenen Einstellungen fest (links, auf dem Handy
  oben) und lädt beim Öffnen im Hintergrund. Annahmen-Karten ersetzen die nackten Regler, mit kleinem Diagramm,
  Schnellwahl, Stützpunkten, Tempo und Einordnung; die wichtigsten Stellschrauben stehen zuoberst. Neu: die Seite
  «Womit das Modell rechnet» (alle Annahmen, das Gesetz, Abgeleitetes, Vergleich mit dem BSV; als PDF und CSV), die
  Seite «Änderungen», Begriffe beim Darüberfahren und zugeklappte Abschnitte. Der Export kennt das Tempo einer
  Entwicklung (`web_export.pace_support`) und das Annahmenblatt (`web_sheet`). Der Basisfall rechnet bitgleich.

- **Kein Regler der Webseite bricht den Lauf ab.** Jeder Regler der Webseite gibt in seinem ganzen Bereich ein
  mögliches Ergebnis, allein, mit beiden Stützpunkten seiner Entwicklung und in den Paaren Lebenserwartung ×
  Referenzalter und Lebenserwartung × Einwanderung ([Entscheid Q-2.10](docs/entscheidungen/Q-2-parameter.md#q-2-10)).
  Nicht abgedeckt: Einwanderungen am unteren und Auswanderungen am oberen Rand zugleich; dann bleibt die letzte
  gültige Grafik stehen. Ein neuer Test rechnet über
  `web_export.calculate` jeden Regler bei 0, 25, 50, 75 und 100 Prozent seines Bereichs, die Stützpunkte jeder
  Entwicklung an beiden Rändern in allen drei Szenarien und die Paare Lebenserwartung × Referenzalter und
  Lebenserwartung × Einwanderung (`tests/test_web_sliders.py`).
- **Stützpunkte statt fester Werte bei Entwicklungen.** Die Regler der Lebenserwartung, der Geburtenziffer, der Ein-
  und Auswanderung, der Löhne, Preise und Rendite setzen auf der Webseite einen Stützpunkt am amtlichen Horizont (2055
  oder 2040) oder im Jahr 2130; der Weg dahin ist gleitend, ohne Sprung und ohne Knick, und ohne zweiten Stützpunkt
  bleibt die Abweichung ([Entscheid Q-2.12](docs/entscheidungen/Q-2-parameter.md#q-2-12)). Vorher setzten sie einen
  festen Wert ab 2026. Szenariodateien kennen die Form `support: {Jahr: Wert}`.
- **Lebenserwartung mit Stützpunkten 2055 und 2130.** Die Sterblichkeit trifft die eingestellte Lebenserwartung in jedem
  Jahr bis 2130 ([Entscheid A-3.9](docs/entscheidungen/A-3-nach-dem-amtlichen-horizont.md#a-3-9)). Die Regler
  «Verschiebung der Lebenserwartung nach 2055» bietet die Webseite nicht mehr an; sie bleiben für Szenariodateien
  ([Entscheid A-3.4](docs/entscheidungen/A-3-nach-dem-amtlichen-horizont.md#a-3-4)).
- **Reformen mit Startjahr und Übergang.** Die Regler der Gesetze haben ein Startjahr und einen Übergang, etwa
  «Referenzalter 67, ab 2030, +3 Monate pro Jahr»; ohne Angabe gilt der Wert sofort ab 2026 wie vorher
  ([Entscheid Q-2.13](docs/entscheidungen/Q-2-parameter.md#q-2-13)). Szenariodateien kennen die Form
  `reform: {value, start, per_year}`.
- **Engere Bereiche auf der Webseite** (Feld `slider.site`): Einwanderungen ab 75’000 pro Jahr, Auswanderungen bis
  175’000 (2055) und 225’000 (2130), Lebenserwartung 2055 ab 80,80 (Männer) und 84,95 Jahren (Frauen). Szenariodateien
  behalten den ganzen Bereich.
- **Bricht ein Lauf trotzdem ab**, bleiben auf der Webseite die letzte gültige Grafik und die letzten gültigen Werte
  stehen; ein Satz in einfachen Worten sagt warum, die Meldung des Modells ist aufklappbar
  ([Entscheid Q-2.11](docs/entscheidungen/Q-2-parameter.md#q-2-11)).
- **Szenariodatei aus den Einstellungen.** «Als Szenariodatei speichern» schreibt die Einstellungen der Webseite als
  Datei mit `website_settings: true`; `uv run ahv run --scenario <Datei>` rechnet dieselben Zahlen bitgleich nach
  (`web_export.scenario_file`).
- **Export für Annahmen-Karten:** je Entwicklung mit Stützpunkten die gemessene Reihe 1981–2025 mit Quelle und Zelle,
  der Trend der Vergangenheit als Ausgleichsgerade 1996–2025 und das Tempo zwischen den Stützpunkten
  (`web_export.cards`, `card_runs`; [Entscheid Q-2.14](docs/entscheidungen/Q-2-parameter.md#q-2-14)). Das Ergebnis
  von `calculate` enthält dazu `cards` statt `notes`.

- **Webseite: woher jede Zahl stammt.** Die Linien des Modells heissen «Rechnung OpenAHV, Szenario «BFS Referenz»»
  (am Linienende «OpenAHV: BFS Referenz») statt nur «BFS Referenz»; der Name des Szenarios bleibt nach
  [Entscheid L-1.1](docs/entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-1). BFS und BSV liefern nur Annahmen und
  haben diese Linien nicht veröffentlicht; ein Lesesatz unter jedem Grafiktitel sagt das. Ein farbiges Band über jeder
  Grafik zeigt je Jahr, woher die Annahmen stammen (beobachtet, Bevölkerung und Wirtschaft direkt von BFS und BSV,
  Bevölkerung vom BFS mit eigenen Annahmen zur Wirtschaft, nur eigene Annahmen); Legende, Zeiger und «Woher?» nennen
  dieselben Herkünfte. Die Jahre kommen
  aus den Horizonten der Parameterdatei ([Entscheid L-1.5](docs/entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-5),
  [Entscheid Q-2.6](docs/entscheidungen/Q-2-parameter.md#q-2-6)).
- **Infobox «Womit das Modell weiterrechnet»** unter jeder Grafik mit Jahren nach 2040: die Annahmen nach den
  Horizonten mit Wert je Szenario, Entscheid, «Woher?» und Link zum Regler; Auswahl in `web/weiterrechnen.yaml`, alle
  Werte aus `parameters/base.yaml`. Der Rechner öffnet mit `#regler=…` den genannten Regler.
- **Kasten «Woher die Zahlen stammen»** mit den vier Herkünften auf Start, Selbst rechnen, Szenarien, Annahmen und
  Grenzen; das Band oben auf jeder Seite verweist darauf. Texte der Seiten im selben Wortlaut vereinheitlicht.
- **Neuer Entscheid G-3.7 «Eigener Rechenweg statt Code des BSV».** Er beantwortet, warum OpenAHV mit einem eigenen
  Rechenweg rechnet, statt den veröffentlichten Code des Basismodells der AHV-Ausgaben zu übernehmen: was der Code
  abdeckt und was nicht, unter welchen Bedingungen er steht, was OpenAHV vom BSV übernommen hat und wo es bewusst
  anders rechnet, mit einer genauen Beschreibung der Kreuzvalidierung des BSV (Skript und Zeile) und ihrer Würdigung
  ([Entscheid G-3.7](docs/entscheidungen/G-3-technik-und-aufbau.md#g-3-7)). Kurze Verweise darauf in C-3.1, V-1.3, im
  Register (Q13), in den Kapiteln «Datenquellen» und «Unklarheiten und Streitpunkte», auf der Entstehungsseite
  «Leistungen» und als kurze Antwort auf der Seite «Über OpenAHV» der Webseite. Die Seite «Qualitätssicherung» nennt die
  neuen Zahlen von `uv run ahv check` (203 Quellen, 179 Entscheide). Kein Code geändert; es ist eine Begründung, keine
  Änderung der Mechanik.
- **Laufende Aktualisierung.** Jede Quelle in `data/sources.yaml` kann einen Kalender tragen: Rhythmus und nächsten
  erwarteten Termin, je mit Beleg aus der Ankündigung des Amts; ohne Beleg gilt «jährlich, Termin offen»
  ([Entscheid Q-1.10](docs/entscheidungen/Q-1-quellen.md#q-1-10)). `uv run ahv calendar` zeigt ihn, `--due` die fälligen
  Quellen, und `uv run ahv check` prüft das Schema. Ein geplanter Workflow, der «Quellen-Wächter», prüft monatlich
  und von Hand startbar mit `ahv update-data` ohne `--apply`, ob sich Quellen geändert haben, und öffnet dann das Issue
  «Neue Daten: …» oder ergänzt das offene; er ändert nie eine Datei und nie ein Ergebnis, und sein Token darf nur lesen und
  Issues schreiben ([Entscheid Q-1.11](docs/entscheidungen/Q-1-quellen.md#q-1-11)). Die Anleitung
  [`docs/aktualisieren.md`](docs/aktualisieren.md) beschreibt den Jahreslauf Schritt für Schritt, auch als Bauauftrag, und
  nennt die Entscheide, die bei einem neuen Jahrgang der BFS-Szenarien neu zu prüfen sind
  ([Entscheid Q-1.12](docs/entscheidungen/Q-1-quellen.md#q-1-12)).
- **Archiv der Prognosen.** Jede neue Neben- oder Hauptversion legt die Prognose ihres Basisfalls unter `validation/prognosen/` ab
  (`scripts/prognosen.py`, Funktionen in `ahv_model.forecast_archive`); mit jedem neuen Ist-Jahr stellt die Tabelle
  `treffsicherheit.csv` die alten Prognosen den beobachteten Werten gegenüber. Angepasst wird nichts
  ([Entscheid V-1.6](docs/entscheidungen/V-1-grundsaetze.md#v-1-6)). Neue Entscheide: Q-1.10, Q-1.11, Q-1.12, V-1.6; die
  Seite «Qualitätssicherung» nennt 187 Entscheide.

### Daten

- **Neue Quellen der Schlussprüfung**: 18 Einträge, darunter die Geburten nach Alter des Vaters und die Vollzeitstellen
  nach Geschlecht (BFS), die Finanzperspektiven der IV, der Bericht zum flexiblen Rentenbezug und die Reihe zu Geschäft 24.078 (BSV), die
  Botschaft zu den Hinterlassenenrenten (BBl 2024 2768) und der Bericht des Bundesrates zur Arbeit nach dem Referenzalter. Neue
  Tabellen zu Geburten nach Alter der Eltern und zu Bevölkerung und Renten am Ende des Vorjahres. `data/sources.yaml` führt jetzt mit
  den Quellen zu den unsicheren Annahmen 298 Quellen, 248 davon mit Originaldatei und Prüfsumme.
- **Neue Quellen zu den zwei Töpfen**: `pictet_2026_langfristige_performance`,
  `oak_bv_2019_vermoegensverwaltungskosten` und `bsv_el_finanzperspektiven_2026`, je mit Prüfsumme, die Originale nur lokal.
- **Neue Quellen zu den Gutschriften**: `bsv_sgkn_zivilstand_2025`, `br_botschaft_ehepaarinitiative_2025`,
  `bsv_sgkn_rentenzuschlag_2021`, `parlament_anfrage_05_1143`, `bsv_ahv2030_erlaeuternder_bericht_2026`,
  `ekf_stellungnahme_ahv2030_2026` und `bfs_familien_schweiz_2021`, je mit Prüfsumme, die Originale nur lokal. Drei neue
  Parameter (`credit_effect_new_pension`, `credit_effect_factor`, `credit_fertility_elasticity`).
- **Neue Quelle** `bsv_hintergrund_interne_modelle_2024`: Hintergrunddokument des BSV «Interne Modelle zur Projektion
  der Ausgaben der AHV» vom 16.9.2024, nur im Text zitiert, ohne Kopie im Repo. Parameterwerte unverändert.
- Neue Referenzdatei `validation/reference/bfs_annahmen_1981_2025.csv` (Lebenserwartung bei Geburt, Geburtenziffer,
  Ein- und Auswanderungen 1981–2025), geschrieben von `scripts/reference_bfs_annahmen.py` aus den Originaldateien des
  BFS im Repo.
- `data/sources.yaml`: die Entscheide Q-2.10, Q-2.12 und Q-2.13 als Quellen der Einstellungen der Webseite.
- Entscheid Q-2.9: Szenariodateien mit Einstellungen der Webseite nennen kein `set_by`.
- **Kalender der Quellen** für die Finanzperspektiven des BSV 2026 (jährlich, nächste Ausgabe Juli 2027), die
  Bevölkerungsszenarien 2025–2055 des BFS (alle fünf Jahre, ohne genannten Termin) und die Rentenanpassung 2027 samt
  Rententabellen (alle zwei Jahre, nächste Anpassung in der Regel auf den 1.1.2029), je mit Beleg; alle anderen
  Quellen stehen auf «jährlich, Termin offen». Keine Datei und kein Parameterwert geändert.

### Resultate

Basisfall, «tief» und «hoch» ändert nur die Schlussprüfung (Abschnitt oben). Alle übrigen Einträge rechnen ohne Stützpunkt oder
Reform bitgleich (`scripts/vergleich_mit_main.py`). Dort rechnen nur Einstellungen der Webseite anders: Ein Regler einer Entwicklung gibt
jetzt einen gleitenden Weg statt eines festen Werts ab 2026; das Beispiel «weniger Zuwanderung» zeigt darum andere
Zahlen. Das Beispiel «weniger Geburten» ist durch «länger leben» ersetzt (Lebenserwartung 2055 wie im Szenario «hoch»):
Mit dem gleitenden Weg wirkt eine tiefere Geburtenziffer bis 2040 kaum, und die Karte zeigte keine Änderung. Der
Entscheid G-3.7 ändert nur Texte des Entscheidkatalogs, des Methodenberichts und der Webseite. Die Seite «Qualitätssicherung»
nennt die Zahlen von `uv run ahv check` am neuen Stand (298 Quellen, 222 Entscheide, 15 Referenzdateien).

Gutschriften: Basisfall, «tief» und «hoch» rechnen bitgleich (`scripts/vergleich_mit_main.py`). Es ändern sich nur die vier
Szenariodateien mit anderer Geburtenziffer (`geburtenrate_*`): Die Neurente liegt dort ab 2042 um bis zu 0,2 Prozent tiefer,
die Ausgaben 2130 um bis zu 0,18 Prozent (Entscheid C-3.10).

Neu liegt die Prognose von Version 1.0 als `validation/prognosen/v1.0.csv` im Archiv (zum Beispiel Fonds
2040: 30’946 Mio. Franken); die Tabelle der Treffsicherheit ist leer, bis ein Ist-Jahr nach 2025 vorliegt.

## [1.0] – 2026-12-13

Datenstand: Daten BSV 07/2026 (Finanzperspektiven vom 2.7.2026), BFS-Szenarien 2025–2055 (15.4.2025), Bevölkerung
und Betriebsrechnung bis 2025, Quellen abgerufen im Dezember 2026. Die Module A (Demografie), B (Erwerb
und Beiträge), C (Leistungen) und D (Finanzierung und Fonds) rechnen damit. Der Abgleich mit dem BSV ist nicht
erfüllt; das Modell ist mit ausgewiesener Abweichung abgenommen, und Werte nach 2040 tragen den Hinweis darauf
([Entscheid D-4.6](docs/entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-6),
[Entscheid D-4.7](docs/entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-7)).

Bisher nur von KI geprüft; eine Prüfung durch Fachleute steht aus
([Qualitätssicherung](docs/qualitaetssicherung.md)).

### Mechanik

- **Rechenkern.** `run()` in `src/ahv_model/model.py` ist der einzige Rechenkern; ein ganzer Lauf dauert unter 0,1
  Sekunden ([Entscheid G-3.1](docs/entscheidungen/G-3-technik-und-aufbau.md#g-3-1),
  [Entscheid G-3.4](docs/entscheidungen/G-3-technik-und-aufbau.md#g-3-4)). Jeder Lauf gibt alle Zwischengrössen aus, damit
  sich ein Stichjahr ohne Code nachrechnen lässt
  ([Entscheid G-3.5](docs/entscheidungen/G-3-technik-und-aufbau.md#g-3-5)).
- **Module A bis D.** A Demografie (Bevölkerung nach Jahr, Geschlecht und Alter mit Geburten, Todesfällen und
  Wanderung), B Erwerb und Beiträge, C Leistungen (Renten, 13. Altersrente, Rentenzuschlag, Rentenindex), D Finanzierung
  und Fonds (Einnahmen, Anlageergebnis, Kennzahlen). Die Formeln stehen als Gleichungen im Methodenbericht; wo eine
  Gleichung fehlt, nennt es die Seite [Grenzen und offene Punkte](docs/grenzen-und-offene-punkte.md).
- **Langfrist bis 2130.** Nach den amtlichen Horizonten (BSV 2040, BFS 2055) rechnet das Modell mit markierten,
  begründeten Annahmen weiter ([Entscheid L-1.5](docs/entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-5)).
- **Szenarien.** Tief, Basis und Hoch nach den drei Bevölkerungsszenarien des BFS
  ([Entscheid L-1.1](docs/entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-1)), dazu zusätzliche Parametersätze unter
  `parameters/scenarios/` (etwa andere Geburtenziffer, Lebenserwartung, Mehrwertsteuer oder Rendite) und Regler mit
  festem Bereich je Parameter ([Entscheid Q-2.10](docs/entscheidungen/Q-2-parameter.md#q-2-10)).
- **Sensitivität.** Bandbreiten je Annahme in `parameters/sensitivity.yaml`, die grössten Hebel und die Zerlegung des
  Umlageergebnisses ([Entscheid L-3.1](docs/entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-1),
  [Entscheid L-3.2](docs/entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-2),
  [Entscheid L-3.3](docs/entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-3)).
- **Abgleich mit BFS und BSV.** Prüfschwellen vorab festgelegt in `validation/tolerances.yaml`
  ([Entscheid A-4.1](docs/entscheidungen/A-4-abgleich-mit-dem-bfs.md#a-4-1),
  [Entscheid D-4.1](docs/entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-1)), mit Überleitung je Jahr und BSV-Nachbau
  ([Entscheid D-4.4](docs/entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-4),
  [Entscheid D-4.5](docs/entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-5)).
- **Rückrechnung 2015 bis 2025** mit Ist-Eingaben, auch als rollierende Rückrechnung
  ([Entscheid V-2.1](docs/entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-1),
  [Entscheid V-2.5](docs/entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-5)).
- **Prüfung an der Vergangenheit** (`uv run ahv vergangenheit`): Prognosen mit dem Wissen von damals neben dem BSV, mit
  einem Plan, der vor dem ersten Lauf festgelegt ist
  ([Entscheid V-3.1](docs/entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-1),
  [Entscheid V-3.12](docs/entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12)).
- **Entscheidkatalog.** `docs/entscheidungen/` enthält 178 Entscheide, ein Entscheid pro Frage, geordnet nach
  Modellteil und Überthema, mit festem Kürzel und Anker. `uv run ahv check` prüft, dass jedes Kürzel in Quellen,
  Parametern, Szenariodateien und Toleranzen im Katalog steht
  ([Entscheid G-4.7](docs/entscheidungen/G-4-pruefung-und-freigabe.md#g-4-7)).
- **Bericht und Folien.** Der Methodenbericht (Quarto) rechnet seine Tabellen und Zahlen aus dem Modell
  (`uv run ahv build-docs`, [Entscheid G-4.6](docs/entscheidungen/G-4-pruefung-und-freigabe.md#g-4-6)); `uv run ahv slides`
  macht Folien (PowerPoint) mit den Grafiken eines Szenarios.
- **Befehle:** `ahv run`, `ahv check`, `ahv update-data`, `ahv build-docs`, `ahv slides`, `ahv pdf`, `ahv vergangenheit`
  und `ahv compare`.
- **Webseite** (`web/`): Kernzahlen und Grafiken der Szenarien, zu jeder Zahl Quelle und Entscheid, ein frei
  wählbarer Zeitraum mit Vergleichsreihen, ein Rechner mit den Reglern des Modells, der im Browser mit dem
  unveränderten Rechenkern rechnet, und der Entscheidkatalog als Seiten; Export in `src/ahv_model/web_export.py`
  ([Entscheid G-3.6](docs/entscheidungen/G-3-technik-und-aufbau.md#g-3-6)).
- **Nicht enthalten:** Reformmodule. Das Kapitel [Reformmodule](docs/methodenbericht/e-reformen.qmd) beschreibt die
  Schnittstelle, an die sie sich anschliessen lassen
  ([Grenzen und offene Punkte](docs/grenzen-und-offene-punkte.md)).

### Daten

- **Quellen.** `data/sources.yaml` führt 202 Quellen mit Herausgeber, Adresse, Abrufdatum und Nutzungsbedingungen; 170
  davon haben eine Originaldatei mit SHA-256-Prüfsumme. Startwerte stammen nur aus amtlichen Quellen; Zahlen aus dem
  Ausland und der Forschung dienen nur zum Vergleich
  ([Entscheid Q-1.1](docs/entscheidungen/Q-1-quellen.md#q-1-1),
  [Entscheid Q-1.8](docs/entscheidungen/Q-1-quellen.md#q-1-8),
  [Entscheid Q-1.5](docs/entscheidungen/Q-1-quellen.md#q-1-5)).
- **Parameter.** 147 Parameter in `parameters/base.yaml`, jeder mit Quelle und Fundstelle oder mit einem Entscheid, wer
  die Annahme festgelegt hat ([Entscheid Q-1.7](docs/entscheidungen/Q-1-quellen.md#q-1-7),
  [Entscheid Q-2.9](docs/entscheidungen/Q-2-parameter.md#q-2-9)); dazu 14 Tabellen mit 19’643 Werten.
- **Referenzwerte.** 11 Dateien mit 3’668 Werten unter `validation/reference/` (BSV, BFS, Betriebsrechnungen der AHV,
  Minimalrente, Landesindex der Konsumentenpreise) und 10 Toleranzen
  ([Entscheid Q-3.1](docs/entscheidungen/Q-3-referenzwerte.md#q-3-1)).
- **Datenstand:** siehe oben. Neue Daten kommen jedes Jahr
  ([Entscheid Q-1.9](docs/entscheidungen/Q-1-quellen.md#q-1-9)).

### Resultate

Kernzahlen der drei Szenarien, nominal in Millionen Franken, aus `uv run ahv run` und
[`docs/entscheidungen/kernzahlen.md`](docs/entscheidungen/kernzahlen.md). Das Modell rechnet die geltende Ordnung ohne
Reformen; die Werte nach 2040 tragen den Hinweis, dass der Abgleich mit dem BSV nicht erfüllt ist
([Entscheid D-4.7](docs/entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-7)).

| Grösse | Szenario | 2030 | 2040 | 2070 | 2100 | 2130 |
|---|---|---:|---:|---:|---:|---:|
| Fonds | Tief | 55’590 | −609 | −647’811 | −2’605’884 | −7’179’403 |
| Fonds | Basis | 58’805 | 30’946 | −141’149 | −430’411 | 132’249 |
| Fonds | Hoch | 61’914 | 61’791 | 400’678 | 2’233’792 | 10’450’022 |
| Umlageergebnis | Tief | −3’036 | −7’180 | −18’344 | −19’195 | −10’660 |
| Umlageergebnis | Basis | −2’043 | −3’451 | −3’636 | 9’526 | 55’472 |
| Umlageergebnis | Hoch | −1’073 | 195 | 14’412 | 56’853 | 194’057 |

- **Basisfall:** Der Fonds sinkt von 60’359 Mio. Franken (2025) auf 30’946 (2040), das sind 35,8 Prozent einer
  Jahresausgabe; 2070 liegt er bei −86,4 und 2100 bei −150,6 Prozent einer Jahresausgabe und steigt bis 2130 auf 27,2
  Prozent. Das Umlageergebnis ist in den Stichjahren 2030 bis 2070 negativ (zwischen −2’043 und −4’553 Mio. Franken) und 2100
  positiv (+9’526). Die Minimalrente
  steigt von 1’260 Franken im Monat (2025) auf 1’495 (2040) und 5’165 (2130), in allen Szenarien gleich.
- **Abgleich mit dem BFS: erfüllt.** Alle Schwellen halten in allen drei Szenarien bis 2055
  ([Entscheid A-4.1](docs/entscheidungen/A-4-abgleich-mit-dem-bfs.md#a-4-1)).
- **Abgleich mit dem BSV: nicht erfüllt.** Die Ausgaben liegen in 15, die Einnahmen ohne Kapitalertrag in 14 von 15
  Jahren innerhalb ±1 Prozent; der Fonds hält seine Schwelle von ±5 Prozent einer Jahresausgabe in 6 von 15 Jahren und
  liegt 2040 +14,3 Prozent einer Jahresausgabe über dem BSV. Das Modell ist mit offen ausgewiesener Abweichung abgenommen,
  die Schwellen bleiben unverändert
  ([Entscheid D-4.1](docs/entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-1),
  [Entscheid D-4.6](docs/entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-6)). Jede Auswertung mit Werten nach 2040 trägt
  darum den Hinweis darauf
  ([Entscheid D-4.7](docs/entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-7)).
- **Rückrechnung 2016 bis 2025:** Die Ausgaben liegen in 10 von 10 Jahren innerhalb ±1 Prozent, die Einnahmen ohne
  Kapitalertrag in 6 von 10 ([Entscheid V-2.3](docs/entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-3)).
- **Prüfung an der Vergangenheit:** b2 und c2 erfüllt, b1 und b3 verfehlt
  ([Entscheid V-3.12](docs/entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12); Zahlen in der
  [Qualitätssicherung](docs/qualitaetssicherung.md#qs-vergangenheit)).

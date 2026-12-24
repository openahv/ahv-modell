---
title: Daten und seit wann es sie gibt
description: Jede amtliche Statistik, die das Modell OpenAHV braucht, mit Herausgeber, Originallink und dem ersten Jahr, ab dem sie vorliegt.
script: seite
begriffe: ja
---

# Daten und seit wann es sie gibt

<p class="vorspann">Das Modell übernimmt amtliche Zahlen direkt, so weit die Ämter sie veröffentlichen: die Annahmen des BSV bis [[h inflation]], die Szenarien des BFS bis [[h total_fertility_rate]]. Danach rechnet es mit eigenen Annahmen des Projekts weiter (<a href="index.html#herkunft">Woher die Zahlen stammen</a>). Hier steht jede Statistik, die es braucht, mit dem Link zum Original und dem ersten Jahr, ab dem es sie gibt. Daraus folgt, wie weit zurück sich das Modell an der Vergangenheit prüfen lässt.</p>

**Kurz:** Die Prüfung an der Vergangenheit beginnt 2015; das ist eine Wahl, keine Grenze ([[d V-1.5]]). Die Rückrechnung mit den beobachteten Zahlen ginge mit dem heutigen Rechenweg ab dem Basisjahr 2011, mit kleinen Ergänzungen ab 2005. Weiter zurück als 2003 geht es nicht, weil die Altersrenten nach Alter erst ab Dezember 2001 lückenlos vorliegen und bis Ende 2000 noch Ehepaarrenten liefen. Die Prognose mit dem Wissen von damals geht ab 2014: Ältere Bevölkerungsszenarien des BFS gibt es nicht nach einzelnen Altersjahren.

«Datei ab» heisst: maschinenlesbar (Excel, CSV, Datenwürfel). «PDF ab» heisst: nur gedruckt oder als PDF, zum Abtippen. «Auch am Ende des Vorjahres» steht dort, wo das Modell einen Jahresbetrag aus zwei Jahresenden rechnet ([[d C-5.8]]). Die ausführliche Tabelle mit Fundstellen und Brüchen steht im Repo unter <a href="[[u repo_url]]/blob/main/validation/reference/eingaben-pruefung-vergangenheit.md" rel="noopener">validation/reference</a>; jede Quelle mit Stand, Prüfsumme und Nutzungsbedingungen steht im [Quellenverzeichnis](annahmen.html#quellen). Ausländische Quellen (UNO, Eurostat, Rentenbehörden anderer Länder) dienen nur zum Vergleich und für die Bandbreiten der Regler; sie fehlen hier.

<details class="reglergruppe">
<summary>Finanzen der AHV: Startwerte und Vergleich</summary>

| Was das Modell braucht | Statistik (Herausgeber) | Datei ab | Original |
|---|---|---|---|
| Ausgaben, Renten, Einnahmen, Kapital | Finanzen der AHV im Detail, Tabelle AHV 2.2 (BSV) | 1948; Mehrwertsteuer ab 1999, Spielbankenabgabe ab 2000 | <a href="https://www.bsv.admin.ch/de/svs" rel="noopener">BSV</a> |
| Betriebsrechnung in Kurzform | Finanzen der AHV, T 13.04.01.01 (BFS) | 1948 | <a href="https://www.bfs.admin.ch/asset/de/36530134" rel="noopener">BFS</a> |
| Schuld der IV bei der AHV | Finanzen der IV im Detail, Tabelle IV 2.2 (BSV) | 1960 | <a href="https://www.bsv.admin.ch/de/svs" rel="noopener">BSV</a> |
| Jahresrechnung des Fonds (Kapital, Schuld der IV, neue Rechnungslegung) | Geschäftsbericht von compenswiss | Geschäftsbericht 2025 | <a href="https://www.compenswiss.ch/de/informationen/geschaeftsberichte" rel="noopener">compenswiss</a> |
| AHV-pflichtiges Einkommen | Gesamtwirtschaftliche Rahmendaten, Tabelle VW 3 (BSV) | jährlich ab 1960 | <a href="https://www.bsv.admin.ch/de/svs" rel="noopener">BSV</a> |

</details>

<details class="reglergruppe">
<summary>Renten und Hilflosenentschädigung (AHV-Statistik)</summary>

| Was das Modell braucht | Statistik (Herausgeber) | Datei ab | Original |
|---|---|---|---|
| Renten nach Rentenart, Wohnsitz und Geschlecht | Renten nach Rentenart und Wohnsitzstaat (BSV) | 1948 (1970–1974 fehlen; bis 2000 Stichmonat März oder Januar) | <a href="https://www.bsv.admin.ch/de/statistik-ahv" rel="noopener">BSV</a> |
| dasselbe nach Staatsangehörigkeit, auch am Ende des Vorjahres | Würfel px-x-1305000000_101 (BFS, Daten des BSV) | 2001 | <a href="https://statistik.admin.ch/de/asset/36569357" rel="noopener">BFS</a> |
| Altersrenten in der Schweiz nach Alter (ab 65) | Würfel px-x-1305000000_103 (BFS, Daten des BSV) | Dezember 2001; einzelne Jahre ab 1994 nur als PDF | <a href="https://statistik.admin.ch/de/asset/36569354" rel="noopener">BFS</a> |
| Hilflosenentschädigung nach Altersklasse | Würfel px-x-1305000000_202 (BFS, Daten des BSV) | 2009; 2004 und 2008 nur als PDF | <a href="https://statistik.admin.ch/de/asset/36569359" rel="noopener">BFS</a> |
| Altersrenten nach Rentenhöhe und nach massgebendem Einkommen | AHV-Statistik, Tabellen T8 und T9 (BFS, Daten des BSV) | 2009 | <a href="https://statistik.admin.ch/de/asset/36530139" rel="noopener">BFS</a> |
| Minimal- und Maximalrente | Entwicklung der Renten, Tabelle AHV 5.1 (BSV) | 1948 | <a href="https://www.bsv.admin.ch/de/svs" rel="noopener">BSV</a> |
| Voll- und Teilrenten nach Rentenskala | AHV-Altersrenten: eine statistische Übersicht (BSV) | nur Dezember 2022, als PDF | <a href="https://www.bsv.admin.ch/de/statistik-ahv" rel="noopener">BSV</a> |
| Anteil der Männer an den AHV-Einkommen, Vorbezug | AHV-Statistik (BSV) | nur als PDF und Grafik | <a href="https://www.bsv.admin.ch/de/statistik-ahv" rel="noopener">BSV</a> |

</details>

<details class="reglergruppe">
<summary>Bevölkerung und Erwerb</summary>

| Was das Modell braucht | Statistik (Herausgeber) | Datei ab | Original |
|---|---|---|---|
| Bevölkerung nach Alter und Geschlecht, auch am Ende des Vorjahres | Ständige Wohnbevölkerung, Würfel px-x-0102030000_101 (BFS) | 1860; Wechsel der Zählung 2010/2011 | <a href="https://statistik.admin.ch/de/asset/36733990" rel="noopener">BFS</a> |
| Geburten nach Alter der Mutter und des Vaters, 24 Jahre zurück (für die Kinderrenten) | Lebendgeburten nach Altersklasse der Mutter und nach Alter des Vaters (BFS) | Mutter 1960; Vater 2007, von 1979 bis 2006 nur eheliche Geburten | <a href="https://statistik.admin.ch/de/asset/36837554" rel="noopener">BFS Mutter</a>, <a href="https://statistik.admin.ch/de/asset/36631204" rel="noopener">BFS Vater</a> |
| Lebenserwartung bei Geburt | Lebenserwartung (BFS) | jährlich ab 2014, davor alle fünf Jahre ab 1981 | <a href="https://statistik.admin.ch/de/asset/36837725" rel="noopener">BFS</a> |
| Erwerbsquoten nach Alter | Arbeitskräfteerhebung SAKE (BFS) | Mittel 1991–1995, in Vollzeitäquivalenten ab 1996–2000 | <a href="https://www.bfs.admin.ch/asset/de/je-d-03.02.01.07.01.01" rel="noopener">BFS</a> |
| Vollzeitstellen nach Geschlecht, für die Arbeit am Ende des Vorjahres | Erwerbstätigenstatistik in Vollzeitäquivalenten, nach Quartal (BFS) | 1. Quartal 2010 | <a href="https://www.bfs.admin.ch/asset/de/ts-x-03.02.01.02a" rel="noopener">BFS</a> |
| Grenzgänger und Kurzaufenthalter | Erwerbstätigenstatistik (BFS) | 1991 | <a href="https://www.bfs.admin.ch/asset/de/je-d-03.02.01.06" rel="noopener">BFS</a> |
| Grenzgänger der Zukunft | Szenarien der ausländischen Grenzgänger 2025–2055 (BFS) | Jahrgang 2025 | <a href="https://www.bfs.admin.ch/asset/de/px-x-0301000000_104" rel="noopener">BFS</a> |
| Bevölkerung, Geburten, Sterblichkeit, Wanderung der Zukunft | Szenarien 2025–2055 (BFS) | Jahrgang 2025 | <a href="https://statistik.admin.ch/de/asset/34687216" rel="noopener">BFS</a> |
| Erwerbsquoten der Zukunft | Szenarien der Erwerbsbevölkerung 2025–2055 (BFS) | Jahrgang 2025 | <a href="https://www.bfs.admin.ch/asset/de/px-x-0301000000_101" rel="noopener">BFS</a> |

</details>

<details class="reglergruppe">
<summary>Preise, Löhne und Wirtschaft</summary>

| Was das Modell braucht | Statistik (Herausgeber) | Datei ab | Original |
|---|---|---|---|
| Teuerung | Landesindex der Konsumentenpreise (BFS) | 1914 (Index), 1915 (Teuerung) | <a href="https://www.bfs.admin.ch/asset/de/cc-d-05.02.08" rel="noopener">BFS</a> |
| Löhne | Lohnindex, Tabelle T 39 (BFS) | 1942 | <a href="https://www.bfs.admin.ch/asset/de/je-d-03.04.03.02.01" rel="noopener">BFS</a> |
| Bruttoinlandprodukt | BIP, lange Serie (BFS) | 1948 | <a href="https://www.bfs.admin.ch/asset/de/je-d-04.02.01.08" rel="noopener">BFS</a> |
| Lohn, Teuerung und Strukturfaktor der Zukunft, bis [[h inflation]] | Exogene Annahmen der Finanzperspektiven (BSV) | Fassung 2026 | <a href="https://www.bsv.admin.ch/dam/de/sd-web/kl24hLPCeZt9/Exogene%20Annahmen%2C%20Indikatoren%20AHV.pdf" rel="noopener">BSV</a> |
| Rendite des Fonds bis 2040, Vergleich mit dem BSV | Finanzperspektiven der AHV mit Lesehilfe (BSV) | Fassung 2026 | <a href="https://www.bsv.admin.ch/de/finanzen-ahv" rel="noopener">BSV</a> |

</details>

<details class="reglergruppe">
<summary>Gesetz und Verordnungen</summary>

| Was das Modell braucht | Statistik (Herausgeber) | Datei ab | Original |
|---|---|---|---|
| Beitragssätze, Bundesbeitrag, Referenzalter, Rentenformel | AHV-Gesetz, SR 831.10 (Fedlex) | jede Fassung | <a href="https://www.fedlex.admin.ch/eli/cc/63/837_843_843/de" rel="noopener">Fedlex</a> |
| Rentenskalen, Beitragsskala, Vorbezug, Aufwertung | AHV-Verordnung, SR 831.101 (Fedlex) | jede Fassung | <a href="https://www.fedlex.admin.ch/eli/cc/63/1185_1183_1185/de" rel="noopener">Fedlex</a> |
| Mehrwertsteuer und Spielbankenabgabe für die AHV, 13. Altersrente | Bundesverfassung, SR 101 (Fedlex) | jede Fassung | <a href="https://www.fedlex.admin.ch/eli/cc/1999/404/de" rel="noopener">Fedlex</a> |
| Mehrwertsteuer für die AHV | SR 641.203 (Fedlex) | in Kraft seit 1999 | <a href="https://www.fedlex.admin.ch/eli/cc/1998/1803_1803_1803/de" rel="noopener">Fedlex</a> |
| Minimalrente und Rentenindex | Verordnungen über Anpassungen an die Lohn- und Preisentwicklung, SR 831.108 (Fedlex) | jede Anpassung | <a href="https://www.fedlex.admin.ch/eli/oc/2026/542/de" rel="noopener">Fedlex</a> |

</details>

<details class="reglergruppe">
<summary>Nur für die Prüfung an der Vergangenheit</summary>

| Was die Prüfung braucht | Statistik (Herausgeber) | Datei ab | Original |
|---|---|---|---|
| Frühere Finanzperspektiven der AHV mit ihren Annahmen | Archiv der Finanzperspektiven (BSV) | Fassung 2008 (letztes Ist-Jahr 2007) | <a href="https://www.bsv.admin.ch/de/finanzen-ahv" rel="noopener">BSV</a> |
| Frühere Bevölkerungsszenarien nach Alter | Szenarien zur Bevölkerungsentwicklung (BFS) | Jahrgang 2015; Jahrgang 2010 nur als PDF in Fünfjahresgruppen | <a href="https://dam-api.bfs.admin.ch/hub/api/dam/assets/329270/master" rel="noopener">BFS 2015</a>, <a href="https://dam-api.bfs.admin.ch/hub/api/dam/assets/347597/master" rel="noopener">BFS 2010</a> |
| Frühere Erwerbsquoten nach Alter | Szenarien der Erwerbsbevölkerung (BFS) | Jahrgang 2015; Jahrgang 2010 nur als Grafik | <a href="https://dam-api.bfs.admin.ch/hub/api/dam/assets/329282/master" rel="noopener">BFS 2015</a> |

</details>

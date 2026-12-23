# Wirkung des Referenzalters 66 und Abgleich mit dem Bundesrat

Erzeugt von `scripts/rentenalter66.py`; Basisszenario «BFS Referenz». Beträge in Mrd. Franken zu laufenden Preisen, wenn nichts anderes steht; «Fonds in %» in Prozent einer Jahresausgabe. Die Zahlen des Entscheids [C-1.4](entscheidungen/C-1-rentenalter-und-rentenbezug.md#c-1-4) stammen aus diesen Tabellen. Der Knopf «Rentenalter 66» der Webseite setzt das Referenzalter von Männern und Frauen ab 2030 um je 3 Monate pro Jahr hoch, also auf 66 Jahre ab 2033, und rechnet mit den Voreinstellungen des Modells: Alle beziehen die Rente um so viel später (Weitergabe 1) und arbeiten halb so viel länger (Weitergabe 0,5), wie das BSV seit Mai 2026 rechnet. Das Mindestalter des Vorbezugs bleibt bei 63 Jahren (Art. 40 AHVG), die Kürzung beträgt 6,8 % je Jahr (Art. 56bis AHVV). Die «obere Grenze» nimmt an, dass alle auch ein ganzes Jahr länger arbeiten und dass das Mindestalter des Vorbezugs mit dem Referenzalter steigt.

## 1. Die Läufe nebeneinander

**Basisfall**

| Jahr | Ausgaben | Einnahmen ohne Kapitalertrag | Umlageergebnis | Umlageergebnis in % der Ausgaben | Fonds in % einer Jahresausgabe |
|---|---|---|---|---|---|
| 2026 | 58,5 | 57,1 | −1,37 | −2,3 | 103,2 |
| 2030 | 65,9 | 63,6 | −2,31 | −3,5 | 87,2 |
| 2035 | 78,1 | 73,2 | −4,82 | −6,2 | 56,4 |
| 2040 | 86,5 | 82,8 | −3,67 | −4,2 | 29,8 |
| 2050 | 108,1 | 104,6 | −3,43 | −3,2 | −15,2 |
| 2070 | 164,2 | 159,6 | −4,52 | −2,8 | −111,8 |
| 2100 | 287,7 | 295,3 | +7,59 | +2,6 | −213,8 |

**Referenzalter 66 sofort ab 2026 (früherer Knopf), obere Grenze**

| Jahr | Ausgaben | Einnahmen ohne Kapitalertrag | Umlageergebnis | Umlageergebnis in % der Ausgaben | Fonds in % einer Jahresausgabe |
|---|---|---|---|---|---|
| 2026 | 57,6 | 57,1 | −0,41 | −0,7 | 106,5 |
| 2030 | 62,5 | 63,7 | +1,22 | +1,9 | 111,7 |
| 2035 | 74,5 | 73,4 | −1,10 | −1,5 | 104,5 |
| 2040 | 82,9 | 83,1 | +0,14 | +0,2 | 102,6 |
| 2050 | 103,4 | 105,1 | +1,66 | +1,6 | 110,9 |
| 2070 | 157,4 | 160,5 | +3,05 | +1,9 | 142,5 |
| 2100 | 276,4 | 297,2 | +20,87 | +7,6 | 307,2 |

**Knopf: 66 ab 2033, obere Grenze**

| Jahr | Ausgaben | Einnahmen ohne Kapitalertrag | Umlageergebnis | Umlageergebnis in % der Ausgaben | Fonds in % einer Jahresausgabe |
|---|---|---|---|---|---|
| 2026 | 58,5 | 57,1 | −1,32 | −2,3 | 103,2 |
| 2030 | 65,5 | 63,9 | −1,59 | −2,4 | 89,8 |
| 2035 | 74,6 | 73,4 | −1,20 | −1,6 | 81,0 |
| 2040 | 82,9 | 83,1 | +0,12 | +0,1 | 78,0 |
| 2050 | 103,4 | 105,1 | +1,67 | +1,6 | 84,6 |
| 2070 | 157,4 | 160,5 | +3,04 | +1,9 | 111,5 |
| 2100 | 276,4 | 297,2 | +20,88 | +7,6 | 265,2 |

**Knopf mit den Voreinstellungen: Weitergabe 1 beim Bezug und 0,5 beim Erwerb, Mindestalter 63, Kürzung**

| Jahr | Ausgaben | Einnahmen ohne Kapitalertrag | Umlageergebnis | Umlageergebnis in % der Ausgaben | Fonds in % einer Jahresausgabe |
|---|---|---|---|---|---|
| 2026 | 58,5 | 57,1 | −1,34 | −2,3 | 103,2 |
| 2030 | 65,6 | 63,7 | −1,83 | −2,8 | 88,9 |
| 2035 | 74,7 | 73,0 | −1,69 | −2,3 | 77,1 |
| 2040 | 83,0 | 82,6 | −0,38 | −0,5 | 70,8 |
| 2050 | 103,4 | 104,4 | +1,04 | +1,0 | 70,6 |
| 2070 | 157,2 | 159,4 | +2,14 | +1,4 | 82,6 |
| 2100 | 276,0 | 295,1 | +19,08 | +6,9 | 204,4 |

## 2. Wie sich ein Jahr Referenzalter zusammensetzt

Fünf Teile, die sich zur Veränderung des Fonds zusammenzählen (Entscheid C-1.4): die eingesparten Renten, die zusätzlichen Beiträge, der Bundesbeitrag (20,2 % der Ausgaben, er fällt mit der Ersparnis), die Mehrwertsteuer samt übrigen Einnahmen und die Zinsen auf dem höheren Fonds.

**Referenzalter 66 sofort ab 2026, obere Grenze**

Im Jahr (Mrd. Franken, laufende Preise):

| Jahr | Renten gespart | Beiträge | Bundesbeitrag | Mehrwertsteuer und übrige | Zinsen | Summe |
|---|---|---|---|---|---|---|
| 2030 | +3,45 | +0,77 | −0,70 | 0,00 | +0,30 | +3,82 |
| 2040 | +3,51 | +1,00 | −0,71 | 0,00 | +1,63 | +5,44 |
| 2050 | +4,61 | +1,39 | −0,93 | +0,01 | +3,68 | +8,76 |
| 2070 | +6,74 | +2,17 | −1,36 | +0,03 | +11,66 | +19,23 |
| 2100 | +11,39 | +4,14 | −2,30 | +0,06 | +42,01 | +55,30 |

Von 2026 bis zum Jahr zusammengezählt, das ist die Wirkung auf den Fonds (Mrd. Franken):

| Jahr | Renten gespart | Beiträge | Bundesbeitrag | Mehrwertsteuer und übrige | Zinsen | Fonds |
|---|---|---|---|---|---|---|
| 2030 | +11,1 | +2,8 | −2,2 | 0,0 | +0,7 | +12,3 |
| 2040 | +46,2 | +11,9 | −9,3 | 0,0 | +10,6 | +59,3 |
| 2050 | +87,5 | +23,9 | −17,7 | +0,1 | +37,3 | +131,1 |
| 2070 | +204,1 | +59,9 | −41,2 | +0,6 | +184,6 | +408,0 |
| 2100 | +478,0 | +152,9 | −96,5 | +2,0 | +927,7 | +1’464,1 |

Die eingesparten Renten nach Posten (Mrd. Franken, laufende Preise):

| Jahr | Altersrenten Schweiz | Altersrenten Ausland | 13. Altersrente | Hinterlassenen- und Kinderrenten | Rentenzuschlag | Hilflosenentschädigung | Übrige Ausgaben | Ausgaben zusammen |
|---|---|---|---|---|---|---|---|---|
| 2030 | −2,65 | −0,45 | −0,26 | 0,00 | −0,07 | 0,00 | −0,03 | −3,45 |
| 2040 | −2,72 | −0,48 | −0,27 | −0,02 | 0,00 | 0,00 | −0,03 | −3,51 |
| 2050 | −3,50 | −0,69 | −0,35 | −0,03 | 0,00 | 0,00 | −0,04 | −4,61 |
| 2070 | −4,88 | −1,22 | −0,51 | −0,08 | 0,00 | 0,00 | −0,06 | −6,74 |
| 2100 | −8,00 | −2,25 | −0,85 | −0,18 | 0,00 | 0,00 | −0,10 | −11,39 |

**Knopf (66 ab 2033) mit den Voreinstellungen**

Im Jahr (Mrd. Franken, laufende Preise):

| Jahr | Renten gespart | Beiträge | Bundesbeitrag | Mehrwertsteuer und übrige | Zinsen | Summe |
|---|---|---|---|---|---|---|
| 2030 | +0,39 | +0,17 | −0,08 | 0,00 | +0,01 | +0,49 |
| 2040 | +3,48 | +0,51 | −0,70 | 0,00 | +0,89 | +4,18 |
| 2050 | +4,69 | +0,72 | −0,95 | +0,01 | +2,50 | +6,97 |
| 2070 | +6,94 | +1,11 | −1,40 | +0,02 | +8,99 | +15,66 |
| 2100 | +11,73 | +2,10 | −2,37 | +0,03 | +33,94 | +45,43 |

Von 2026 bis zum Jahr zusammengezählt, das ist die Wirkung auf den Fonds (Mrd. Franken):

| Jahr | Renten gespart | Beiträge | Bundesbeitrag | Mehrwertsteuer und übrige | Zinsen | Fonds |
|---|---|---|---|---|---|---|
| 2030 | +0,4 | +0,4 | −0,1 | 0,0 | 0,0 | +0,8 |
| 2040 | +30,3 | +4,6 | −6,1 | 0,0 | +4,2 | +33,0 |
| 2050 | +71,8 | +10,9 | −14,5 | 0,0 | +21,2 | +89,4 |
| 2070 | +191,4 | +29,4 | −38,7 | +0,3 | +131,0 | +313,5 |
| 2100 | +473,2 | +76,9 | −95,6 | +1,1 | +723,6 | +1’179,2 |

## 3. Defizit des Basisfalls und Ersparnis eines Jahrgangs

| Jahr | Defizit des Basisfalls (Umlageergebnis, % der Ausgaben) | Ersparnis eines Jahrgangs (% der Ausgaben, 66 sofort) | Verhältnis Ersparnis zu Defizit |
|---|---|---|---|
| 2026 | −2,3 | 1,6 | 0,7 |
| 2030 | −3,5 | 5,2 | 1,5 |
| 2035 | −6,2 | 4,5 | 0,7 |
| 2040 | −4,2 | 4,1 | 1,0 |
| 2045 | −4,6 | 4,2 | 0,9 |
| 2050 | −3,2 | 4,3 | 1,3 |
| 2060 | −3,6 | 4,3 | 1,2 |
| 2070 | −2,8 | 4,1 | 1,5 |
| 2080 | −1,8 | 4,1 | 2,3 |
| 2100 | +2,6 | 4,0 |  |

## 4. Handrechnung

Die Ersparnis ist ein Jahrgang von 65-Jährigen mal Bezugsquote mal Neurente mal 12 Monate. Die Beiträge sind die zusätzlichen Vollzeitstellen mal Einkommen je Stelle mal Beitragssatz. Die Handrechnung nimmt nur die Jahrgangsgrösse und die Tabellen des Basisfalls, nicht die Verschiebung des Modells; sie gilt für die obere Grenze.

| Jahr | Männer mit 65 | Frauen mit 65 | Bezugsquote Männer / Frauen nach 5 Jahren | Neurente Männer / Frauen (Minimalrenten) | Minimalrente (Fr. im Monat) | Handrechnung (Mio. Fr.) | Modell: Altersrenten Schweiz (Mio. Fr.) | Abweichung |
|---|---|---|---|---|---|---|---|---|
| 2030 | 59’940 | 60’897 | 98,6 % / 97,1 % | 1,589 / 1,446 | 1’305 | 2’810 | 2’645 | +6,2 % |
| 2040 | 52’993 | 54’908 | 98,6 % / 97,1 % | 1,555 / 1,414 | 1’490 | 2’800 | 2’718 | +3,0 % |

| Jahr | Zusätzliche Vollzeitstellen (Handrechnung) | Einkommen je Vollzeitstelle (Fr.) | Beitragssatz | Kalibrierung | Handrechnung (Mio. Fr.) | Modell: Beiträge (Mio. Fr.) | Abweichung |
|---|---|---|---|---|---|---|---|
| 2030 | 90’791 | 104’445 | 8,7 % | 0,9950 | 821 | 767 | +7,0 % |
| 2040 | 99’684 | 127’062 | 8,7 % | 0,9950 | 1’096 | 999 | +9,7 % |

## 5. Abgleich mit dem Bund

Der Bundesrat und das BSV zählen den Rentenbestand vom Dezember für das ganze Jahr, das Modell nimmt das Mittel zweier Jahresenden (Entscheid C-5.8). Im ersten Jahr einer Erhöhung zeigt es darum rund die Hälfte. In diesem Abschnitt zählt das Modell wie der Bund, sonst verglichen die Tabellen zwei Zählweisen.

### 5.1 Ein Jahr mehr ab 2030 nach dem BSV (Mai 2026)

Das BSV rechnet im Hintergrunddokument vom 20. Mai 2026 ein Beispiel: Referenzalter 66 statt 65 für Männer und Frauen, sofort ab 2030, ohne Ausgleich für die ersten Jahrgänge. Es nimmt an, dass sich der Bezug der Rente ganz verschiebt und der Erwerb zur Hälfte. Diese zwei Werte sind die Voreinstellung des Modells. Die Beträge sind zu Preisen von 2025, die Ersparnis nach Abzug des tieferen Bundesbeitrags. Das BSV veröffentlicht die Reihen nur als Grafik (G.2 und G.4), abgelesen auf rund 2 Mio. Franken genau.

| Jahr | BSV: eingespart, netto (Mio. Fr.) | Modell | Verhältnis | BSV: zusätzliche Beiträge (Mio. Fr.) | Modell | Verhältnis | Mit der Annahme von 2022 (0,66 und 0,66): Ersparnis / Beiträge, Verhältnis |
|---|---|---|---|---|---|---|---|
| 2030 | 2’339 | 2’306 | 0,99 | 248 | 318 | 1,28 | 0,65 / 1,66 |
| 2031 | 2’687 | 2’472 | 0,92 | 369 | 385 | 1,04 | 0,63 / 1,34 |
| 2032 | 2’608 | 2’432 | 0,93 | 395 | 405 | 1,02 | 0,66 / 1,32 |
| 2033 | 2’508 | 2’463 | 0,98 | 417 | 412 | 0,99 | 0,72 / 1,28 |
| 2034 | 2’357 | 2’416 | 1,03 | 428 | 417 | 0,97 | 0,78 / 1,26 |
| 2035 | 2’453 | 2’485 | 1,01 | 436 | 421 | 0,96 | 0,79 / 1,25 |
| 2036 | 2’395 | 2’450 | 1,02 | 449 | 426 | 0,95 | 0,82 / 1,23 |
| 2037 | 2’378 | 2’456 | 1,03 | 452 | 431 | 0,95 | 0,85 / 1,23 |
| 2038 | 2’298 | 2’383 | 1,04 | 454 | 435 | 0,96 | 0,88 / 1,24 |
| 2039 | 2’321 | 2’437 | 1,05 | 459 | 441 | 0,96 | 0,92 / 1,24 |
| 2040 | 2’266 | 2’391 | 1,06 | 452 | 448 | 0,99 | 0,94 / 1,28 |
| **2030 bis 2040** | 26’610 | 26’692 | 1,00 | 4’559 | 4’539 | 1,00 | 0,78 / 1,29 |

Das BSV lässt auch das Mindestalter des Vorbezugs ein Jahr mitwandern, das Modell lässt es bei 63 Jahren und kürzt dafür mehr. Rechnet das Modell das ebenso wie das BSV, spart es von 2030 bis 2040 27’489 Mio. Franken, 3,3 % mehr als das BSV.

Das BSV nennt seine Reihe illustrativ und eine grobe Obergrenze, weil eine Erhöhung ohne Ausgleich kaum durchsetzbar sei.

### 5.2 Tabelle 5 der Botschaft zur Renteninitiative (2022)

Die Preise der Tabellen des Bundes sind jene von 2022, die konstanten Preise des Modells jene von 2025 (Faktor 1,0343); das Modell ist hier auf Preise von 2022 umgerechnet. Zeitplan wie in der Botschaft (BBl 2022 1711, Tabelle 2, mit AHV 21): beide Geschlechter 65 Jahre und 2 Monate im Jahr 2028, dann 2 Monate mehr pro Jahr, 66 Jahre ab 2033.

Der Bund nahm 2022 an, dass zwei Drittel der Erhöhung im Verhalten ankommen. Mit dieser Annahme trifft das Modell seine Ausgaben. Jeder Schritt nimmt einen Wert aus dem Gesetz oder aus einer Quelle dazu, keiner ist an die Zahlen des Bundes angepasst. Mit der neuen Voreinstellung spart es mehr, weil das BSV seit 2026 anders rechnet. Verhältnis ist Modell durch Bundesrat.

| Lauf | Ausgaben 2030 (Mio. Fr.) | Verhältnis | Ausgaben 2032 (Mio. Fr.) | Verhältnis | Beiträge 2030 (Mio. Fr.) | Verhältnis | Beiträge 2032 (Mio. Fr.) | Verhältnis |
|---|---|---|---|---|---|---|---|---|
| **Bundesrat, Tabelle 5** | −882 | | −1’496 | | +218 | | +383 | |
| Alle gehen ein ganzes Jahr später, das Fenster des Vorbezugs wandert mit, keine Kürzung | −1’488 | 1,69 | −2’238 | 1,50 | +476 | 2,18 | +654 | 1,71 |
| Weitergabe 0,66 bei Bezug und Erwerb (Annahme des Bundes von 2022), das Fenster wandert mit dem Verhalten, keine Kürzung | −953 | 1,08 | −1’433 | 0,96 | +322 | 1,47 | +440 | 1,15 |
| Dazu das Mindestalter des Vorbezugs bleibt bei 63 Jahren (Art. 40 AHVG), keine Kürzung | −819 | 0,93 | −1’369 | 0,91 | +322 | 1,47 | +440 | 1,15 |
| Dazu die Kürzung von 6,8 % je Jahr (Art. 56bis AHVV) | −949 | 1,08 | −1’617 | 1,08 | +322 | 1,47 | +440 | 1,15 |
| Voreinstellung des Modells: Weitergabe 1 beim Bezug und 0,5 beim Erwerb (BSV, Mai 2026), Mindestalter 63, Kürzung 6,8 % | −1’369 | 1,55 | −2’269 | 1,52 | +249 | 1,14 | +340 | 0,89 |

Die Ausgaben des Modells sind ohne die 13. Altersrente gerechnet (die Tabelle des Bundes ist von 2022, die 13. Altersrente zahlt das Modell ab 2026). Mit ihr liegt der Lauf mit den Annahmen des Bundes und der Kürzung bei 1,16 (2030) und 1,17 (2032).

### 5.3 Gegenprobe mit den Frauen von AHV 21

Ein ganzes Jahr der Frauen im Jahr 2030 (Referenzalter 64 auf 65; Bund: BBl 2022 1711, Tabelle 5, Spalten «Referenzalter»; Modell: Referenzalter der Frauen 66 statt 65, ein ganzes Jahr). Das BSV rechnete 2019 mit allen, die später gehen und länger arbeiten, und bucht den leichteren Vorbezug in einer eigenen Spalte. Zu vergleichen ist darum die erste Zeile.

| Annahmen des Modells | Ausgaben ohne 13. Altersrente (Mio. Fr.) | Verhältnis | Beiträge (Mio. Fr.) | Verhältnis |
|---|---|---|---|---|
| **Bundesrat (BBl 2022 1711, Tabelle 5)** | −1’230 | | +204 | |
| Alle gehen später und arbeiten länger, das Mindestalter des Vorbezugs wandert mit | −1’179 | 0,96 | +281 | 1,38 |
| Alle gehen später und arbeiten länger, das Mindestalter bleibt bei 63 Jahren (Gesetz) | −1’100 | 0,89 | +281 | 1,38 |
| Weitergabe 0,66 bei Bezug und Erwerb, das Mindestalter bleibt | −736 | 0,60 | +191 | 0,94 |
| Weitergabe 1 beim Bezug und 0,5 beim Erwerb, das Mindestalter bleibt (Voreinstellung) | −1’100 | 0,89 | +149 | 0,73 |

Im Modell werden die Renten der Ehemänner später gekürzt, wenn die Frauen später beziehen (Entscheid C-3.12). Ob die Zahl des Bundes das enthält, ist offen. Sie prüft diesen Punkt darum nicht.

### 5.4 Umlageergebnis nach dem Bericht des BSV von 2023

Das Umlageergebnis nach dem Bericht des BSV an die SGK-N vom 25. April 2023 (Preise 2022, Referenzszenario): Unterschied zwischen dem Ergebnis mit der Renteninitiative und mit AHV 21 allein. Zeitplan: 66 Jahre im Jahr 2033, dann gerade bis 67 Jahre im Jahr 2043. Das Modell ohne 13. Altersrente. Der Bericht rechnet mit der Annahme von 2022 und mit angepassten Kürzungssätzen.

| Jahr | Referenzalter | BSV: Umlageergebnis höher um (Mio. Fr.) | Modell mit der Annahme von 2022 (Mio. Fr.) | Verhältnis | Dasselbe mit der neutralen Kürzung von 4,0 % (Mio. Fr.) | Verhältnis | Modell, Voreinstellung (Mio. Fr.) | Verhältnis |
|---|---|---|---|---|---|---|---|---|
| 2030 | 65,50 | +922 | +1’099 | 1,19 | +1’056 | 1,15 | +1’356 | 1,47 |
| 2032 | 65,83 | +1’576 | +1’777 | 1,13 | +1’695 | 1,08 | +2’187 | 1,39 |
| 2035 | 66,20 | +2’300 | +2’650 | 1,15 | +2’477 | 1,08 | +2’941 | 1,28 |
| 2040 | 66,70 | +3’100 | +3’711 | 1,20 | +3’356 | 1,08 | +4’103 | 1,32 |

### 5.5 Verhalten

Ecoplan rechnet für die Renteninitiative mit 36’000 bis 90’000 zusätzlichen Vollzeitstellen im Jahr 2033 (BBl 2022 1711, S. 31).

| Annahmen des Modells | Zusätzliche Vollzeitstellen 2033 (Ecoplan: 36’000 bis 90’000) | Der Rentenbeginn rückt je Jahr Referenzalter um (Männer / Frauen) |
|---|---|---|
| Obere Grenze (alle beziehen und arbeiten ein Jahr später, das Mindestalter wandert mit) | +79’692 | 0,97 / 0,99 Jahre |
| Annahme des Bundes von 2022 (0,66 bei Bezug und Erwerb, das Mindestalter bleibt) | +52’597 | 0,61 / 0,62 Jahre |
| Voreinstellung (1 beim Bezug, 0,5 beim Erwerb, das Mindestalter bleibt) | +39’846 | 0,91 / 0,94 Jahre |

## 6. Zusammen mit 45 Beitragsjahren für die volle Rente

| Lauf | Fonds 2040 (%) | Fonds 2070 (%) | Geld aufgebraucht im Jahr |
|---|---|---|---|
| Basisfall | 29,8 | −111,8 | 2045 |
| Referenzalter 66 (Knopf) | 70,8 | 82,6 | nie |
| Referenzalter 66 und 45 Beitragsjahre ab 2030 | 71,4 | 84,4 | nie |
| Nur 45 Beitragsjahre ab 2030 | 32,3 | −86,5 | 2046 |

## 7. Annahmen im Vergleich (Referenzalter 66 ab 2030)

| Annahmen | Fonds 2040 (%) | Fonds 2070 (%) | Umlageergebnis 2040 (% der Ausgaben) | Geld aufgebraucht im Jahr |
|---|---|---|---|---|
| Basisfall | 29,8 | −111,8 | −4,2 | 2045 |
| Obere Grenze: alle beziehen und arbeiten ein Jahr später, das Mindestalter wandert mit | 78,0 | 111,5 | +0,1 | nie |
| Alle beziehen und arbeiten ein Jahr später, das Mindestalter bleibt bei 63 Jahren | 76,7 | 112,8 | +0,1 | nie |
| Voreinstellung: Weitergabe 1 beim Bezug und 0,5 beim Erwerb, Mindestalter 63, Kürzung | 70,8 | 82,6 | −0,5 | nie |
| Annahme des Bundes von 2022: Weitergabe 0,66 bei Bezug und Erwerb, Mindestalter 63, Kürzung | 64,2 | 88,3 | −0,8 | nie |
| Voreinstellung ohne Kürzung | 68,1 | 53,0 | −0,8 | nie |

Die obere Grenze gibt bis 2061 den höchsten Fonds. Ab 2062 liegt er mit dem Mindestalter von 63 Jahren höher, weil ein Jahr mehr Vorbezug mit der Kürzung des Gesetzes die AHV auf lange Sicht entlastet.

## 8. Empfindlichkeit gegenüber der Kürzung beim Vorbezug

Die Kürzung wirkt ein Leben lang. Mit der Voreinstellung trifft sie, wer wie heute vorbezieht, im längeren Fenster ab 63 Jahren aber für drei statt zwei Jahre. Kommt nur ein Teil der Erhöhung beim Bezug an, zählt sie viel stärker. Das Gesetz setzt sie auf 6,8 % je Jahr des Vorbezugs (Art. 56bis Abs. 1 AHVV); die Sätze wurden zuletzt mit der 10. AHV-Revision auf 1997 angepasst und sind in der Fassung der AHVV vom 1. Januar 2027 (Änderung vom 2. Oktober 2026, AS 2026 541) dieselben. Das Parlament lässt eine Neufestsetzung frühestens auf den 1. Januar 2027 zu (Übergangsbestimmung e zur Änderung vom 17. Dezember 2021), und der Bundesrat verzichtet darauf, die Sätze vor der Reform AHV 2030 anzupassen (Erläuternder Bericht vom 20. Mai 2026, S. 45). Die versicherungstechnisch neutralen Sätze der Botschaft zu AHV 21 sind 4,0 % für ein Jahr, 7,7 % für zwei und 11,1 % für drei Jahre (BBl 2019 6305, Tabelle 4-7); das Modell rechnet sie als 4,0 % je Jahr. Der Vorentwurf AHV 2030 sieht 2,4, 6,8 oder 7,5 % je nach Einkommen vor; mit den Einkommensklassen der Altersrenten vom Dezember 2025 (42,8, 25,8 und 31,4 %, AHV-Statistik, Tabellen T9.1 bis T9.3) sind es im Mittel 5,1 %. Seine tiefste Einkommensklasse (Einkommen bis 60’480 Franken) hat 2,4 % je Jahr (Erläuternder Bericht, S. 46); sie ist kein Recht und steht hier als untere Grenze einer Begleitmassnahme für alle. Die Tabelle rechnet den Knopf mit den Voreinstellungen bei jedem Satz; der Abgleich mit Tabelle 5 und mit dem Bericht des BSV rechnet mit der Renteninitiative, der Annahme des Bundes von 2022 und ohne die 13. Altersrente.

| Kürzung je Jahr des Vorbezugs | Fonds 2040 (%) | Fonds 2070 (%) | Fonds 2100 (%) | Mit der Annahme von 2022: Ausgaben 2030 / 2032 gegen Tabelle 5 | Umlageergebnis 2030 / 2032 / 2035 / 2040 gegen den Bericht des BSV von 2023 |
|---|---|---|---|---|---|
| Gesetz: 6,8 % je Jahr (Art. 56bis Abs. 1 AHVV), die Voreinstellung | 70,8 | 82,6 | 204,4 | 1,08 / 1,08 | 1,19 / 1,13 / 1,15 / 1,20 |
| Versicherungstechnisch neutral: 4,0 % je Jahr (BBl 2019 6305, Tabelle 4-7) | 69,7 | 70,4 | 173,3 | 1,02 / 1,01 | 1,15 / 1,08 / 1,08 / 1,08 |
| Vorentwurf AHV 2030 im Mittel der drei Einkommensklassen: 5,1 % je Jahr | 70,1 | 75,2 | 185,5 | 1,04 / 1,04 | 1,16 / 1,10 / 1,11 / 1,13 |
| Tiefste Einkommensklasse des Vorentwurfs AHV 2030: 2,4 % je Jahr, hier für alle | 69,0 | 63,4 | 155,7 | 0,98 / 0,97 | 1,12 / 1,05 / 1,03 / 1,02 |
| Keine Kürzung | 68,1 | 53,0 | 129,5 | 0,93 / 0,91 | 1,08 / 1,00 / 0,97 / 0,92 |

Die Kürzung nach Gesetz macht beim Fonds 2070 29,6 Prozentpunkte aus, 15 % der ganzen Wirkung des Knopfes von 194,5 Prozentpunkten gegenüber dem Basisfall. Bis 2040 sind es nur 2,7 Prozentpunkte, weil die Kürzung mit den Jahrgängen wächst, die sie trifft. Tabelle 5 des Bundes reicht bis 2032 und trennt die Sätze darum kaum: Die Ausgaben liegen bei 0,91 bis 1,08 des Bundes, mit jedem der fünf Sätze. Der Bund selbst rechnete in Tabelle 5 mit angepassten Sätzen (Anmerkung 3: «Die Kürzungssätze werden angepasst») und das BSV in seinem Bericht mit «Änderungen der Kürzungssätze nach 2027» (Fussnote 2); die Zeile mit dem neutralen Satz ist darum der genauere Vergleich (1,02 und 1,01).

Warum eine lebenslange Kürzung mehr sparen kann als ein Jahr späterer Rentenbeginn: Ein Jahr später spart der AHV eine Jahresrente, eine Kürzung von 4,0 % je Jahr zahlt auf der Grundlage der Botschaft genau eine Jahresrente zurück, und die gesetzlichen 6,8 % sparen das 1,7fache davon (Fonds 2070 mit dem neutralen Satz 70,4 % statt 82,6 %). Im Modell zeigt es der Vergleich zweier Grenzfälle des Knopfes: Gehen alle wie bisher mit 65 und sind dafür gekürzt, liegen die Altersrenten in der Schweiz 2070 um 6,8 % unter dem Basisfall, gehen alle ein Jahr später und ohne Kürzung (das Mindestalter wandert mit), um 4,2 %.

## 9. Empfindlichkeit gegenüber dem ersten Alter der Verschiebung der Erwerbsquoten

Die Erwerbsquoten verschieben sich ab dem Alter `participation_shift_first_age` mit dem Referenzalter (Voreinstellung 55, Entscheid B-2.2). In der Reihe des BSV von 2026 trifft das Modell mit 55 die Beiträge der Jahre 2030 bis 2040 zusammen und liegt nur im ersten Jahr darüber: Es lässt die Jahrgänge schon vor dem Referenzalter länger arbeiten. Dasselbe zeigt der Vergleich mit den Zahlen des Bundes von 2022, gerechnet mit seiner Annahme von damals (Weitergabe 0,66). Ein höheres erstes Alter senkt die Beiträge des ersten Jahres, aber auch jene aller Jahre zusammen. Der Basisfall ist für jedes erste Alter derselbe, weil die Verschiebung null ist, solange das Referenzalter dem Recht folgt (Test `test_a_later_first_age_leaves_the_base_case_as_it_is`).

| Erstes Alter der Verschiebung | Ein Jahr mehr ab 2030 gegen das BSV: Beiträge 2030 | Beiträge 2030 bis 2040 | Beiträge Renteninitiative 2030 (Annahme und Zahl des Bundes von 2022) | Beiträge Renteninitiative 2032 | Beiträge der Frauen von AHV 21 im Jahr 2030 | Zusätzliche Vollzeitstellen 2033 (Ecoplan: 36’000 bis 90’000) |
|---|---|---|---|---|---|---|
| 55 (Voreinstellung, Entscheid B-2.2) | 1,28 | 1,00 | 1,47 | 1,15 | 0,94 | +52’597 |
| 58 (Ecoplan nennt die über 58-Jährigen) | 1,24 | 0,97 | 1,41 | 1,12 | 0,91 | +51’032 |
| 60 | 1,18 | 0,93 | 1,32 | 1,06 | 0,86 | +48’769 |
| 62 | 1,05 | 0,86 | 1,14 | 0,96 | 0,79 | +44’593 |

Das erste Alter 55 trifft die Reihe des BSV über alle Jahre (1,00) und die Beiträge der Frauen von AHV 21 (0,94). Mit 62 Jahren liegt das erste Jahr näher (1,05 statt 1,28), dafür fehlen 14 % der Beiträge aller Jahre. Die zusätzlichen Vollzeitstellen liegen in jeder Zeile in der Spanne von Ecoplan. Der Unterschied im ersten Jahr bleibt eine bekannte Grenze (Entscheid C-1.4).

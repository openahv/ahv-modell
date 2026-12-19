# Wirkung des Referenzalters 66 und Abgleich mit dem Bundesrat

Erzeugt von `scripts/rentenalter66.py`; Basisszenario «BFS Referenz». Beträge in Mrd. Franken zu laufenden Preisen, wenn nichts anderes steht; «Fonds in %» in Prozent einer Jahresausgabe. Die Zahlen des Entscheids [C-1.4](entscheidungen/C-1-rentenalter-und-rentenbezug.md#c-1-4) stammen aus diesen Tabellen. Der Knopf «Rentenalter 66» der Webseite setzt das Referenzalter von Männern und Frauen ab 2030 um je 3 Monate pro Jahr hoch, also auf 66 Jahre ab 2033, und rechnet mit der Weitergabe 0,66 (Annahme des Bundes, Entscheid C-1.4). Früher wirkte er sofort ab 2026 für alle und mit der Weitergabe 1.

## 1. Die Läufe nebeneinander

**Basisfall**

| Jahr | Ausgaben | Einnahmen ohne Kapitalertrag | Umlageergebnis | Umlageergebnis in % der Ausgaben | Fonds in % einer Jahresausgabe |
|---|---|---|---|---|---|
| 2026 | 58,4 | 57,3 | −1,14 | −2,0 | 103,6 |
| 2030 | 65,8 | 63,7 | −2,04 | −3,1 | 89,4 |
| 2035 | 77,9 | 73,3 | −4,55 | −5,8 | 60,4 |
| 2040 | 86,4 | 82,9 | −3,45 | −4,0 | 35,8 |
| 2050 | 107,9 | 104,7 | −3,18 | −2,9 | −4,1 |
| 2070 | 163,3 | 159,7 | −3,64 | −2,2 | −86,4 |
| 2100 | 285,9 | 295,4 | +9,53 | +3,3 | −150,6 |

**Referenzalter 66 sofort ab 2026 (früherer Knopf), alle gehen später**

| Jahr | Ausgaben | Einnahmen ohne Kapitalertrag | Umlageergebnis | Umlageergebnis in % der Ausgaben | Fonds in % einer Jahresausgabe |
|---|---|---|---|---|---|
| 2026 | 56,8 | 57,4 | +0,59 | +1,0 | 109,6 |
| 2030 | 62,3 | 63,8 | +1,54 | +2,5 | 116,1 |
| 2035 | 74,3 | 73,5 | −0,81 | −1,1 | 111,3 |
| 2040 | 82,8 | 83,2 | +0,36 | +0,4 | 111,9 |
| 2050 | 103,2 | 105,2 | +1,95 | +1,9 | 127,1 |
| 2070 | 156,5 | 160,5 | +3,97 | +2,5 | 178,4 |
| 2100 | 274,5 | 297,3 | +22,82 | +8,3 | 394,1 |

**Knopf: 66 ab 2033, alle gehen später (Weitergabe 100 %)**

| Jahr | Ausgaben | Einnahmen ohne Kapitalertrag | Umlageergebnis | Umlageergebnis in % der Ausgaben | Fonds in % einer Jahresausgabe |
|---|---|---|---|---|---|
| 2026 | 58,4 | 57,3 | −1,06 | −1,8 | 103,8 |
| 2030 | 64,9 | 63,9 | −0,98 | −1,5 | 93,5 |
| 2035 | 74,4 | 73,5 | −0,89 | −1,2 | 88,2 |
| 2040 | 82,8 | 83,2 | +0,35 | +0,4 | 87,7 |
| 2050 | 103,2 | 105,2 | +1,94 | +1,9 | 101,0 |
| 2070 | 156,5 | 160,5 | +3,96 | +2,5 | 146,9 |
| 2100 | 274,5 | 297,3 | +22,82 | +8,3 | 350,3 |

**Knopf mit der Annahme des Bundes: zwei Drittel gehen später (Weitergabe 66 %)**

| Jahr | Ausgaben | Einnahmen ohne Kapitalertrag | Umlageergebnis | Umlageergebnis in % der Ausgaben | Fonds in % einer Jahresausgabe |
|---|---|---|---|---|---|
| 2026 | 58,4 | 57,3 | −1,09 | −1,9 | 103,7 |
| 2030 | 65,2 | 63,9 | −1,34 | −2,1 | 92,0 |
| 2035 | 75,6 | 73,5 | −2,16 | −2,9 | 78,3 |
| 2040 | 84,1 | 83,1 | −0,96 | −1,1 | 69,3 |
| 2050 | 104,9 | 105,1 | +0,17 | +0,2 | 63,5 |
| 2070 | 158,9 | 160,3 | +1,33 | +0,8 | 63,8 |
| 2100 | 278,5 | 296,7 | +18,22 | +6,5 | 172,1 |

## 2. Wie sich ein Jahr Referenzalter zusammensetzt (Referenzalter 66 sofort ab 2026, alle gehen später)

Fünf Teile, die sich zur Veränderung des Fonds zusammenzählen (Entscheid C-1.4): die eingesparten Renten, die zusätzlichen Beiträge, der Bundesbeitrag (20,2 % der Ausgaben, er fällt mit der Ersparnis), die Mehrwertsteuer samt übrigen Einnahmen und die Zinsen auf dem höheren Fonds.

Im Jahr (Mrd. Franken, laufende Preise):

| Jahr | Renten gespart | Beiträge | Bundesbeitrag | Mehrwertsteuer und übrige | Zinsen | Summe |
|---|---|---|---|---|---|---|
| 2030 | +3,47 | +0,81 | −0,70 | 0,00 | +0,34 | +3,92 |
| 2040 | +3,51 | +1,01 | −0,71 | 0,00 | +1,75 | +5,57 |
| 2050 | +4,65 | +1,40 | −0,94 | +0,02 | +3,90 | +9,02 |
| 2070 | +6,76 | +2,18 | −1,37 | +0,03 | +12,21 | +19,81 |
| 2100 | +11,38 | +4,15 | −2,30 | +0,06 | +44,14 | +57,43 |

Von 2026 bis zum Jahr zusammengezählt, das ist die Wirkung auf den Fonds (Mrd. Franken):

| Jahr | Renten gespart | Beiträge | Bundesbeitrag | Mehrwertsteuer und übrige | Zinsen | Fonds |
|---|---|---|---|---|---|---|
| 2030 | +11,9 | +3,2 | −2,4 | 0,0 | +0,8 | +13,5 |
| 2040 | +47,3 | +12,4 | −9,6 | 0,0 | +11,6 | +61,8 |
| 2050 | +88,8 | +24,6 | −17,9 | +0,1 | +40,1 | +135,7 |
| 2070 | +205,7 | +60,7 | −41,6 | +0,6 | +194,9 | +420,4 |
| 2100 | +479,6 | +154,0 | −96,9 | +1,9 | +973,5 | +1’512,2 |

Die eingesparten Renten nach Posten (Mrd. Franken, laufende Preise):

| Jahr | Altersrenten Schweiz | Altersrenten Ausland | 13. Altersrente | Hinterlassenen- und Kinderrenten | Rentenzuschlag | Hilflosenentschädigung | Übrige Ausgaben | Ausgaben zusammen |
|---|---|---|---|---|---|---|---|---|
| 2030 | −2,71 | −0,46 | −0,26 | +0,07 | −0,07 | 0,00 | −0,03 | −3,47 |
| 2040 | −2,78 | −0,50 | −0,27 | +0,06 | 0,00 | 0,00 | −0,03 | −3,51 |
| 2050 | −3,61 | −0,72 | −0,36 | +0,08 | 0,00 | 0,00 | −0,04 | −4,65 |
| 2070 | −5,01 | −1,26 | −0,52 | +0,09 | 0,00 | 0,00 | −0,06 | −6,76 |
| 2100 | −8,20 | −2,30 | −0,87 | +0,09 | 0,00 | 0,00 | −0,10 | −11,38 |

Dasselbe für den Knopf (66 ab 2033, alle gehen später):

Im Jahr (Mrd. Franken, laufende Preise):

| Jahr | Renten gespart | Beiträge | Bundesbeitrag | Mehrwertsteuer und übrige | Zinsen | Summe |
|---|---|---|---|---|---|---|
| 2030 | +0,85 | +0,39 | −0,17 | 0,00 | +0,04 | +1,11 |
| 2040 | +3,52 | +0,99 | −0,71 | 0,00 | +1,17 | +4,97 |
| 2050 | +4,64 | +1,40 | −0,94 | +0,02 | +3,11 | +8,23 |
| 2070 | +6,75 | +2,18 | −1,36 | +0,03 | +10,77 | +18,36 |
| 2100 | +11,38 | +4,15 | −2,30 | +0,07 | +40,61 | +53,91 |

Von 2026 bis zum Jahr zusammengezählt, das ist die Wirkung auf den Fonds (Mrd. Franken):

| Jahr | Renten gespart | Beiträge | Bundesbeitrag | Mehrwertsteuer und übrige | Zinsen | Fonds |
|---|---|---|---|---|---|---|
| 2030 | +1,0 | +1,0 | −0,2 | 0,0 | +0,1 | +1,9 |
| 2040 | +33,1 | +9,4 | −6,7 | 0,0 | +5,9 | +41,7 |
| 2050 | +74,8 | +21,5 | −15,1 | +0,1 | +27,4 | +108,7 |
| 2070 | +191,1 | +57,7 | −38,6 | +0,7 | +160,3 | +371,1 |
| 2100 | +464,9 | +151,0 | −93,9 | +2,2 | +867,9 | +1’392,1 |

## 3. Defizit des Basisfalls und Ersparnis eines Jahrgangs

| Jahr | Defizit des Basisfalls (Umlageergebnis, % der Ausgaben) | Ersparnis eines Jahrgangs (% der Ausgaben, 66 sofort) | Verhältnis Ersparnis zu Defizit |
|---|---|---|---|
| 2026 | −2,0 | 2,7 | 1,4 |
| 2030 | −3,1 | 5,3 | 1,7 |
| 2035 | −5,8 | 4,6 | 0,8 |
| 2040 | −4,0 | 4,1 | 1,0 |
| 2045 | −4,2 | 4,3 | 1,0 |
| 2050 | −2,9 | 4,3 | 1,5 |
| 2060 | −3,1 | 4,3 | 1,4 |
| 2070 | −2,2 | 4,1 | 1,9 |
| 2080 | −1,2 | 4,2 | 3,4 |
| 2100 | +3,3 | 4,0 |  |

## 4. Handrechnung

Die Ersparnis ist ein Jahrgang von 65-Jährigen mal Bezugsquote mal Neurente mal 12 Monate. Die Beiträge sind die zusätzlichen Vollzeitstellen mal Einkommen je Stelle mal Beitragssatz. Die Handrechnung nimmt nur die Jahrgangsgrösse und die Tabellen des Basisfalls, nicht die Verschiebung des Modells.

| Jahr | Männer mit 65 | Frauen mit 65 | Bezugsquote Männer / Frauen nach 5 Jahren | Neurente Männer / Frauen (Minimalrenten) | Minimalrente (Fr. im Monat) | Handrechnung (Mio. Fr.) | Modell: Altersrenten Schweiz (Mio. Fr.) | Abweichung |
|---|---|---|---|---|---|---|---|---|
| 2030 | 59’940 | 60’897 | 98,6 % / 98,3 % | 1,573 / 1,442 | 1’305 | 2’808 | 2’711 | +3,6 % |
| 2040 | 52’993 | 54’908 | 98,6 % / 98,3 % | 1,537 / 1,412 | 1’495 | 2’808 | 2’777 | +1,1 % |

| Jahr | Zusätzliche Vollzeitstellen (Handrechnung) | Einkommen je Vollzeitstelle (Fr.) | Beitragssatz | Kalibrierung | Handrechnung (Mio. Fr.) | Modell: Beiträge (Mio. Fr.) | Abweichung |
|---|---|---|---|---|---|---|---|
| 2030 | 90’791 | 104’643 | 8,7 % | 0,9950 | 822 | 810 | +1,5 % |
| 2040 | 99’684 | 127’309 | 8,7 % | 0,9950 | 1’099 | 1’008 | +9,0 % |

## 5. Abgleich mit dem Bundesrat

Die Preise der Tabellen des Bundes sind jene von 2022, die konstanten Preise des Modells jene von 2025 (Faktor 1,0343); das Modell ist hier auf Preise von 2022 umgerechnet. Zeitplan wie in der Botschaft (BBl 2022 1711, Tabelle 2, mit AHV 21): beide Geschlechter 65 Jahre und 2 Monate im Jahr 2028, dann 2 Monate mehr pro Jahr, 66 Jahre ab 2033.

| Grösse | Jahr | Bundesrat (Mio. Fr.) | Modell, alle gehen später (Mio. Fr.) | Verhältnis | Modell, zwei Drittel gehen später (Mio. Fr.) | Verhältnis |
|---|---|---|---|---|---|---|
| Ausgaben | 2030 | −882 | −1’594 | 1,81 | −1’027 | 1,16 |
| Ausgaben | 2032 | −1’496 | −2’603 | 1,74 | −1’678 | 1,12 |
| Beiträge | 2030 | +218 | +487 | 2,24 | +333 | 1,53 |
| Beiträge | 2032 | +383 | +665 | 1,74 | +453 | 1,18 |

Gegenprobe mit den Frauen (AHV 21, Referenzalter 64 auf 65, ein ganzes Jahr, 2030; Bund: BBl 2022 1711, Tabelle 5, Spalten «Referenzalter»; Modell: Referenzalter der Frauen 66 statt 65, ein ganzes Jahr):

| Grösse | Bundesrat (Mio. Fr.) | Modell (Mio. Fr.) | Verhältnis |
|---|---|---|---|
| Ausgaben | −1’230 | −1’438 | 1,17 |
| Ausgaben ohne 13. Altersrente (die es 2022 nicht gab) | −1’230 | −1’323 | 1,08 |
| Beiträge | +204 | +290 | 1,42 |

Das Umlageergebnis nach dem Bericht des BSV an die SGK-N vom 25. April 2023 (Preise 2022, Referenzszenario): Unterschied zwischen dem Ergebnis mit der Renteninitiative und mit AHV 21 allein. Zeitplan: 66 Jahre im Jahr 2033, dann gerade bis 67 Jahre im Jahr 2043.

| Jahr | Referenzalter | BSV: Umlageergebnis höher um (Mio. Fr.) | Modell, alle gehen später (Mio. Fr.) | Verhältnis | Modell, zwei Drittel gehen später (Mio. Fr.) | Verhältnis |
|---|---|---|---|---|---|---|
| 2030 | 65,50 | +922 | +1’780 | 1,93 | +1’173 | 1,27 |
| 2032 | 65,83 | +1’576 | +2’788 | 1,77 | +1’845 | 1,17 |
| 2035 | 66,20 | +2’300 | +3’671 | 1,60 | +2’606 | 1,13 |
| 2040 | 66,70 | +3’100 | +5’111 | 1,65 | +3’372 | 1,09 |

## 6. Zusammen mit 45 Beitragsjahren für die volle Rente

| Lauf | Fonds 2040 (%) | Fonds 2070 (%) | Fonds unter null im Jahr |
|---|---|---|---|
| Basisfall | 35,8 | −86,4 | 2049 |
| Referenzalter 66 (Knopf) | 87,7 | 146,9 | nie |
| Referenzalter 66 und 45 Beitragsjahre ab 2030 | 89,2 | 150,6 | nie |
| Nur 45 Beitragsjahre ab 2030 | 41,6 | −30,8 | 2057 |

## 7. Zwei Annahmen im Vergleich (Referenzalter 66 ab 2030)

| Weitergabe | Fonds 2040 (%) | Fonds 2070 (%) | Umlageergebnis 2040 (% der Ausgaben) | Fonds unter null im Jahr |
|---|---|---|---|---|
| Basisfall | 35,8 | −86,4 | −4,0 | 2049 |
| 100 % | 87,7 | 146,9 | +0,4 | nie |
| 66 % | 69,3 | 63,8 | −1,1 | nie |

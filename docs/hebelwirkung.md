# Wirkung des Mischindexes und Wachstum der Ausgaben

Erzeugt von `scripts/hebelwirkung.py`; Basisszenario, Gewicht der Löhne im Mischindex 25 % statt 50 % ab 2029, sofort. Beträge in Mrd. Franken, Veränderung gegenüber dem Basisszenario; «Fonds in %» in Prozent einer Jahresausgabe. Die Zahlen der Entscheide [L-3.5](entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-5) und [C-4.6](entscheidungen/C-4-rentenanpassung.md#c-4-6) stammen aus diesen Tabellen.

## Wirkung des Mischindexes allein

| Jahr | Ausgaben, laufende Preise | Ausgaben, Preise 2025 | Einnahmen, Preise 2025 | Jahresergebnis, Preise 2025 | Fonds, Preise 2025 | Fonds in % Basis | Fonds in % Mischindex |
|---|---|---|---|---|---|---|---|
| 2030 | 0,00 | 0,00 | 0,00 | 0,00 | 0,0 | 89,4 | 89,4 |
| 2031 | −0,26 | −0,24 | −0,05 | +0,20 | +0,2 | 82,5 | 83,2 |
| 2035 | −0,82 | −0,75 | −0,15 | +0,60 | +1,9 | 60,4 | 63,7 |
| 2040 | −1,73 | −1,50 | −0,30 | +1,20 | +6,9 | 35,8 | 45,9 |
| 2050 | −3,77 | −2,98 | −0,60 | +2,38 | +27,7 | −4,1 | 29,4 |
| 2070 | −10,20 | −6,60 | −1,33 | +5,27 | +133,9 | −86,4 | 43,1 |
| 2100 | −30,78 | −14,77 | −2,98 | +11,79 | +583,6 | −150,6 | 308,1 |
| 2130 | −72,61 | −25,85 | −5,22 | +20,63 | +1’707,3 | 27,2 | 1’189,2 |

## Handrechnung des Rentenindexes und der Ersparnis

Der Rentenindex ist das Mittel der Stände von Lohn- und Preisindex (Art. 33ter Abs. 2 AHVG); die Teilstände der Verordnung 2027 sind 261,0 und 204,4 Punkte. Mit 25 % Löhnen wächst er ab 2029 vom Stand des Vorjahres aus langsamer. Die Ersparnis ist der Unterschied der Indizes mal die Ausgaben, die der Minimalrente folgen. Der Unterschied zum Modell kommt von der Rundung der Minimalrente auf 5 Franken (zwei Beträge, je höchstens 0,2 %).

| Jahr | Rentenindex Modell (Verhältnis) | Rentenindex von Hand (Verhältnis) | Ersparnis Modell (Mrd. Fr.) | Ersparnis von Hand (Mrd. Fr.) | Unterschied (% der Ausgaben) |
|---|---|---|---|---|---|
| 2031 | 0,9953 | 0,9953 | 0,26 | 0,32 | −0,10 |
| 2035 | 0,9890 | 0,9890 | 0,82 | 0,85 | −0,04 |
| 2041 | 0,9797 | 0,9797 | 2,03 | 1,81 | +0,25 |
| 2051 | 0,9642 | 0,9643 | 4,12 | 3,98 | +0,13 |
| 2071 | 0,9339 | 0,9339 | 11,37 | 11,17 | +0,12 |
| 2101 | 0,8901 | 0,8901 | 32,59 | 32,41 | +0,06 |

## Gegenrechnung ohne das Modell

Nur amtliche Zahlen: die Ausgaben der Finanzperspektiven des BSV vom 2. Juli 2026 (geltende Ordnung, laufende Preise), seine Annahmen zu Löhnen und Preisen und die Teilstände und Indexstände der Verordnung 2027 (Art. 4). Die Ersparnis ist der Unterschied der beiden Minimalrenten mal die Ausgaben. Ohne Rundung wächst sie gleichmässig; mit der Rundung der Minimalrente auf 5 Franken springt sie in Stufen von 0,2 bis 0,3 Milliarden. Darum liegen Modell und Gegenrechnung in einzelnen Jahren eine Stufe auseinander, im Mittel aber gleich.

| Ersparnis in Mrd. Franken pro Jahr, laufende Preise | 2031 | 2033 | 2035 | 2037 | 2040 | Mittel 2030–2040 |
|---|---:|---:|---:|---:|---:|---:|
| Modell | 0,26 | 0,53 | 0,82 | 1,12 | 1,73 | 0,81 |
| BSV-Zahlen, Minimalrente auf 5 Franken gerundet | 0,26 | 0,54 | 0,83 | 1,41 | 1,44 | 0,82 |
| BSV-Zahlen, ohne Rundung | 0,32 | 0,57 | 0,85 | 1,14 | 1,46 | 0,80 |

## Eichwert des Bundesrates

Die Anpassung auf den 1. Januar 2027 (+1,59 %) kostet die AHV laut Bundesrat 940 Millionen Franken (Medienmitteilung vom 2. Oktober 2026). Das Modell rechnet für dieselbe Anpassung 943 Millionen Franken, ein Prozent höhere Renten kosten 2027 594 Millionen Franken.

## Der Fonds in Prozent: Zähler und Nenner

Der Fonds in Prozent einer Jahresausgabe ist der Bestand dividiert durch die Ausgaben desselben Jahres. Der Gewinn in Punkten teilt sich auf in den Teil, der vom höheren Bestand kommt (Zähler: die Ersparnisse aller Jahre samt Zins, bezogen auf die Ausgaben des Basisszenarios), und den Teil, der von den tieferen Ausgaben kommt (Nenner).

| Jahr | Fonds in % Basis | Fonds in % Mischindex | Gewinn in Punkten | davon vom Fonds (Zähler) | davon von den Ausgaben (Nenner) |
|---|---|---|---|---|---|
| 2040 | 35,8 | 45,9 | +10,1 | +9,2 | +0,9 |
| 2050 | −4,1 | 29,4 | +33,5 | +32,5 | +1,0 |
| 2070 | −86,4 | 43,1 | +129,5 | +126,8 | +2,7 |

## Woraus das Wachstum der Ausgaben besteht

**Basisszenario.** Wachstum der Ausgaben seit 2025 in Mrd. Franken (laufende Preise) und Anteil am Wachstum.

| Ursache | 2030 | 2040 | 2050 | 2070 | 2100 |
|---|---|---|---|---|---|
| Teuerung | 2,2 (17 %) | 9,0 (27 %) | 17,6 (32 %) | 41,0 (37 %) | 96,9 (42 %) |
| über die Teuerung hinaus (Lohnanteil des Mischindexes) | −0,2 (−1 %) | 2,2 (7 %) | 5,1 (9 %) | 13,1 (12 %) | 33,7 (14 %) |
| mehr Altersrenten | 5,1 (41 %) | 14,1 (43 %) | 22,0 (40 %) | 39,6 (36 %) | 69,4 (30 %) |
| höhere Durchschnittsrente | 0,2 (1 %) | 0,4 (1 %) | 0,4 (1 %) | 2,1 (2 %) | 7,8 (3 %) |
| 13. Altersrente | 4,6 (37 %) | 6,1 (18 %) | 7,6 (14 %) | 11,6 (11 %) | 20,4 (9 %) |
| Übriges | 0,5 (4 %) | 1,2 (4 %) | 1,8 (3 %) | 2,6 (2 %) | 4,4 (2 %) |
| Wachstum insgesamt | 12,4 | 33,0 | 54,5 | 110,0 | 232,5 |

**Mischindex 25 % ab 2029.** Wachstum der Ausgaben seit 2025 in Mrd. Franken (laufende Preise) und Anteil am Wachstum.

| Ursache | 2030 | 2040 | 2050 | 2070 | 2100 |
|---|---|---|---|---|---|
| Teuerung | 2,2 (17 %) | 8,9 (29 %) | 17,2 (34 %) | 39,4 (40 %) | 90,2 (45 %) |
| über die Teuerung hinaus (Lohnanteil des Mischindexes) | −0,2 (−1 %) | 0,9 (3 %) | 2,4 (5 %) | 6,8 (7 %) | 17,4 (9 %) |
| mehr Altersrenten | 5,1 (41 %) | 13,9 (44 %) | 21,6 (42 %) | 38,1 (38 %) | 64,6 (32 %) |
| höhere Durchschnittsrente | 0,2 (1 %) | 0,4 (1 %) | 0,4 (1 %) | 2,0 (2 %) | 7,2 (4 %) |
| 13. Altersrente | 4,6 (37 %) | 6,0 (19 %) | 7,4 (14 %) | 10,9 (11 %) | 18,2 (9 %) |
| Übriges | 0,5 (4 %) | 1,2 (4 %) | 1,8 (4 %) | 2,5 (2 %) | 4,1 (2 %) |
| Wachstum insgesamt | 12,4 | 31,3 | 50,8 | 99,7 | 201,8 |

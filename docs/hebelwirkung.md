# Wirkung des Mischindexes und Wachstum der Ausgaben

Erzeugt von `scripts/hebelwirkung.py`; Basisszenario, Gewicht der Löhne im Mischindex 25 % statt 50 % ab 2029, sofort. Beträge in Mrd. Franken, Veränderung gegenüber dem Basisszenario; «Fonds in %» in Prozent einer Jahresausgabe. Die Zahlen der Entscheide [L-3.5](entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-5) und [C-4.6](entscheidungen/C-4-rentenanpassung.md#c-4-6) stammen aus diesen Tabellen.

## Wirkung des Mischindexes allein

| Jahr | Ausgaben, laufende Preise | Ausgaben, Preise 2025 | Einnahmen, Preise 2025 | Jahresergebnis, Preise 2025 | Fonds, Preise 2025 | Fonds in % Basis | Fonds in % Mischindex |
|---|---|---|---|---|---|---|---|
| 2030 | 0,00 | 0,00 | 0,00 | 0,00 | 0,0 | 87,2 | 87,2 |
| 2031 | −0,26 | −0,25 | −0,05 | +0,20 | +0,2 | 79,9 | 80,5 |
| 2035 | −0,82 | −0,75 | −0,15 | +0,60 | +1,9 | 56,4 | 59,6 |
| 2040 | −1,44 | −1,26 | −0,25 | +1,00 | +6,9 | 29,8 | 39,6 |
| 2050 | −3,48 | −2,74 | −0,55 | +2,19 | +27,3 | −15,2 | 17,3 |
| 2070 | −10,26 | −6,64 | −1,34 | +5,29 | +133,7 | −111,8 | 15,1 |
| 2100 | −30,98 | −14,86 | −3,00 | +11,86 | +583,1 | −213,8 | 233,7 |
| 2130 | −73,08 | −26,01 | −5,25 | +20,76 | +1’685,6 | −98,7 | 1’019,3 |

## Handrechnung des Rentenindexes und der Ersparnis

Der Rentenindex ist das Mittel der Stände von Lohn- und Preisindex (Art. 33ter Abs. 2 AHVG); die Teilstände der Verordnung 2027 sind 261,0 und 204,4 Punkte. Mit 25 % Löhnen wächst er ab 2029 vom Stand des Vorjahres aus langsamer. Die Ersparnis ist der Unterschied der Indizes mal die Ausgaben, die der Minimalrente folgen. Der Unterschied zum Modell kommt von der Rundung der Minimalrente auf 5 Franken (zwei Beträge, je höchstens 0,2 %).

| Jahr | Rentenindex Modell (Verhältnis) | Rentenindex von Hand (Verhältnis) | Ersparnis Modell (Mrd. Fr.) | Ersparnis von Hand (Mrd. Fr.) | Unterschied (% der Ausgaben) |
|---|---|---|---|---|---|
| 2031 | 0,9953 | 0,9953 | 0,26 | 0,32 | −0,10 |
| 2035 | 0,9890 | 0,9890 | 0,82 | 0,85 | −0,04 |
| 2041 | 0,9797 | 0,9797 | 2,04 | 1,82 | +0,25 |
| 2051 | 0,9642 | 0,9643 | 4,14 | 4,00 | +0,13 |
| 2071 | 0,9339 | 0,9339 | 11,43 | 11,23 | +0,12 |
| 2101 | 0,8901 | 0,8901 | 32,80 | 32,63 | +0,06 |

## Gegenrechnung ohne das Modell

Nur amtliche Zahlen: die Ausgaben der Finanzperspektiven des BSV vom 2. Juli 2026 (geltende Ordnung, laufende Preise), seine Annahmen zu Löhnen und Preisen und die Teilstände und Indexstände der Verordnung 2027 (Art. 4). Die Ersparnis ist der Unterschied der beiden Minimalrenten mal die Ausgaben. Ohne Rundung wächst sie gleichmässig; mit der Rundung der Minimalrente auf 5 Franken springt sie in Stufen von 0,2 bis 0,3 Milliarden. Darum liegen Modell und Gegenrechnung in einzelnen Jahren eine Stufe auseinander, im Mittel aber gleich.

| Ersparnis in Mrd. Franken pro Jahr, laufende Preise | 2031 | 2033 | 2035 | 2037 | 2040 | Mittel 2030–2040 |
|---|---:|---:|---:|---:|---:|---:|
| Modell | 0,26 | 0,53 | 0,82 | 1,41 | 1,44 | 0,81 |
| BSV-Zahlen, Minimalrente auf 5 Franken gerundet | 0,26 | 0,54 | 0,83 | 1,41 | 1,44 | 0,82 |
| BSV-Zahlen, ohne Rundung | 0,32 | 0,57 | 0,85 | 1,14 | 1,46 | 0,80 |

## Eichwert des Bundesrates

Die Anpassung auf den 1. Januar 2027 (+1,59 %) kostet die AHV laut Bundesrat 940 Millionen Franken (Medienmitteilung vom 2. Oktober 2026). Das Modell rechnet für dieselbe Anpassung 945 Millionen Franken, ein Prozent höhere Renten kosten 2027 596 Millionen Franken.

## Der Fonds in Prozent: Zähler und Nenner

Der Fonds in Prozent einer Jahresausgabe ist der Bestand dividiert durch die Ausgaben desselben Jahres. Der Gewinn in Punkten teilt sich auf in den Teil, der vom höheren Bestand kommt (Zähler: die Ersparnisse aller Jahre samt Zins, bezogen auf die Ausgaben des Basisszenarios), und den Teil, der von den tieferen Ausgaben kommt (Nenner).

| Jahr | Fonds in % Basis | Fonds in % Mischindex | Gewinn in Punkten | davon vom Fonds (Zähler) | davon von den Ausgaben (Nenner) |
|---|---|---|---|---|---|
| 2040 | 29,8 | 39,6 | +9,8 | +9,2 | +0,7 |
| 2050 | −15,2 | 17,3 | +32,5 | +32,0 | +0,6 |
| 2070 | −111,8 | 15,1 | +126,9 | +126,0 | +0,9 |

## Woraus das Wachstum der Ausgaben besteht

**Basisszenario.** Wachstum der Ausgaben seit 2025 in Mrd. Franken (laufende Preise) und Anteil am Wachstum.

| Ursache | 2030 | 2040 | 2050 | 2070 | 2100 |
|---|---|---|---|---|---|
| Teuerung | 2,2 (17 %) | 9,0 (27 %) | 17,6 (32 %) | 41,1 (37 %) | 97,3 (41 %) |
| über die Teuerung hinaus (Lohnanteil des Mischindexes) | −0,2 (−1 %) | 2,0 (6 %) | 4,9 (9 %) | 13,2 (12 %) | 33,8 (14 %) |
| mehr Altersrenten | 5,1 (41 %) | 14,2 (43 %) | 22,1 (40 %) | 39,9 (36 %) | 70,1 (30 %) |
| höhere Durchschnittsrente | 0,2 (2 %) | 0,5 (2 %) | 0,6 (1 %) | 2,3 (2 %) | 8,1 (3 %) |
| 13. Altersrente | 4,7 (37 %) | 6,1 (18 %) | 7,6 (14 %) | 11,7 (11 %) | 20,5 (9 %) |
| Übriges | 0,6 (5 %) | 1,3 (4 %) | 1,9 (3 %) | 2,7 (2 %) | 4,7 (2 %) |
| Wachstum insgesamt | 12,6 | 33,1 | 54,7 | 110,8 | 234,4 |

**Mischindex 25 % ab 2029.** Wachstum der Ausgaben seit 2025 in Mrd. Franken (laufende Preise) und Anteil am Wachstum.

| Ursache | 2030 | 2040 | 2050 | 2070 | 2100 |
|---|---|---|---|---|---|
| Teuerung | 2,2 (17 %) | 8,9 (28 %) | 17,3 (34 %) | 39,6 (39 %) | 90,6 (45 %) |
| über die Teuerung hinaus (Lohnanteil des Mischindexes) | −0,2 (−1 %) | 0,9 (3 %) | 2,4 (5 %) | 6,8 (7 %) | 17,4 (9 %) |
| mehr Altersrenten | 5,1 (41 %) | 14,0 (44 %) | 21,7 (42 %) | 38,4 (38 %) | 65,2 (32 %) |
| höhere Durchschnittsrente | 0,2 (2 %) | 0,5 (2 %) | 0,6 (1 %) | 2,2 (2 %) | 7,5 (4 %) |
| 13. Altersrente | 4,7 (37 %) | 6,0 (19 %) | 7,4 (14 %) | 10,9 (11 %) | 18,3 (9 %) |
| Übriges | 0,6 (5 %) | 1,3 (4 %) | 1,9 (4 %) | 2,6 (3 %) | 4,4 (2 %) |
| Wachstum insgesamt | 12,6 | 31,7 | 51,2 | 100,6 | 203,4 |

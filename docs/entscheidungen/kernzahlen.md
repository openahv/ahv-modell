# Kernzahlen der Läufe

Erzeugt von `uv run python scripts/kernzahlen_entscheide.py`. Nicht von Hand ändern; ein
Test rechnet die Läufe neu und vergleicht diese Seite. Die Entscheide nennen ihre Zahlen mit
einem Verweis auf diese Seite. Zum [Entscheidkatalog](README.md); Begriffe:
[Begriffe und Abkürzungen](README.md#begriffe).

Beträge nominal in Millionen Franken, wenn nicht anders angegeben. «Fonds» ist der AHV-Fonds, wie
ihn die Finanzperspektiven des BSV ausweisen (mit der Schuld der IV). Die Werte nach 2040 zeigen die
geltende Ordnung ohne Reformen; das Modell verfehlt beim Fonds die Prüfschwelle gegen das BSV
(Kapitel «Validierung»).

## Basisfall und die Szenarien Tief und Hoch

| Grösse | Szenario | 2025 | 2030 | 2035 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | Basis | 60’359 | 58’805 | 47’035 | 30’946 | −4’468 | −141’149 | −430’411 | 132’249 |
| Fonds, Mio. Franken | Tief | 60’359 | 55’590 | 34’172 | −609 | −112’926 | −647’811 | −2’605’884 | −7’179’403 |
| Fonds, Mio. Franken | Hoch | 60’359 | 61’914 | 59’612 | 61’791 | 102’962 | 400’678 | 2’233’792 | 10’450’022 |
| Fonds zu Preisen von 2025, Mio. Franken | Basis | 60’359 | 56’621 | 43’090 | 26’975 | −3’526 | −91’282 | −206’514 | 47’078 |
| Fonds zu Preisen von 2025, Mio. Franken | Tief | 60’359 | 53’526 | 31’306 | −531 | −89’110 | −418’943 | −1’250’319 | −2’555’718 |
| Fonds zu Preisen von 2025, Mio. Franken | Hoch | 60’359 | 59’615 | 54’612 | 53’861 | 81’248 | 259’121 | 1’071’787 | 3’719’991 |
| Fonds in % der Ausgaben | Basis | 113,2 | 89,4 | 60,4 | 35,8 | −4,1 | −86,4 | −150,6 | 27,2 |
| Fonds in % der Ausgaben | Tief | 113,2 | 85,7 | 45,2 | −0,7 | −113,5 | −476,0 | −1’315,2 | −2’501,1 |
| Fonds in % der Ausgaben | Hoch | 113,2 | 92,9 | 74,5 | 68,6 | 88,4 | 207,9 | 570,3 | 1’393,2 |
| Umlageergebnis, Mio. Franken | Basis | 1’844 | −2’043 | −4’553 | −3’451 | −3’175 | −3’636 | 9’526 | 55’472 |
| Umlageergebnis, Mio. Franken | Tief | 1’844 | −3’036 | −6’762 | −7’180 | −10’844 | −18’344 | −19’195 | −10’660 |
| Umlageergebnis, Mio. Franken | Hoch | 1’844 | −1’073 | −2’375 | 195 | 4’689 | 14’412 | 56’853 | 194’057 |
| Ausgaben, Mio. Franken | Basis | 53’335 | 65’772 | 77’887 | 86’364 | 107’885 | 163’289 | 285’872 | 487’033 |
| Ausgaben, Mio. Franken | Tief | 53’335 | 64’839 | 75’682 | 82’607 | 99’490 | 136’107 | 198’136 | 287’051 |
| Ausgaben, Mio. Franken | Hoch | 53’335 | 66’621 | 79’976 | 90’048 | 116’470 | 192’767 | 391’673 | 750’079 |
| Einnahmen ohne Kapitalertrag, Mio. Franken | Basis | 55’179 | 63’729 | 73’335 | 82’914 | 104’709 | 159’653 | 295’398 | 542’505 |
| Einnahmen ohne Kapitalertrag, Mio. Franken | Tief | 55’179 | 61’803 | 68’920 | 75’426 | 88’646 | 117’763 | 178’942 | 276’391 |
| Einnahmen ohne Kapitalertrag, Mio. Franken | Hoch | 55’179 | 65’548 | 77’600 | 90’244 | 121’160 | 207’180 | 448’526 | 944’137 |
| Beiträge, Mio. Franken | Basis | 39’313 | 44’673 | 51’079 | 58’151 | 73’650 | 112’512 | 211’091 | 394’487 |
| Beiträge, Mio. Franken | Tief | 39’313 | 43’016 | 47’326 | 51’857 | 60’516 | 79’691 | 122’639 | 192’813 |
| Beiträge, Mio. Franken | Hoch | 39’313 | 46’257 | 54’726 | 64’336 | 87’175 | 150’221 | 329’841 | 707’723 |
| Minimalrente, Franken im Monat | Basis | 1’260 | 1’305 | 1’415 | 1’495 | 1’710 | 2’240 | 3’390 | 5’165 |
| Minimalrente, Franken im Monat | Tief | 1’260 | 1’305 | 1’415 | 1’495 | 1’710 | 2’240 | 3’390 | 5’165 |
| Minimalrente, Franken im Monat | Hoch | 1’260 | 1’305 | 1’415 | 1’495 | 1’710 | 2’240 | 3’390 | 5’165 |

## Zusätzliche Parametersätze

Je Datei die Werte und die Differenz zum Ausgangsszenario. Die Rückrechnung und die Prüfung an der
Vergangenheit stehen im Kapitel «Validierung».

### alternative_mwst_real_fest

Alternative: Mehrwertsteuer nach 2040 real 1,4 Prozent. Datei `parameters/scenarios/alternative_mwst_real_fest.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 58’805 | 30’946 | −4’538 | −132’540 | −318’736 | 741’017 |
| Differenz zu «Basis» | 0 | 0 | −70 | 8’609 | 111’675 | 608’768 |
| Fonds in % der Ausgaben | 89,4 | 35,8 | −4,2 | −81,2 | −111,5 | 152,1 |
| Differenz zu «Basis» | 0,0 | 0,0 | −0,1 | 5,3 | 39,1 | 125,0 |
| Umlageergebnis, Mio. Franken | −2’043 | −3’451 | −3’155 | −2’866 | 13’380 | 67’817 |
| Differenz zu «Basis» | 0 | 0 | 20 | 770 | 3’854 | 12’345 |
| Ausgaben, Mio. Franken | 65’772 | 86’364 | 107’885 | 163’289 | 285’872 | 487’033 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |

### alternative_mwst_trend_2015_2025

Streitpunkt: Mehrwertsteuer nach 2040 mit dem Trend 2015–2025 (−0,21 % pro Jahr gegenüber den AHV-Einkommen). Datei `parameters/scenarios/alternative_mwst_trend_2015_2025.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 58’805 | 30’946 | −5’516 | −155’389 | −543’904 | −383’673 |
| Differenz zu «Basis» | 0 | 0 | −1’048 | −14’240 | −113’493 | −515’922 |
| Fonds in % der Ausgaben | 89,4 | 35,8 | −5,1 | −95,2 | −190,3 | −78,8 |
| Differenz zu «Basis» | 0,0 | 0,0 | −1,0 | −8,7 | −39,7 | −105,9 |
| Umlageergebnis, Mio. Franken | −2’043 | −3’451 | −3’358 | −4’459 | 6’532 | 47’332 |
| Differenz zu «Basis» | 0 | 0 | −183 | −823 | −2’994 | −8’140 |
| Ausgaben, Mio. Franken | 65’772 | 86’364 | 107’885 | 163’289 | 285’872 | 487’033 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |

### alternative_ohne_mwst_ab_2036

Wegfall der Mehrwertsteuer ab 2036. Datei `parameters/scenarios/alternative_ohne_mwst_ab_2036.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 58’805 | −2’988 | −142’348 | −688’291 | −2’642’844 | −6’911’630 |
| Differenz zu «Basis» | 0 | −33’935 | −137’880 | −547’142 | −2’212’433 | −7’043’879 |
| Fonds in % der Ausgaben | 89,4 | −3,5 | −131,9 | −421,5 | −924,5 | −1’419,1 |
| Differenz zu «Basis» | 0,0 | −39,3 | −127,8 | −335,1 | −773,9 | −1’446,3 |
| Umlageergebnis, Mio. Franken | −2’043 | −10’411 | −11’991 | −17’103 | −15’741 | 8’253 |
| Differenz zu «Basis» | 0 | −6’961 | −8’816 | −13’467 | −25’267 | −47’219 |
| Ausgaben, Mio. Franken | 65’772 | 86’364 | 107’885 | 163’289 | 285’872 | 487’033 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |

### alternative_rendite_minus_1

Empfindlichkeit: reale Rendite nach 2040 minus 1 Prozentpunkt. Datei `parameters/scenarios/alternative_rendite_minus_1.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 58’805 | 30’946 | −4’918 | −124’831 | −283’507 | 534’761 |
| Differenz zu «Basis» | 0 | 0 | −451 | 16’318 | 146’904 | 402’512 |
| Fonds in % der Ausgaben | 89,4 | 35,8 | −4,6 | −76,4 | −99,2 | 109,8 |
| Differenz zu «Basis» | 0,0 | 0,0 | −0,4 | 10,0 | 51,4 | 82,6 |
| Umlageergebnis, Mio. Franken | −2’043 | −3’451 | −3’175 | −3’636 | 9’526 | 55’472 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |
| Ausgaben, Mio. Franken | 65’772 | 86’364 | 107’885 | 163’289 | 285’872 | 487’033 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |

### alternative_rendite_plus_1

Empfindlichkeit: reale Rendite nach 2040 plus 1 Prozentpunkt. Datei `parameters/scenarios/alternative_rendite_plus_1.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 58’805 | 30’946 | −3’906 | −159’478 | −644’874 | −769’811 |
| Differenz zu «Basis» | 0 | 0 | 562 | −18’329 | −214’463 | −902’060 |
| Fonds in % der Ausgaben | 89,4 | 35,8 | −3,6 | −97,7 | −225,6 | −158,1 |
| Differenz zu «Basis» | 0,0 | 0,0 | 0,5 | −11,2 | −75,0 | −185,2 |
| Umlageergebnis, Mio. Franken | −2’043 | −3’451 | −3’175 | −3’636 | 9’526 | 55’472 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |
| Ausgaben, Mio. Franken | 65’772 | 86’364 | 107’885 | 163’289 | 285’872 | 487’033 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |

### alternative_uebrige_fest

Alternative: übrige Einnahmen nach 2040 nominal fest. Datei `parameters/scenarios/alternative_uebrige_fest.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 58’805 | 30’946 | −5’037 | −147’654 | −473’909 | −40’771 |
| Differenz zu «Basis» | 0 | 0 | −569 | −6’505 | −43’498 | −173’020 |
| Fonds in % der Ausgaben | 89,4 | 35,8 | −4,7 | −90,4 | −165,8 | −8,4 |
| Differenz zu «Basis» | 0,0 | 0,0 | −0,5 | −4,0 | −15,2 | −35,5 |
| Umlageergebnis, Mio. Franken | −2’043 | −3’451 | −3’270 | −3’969 | 8’589 | 53’411 |
| Differenz zu «Basis» | 0 | 0 | −95 | −333 | −937 | −2’061 |
| Ausgaben, Mio. Franken | 65’772 | 86’364 | 107’885 | 163’289 | 285’872 | 487’033 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |

### bsv_nachbau

BSV-Nachbau (bester Versuch, hält die Schwellen nicht). Datei `parameters/scenarios/bsv_nachbau.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’441 | 23’606 | −25’684 | −237’031 | −925’544 | −1’842’232 |
| Differenz zu «Basis» | −1’364 | −7’341 | −21’216 | −95’881 | −495’133 | −1’974’481 |
| Fonds in % der Ausgaben | 87,3 | 27,6 | −24,3 | −150,5 | −345,8 | −416,1 |
| Differenz zu «Basis» | −2,1 | −8,2 | −20,2 | −64,0 | −195,3 | −443,2 |
| Umlageergebnis, Mio. Franken | −2’404 | −4’159 | −4’370 | −7’174 | −912 | 26’741 |
| Differenz zu «Basis» | −361 | −708 | −1’195 | −3’538 | −10’438 | −28’731 |
| Ausgaben, Mio. Franken | 65’772 | 85’502 | 105’656 | 157’525 | 267’638 | 442’762 |
| Differenz zu «Basis» | 0 | −863 | −2’229 | −5’764 | −18’234 | −44’271 |

### geburtenrate_alternativ_basis

Geburtenrate alternativ, Referenz (Annahme: 1,28 statt 1,40). Datei `parameters/scenarios/geburtenrate_alternativ_basis.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 58’806 | 30’878 | −6’287 | −177’956 | −741’505 | −1’013’793 |
| Differenz zu «Basis» | 1 | −68 | −1’819 | −36’807 | −311’094 | −1’146’042 |
| Fonds in % der Ausgaben | 89,4 | 35,8 | −5,8 | −109,8 | −267,4 | −222,4 |
| Differenz zu «Basis» | 0,0 | −0,1 | −1,7 | −23,4 | −116,9 | −249,5 |
| Umlageergebnis, Mio. Franken | −2’044 | −3’463 | −3’567 | −5’946 | 2’694 | 45’099 |
| Differenz zu «Basis» | −1 | −12 | −392 | −2’310 | −6’832 | −10’373 |
| Ausgaben, Mio. Franken | 65’765 | 86’302 | 107’673 | 162’002 | 277’280 | 455’875 |
| Differenz zu «Basis» | −7 | −62 | −212 | −1’287 | −8’592 | −31’157 |

### geburtenrate_alternativ_hoch

Geburtenrate alternativ, hoch (Annahme: 1,40 statt 1,55). Datei `parameters/scenarios/geburtenrate_alternativ_hoch.yaml`, Ausgangsszenario «Hoch».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 61’914 | 61’663 | 100’545 | 349’576 | 1’729’715 | 8’227’492 |
| Differenz zu «Hoch» | −1 | −129 | −2’417 | −51’102 | −504’077 | −2’222’530 |
| Fonds in % der Ausgaben | 92,9 | 68,5 | 86,5 | 183,0 | 455,7 | 1’176,8 |
| Differenz zu «Hoch» | 0,0 | −0,1 | −1,9 | −24,9 | −114,6 | −216,4 |
| Umlageergebnis, Mio. Franken | −1’074 | 172 | 4’193 | 10’946 | 42’754 | 162’240 |
| Differenz zu «Hoch» | −2 | −23 | −497 | −3’466 | −14’099 | −31’818 |
| Ausgaben, Mio. Franken | 66’612 | 89’971 | 116’198 | 191’023 | 379’546 | 699’170 |
| Differenz zu «Hoch» | −9 | −77 | −273 | −1’744 | −12’127 | −50’909 |

### geburtenrate_alternativ_tief

Geburtenrate alternativ, tief (Annahme: 1,15 statt 1,26). Datei `parameters/scenarios/geburtenrate_alternativ_tief.yaml`, Ausgangsszenario «Tief».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 55’593 | −634 | −114’423 | −674’962 | −2’790’904 | −7’701’411 |
| Differenz zu «Tief» | 2 | −25 | −1’497 | −27’151 | −185’020 | −522’007 |
| Fonds in % der Ausgaben | 85,7 | −0,8 | −115,2 | −499,5 | −1’453,9 | −2’861,5 |
| Differenz zu «Tief» | 0,0 | 0,0 | −1,7 | −23,5 | −138,7 | −360,4 |
| Umlageergebnis, Mio. Franken | −3’036 | −7’185 | −11’176 | −19’892 | −21’597 | −11’362 |
| Differenz zu «Tief» | 0 | −4 | −331 | −1’548 | −2’403 | −702 |
| Ausgaben, Mio. Franken | 64’832 | 82’554 | 99’317 | 135’127 | 191’954 | 269’141 |
| Differenz zu «Tief» | −7 | −52 | −173 | −980 | −6’182 | −17’910 |

### geburtenrate_erholung

Geburtenrate mit Erholung (Annahme: 1,28 bis 1,55 im Jahr 2100). Datei `parameters/scenarios/geburtenrate_erholung.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 58’806 | 30’883 | −6’132 | −168’733 | −576’842 | 23’132 |
| Differenz zu «Basis» | 1 | −63 | −1’664 | −27’583 | −146’431 | −109’117 |
| Fonds in % der Ausgaben | 89,4 | 35,8 | −5,7 | −103,8 | −204,8 | 4,8 |
| Differenz zu «Basis» | 0,0 | −0,1 | −1,6 | −17,4 | −54,2 | −22,3 |
| Umlageergebnis, Mio. Franken | −2’044 | −3’461 | −3’525 | −5’042 | 9’773 | 68’216 |
| Differenz zu «Basis» | −1 | −11 | −350 | −1’406 | 247 | 12’744 |
| Ausgaben, Mio. Franken | 65’765 | 86’311 | 107’722 | 162’483 | 281’671 | 481’074 |
| Differenz zu «Basis» | −7 | −53 | −163 | −806 | −4’201 | −5’958 |

### lebenserwartung_bfs_periodentafeln

Vergleich: Lebenserwartung nach 2055 wie die Periodensterbetafeln 2023 des BFS. Datei `parameters/scenarios/lebenserwartung_bfs_periodentafeln.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 58’805 | 30’946 | −4’468 | −151’225 | −712’226 | −1’408’241 |
| Differenz zu «Basis» | 0 | 0 | 0 | −10’076 | −281’815 | −1’540’490 |
| Fonds in % der Ausgaben | 89,4 | 35,8 | −4,1 | −91,5 | −237,0 | −269,8 |
| Differenz zu «Basis» | 0,0 | 0,0 | 0,0 | −5,1 | −86,4 | −297,0 |
| Umlageergebnis, Mio. Franken | −2’043 | −3’451 | −3’175 | −5’164 | −1’673 | 29’195 |
| Differenz zu «Basis» | 0 | 0 | 0 | −1’528 | −11’199 | −26’277 |
| Ausgaben, Mio. Franken | 65’772 | 86’364 | 107’885 | 165’283 | 300’561 | 521’896 |
| Differenz zu «Basis» | 0 | 0 | 0 | 1’994 | 14’689 | 34’863 |

### lebenserwartung_gerade

Vergleich: Lebenserwartung nach 2075 als Gerade. Datei `parameters/scenarios/lebenserwartung_gerade.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 58’805 | 30’946 | −4’468 | −141’149 | −438’674 | 39’220 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | −8’263 | −93’029 |
| Fonds in % der Ausgaben | 89,4 | 35,8 | −4,1 | −86,4 | −153,0 | 8,0 |
| Differenz zu «Basis» | 0,0 | 0,0 | 0,0 | 0,0 | −2,5 | −19,2 |
| Umlageergebnis, Mio. Franken | −2’043 | −3’451 | −3’175 | −3’636 | 8’895 | 52’381 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | −631 | −3’091 |
| Ausgaben, Mio. Franken | 65’772 | 86’364 | 107’885 | 163’289 | 286’650 | 490’844 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 778 | 3’812 |

### lebenserwartung_uno_eurostat

Vergleich: Lebenserwartung nach 2075 plus 0,1 Jahre pro Jahr (wie UNO und Eurostat). Datei `parameters/scenarios/lebenserwartung_uno_eurostat.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 58’805 | 30’946 | −4’468 | −141’149 | −507’569 | −812’052 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | −77’158 | −944’301 |
| Fonds in % der Ausgaben | 89,4 | 35,8 | −4,1 | −86,4 | −172,4 | −154,1 |
| Differenz zu «Basis» | 0,0 | 0,0 | 0,0 | 0,0 | −21,9 | −181,3 |
| Umlageergebnis, Mio. Franken | −2’043 | −3’451 | −3’175 | −3’636 | 2’952 | 24’842 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | −6’574 | −30’630 |
| Ausgaben, Mio. Franken | 65’772 | 86’364 | 107’885 | 163’289 | 294’372 | 526’976 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 8’500 | 39’944 |

### neurente_elastizitaet_obergrenze

Streitpunkt: Neurente folgt dem Strukturfaktor stark (Elastizität 0,513 statt 0,23). Datei `parameters/scenarios/neurente_elastizitaet_obergrenze.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 58’805 | 30’946 | −5’375 | −171’661 | −791’436 | −1’719’141 |
| Differenz zu «Basis» | 0 | 0 | −907 | −30’511 | −361’025 | −1’851’390 |
| Fonds in % der Ausgaben | 89,4 | 35,8 | −5,0 | −103,2 | −263,3 | −325,1 |
| Differenz zu «Basis» | 0,0 | 0,0 | −0,8 | −16,8 | −112,7 | −352,2 |
| Umlageergebnis, Mio. Franken | −2’043 | −3’451 | −3’393 | −6’071 | −2’208 | 22’097 |
| Differenz zu «Basis» | 0 | 0 | −218 | −2’435 | −11’734 | −33’374 |
| Ausgaben, Mio. Franken | 65’772 | 86’364 | 108’157 | 166’340 | 300’576 | 528’855 |
| Differenz zu «Basis» | 0 | 0 | 273 | 3’051 | 14’704 | 41’823 |

### neurente_ohne_strukturfaktor

Streitpunkt: Neurente folgt dem Strukturfaktor nicht (Elastizität 0). Datei `parameters/scenarios/neurente_ohne_strukturfaktor.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 58’805 | 30’946 | −3’717 | −116’166 | −139’761 | 1’597’581 |
| Differenz zu «Basis» | 0 | 0 | 750 | 24’983 | 290’650 | 1’465’332 |
| Fonds in % der Ausgaben | 89,4 | 35,8 | −3,5 | −72,2 | −51,0 | 351,2 |
| Differenz zu «Basis» | 0,0 | 0,0 | 0,7 | 14,2 | 99,6 | 324,0 |
| Umlageergebnis, Mio. Franken | −2’043 | −3’451 | −2’995 | −1’654 | 18’814 | 81’106 |
| Differenz zu «Basis» | 0 | 0 | 180 | 1’982 | 9’288 | 25’634 |
| Ausgaben, Mio. Franken | 65’772 | 86’364 | 107’659 | 160’805 | 274’233 | 454’910 |
| Differenz zu «Basis» | 0 | 0 | −225 | −2’484 | −11’639 | −32’122 |

### sterblichkeit_plateau_0_5

Vergleich: Untergrenze der Sterblichkeit ab 105 Jahren 0,5 statt 0,4. Datei `parameters/scenarios/sterblichkeit_plateau_0_5.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 58’806 | 30’949 | −4’463 | −141’017 | −429’381 | 136’348 |
| Differenz zu «Basis» | 1 | 3 | 5 | 132 | 1’030 | 4’099 |
| Fonds in % der Ausgaben | 89,4 | 35,8 | −4,1 | −86,4 | −150,2 | 28,0 |
| Differenz zu «Basis» | 0,0 | 0,0 | 0,0 | 0,1 | 0,3 | 0,8 |
| Umlageergebnis, Mio. Franken | −2’043 | −3’451 | −3’174 | −3’621 | 9’549 | 55’529 |
| Differenz zu «Basis» | 0 | 0 | 1 | 15 | 23 | 57 |
| Ausgaben, Mio. Franken | 65’772 | 86’364 | 107’884 | 163’272 | 285’852 | 486’991 |
| Differenz zu «Basis» | 0 | 0 | −1 | −17 | −20 | −42 |

### strukturfaktor_auslaufen_2070

Streitpunkt: Strukturfaktor läuft bis 2070 aus. Datei `parameters/scenarios/strukturfaktor_auslaufen_2070.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 58’805 | 30’946 | −6’942 | −224’982 | −1’459’834 | −5’164’818 |
| Differenz zu «Basis» | 0 | 0 | −2’474 | −83’832 | −1’029’423 | −5’297’067 |
| Fonds in % der Ausgaben | 89,4 | 35,8 | −6,4 | −138,6 | −525,4 | −1’120,6 |
| Differenz zu «Basis» | 0,0 | 0,0 | −2,3 | −52,1 | −374,9 | −1’147,7 |
| Umlageergebnis, Mio. Franken | −2’043 | −3’451 | −3’770 | −10’665 | −24’329 | −41’343 |
| Differenz zu «Basis» | 0 | 0 | −595 | −7’029 | −33’855 | −96’815 |
| Ausgaben, Mio. Franken | 65’772 | 86’364 | 107’854 | 162’358 | 277’834 | 460’901 |
| Differenz zu «Basis» | 0 | 0 | −31 | −931 | −8’038 | −26’132 |

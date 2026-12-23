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
| Fonds, Mio. Franken | Basis | 60’359 | 57’529 | 44’015 | 25’721 | −16’419 | −183’567 | −615’175 | −483’611 |
| Fonds, Mio. Franken | Tief | 60’359 | 54’367 | 31’267 | −5’604 | −124’161 | −687’293 | −2’769’649 | −7’690’717 |
| Fonds, Mio. Franken | Hoch | 60’359 | 60’530 | 56’383 | 56’236 | 89’601 | 349’292 | 1’974’541 | 9’397’603 |
| Fonds zu Preisen von 2025, Mio. Franken | Basis | 60’359 | 55’392 | 40’323 | 22’420 | −12’956 | −118’714 | −295’165 | −172’156 |
| Fonds zu Preisen von 2025, Mio. Franken | Tief | 60’359 | 52’348 | 28’644 | −4’884 | −97’976 | −444’477 | −1’328’895 | −2’737’736 |
| Fonds zu Preisen von 2025, Mio. Franken | Hoch | 60’359 | 58’281 | 51’654 | 49’018 | 70’704 | 225’889 | 947’397 | 3’345’352 |
| Fonds in % der Ausgaben | Basis | 113,2 | 87,2 | 56,4 | 29,8 | −15,2 | −111,8 | −213,8 | −98,7 |
| Fonds in % der Ausgaben | Tief | 113,2 | 83,5 | 41,2 | −6,8 | −124,3 | −500,7 | −1’384,3 | −2’654,8 |
| Fonds in % der Ausgaben | Hoch | 113,2 | 90,8 | 70,5 | 62,5 | 77,0 | 180,7 | 502,0 | 1’247,3 |
| Umlageergebnis, Mio. Franken | Basis | 1’844 | −2’307 | −4’821 | −3’665 | −3’426 | −4’525 | 7’587 | 52’098 |
| Umlageergebnis, Mio. Franken | Tief | 1’844 | −3’300 | −7’040 | −7’422 | −11’090 | −19’285 | −20’839 | −12’992 |
| Umlageergebnis, Mio. Franken | Hoch | 1’844 | −1’349 | −2’639 | 9 | 4’423 | 13’534 | 54’495 | 189’234 |
| Ausgaben, Mio. Franken | Basis | 53’335 | 65’946 | 78’052 | 86’454 | 108’050 | 164’170 | 287’740 | 490’182 |
| Ausgaben, Mio. Franken | Tief | 53’335 | 65’117 | 75’975 | 82’855 | 99’857 | 137’275 | 200’072 | 289’692 |
| Ausgaben, Mio. Franken | Hoch | 53’335 | 66’699 | 80’011 | 89’972 | 116’412 | 193’308 | 393’300 | 753’435 |
| Einnahmen ohne Kapitalertrag, Mio. Franken | Basis | 55’179 | 63’638 | 73’231 | 82’788 | 104’625 | 159’645 | 295’327 | 542’280 |
| Einnahmen ohne Kapitalertrag, Mio. Franken | Tief | 55’179 | 61’817 | 68’935 | 75’433 | 88’767 | 117’990 | 179’233 | 276’700 |
| Einnahmen ohne Kapitalertrag, Mio. Franken | Hoch | 55’179 | 65’350 | 77’372 | 89’982 | 120’835 | 206’842 | 447’795 | 942’668 |
| Beiträge, Mio. Franken | Basis | 39’313 | 44’547 | 50’943 | 58’008 | 73’524 | 112’316 | 210’635 | 393’614 |
| Beiträge, Mio. Franken | Tief | 39’313 | 42’974 | 47’282 | 51’813 | 60’552 | 79’676 | 122’539 | 192’596 |
| Beiträge, Mio. Franken | Hoch | 39’313 | 46’042 | 54’491 | 64’089 | 86’860 | 149’760 | 328’759 | 705’516 |
| Minimalrente, Franken im Monat | Basis | 1’260 | 1’305 | 1’415 | 1’490 | 1’705 | 2’240 | 3’390 | 5’165 |
| Minimalrente, Franken im Monat | Tief | 1’260 | 1’305 | 1’415 | 1’490 | 1’705 | 2’240 | 3’390 | 5’165 |
| Minimalrente, Franken im Monat | Hoch | 1’260 | 1’305 | 1’415 | 1’490 | 1’705 | 2’240 | 3’390 | 5’165 |

## Zusätzliche Parametersätze

Je Datei die Werte und die Differenz zum Ausgangsszenario. Die Rückrechnung und die Prüfung an der
Vergangenheit stehen im Kapitel «Validierung».

### alternative_mwst_real_fest

Alternative: Mehrwertsteuer nach 2040 real 1,4 Prozent. Datei `parameters/scenarios/alternative_mwst_real_fest.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’529 | 25’721 | −16’531 | −175’361 | −504’961 | 121’099 |
| Differenz zu «Basis» | 0 | 0 | −113 | 8’206 | 110’213 | 604’711 |
| Fonds in % der Ausgaben | 87,2 | 29,8 | −15,3 | −106,8 | −175,5 | 24,7 |
| Differenz zu «Basis» | 0,0 | 0,0 | −0,1 | 5,0 | 38,3 | 123,4 |
| Umlageergebnis, Mio. Franken | −2’307 | −3’665 | −3’412 | −3’765 | 11’433 | 64’430 |
| Differenz zu «Basis» | 0 | 0 | 13 | 760 | 3’846 | 12’333 |
| Ausgaben, Mio. Franken | 65’946 | 86’454 | 108’050 | 164’170 | 287’740 | 490’182 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |

### alternative_mwst_trend_2015_2025

Streitpunkt: Mehrwertsteuer nach 2040 mit dem Trend 2015–2025 (−0,21 % pro Jahr gegenüber den AHV-Einkommen). Datei `parameters/scenarios/alternative_mwst_trend_2015_2025.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’529 | 25’721 | −17’467 | −197’820 | −728’742 | −999’780 |
| Differenz zu «Basis» | 0 | 0 | −1’049 | −14’254 | −113’568 | −516’169 |
| Fonds in % der Ausgaben | 87,2 | 29,8 | −16,2 | −120,5 | −253,3 | −204,0 |
| Differenz zu «Basis» | 0,0 | 0,0 | −1,0 | −8,7 | −39,5 | −105,3 |
| Umlageergebnis, Mio. Franken | −2’307 | −3’665 | −3’609 | −5’348 | 4’592 | 43’956 |
| Differenz zu «Basis» | 0 | 0 | −184 | −824 | −2’995 | −8’142 |
| Ausgaben, Mio. Franken | 65’946 | 86’454 | 108’050 | 164’170 | 287’740 | 490’182 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |

### alternative_ohne_mwst_ab_2036

Wegfall der Mehrwertsteuer ab 2036. Datei `parameters/scenarios/alternative_ohne_mwst_ab_2036.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’529 | −8’164 | −154’232 | −730’912 | −2’828’583 | −7’530’318 |
| Differenz zu «Basis» | 0 | −33’885 | −137’813 | −547’346 | −2’213’408 | −7’046’707 |
| Fonds in % der Ausgaben | 87,2 | −9,4 | −142,7 | −445,2 | −983,0 | −1’536,2 |
| Differenz zu «Basis» | 0,0 | −39,2 | −127,5 | −333,4 | −769,2 | −1’437,6 |
| Umlageergebnis, Mio. Franken | −2’307 | −10’626 | −12’248 | −18’002 | −17’688 | 4’867 |
| Differenz zu «Basis» | 0 | −6’961 | −8’822 | −13’477 | −25’275 | −47’231 |
| Ausgaben, Mio. Franken | 65’946 | 86’454 | 108’050 | 164’170 | 287’740 | 490’182 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |

### alternative_rendite_minus_1

Empfindlichkeit: reale Rendite nach 2040 minus 1 Prozentpunkt. Datei `parameters/scenarios/alternative_rendite_minus_1.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’529 | 25’721 | −16’503 | −183’720 | −615’548 | −484’523 |
| Differenz zu «Basis» | 0 | 0 | −84 | −153 | −373 | −911 |
| Fonds in % der Ausgaben | 87,2 | 29,8 | −15,3 | −111,9 | −213,9 | −98,8 |
| Differenz zu «Basis» | 0,0 | 0,0 | −0,1 | −0,1 | −0,1 | −0,2 |
| Umlageergebnis, Mio. Franken | −2’307 | −3’665 | −3’426 | −4’525 | 7’587 | 52’098 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |
| Ausgaben, Mio. Franken | 65’946 | 86’454 | 108’050 | 164’170 | 287’740 | 490’182 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |

### alternative_rendite_plus_1

Empfindlichkeit: reale Rendite nach 2040 plus 1 Prozentpunkt. Datei `parameters/scenarios/alternative_rendite_plus_1.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’529 | 25’721 | −16’333 | −183’412 | −614’796 | −482’686 |
| Differenz zu «Basis» | 0 | 0 | 86 | 155 | 379 | 925 |
| Fonds in % der Ausgaben | 87,2 | 29,8 | −15,1 | −111,7 | −213,7 | −98,5 |
| Differenz zu «Basis» | 0,0 | 0,0 | 0,1 | 0,1 | 0,1 | 0,2 |
| Umlageergebnis, Mio. Franken | −2’307 | −3’665 | −3’426 | −4’525 | 7’587 | 52’098 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |
| Ausgaben, Mio. Franken | 65’946 | 86’454 | 108’050 | 164’170 | 287’740 | 490’182 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |

### alternative_schuldzins_minus_1

Empfindlichkeit: Schuldzins eines negativen Fonds minus 1 Prozentpunkt. Datei `parameters/scenarios/alternative_schuldzins_minus_1.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’529 | 25’721 | −14’914 | −155’712 | −401’704 | 195’238 |
| Differenz zu «Basis» | 0 | 0 | 1’505 | 27’855 | 213’471 | 678’849 |
| Fonds in % der Ausgaben | 87,2 | 29,8 | −13,8 | −94,8 | −139,6 | 39,8 |
| Differenz zu «Basis» | 0,0 | 0,0 | 1,4 | 17,0 | 74,2 | 138,5 |
| Umlageergebnis, Mio. Franken | −2’307 | −3’665 | −3’426 | −4’525 | 7’587 | 52’098 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |
| Ausgaben, Mio. Franken | 65’946 | 86’454 | 108’050 | 164’170 | 287’740 | 490’182 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |

### alternative_schuldzins_plus_1

Empfindlichkeit: Schuldzins eines negativen Fonds plus 1 Prozentpunkt. Datei `parameters/scenarios/alternative_schuldzins_plus_1.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’529 | 25’721 | −17’993 | −216’868 | −938’005 | −1’942’286 |
| Differenz zu «Basis» | 0 | 0 | −1’574 | −33’301 | −322’830 | −1’458’674 |
| Fonds in % der Ausgaben | 87,2 | 29,8 | −16,7 | −132,1 | −326,0 | −396,2 |
| Differenz zu «Basis» | 0,0 | 0,0 | −1,5 | −20,3 | −112,2 | −297,6 |
| Umlageergebnis, Mio. Franken | −2’307 | −3’665 | −3’426 | −4’525 | 7’587 | 52’098 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |
| Ausgaben, Mio. Franken | 65’946 | 86’454 | 108’050 | 164’170 | 287’740 | 490’182 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |

### alternative_uebrige_fest

Alternative: übrige Einnahmen nach 2040 nominal fest. Datei `parameters/scenarios/alternative_uebrige_fest.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’529 | 25’721 | −16’990 | −190’092 | −658’747 | −656’836 |
| Differenz zu «Basis» | 0 | 0 | −571 | −6’525 | −43’572 | −173’225 |
| Fonds in % der Ausgaben | 87,2 | 29,8 | −15,7 | −115,8 | −228,9 | −134,0 |
| Differenz zu «Basis» | 0,0 | 0,0 | −0,5 | −4,0 | −15,1 | −35,3 |
| Umlageergebnis, Mio. Franken | −2’307 | −3’665 | −3’521 | −4’858 | 6’649 | 50’036 |
| Differenz zu «Basis» | 0 | 0 | −95 | −334 | −938 | −2’062 |
| Ausgaben, Mio. Franken | 65’946 | 86’454 | 108’050 | 164’170 | 287’740 | 490’182 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |

### bsv_nachbau

BSV-Nachbau (hält alle Schwellen gegen das BSV). Datei `parameters/scenarios/bsv_nachbau.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’065 | 22’747 | −24’284 | −218’660 | −806’691 | −1’270’093 |
| Differenz zu «Basis» | −463 | −2’973 | −7’866 | −35’093 | −191’516 | −786’482 |
| Fonds in % der Ausgaben | 86,5 | 26,4 | −22,6 | −135,2 | −287,9 | −269,5 |
| Differenz zu «Basis» | −0,7 | −3,3 | −7,4 | −23,4 | −74,1 | −170,9 |
| Umlageergebnis, Mio. Franken | −2’444 | −3’958 | −4’047 | −5’861 | 3’378 | 40’608 |
| Differenz zu «Basis» | −137 | −293 | −621 | −1’336 | −4’209 | −11’490 |
| Ausgaben, Mio. Franken | 65’943 | 86’146 | 107’360 | 161’745 | 280’193 | 471’203 |
| Differenz zu «Basis» | −2 | −308 | −690 | −2’425 | −7’548 | −18’979 |

### geburtenrate_alternativ_basis

Geburtenrate alternativ, Referenz (Annahme: 1,28 statt 1,40). Datei `parameters/scenarios/geburtenrate_alternativ_basis.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’519 | 25’411 | −19’248 | −230’332 | −1’022’273 | −2’099’345 |
| Differenz zu «Basis» | −9 | −310 | −2’829 | −46’765 | −407’098 | −1’615’734 |
| Fonds in % der Ausgaben | 87,2 | 29,4 | −17,8 | −140,6 | −361,1 | −447,6 |
| Differenz zu «Basis» | 0,0 | −0,4 | −2,6 | −28,8 | −147,3 | −349,0 |
| Umlageergebnis, Mio. Franken | −2’312 | −3’717 | −3’905 | −7’474 | −2’277 | 33’960 |
| Differenz zu «Basis» | −5 | −52 | −480 | −2’949 | −9’864 | −18’137 |
| Ausgaben, Mio. Franken | 65’945 | 86’446 | 107’995 | 163’769 | 283’096 | 468’999 |
| Differenz zu «Basis» | −1 | −8 | −55 | −401 | −4’645 | −21’183 |

### geburtenrate_alternativ_hoch

Geburtenrate alternativ, hoch (Annahme: 1,40 statt 1,55). Datei `parameters/scenarios/geburtenrate_alternativ_hoch.yaml`, Ausgangsszenario «Hoch».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 60’517 | 55’811 | 85’892 | 285’581 | 1’347’220 | 6’568’238 |
| Differenz zu «Hoch» | −12 | −424 | −3’708 | −63’711 | −627’320 | −2’829’365 |
| Fonds in % der Ausgaben | 90,7 | 62,0 | 73,8 | 148,1 | 348,1 | 913,7 |
| Differenz zu «Hoch» | 0,0 | −0,5 | −3,1 | −32,6 | −154,0 | −333,6 |
| Umlageergebnis, Mio. Franken | −1’355 | −63 | 3’808 | 9’205 | 35’941 | 144’890 |
| Differenz zu «Hoch» | −6 | −72 | −616 | −4’329 | −18’554 | −44’344 |
| Ausgaben, Mio. Franken | 66’698 | 89’963 | 116’347 | 192’781 | 387’065 | 718’850 |
| Differenz zu «Hoch» | −1 | −9 | −66 | −527 | −6’236 | −34’585 |

### geburtenrate_alternativ_tief

Geburtenrate alternativ, tief (Annahme: 1,15 statt 1,26). Datei `parameters/scenarios/geburtenrate_alternativ_tief.yaml`, Ausgangsszenario «Tief».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 54’359 | −5’842 | −126’476 | −722’322 | −3’024’884 | −8’530’591 |
| Differenz zu «Tief» | −8 | −239 | −2’314 | −35’029 | −255’235 | −839’873 |
| Fonds in % der Ausgaben | 83,5 | −7,1 | −126,7 | −527,4 | −1’539,4 | −3’074,2 |
| Differenz zu «Tief» | 0,0 | −0,3 | −2,4 | −26,7 | −155,1 | −419,4 |
| Umlageergebnis, Mio. Franken | −3’304 | −7’460 | −11’491 | −21’316 | −25’278 | −18’191 |
| Differenz zu «Tief» | −4 | −38 | −401 | −2’031 | −4’439 | −5’199 |
| Ausgaben, Mio. Franken | 65’116 | 82’847 | 99’807 | 136’957 | 196’500 | 277’487 |
| Differenz zu «Tief» | −1 | −7 | −50 | −319 | −3’572 | −12’206 |

### geburtenrate_erholung

Geburtenrate mit Erholung (Annahme: 1,28 bis 1,55 im Jahr 2100). Datei `parameters/scenarios/geburtenrate_erholung.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’519 | 25’442 | −18’886 | −218’101 | −811’655 | −750’161 |
| Differenz zu «Basis» | −9 | −279 | −2’468 | −34’535 | −196’480 | −266’550 |
| Fonds in % der Ausgaben | 87,2 | 29,4 | −17,5 | −133,1 | −285,1 | −155,2 |
| Differenz zu «Basis» | 0,0 | −0,3 | −2,3 | −21,3 | −71,3 | −56,5 |
| Umlageergebnis, Mio. Franken | −2’312 | −3’710 | −3’839 | −6’329 | 6’800 | 65’128 |
| Differenz zu «Basis» | −5 | −45 | −413 | −1’804 | −787 | 13’031 |
| Ausgaben, Mio. Franken | 65’945 | 86’447 | 108’003 | 163’887 | 284’730 | 483’496 |
| Differenz zu «Basis» | −1 | −7 | −47 | −283 | −3’010 | −6’687 |

### gutschriften_anderthalbfache_hoehe

Streitpunkt: Gutschriften ab 2027 anderthalbmal so hoch (Wirkung auf die Neurenten +50 %). Datei `parameters/scenarios/gutschriften_anderthalbfache_hoehe.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’147 | 20’695 | −33’233 | −256’081 | −914’001 | −1’416’794 |
| Differenz zu «Basis» | −382 | −5’026 | −16’814 | −72’514 | −298’826 | −933’183 |
| Fonds in % der Ausgaben | 86,4 | 23,7 | −30,4 | −153,7 | −313,1 | −285,0 |
| Differenz zu «Basis» | −0,8 | −6,0 | −15,2 | −41,9 | −99,4 | −186,4 |
| Umlageergebnis, Mio. Franken | −2’462 | −4’264 | −4’526 | −6’456 | 4’286 | 46’616 |
| Differenz zu «Basis» | −155 | −599 | −1’100 | −1’931 | −3’300 | −5’482 |
| Ausgaben, Mio. Franken | 66’139 | 87’204 | 109’429 | 166’590 | 291’876 | 497’052 |
| Differenz zu «Basis» | 194 | 751 | 1’379 | 2’420 | 4’136 | 6’870 |

### gutschriften_halbe_hoehe

Streitpunkt: Gutschriften ab 2027 halb so hoch (Wirkung auf die Neurenten −50 %). Datei `parameters/scenarios/gutschriften_halbe_hoehe.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’910 | 30’747 | 374 | −111’092 | −316’444 | 447’940 |
| Differenz zu «Basis» | 382 | 5’026 | 16’793 | 72’475 | 298’731 | 931’551 |
| Fonds in % der Ausgaben | 88,1 | 35,9 | 0,4 | −68,7 | −111,6 | 92,7 |
| Differenz zu «Basis» | 0,8 | 6,1 | 15,5 | 43,1 | 102,2 | 191,3 |
| Umlageergebnis, Mio. Franken | −2’153 | −3’066 | −2’325 | −2’594 | 10’887 | 57’580 |
| Differenz zu «Basis» | 155 | 599 | 1’100 | 1’931 | 3’300 | 5’482 |
| Ausgaben, Mio. Franken | 65’752 | 85’703 | 106’671 | 161’750 | 283’605 | 483’313 |
| Differenz zu «Basis» | −194 | −751 | −1’379 | −2’420 | −4’136 | −6’870 |

### iv_zins_1_ab_2027

Empfindlichkeit: Zins auf der Schuld der IV ab 2027 1 Prozent. Datei `parameters/scenarios/iv_zins_1_ab_2027.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’056 | 23’798 | −20’296 | −193’643 | −645’175 | −562’256 |
| Differenz zu «Basis» | −472 | −1’923 | −3’878 | −10’077 | −30’001 | −78’644 |
| Fonds in % der Ausgaben | 86,5 | 27,5 | −18,8 | −118,0 | −224,2 | −114,7 |
| Differenz zu «Basis» | −0,7 | −2,2 | −3,6 | −6,1 | −10,4 | −16,0 |
| Umlageergebnis, Mio. Franken | −2’307 | −3’665 | −3’426 | −4’525 | 7’587 | 52’098 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |
| Ausgaben, Mio. Franken | 65’946 | 86’454 | 108’050 | 164’170 | 287’740 | 490’182 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 0 | 0 |

### lebenserwartung_bfs_periodentafeln

Vergleich: Lebenserwartung nach 2055 wie die Periodensterbetafeln 2023 des BFS. Datei `parameters/scenarios/lebenserwartung_bfs_periodentafeln.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’529 | 25’721 | −16’419 | −192’808 | −888’032 | −1’985’357 |
| Differenz zu «Basis» | 0 | 0 | 0 | −9’241 | −272’857 | −1’501’746 |
| Fonds in % der Ausgaben | 87,2 | 29,8 | −15,2 | −116,1 | −293,9 | −378,6 |
| Differenz zu «Basis» | 0,0 | 0,0 | 0,0 | −4,3 | −80,1 | −280,0 |
| Umlageergebnis, Mio. Franken | −2’307 | −3’665 | −3’426 | −5’975 | −3’387 | 26’365 |
| Differenz zu «Basis» | 0 | 0 | 0 | −1’450 | −10’974 | −25’732 |
| Ausgaben, Mio. Franken | 65’946 | 86’454 | 108’050 | 166’063 | 302’138 | 524’351 |
| Differenz zu «Basis» | 0 | 0 | 0 | 1’893 | 14’397 | 34’168 |

### lebenserwartung_gerade

Vergleich: Lebenserwartung nach 2075 als Gerade. Datei `parameters/scenarios/lebenserwartung_gerade.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’529 | 25’721 | −16’419 | −183’567 | −623’075 | −574’677 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | −7’900 | −91’066 |
| Fonds in % der Ausgaben | 87,2 | 29,8 | −15,2 | −111,8 | −216,0 | −116,3 |
| Differenz zu «Basis» | 0,0 | 0,0 | 0,0 | 0,0 | −2,2 | −17,7 |
| Umlageergebnis, Mio. Franken | −2’307 | −3’665 | −3’426 | −4’525 | 6’969 | 49’041 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | −618 | −3’056 |
| Ausgaben, Mio. Franken | 65’946 | 86’454 | 108’050 | 164’170 | 288’501 | 493’951 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 761 | 3’769 |

### lebenserwartung_uno_eurostat

Vergleich: Lebenserwartung nach 2075 plus 0,1 Jahre pro Jahr (wie UNO und Eurostat). Datei `parameters/scenarios/lebenserwartung_uno_eurostat.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’529 | 25’721 | −16’419 | −183’567 | −688’424 | −1’401’247 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | −73’249 | −917’636 |
| Fonds in % der Ausgaben | 87,2 | 29,8 | −15,2 | −111,8 | −232,6 | −264,7 |
| Differenz zu «Basis» | 0,0 | 0,0 | 0,0 | 0,0 | −18,8 | −166,1 |
| Umlageergebnis, Mio. Franken | −2’307 | −3’665 | −3’426 | −4’525 | 1’212 | 22’103 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | −6’375 | −29’995 |
| Ausgaben, Mio. Franken | 65’946 | 86’454 | 108’050 | 164’170 | 295’982 | 529’308 |
| Differenz zu «Basis» | 0 | 0 | 0 | 0 | 8’242 | 39’126 |

### neurente_elastizitaet_obergrenze

Streitpunkt: Neurente folgt dem Strukturfaktor stark (Elastizität 0,513 statt 0,23). Datei `parameters/scenarios/neurente_elastizitaet_obergrenze.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’529 | 25’721 | −17’253 | −213’378 | −974’036 | −2’333’739 |
| Differenz zu «Basis» | 0 | 0 | −834 | −29’811 | −358’861 | −1’850’128 |
| Fonds in % der Ausgaben | 87,2 | 29,8 | −15,9 | −127,6 | −322,0 | −438,5 |
| Differenz zu «Basis» | 0,0 | 0,0 | −0,7 | −15,8 | −108,2 | −339,8 |
| Umlageergebnis, Mio. Franken | −2’307 | −3’665 | −3’631 | −6’935 | −4’176 | 18’545 |
| Differenz zu «Basis» | 0 | 0 | −206 | −2’410 | −11’763 | −33’552 |
| Ausgaben, Mio. Franken | 65’946 | 86’454 | 108’308 | 167’190 | 302’481 | 532’228 |
| Differenz zu «Basis» | 0 | 0 | 258 | 3’020 | 14’741 | 42’046 |

### neurente_ohne_strukturfaktor

Streitpunkt: Neurente folgt dem Strukturfaktor nicht (Elastizität 0). Datei `parameters/scenarios/neurente_ohne_strukturfaktor.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’529 | 25’721 | −15’728 | −159’153 | −326’212 | 975’722 |
| Differenz zu «Basis» | 0 | 0 | 691 | 24’414 | 288’963 | 1’459’334 |
| Fonds in % der Ausgaben | 87,2 | 29,8 | −14,6 | −98,4 | −118,2 | 213,1 |
| Differenz zu «Basis» | 0,0 | 0,0 | 0,6 | 13,4 | 95,6 | 311,8 |
| Umlageergebnis, Mio. Franken | −2’307 | −3’665 | −3’256 | −2’563 | 16’901 | 77’878 |
| Differenz zu «Basis» | 0 | 0 | 170 | 1’962 | 9’314 | 25’780 |
| Ausgaben, Mio. Franken | 65’946 | 86’454 | 107’837 | 161’711 | 276’068 | 457’876 |
| Differenz zu «Basis» | 0 | 0 | −213 | −2’459 | −11’672 | −32’306 |

### sterblichkeit_plateau_0_5

Vergleich: Untergrenze der Sterblichkeit ab 105 Jahren 0,5 statt 0,4. Datei `parameters/scenarios/sterblichkeit_plateau_0_5.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’530 | 25’724 | −16’414 | −183’436 | −614’090 | −479’174 |
| Differenz zu «Basis» | 1 | 3 | 5 | 130 | 1’085 | 4’438 |
| Fonds in % der Ausgaben | 87,2 | 29,8 | −15,2 | −111,7 | −213,4 | −97,8 |
| Differenz zu «Basis» | 0,0 | 0,0 | 0,0 | 0,1 | 0,4 | 0,9 |
| Umlageergebnis, Mio. Franken | −2’307 | −3’665 | −3’425 | −4’510 | 7’613 | 52’162 |
| Differenz zu «Basis» | 0 | 0 | 1 | 15 | 26 | 65 |
| Ausgaben, Mio. Franken | 65’945 | 86’454 | 108’050 | 164’153 | 287’717 | 490’130 |
| Differenz zu «Basis» | 0 | 0 | −1 | −17 | −23 | −52 |

### strukturfaktor_auslaufen_2070

Streitpunkt: Strukturfaktor läuft bis 2070 aus. Datei `parameters/scenarios/strukturfaktor_auslaufen_2070.yaml`, Ausgangsszenario «Basis».

| Grösse | 2030 | 2040 | 2050 | 2070 | 2100 | 2130 |
|---|---:|---:|---:|---:|---:|---:|
| Fonds, Mio. Franken | 57’529 | 25’721 | −18’883 | −267’052 | −1’638’990 | −5’746’449 |
| Differenz zu «Basis» | 0 | 0 | −2’464 | −83’485 | −1’023’815 | −5’262’838 |
| Fonds in % der Ausgaben | 87,2 | 29,8 | −17,5 | −163,6 | −586,0 | −1’238,6 |
| Differenz zu «Basis» | 0,0 | 0,0 | −2,3 | −51,8 | −372,2 | −1’140,0 |
| Umlageergebnis, Mio. Franken | −2’307 | −3’665 | −4’020 | −11’546 | −26’176 | −44’374 |
| Differenz zu «Basis» | 0 | 0 | −594 | −7’021 | −33’762 | −96’472 |
| Ausgaben, Mio. Franken | 65’946 | 86’454 | 108’022 | 163’258 | 279’709 | 463’932 |
| Differenz zu «Basis» | 0 | 0 | −28 | −912 | −8’031 | −26’250 |

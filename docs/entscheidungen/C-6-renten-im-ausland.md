# C-6 Renten im Ausland

Teil von [C Leistungen](README.md#c-leistungen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Altersrenten an Personen mit Wohnsitz im Ausland: Sie fehlen in der
Bevölkerung des BFS, und der Würfel nach Alter zählt nur die Renten in der Schweiz. Das Modell schreibt sie im Verhältnis zu den Renten in der
Schweiz fort und verknüpft sie nach 2040 mit den Grenzgängerinnen und Grenzgängern, die heute Beiträge zahlen. Ändert
eine Einstellung die Wanderung, nehmen die zusätzlich Ausgewanderten ihre Ansprüche mit.

<a id="c-6-1"></a>

## C-6.1 Verhältnis zu den Renten in der Schweiz

**Frage:** Wie entwickeln sich die Altersrenten im Ausland bis 2040 und danach?

**Entscheid:** Rentensumme und Zahl der Altersrenten im Ausland folgen je Geschlecht dem Verhältnis zu jenen in der
Schweiz, mit dem Trend der Jahre ab 2015 bis 2040, danach bleibt das Verhältnis fest.

1. Verhältnis im Dezember 2025: Rentensumme 0,194 (Männer) und 0,133 (Frauen), Zahl 0,543 und 0,374.
2. Trend als Ausgleichsgerade ([Entscheid C-3.6 (Wie Trends gerechnet werden)](C-3-hoehe-der-altersrenten.md#c-3-6)):
   Rentensumme +0,0018 und +0,0002, Zahl −0,0032 und −0,0032 pro Jahr; Männer 2015 bis 2025, Frauen 2015 bis 2024.
3. Ab 2041 kommt der Zuschlag für die Grenzgänger dazu
   ([Entscheid C-6.2 (Zuschlag für Grenzgänger ab 2041)](C-6-renten-im-ausland.md#c-6-2)).
4. Die Zahl der Renten im Ausland treibt die Hinterlassenen- und Kinderrenten im Ausland und ergibt die ausgewiesene
   Durchschnittsrente.
5. Ändert eine Einstellung die Ein- oder Auswanderungen, gilt das Verhältnis für die Bevölkerung mit der Wanderung des
   Szenarios; die übrigen Ausgewanderten zählen einzeln
   ([Entscheid C-6.5 (Ansprüche der Ausgewanderten)](C-6-renten-im-ausland.md#c-6-5)).

**Begründung:** Personen mit Wohnsitz im Ausland fehlen in der Bevölkerung des BFS, und einen Würfel (eine Datentabelle des BFS) nach
Alter gibt es nur für den Wohnsitz Schweiz. Nach Einzelalter stehen auch die Renten im Ausland in einem Auszug des Rentenregisters, den das BSV dem Code
seines Basismodells beilegt. Das Modell nutzt diese Daten nicht, weil ihre Weitergabe nicht geklärt ist, und rechnet darum keinen eigenen Zu- und
Abgang nach Alter. Im Verhältnis zu den Renten in der Schweiz folgen sie deren Bevölkerung, Referenzalter und
Minimalrente. Das Verhältnis ist aber nicht fest: Bei den Männern stieg das Verhältnis der Rentensummen seit zehn
Jahren, von 0,1751 (2015) auf 0,1944 (2025). Ein festes Verhältnis schnitte diesen Anstieg ab. Die Zahl der Renten
im Ausland wächst langsamer als in der Schweiz, ihre Höhe schneller. Das BSV schreibt, sein neues Modell rechne kurz-
und mittelfristig mit höheren Rentensummen, unter anderem weil es die Renten ins Ausland umfassender abbilde; auch das
spricht dagegen, den Anstieg abzuschneiden. Die KOF der ETH Zürich rechnet mit weniger. Bei denselben Annahmen wachsen die Altersrenten im
Ausland dort von 2023 bis 2040 um 70 Prozent, im Modell um 109 (Kapitel «Validierung», Abschnitt «Vergleich mit zwei externen Modellen»).

Der Trend endet 2040, am Horizont der Finanzperspektiven des BSV, wie bei der Neurente
([Entscheid C-3.5 (Neurente bis 2040)](C-3-hoehe-der-altersrenten.md#c-3-5)): Ein linearer Trend ohne Ende ist nicht
haltbar. Bei den Frauen kommt die Steigung aus den Jahren bis 2024, weil AHV 21 den Bestand 2025 senkt und das Modell
diese Wirkung selbst rechnet; der beobachtete Wert 2025 ist der Startwert.

**Quellen:**

- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten nach Rententyp und Wohnsitz), Fundstelle: Würfel
  px-x-1305000000_101, Rententyp «Altersrente», Wohnsitzstaat «Ausland» und «Schweiz», Anzahl Renten und Rentensumme
  nach Geschlecht, 2015 bis 2025.
- `bsv_fp_2026_veraenderungsanalyse` (BSV, AHV-Finanzperspektiven 2026 gegenüber 2025), Fundstelle: S. 3 (höhere
  Rentensummen, unter anderem durch die umfassendere Abbildung der Renten ins Ausland).
- `bfs_ahv_renten_alter` (BFS, AHV-Renten in der Schweiz nach Alter), Fundstelle: Hinweis im Quellenverzeichnis (kein
  Würfel nach Alter für Renten im Ausland).
- `bsv_basismodell_2025_code` (BSV, Code zum Basismodell), Fundstelle: Ordner data/input. Nur als Verweis, ohne Zahl daraus.
- `kof_2024_parsimonious_model` (KOF ETH Zürich für das BSV, A Parsimonious Model of AHV Expenditures), Fundstelle: S. 27, Abbildung 10
  (Altersrenten im Ausland +70,4 Prozent von 2023 bis 2040, zu laufenden Preisen).

**Verworfene Alternativen:**

- Festes Verhältnis von 2025, für die Rentensumme oder für Rentensumme und Zahl: schnitte die Entwicklung der letzten
  zehn Jahre ab; Wirkung unten.
- Eigener Zu- und Abgang nach Alter: Er stützte sich auf Daten, die das Repo nicht weitergeben darf (siehe Begründung).
- Beitragsdauer der Personen im Ausland aus ihren Jahren in der Schweiz: Teil der Regel über die Aufenthaltsjahre, die
  die vorab festgelegte Rückrechnung verfehlt hat
  ([Entscheid C-3.5 (Neurente bis 2040)](C-3-hoehe-der-altersrenten.md#c-3-5)).
- Trend ohne Ende: nicht haltbar.

**Wirkung:** Mit der Rentensumme im festen Verhältnis lägen die Ausgaben 2040, 2070 und 2130 um 1,09, 1,12 und 1,13
Prozent tiefer, und 12 von 15 Jahren lägen innerhalb ±1 Prozent neben dem BSV; mit Rentensumme und Zahl im festen
Verhältnis um 0,92, 0,94 und 0,97 Prozent tiefer, 13 von 15 Jahren (Methodenbericht, Kapitel «Leistungen», Tabelle der
Alternativen; gerechnet von `uv run ahv build-docs`). Die Wirkung eines anderen Endjahrs steht in
[Entscheid C-3.5 (Neurente bis 2040)](C-3-hoehe-der-altersrenten.md#c-3-5).

**Im Modell:** Parameter `abroad_pension_ratio_trend_men`, `abroad_pension_ratio_trend_women`,
`abroad_pension_count_ratio_trend_men`, `abroad_pension_count_ratio_trend_women` (Annahmen, `set_by: KI (Claude)`,
[Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)](Q-2-parameter.md#q-2-9)), `pension_trend_last_year`,
`old_age_pensions_abroad_men`, `old_age_pensions_abroad_women`, `old_age_pension_sum_abroad_men`,
`old_age_pension_sum_abroad_women`. Gleichung `@eq-ausland` im Kapitel «Leistungen». Code:
`src/ahv_model/benefits/abroad.py`, Funktion `pensions_abroad`; `src/ahv_model/benefits/pension_level.py`, Funktion
`trend_then_constant`.

**Regler:** ja: Trends der Rentensumme (−0,005 bis 0,005 pro Jahr), Trends der Zahl (−0,01 bis 0,01 pro Jahr),
`pension_trend_last_year` (2025 bis 2100).

**Geprüft:** `tests/test_benefits_model.py` (`test_pensions_abroad_follow_those_in_switzerland`); `tests/test_hindcast.py`
(`test_trends_by_the_rule_of_the_base_case_reproduce_the_base_case`); `tests/test_benefits_docs.py`
(`test_alternatives_move_the_expenditure_in_the_expected_direction`); `tests/test_external_models.py`
(`test_the_pensions_abroad_make_the_difference_to_the_kof`); Nachrechnung der Steigungen in den
Beschreibungen der Parameter.

**Festgelegt von:** der KI (Claude).

<a id="c-6-2"></a>

## C-6.2 Zuschlag für Grenzgänger ab 2041

**Frage:** Wie wirken die Grenzgängerinnen und Grenzgänger, die heute Beiträge zahlen, auf die Renten im Ausland?

**Entscheid:** Ab 2041 erhöhen sich Rentensumme und Zahl der Altersrenten im Ausland um jene in der Schweiz mal den
Anstieg des Anteils der Grenzgänger am Erwerbsvolumen seit 2040, um $L$ Jahre verzögert.

1. $\Delta Z^{\text{A}}_s(t) = Z^{\text{CH}}_s(t)\,\bigl(s(t - L) - s(2040 - L)\bigr)$ für $t > 2040$, mit
   $s(t) = \sum_s \varphi_s(t)\,G_s(t) / \sum_s V_s(t)$.
2. Vor 2025 setzt der beobachtete Anteil der Grenzgänger an den Erwerbstätigen die Reihe fort, auf den Anteil des
   Modells 2025 skaliert ([Entscheid C-6.4 (Reihe der Grenzgänger ab 1991)](C-6-renten-im-ausland.md#c-6-4)).
3. Sinkt der Anteil, ist der Zuschlag negativ.
4. $L$ folgt [Entscheid C-6.3 (Abstand zwischen Grenzarbeit und Rente)](C-6-renten-im-ausland.md#c-6-3).

**Begründung:** Grenzgängerinnen und Grenzgänger zahlen Beiträge und beziehen später Teilrenten im Ausland. Die Rente
wächst mit Beitragsjahren und Einkommen (Art. 29bis und 29quater AHVG), und der Erwerb gibt ihnen dasselbe Einkommen
je Vollzeitstelle wie den übrigen Erwerbstätigen
([Entscheid B-3.1 (Grenzgängerinnen und Grenzgänger)](B-3-grenzgaenger-und-kurzaufenthalter.md#b-3-1)). Ein Anteil
$s$ an der Beitragsbasis wird darum $L$ Jahre später ein gleich grosser Anteil an den Renten. Das BSV berücksichtigt
das Szenario des BFS zu den Grenzgängern auch für die Renten im Ausland, nennt aber keine Formel.

Keine Doppelzählung: Die Regel bis 2040 (Verhältnis mit dem Trend 2015–2025) enthält die Grenzgänger, die bis 2040 in
Rente gehen, also den Stand bis $s(2040 - L)$. Der Zuschlag zählt nur den Anstieg danach. Er enthält sie aber nur so
weit, wie der Trend 2015–2025 sie schon zeigt. Wer 2026 bis 2040 in Rente geht, hat mit $L$ = 34 um die Jahre 1992
bis 2006 gearbeitet. Der Anteil der Grenzgänger an den Erwerbstätigen lag 1992 bei 4,29 Prozent, 1999 mit 3,40
Prozent am tiefsten und 2006 bei 4,38 Prozent; über das Fenster änderte er sich um +0,09 Prozentpunkte. Ein Anstieg,
den weder Trend noch Zuschlag zählen, ist darum klein.

Grenzen: Die Formel nimmt einen festen Abstand statt einer Verteilung über die Beitragsjahre; jede Schwankung der
Reihe kehrt $L$ Jahre später als kleiner Sprung wieder. Sie setzt den Anstieg auf die Renten in der Schweiz an; auf
alle Altersrenten bezogen wäre der Zuschlag rund ein Fünftel grösser. Nach 2055 bleibt die Zahl der Grenzgänger fest,
der Anteil ändert sich dann mit dem Erwerbsvolumen. Das steht als Streitpunkt im Kapitel «Unklarheiten und
Streitpunkte» ([Entscheid L-3.4 (Unklarheiten und Streitpunkte)](L-3-sensitivitaet-und-unsicherheit.md#l-3-4)).

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 29bis und 29quater (Rente aus Beitragsjahren und durchschnittlichem
  Jahreseinkommen).
- `bsv_hintergrund_referenzalter_2026` (BSV, Hintergrunddokument zur Methodik einer Referenzaltererhöhung),
  Fundstelle: S. 5, Fussnote 3 (Datenbasis der Renten im Ausland, Szenario der Grenzgänger).
- `bfs_ets_erwerbstaetige_aufenthaltsstatus` (BFS, Erwerbstätige nach Aufenthaltsstatus), Fundstelle: Blatt
  «Jahreswerte», Grenzgänger und Erwerbstätige 1991 bis 2025.
- `bfs_szenarien_2025_grenzgaenger` (BFS, Szenarien der Grenzgänger 2025–2055), Fundstelle: Würfel
  px-x-0301000000_104 (Grenzgänger des Erwerbs).

**Verworfene Alternativen:**

- Kohortenmodell aus der Grenzgängerstatistik nach Altersklassen: Die Daten beginnen erst 1999, und die
  Altersstruktur nach 2025 wäre fest angenommen.
- Anstieg seit 2025 ohne Verzögerung: fehlte die Welle 2000 bis 2025, die 2030 bis 2060 in Rente geht, und zählte
  doppelt mit dem Trend.
- Keine Verknüpfung, Renten im Ausland nur über den Trend: übersähe den Anstieg der Grenzgänger im Szenario des BFS,
  den auch das BSV verwendet.

**Wirkung:** Der Zuschlag macht im Referenzszenario 2070 3,0, 2080 3,6 und 2100 4,1 Prozent der Ausgaben aus
(Methodenbericht, Kapitel «Unklarheiten und Streitpunkte», Abschnitt «Renten im Ausland und Grenzgänger»; gerechnet von
`uv run ahv build-docs`). Die Wirkung des Abstands $L$ steht in
[Entscheid C-6.3 (Abstand zwischen Grenzarbeit und Rente)](C-6-renten-im-ausland.md#c-6-3).

**Im Modell:** Parameter `commuter_pension_lag`, `pension_trend_last_year`, `cross_border_commuters_men`,
`cross_border_commuters_women`; Tabellen `cross_border_commuters_observed`, `employed_persons_observed`. Methodenbericht,
Kapitel «Leistungen», Abschnitt «Altersrenten ins Ausland» (Gleichung `@eq-grenzgaenger`). Code:
`src/ahv_model/benefits/abroad.py`, Funktionen `commuter_share`, `share_with_history`, `commuter_supplement`,
`observed_commuter_share` und `pensions_abroad`. Jahrestabelle, Spalten `commuter_share` und
`old_age_pensions_abroad_commuters`.

**Regler:** über $L$ (`commuter_pension_lag`, 15 bis 40 Jahre) und das letzte Jahr der Trends
(`pension_trend_last_year`, 2025 bis 2100).

**Geprüft:** `tests/test_benefits_survivors.py` (`test_commuter_share_weights_the_commuters_with_the_fte_per_person`,
`test_share_before_the_base_year_is_the_observed_share_scaled_to_the_model`,
`test_commuter_supplement_adds_the_rise_of_the_lagged_share_after_the_trend`,
`test_commuter_supplement_is_negative_when_the_share_falls`,
`test_commuters_change_the_pensions_abroad_only_after_the_trend`).

**Festgelegt von:** der KI (Claude).

<a id="c-6-3"></a>

## C-6.3 Abstand zwischen Grenzarbeit und Rente

**Frage:** Wie viele Jahre liegen im Mittel zwischen einem Beitrag und der Rente, die daraus im Ausland gezahlt wird
($L$)?

**Entscheid:** $L$ ist das mittlere Alter der Altersrenten minus das mittlere Alter der Erwerbspersonen im
Basisjahr, auf ganze Jahre gerundet, heute 34 Jahre, mit einem Regler von 15 bis 40 Jahren.

1. $L = \operatorname{round}(\bar A_R - \bar A_E)$.
2. $\bar A_R$: Altersrenten in der Schweiz im Dezember 2025 ab 65 Jahren, Männer und Frauen zusammen: 75,65 Jahre.
3. $\bar A_E$: Erwerbspersonen der Wohnbevölkerung Ende 2025 von 15 bis 84 Jahren, Männer und Frauen zusammen
   (Bevölkerung mal Erwerbsquote): 42,01 Jahre.
4. Alter in vollendeten Jahren am Jahresende, gewichtet mit der Zahl der Personen. Gerundet, nicht abgeschnitten.

**Begründung:** $L$ ist der mittlere Abstand zwischen dem Jahr eines Beitrags und dem Jahr der Rentenzahlung. Ein
Beitrag entsteht im Mittel beim Alter der Erwerbstätigen, die Rente wird im Mittel beim Alter der Rentnerinnen und
Rentner gezahlt; die Differenz ist der Abstand. Die Regel ist festgelegt, bevor ihr Ergebnis bekannt ist, damit $L$
nicht nach seiner Wirkung gewählt wird. Genauer wären amtliche Alter: das mittlere Alter der Altersrenten im Ausland
und jenes der Grenzgängerinnen und Grenzgänger. Die Renten im Ausland nach Alter stehen aber in keiner Quelle, die das
Repo weitergeben darf ([Entscheid C-6.1](C-6-renten-im-ausland.md#c-6-1)). Die Grenzgängerstatistik nach Altersklassen hat die Nutzungsbedingung «OPEN-BY-ASK»; ihre Originaldatei darf
nicht weitergegeben werden und liegt darum nicht im Repo, und eine Rechnung daraus liesse sich im Repo nicht
nachprüfen. Darum gilt die Ersatzrechnung aus den Daten des Modells im Basisjahr: 75,65 − 42,01 = 33,64, gerundet 34
Jahre (`scripts/abstand_grenzgaenger.py`). Eine grobe Faltung von Beitragskarriere und Rentendauer kam auf einen
ähnlichen Abstand; sie hat keinen Code im Repo und ist darum nicht nachprüfbar. Sie war nur eine Probe: Wiche sie ab,
gälte trotzdem die Regel.

Eine runde Zahl ohne Herleitung (etwa 25 Jahre) hätte mehr Gewicht, als sie trägt: Mit $L$ = 25 lägen die
Arbeitsjahre der Neurentner 2026 bis 2040 in den Jahren 2001 bis 2015, in denen der Anteil der Grenzgänger um 2,37
Prozentpunkte stieg; die Lücke zwischen Trend und Zuschlag
([Entscheid C-6.2 (Zuschlag für Grenzgänger ab 2041)](C-6-renten-im-ausland.md#c-6-2)) wäre gross. Alle Werte zu
$L$ im Methodenbericht stehen als Variablen, die das Modell rechnet. Der Regler reicht von 15 bis 40 Jahren; mit
$L$ = 40 und dem letzten Trendjahr 2040 greift die Regel auf das Jahr 2000, das in der beobachteten Reihe liegt.

**Quellen:**

- `bfs_ahv_renten_alter` (BFS, AHV-Renten in der Schweiz nach Alter), Fundstelle: Würfel px-x-1305000000_103, Anzahl
  Renten, Altersrenten, Dezember 2025, Alter 65 bis 99 und 100 Jahre und mehr.
- `bfs_szenarien_2025_erwerbsbevoelkerung` (BFS, Szenarien der Erwerbsbevölkerung), Fundstelle: Würfel
  px-x-0301000000_101, Erwerbsquoten 2025 nach Alter und Geschlecht (Tabelle `labour_force_participation`).
- `bfs_grenzgaengerstatistik` (BFS, Grenzgänger nach Altersklasse), Fundstelle: Altersklassen; Originaldatei nicht
  weitergebbar und nicht im Repo, darum nicht für die Regel verwendet.
- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 29bis und 29quater.

**Verworfene Alternativen:**

- $L$ = 25 Jahre als runde Zahl: ohne Herleitung; die Lücke zum Trend wäre gross.
- Amtliche Alter der Renten im Ausland und der Grenzgänger: liegen im Repo nicht vor und wären darum nicht
  nachprüfbar.
- Regler nur bis 35 Jahre: [Entscheid C-6.4 (Reihe der Grenzgänger ab 1991)](C-6-renten-im-ausland.md#c-6-4).
- Abschneiden statt Runden: verschöbe $L$ systematisch nach unten.

**Wirkung:** Im Referenzszenario, in Prozent der Ausgaben: mit $L$ = 15 ein Umlageergebnis 2070 und 2130 von −1,8 und
13,2 und ein Fonds von −90 und 123, mit $L$ = 40 −2,9 und 10,0 und ein Fonds von −111 und −134, gegen −2,8 und 10,6 und
einen Fonds von −112 und −99 im Basisfall (Methodenbericht, Kapitel «Unklarheiten und Streitpunkte», Tabelle der
Varianten im Abschnitt «Renten im Ausland und Grenzgänger»). In der Sensitivität ändert $L$ = 15 den Fonds 2130 um
+221,6 und $L$ = 40 um −35,8 Prozentpunkte einer Jahresausgabe (Tabelle «Wirkung der Alternativen»; beides gerechnet
von `uv run ahv build-docs`). Der Zuschlag wächst mit $L$ nicht gleichmässig, weil der Anteil nicht jedes Jahr gleich
stark stieg.

**Im Modell:** Parameter `commuter_pension_lag` (Annahme, `set_by: KI (Claude)`); Bandbreite `commuter_pension_lag` in
`parameters/sensitivity.yaml`. Code: `src/ahv_model/benefits/abroad.py`, Funktionen `lag_ages` und
`mean_age`; Skript `scripts/abstand_grenzgaenger.py`, Funktionen `mean_ages` und `lag`.

**Regler:** ja, `commuter_pension_lag` (15 bis 40 Jahre, ganze Jahre); dieselbe Spanne ist die Bandbreite der
Sensitivität ([Entscheid L-3.1 (Bandbreiten der Sensitivität)](L-3-sensitivitaet-und-unsicherheit.md#l-3-1)).

**Geprüft:** `tests/test_benefits_survivors.py` (`test_the_lag_is_rounded_to_whole_years`,
`test_the_range_of_the_lag_is_its_slider`, `test_the_lag_of_the_commuters_is_that_of_its_rule`,
`test_mean_age_counts_persons_by_age`); `tests/test_longterm.py`
(`test_the_variants_of_the_lag_run_over_its_slider_without_its_value`,
`test_the_text_names_the_lag_only_through_variables`).

**Festgelegt von:** der KI (Claude).

<a id="c-6-4"></a>

## C-6.4 Reihe der Grenzgänger ab 1991

**Frage:** Ab welchem Jahr reicht die beobachtete Reihe der Grenzgänger, und was gilt, wenn eine Einstellung davor
greift?

**Entscheid:** Der beobachtete Anteil der Grenzgänger an den Erwerbstätigen beginnt 1991, und greift eine Einstellung
vor diesen Beginn, bricht der Lauf mit einer Meldung ab.

1. Grenzgänger und Erwerbstätige kommen aus derselben Tabelle des BFS (Blatt «Jahreswerte», 1991 bis 2025).
2. Das letzte Trendjahr $T$ minus $L$ muss mindestens 1991 sein; sonst bricht der Lauf ab, statt einen Randwert
   festzuhalten.
3. Brüche der Reihe stehen im Kapitel «Unklarheiten und Streitpunkte».

**Begründung:** Bei einem Abstand von 34 Jahren entscheidet die Geschichte der Grenzgänger ab etwa 1990 über die
Renten im Ausland nach 2040. Wie weit die Daten zurückreichen, ist damit selbst eine Annahme mit Wirkung. Die
Erwerbstätigenstatistik des BFS führt Grenzgänger und Erwerbstätige seit 1991 in derselben Tabelle. Mehr Jahre aus
derselben Quelle mit derselben Formel sind keine Anpassung an die Vergangenheit. Für $L$ bis 35 Jahre und $T$ = 2040
greift die Regel nur auf Jahre ab 2005; ein Test zeigt, dass diese Ergebnisse von den Jahren davor unabhängig sind.
Erst ab $L$ = 36 und für frühere Trendjahre (2030, 2035) zählen die Jahre vor 2005, und dann mit beobachteten Werten.
Das Modell hält nie still einen Randwert fest: Greift eine Einstellung vor 1991, bricht es mit einer Meldung ab.

Die Quelle nennt drei Wechsel der Methode (Fussnoten 2, 4 und 5 des Blatts «Jahreswerte»). Die Revision der Gewichte
der SAKE 2010 und die Definition der Erwerbstätigen nach IESS 2021 hat das BFS zurückgerechnet. Die Grenzgänger zählt
es bis zum ersten Quartal 1995 nach dem Zentralen Ausländerregister, danach nach der Grenzgängerstatistik; das ist
nicht zurückgerechnet. Im zweiten und dritten Quartal 1995 sank der Anteil um je rund 0,1 Prozentpunkte, so viel wie
im zweiten und dritten Quartal 1993. Ein Bruch nach unten von bis zu rund 0,15 Prozentpunkten ist darum möglich; ohne
ihn wäre die Änderung im Fenster 1992 bis 2006 höchstens so viel grösser und die Lücke zwischen Trend und Zuschlag
weiter klein.

**Quellen:**

- `bfs_ets_erwerbstaetige_aufenthaltsstatus` (BFS, Erwerbstätige nach Geschlecht, Nationalität und
  Aufenthaltsstatus), Fundstelle: Blatt «Jahreswerte», Jahresdurchschnitte 1991 bis 2025 (Spalten B bis AJ), Zeilen
  der Erwerbstätigen und der Grenzgänger, Fussnoten 2, 4 und 5; Blatt «Quartalswerte» (Quartale 1993 und 1995).

**Verworfene Alternativen:**

- Reihe ab 2005 und davor den ersten Wert festhalten: friert still auf einem Randwert ein.
- Regler von $L$ nur bis 35 Jahre: liesse Daten derselben Quelle ungenutzt.
- Vor 1991 einen Randwert festhalten: still falsch; der Lauf bricht stattdessen ab.

**Wirkung:** Für $L$ bis 35 Jahre und $T$ = 2040 keine. Mit $L$ = 40 liest der Zuschlag die beobachteten Jahre bis
2000 zurück; der Fonds 2130 liegt dann bei −134 statt −99 Prozent der Ausgaben (Methodenbericht, Kapitel «Unklarheiten
und Streitpunkte», Tabelle der Varianten im Abschnitt «Renten im Ausland und Grenzgänger»; gerechnet von
`uv run ahv build-docs`).

**Im Modell:** Tabellen `cross_border_commuters_observed`, `employed_persons_observed`. Code:
`src/ahv_model/benefits/abroad.py`, Funktionen `observed_commuter_share`, `share_with_history` und
`commuter_supplement` (Abbruch, wenn $T - L$ vor dem ersten Jahr der Reihe liegt).

**Regler:** nein; die Reihe ist Statistik. Sie wirkt über $L$ und $T$.

**Geprüft:** `tests/test_benefits_survivors.py` (`test_commuter_supplement_stops_before_the_observed_years`,
`test_a_slider_pair_that_reaches_before_the_series_stops_the_run`); `tests/test_longterm.py`
(`test_every_value_of_the_lag_slider_reads_the_observed_series`,
`test_the_series_from_1991_leaves_every_result_of_a_lag_up_to_35_as_it_was`).

**Festgelegt von:** der KI (Claude).

<a id="c-6-5"></a>

## C-6.5 Ansprüche der Ausgewanderten

**Frage:** Was geschieht mit den Renten im Ausland, wenn eine eigene Einstellung die Aus- oder Einwanderung ändert?

**Entscheid:** Wer zusätzlich auswandert, nimmt seinen Anspruch auf die AHV-Rente mit; das Modell führt diese Ansprüche
nach Geschlecht und Jahrgang und zählt sie zu den Renten im Ausland, die es mit der Wanderung des Szenarios gäbe.

1. Die Renten nach [Entscheid C-6.1 (Verhältnis zu den Renten in der Schweiz)](C-6-renten-im-ausland.md#c-6-1) und
   [Entscheid C-6.2 (Zuschlag für Grenzgänger ab 2041)](C-6-renten-im-ausland.md#c-6-2) folgen der Bevölkerung mit den
   Ein- und Auswanderungen des Szenarios. Alle anderen Einstellungen gelten auch dort.
2. Anspruch einer Person, die mit dem Alter $a$ geht: $\varphi(a) = \lambda \min(\max(a - 21, 0), 44) / 44$ einer vollen
   Laufbahn, mit $\lambda$ = 0,38. Mit einem anderen Referenzalter ist eine volle Laufbahn so viel länger oder kürzer, bei 66 sind es 45 Jahre.
3. Gezählt wird der Unterschied zu den Auswanderungen des Szenarios, je Alter und Geschlecht. Gehen weniger, fehlen
   ihre Ansprüche.
4. Die Ansprüche sterben mit der Sterblichkeit der Schweiz und werden zur Rente wie jene ihres Jahrgangs in der Schweiz:
   gleiches Referenzalter, gleiche Rentenhöhe, 13. Altersrente. Eine Reform wirkt darum auch auf sie.
5. Die Zahl der Renten im Ausland steigt im gleichen Verhältnis wie ihre Summe.
6. In den Szenarien «Referenz», «tief» und «hoch» gibt es keinen Unterschied; sie rechnen bitgleich wie ohne diese
   Regel.

Gilt ab Version 2.0. Vorher folgten die Renten im Ausland immer den Renten in der Schweiz: Mehr Auswanderung senkte sie,
statt sie zu erhöhen.

**Begründung:** Der Anspruch bleibt nach dem Wegzug bestehen, bei Ausländern aber nur mit einem Abkommen. Ohne Abkommen gibt es keine Rente im
Ausland, die AHV zahlt die Beiträge auf Antrag zurück (Art. 18 Abs. 2 und 3 AHVG). Die Rente hängt von den Beitragsjahren und vom Einkommen ab (Art. 29bis und
29quater AHVG), und fehlende Jahre kürzen sie (Art. 38 AHVG). Die Regel von C-6.1 passt zu den Zahlen des BFS, weil das Verhältnis an
den Renten im Ausland gemessen ist. Bei einer anderen Auswanderung stimmt sie nicht: Dieselben Personen fehlen später in
der Schweiz und sind im Ausland mehr.

Eine Person mit dem Alter $a$ hat höchstens $a - 21$ Beitragsjahre, weil die Zählung am 1. Januar nach dem 20. Geburtstag beginnt
(Art. 29bis AHVG). Wie viele davon Ausgewanderte wirklich haben, ist nicht veröffentlicht. $\lambda$ fasst zusammen, was sie verringert: kurze
Aufenthalte, Rückkehr in die Schweiz, zurückbezahlte Beiträge und Staaten ohne Abkommen. Der Wert folgt aus amtlichen Zahlen
mit einer Regel, die vor der Wirkung auf den Fonds feststand (`scripts/anspruch_ausgewanderte.py`):

| Dezember | Renten im Ausland, umgerechnet auf Schweizer Durchschnittsrenten | davon Grenzgänger | mögliche Beitragsjahre der Ausgewanderten ab 65, in vollen Laufbahnen | $\lambda$ |
|---|---|---|---|---|
| 2025 | 291 600 | 82 900 | 551 500 | 0,38 |
| 2015 | 226 800 | 69 200 | 412 800 | 0,38 |

Die Grenzgänger zählen wie in C-6.2: ihr Anteil am Erwerbsvolumen 34 Jahre früher mal die Renten in der Schweiz (für 2015 der
Anteil von 1991, dem ersten Jahr der Reihe). Die Auswanderungen nach Alter kennt das BFS ab 1981; davor gilt das Mittel der Jahre 1981 bis 1985.

Zwei Gegenproben, die in den Wert nicht eingehen: Das Jahr 2015 gibt dasselbe $\lambda$. Und im Basisfall betragen die Renten im Ausland 2100
23,6 Prozent jener in der Schweiz (aus dem Trend 2015 bis 2025); die Ansprüche aller Ausgewanderten seit 2026 geben
14,3 Prozent, die Grenzgänger 10,3 Prozent, zusammen 24,6 Prozent. Die Ansprüche zählen dabei wie im Modell, je Alter und Geschlecht mit
der Bezugsquote und der Rente in der Schweiz. Das Skript rechnet beide Gegenproben (Funktionen `derivation` und `cross_check`).

Zusätzliche Einwanderung erhöht die Renten im Ausland nicht von selbst. Wer kommt und bleibt, bezieht seine Rente in der Schweiz; wer wieder geht,
zählt als Auswanderung. Weil die Zahl der Auswanderungen fest ist
([Entscheid A-1.5 (Wanderung brutto statt netto)](A-1-fortschreibung-der-bevoelkerung.md#a-1-5)), gehört zu mehr
Zuwanderung meist auch eine höhere Auswanderung. Die Karte sagt es.

Grenzen: $\lambda$ gilt für alle Alter gleich; bei jungen Ausgewanderten ist er eher zu hoch, bei Pensionierten eher zu tief. Er enthält auch
Renten von Saisonniers und Kurzaufenthaltern, die nie zur ständigen Wohnbevölkerung zählten und darum nicht in den Auswanderungen stehen. Zieht man sie ab wie die
Grenzgänger, ist $\lambda$ 0,29. Das ist eher die untere Grenze, weil viele von ihnen später die Niederlassung bekamen. Die
Sterblichkeit im Ausland gilt wie in der Schweiz. Das Modell unterscheidet nicht nach Staatsangehörigkeit. Wie viele Beitragsjahre den
zusätzlich Gewanderten insgesamt fehlen oder bleiben, regelt seit Version 2.0
[Entscheid C-6.6](C-6-renten-im-ausland.md#c-6-6). $\lambda$ sagt nur noch, welcher Teil davon im Ausland ausbezahlt wird.

**Quellen:**

- `bfs_demografische_bilanz_alter` (BFS, Demografische Bilanz nach Alter), Fundstelle: Würfel px-x-0102020000_103,
  Auswanderung, Todesfall und Bestand nach Geschlecht und Alter, 1981 bis 2025.
- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten nach Rententyp und Wohnsitz), Fundstelle: Würfel
  px-x-1305000000_101, Altersrente, Wohnsitzstaat «Ausland» und «Schweiz», Anzahl und Rentensumme, Dezember 2015 und 2025.
- `bfs_ets_erwerbstaetige_aufenthaltsstatus` (BFS, Erwerbstätige nach Aufenthaltsstatus), Fundstelle: Blatt
  «Jahreswerte», Grenzgänger und Erwerbstätige 1991 und 2025.
- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 29bis (Beitragsjahre), Art. 29quater (Einkommen), Art. 38 (Teilrente), Art. 18 Abs. 2
  und 3 (Ausländer ohne Abkommen, Rückvergütung).

**Verworfene Alternativen:**

- Renten im Ausland immer im Verhältnis zu jenen in der Schweiz (bis Version 1.0): Mehr Auswanderung senkte sie und liess den Fonds auf
  lange Sicht steigen.
- Alle Renten im Ausland aus einem Kohortenmodell, auch im Basisfall: Der Bestand am Anfang stützte sich auf Daten, die das Repo nicht
  weitergeben darf (C-6.1). Der Basisfall verlöre die Messung.
- Volle mögliche Beitragsjahre ($\lambda$ = 1): gäbe für 2025 mehr als doppelt so viele Renten im Ausland wie gezählt.
- Beitragsjahre nach der Dauer des Aufenthalts: Die Verlaufsdaten des BFS dazu sind Einzeldaten und nicht offen.
- Getrennt nach Staatsangehörigkeit: Das Modell kennt sie in der Bevölkerung nicht.
- Ohne Abzug der Grenzgänger: Sie haben nie in der Schweiz gewohnt und stehen nicht in den Auswanderungen; $\lambda$ wäre mit 0,53 zu hoch.

**Wirkung:** Keine auf Basis, «tief» und «hoch» (bitgleich). Mit anderen Auswanderungen, die gleitend bis 2055 erreicht sind (Fonds in Prozent der
Ausgaben, zusammen mit [Entscheid C-6.6](C-6-renten-im-ausland.md#c-6-6)):

| Auswanderungen pro Jahr | Fonds 2040 | Fonds 2070 | Fonds 2100 | Fonds 2130 | Renten im Ausland 2070, Mrd. Franken |
|---|---|---|---|---|---|
| 60’000 | 38,5 | 147,6 | 496,4 | 1’129,4 | 19,6 |
| 120’000 (Referenz) | 29,8 | −111,8 | −213,8 | −98,7 | 25,6 |
| 180’000 | 4,2 | −460,7 | −1’324,4 | −2’506,4 | 32,2 |

Mehr Auswanderung verschlechtert den Fonds in jedem Jahr. Der Grund: Die Beiträge der Ausgewanderten fehlen sofort, ihre Renten
fallen nur zum Teil weg. Mit 180’000 Auswanderungen sinken die Beiträge 2130 um 39,7 Prozent, die Ausgaben um 28,3 Prozent. Am Wert von
$\lambda$ hängt wenig: Mit 0,29 steht der Fonds 2070 bei 180’000 Auswanderungen bei −459, mit 0,5 (oberes Ende) bei −463 Prozent.
So späte Zahlen zeigen, wohin eine Einstellung führt, sie sind keine Prognose.

**Im Modell:** Parameter `emigrant_claim_share` (Annahme, `set_by: KI (Claude)`,
[Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)](Q-2-parameter.md#q-2-9)). Gleichungen
@eq-anspruch-ausgewanderte und @eq-renten-ausgewanderte im Kapitel «Leistungen». Code:
`src/ahv_model/benefits/emigrants.py`; `src/ahv_model/benefits/abroad.py`, Funktion `with_emigrants`;
`src/ahv_model/demography/__init__.py`, Funktion `population_with_scenario_migration`; Skript
`scripts/anspruch_ausgewanderte.py`. Jahrestabelle, Spalte `old_age_pensions_abroad_emigrants`. Hinweis
`karte.hinweis.emigration` auf der Karte der Auswanderungen.

**Regler:** `emigrant_claim_share` (0,2 bis 0,5), nur für Szenariodateien und den Rechenkern; die Webseite bietet ihn
nicht an, weil er im Basisfall nichts ändert. Über 0,5 fehlten in «tief» ohne jede Auswanderung mehr Ansprüche, als es
Renten im Ausland gibt.

**Geprüft:** `tests/test_emigrants.py` (Handbeispiele der zwei Gleichungen, Wert und Gegenproben von $\lambda$, Richtung mit 60’000, 120’000 und
180’000 Auswanderungen, Ränder); `tests/test_rechenblatt.py` (zweites Rechenblatt mit mehr, ohne und mit weniger Wanderung).

**Festgelegt von:** der KI (Claude).

<a id="c-6-6"></a>

## C-6.6 Beitragsjahre der zusätzlich Gewanderten

**Frage:** Um wie viel ändern sich die Renten, wenn mehr oder weniger Personen ein- oder auswandern als im Szenario?

**Entscheid:** Die Renten ändern sich um die Beitragsjahre, die zusätzlich oder weniger bezahlt werden. Wer mit 35 geht,
nimmt 30 Beitragsjahre weg, wer mit 70 geht, keines. Das steht als eigener Posten in den Altersrenten.

1. Eine mittlere Rente in der Schweiz steht für 41,8 Beitragsjahre. Mit einem anderen Referenzalter zählen die Jahre bis dorthin: Bei 66
   sind es 42,8, und wer mit 35 geht, nimmt 31 davon weg. Es gilt das Referenzalter des Jahrgangs.
2. Verglichen wird mit einem Lauf, in dem alle wandern wie im Szenario, bei gleicher Geburtenziffer und gleicher Sterblichkeit.
   Seine Auswanderung folgt den Ziffern des Szenarios, nicht einer festen Zahl.
3. Die Regel gilt für jede Einstellung, die Wanderung, Geburtenziffer oder Lebenserwartung ändert.
4. Modul A bleibt, wie es ist: Bei anderer Geburtenziffer wandern gleich viele Personen aus, wie beim BFS.

_Gilt ab Version 2.0._ Vorher zählte jede zusätzlich gewanderte Person mit einer ganzen mittleren Rente. Am 23. Dezember 2026 ist
Punkt 1 ergänzt: Bis dahin zählte das Modell die Jahre auch mit einem anderen Referenzalter nur bis 65.

**Begründung:** Ohne diese Regel fällt in der Schweiz eine ganze mittlere Rente weg, wenn jemand geht, und im Ausland kommen
38 Prozent der möglichen Beitragsjahre zurück ([Entscheid C-6.5](C-6-renten-im-ausland.md#c-6-5)). Diese 38 Prozent beschreiben alle
Ausgewanderten seit 1961, viele davon waren nur kurz hier. Beides zusammen passt nicht: Mit 35 Jahren fielen 0,84 statt 0,68 einer Laufbahn
weg. Wer erst mit 70 wegzieht, verlöre 62 Prozent der Rente, obwohl kein Beitragsjahr fehlt. Die Beiträge vor dem Wegzug sind in beiden Welten
gleich, wegfallen können nur die Jahre danach. Genau diese Jahre streicht auch das Modul der Beiträge. Bei der Einwanderung
ist es umgekehrt: Wer mit 35 kommt, bringt 30 Beitragsjahre und nicht eine ganze mittlere Laufbahn. Gleich rechnet der Forschungsbericht des BSV zu
Migration und Sozialversicherungen: Die Rente wächst bis zum 44. Beitragsjahr im selben Verhältnis wie die Zahl der Beitragsjahre. Für die Summe der
Renten zählt darum nur, wie viele Beitragsjahre es sind, und nicht, auf wie viele Personen sie sich verteilen (S. 34).

Bei weniger Geburten bleiben die 120’000 Auswanderungen des Szenarios stehen. Weil es weniger Kinder gibt, gehen mehr
Erwachsene. So rechnet auch das BFS in seinen Varianten. Ohne diese Regel nähmen diese Erwachsenen gar nichts mit.

Eine Zählung der gelebten Beitragsjahre aus den zwei Bevölkerungen, ohne diese Formel, gibt dieselben Zahlen, bis etwa 2090.
Danach zählt das Modell zusätzlich hier Geborene als Durchschnittsrente statt mit vollen 44 Beitragsjahren. Die Altersrenten 2130
sind bei der Geburtenziffer 1,0 darum rund 2,5 Prozentpunkte zu hoch.

**Quellen:**

- `bfs_szenarien_2025_einzelalter` (BFS, Würfel px-x-0104000000_102), Auswanderungen nach Alter in den Varianten.
- `bsv_altersrenten_uebersicht_2024` (BSV), Tabelle T3: 80,6 Prozent Vollrenten, daraus 0,95 der vollen Beitragsdauer.
- `ahvg_2026` (AHVG), Art. 29bis und Art. 38.
- `bsv_migration_sozialversicherungen_2023` (Favre, Föllmi, Zweimüller für das BSV, Forschungsbericht 06/23), S. 34.

**Verworfene Alternativen:**

- Die Beitragsjahre bei den Renten im Ausland buchen: Bei wenig Auswanderung würden diese negativ.
- Die Zahl der Auswanderungen bei weniger Geburten senken: weicht von den Varianten des BFS ab.
- Nur die Auswanderung berichtigen: Bewegen sich Ein- und Auswanderung gemeinsam, heben sich die zwei
  Fehler zum Teil auf. Behebt man nur einen, wird das Ergebnis schlechter.

**Wirkung:** «Referenz», «tief» und «hoch» bleiben gleich. Mehr Auswanderung schadet dem Fonds stärker und mehr Einwanderung
nützt ihm mehr als ohne diese Regel. Eine tiefere Geburtenziffer schadet etwas stärker. Fonds in Prozent der Ausgaben, in Klammern ohne diese Regel
(`migration_by_contribution_years` = 0):

| Einstellung | Fonds 2040 | Fonds 2070 |
|---|---|---|
| 180’000 Auswanderungen, erreicht 2055 | 4,2 (11,7) | −460,7 (−348,8) |
| 200’000 Einwanderungen, erreicht 2055 | 56,7 (52,6) | 151,3 (82,5) |
| Geburtenziffer bleibt bei 1,28 | 29,4 (29,6) | −140,6 (−133,6) |

Die Jahre bis zum Referenzalter statt bis 65 zu zählen, ändert nur Läufe, in denen beides anders ist, die Wanderung und das Referenzalter. Mit
Referenzalter 66 ab 2026 und 120’000 Einwanderungen, erreicht 2055, liegt der Fonds 2070 darum um 0,9 Punkte höher, 2040 fast gleich.

**Im Modell:** Parameter `resident_contribution_years` und Schalter `migration_by_contribution_years`. Gleichungen
`@eq-beitragsjahre-anteil`, `@eq-beitragsjahre-wanderung` und `@eq-vergleichslauf` im Kapitel «Leistungen». Code
`src/ahv_model/benefits/emigrants.py` und `src/ahv_model/demography/__init__.py`, Funktion `population_for_comparison`.
Spalte `old_age_pensions_migration`.

**Regler:** nein; Ein- und Auswanderung und Geburtenziffer haben eigene Regler.

**Geprüft:** `tests/test_migration_years.py`, `tests/test_contribution_years.py`
(`test_a_migrant_misses_the_years_up_to_the_reference_age_of_the_cohort`) und zwei Hebel in `tests/test_rechenblatt.py`.

**Festgelegt von:** der KI (Claude).

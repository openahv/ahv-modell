# D-3 Kennzahlen

Teil von [D Finanzen](README.md#d-finanzen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Neben den Beträgen in Franken weist das Modell Kennzahlen aus, die
Jahre, Szenarien und Reformen vergleichbar machen. Diese Seite legt fest, welche es gibt und wie sie definiert sind.

<a id="d-3-1"></a>

## D-3.1 Kennzahlen

**Frage:** Welche Kennzahlen weist das Modell neben den Beträgen aus, und wie sind sie definiert?

**Entscheid:** Das Modell weist sechs Kennzahlen aus, je an einer Stelle definiert: Fonds und Umlageergebnis in Prozent
der Ausgaben, Erwerbstätige je Altersrente, den Altersquotienten wie beim Bundesamt für Statistik sowie die nötigen
zusätzlichen Lohn- und Mehrwertsteuerprozente.

1. Altersquotient: Personen ab 65 Jahren je 100 Personen von 20 bis 64 Jahren.
2. Nötige zusätzliche Lohnprozente: $\Delta\tau(t) = -100\, U(t) / \bigl(\kappa_C\, L(t)\bigr)$; nötige zusätzliche
   Mehrwertsteuerprozente: $\Delta p(t) = -U(t) / Y^{\text{P}}(t)$. Beide sind positiv, wenn Geld fehlt.
3. Keine Kennzahl auf Vorrat: Die Wirkung auf das Budget eines Medianhaushalts rechnet das Modell nicht. Sie gehört zu den
   Reformmodulen.

**Begründung:** Der Fonds in Prozent der Ausgaben, $100\,F(t)/A(t)$, misst den Fonds an der Grösse, die das Gesetz
nennt: In der Regel soll er nicht unter eine Jahresausgabe sinken (Art. 107 Abs. 3 AHVG), also nicht unter 100 Prozent.
Das Umlageergebnis in Prozent der Ausgaben ist die Einheit, in der auch die Prüfschwelle gegen das BSV misst
([Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](D-4-abgleich-mit-dem-bsv.md#d-4-1)). Erwerbstätige je
Altersrente zählen die Erwerbspersonen mit Beiträgen und die Grenzgänger je Altersrente in der Schweiz und im Ausland;
die Zahl zeigt, wie viele Beitragszahlende eine Rente tragen.

Der Altersquotient folgt genau der Definition des BFS. Auf die Bevölkerung des BFS angewandt, gibt er dessen Indikator
wieder; Abweichungen zeigen nur, dass die Bevölkerung des Modells abweicht. Eine eigene Abgrenzung, etwa ab dem
Referenzalter, wäre mit den Zahlen des BFS nicht vergleichbar.

Die nötigen Lohnprozente sagen, um wie viele Prozentpunkte der Beitragssatz steigen müsste, damit das Umlageergebnis
null wäre. Sie rechnen mit dem Kalibrierungsfaktor der Beiträge, weil ein zusätzliches Lohnprozent so viel bringt wie
die heutigen Beiträge je Prozent. Wegen $\kappa_C L = C / \tau$ hängen sie nur von den Beiträgen und vom Beitragssatz ab,
nicht davon, welches AHV-pflichtige Einkommen 2025 gilt. Die nötigen Mehrwertsteuerprozente teilen die Lücke durch den
Ertrag eines Prozentpunktes ([Entscheid D-1.2 (Mehrwertsteuer bis 2040)](D-1-einnahmen.md#d-1-2)). Die Spalte des BSV
«Umlageergebnis in MWST-Punkten» ist dieselbe Grösse mit umgekehrtem Vorzeichen.

Jede Kennzahl ist eine Funktion an einer Stelle; Grafiken, Webseite, Bericht und Tests rufen dieselbe auf
([Entscheid G-3.1 (Ein Rechenkern)](G-3-technik-und-aufbau.md#g-3-1)). Definitionen ohne Verwendung gibt es nicht,
weil ungenutzter Code ungeprüft bleibt.

**Quellen:**

- `ahvg_2026` (AHVG), Art. 107 Abs. 3: Richtgrösse von einer Jahresausgabe.
- `bfs_szenarien_2025_indikatoren` (BFS, Bevölkerungswachstum und Bevölkerungsindikatoren nach Szenario-Variante),
  Beobachtungseinheit «Altersquotient».
- `bsv_fp_2026_geltende_ordnung_nominal` (BSV, Finanzperspektiven zu laufenden Preisen), Blatt «Referenzszenario»,
  Spalte «Umlageergebnis in MWST-Punkten».

**Verworfene Alternativen:**

- Ein Altersquotient mit eigener Abgrenzung (etwa ab dem Referenzalter): nicht mit dem Indikator des BFS vergleichbar.
- Lohnprozente ohne den Kalibrierungsfaktor: hingen vom AHV-pflichtigen Einkommen 2025 ab, das nicht genau zu den
  Beiträgen passt ([Entscheid B-4.3 (Kalibrierungsfaktor der Beiträge)](B-4-beitraege.md#b-4-3)).
- Weitere Kennzahlen auf Vorrat: ungeprüfter Code ohne Verwendung.

**Wirkung:** Kennzahlen ändern keine Beträge. Im Basisfall beträgt der Fonds 113,2 Prozent der Ausgaben 2025, 29,8
Prozent 2040 und −98,7 Prozent 2130 ([Kernzahlen der Läufe](kernzahlen.md)).

**Im Modell:** Code `src/ahv_model/finance/indicators.py`, Funktionen `fund_ratio`, `pay_as_you_go_share`,
`workers_per_pensioner`, `old_age_dependency_ratio`, `required_contribution_points` und `required_vat_points`;
Kapitel «Finanzierung und Fonds», Abschnitt «Kennzahlen». Parameter: keiner eigens; die Lohnprozente lesen
`contribution_calibration`.

**Regler:** nein, das sind Definitionen.

**Geprüft:** `tests/test_finance.py` (`test_indicators_follow_their_formulas`, `test_pay_as_you_go_share_by_hand`,
`test_workers_per_pensioner_by_hand`, `test_key_quantities_of_the_sensitivity_are_columns_of_the_yearly_table`).

**Festgelegt von:** der KI (Claude). Die Definition des Altersquotienten ist die des BFS.

<a id="d-3-2"></a>

## D-3.2 Finanzierungsbedarf und Wert eines Punktes

**Frage:** Was heisst ein zusätzlicher Mehrwertsteuer-Punkt oder ein zusätzliches Lohnprozent, und wie rechnet die Webseite
daraus den Finanzierungsbedarf?

**Entscheid:** Ein Mehrwertsteuer-Punkt hebt alle Sätze im Verhältnis (Normalsatz plus 1 Punkt), ein Lohnprozent den
Beitragssatz um 1 Punkt, und der Bedarf ist der feste Zusatz ab einem Startjahr, mit dem der Fonds im Zieljahr das Ziel
trifft.

1. Voreinstellung: ab 2030, Ziel 100 Prozent einer Jahresausgabe Ende 2050; beide Jahre sind einstellbar.
2. Jede Möglichkeit (Mehrwertsteuer oder Lohnbeitrag) genügt allein.
3. Der Zusatz kommt ab dem Startjahr zu dem dazu, was schon eingestellt ist. Eine eigene Erhöhung bleibt, wie sie ist, und die Grenze
   ihres Reglers gilt für den Zusatz nicht.
4. Der Zusatz trägt Zins wie der übrige Fonds. Auf Vermögen fallen Verwaltungskosten an, auf Schuld nicht
   ([Entscheid D-2.6](D-2-fonds-und-anlageergebnis.md#d-2-6)). Darum rechnet das Modell weitere Läufe, bis der Fonds das Ziel auf 0,01
   Prozentpunkte trifft. Bestätigt kein Lauf die Zahl, zeigt die Webseite keine.

**Begründung:** Das Modell teilt die Mehrwertsteuer der AHV durch ihre 1,4 Punkte ([Entscheid D-1.2 (Mehrwertsteuer bis
2040)](D-1-einnahmen.md#d-1-2)). Diese Punkte entstanden mit den tieferen Sätzen zusammen: 1999 stieg der Normalsatz für die AHV um
1 Punkt, der reduzierte Satz um 0,3 und der Sondersatz um 0,5; 2024 waren es 0,4 und je 0,1 Punkte. Ein Punkt des Modells ist darum eine Erhöhung aller Sätze im
Verhältnis, wie sie auch der Bundesrat in der Vernehmlassung zu AHV 2030 vorschlägt (0,7 Punkte beim Normalsatz, 0,2 beim
reduzierten Satz, 0,4 beim Sondersatz).

Ob der Punkt richtig gross ist, zeigen amtliche Zahlen, die das Modell nicht als Eingabe hat:

| Grösse (Jahr 2040, Preise von 2024) | Bundesrat und BSV | Modell | Abweichung |
|---|---:|---:|---:|
| 0,9 Punkte Mehrwertsteuer | 3’870 Mio. Franken | 3’893 | +0,6 % |
| 0,7 Punkte Mehrwertsteuer | 3’010 | 3’028 | +0,6 % |
| 0,3 Punkte Beitragssatz | 1’730 | 1’740 | +0,6 % |
| 0,2 Punkte Beitragssatz | 1’150 | 1’160 | +0,9 % |

Auch der Bedarf selbst lässt sich prüfen. Variante 3b hebt den Fonds 2040 beim BSV um 61 Punkte einer Jahresausgabe, von 35 auf 96
Prozent: 0,9 Punkte Mehrwertsteuer ab 2031 und weitere Beiträge von rund 600 Mio. Franken pro Jahr. Dieselben Massnahmen heben ihn im
Modell um 60,5 Punkte, von 29,8 auf 90,2 Prozent.

Der Stand ohne Massnahmen ist eine andere Frage. Die 35 Prozent sind der ältere amtliche Stand (BSV, 19.12.2025). In den neusten
Finanzperspektiven (2.7.2026, neues Modell des BSV) steht der Fonds
2040 ohne Massnahmen bei 23 Prozent, das Modell liegt also 6 Prozentpunkte darüber. Woher der Abstand kommt, zeigt die Überleitung
([Entscheid D-4.4](D-4-abgleich-mit-dem-bsv.md#d-4-4)): Beiträge und Ausgaben weichen jedes Jahr um höchstens rund 1 Prozent ab. Die Beiträge liegen aber
fast immer darüber und die Ausgaben bis 2036 darunter, und beides hebt den Fonds. Wer den Bedarf gegen den neusten Stand des BSV rechnen will, braucht darum mehr: rund 6 Prozentpunkte des Fonds 2040 zusätzlich.

Steigt nur der Normalsatz, bringt ein Punkt weniger. Die abgelehnte Vorlage vom 19. Juni 2026 erhöhte den Normalsatz um
0,4 Punkte und liess den reduzierten Satz; das BSV rechnet dafür 2030 mit 1’470 Mio. Franken, also 3’675 Mio. je Punkt
statt 3’867 im Modell (−5 Prozent). Mit einer solchen Erhöhung wäre der Bedarf in Punkten rund 5 Prozent höher. Die
Webseite sagt das unter «Details».

**Quellen:**

- `bsv_ahv2030_erlaeuternder_bericht_2026` (Erläuternder Bericht zu AHV 2030 vom 20.5.2026), S. 104, Tabelle 4: Ertrag der
  Finanzierungsmassnahmen 2040 und Stand des Fonds; S. 106: Sätze der proportionalen Erhöhung; S. 136: Fonds ohne
  Massnahmen; S. 145: Massnahmen je Jahr; S. 147: Fonds mit Variante 3b.
- `bsv_fp_2026_finanzierung_13_nominal` (BSV, Finanzperspektiven mit Finanzierung der 13. Altersrente), Blatt «Massnahmen
  Fin 13 rente NOM», Zelle C17: Ertrag der Erhöhung um 0,4 Punkte, 2030.
- `mwst_anhebung_ahv_2020` (Bundesbeschluss über die Anhebung der Mehrwertsteuersätze für die AHV), Art. 1, und `bv_2024`
  (Bundesverfassung), Art. 130 Abs. 3ter, S. 47: Punkte je Satz.
- `bbl_2026_1757` (Bundesbeschluss über die Zusatzfinanzierung der AHV), S. 1: 0,4 Punkte beim Normalsatz, 0,2 beim
  Sondersatz.

**Verworfene Alternativen:**

- Ein Punkt nur auf dem Normalsatz: weicht von der Art ab, wie die AHV ihre Punkte bisher bekam und wie der Bundesrat sie
  vorschlägt; der Unterschied steht als Hinweis auf der Seite.
- Den Ertrag eines Punktes an die Tabelle des Berichts eichen: Dann prüfte die Tabelle nichts mehr.
- Immer nur ein Lauf mit gerader Hochrechnung: falsch, sobald Vermögen und Schuld verschieden rentieren oder kosten
  ([Entscheid D-2.5 (Negativer Fonds)](D-2-fonds-und-anlageergebnis.md#d-2-5)).

**Wirkung:** Keine auf die Ergebnisse. Im Basisfall braucht es ab 2030 0,89 Punkte Mehrwertsteuer oder 0,66 Punkte
Beitragssatz, damit der Fonds Ende 2050 bei 100 Prozent liegt; ab 2031 mit Ziel Ende 2040 sind es 1,21 oder 0,89 Punkte
(`web_export.financing_need`).

**Im Modell:** Code `src/ahv_model/web_export.py`, Funktion `financing_need`; Kapitel «Finanzierung und Fonds», Abschnitt
«Finanzierungsbedarf für die Webseite».

**Regler:** nein; Start- und Zieljahr stellt die Webseite unter «Details» ein.

**Geprüft:** `tests/test_finance.py` (`test_a_vat_point_and_a_contribution_point_bring_what_the_bsv_says`,
`test_a_point_of_the_standard_rate_alone_brings_five_percent_less`,
`test_the_measures_of_variant_3b_lift_the_fund_as_in_the_report_on_ahv_2030`); `tests/test_web_export.py`
(`test_the_financing_need_hits_the_target_in_a_run_of_its_own`,
`test_the_fund_is_a_straight_line_in_the_points_only_while_it_has_money`).

**Festgelegt von:** der KI (Claude).

<!--plattform-->
<a id="d-3-3"></a>

## D-3.3 Wer zahlt?

**Frage:** Wie zeigt die Plattform für Fachleute, wer bei einem Vorschlag wie viel mehr zahlt?

**Entscheid:** Fünf Gruppen und «Übriges» teilen die Änderung des Umlageergebnisses gegenüber dem geltenden Recht ohne Rest
unter sich auf: als Durchschnitt pro Jahr für 2030 bis 2050 und für 2051 bis 2070, zu Preisen von 2025.

1. In jedem Lauf hat jede Gruppe $g$ einen Teil $T_g(t)$ am Umlageergebnis $U(t)$, und zusammen ergeben sie es:

   | Gruppe | Teil am Umlageergebnis |
   |---|---|
   | Arbeitnehmende | $a\,C$ mit $a = \tau_{\text{AN}} / (\tau_{\text{AN}} + \tau_{\text{AG}})$, dem Anteil ihres Satzes am ganzen Beitragssatz |
   | Arbeitgeber | $(1 - a)\,C$ |
   | Bund | $E^{\text{Bund}} - M$, der Bundesbeitrag ohne das, was er selbst von der Mehrwertsteuer für die AHV erhält |
   | Konsum | $E^{\text{MWST}} + M$, die ganze Mehrwertsteuer für die AHV |
   | Pensionierte | $-(A - K + R)$, also alles, was die AHV auszahlt, ohne die zwei Töpfe |
   | Übriges | Spielbankenabgabe und Regress, dazu $-K + R$ |

   $C$ sind die Beiträge, $A$ die Ausgaben, $K$ die Einlagen der AHV in die zwei Töpfe und $R$ die Renten, die ein Topf
   an ihrer Stelle zahlt. $M$ ist der Teil des Demografieprozents, der an den Bund statt an die AHV geht. Seit 2020 ist er
   null.
2. Was eine Gruppe mehr zahlt, ist ihr Teil im Lauf mit dem Vorschlag minus ihr Teil im Lauf mit geltendem Recht, beide im
   selben Szenario und jeder mit seinem eigenen Preisindex. Minus heisst entlastet.
3. Was Bund und Kantone wegen eines Topfs neben der AHV mehr oder weniger zahlen, steht daneben und zählt nicht zur Summe,
   denn es läuft nicht über die Rechnung der AHV. Es sind ihre eigenen Einlagen ohne das, was der Solidaritätsfonds ihnen
   bei den Ergänzungsleistungen abnimmt.
4. Beide Zeiträume stehen immer nebeneinander, für den ganzen Vorschlag und für jede Massnahme allein. Die Wirkung auf den
   Fonds steht für Ende 2050 und Ende 2070 daneben.
5. Massnahmen sind die Regler des Gesetzes und die zwei Töpfe, so wie ein Gesetz sie festlegen würde. Jede andere Einstellung
   ist eine Annahme der Person, auch Rendite, Teuerung und Kosten eines Topfs. Annahmen bekommen einen eigenen Lauf und
   zählen hier nicht mit, damit alle Vorschläge auf denselben stehen.

**Begründung:** Jeder Vorschlag verteilt eine Last. Wer nur den Fonds sieht, sieht nicht, bei wem sie liegt. Das
Umlageergebnis eignet sich als Mass, weil es genau die Einnahmen und Ausgaben eines Jahres enthält. Darum geht die Rechnung
für jede Kombination von Reglern auf, und das Modell braucht keine Formel mehr als vorher
([Entscheid G-3.1 (Ein Rechenkern)](G-3-technik-und-aufbau.md#g-3-1)). Der Zins des Fonds fehlt, denn ihn zahlt keine der
Gruppen. Er steht bei der Wirkung auf den Fonds
([Entscheid L-3.5 (Wirkung je Einstellung und Zusammenwirken)](L-3-sensitivitaet-und-unsicherheit.md#l-3-5)).

*Wer überweist, trägt nicht immer.* Die Angabe sagt, von wem das Geld kommt. Einen Teil des Beitrags der Arbeitgeber tragen mit
der Zeit die Angestellten über den Lohn, und ein Teil der Mehrwertsteuer bleibt bei den Firmen. Wie viel, ist unter
Fachleuten umstritten. Die Plattform sagt das neben den Zahlen.

*Selbstständige und Nichterwerbstätige* zahlen ihren Beitrag allein. Das Modell rechnet sie im Basisfall nicht getrennt
([Entscheid B-4.1 (Beiträge aus den AHV-pflichtigen Einkommen)](B-4-beitraege.md#b-4-1)), darum stehen auch ihre Beiträge je
zur Hälfte bei Arbeitnehmenden und Arbeitgebern. Von ihnen kommen 5,4 Prozent der Beiträge. Steigt der Beitragssatz um 0,4
Punkte, stehen deshalb rund 60 Millionen Franken pro Jahr zu viel bei den Arbeitgebern, von 1,2 Milliarden.

*Pensionierte* umfasst alles, was die AHV weniger auszahlt. Dazu gehört auch die Rente, die jemand wegen eines höheren
Rentenalters später bezieht. Die Beiträge aus der längeren Arbeit stehen dagegen bei Arbeitnehmenden und Arbeitgebern, obwohl
ihr Satz gleich bleibt. Dort steht auch, was ein anderer Freibetrag für Menschen ändert, die nach dem Rentenalter arbeiten.

*Die Mehrwertsteuer* zahlt der Konsum, gleich wohin sie fliesst. Ginge das Demografieprozent ab 2030 ganz an den Bund, fehlten
der AHV rund 4,3 Milliarden Franken pro Jahr. Der Konsum zahlte aber gleich viel, und der Bund hätte so viel mehr.

*Die zwei Töpfe* stehen bei «Übriges». Beim Beispiel «Kapital pro Geburt» der Webseite zahlt die AHV von 2030 bis 2050 im Mittel
2,9 Milliarden Franken pro Jahr ein. Stünde das bei den Pensionierten, sähe es aus, als bekämen sie so viel mehr Rente. Und
speist der Bund den Topf für 30’000 Franken pro Geburt direkt, zahlt er 2,5 Milliarden pro Jahr, die in der Rechnung der AHV
nirgends vorkommen.

*Zwei Zeiträume.* Mit einem einzigen Zeitraum bis 2050 stünde bei einer Steuer, die erst 2051 beginnt, überall null. Lohnbeiträge
von je 4,55 Prozent und 1,9 Punkte Mehrwertsteuer ab 2051 kosten danach aber 5,8 Milliarden pro Jahr. Ein Durchschnitt über
zwanzig Jahre hängt zudem nicht daran, ob die Renten im gewählten Jahr gerade angepasst werden
([Entscheid C-4.1 (Zeitpunkt und Auslöser der Anpassung)](C-4-rentenanpassung.md#c-4-1)).

**Quellen:**

- `ahvg_2026` (AHVG), Art. 5 Abs. 1, Art. 13 und Art. 103: Sätze der Arbeitnehmenden und der Arbeitgeber, Beitrag des Bundes.
- `compenswiss_geschaeftsbericht_2025` (compenswiss, Geschäftsbericht 2025), S. 72, Zeile «Persönliche Beiträge»: was
  Selbstständige und Nichterwerbstätige zahlen.

**Verworfene Alternativen:**

- Ein einzelnes Jahr: hängt an der Anpassung der Renten, und was später beginnt, fehlt.
- Eine eigene Gruppe für Selbstständige und Nichterwerbstätige: Das Modell rechnet sie im Basisfall nicht getrennt.
- Die Last nach der Überwälzung zeigen, also wer sie am Ende trägt: Dafür gibt es keinen anerkannten Anteil, und die Zahl wäre
  eine Annahme statt eines Laufs.
- Anteile in Prozent der ganzen Last: Eine Gruppe kann entlastet sein, dann gibt es kein sinnvolles Ganzes.
- Einlagen in einen Topf bei den Pensionierten zählen: sagt das Gegenteil von dem, was geschieht.

**Wirkung:** Keine auf die Ergebnisse des Modells. Ein Beispiel aus dem Lauf im Test: Lohnbeiträge von je 4,55 Prozent, 1,9
Punkte Mehrwertsteuer und ein Gewicht der Löhne von 40 Prozent im Rentenindex, alles ab 2030, verbessern das Umlageergebnis von
2030 bis 2050 um 4,9 Milliarden Franken pro Jahr. Arbeitnehmende und Arbeitgeber zahlen je 1,2 Milliarden mehr, der Konsum
2,2 und die Pensionierten 0,5. Der Bund zahlt 0,1 Milliarden weniger.

**Im Modell:** Code `src/ahv_model/web_result.py`, Funktionen `parts_of_the_result`, `payments_outside`, `burden` und
`who_pays`. Das Modul liest nur, was ein Lauf ergibt. Die Gleichungen stehen in seinem Docstring. Parameter:
`contribution_rate_employee` und `contribution_rate_employer`.

**Regler:** nein, es geht um die Darstellung.

**Geprüft:** `tests/test_plattform_vorschlaege_ergebnis.py`
(`test_the_groups_add_up_to_the_change_of_the_pay_as_you_go_result` für alle Beispiele der Webseite,
`test_the_example_of_the_decision_on_who_pays`, `test_a_start_in_2051_gives_nothing_first_and_then_five_point_eight_billion`,
`test_a_group_is_the_column_of_the_model_at_prices_of_2025`, `test_the_contributions_are_split_by_the_two_rates`,
`test_vat_that_goes_to_the_confederation_still_comes_from_consumers`,
`test_money_for_a_pot_is_no_money_for_pensioners`, `test_a_pot_that_replaces_pensions_takes_nothing_from_pensioners`,
`test_what_others_pay_for_a_pot_stands_outside_the_sum`).

**Festgelegt von:** der KI (Claude).

<a id="d-3-4"></a>

## D-3.4 Mittlere Rente im Monat

**Frage:** Welche Rente nennt die Plattform für Fachleute, wenn sie zeigt, was ein Vorschlag für Pensionierte ändert?

**Entscheid:** Sie nennt die Altersrenten eines Jahres samt der 13. Rente, geteilt durch zwölf Monate und durch alle, die Ende
Jahr in der Schweiz eine Altersrente beziehen, zu Preisen von 2025.

1. $\bar R(t) = \dfrac{1}{12\, I_p(t)} \cdot \dfrac{\sum_s P_s(t)\, \bar R^{\text{Jahr}}_s(t)}{\sum_s P_s(t)}$ mit der mittleren
   Rente eines Jahres $\bar R^{\text{Jahr}}_s$ und den Beziehenden $P_s$ je Geschlecht.
2. Daneben steht immer derselbe Wert mit geltendem Recht. Auf der Karte eines Vorschlags steht der Unterschied Ende 2050.
3. Nicht darin sind der Rentenzuschlag der Übergangsjahrgänge, Ergänzungsleistungen, Hinterlassenenrenten und Renten im Ausland.

**Begründung:** Milliarden sagen wenig darüber, was ein Vorschlag für einen Menschen heisst. Eine Rente im Monat versteht man
sofort. Sie enthält die 13. Rente, obwohl diese im Dezember kommt. Ohne sie stünde bei einem Vorschlag, der die 13. Rente
streicht, «ändert nichts», und das wäre falsch. Mit ihr sinkt der Betrag um einen Dreizehntel. Wer die gewohnte Monatsrente
sucht, findet sie, indem er zwölf Dreizehntel nimmt.

Es ist ein Mittelwert. Er sagt nichts über eine einzelne Rente, und das Modell kennt keine Verteilung
([Entscheid B-4.4 (Ohne Einkommensverteilung)](B-4-beitraege.md#b-4-4)). Er ändert sich auch ein wenig, wenn andere Menschen eine
Rente beziehen oder mehr Menschen sie vorbeziehen. Mit Rentenalter 66 und später 67 sinkt er 2050 darum um 5 Franken, obwohl
die Rentenformel gleich bleibt.

Der Rentenzuschlag der Übergangsjahrgänge gehört nicht zur Rente
([Entscheid C-5.5 (Rentenzuschlag: Bemessung und Anpassung)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-5)). Wer ihn
ändert, sieht das bei «Pensionierte» in [Entscheid D-3.3 (Wer zahlt?)](D-3-kennzahlen.md#d-3-3).

**Quellen:** keine amtliche Quelle; es ist eine Darstellung der Läufe. Die Höhe der Renten und die 13. Rente begründen die
Entscheide C-3 und [Entscheid C-5.3 (13. Altersrente)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-3).

**Verworfene Alternativen:**

- Die Monatsrente ohne die 13. Rente: verschweigt, was ein Vorschlag zur 13. Rente bewirkt.
- Alle Altersrenten, auch jene im Ausland: Dort sind viele Renten klein, weil nur wenige Beitragsjahre zählen. Der Mittelwert
  hinge am Anteil dieser Renten.
- Die Rente zu laufenden Preisen: wächst mit der Teuerung, auch wenn sie an Kaufkraft verliert.
- Der Median: Das Modell kennt keine Verteilung der Renten.

**Wirkung:** Keine auf die Ergebnisse des Modells. Mit geltendem Recht sind es 2’126 Franken im Jahr 2026, 2’219 im Jahr 2050 und
2’401 im Jahr 2070. Ohne die 13. Rente wären es 2050 171 Franken weniger (Lauf im Test `test_the_pensions_of_the_decision`).

**Im Modell:** Code `src/ahv_model/web_result.py`, Funktion `mean_monthly_pension`. Sie nimmt die mittlere Rente eines Jahres aus
`mean_old_age_pension` in `src/ahv_model/reforms/__init__.py`.

**Regler:** nein, es geht um die Darstellung.

**Geprüft:** `tests/test_plattform_vorschlaege_ergebnis.py`
(`test_the_pension_is_the_mean_over_men_and_women_with_the_13th_pension`,
`test_without_the_13th_pension_the_mean_pension_falls_by_a_thirteenth`, `test_the_pensions_of_the_decision`).

**Festgelegt von:** der KI (Claude).

<!--/plattform-->

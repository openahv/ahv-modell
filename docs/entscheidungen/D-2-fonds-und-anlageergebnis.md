# D-2 Fonds und Anlageergebnis

Teil von [D Finanzen](README.md#d-finanzen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Der Fonds nimmt jedes Jahr das Umlageergebnis und das Anlageergebnis auf
(Gleichung `@eq-fonds` im Kapitel «Finanzierung und Fonds»). Diese Seite regelt, was als Fonds zählt, wie die Schuld
der IV geführt wird, wie das Anlageergebnis entsteht, welche Rendite nach 2040 gilt und was das Modell rechnet, wenn
der Fonds negativ wird.

<a id="d-2-1"></a>

## D-2.1 Fonds und Schuld der IV

**Frage:** Was zählt im Modell als Fonds der AHV, und wo steht die Schuld der Invalidenversicherung (IV)?

**Entscheid:** Der Fonds ist das Kapital der AHV, wie es die Finanzperspektiven des Bundesamts für Sozialversicherungen
in der Spalte «Kapital» ausweisen, mit der Forderung gegenüber der Invalidenversicherung, und deren Schuld wird daneben
getrennt geführt.

1. Prozentzahlen, Grafiken und der Vergleich mit dem Richtwert des Gesetzes nehmen den Fonds mit der Forderung.
2. «Aufgebraucht» heisst überall: Der Fonds ohne die Forderung liegt am Ende des Jahres unter null.
3. Wo das Jahr steht, ab dem das Geld aufgebraucht ist, sagt die Webseite auch, wann die Linie mit der Forderung unter
   null fällt.

_Punkte 2 und 3 gelten ab Version 1.1._ Vorher (unveröffentlicht) hiess der Fonds «leer», sobald er mit der Forderung
unter null lag. Das nannte im Basisfall ein um zwei Jahre späteres Jahr.

**Begründung:** Die Betriebsrechnung und die Finanzperspektiven des BSV weisen als Hauptgrösse das «Kapital» der AHV
aus. Darin steckt das Darlehen der AHV an die Invalidenversicherung, Ende 2025 10’284,2 Mio. Franken bei einem Kapital
von 60’359,5 Mio. Franken. Mit derselben Abgrenzung lässt sich das Modell direkt mit der Rechnung 2025 und mit den
Tabellen des BSV vergleichen; die Prüfschwelle des Fonds misst genau diese Grösse
([Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](D-4-abgleich-mit-dem-bsv.md#d-4-1)).

Das Darlehen ist aber kein angelegtes Vermögen. Es bringt keine Rendite und steht für Renten erst bereit, wenn die IV
zurückzahlt. Das BSV weist darum auch das «Kapital ohne IV-Schuld» aus. Das Modell führt die Schuld $D^{\text{IV}}(t)$
als eigene Grösse, damit die Rendite nur auf dem angelegten Teil anfällt
([Entscheid D-2.3 (Anlageergebnis)](D-2-fonds-und-anlageergebnis.md#d-2-3)) und beide Grössen ablesbar sind: der
Fonds $F(t)$ und der Fonds ohne Schuld der IV $F(t) - D^{\text{IV}}(t)$. IV und EO haben eigene Fonds mit eigenen
Rechnungen; sie gehören nicht dazu.

Für das Wort «aufgebraucht» zählt, womit man Renten zahlen kann. Das BSV schreibt, die Schuld der IV lasse sich kurz-
und mittelfristig nicht zu Geld machen, darum sei für die Höhe des Fonds die Spalte ohne IV-Schuld zu nehmen. Je
unwahrscheinlicher die Rückzahlung, desto weniger tauge die Spalte «Kapital». Zurück fliesst nur, was die IV über 50
Prozent einer Jahresausgabe hinaus hat (Art. 22 Abs. 1 Ausgleichsfondsgesetz). Ende 2025 waren es 33 Prozent, und das BSV
rechnet bis 2040 in allen drei Szenarien der IV mit einer Rückzahlung von null. Der Bundesrat hielt 2024 fest, dass das
Darlehen nicht für Leistungen verwendet werden kann. Das Modell selbst rechnet auf der Lücke Schuldzins, sobald kein
Geld mehr angelegt ist ([Entscheid D-2.5 (Negativer Fonds)](D-2-fonds-und-anlageergebnis.md#d-2-5)).

Auch der Fonds ohne Forderung ist nicht ganz verfügbar: Ende 2025 steckten 5’316 Mio. Franken im laufenden Betrieb, vor
allem Beiträge, die noch nicht eingegangen waren. Angelegt waren 44’759 Mio. Franken. Knapp wird es darum schon einige
Jahre vor dem genannten Jahr. Ein Ende der Renten bedeutet es nicht: Die laufenden Einnahmen decken weiter den grössten
Teil der Ausgaben.

**Quellen:**

- `bfs_ahv_finanzen` (BFS, Finanzen der AHV 1948–2025), Blatt «2020-2025», Zelle G29: Kapital 2025.
- `bsv_svs_2026_ahv_finanzen` (BSV, Finanzen der AHV), Blatt «AHV_AVS_2.2», Zelle CD51: Kapital 2025.
- `compenswiss_geschaeftsbericht_2025` (compenswiss, Geschäftsbericht 2025), S. 70, Bilanz der AHV, Zeile «Darlehen
  gegenüber IV»; S. 32, Eigenmittel: Anlagen, Vermögen im Betrieb und Darlehen der AHV Ende 2025.
- `bsv_svs_2026_iv_finanzen` (BSV, Finanzen der IV), Blatt «IV_AI_2.2», Zeile 69 «IV-Schulden bei AHV», Zellen BI69 bis
  BR69: 2017 bis 2025 unverändert.
- `bsv_fp_2026_lesehilfe` (BSV, Lesehilfe AHV-Tabelle), S. 4, Kommentar 13: Spalte ohne IV-Schuld für die Höhe des
  Fonds; S. 5, Kommentar 14: Der Richtwert von Art. 107 Abs. 3 AHVG bezieht sich auf die Spalte «Kapital».
- `bsv_fp_2026_iv_geltende_ordnung` (BSV, Finanzperspektiven der IV), alle drei Szenarien, Spalten «Flüssige Mittel und
  Anlagen» und «Jährliche Schuldenrückzahlung», 2025 bis 2040.
- `ausgleichsfondsgesetz_2019` (Ausgleichsfondsgesetz), Art. 3 Abs. 5 und 6, Art. 22 Abs. 1: Liquidität, keine
  Querfinanzierung, Rückzahlung der IV.
- `bbl_2024_2747` (Botschaft zur 13. Altersrente), S. 9: Darlehen an die IV und offene Beiträge stehen nicht für
  Leistungen bereit.
- `bsv_fp_2026_geltende_ordnung_nominal` (BSV, Finanzperspektiven zu laufenden Preisen), Blatt «Referenzszenario»,
  Spalten «Kapital» und «Kapital ohne IV-Schuld».

**Verworfene Alternativen:**

- Nur das Kapital ohne die Forderung gegenüber der IV als Fonds: Rechnung und Hauptspalte des BSV weisen das Kapital
  mit der Forderung aus; Startwert und Abgleich bräuchten eine eigene Umrechnung.
- «Leer» erst, wenn auch die Forderung aufgezehrt ist: Diese Abgrenzung hat die Hauptspalte des BSV. Sie zählt aber ein
  Darlehen als Geld, dessen Rückzahlung weder das BSV noch das Modell annimmt.
- «Aufgebraucht» schon, wenn kein Geld mehr angelegt ist: genauer für die Zahlungsfähigkeit. Es bräuchte aber eine
  eigene Annahme, wie sich das Geld im Betrieb entwickelt, und das BSV weist diese Grösse für die AHV nicht aus.
- Die Fonds von AHV, IV und EO zusammen: IV und EO haben eigene Einnahmen, Ausgaben und Annahmen, die das Modell nicht
  rechnet.

**Wirkung:** Eine Abgrenzung, keine Annahme. Der Fonds beträgt im Basisfall 60’359 Mio. Franken (2025) und 30’946 Mio.
Franken (2040), 113,2 und 35,8 Prozent der Ausgaben ([Kernzahlen der Läufe](kernzahlen.md)). Im Basisfall bleibt die
Schuld der IV nominal fest ([Entscheid D-2.2 (Schuld der IV)](D-2-fonds-und-anlageergebnis.md#d-2-2)); der Fonds ohne
Schuld liegt darum in jedem Jahr 10’284,2 Mio. Franken tiefer.

**Im Modell:** Parameter `fund_start` und `iv_debt_to_ahv`. Gleichungen `@eq-fonds` und `@eq-iv-schuld` im Kapitel
«Finanzierung und Fonds». Code `src/ahv_model/finance/fund.py`, Funktionen `carry_fund_forward` und `iv_debt_path`; die
Regel für «aufgebraucht» steht einmal in `src/ahv_model/finance/indicators.py`, Funktion `used_up`.

**Regler:** ja, als Startwerte: `fund_start` (40’000 bis 80’000 Mio. Franken) und `iv_debt_to_ahv` (0 bis 15’000 Mio.
Franken); im Basisfall gelten die Werte der Rechnung 2025.

**Geprüft:** `tests/test_finance.py` (`test_fund_identity_holds_in_every_year_and_scenario`,
`test_accounts_hold_with_independent_sums`); `tests/test_reference_finanzen.py`
(`test_bfs_and_bsv_files_agree_on_the_shared_quantities`); `tests/test_back_calculation.py`
(`test_gap_of_the_fund_at_the_end_of_2025`); `tests/test_fund_used_up.py`: ein Jahr mit Schuldzins ohne «aufgebraucht»
gibt es nicht, und kein Text der Seite nennt den Fonds «leer».

**Festgelegt von:** der KI (Claude). Die Werte 2025 stammen aus der Rechnung und der Bilanz.

<a id="d-2-2"></a>

## D-2.2 Schuld der IV

**Frage:** Wie entwickelt sich die Schuld der Invalidenversicherung (IV) gegenüber der AHV in der Projektion?

**Entscheid:** Die Schuld bleibt im Basisfall nominal fest und trägt keinen eigenen Zins, und eine Rückzahlung der
Invalidenversicherung ist ein Parameter mit Regler, im Basisfall null.

**Begründung:** Die Schuld ist seit Ende 2017 unverändert (10’284,2 Mio. Franken). Das BSV hält sie bis 2040 nominal
fest: Die Spalten «Kapital» und «Kapital ohne IV-Schuld» unterscheiden sich in jedem Jahr um denselben Betrag. Eine
amtliche Annahme zu einer Rückzahlung gibt es nicht; nach 2040 gilt darum dieselbe Annahme
([Entscheid L-1.5 (Annahmen nach den amtlichen Horizonten)](L-1-szenarien-und-rechtsstand.md#l-1-5)).

Die Lesehilfe des BSV nennt neben der realen Rendite von 2 Prozent einen Zins von 2,1 Prozent auf der Schuld der IV.
Die Tabellen des BSV trifft aber die Formel ohne diesen Zins
([Entscheid D-2.3 (Anlageergebnis)](D-2-fonds-und-anlageergebnis.md#d-2-3)); mit ihm läge das Anlageergebnis jedes
Jahr deutlich über dem des BSV. Das Modell folgt den Tabellen und weist den Zins als Alternative aus.

Eine Rückzahlung lässt den Fonds im Jahr der Zahlung gleich: Aus einem Darlehen wird angelegtes Kapital. Sie hebt aber
das Kapital, das eine Rendite bringt, und damit das Anlageergebnis ab dem Folgejahr. Das Anlageergebnis eines Jahres
rechnet mit der Schuld am Ende des Vorjahres:
$D^{\text{IV}}(t) = \max\bigl(D^{\text{IV}}(t-1) - R^{\text{IV}}(t),\, 0\bigr)$. Der Parameter macht die Annahme «keine
Rückzahlung» sichtbar und einstellbar.

**Quellen:**

- `bsv_svs_2026_iv_finanzen` (BSV, Finanzen der IV), Blatt «IV_AI_2.2», Zeile 69 «IV-Schulden bei AHV», Zellen BI69 bis
  BR69.
- `compenswiss_geschaeftsbericht_2025` (compenswiss, Geschäftsbericht 2025), S. 70, Bilanz der AHV, Zeile «Darlehen
  gegenüber IV».
- `bsv_fp_2026_lesehilfe` (BSV, Lesehilfe AHV-Tabelle), S. 4, Kommentar 11: reale Rendite 2 Prozent, Zins auf der
  Schuld der IV.

**Verworfene Alternativen:**

- Ein Zins von 2,1 Prozent auf der Schuld nach der Lesehilfe: passt nicht zu den Tabellen des BSV.
- Eine Rückzahlung nach eigenem Plan im Basisfall: Es gibt keine amtliche Grundlage dafür.

**Wirkung:** Keine Wirkung im Basisfall. Ein Zins auf der Schuld der IV hiesse jedes Jahr mehr Anlageergebnis, im
Umfang des Zinssatzes auf der festen Schuld; einen Lauf dazu gibt es nicht, die Wirkung ist nicht beziffert. Eine Rückzahlung hebt das
Anlageergebnis ab dem Folgejahr um die nominale Rendite auf dem zurückgezahlten Betrag; einen Lauf dazu gibt es nicht.

**Im Modell:** Parameter `iv_debt_to_ahv` und `iv_debt_repayment` (0). Gleichungen `@eq-iv-schuld` und
`@eq-anlageergebnis` im Kapitel «Finanzierung und Fonds». Code `src/ahv_model/finance/fund.py`, Funktionen
`iv_debt_path` und `investment_result`.

**Regler:** ja, `iv_debt_repayment` von 0 bis 2’000 Mio. Franken pro Jahr.

**Geprüft:** `tests/test_finance.py` (`test_iv_debt_falls_by_the_repayment_and_not_below_zero`,
`test_a_repayment_of_the_iv_raises_the_investment_result_from_the_year_after`).

**Festgelegt von:** der KI (Claude).

<a id="d-2-3"></a>

## D-2.3 Anlageergebnis

**Frage:** Wie rechnet das Modell das Anlageergebnis des Fonds?

**Entscheid:** Mit einer Formel ohne freien Parameter, die die Tabellen des Bundesamts für Sozialversicherungen trifft:
die nominale Rendite mal das Kapital ohne die Schuld der Invalidenversicherung am Ende des Vorjahres plus das halbe
Umlageergebnis des Jahres.

1. Bis 2040 gilt die reale Rendite des BSV von 2 Prozent, danach
   [Entscheid D-2.4 (Reale Rendite nach 2040)](D-2-fonds-und-anlageergebnis.md#d-2-4).
2. Dieselbe Rendite gilt in jedem Jahr; Schwankungen der Märkte bildet das Modell nicht ab.

**Begründung:** Das BSV veröffentlicht seine Formel nicht, nur die reale Rendite von 2 Prozent, die es mit dem Mittel
der realen Renditen 1995–2023 begründet. Das Modell rechnet darum mit einer Formel, die so gebaut ist, dass die
Tabellen des BSV getroffen werden:

$$K(t) = \rho^{\text{nom}}(t)\,\Bigl(F(t-1) - D^{\text{IV}}(t-1) + \tfrac12\, U(t)\Bigr), \qquad
\rho^{\text{nom}}(t) = \bigl(1 + \rho(t)\bigr)\bigl(1 + \pi(t)\bigr) - 1$$

Die Rendite fällt auf das angelegte Kapital, also ohne das Darlehen an die IV
([Entscheid D-2.2 (Schuld der IV)](D-2-fonds-und-anlageergebnis.md#d-2-2)), und auf das halbe Umlageergebnis, weil
Einnahmen und Ausgaben über das ganze Jahr fliessen; im Mittel ist so das halbe Jahresergebnis angelegt. Auf die Zahlen
des BSV angewandt, trifft diese Formel sein Anlageergebnis in allen drei Szenarien 2026–2035 auf weniger als 40 Mio.
Franken pro Jahr, ohne dass ein Wert an den Tabellen geschätzt ist.

Eine Form mit einem nicht angelegten Teil $Q$ des Kapitals und einem Zins $\iota$ auf der Schuld der IV trifft die
Tabellen besser. $Q$ und $\iota$ sind aber je Szenario an den Tabellen des BSV geschätzt und schwanken zwischen den
Szenarien stark. Zwei Werte, die an einer fremden Projektion geschätzt sind, wären eine Eichung
([Entscheid D-4.3 (Basisfall mit den veröffentlichten Annahmen)](D-4-abgleich-mit-dem-bsv.md#d-4-3)). Zu konstanten
Preisen entwertet das BSV das Kapital des Vorjahres um die Teuerung; das ist dasselbe, wie jeden Betrag durch den
Preisindex zu teilen.

**Quellen:**

- `bsv_fp_2026_lesehilfe` (BSV, Lesehilfe AHV-Tabelle), S. 4, Kommentar 11: reale Rendite 2 Prozent; Kommentar 13:
  Kapital zu konstanten Preisen.
- `bsv_fp_2026_geltende_ordnung_nominal` (BSV, Finanzperspektiven zu laufenden Preisen), Blätter «Referenzszenario»,
  «Szenario tief» und «Szenario hoch»: Kapital, Umlageergebnis und Anlageergebnis 2026–2040.

**Verworfene Alternativen:**

- Rendite auf dem ganzen Fonds des Vorjahres, $\rho^{\text{nom}}(t)\,F(t-1)$: verzinst das Darlehen an die IV, lässt
  das halbe Umlageergebnis weg und passt nicht zu den Tabellen des BSV.
- Zusätzlich ein Zins von 2,1 Prozent auf der Schuld der IV: passt nicht zu den Tabellen
  ([Entscheid D-2.2 (Schuld der IV)](D-2-fonds-und-anlageergebnis.md#d-2-2)).
- Die Form mit nicht angelegtem Teil und Zins, beide an den Tabellen des BSV geschätzt: wäre eine Eichung an der
  Projektion.

**Wirkung:** Auf den Zahlen des BSV 2026–2035 liegt der grösste Rest der Formel des Modells bei 39,8 Mio. Franken
(Referenz), 39,7 (tief) und 39,3 (hoch); die Form mit zwei geschätzten Werten käme auf 7,7, 5,7 und 16,6 Mio. Franken,
mit einem nicht angelegten Teil von 9,0, 6,5 und 11,6 Mrd. Franken und einem Zins von 2,66, 2,00 und 3,31 Prozent
(Kapitel «Finanzierung und Fonds», Tabelle der alternativen Form; gerechnet von `uv run ahv build-docs`).

**Im Modell:** Parameter `fund_real_return` (2 Prozent, amtlich bis 2040) und `inflation` (Teuerung des BSV).
Gleichungen `@eq-anlageergebnis`, `@eq-anlageergebnis-auf-bsv` und `@eq-anlageergebnis-alternative` im Kapitel
«Finanzierung und Fonds». Code `src/ahv_model/finance/fund.py`, Funktionen `investment_result` und `nominal_return`;
in `src/ahv_model/finance_comparison.py` die Fortschreibung des Fonds des BSV mit der Formel
(`investment_formula_fund_gap`) und die alternative Form (`investment_formula_alternative`).

**Regler:** ja, `fund_real_return` von −2 bis +6 Prozent pro Jahr.

**Geprüft:** `tests/test_finance.py` (`test_investment_result_on_the_capital_without_iv_debt_and_half_the_result`,
`test_nominal_return_is_real_return_and_inflation`, `test_investment_result_is_one_formula`,
`test_formula_of_the_investment_result_on_the_numbers_of_the_bsv`,
`test_formula_carried_over_the_results_of_the_bsv_misses_its_fund_2040_slightly`,
`test_investment_form_with_two_fitted_parameters`).

**Festgelegt von:** der KI (Claude). Die reale Rendite bis 2040 ist die Annahme des BSV.

<a id="d-2-4"></a>

## D-2.4 Reale Rendite nach 2040

**Frage:** Welche reale Rendite erzielt der Fonds nach 2040, wenn das Bundesamt für Sozialversicherungen (BSV) keine
Annahme mehr nennt?

**Entscheid:** Real 2 Prozent pro Jahr wie die langfristige Annahme des Bundesamts für Sozialversicherungen bis 2040, als
eigene Annahme, und ±1 Prozentpunkt ist eine Empfindlichkeit ohne amtliche Bandbreite.

**Begründung:** Die 2 Prozent des BSV sind kein Wert für einzelne Jahre, sondern eine langfristige Annahme, begründet
mit der mittleren realen Rendite 1995–2023. Nach 2040 gibt es für die AHV keine amtliche Zahl. Wie die übrigen
Wirtschaftsannahmen bleibt die Rendite auf dem letzten amtlichen Wert
([Entscheid L-1.5 (Annahmen nach den amtlichen Horizonten)](L-1-szenarien-und-rechtsstand.md#l-1-5)); ein Sprung im
Jahr 2041 hätte keinen Grund.

Andere Stellen nennen andere Realzinsen: die EFV langfristig 1,4 Prozent, die EU 2 Prozent ab 2052. Das sind Zinsen für
öffentliche Haushalte, keine Renditen eines Anlagefonds; sie zeigen aber, wie weit die Annahmen auseinanderliegen. Die
Bandbreite der Sensitivität von 1 bis 3 Prozent enthält den Wert der EFV
([Entscheid L-3.1 (Bandbreiten der Sensitivität)](L-3-sensitivitaet-und-unsicherheit.md#l-3-1)). Eine amtliche
Bandbreite gibt es nicht; ±1 Prozentpunkt ist darum eine Empfindlichkeit, kein Szenario.

Die Rendite gilt nur für Vermögen. Ist das Geld im Fonds aufgebraucht, fällt auf der aufgelaufenen Lücke ein eigener Zins an, den die
Rendite nicht ändert ([Entscheid D-2.5 (Negativer Fonds)](D-2-fonds-und-anlageergebnis.md#d-2-5)). Eine höhere Rendite
senkt den Fonds darum in keinem Jahr.

**Quellen:**

- `bsv_fp_2026_lesehilfe` (BSV, Lesehilfe AHV-Tabelle), S. 4, Kommentar 11: erwartete reale Rendite 2 Prozent pro Jahr.
- `efv_langfristperspektiven_2024` (EFV, Langfristperspektiven 2024), S. 21, Tabelle 2: Realzins langfristig 1,4
  Prozent.
- `ec_ageing_report_2024_assumptions` (Europäische Kommission, Ageing Report 2024), S. 73, Abschnitt 4.1.1 und Tabelle
  I.4.1: Realzins 2 Prozent ab 2052.

**Verworfene Alternativen:**

- Der Realzins der EFV (1,4 Prozent) ab 2041: ein Sprung 2041 ohne Grund im Fonds der AHV; der Wert liegt in der
  Bandbreite der Sensitivität.
- Ein Zeitpfad der Rendite oder Schwankungen wie an den Märkten: Es gibt keine Grundlage für einen Pfad; das Modell
  rechnet in jedem Jahr dieselbe Rendite.

**Wirkung:** Bis 2040 keine, danach klein, weil das Geld im Fonds im Basisfall ab 2047 aufgebraucht ist. Mit einem Prozentpunkt mehr
läge er 2070 bei −85,5 statt −86,4 und 2130 bei 29,3 statt 27,2 Prozent einer Jahresausgabe
([Kernzahlen der Läufe](kernzahlen.md#alternative_rendite_plus_1)), mit einem Prozentpunkt weniger 2130 bei 25,2 Prozent
([Kernzahlen der Läufe](kernzahlen.md#alternative_rendite_minus_1)). Das Umlageergebnis ändert sich nicht. Bis Version
1.0 galt die Rendite auch als Schuldzins; dieselben Läufe ergaben 2130 −158,1 und 109,8 Prozent, eine höhere Rendite
schadete also. Das kam vom Schuldzins, dessen Wirkung jetzt der Entscheid D-2.5 zeigt.

**Im Modell:** Parameter `fund_real_return_after_2040` (2 Prozent); Szenariodateien `alternative_rendite_minus_1.yaml`
und `alternative_rendite_plus_1.yaml` (je `fund_real_return_after_2040`); Bandbreite `real_return` in
`parameters/sensitivity.yaml` (1 bis 3 Prozent). Gleichung `@eq-anlageergebnis` im Kapitel «Finanzierung und Fonds».

**Regler:** ja, `fund_real_return_after_2040` von −2 bis +6 Prozent pro Jahr.

**Geprüft:** `tests/test_finance.py` (`test_alternatives_change_the_fund_after_2040_only`,
`test_a_higher_return_never_lowers_the_fund_in_any_year`); die Kernzahlen der Läufe hält
`tests/test_kernzahlen.py` aktuell.

**Festgelegt von:** der KI (Claude).

<a id="d-2-5"></a>

## D-2.5 Negativer Fonds

**Frage:** Was rechnet das Modell, wenn der Fonds negativ wird?

**Entscheid:** Das Modell rechnet weiter und behandelt einen negativen Fonds als Schuld, auf der real 2 Prozent Zins
anfallen, als eigene Annahme mit eigenem Regler, unabhängig von der Rendite des Vermögens.

1. Ist das verzinste Kapital $X(t) = F(t-1) - D^{\text{IV}}(t-1) + \tfrac12 U(t)$ negativ, gilt der Zins
   $\rho^{\text{nom}}_{-}(t) = \bigl(1 + \rho_{-}(t)\bigr)\bigl(1 + \pi(t)\bigr) - 1$ mit dem realen Schuldzins $\rho_{-}$.
2. Ein negativer Fonds zeigt nur, wie gross die Lücke der geltenden Ordnung ohne Reformen wäre.
3. Eine höhere Rendite des Vermögens senkt den Fonds in keinem Jahr.

_Gilt ab Version 1.1._ Bis Version 1.0 war der Schuldzins die Rendite des Vermögens plus ein Zuschlag mit Basis 0
(Parameter `fund_real_return_spread_when_negative`). Im Basisfall ergeben beide Fassungen dieselben Zahlen, bis aufs letzte
Bit. Wer die Rendite verstellte, verstellte aber auch den Schuldzins; mit 2,2 statt 2 Prozent lag der Fonds darum 2070 und
2100 tiefer als ohne die bessere Rendite.

**Begründung:** Das Gesetz sieht einen negativen Fonds nicht vor: Der Fonds darf in der Regel nicht unter den Betrag
einer Jahresausgabe sinken (Art. 107 Abs. 3 AHVG). Vorher würde die Politik handeln. Das Modell zeigt aber die geltende
Ordnung ohne Reformen ([Entscheid L-1.4 (Geltende Ordnung ohne Reformen)](L-1-szenarien-und-rechtsstand.md#l-1-4)).
Würde es beim Erreichen von null abbrechen oder den Fonds bei null festhalten, verschwände genau die Grösse, die eine
Reform schliessen müsste. Darum rechnet es weiter, und der negative Stand ist die aufgelaufene Lücke.

Eine Lücke, die Jahr für Jahr finanziert werden muss, kostet Zins. Ohne Zins wäre sie zu klein. Welcher Zins gilt, ist
offen; das BSV nennt keinen. Seine Tabellen zeigen ihn aber: Im Szenario tief wird das Kapital ohne IV-Schuld 2037
negativ, und das Anlageergebnis ist von da an negativ, 2039 −800 und 2040 −1’100 Mio. Franken auf einem negativen Kapital
von 26,2 und 37,2 Mrd. Franken. Das sind 3,1 und 3,0 Prozent nominal, also real rund 2 Prozent bei 1 Prozent Teuerung.
Diesen Satz nimmt der Basisfall; auch die EU rechnet ab 2052 mit 2 Prozent Realzins, die EFV langfristig mit 1,4 Prozent.

Rendite und Schuldzins sind zwei verschiedene Dinge. Die Rendite sagt, was Aktien, Obligationen und Immobilien des Fonds
einbringen. Der Schuldzins sagt, was es kostet, Geld zu leihen. Bringen die Anlagen mehr, wird das Leihen nicht teurer.
Ein gemeinsamer Satz liess eine bessere Rendite in den Jahren mit Lücke schaden; das ist in der Sache falsch und auf der
Webseite nicht zu verstehen. Mit zwei Sätzen gilt: Das Anlageergebnis steigt mit der Rendite, solange Vermögen da ist, und bleibt
sonst gleich; ein höherer Stand Ende eines Jahres gibt einen höheren Stand Ende des nächsten. Darum liegt der Fonds mit
einer höheren Rendite in jedem Jahr mindestens gleich hoch.

Im Basisfall ist das Geld im Fonds 81 Jahre aufgebraucht (2047–2127), mit der Forderung an die IV liegt er 79 Jahre unter null (2049–2127); der Zins kostet 2090 4,5 und 2100 4,6 Prozent einer
Jahresausgabe, während das Umlageergebnis 2100 +3,3 Prozent bringt (Kapitel «Unklarheiten und Streitpunkte», Abschnitt
«Zerlegung und Wertung»). In der Monte-Carlo-Simulation schwanken beide Sätze gemeinsam mit der gezogenen Abweichung der
Rendite ([Entscheid L-4.2 (Zufallsgrössen und Prozesse)](L-4-stochastische-projektion.md#l-4-2)); einen eigenen Verlauf des Schuldzinses
gibt es dort nicht.

**Verlauf nach 2095 und Wirkung des Schuldzinses (Referenzszenario).** Der Fonds fällt bis zum Tiefpunkt 2096 auf −152,5 Prozent
einer Jahresausgabe und liegt 2130 wieder bei +27 Prozent. Der Wiederanstieg kommt nicht von einer
Reform: Die laufenden Renten folgen dem Mischindex, der Rentenindex wächst um rund 0,2 Prozent im Jahr langsamer als der
Lohnindex (das Verhältnis fällt von 2025 bis 2130 um 21 Prozent), die Beiträge folgen den Löhnen, und der Altersquotient
steigt nach 2075 kaum noch. Das Umlageergebnis wird darum ab etwa 2088 positiv und tilgt die Schuld. Der Schuldzins
bestimmt, wie tief der Fonds fällt und ob er sich erholt: Mit 3 statt 2 Prozent Schuldzins liegt der Tiefpunkt bei −237
Prozent (2108) und der Stand 2130 bei −162 Prozent; mit 4 Prozent fällt der Fonds bis 2130 weiter auf −566 Prozent. Die Zahlen prüft `tests/test_fund_course.py`.

**Quellen:**

- `ahvg_2026` (AHVG), Art. 107 Abs. 3: Der Fonds darf in der Regel nicht unter den Betrag einer Jahresausgabe sinken.
- `bsv_fp_2026_geltende_ordnung_nominal` (BSV, Finanzperspektiven zu laufenden Preisen), Blatt «Szenario tief», Zellen
  O24 bis O27: Anlageergebnis 2037 bis 2040 auf negativem Kapital.
- `efv_langfristperspektiven_2024` (EFV, Langfristperspektiven 2024), S. 21, Tabelle 2: Realzins langfristig 1,4
  Prozent.
- `ec_ageing_report_2024_assumptions` (Europäische Kommission, Ageing Report 2024), S. 73, Abschnitt 4.1.1 und Tabelle
  I.4.1: Realzins 2 Prozent ab 2052.

**Verworfene Alternativen:**

- Derselbe Satz wie auf dem Vermögen, mit einem Zuschlag (die Fassung bis Version 1.0): Eine bessere Rendite schadet dann,
  sobald das Geld im Fonds aufgebraucht ist.
- Der Realzins der EFV (1,4 Prozent) im Basisfall: Das BSV belastet ein negatives Kapital mit rund 2 Prozent; der Wert der
  EFV steht als Alternative.
- Den Fonds bei null festhalten oder den Lauf abbrechen: verdeckte die Grösse der Lücke der geltenden Ordnung.
- Eine Schuld ohne Zins: unterschätzte die Lücke; die Wirkung zeigt der Schuldzins 0.

**Wirkung:** Mit dem Realzins der EFV auf der Schuld (1,4 Prozent) läge der Fonds 2070, 2100 und 2130 bei −80, −117 und
+88 statt −86, −151 und +27 Prozent einer Jahresausgabe, ohne Realzins (0 Prozent) bei −67, −63 und +165 Prozent (Kapitel
«Unklarheiten und Streitpunkte», Abschnitt «Annahmen von Modul D»; gerechnet von `uv run ahv build-docs`). Mit einem
Prozentpunkt weniger liegt er 2130 bei 116,4, mit einem Prozentpunkt mehr bei −162,2 Prozent
([Kernzahlen der Läufe](kernzahlen.md#alternative_schuldzins_minus_1)). Das Umlageergebnis ändert sich nicht.

**Im Modell:** Parameter `fund_debt_real_interest` (2 Prozent); Szenariodateien `alternative_schuldzins_minus_1.yaml` und
`alternative_schuldzins_plus_1.yaml`; Bandbreite `debt_interest` in `parameters/sensitivity.yaml` (1 bis 3 Prozent).
Gleichung `@eq-anlageergebnis-negativ` im Kapitel «Finanzierung und Fonds». Code `src/ahv_model/finance/fund.py`, Funktion
`investment_result` (Argument `debt_rate`).

**Regler:** ja, `fund_debt_real_interest` von −1 bis +5 Prozent pro Jahr. Die Karte der Rendite und die des Schuldzinses
nennen das erste Jahr, in dem das Modell in der gezeigten Rechnung Schuldzins statt Rendite rechnet (Marke
`fund_debt_interest_first`).

**Geprüft:** `tests/test_finance.py` (`test_a_higher_return_never_lowers_the_fund_in_any_year`: Renditen von −2 bis +6
Prozent in allen drei Szenarien; `test_the_return_acts_only_on_wealth_and_the_debt_interest_only_on_debt`;
`test_the_fund_rises_with_the_return_for_any_course_of_the_results`; `test_investment_result_is_one_formula`);
`tests/test_rules_across_modules.py` (`test_a_lower_rate_on_the_debt_lifts_a_negative_fund_only`);
`tests/test_fund_course.py`.

**Festgelegt von:** der KI (Claude). Die Grenze von einer Jahresausgabe steht in Art. 107 Abs. 3 AHVG.

<a id="d-2-6"></a>

## D-2.6 Zins der IV, gebundenes Geld und Kosten des Fonds

**Frage:** Welcher Teil des Kapitals bringt eine Rendite, welchen Zins zahlt die IV auf ihrer Schuld, und was kostet
die Verwaltung des Fonds?

**Entscheid:** Die IV zahlt 2,1 Prozent Zins auf ihrer Schuld, das im Betrieb gebundene Geld (Ende 2025 5,3 Milliarden
Franken) bringt keine Rendite und wächst mit den Beiträgen, und die Verwaltung des Fonds kostet 0,09 Prozent des
Kapitals.

1. Die drei Teile gehören zusammen. Der Zins allein hebt den Fonds, das gebundene Geld und die Kosten senken ihn.
2. Der Zins bleibt beim geltenden Satz, bis der Verwaltungsrat von compenswiss einen neuen beschliesst.
3. Bis 2024 zählt die Rückrechnung keine Kosten der Fondsverwaltung, weil sie damals in den Ausgaben standen.

**Begründung:** Seit dem 1. Januar 2018 legt der Verwaltungsrat einen Zinssatz zu Marktbedingungen fest (Art. 22 Abs. 3
Ausgleichsfondsgesetz). Die Rechnung der AHV weist 2024 und 2025 je 215,97 Millionen Franken aus, 2,1 Prozent der
10’284 Millionen. Das BSV sagt in seiner Lesehilfe, dass sein Kapitalertrag diesen Zins enthält.

Das Kapital der AHV bestand Ende 2025 aus 44’759 Millionen Franken Anlagen, 5’316 Millionen im Betrieb gebundenem Geld
und dem Darlehen an die IV. Nur die Anlagen bringen eine Rendite.

Das gebundene Geld hängt an den Beiträgen. In der Bilanz stehen dafür 6’635 Millionen Franken Guthaben, davon 5’192 Millionen
oder 78 Prozent Beiträge, die noch nicht eingegangen oder abgerechnet sind. Nach Abzug der Verpflichtungen bleiben 5’316
Millionen, 13,5 Prozent der Beiträge des Jahres. Eine höhere Ausgabe ändert daran nichts, auch nicht die 13. Altersrente ab 2026. Ein Vergleich mit
den Tabellen des BSV passt dazu: Mit den Beiträgen liegt der Kapitalertrag 2027 bis 2035 im Mittel 10 Millionen Franken im Jahr unter dem
BSV, mit den Ausgaben 29. Dagegen spricht, dass der Betrag 2025 um 2 Prozent sank (von 5’440 Millionen), während die Beiträge
in gleicher Rechnungslegung um 1,3 Prozent stiegen.

Die Kosten der Fondsverwaltung stehen seit der Rechnung 2025 im Ergebnis der
Kapitalanlagen, 41,7 Millionen Franken.

Alle drei Werte stehen in den Jahresrechnungen von compenswiss. Keiner ist an der Projektion des BSV geschätzt.

**Quellen:**

- `ausgleichsfondsgesetz_2019` (Ausgleichsfondsgesetz), Art. 22 Abs. 3: Zinssatz zu Marktbedingungen.
- `compenswiss_geschaeftsbericht_2025` (compenswiss, Geschäftsbericht 2025), S. 32: Eigenmittel der AHV; S. 70: Bilanz der AHV
  (Beitragsforderungen 2’854 abzüglich Rückstellung 181, transitorische Beiträge 1’876, Beiträge an die ALV 643, Total
  Versicherungstätigkeit 6’635 Millionen Franken); S. 73: Darlehenszinsen der IV und Kosten der Fondsverwaltung.
- `bsv_svs_2026_ahv_finanzen` (BSV, Finanzen der AHV), Blatt «AHV_AVS_2.2», Zellen CC4 und CD4: Beiträge 2024 in der neuen
  Rechnungslegung (38’797 Millionen Franken) und 2025 (39’313).
- `compenswiss_geschaeftsbericht_2023` (compenswiss, Geschäftsbericht 2023), S. 44: Darlehenszinsen 2022 und 2023; S. 37,
  Erläuterung 13: Kosten der Fondsverwaltung in den Verwaltungskosten.
- `bsv_svs_2026_iv_finanzen` (BSV), Blatt «IV_AI_2.2», Zeile «Schuldzinsen»: 2016 und 2017 1 Prozent der Schuld.
- `bsv_hintergrund_iv_integrationsreform_2026` (BSV, Hintergrunddokument vom 6. November 2026), S. 2: Zins gegenwärtig 2,1
  Prozent; S. 6: Annahme 1 Prozent ab 2027.
- `bsv_fp_2026_lesehilfe` (BSV, Lesehilfe AHV-Tabelle), S. 4, Kommentar 11: Der Kapitalertrag enthält die Rendite der
  IV-Schuld, Satz 2,1 Prozent.

**Verworfene Alternativen:**

- Nur den Zins gutschreiben: höbe den Fonds, obwohl das gebundene Geld im Modell weiter eine Rendite brächte.
- Das gebundene Geld als Anteil der Ausgaben (0,0997): Es spränge 2026 mit der 13. Altersrente um 0,5 Milliarden Franken. Der Fonds
  läge 2040 0,4 und 2070 1,4 Prozentpunkte einer Jahresausgabe tiefer.
- Das gebundene Geld in Franken festhalten: Die Beiträge dahinter wachsen.
- Zins ab 2027 1 Prozent: Annahme des BSV für die Reform der IV, nicht beschlossen; steht als eigene Szenariodatei
  daneben.

**Wirkung:** Bis 2040 fast keine, danach liegt der Fonds etwas tiefer, weil das gebundene Geld mit den Beiträgen wächst
und die Schuld der IV nicht.

**Im Modell:** Parameter `iv_debt_interest`, `fund_tied_up_contribution_share` und `fund_cost_rate`; Szenariodatei
`iv_zins_1_ab_2027.yaml`. Gleichung `@eq-anlageergebnis` im Kapitel «Finanzierung und Fonds». Code
`src/ahv_model/finance/fund.py`, Funktion `investment_result`.

**Regler:** nein auf der Webseite; der Satz ist Sache des Verwaltungsrats, die anderen zwei Werte stehen in der Bilanz.

**Geprüft:** `tests/test_finance.py`
(`test_the_debt_of_the_iv_bears_interest_and_the_money_tied_up_bears_none`).

**Festgelegt von:** der KI (Claude).

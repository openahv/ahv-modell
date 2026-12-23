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
2. «Aufgebraucht» heisst überall: Der Fonds ohne die Forderung liegt am Ende des Jahres unter null. Das ist die Spalte
   «Kapital ohne IV-Schuld» des BSV.
3. Gleich danach steht eine zweite Marke: das erste Jahr, in dem kein Geld mehr angelegt ist und die AHV Geld leihen
   müsste. Von da an rechnet das Modell Schuldzins.
4. «Nie» steht nur, wenn auch die zweite Marke nie eintritt.
5. Wo das Jahr steht, ab dem das Geld aufgebraucht ist, sagt die Webseite auch, wann die Linie mit der Forderung unter
   null fällt.

_Punkte 2 bis 5 gelten ab Version 1.1._ Vorher (unveröffentlicht) hiess der Fonds «leer», sobald er mit der Forderung
unter null lag. Das nennt im Basisfall ein um zwei Jahre späteres Jahr.

**Begründung:** Die Betriebsrechnung und die Finanzperspektiven des BSV weisen als Hauptgrösse das «Kapital» der AHV
aus. Darin steckt das Darlehen der AHV an die Invalidenversicherung, Ende 2025 10’284,2 Mio. Franken bei einem Kapital
von 60’359,5 Mio. Franken. Mit derselben Abgrenzung lässt sich das Modell direkt mit der Rechnung 2025 und mit den
Tabellen des BSV vergleichen; die Prüfschwelle des Fonds misst genau diese Grösse
([Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](D-4-abgleich-mit-dem-bsv.md#d-4-1)).

Das Darlehen ist aber kein angelegtes Vermögen. Die IV zahlt darauf einen Zins
([Entscheid D-2.6 (Zins der IV, gebundenes Geld und Kosten des Fonds)](D-2-fonds-und-anlageergebnis.md#d-2-6)), für Renten
steht das Geld aber erst bereit, wenn sie zurückzahlt. Das BSV weist darum auch das «Kapital ohne IV-Schuld» aus. Das
Modell führt die Schuld $D^{\text{IV}}(t)$ als eigene Grösse, damit die Rendite nur auf dem angelegten Teil anfällt
([Entscheid D-2.3 (Anlageergebnis)](D-2-fonds-und-anlageergebnis.md#d-2-3)) und beide Grössen ablesbar sind: der
Fonds $F(t)$ und der Fonds ohne Schuld der IV $F(t) - D^{\text{IV}}(t)$. IV und EO haben eigene Fonds mit eigenen
Rechnungen; sie gehören nicht dazu.

Für das Wort «aufgebraucht» zählt, womit man Renten zahlen kann. Das BSV schreibt, die Schuld der IV lasse sich kurz-
und mittelfristig nicht zu Geld machen, darum sei für die Höhe des Fonds die Spalte ohne IV-Schuld zu nehmen. Je
unwahrscheinlicher die Rückzahlung, desto weniger tauge die Spalte «Kapital». Zurück fliesst nur, was die IV über 50
Prozent einer Jahresausgabe hinaus hat (Art. 22 Abs. 1 Ausgleichsfondsgesetz). Ende 2025 waren es 33 Prozent, und das BSV
rechnet bis 2040 in allen drei Szenarien der IV mit einer Rückzahlung von null
([Entscheid D-2.2 (Schuld der IV)](D-2-fonds-und-anlageergebnis.md#d-2-2)).

Auch der Fonds ohne Forderung ist nicht ganz verfügbar: Ende 2025 steckten 5’316 Mio. Franken im laufenden Betrieb, vor
allem Beiträge, die noch nicht eingegangen waren. Angelegt waren 44’759 Mio. Franken. Der Bundesrat hielt 2024 fest, dass
weder das Darlehen noch diese offenen Beiträge für die Bezahlung von Leistungen verwendet werden können. Darum gibt es die
zweite Marke: Ist nichts mehr angelegt, müsste die AHV Geld leihen, um alle Renten zu zahlen, auch wenn der Fonds ohne die
Forderung noch über null steht. Das Modell rechnet von da an Schuldzins
([Entscheid D-2.5 (Negativer Fonds)](D-2-fonds-und-anlageergebnis.md#d-2-5)).

Das BSV zieht das Geld im Betrieb ebenfalls ab, und zwar auch bei einem Fonds unter null. In seinem Szenario «tief» fällt
das Kapital ohne IV-Schuld Ende 2036 unter null. Rechnet man mit real 2 Prozent und mit den 8 Prozent der Ausgaben, die
nach seinen Tabellen im Betrieb gebunden sind, und zieht dieses Geld weiter ab, trifft man sein Anlageergebnis 2036 bis 2040
auf höchstens 53 Mio. Franken. Die Tabelle ist dort auf 100 Mio. gerundet. Ohne den Abzug liegt man jedes Jahr 145 bis 225
Mio. Franken daneben.

Vorne steht trotzdem das Jahr nach der Spalte des BSV. Diese Spalte ist amtlich, jeder kann das Jahr neben der Tabelle
nachlesen, und es braucht keine eigene Annahme. Wann nichts mehr angelegt ist, hängt dagegen daran, wie das Geld im Betrieb
wächst, und das ist eine Annahme des Modells. Ein Ende der Renten bedeutet keine der beiden Marken: Die laufenden Einnahmen
decken weiter den grössten Teil der Ausgaben, im Basisfall 2045 95 Prozent.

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
  Spalten «Kapital» und «Kapital ohne IV-Schuld»; Blatt «Szenario tief», 2035 bis 2040, dieselben Spalten,
  Umlageergebnis und Anlageergebnis.

**Verworfene Alternativen:**

- Nur das Kapital ohne die Forderung gegenüber der IV als Fonds: Rechnung und Hauptspalte des BSV weisen das Kapital
  mit der Forderung aus; Startwert und Abgleich bräuchten eine eigene Umrechnung.
- «Leer» erst, wenn auch die Forderung aufgezehrt ist: Diese Abgrenzung hat die Hauptspalte des BSV. Sie zählt aber ein
  Darlehen als Geld, dessen Rückzahlung weder das BSV noch das Modell annimmt.
- Nur das angelegte Geld als Marke: genauer für die Zahlungsfähigkeit. Das genannte Jahr hinge aber an der eigenen Annahme,
  wie das Geld im Betrieb wächst, und das BSV weist diese Grösse für die AHV nicht aus. Sie steht darum als zweite Marke
  daneben.
- Die Fonds von AHV, IV und EO zusammen: IV und EO haben eigene Einnahmen, Ausgaben und Annahmen, die das Modell nicht
  rechnet.

**Wirkung:** Eine Abgrenzung, keine Annahme. Der Fonds beträgt im Basisfall 60’359 Mio. Franken (2025) und 25’721 Mio.
Franken (2040), 113,2 und 29,8 Prozent der Ausgaben ([Kernzahlen der Läufe](kernzahlen.md)). Im Basisfall bleibt die
Schuld der IV nominal fest ([Entscheid D-2.2 (Schuld der IV)](D-2-fonds-und-anlageergebnis.md#d-2-2)); der Fonds ohne
Schuld liegt darum in jedem Jahr 10’284,2 Mio. Franken tiefer, 2040 bei 17,9 Prozent der Ausgaben. Angelegt sind dann noch
8,8 Prozent. Die Marken der drei Läufe (`uv run ahv run`, Jahrestabelle, Spalten `fund_invested`, `fund_excl_iv_debt` und
`fund`):

| Szenario | nichts mehr angelegt, Ende | Schuldzins ab | aufgebraucht, Ende | Linie mit der Forderung unter null, Ende |
|---|---|---|---|---|
| Basis | 2042 | 2043 | 2045 | 2047 |
| Tief | 2038 | 2038 | 2039 | 2040 |
| Hoch | nie | nie | nie | nie |

Das Jahr 2045 ist knapp: Ende 2044 stehen im Fonds ohne die Forderung noch 13 Mio. Franken, bei Ausgaben von 94 Mrd. im Jahr.

**Im Modell:** Parameter `fund_start` und `iv_debt_to_ahv`. Gleichungen `@eq-fonds` und `@eq-iv-schuld` im Kapitel
«Finanzierung und Fonds». Code `src/ahv_model/finance/fund.py`, Funktionen `carry_fund_forward` und `iv_debt_path`. Welche
Spalte «aufgebraucht» heisst, steht an einer einzigen Stelle: `USED_UP_COLUMN` in `src/ahv_model/finance/indicators.py`,
mit der Funktion `used_up`. Die Spalte des angelegten Geldes heisst dort `INVESTED_COLUMN`. Die Webseite liest die zwei
Marken aus `web_export.py`, Funktion `landmarks` (`fund_used_up_first` und `fund_debt_interest_first`).

**Regler:** ja, als Startwerte: `fund_start` (40’000 bis 80’000 Mio. Franken) und `iv_debt_to_ahv` (0 bis 15’000 Mio.
Franken); im Basisfall gelten die Werte der Rechnung 2025.

**Geprüft:** `tests/test_finance.py` (`test_fund_identity_holds_in_every_year_and_scenario`,
`test_accounts_hold_with_independent_sums`); `tests/test_reference_finanzen.py`
(`test_bfs_and_bsv_files_agree_on_the_shared_quantities`); `tests/test_back_calculation.py`
(`test_gap_of_the_fund_at_the_end_of_2025`); `tests/test_fund_used_up.py`: Beide Marken folgen der Jahrestabelle, alle
Stellen lesen dieselbe Spalte, der Schuldzins beginnt spätestens im Jahr nach «aufgebraucht», und kein Text der Seite nennt
den Fonds «leer».

**Festgelegt von:** der KI (Claude). Die Werte 2025 stammen aus der Rechnung und der Bilanz.

<a id="d-2-2"></a>

## D-2.2 Schuld der IV

**Frage:** Wie entwickelt sich die Schuld der Invalidenversicherung (IV) gegenüber der AHV in der Projektion?

**Entscheid:** Die Schuld bleibt im Basisfall nominal fest und trägt den Zins, den die Invalidenversicherung nach Gesetz
zahlt, und eine Rückzahlung ist ein Parameter mit Regler, im Basisfall null.

_Der Zins gilt ab Version 1.1_ ([Entscheid D-2.6 (Zins der IV, gebundenes Geld und Kosten des
Fonds)](D-2-fonds-und-anlageergebnis.md#d-2-6)). Vorher trug die Schuld im Modell keinen.

**Begründung:** Die Schuld ist seit Ende 2017 unverändert (10’284,2 Mio. Franken). Eine Rückzahlung regelt das Gesetz: Am
Ende eines Jahres geht an die AHV, was die IV an flüssigen Mitteln und Anlagen über 50 Prozent einer Jahresausgabe hinaus
hat (Art. 22 Abs. 1 Ausgleichsfondsgesetz). Nach einer ähnlichen Regel sank die Schuld von 2011 bis 2017 von 14,9 auf 10,3
Mrd. Franken. Ende 2025 hatte die IV nur 33 Prozent. Wachsen kann die Schuld nach geltendem Recht nicht, weil sich die Fonds
nicht gegenseitig finanzieren dürfen (Art. 3 Abs. 6).

Das BSV weist die jährliche Rückzahlung bis 2040 in allen drei Szenarien der IV mit null aus. Die IV hat nach seiner
Rechnung ab Ende 2031 selbst kein Geld mehr (Szenario «tief» 2030, «hoch» 2034). Die Annahme «keine Rückzahlung» ist bis
2040 also amtlich. Nach 2040 gilt sie als eigene Annahme weiter
([Entscheid L-1.5 (Annahmen nach den amtlichen Horizonten)](L-1-szenarien-und-rechtsstand.md#l-1-5)).

Sicher ist das nicht. Die Forderung erlischt nicht, sie steht aber gegen einen Schuldner, der bald kein eigenes Geld mehr
hat, und auch den Zins müsste die IV ab 2031 mit neuen Schulden zahlen. In die andere Richtung zeigen ältere Tabellen des
BSV: Die Ausgabe von 2023 rechnete im mittleren Szenario noch mit einer Rückzahlung ab 2027, jene von 2022 ab 2028.

Eine Rückzahlung lässt den Fonds im Jahr der Zahlung gleich: Aus einem Darlehen wird angelegtes Kapital. Ab dem Folgejahr
fällt darauf statt des Zinses der IV die Rendite an, oder der Schuldzins fällt weg. Das Anlageergebnis eines Jahres
rechnet mit der Schuld am Ende des Vorjahres:
$D^{\text{IV}}(t) = \max\bigl(D^{\text{IV}}(t-1) - R^{\text{IV}}(t),\, 0\bigr)$. Der Parameter macht die Annahme «keine
Rückzahlung» sichtbar und einstellbar.

**Quellen:**

- `ausgleichsfondsgesetz_2019` (Ausgleichsfondsgesetz), Art. 3 Abs. 6: keine Querfinanzierung; Art. 22 Abs. 1: Rückzahlung
  der IV.
- `bsv_fp_2026_iv_geltende_ordnung` (BSV, Finanzperspektiven der IV), alle drei Szenarien, Spalten «Flüssige Mittel und
  Anlagen», auch in Prozent der Ausgaben (2025 33 Prozent), und «Jährliche Schuldenrückzahlung», 2025 bis 2040; ältere
  Ausgaben auf derselben Seite des BSV.
- `bsv_svs_2026_iv_finanzen` (BSV, Finanzen der IV), Blatt «IV_AI_2.2», Zeile 69 «IV-Schulden bei AHV»: Stand seit 2010;
  Zeile 71: flüssige Mittel und Anlagen in Prozent der Ausgaben, 2025 34 Prozent, weil diese Statistik den Zins nicht zu den
  Ausgaben zählt.
- `compenswiss_geschaeftsbericht_2025` (compenswiss, Geschäftsbericht 2025), S. 70, Bilanz der AHV, Zeile «Darlehen
  gegenüber IV»; S. 5: kurzfristig keine Rückzahlung zu erwarten.

**Verworfene Alternativen:**

- Eine Rückzahlung im Basisfall: Das BSV rechnet bis 2040 in keinem Szenario damit, und für die Zeit danach gibt es keine
  amtliche Zahl.
- Die Schuld ohne Zins: Das Gesetz verlangt einen Zins, und die Rechnung der AHV bucht ihn (Entscheid D-2.6).
- Die Schuld abschreiben: Sie besteht rechtlich weiter und steht zum vollen Wert in der Bilanz.

**Wirkung:** Keine Rückzahlung heisst: Der Basisfall bleibt, wie er ist. Zahlte die IV alles bis 2040 zurück, in gleichen
Beträgen von 686 Mio. Franken im Jahr (Parameter `iv_debt_repayment`), läge der Fonds 2040 0,8 und 2070 3,7 Punkte einer
Jahresausgabe höher, und er wäre Ende 2047 statt 2045 aufgebraucht. Die Wirkung ist klein, weil die IV schon 2,1 Prozent
Zins zahlt.

**Im Modell:** Parameter `iv_debt_to_ahv` und `iv_debt_repayment` (0). Gleichungen `@eq-iv-schuld` und
`@eq-anlageergebnis` im Kapitel «Finanzierung und Fonds». Code `src/ahv_model/finance/fund.py`, Funktionen
`iv_debt_path` und `investment_result`.

**Regler:** ja, `iv_debt_repayment` von 0 bis 2’000 Mio. Franken pro Jahr.

**Geprüft:** `tests/test_finance.py` (`test_iv_debt_falls_by_the_repayment_and_not_below_zero`,
`test_a_repayment_of_the_iv_raises_the_investment_result_from_the_year_after`); die Rückzahlung von null an den drei
Blättern des BSV.

**Festgelegt von:** der KI (Claude).

<a id="d-2-3"></a>

## D-2.3 Anlageergebnis

**Frage:** Wie rechnet das Modell das Anlageergebnis des Fonds?

**Entscheid:** Mit der nominalen Rendite auf dem Geld, das am Ende des Vorjahres angelegt ist, und auf dem halben
Umlageergebnis des Jahres, dazu mit dem Zins der Invalidenversicherung und abzüglich der Kosten, alles ohne einen Wert, der
an den Tabellen des BSV geschätzt ist.

1. Bis 2040 gilt die reale Rendite des BSV von 2 Prozent, danach
   [Entscheid D-2.4 (Reale Rendite nach 2040)](D-2-fonds-und-anlageergebnis.md#d-2-4).
2. Dieselbe Rendite gilt in jedem Jahr; Schwankungen der Märkte bildet das Modell nicht ab.
3. Zins der IV, gebundenes Geld und Kosten kommen aus den Jahresrechnungen
   ([Entscheid D-2.6 (Zins der IV, gebundenes Geld und Kosten des Fonds)](D-2-fonds-und-anlageergebnis.md#d-2-6)).

_Punkt 3 gilt ab Version 1.1._ Vorher fiel die Rendite auch auf das Geld im Betrieb, und der Zins der IV und die Kosten
fehlten.

**Begründung:** Das BSV veröffentlicht seine Formel nicht, nur die reale Rendite von 2 Prozent, die es mit dem Mittel
der realen Renditen 1995–2023 begründet, und den Zins von 2,1 Prozent auf der Schuld der IV. Das Modell rechnet:

$$\begin{aligned}
K(t) &= \rho^{\text{nom}}(t)\,\Bigl(F(t-1) - D^{\text{IV}}(t-1) - q\, C(t-1) + \tfrac12\, U(t)\Bigr)
  - c\,\max\bigl(F(t-1) - D^{\text{IV}}(t-1),\, 0\bigr) + \iota(t)\, D^{\text{IV}}(t-1), \\
\rho^{\text{nom}}(t) &= \bigl(1 + \rho(t)\bigr)\bigl(1 + \pi(t)\bigr) - 1
\end{aligned}$$

Die Rendite fällt nur auf das angelegte Kapital, also ohne das Darlehen an die IV und ohne das Geld $q\, C(t-1)$, das im
Betrieb gebunden ist. Sie fällt auch auf das halbe Umlageergebnis, weil Einnahmen und Ausgaben über das ganze Jahr fliessen.
Im Mittel ist so das halbe Jahresergebnis angelegt. $\iota$ ist der Zins der IV, $c$ sind die Kosten der Verwaltung.

Auf die Zahlen des BSV angewandt, trifft diese Formel sein Anlageergebnis in allen drei Szenarien 2026–2035 auf höchstens 21
Mio. Franken pro Jahr, ohne dass ein Wert an den Tabellen geschätzt ist. Die Formel bis Version 1.0 lag bis 40 Mio. Franken
daneben. Das sah genau aus, weil sich zwei Lücken fast aufhoben: Der Zins der IV fehlte, und auch Geld, das nicht angelegt
ist, brachte eine Rendite.

Das BSV rechnet mit fast derselben Formel. Nur misst es das gebundene Geld nach seinen Tabellen an den Ausgaben desselben
Jahres. Schätzt man die drei Werte so frei an den Tabellen 2027–2035, kommen in allen drei Szenarien zusammen 8,0 Prozent der
Ausgaben als gebundenes Geld, 0,10 Prozent Kosten und 2,12 Prozent Zins der IV heraus, und der grösste Rest ist 0,5 Mio.
Franken. Mit den Ausgaben des Vorjahres wären es 3,4 Mio. Das Modell übernimmt diese Werte nicht. An einer fremden Projektion geschätzte Werte
wären eine Eichung ([Entscheid D-4.3 (Basisfall mit den veröffentlichten
Annahmen)](D-4-abgleich-mit-dem-bsv.md#d-4-3)). Zu konstanten Preisen entwertet das BSV das Kapital des Vorjahres um die
Teuerung; das ist dasselbe, wie jeden Betrag durch den Preisindex zu teilen.

**Quellen:**

- `bsv_fp_2026_lesehilfe` (BSV, Lesehilfe AHV-Tabelle), S. 4, Kommentar 11: reale Rendite 2 Prozent, der Kapitalertrag
  enthält die Rendite der IV-Schuld (2,1 Prozent); Kommentar 13: Kapital zu konstanten Preisen.
- `bsv_fp_2026_geltende_ordnung_nominal` (BSV, Finanzperspektiven zu laufenden Preisen), Blätter «Referenzszenario»,
  «Szenario tief» und «Szenario hoch»: Kapital, Ausgaben, Umlageergebnis und Anlageergebnis 2026–2040.

**Verworfene Alternativen:**

- Rendite auf dem ganzen Fonds des Vorjahres, $\rho^{\text{nom}}(t)\,F(t-1)$: verzinst das Darlehen an die IV wie eine
  Anlage, lässt das halbe Umlageergebnis weg und passt nicht zu den Tabellen des BSV.
- Die Formel ohne Zins der IV, gebundenes Geld und Kosten (bis Version 1.0): lässt einen Zins weg, den das Gesetz verlangt,
  und trifft die Tabellen nur, weil sich zwei Lücken aufheben.
- Die drei Werte an den Tabellen des BSV schätzen, oder einen festen Betrag und einen Zins je Szenario: trifft die Tabellen
  besser, wäre aber eine Eichung an der Projektion.

**Wirkung:** Auf den Zahlen des BSV 2026–2035 liegt der grösste Rest der Formel des Modells bei 11,8 Mio. Franken
(Referenz), 9,2 (tief) und 20,8 (hoch), bis Version 1.0 waren es 39,8, 39,7 und 39,3. Eine Form mit einem festen Betrag $Q$,
der nicht angelegt ist, und einem Zins $\iota$, beide je Szenario an den Tabellen geschätzt, käme auf 7,7, 5,7 und 16,6 Mio.
Franken, mit einem Betrag von 9,0, 6,5 und 11,6 Mrd. Franken und einem Zins von 2,66, 2,00 und 3,31 Prozent (Kapitel
«Finanzierung und Fonds», Tabelle der alternativen Form; gerechnet von `uv run ahv build-docs`). Was Zins, gebundenes Geld
und Kosten am Fonds ändern, steht in Entscheid D-2.6.

**Im Modell:** Parameter `fund_real_return` (2 Prozent, amtlich bis 2040), `inflation` (Teuerung des BSV),
`iv_debt_interest`, `fund_tied_up_contribution_share` und `fund_cost_rate`.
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

Andere Stellen nennen andere Realzinsen: die EFV langfristig 1,4 Prozent, die EU 2 Prozent ab 2052. Der Wert der EFV ist
ein Zins für öffentliche Haushalte und keine Rendite eines Anlagefonds. Die EU nimmt ihre 2 Prozent auch als reale Rendite
der öffentlichen Pensionsfonds. Beides zeigt, wie weit die Annahmen auseinanderliegen. Die
Bandbreite der Sensitivität von 1 bis 3 Prozent enthält den Wert der EFV
([Entscheid L-3.1 (Bandbreiten der Sensitivität)](L-3-sensitivitaet-und-unsicherheit.md#l-3-1)). Eine amtliche
Bandbreite gibt es nicht; ±1 Prozentpunkt ist darum eine Empfindlichkeit, kein Szenario.

Die Rendite gilt nur für Vermögen. Ist kein Geld mehr angelegt, fällt auf der aufgelaufenen Lücke ein eigener Zins an, den die
Rendite nicht ändert ([Entscheid D-2.5 (Negativer Fonds)](D-2-fonds-und-anlageergebnis.md#d-2-5)). Eine höhere Rendite
senkt den Fonds darum in keinem Jahr.

**Quellen:**

- `bsv_fp_2026_lesehilfe` (BSV, Lesehilfe AHV-Tabelle), S. 4, Kommentar 11: erwartete reale Rendite 2 Prozent pro Jahr.
- `efv_langfristperspektiven_2024` (EFV, Langfristperspektiven 2024), S. 21, Tabelle 2: Realzins langfristig 1,4
  Prozent.
- `ec_ageing_report_2024_assumptions` (Europäische Kommission, Ageing Report 2024), S. 73, Abschnitt 4.1.1 und Tabelle
  I.4.1: Realzins 2 Prozent ab 2052; S. 74, Abschnitt 4.1.2: derselbe Satz als Rendite der öffentlichen Pensionsfonds.

**Verworfene Alternativen:**

- Der Realzins der EFV (1,4 Prozent) ab 2041: ein Sprung 2041 ohne Grund im Fonds der AHV; der Wert liegt in der
  Bandbreite der Sensitivität.
- Ein Zeitpfad der Rendite oder Schwankungen wie an den Märkten: Es gibt keine Grundlage für einen Pfad; das Modell
  rechnet in jedem Jahr dieselbe Rendite.

**Wirkung:** Bis 2040 keine, danach sehr klein, weil im Basisfall schon ab 2043 nichts mehr angelegt ist. Mit einem
Prozentpunkt mehr läge der Fonds 2070 bei −111,7 statt −111,8 und 2130 bei −98,5 statt −98,7 Prozent einer Jahresausgabe
([Kernzahlen der Läufe](kernzahlen.md#alternative_rendite_plus_1)), mit einem Prozentpunkt weniger 2130 bei −98,8 Prozent
([Kernzahlen der Läufe](kernzahlen.md#alternative_rendite_minus_1)). Das Umlageergebnis ändert sich nicht. Stärker wirkt die
Rendite in den Jahren mit Vermögen: Mit real 1,5 statt 2 Prozent schon ab 2026 stünde der Fonds 2040 3,4 und 2070 4,3 Punkte
tiefer (Parameter `fund_real_return`). Bis Version 1.0 galt die Rendite auch als Schuldzins. So gerechnet gäben ein
Prozentpunkt mehr und einer weniger 2130 −396 und +39 Prozent, eine höhere Rendite schadete also. Das kommt vom Schuldzins,
dessen Wirkung der Entscheid D-2.5 zeigt.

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

1. Ist das verzinste Kapital $X(t) = F(t-1) - D^{\text{IV}}(t-1) - q\, C(t-1) + \tfrac12 U(t)$ negativ, gilt der Zins
   $\rho^{\text{nom}}_{-}(t) = \bigl(1 + \rho_{-}(t)\bigr)\bigl(1 + \pi(t)\bigr) - 1$ mit dem realen Schuldzins $\rho_{-}$.
2. Ein negativer Fonds zeigt nur, wie gross die Lücke der geltenden Ordnung ohne Reformen wäre.
3. Eine höhere Rendite des Vermögens senkt den Fonds in keinem Jahr.

_Gilt ab Version 1.1._ Bis Version 1.0 war der Schuldzins die Rendite des Vermögens plus ein Zuschlag mit Basis 0
(Parameter `fund_real_return_spread_when_negative`). Im Basisfall ergeben beide Fassungen dieselben Zahlen, bis aufs letzte
Bit. Wer die Rendite verstellte, verstellte aber auch den Schuldzins; mit 2,2 statt 2 Prozent lag der Fonds darum 2070 und
2100 tiefer als ohne die bessere Rendite. Ebenfalls ab Version 1.1 zählt das Geld, das im Betrieb gebunden ist, nicht mehr
zum verzinsten Kapital ([Entscheid D-2.6 (Zins der IV, gebundenes Geld und Kosten des
Fonds)](D-2-fonds-und-anlageergebnis.md#d-2-6)). Mit den drei Teilen jenes Entscheids
zusammen beginnt der Schuldzins im Basisfall zwei Jahre früher, 2043 statt 2045.

**Begründung:** Das Gesetz sieht einen negativen Fonds nicht vor: Der Fonds darf in der Regel nicht unter den Betrag
einer Jahresausgabe sinken (Art. 107 Abs. 3 AHVG). Vorher würde die Politik handeln. Das Modell zeigt aber die geltende
Ordnung ohne Reformen ([Entscheid L-1.4 (Geltende Ordnung ohne Reformen)](L-1-szenarien-und-rechtsstand.md#l-1-4)).
Würde es beim Erreichen von null abbrechen oder den Fonds bei null festhalten, verschwände genau die Grösse, die eine
Reform schliessen müsste. Darum rechnet es weiter, und der negative Stand ist die aufgelaufene Lücke.

Eine Lücke, die Jahr für Jahr finanziert werden muss, kostet Zins. Ohne Zins wäre sie zu klein. Welcher Zins gilt, ist
offen; das BSV nennt keinen. Seine Tabellen zeigen ihn aber. Im Szenario «tief» ist das Kapital ohne IV-Schuld Ende 2036
negativ und das Anlageergebnis ab 2037, 2040 sind es −1’100 Mio. Franken. Rechnet man den Zins der IV und das Geld im
Betrieb heraus, trifft real 2 Prozent (nominal 3,02) sein Anlageergebnis 2036 bis 2040 auf höchstens 53 Mio. Franken, und
die Tabelle ist dort auf 100 Mio. gerundet ([Entscheid D-2.1 (Fonds und Schuld der
IV)](D-2-fonds-und-anlageergebnis.md#d-2-1)). Noch genauer zeigen es die Tabellen der IV. Dort sind die flüssigen Mittel in
der Referenz ab 2031 negativ, und derselbe Satz von real 2 Prozent gilt über und unter null: 2027 bis 2035 trifft er alle 27 Werte der drei
Szenarien auf 0,5 Mio. Franken, 10 davon mit einem negativen Bestand am Ende des Vorjahres.
Diesen Satz nimmt der Basisfall; auch die EU rechnet ab 2052 mit 2 Prozent Realzins, die EFV langfristig mit 1,4 Prozent.

Rendite und Schuldzins sind zwei verschiedene Dinge. Die Rendite sagt, was Aktien, Obligationen und Immobilien des Fonds
einbringen. Der Schuldzins sagt, was es kostet, Geld zu leihen. Bringen die Anlagen mehr, wird das Leihen nicht teurer.
Ein gemeinsamer Satz liess eine bessere Rendite in den Jahren mit Lücke schaden; das ist in der Sache falsch und auf der
Webseite nicht zu verstehen. Mit zwei Sätzen gilt: Das Anlageergebnis steigt mit der Rendite, solange Vermögen da ist, und bleibt
sonst gleich; ein höherer Stand Ende eines Jahres gibt einen höheren Stand Ende des nächsten. Darum liegt der Fonds mit
einer höheren Rendite in jedem Jahr mindestens gleich hoch.

Im Basisfall rechnet das Modell ab 2043 Schuldzins. Das Geld im Fonds ist von 2045 bis zum Ende der Rechnung 2130
aufgebraucht, mit der Forderung an die IV liegt der Fonds von 2047 bis 2130 unter null. Der Zins kostet, nach Abzug des Zinses der IV, 2090 6,0 und 2100 6,6
Prozent einer Jahresausgabe, während das Umlageergebnis 2100 +2,6 Prozent bringt (Kapitel «Unklarheiten und Streitpunkte»,
Abschnitt «Zerlegung und Wertung»). In der Monte-Carlo-Simulation schwanken beide Sätze gemeinsam mit der gezogenen Abweichung der
Rendite ([Entscheid L-4.2 (Zufallsgrössen und Prozesse)](L-4-stochastische-projektion.md#l-4-2)); einen eigenen Verlauf des Schuldzinses
gibt es dort nicht.

**Verlauf nach 2095 und Wirkung des Schuldzinses (Referenzszenario).** Der Fonds fällt bis zum Tiefpunkt 2102 auf −214,6 Prozent
einer Jahresausgabe und liegt 2130 noch bei −98,7 Prozent. Der Wiederanstieg kommt nicht von einer Reform: Die Einkommen,
auf denen Beiträge bezahlt werden, wachsen schneller als die Renten. Rund zwei Drittel davon kommen von der Annahme, dass
diese Einkommen nach 2040 jedes Jahr 0,4 Prozent schneller wachsen als der Lohnindex
([Entscheid B-1.4 (Strukturfaktor nach 2040)](B-1-loehne.md#b-1-4)), ein Drittel vom Mischindex, der im Gesetz steht. Er
lässt die Renten rund 0,2 Prozent im Jahr langsamer wachsen als den Lohnindex, bis 2130 zusammen 21 Prozent. Dazu steigt der
Altersquotient nach 2075 nur noch langsam. Fehlt eines von beiden, erholt sich der Fonds bis 2130 nicht: Ohne den
Strukturfaktor ab 2041 stünde er 2130 bei −1’726 Prozent, mit Renten ganz nach den Löhnen ab 2041 bei −1’044. Das
Umlageergebnis wird ab etwa 2090 positiv und bremst die Schuld. Der Schuldzins bestimmt, wie tief der Fonds fällt und ob er
sich erholt: Mit 3 statt 2 Prozent Schuldzins fällt er bis 2126 auf −399 Prozent und steht 2130 bei −396, mit 4 Prozent fällt
er bis 2130 weiter auf −1’020 Prozent. Die Zahlen prüft `tests/test_fund_course.py`.

**Quellen:**

- `ahvg_2026` (AHVG), Art. 107 Abs. 3: Der Fonds darf in der Regel nicht unter den Betrag einer Jahresausgabe sinken.
- `bsv_fp_2026_geltende_ordnung_nominal` (BSV, Finanzperspektiven zu laufenden Preisen), Blatt «Szenario tief», Zellen
  O24 bis O27: Anlageergebnis 2037 bis 2040; Spalte «Kapital ohne IV-Schuld»: Ende 2036 −600 Mio. Franken.
- `bsv_fp_2026_iv_geltende_ordnung` (BSV, Finanzperspektiven der IV), alle drei Szenarien, Spalten «Umlageergebnis mit
  Zinsaufwand», «Anlageergebnis ohne Zinsaufwand» und «Flüssige Mittel und Anlagen»: Anlageergebnis über und unter null.
- `efv_langfristperspektiven_2024` (EFV, Langfristperspektiven 2024), S. 21, Tabelle 2: Realzins langfristig 1,4
  Prozent.
- `ec_ageing_report_2024_assumptions` (Europäische Kommission, Ageing Report 2024), S. 73, Abschnitt 4.1.1 und Tabelle
  I.4.1: Realzins 2 Prozent ab 2052.

**Verworfene Alternativen:**

- Derselbe Satz wie auf dem Vermögen, mit einem Zuschlag (die Fassung bis Version 1.0): Eine bessere Rendite schadet dann,
  sobald nichts mehr angelegt ist.
- Der Realzins der EFV (1,4 Prozent) im Basisfall: Das BSV belastet ein negatives Kapital mit 2 Prozent; der Wert der
  EFV steht als Alternative.
- Den Fonds bei null festhalten oder den Lauf abbrechen: verdeckte die Grösse der Lücke der geltenden Ordnung.
- Eine Schuld ohne Zins: unterschätzte die Lücke; die Wirkung zeigt der Schuldzins 0.

**Wirkung:** Mit dem Realzins der EFV auf der Schuld (1,4 Prozent) läge der Fonds 2070, 2100 und 2130 bei −101, −166 und
−3 statt −112, −214 und −99 Prozent einer Jahresausgabe, ohne Realzins (0 Prozent) bei −81, −90 und +109 Prozent (Kapitel
«Unklarheiten und Streitpunkte», Abschnitt «Annahmen von Modul D»; gerechnet von `uv run ahv build-docs`). Mit einem
Prozentpunkt weniger liegt er 2130 bei +39,8, mit einem Prozentpunkt mehr bei −396,2 Prozent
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

_Gilt ab Version 1.1._ Vorher brachte auch das im Betrieb gebundene Geld die Rendite der Anlagen, und der Zins der IV und die Kosten
fehlten.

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

**Wirkung:** Alle drei Teile zusammen ändern den Fonds im Basisfall 2030 um +0,1, 2040 um −0,1, 2050 um −0,7 und 2070 um
−3,2 Punkte einer Jahresausgabe. Einzeln sind sie grösser: Der Zins der IV gibt 2040 +4,6 und 2070 +12,2 Punkte, das
gebundene Geld −4,0 und −14,4, die Kosten −0,8 und −1,1 (Läufe mit den Parametern auf null). Ab 2053 überwiegt das gebundene
Geld, weil es mit den Beiträgen wächst und die Schuld der IV nicht. Mit den Kosten zusammen ist die Wirkung schon ab 2037 leicht
negativ. Zahlt die IV ab 2027 nur 1 Prozent, wie das BSV für seine
Reform annimmt, liegt der Fonds 2040 2,2 und 2070 6,1 Punkte tiefer
([Kernzahlen der Läufe](kernzahlen.md#iv_zins_1_ab_2027)).

**Im Modell:** Parameter `iv_debt_interest`, `fund_tied_up_contribution_share` und `fund_cost_rate`; Szenariodatei
`iv_zins_1_ab_2027.yaml`. Gleichung `@eq-anlageergebnis` im Kapitel «Finanzierung und Fonds». Code
`src/ahv_model/finance/fund.py`, Funktion `investment_result`.

**Regler:** nein auf der Webseite; der Satz ist Sache des Verwaltungsrats, die anderen zwei Werte stehen in der Bilanz.

**Geprüft:** `tests/test_finance.py`
(`test_the_debt_of_the_iv_bears_interest_and_the_money_tied_up_bears_none`).

**Festgelegt von:** der KI (Claude).

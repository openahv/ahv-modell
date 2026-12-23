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

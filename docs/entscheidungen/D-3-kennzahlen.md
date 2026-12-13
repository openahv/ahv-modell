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
3. Keine Kennzahl auf Vorrat: Die Wirkung auf das Budget eines Medianhaushalts kommt mit den Reformmodulen.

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

**Wirkung:** Kennzahlen ändern keine Beträge. Im Basisfall beträgt der Fonds 113,2 Prozent der Ausgaben 2025, 35,8
Prozent 2040 und 27,2 Prozent 2130 ([Kernzahlen der Läufe](kernzahlen.md)).

**Im Modell:** Code `src/ahv_model/finance/indicators.py`, Funktionen `fund_ratio`, `pay_as_you_go_share`,
`workers_per_pensioner`, `old_age_dependency_ratio`, `required_contribution_points` und `required_vat_points`;
Kapitel «Finanzierung und Fonds», Abschnitt «Kennzahlen». Parameter: keiner eigens; die Lohnprozente lesen
`contribution_calibration`.

**Regler:** nein, das sind Definitionen.

**Geprüft:** `tests/test_finance.py` (`test_indicators_follow_their_formulas`, `test_pay_as_you_go_share_by_hand`,
`test_workers_per_pensioner_by_hand`, `test_key_quantities_of_the_sensitivity_are_columns_of_the_yearly_table`).

**Festgelegt von:** der KI (Claude). Die Definition des Altersquotienten ist die des BFS.

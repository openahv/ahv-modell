# D-5 Kapital pro Geburt

Teil von [D Finanzen](README.md#d-finanzen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Der Reformhebel «Kapital pro Geburt» legt für jedes Kind einen Betrag in einen eigenen, angelegten Fonds, der später eine lebenslange Rente zahlt und AHV-Rente ersetzt. Diese Seite regelt, was der Hebel bedeutet, wer ihn bezahlt, wie das Kapital zur Rente wird und wie er auf die Rechnung der AHV wirkt. Im Basisfall ist er aus; die Formeln stehen im Kapitel «Reformmodule» des Methodenberichts.

<a id="d-5-1"></a>

## D-5.1 Hebel und Auslegung

**Frage:** Was heisst «Kapital pro Geburt», und mit welchen Vorgaben rechnet das Modell, wenn jemand den Hebel einschaltet?

**Entscheid:** Für jedes Kind, das ab dem Startjahr in der Schweiz geboren wird, fliesst einmal bei der Geburt ein Betrag in einen eigenen Fonds. Der Hebel ist im Basisfall aus (Betrag 0); beim Einschalten schlägt die Webseite 30’000 Franken ab 2030 vor.

1. Betrag: Franken pro Geburt zu Preisen des Startjahres (Vorgabe beim Einschalten 30’000). Einstellung: mit den Preisen fortgeschrieben (Vorgabe) oder nominal fest.
2. Startjahr: erstes Geburtsjahr mit Einlage, Vorgabe 2030; die Auszahlung beginnt für jeden Jahrgang mit seinem Referenzalter, für den Jahrgang 2030 also 2095.
3. Gezählt werden die Lebendgeburten, die Modul A für die Schweiz rechnet (Wohnbevölkerung); Kinder, die später zuwandern, bekommen kein Kapital.
4. Der Hebel ist ein eigener Fonds ausserhalb des AHV-Fonds. Er wirkt auf die AHV nur über die ersetzte Rente (Entscheid D-5.4) und, wenn der AHV-Fonds die Einlagen zahlt, über die Ausgaben (Entscheid D-5.2).

**Begründung:** Die Idee eines Kapitals für jedes Neugeborene, das bis zum Rentenalter wächst, ist ein Vorschlag aus der Fachdiskussion; das Modell soll zeigen, wie viel er langfristig bewirkt, ohne ihn zu bewerten. Aus «30’000 Franken ab 2030 mit Auszahlung 2095» folgt die Auslegung: einmalige Einlage bei der Geburt, Auszahlung ab dem Referenzalter. Ein Betrag «im Wert von 2030» behält nur mit den Preisen seinen Wert; darum ist die Preisanpassung die Vorgabe, «nominal fest» der Gegenfall. Dass der Hebel im Basisfall aus ist, hält die geltende Ordnung unverändert ([Entscheid L-1.4 (Geltende Ordnung ohne Reformen)](L-1-szenarien-und-rechtsstand.md#l-1-4)); ein Test prüft, dass der Basisfall dabei bitgleich bleibt.

**Quellen:**

- `entscheid_l_1_4`: Entscheid L-1.4, die Ergebnisse zeigen die geltende Ordnung.
- `ahvg_2026`: AHVG, Art. 21 Abs. 1 (Referenzalter), Art. 107 Abs. 1 (der AHV-Ausgleichsfonds nimmt die Einnahmen nach Art. 102 auf und trägt die Leistungen; ein Kapital für Neugeborene ist darin nicht vorgesehen, der Hebel braucht also eine Gesetzesänderung).

**Verworfene Alternativen:**

- Einlage jedes Jahr bis zum Rentenalter: verlangt eine zweite Annahme (Höhe je Jahr), die der Hebel nicht hat.
- Einlage auch für zugewanderte Kinder: Das Modell kennt die Kinder, die später kommen, nur als Bestand; die Gesetzesidee knüpft an die Geburt an.
- Betrag als Anteil am Lohn: eine andere Reform.

**Wirkung:** Im Basisfall keine (Hebel aus, Läufe bitgleich zum Stand vor dem Hebel). Mit 30’000 Franken ab 2030 und dem Bund als Zahler beträgt die Einlage 2030 rund 2,6 Mrd. Franken (Tabelle in [Empfindlichkeit der Reformhebel](../hebel-empfindlichkeit.md), erzeugt von `scripts/hebel_empfindlichkeit.py`).

**Im Modell:** Parameter `birth_capital_amount`, `birth_capital_start_year`, `birth_capital_price_indexed`; Gleichung `@eq-kap-einzahlung` im Kapitel «Reformmodule»; Funktion `payments_per_birth` in `src/ahv_model/reforms/capital.py`.

**Regler:** ja: Betrag 0 bis 100’000 Franken in Stufen von 1’000, Startjahr 2026 bis 2060, Preisanpassung 0 oder 1.

**Geprüft:** `tests/test_birth_capital.py` (`test_lever_is_off_in_the_base_case`, `test_payments_per_birth_follow_prices_or_stay_fixed`); `ahv check` und Vergleich der Läufe Basis, Tief und Hoch mit dem Stand vor dem Hebel (bitgleich).

**Festgelegt von:** der KI (Claude).

<a id="d-5-2"></a>

## D-5.2 Finanzierung und Anlage

**Frage:** Wer zahlt das Kapital, und welche Rendite erzielt es?

**Entscheid:** Vorgabe: Der Bund zahlt die Einlagen aus dem Bundeshaushalt, ausserhalb der AHV. Einstellung: Der AHV-Fonds zahlt sie. Das Kapital rentiert wie der AHV-Fonds im Modell (2 Prozent real), einstellbar um einen Unterschied.

1. Bund (Vorgabe): Die Einlagen belasten die Rechnung der AHV nicht; das Modell zeigt sie als eigene Linie «Einlagen, die der Bund zahlt».
2. AHV-Fonds: Die Einlagen sind eine Ausgabe der AHV; sie senken den Fonds, zählen aber nicht zur Grundlage des Bundesbeitrags (Entscheid D-5.4).
3. Rendite: nominal $(1 + \rho_t + \delta)(1 + \pi_t) - 1$ mit der realen Rendite $\rho_t$ des AHV-Fonds (`fund_real_return`, nach 2040 `fund_real_return_after_2040`), dem Unterschied $\delta$ (Vorgabe 0) und der Teuerung $\pi_t$. Ströme zählen für das halbe Jahr, wie im AHV-Fonds ([Entscheid D-2.3 (Anlageergebnis)](D-2-fonds-und-anlageergebnis.md#d-2-3)).

**Begründung:** Der Hebel soll die AHV entlasten. Zahlt die AHV das Kapital selbst, verschiebt der Hebel Lasten nur in der Zeit: heute weniger Fonds, in Jahrzehnten weniger Rente. Beide Wege werden gezeigt, weil sie je eine andere Frage beantworten: Was bringt der Hebel der AHV (Bund zahlt), und was kostet er sie, wenn sie ihn selbst trägt. Die Rendite ist die des AHV-Fonds mit derselben Quelle, damit der Hebel nicht durch eine günstigere Annahme besser aussieht; wer eine andere Anlage prüfen will, stellt den Unterschied ein. Die Sensitivität (2, 3 und 4 Prozent) zeigt, wie stark die Wirkung an der Rendite hängt.

**Quellen:**

- `bsv_fp_2026_lesehilfe`: BSV, Finanzperspektiven 2026, S. 4, Kommentar 11 (erwartete reale Rendite von 2 Prozent pro Jahr).
- `ahvg_2026`: AHVG, Art. 107 Abs. 1 und 3 (Ausgleichsfonds; Mindestbetrag einer Jahresausgabe).

**Verworfene Alternativen:**

- Eigene Rendite ohne Bezug zum AHV-Fonds: kein belegter Wert.
- Nur die Finanzierung durch den Bund: verdeckt, dass der Hebel bei Zahlung durch die AHV die Lage bis 2100 verschlechtert.
- Anlage in Risikoklassen mit eigener Streuung: keine Annahme im Modell; die Unsicherheit der Rendite zeigt die Sensitivität.

**Wirkung:** Bei 2 Prozent real und Zahlung durch den Bund liegt der AHV-Fonds 2100 bei −147,8 Prozent einer Jahresausgabe (ohne Hebel −150,6). Zahlt die AHV selbst, sinkt er schon 2070 auf −232,8 Prozent (ohne Hebel −86,4) und 2100 auf −436,3 Prozent. Bei 4 Prozent real beträgt die Entlastung der AHV 2100 11,5 Mrd. Franken statt 2,6 bei 2 Prozent (alles zu Preisen von 2025; Tabelle in [Empfindlichkeit der Reformhebel](../hebel-empfindlichkeit.md)).

**Im Modell:** Parameter `birth_capital_financed_by_ahv`, `birth_capital_return_difference`; Gleichung `@eq-kap-kapital`; Spalten `birth_capital_payments_ahv` und `birth_capital_payments_federal` der Jahrestabelle; Funktion `run_birth_capital` in `src/ahv_model/reforms/__init__.py`.

**Regler:** ja: Finanzierung 0 oder 1; Unterschied zur Rendite −3 bis +3 Prozentpunkte in Stufen von 0,1.

**Geprüft:** `tests/test_birth_capital.py` (`test_capital_balance_closes_every_year`, `test_ahv_financing_is_an_expenditure_the_federal_way_is_not`, `test_higher_return_gives_more_relief`).

**Festgelegt von:** der KI (Claude).

<a id="d-5-3"></a>

## D-5.3 Rentenumwandlung und Kollektiv

**Frage:** Wie wird aus dem Kapital eine lebenslange Rente, und was geschieht mit dem Kapital von Verstorbenen und Ausgewanderten?

**Entscheid:** Jeder Jahrgang und jedes Geschlecht ist ein Topf. Ab dem Referenzalter erhält jede überlebende Person dieselbe Rente, die mit den Preisen steigt und das Kapital des Topfes gerade aufbraucht; das Kapital der Verstorbenen bleibt im Topf.

1. Rente: $R = K_{T-1} / \sum_{t \ge T} N_t P_t w_t$ mit Überlebenden $N_t$ aus den Geburten und den Sterbewahrscheinlichkeiten von Modul A, Preisindex $P_t$ und Gewichten $w_t$ der Rendite (Gleichungen `@eq-kap-rente` und `@eq-kap-barwert`).
2. Rentenbarwert $a_T$: die erste Jahresrente ist das Kapital je überlebende Person bei Rentenbeginn geteilt durch $a_T$; der Barwert nutzt Überleben und Rendite des Modells, nach 2130 die Werte von 2130.
3. Rentenbeginn: das erste Jahr, in dem der Jahrgang das Referenzalter des Jahrgangs und Geschlechts erreicht hat ([Entscheid C-1.1 (Referenzalter je Jahrgang, einmal für alle Module)](C-1-rentenalter-und-rentenbezug.md#c-1-1)).
4. Vereinfachung: Überlebende zählen nur aus den Geburten des Jahrgangs, ohne Zu- und Auswanderung. Wer auswandert, behält den Anspruch, wie wenn er bliebe; die Rente fliesst auch ins Ausland.

**Begründung:** Eine Rente, die das Kapital gerade aufbraucht, ist die einfachste Art, es lebenslang auszuzahlen; ein Topf je Jahrgang und Geschlecht braucht keine Annahme über Verteilung zwischen Männern und Frauen und folgt den Referenzaltern beider. Dass die Verstorbenen im Topf bleiben (Tontine), ist die Voraussetzung dafür, dass die Rente höher ist als eine Rückzahlung des Kapitals; so arbeitet jede Rentenversicherung im Kollektiv. Dass das Kapital für alle Überlebenden gleich hoch ist, vermeidet jede Annahme über die Streuung der Lebensdauer innerhalb des Jahrgangs. Eine Rente mit den Preisen erhält den Wert über Jahrzehnte; eine feste nominale Rente verlöre bei 2 Prozent Teuerung in 35 Jahren die Hälfte.

**Quellen:**

- `ahvg_2026`: AHVG, Art. 21 Abs. 1 (Referenzalter), Art. 33ter (Rentenanpassung).
- Sterbewahrscheinlichkeiten: Modul A, Methodenbericht Kapitel «Demografie».

**Verworfene Alternativen:**

- Rente nach Lebenserwartung des Jahres, nicht des Jahrgangs: übersieht, dass spätere Jahrgänge länger leben.
- Rückzahlung des Kapitals an die Erben: wäre keine Altersvorsorge.
- Feste nominale Rente: erodiert mit den Preisen.
- Kapital der Auswandernden auszahlen: verlangt Annahmen über Rückwanderung und Anspruchsrecht, die der Hebel nicht hat.

**Wirkung:** Das Kapital eines Topfes ist nach der letzten Rente genau aufgebraucht (Test); der Rentenbarwert hängt von Überleben und Rendite ab. Die Höhe der Rente für den Jahrgang 2030 ist 2095 deutlich unter der durchschnittlichen AHV-Rente, der Deckel (Entscheid D-5.4) greift darum im Basisfall nicht.

**Im Modell:** Gleichungen `@eq-kap-rente` und `@eq-kap-barwert` im Kapitel «Reformmodule»; Funktionen `annuity_factor`, `survival_of_cohort`, `capital_fund` in `src/ahv_model/reforms/capital.py`.

**Regler:** nein, ein Rechenweg ohne eigenen Sachwert; die Rendite hat einen Regler (Entscheid D-5.2).

**Geprüft:** `tests/test_birth_capital.py` (`test_annuity_factor_by_hand`, `test_annuity_factor_without_return_is_the_expected_number_of_pension_years`, `test_capital_of_one_cohort_is_used_up_exactly`, `test_survival_of_a_cohort_follows_the_death_probabilities`).

**Festgelegt von:** der KI (Claude).

<a id="d-5-4"></a>

## D-5.4 Ersatz der AHV-Rente

**Frage:** Wie wirkt die Rente des Fonds auf die Ausgaben der AHV und auf den Bundesbeitrag?

**Entscheid:** Die Rente des Fonds ersetzt AHV-Rente bis zur Höhe der durchschnittlichen Altersrente des Geschlechts in der Schweiz. Die ersetzte Rente senkt die Ausgaben der AHV und damit den Bundesbeitrag; Einlagen aus dem AHV-Fonds zählen nicht zur Grundlage des Bundesbeitrags.

1. Entlastung $E_t = \sum N_t \min(R P_t, m_{s,t})$ mit der durchschnittlichen Altersrente $m_{s,t}$ (mit 13. Altersrente), nach Geschlecht (Gleichung `@eq-kap-entlastung`).
2. Die Entlastung senkt die Ordentlichen Renten und die 13. Altersrente im Verhältnis 12 zu 1; der Rest der Rente des Fonds, über $m_{s,t}$ hinaus, wird ausbezahlt, ersetzt aber keine AHV-Rente.
3. Der Bundesbeitrag beträgt 20,2 Prozent der Ausgaben der AHV (Art. 103 AHVG) und sinkt mit der Entlastung. Einlagen des AHV-Fonds in das Kapital sind keine Leistung und zählen nicht zur Grundlage.

**Begründung:** Die Rente des Fonds soll die AHV entlasten: Sie tritt an die Stelle eines Teils der AHV-Rente. Der Deckel bei der durchschnittlichen Altersrente verhindert, dass der Fonds mehr entlastet, als die AHV zahlt; die Verteilung der Renten innerhalb eines Jahrgangs kennt das Modell nicht, daher der Durchschnitt (eine Grenze). Der Bundesbeitrag ist nach Art. 103 AHVG ein fester Anteil der jährlichen Ausgaben der Versicherung; wenn die AHV weniger Rente zahlt, sinkt er. Die Einlagen des AHV-Fonds in einen anderen Fonds sind keine Ausgabe für Leistungen (Art. 107 Abs. 1 AHVG nennt als Belastung die Leistungen und Zuschüsse); würden sie in die Grundlage eingehen, zahlte der Bund einen Fünftel dieser Einlagen mit, was das Gesetz nicht beabsichtigt.

**Quellen:**

- `ahvg_2026`: AHVG, Art. 103 (Bundesbeitrag 20,2 Prozent der jährlichen Ausgaben der Versicherung), Art. 107 Abs. 1 (Belastung des Ausgleichsfonds durch Leistungen).

**Verworfene Alternativen:**

- Keine Obergrenze: Die Rente des Fonds könnte die AHV-Rente übersteigen; die Entlastung wäre grösser als die Ausgaben.
- Obergrenze bei der Maximalrente: wäre ein zweiter Wert ohne Bezug zur mittleren Rente der Jahrgänge.
- Einlagen des AHV-Fonds zählen zur Grundlage des Bundesbeitrags: ein Nebeneffekt, der keiner gesetzlichen Regel folgt.

**Wirkung:** Mit 30’000 Franken ab 2030 und 2 Prozent real beträgt die Entlastung der AHV 2100 2,6 Mrd. Franken zu Preisen von 2025, bei 4 Prozent 11,5 Mrd. Franken (Tabelle in [Empfindlichkeit der Reformhebel](../hebel-empfindlichkeit.md)).

**Im Modell:** Gleichung `@eq-kap-entlastung`; Funktionen `mean_old_age_pension` und `apply_to_expenditure` in `src/ahv_model/reforms/__init__.py`; Bundesbeitrag in `src/ahv_model/finance/__init__.py`.

**Regler:** nein, folgt aus dem Gesetz und aus Entscheid D-5.3.

**Geprüft:** `tests/test_birth_capital.py` (`test_payouts_replace_ahv_pensions_one_to_one_below_the_cap`, `test_federal_contribution_does_not_follow_the_payments_of_the_ahv_fund`); die Buchhaltung der AHV (`check_accounts`) läuft bei jedem Lauf.

**Festgelegt von:** der KI (Claude).

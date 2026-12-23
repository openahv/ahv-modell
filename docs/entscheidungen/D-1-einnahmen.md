# D-1 Einnahmen

Teil von [D Finanzen](README.md#d-finanzen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Die Einnahmen der AHV ohne Kapitalertrag sind die Beiträge, der
Bundesbeitrag, die Mehrwertsteuer, die Spielbankenabgabe und die übrigen Einnahmen (Gleichung `@eq-einnahmen` im
Kapitel «Finanzierung und Fonds»). Die Beiträge regelt [B-4 Beiträge](B-4-beitraege.md). Diese Seite regelt den
Bundesbeitrag, die Mehrwertsteuer und die übrigen Einnahmen, in der Reihenfolge der Betriebsrechnung.

<a id="d-1-1"></a>

## D-1.1 Bundesbeitrag

**Frage:** Wie hoch ist der Beitrag des Bundes an die AHV, und woran hängt er?

**Entscheid:** Der Bundesbeitrag ist der gesetzliche Anteil an den Ausgaben der AHV desselben Jahres, 20,2 Prozent
seit 2020, und wächst darum im gleichen Verhältnis wie die Ausgaben.

1. Der Anteil ist ein amtlicher Parameter mit Zeitpfad: 19,55 Prozent bis 2019, 20,2 Prozent ab 2020.
2. Er enthält den Beitrag des Bundes an die Hilflosenentschädigung (Art. 103 AHVG, zweiter Halbsatz).
3. Ein anderer Anteil ist eine Reform des Art. 103 AHVG; der Regler zeigt ihre Wirkung, der Basisfall bleibt beim
   Gesetz.

**Begründung:** Art. 103 AHVG legt den Beitrag des Bundes als Anteil der jährlichen Ausgaben fest, nicht als
Betrag. Steigen die Ausgaben, etwa weil mehr Menschen eine Rente beziehen, steigt der Bundesbeitrag im selben
Verhältnis; das Modell rechnet ihn darum aus den Ausgaben desselben Jahres:
$E^{\text{Bund}}(t) = \alpha_{\text{Bund}}(t)\, A(t)$, mit dem Anteil $\alpha_{\text{Bund}}$ und den Ausgaben $A$. So
rechnet auch das BSV (Lesehilfe, Kommentar 7). Der Anteil betrug 19,55 Prozent bis 2019; seit 1.1.2020 sind es 20,2
Prozent. Für 2020 bis 2023 nennt das Gesetz die Erhöhung ohne Prozentzahl (Art. 103 Abs. 1bis bis 1quater in der
Fassung vom 1.1.2020); dass daraus 20,2 Prozent werden, belegen die Lesehilfe des BSV und die Botschaft zur AHV 21.
Seit dem 1.1.2024 steht 20,2 Prozent im Gesetz.

Weil der Anteil ein Wert des Gesetzes ist, gilt er im Basisfall bis 2130 unverändert; die geltende Ordnung enthält
keine Reform ([Entscheid L-1.4 (Geltende Ordnung ohne Reformen)](L-1-szenarien-und-rechtsstand.md#l-1-4)). In der
Rückrechnung gilt in jedem Jahr der Anteil, der damals im Gesetz stand
([Entscheid V-2.1 (Rückrechnung mit Ist-Eingaben)](V-2-rueckrechnung-2015-bis-2025.md#v-2-1)). Weil der
Bundesbeitrag an die Ausgaben gebunden ist, verschiebt jede Abweichung der Ausgaben auch die Einnahmen: Liegen die
Ausgaben 1 Franken höher, kommen 20,2 Rappen Bundesbeitrag dazu (Handrechnung).

**Quellen:**

- `ahvg_2026` (AHVG, Stand 1.1.2026), Fundstelle: Art. 103, S. 69 (20,2 Prozent, geltende Fassung).
- `ahvg_2024` (AHVG, Stand 1.1.2024), Fundstelle: Art. 103, S. 67 (20,2 Prozent im Wortlaut ab 1.1.2024).
- `ahvg_2015` (AHVG, Stand 2015), Fundstelle: Art. 103 Abs. 1, S. 60 (19,55 Prozent, gültig 2015 bis 2019).
- `as_2019_2395` (Bundesgesetz über die Steuerreform und die AHV-Finanzierung), Fundstelle: S. 13–14 (AS 2019
  2407–2408), Art. 103 Abs. 1bis bis 1quater (Erhöhung ab 1.1.2020, ohne Prozentzahl).
- `bbl_2019_6305` (Botschaft zur Stabilisierung der AHV, AHV 21), Fundstelle: S. 6313 und S. 6394 (Erhöhung von 19,55 auf 20,2
  Prozent).
- `bsv_fp_2026_lesehilfe` (BSV, Lesehilfe AHV-Tabelle), Fundstelle: S. 4, Kommentar 7 (ab 1.1.2020 von 19,55 auf 20,2
  Prozent).

**Verworfene Alternativen:**

- Ein fester Betrag oder ein Wachstum mit Löhnen oder Teuerung: widerspricht Art. 103 AHVG, der den Beitrag an
  die Ausgaben bindet.
- Der Anteil an den Ausgaben des Vorjahres: Das Gesetz nennt die jährlichen Ausgaben; das BSV rechnet mit dem
  laufenden Jahr.
- Kein Regler: Der Anteil ist ein häufig diskutierter Hebel; der Regler zeigt die Wirkung einer Reform, ohne den
  Basisfall zu ändern.

**Wirkung:** Im Basisjahr trifft die Formel die Betriebsrechnung 2025 auf 0,01 Mio. Franken genau (Test unten). In der
Überleitung zum BSV erklärt der Bundesbeitrag −0,34 Prozentpunkte der Lücke des Fonds 2040 von +8,15 Prozent einer
Jahresausgabe: Weil die Ausgaben des Modells anders verlaufen als beim BSV, verläuft auch der Bundesbeitrag anders
(Kapitel «Finanzierung und Fonds», Überleitung nach Ursachen; gerechnet von `uv run ahv build-docs`;
[Entscheid D-4.4 (Überleitung je Jahr)](D-4-abgleich-mit-dem-bsv.md#d-4-4)).

**Im Modell:** Parameter `federal_contribution_rate` (Zeitpfad 2015: 0,1955 · 2019: 0,1955 · 2020: 0,202). Gleichung
`@eq-einnahmen` im Kapitel «Finanzierung und Fonds», Abschnitt «Einnahmen». Code `src/ahv_model/finance/revenue.py`,
Funktion `federal_contribution`.

**Regler:** ja, `federal_contribution_rate` von 0,15 bis 0,30 (in Stufen von 0,001); ein Wert ausserhalb des Gesetzes ist
eine Reform.

**Geprüft:** `tests/test_finance.py` (`test_base_year_revenue_equals_the_accounts`: Bundesbeitrag 2025 gleich der
Betriebsrechnung); `tests/test_back_calculation.py` (Bundesbeitrag in der Rückrechnung und beim Wechsel der Rechnungslegung 2024);
`uv run ahv check` prüft die amtlichen Quellen jedes Werts.

**Festgelegt von:** der KI (Claude). Der Anteil selbst steht in Art. 103 AHVG.

<a id="d-1-2"></a>

## D-1.2 Mehrwertsteuer bis 2040

**Frage:** Wie rechnet das Modell den Ertrag der Mehrwertsteuer für die AHV bis 2040 und in der Rückrechnung
2016–2025?

**Entscheid:** Der Ertrag ist der Ertrag eines Mehrwertsteuer-Prozentpunktes mal die Punkte, die der AHV zufallen,
und der Ertrag eines Punktes wächst bis 2040 mit dem realen Wachstum der Mehrwertsteuer, das das Bundesamt für
Sozialversicherungen annimmt, und mit der Teuerung.

1. Startwert ist der Ertrag 2025 laut Betriebsrechnung, geteilt durch die 1,4 Punkte der AHV.
2. Die Punkte der AHV folgen dem Gesetz: Punkte des Normalsatzes, Demografieprozent und Anteil der AHV daran.
3. In der Rückrechnung 2016–2025 wächst der Ertrag eines Punktes wie das nominale Bruttoinlandprodukt (BIP).

**Begründung:** Eine amtliche Zahl «Ertrag eines Mehrwertsteuerprozents» gibt es nicht. Das Gesetz gibt der AHV
Punkte des Normalsatzes: ein Prozentpunkt seit 1999 (Demografieprozent), von dem bis 2019 17 Prozent an den Bund
gingen, und 0,4 Prozentpunkte seit 2024 (Art. 130 Abs. 3ter BV). Der AHV fielen darum 0,83 Punkte bis 2019, 1,0 Punkte
von 2020 bis 2023 und 1,4 Punkte seit 2024 zu. Das Modell teilt den Ertrag in eine Grundlage (Ertrag eines Punktes)
und einen Satz (Punkte der AHV): $E^{\text{MWST}}(t) = Y^{\text{P}}(t)\, p^{\text{AHV}}(t)$. So lässt sich eine Änderung der
Sätze rechnen, ohne die Grundlage anzufassen, zum Beispiel die Variante «Finanzierung der 13. Altersrente» des BSV
oder ein Reformmodul. 2025 ist der Ertrag eines Punktes 4’735,24 Mio. Franken geteilt durch 1,4, also 3’382,3 Mio.
Franken.

Bis 2040 veröffentlicht das BSV je Szenario ein reales Wachstum der Mehrwertsteuer (um Sportanlässe bereinigt). Das
Modell übernimmt es als amtliche Annahme ([Entscheid Q-1.1 (Amtliche Quellen als Grundlage)](Q-1-quellen.md#q-1-1))
und rechnet mit der Teuerung nominal: $Y^{\text{P}}(t) = Y^{\text{P}}(t-1)\,(1 + g^{\text{MWST}}(t))(1 + \pi(t))$. Mit
derselben Annahme wie das BSV misst der Abgleich die Mechanik, nicht eine andere Annahme.

Für die Rückrechnung nennt das BSV kein Wachstum. Die gebuchte Mehrwertsteuer als Eingabe zu nehmen, hiesse, sie per
Bau zu treffen; die Rückrechnung prüfte dann nichts. Das Modell nimmt darum das nominale BIP des BFS als unabhängigen
Treiber, die amtliche Grösse der Wirtschaft, auf der die Steuer erhoben wird. Dass die Mehrwertsteuer 2015–2025
langsamer wuchs als das BIP, zeigt die Rückrechnung offen; angepasst wird nichts
([Entscheid V-1.3 (Die Vergangenheit prüft, sie eicht nicht)](V-1-grundsaetze.md#v-1-3)).

**Quellen:**

- `bsv_svs_2026_ahv_finanzen` (BSV, Finanzen der AHV), Blatt «AHV_AVS_2.2», Zelle CD11: Mehrwertsteuer 2025.
- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen 2026), S. 1, Tabelle «Exogene Annahmen, Indikatoren», Zeile
  «MWST-Entwicklung (sportevent-bereinigt) real», Spalten 2026 bis 2040, je Szenario.
- `bsv_fp_2026_geltende_ordnung` (BSV, Finanzperspektiven zu konstanten Preisen), Blatt «Referenzszenario», Zellen G13
  bis G27.
- `bv_2024` (Bundesverfassung), Art. 130 Abs. 3ter, S. 47: 0,4 Prozentpunkte seit 1.1.2024.
- `mwst_anhebung_ahv_1999` (Bundesbeschluss über die Anhebung der Mehrwertsteuersätze für die AHV, Fassung von 1999),
  Art. 1 Bst. a und Art. 2 Abs. 2: ein Prozentpunkt, 17 Prozent des Ertrags an den Bund.
- `mwst_anhebung_ahv_2020` (derselbe Bundesbeschluss ab 2020), Art. 1 Bst. a und Art. 2 Abs. 1: der ganze Ertrag an
  die AHV.
- `bsv_hintergrund_mwst_2026` (BSV, Mehrwertsteuer und Finanzierung der Sozialversicherungen), S. 2 und 3: 83 Prozent
  des Demografieprozents bis 2019, heute 1,4 Prozentpunkte.
- `bfs_bip_lange_serie` (BFS, BIP lange Serie), Blatt «BIP, lange Serie», Spalte B, Zellen B72 bis B82 (2015 bis 2025).

**Verworfene Alternativen:**

- Den Ertrag der AHV als eine Grösse fortschreiben, ohne Grundlage und Satz zu trennen: Eine Änderung der Sätze liesse
  sich nicht rechnen.
- In der Rückrechnung die gebuchte Mehrwertsteuer als Eingabe: Die Rückrechnung träfe sie per Bau und prüfte nichts.
- Ein eigenes reales Wachstum bis 2040: Das BSV veröffentlicht die Annahme; eine eigene Zahl wäre eine Abweichung von
  der amtlichen Quelle ohne Grund.

**Wirkung:** In der Projektion 2026–2040 trifft die Mehrwertsteuer des Modells die Tabellen des BSV bis auf die
Rundung der Annahme auf 0,1 Prozentpunkte: 2026 −0,04 Prozent, bis 2035 höchstens +0,11 Prozent, ab 2036 innerhalb der
Rundung des BSV (Tabelle «Modell ohne Kalibrierungsfaktoren», Kapitel «Validierung»). In der Rückrechnung liegt sie
über der Rechnung, 2023 um 7,48 und 2025 um 6,55 Prozent (Tabelle der Rückrechnung, Kapitel «Validierung»), weil der
Ertrag eines Punktes 2015–2025 um 21,7 Prozent wuchs, das nominale BIP um 29,7 Prozent (Kapitel «Unklarheiten und
Streitpunkte», Abschnitt «Die Mehrwertsteuer wuchs langsamer als das BIP und die Einkommen»). Alle Zahlen rechnet
`uv run ahv build-docs`.

**Im Modell:** Parameter `vat_revenue_ahv_start`, `vat_real_growth`, `vat_ahv_standard_rate_points`,
`vat_demography_points`, `vat_demography_point_ahv_share`; in der Rückrechnung `vat_real_growth` in
`parameters/scenarios/rueckrechnung_*.yaml`. Gleichungen `@eq-mwst` und `@eq-mwst-grundlage` im Kapitel «Finanzierung
und Fonds». Code `src/ahv_model/finance/revenue.py`, Funktionen `vat_points_for_ahv`, `vat_base_growth` und `grown`.

**Regler:** ja: `vat_real_growth` (−3 bis +8 Prozent pro Jahr), `vat_ahv_standard_rate_points` (0 bis 3 Punkte),
`vat_demography_point_ahv_share` (0 bis 1) und der Startwert `vat_revenue_ahv_start` (3’000 bis 7’000 Mio. Franken).
`vat_demography_points` hat einen Regler, wirkt aber ab 2026 nicht, weil die AHV seit 2020 das ganze Demografieprozent
erhält.

**Geprüft:** `tests/test_finance.py` (`test_vat_points_for_the_ahv_by_law`,
`test_vat_base_grows_with_the_assumption_then_with_the_income`, `test_vat_yield_per_point_in_2025`,
`test_base_year_revenue_equals_the_accounts`); `tests/test_validation_numbers.py`
(`test_the_yield_of_a_vat_point_is_the_vat_of_the_account_over_the_points`); Vergleich mit den Tabellen des BSV
2026–2040 in der Überleitung ([Entscheid D-4.4 (Überleitung je Jahr)](D-4-abgleich-mit-dem-bsv.md#d-4-4)).

**Festgelegt von:** der KI (Claude). Die Punkte der AHV stehen im Gesetz, das reale Wachstum bis 2040 ist die
Annahme des BSV.

<a id="d-1-3"></a>

## D-1.3 Mehrwertsteuer im ersten Jahr einer Änderung

**Frage:** Wie schnell erreicht eine Änderung der Mehrwertsteuersätze die Einnahmen der AHV?

**Entscheid:** Eine Änderung der Sätze geht im ersten Jahr zu drei Vierteln und ab dem zweiten Jahr voll in die
Einnahmen ein, weil die Steuer je Quartal abgerechnet und innert 60 Tagen nach dem Quartal bezahlt wird.

1. Das gilt für die Punkte des Normalsatzes und das Demografieprozent, auch für einen Wegfall der Steuer.
2. Der Anteil der AHV am Demografieprozent teilt die Einnahmen des Jahres und wirkt ohne Verzögerung.
3. Der Anteil von drei Vierteln folgt aus dem Gesetz und ist nicht an Zahlen des BSV geeicht.

**Begründung:** Die Mehrwertsteuer wird innerhalb der Steuerperiode vierteljährlich abgerechnet (Art. 35 Abs. 1
MWSTG) und innert 60 Tagen nach Ablauf der Abrechnungsperiode bezahlt (Art. 86 Abs. 1 MWSTG). Die Steuer des vierten
Quartals fliesst darum erst im Folgejahr. Die Einnahmen eines Jahres sind die Steuer des vierten Quartals des
Vorjahres und der ersten drei Quartale des Jahres. Ändern sich die Punkte am 1. Januar, tragen im ersten Jahr drei von
vier Quartalen den neuen Satz:

$$\bar p(t) = s^{\text{Q}}\, p(t) + (1 - s^{\text{Q}})\, p(t-1), \qquad s^{\text{Q}} = 0{,}75$$

Das nimmt gleich grosse Quartale an. Halbjährliche Abrechnung nach Saldosteuersätzen und monatliche oder jährliche
Abrechnung auf Antrag (Art. 35 Abs. 1 und 1bis, Art. 35a MWSTG) verschieben den Anteil etwas; wie viele Steuerpflichtige
so abrechnen, ist nicht bekannt. Der Anteil der AHV am Demografieprozent ist kein Steuersatz, sondern eine Aufteilung
des Ertrags zwischen Bund und AHV; er teilt, was im Jahr eingeht, und wirkt darum sofort.

Zwei amtliche Stellen rechnen ähnlich. Die Botschaft zum Sondersatz für Beherbergung nennt für das erste Jahr rund 70 Prozent der vollen
Wirkung, wegen der viertel- und halbjährlichen Abrechnung. Das BSV rechnet mit rund 79 Prozent, auch in seiner Variante «Finanzierung der 13.
Altersrente». Die drei Viertel liegen dazwischen. Einen dieser Werte zu übernehmen, wäre eine Eichung an einer fremden Projektion
([Entscheid D-4.3 (Basisfall mit den veröffentlichten Annahmen)](D-4-abgleich-mit-dem-bsv.md#d-4-3)). Ebenso wenig
setzt das Modell den Anteil, der zur Rechnung 2024 passen würde
([Entscheid V-1.3 (Die Vergangenheit prüft, sie eicht nicht)](V-1-grundsaetze.md#v-1-3)).

**Quellen:**

- `mwstg_2025` (Mehrwertsteuergesetz), Art. 35 Abs. 1, S. 31: Abrechnung vierteljährlich; Art. 86 Abs. 1, S. 57:
  Zahlung innert 60 Tagen; Art. 35 Abs. 1bis und Art. 35a: andere Abrechnungsperioden.
- `mwst_anhebung_ahv_2020` (Bundesbeschluss über die Anhebung der Mehrwertsteuersätze für die AHV), Art. 2 Abs. 1: der
  ganze Ertrag des Demografieprozents an die AHV.
- `bsv_fp_2026_finanzierung_13_nominal` (BSV, Finanzperspektiven gemäss Finanzierung der 13. Altersrente, laufende
  Preise), Blatt «Finanzierung 13 rente NOM», Zeilen 12 bis 27: Mehrwertsteuer der Variante 2025–2040.
  `bsv_fp_2026_finanzierung_13_pdf` (dieselbe Variante als PDF), Untertitel: 0,4 Prozentpunkte ab 2028, der reduzierte Satz bleibt.
- `bbl_2026_1140` (Botschaft zum Sondersatz für Beherbergungsleistungen), S. 13: im ersten Jahr rund 70 Prozent der Wirkung.
- `bsv_hintergrund_lohnbeitrag_mwst_2026` (BSV, Hintergrunddokument vom 20.5.2026), S. 3: im ersten Jahr rund 79 Prozent.

**Verworfene Alternativen:**

- Volle Wirkung im ersten Jahr: widerspricht Abrechnung und Zahlung nach Art. 35 und 86 MWSTG.
- Den Anteil des ersten Jahres aus der Variante des BSV schätzen (79 Prozent): wäre eine Eichung am BSV.
- Den Anteil wählen, der die Rechnung 2024 trifft (rund 0,62 im Lauf ab 2015, rund 0,86 im Lauf ab 2023): wäre eine
  Eichung an der Rechnung, und die zwei Läufe widersprechen sich.
- Die Verzögerung auch auf den Anteil der AHV am Demografieprozent anwenden: Der Anteil teilt den Ertrag des Jahres und
  ist kein Steuersatz.

**Wirkung:** Im Basisfall ändern sich die Punkte nach 2025 nicht; der Anteil wirkt dort nie. In der Rückrechnung ab
2015 steigen die Punkte 2024 von 1,0 auf 1,4 (im Mittel des Jahres 1,3 Punkte); die Mehrwertsteuer liegt 2024 damit
4,1 Prozent über der Rechnung statt 12,1 Prozent bei voller Wirkung. Im Lauf ab 2023 liegt sie 2024 3,2 Prozent unter
der Rechnung, bei voller Wirkung 4,3 Prozent darüber (Kapitel «Validierung», Abschnitt «Bekannte Vereinfachungen der
Rückrechnung»). In der Variante des BSV erreicht die Erhöhung 2028 im Modell 75 Prozent der vollen Wirkung, beim BSV 79
Prozent (Kapitel «Finanzierung und Fonds», Test an der Variante). Im Lauf `alternative_ohne_mwst_ab_2036.yaml` geht 2036
noch das vierte Quartal 2035 ein ([Kernzahlen der Läufe](kernzahlen.md#alternative_ohne_mwst_ab_2036)).

**Im Modell:** Parameter `vat_first_year_share` (0,75). Gleichung `@eq-mwst-quartal` im Kapitel «Finanzierung und
Fonds». Code `src/ahv_model/finance/revenue.py`, Funktion `points_received`; Test an der Variante in
`src/ahv_model/finance_comparison.py`, Funktion `vat_variant_check`; Anteil, der die Rechnung 2024 träfe, in
`src/ahv_model/back_calculation.py`, Funktion `vat_first_year_share_matching_2024` (nur zur Information).

**Regler:** ja, `vat_first_year_share` von 0,5 bis 1.

**Geprüft:** `tests/test_finance.py` (`test_points_received_carry_three_quarters_of_a_change_in_its_first_year`,
`test_vat_variant_full_years_within_rounding_first_year_three_quarters`,
`test_vat_variant_sees_a_change_of_the_first_year`,
`test_without_the_vat_after_2035_only_the_fourth_quarter_comes_in_2036`); `tests/test_validation_numbers.py`
(`test_vat_deviation_2024_of_the_two_back_calculations`). Die Variante des BSV erhöht den Normalsatz um 0,4 Punkte und lässt den reduzierten Satz.
Rechnet das Modell 0,4 Punkte auf seine Punkte, bringt das 5 Prozent mehr als beim BSV. Der Test nimmt die Grösse der Erhöhung darum
aus den Jahren voller Wirkung und prüft den Verlauf, nicht die Höhe: In allen zwölf
Jahren voller Wirkung 2029–2040 ist der Anteil der Erhöhung beim Modell und beim BSV innerhalb der Rundung des BSV
gleich; das erste Jahr hat keine Schwelle.

**Festgelegt von:** der KI (Claude). Die Abrechnung je Quartal und die Zahlungsfrist stehen in Art. 35 und 86 MWSTG.

<a id="d-1-4"></a>

## D-1.4 Mehrwertsteuer nach 2035

**Frage:** Rechnet das Modell nach 2035 weiter mit der Mehrwertsteuer für die AHV, obwohl die Befugnis des Bundes,
sie zu erheben, in der Verfassung bis Ende 2035 befristet ist?

**Entscheid:** Ja, der Basisfall nimmt an, dass die Befugnis verlängert wird, wie das Bundesamt für Sozialversicherungen
in seinen Tabellen rechnet, und der Wegfall ab 2036 steht als eigener Lauf daneben.

**Begründung:** Art. 196 Ziff. 14 Abs. 1 BV befristet die Befugnis zur Erhebung der Mehrwertsteuer bis Ende 2035. Die
Befristung verlangt einen neuen Beschluss von Volk und Ständen; sie ist kein Entscheid gegen die Steuer. Bisher wurde
sie jedes Mal verlängert, und das BSV rechnet die Mehrwertsteuer in seinen Tabellen über 2035 hinaus bis 2040. Die
geltende Ordnung des Modells ist das Recht, mit dem das BSV rechnet
([Entscheid L-1.2 (Geltende Ordnung als Rechtsstand)](L-1-szenarien-und-rechtsstand.md#l-1-2)). Ein Wegfall im
Basisfall wäre eine Annahme über einen künftigen politischen Entscheid, die das BSV nicht trifft, und er machte jeden
Vergleich nach 2035 unmöglich. Weil der Wegfall die Finanzen stark ändert, steht er als Lauf mit Wirkung im Bericht.

Welche Sätze vor 2035 gelten, etwa der Sondersatz für Beherbergung, regelt
[Entscheid L-1.3 (Beschlüsse nach dem Stichtag des Rechts)](L-1-szenarien-und-rechtsstand.md#l-1-3).

**Quellen:**

- `bv_2024` (Bundesverfassung), Art. 196 Ziff. 14 Abs. 1, S. 69: Befugnis bis Ende 2035 befristet.
- `bsv_fp_2026_geltende_ordnung` (BSV, Finanzperspektiven zu konstanten Preisen), Blatt «Referenzszenario», Spalte
  «MWST», Zeilen der Jahre 2036 bis 2040: das BSV rechnet die Mehrwertsteuer über 2035 hinaus.

**Verworfene Alternativen:**

- Die Mehrwertsteuer im Basisfall nach 2035 auslaufen lassen: widerspricht der bisherigen Praxis und der Rechnung des
  BSV; der Basisfall nähme einen politischen Entscheid vorweg.

**Wirkung:** Ohne Mehrwertsteuer ab 2036 läge der Fonds 2040 bei −8’164 statt 25’721 Mio. Franken (−9,4 statt 29,8
Prozent einer Jahresausgabe), das Umlageergebnis 2040 um 6’961 Mio. Franken tiefer; 2130 läge der Fonds bei −1’536,2
Prozent einer Jahresausgabe ([Kernzahlen der Läufe](kernzahlen.md#alternative_ohne_mwst_ab_2036), Datei
`parameters/scenarios/alternative_ohne_mwst_ab_2036.yaml`). Ein negativer Fonds heisst, er wäre aufgebraucht; das Modell
rechnet weiter ([Entscheid D-2.5 (Negativer Fonds)](D-2-fonds-und-anlageergebnis.md#d-2-5)).

**Im Modell:** Parameter `vat_levied_until` (2130); Szenariodatei `alternative_ohne_mwst_ab_2036.yaml` mit
`vat_levied_until` = 2035. Kapitel «Finanzierung und Fonds», Abschnitt «Einnahmen» (Befristung bis Ende 2035). Code
`src/ahv_model/finance/revenue.py`, Funktion `levied`.

**Regler:** ja, `vat_levied_until` von 2035 bis 2130.

**Geprüft:** `tests/test_finance.py` (`test_levied_points_are_zero_after_the_last_year`,
`test_without_the_vat_after_2035_only_the_fourth_quarter_comes_in_2036`,
`test_zero_vat_points_from_2026_leave_the_base_year_and_end_the_vat_after_one_quarter`).

**Festgelegt von:** der KI (Claude). Die Befristung steht in Art. 196 Ziff. 14 Abs. 1 BV.

<a id="d-1-5"></a>

## D-1.5 Mehrwertsteuer nach 2040

**Frage:** Wie wächst der Ertrag der Mehrwertsteuer nach 2040, wenn es keine amtliche Annahme mehr gibt?

**Entscheid:** Der Ertrag eines Prozentpunktes wächst ab 2041 mit den AHV-pflichtigen Einkommen, weil das Bundesamt für
Sozialversicherungen dieses Verhältnis bis 2040 fast festhält, und ein Parameter für den Trend des Verhältnisses steht
im Basisfall auf 0.

1. Die Läufe «real 1,4 Prozent fest» und «Trend 2015–2025» stehen als Vergleichsläufe daneben.

**Begründung:** Nach 2040 nennt keine amtliche Stelle ein Wachstum der Mehrwertsteuer. Die Steuer wird auf dem Konsum
erhoben, und der Konsum wächst über lange Zeit mit den Einkommen. Das Modell rechnet kein BIP und keinen Konsum, aber
die AHV-pflichtigen Einkommen $L(t)$ sind seine Grösse für die Wirtschaft der Löhne. Das BSV hält im Referenzszenario
das Verhältnis des Ertrags eines Punktes zu diesen Einkommen 2025–2040 fast fest: Es ändert sich um −0,03 Prozent pro
Jahr (im Szenario «tief» +0,30, im Szenario «hoch» −0,32; gerechnet mit den Einkommen des Modells). Die Regel setzt also
fort, was das BSV bis 2040 implizit tut:

$$Y^{\text{P}}(t) = Y^{\text{P}}(t-1)\,\frac{L(t)}{L(t-1)}\,(1 + \vartheta^{\text{MWST}}), \qquad t \ge 2041$$

Ein festes reales Wachstum von 1,4 Prozent, dem Wert des BSV für 2040, liesse die Mehrwertsteuer über Jahrzehnte
schneller wachsen als die Wirtschaft im Modell. Die Daten 2015–2025 sprechen eher für ein langsameres Wachstum: Das
Verhältnis zu den Einkommen sank um 2,6 Prozent, im Trend um 0,21 Prozent pro Jahr. Der Wert ist aber unruhig (2015–2023
allein −0,35, die Endpunkte allein −0,27 Prozent pro Jahr), und ihn über 90 Jahre fortzuschreiben, wäre eine starke
eigene Annahme, die keine amtliche Stelle trifft. Darum steht der Trend $\vartheta^{\text{MWST}}$ im Basisfall auf 0 und als
Regler sowie als Streitpunkt im Bericht
([Entscheid L-3.4 (Unklarheiten und Streitpunkte)](L-3-sensitivitaet-und-unsicherheit.md#l-3-4)). Dieselbe Regel
gilt in der Prognose mit dem damaligen Wissen
([Entscheid V-3.8 (Mehrwertsteuer in der Prognose)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-8)).

**Quellen:**

- `bsv_fp_2026_geltende_ordnung` (BSV, Finanzperspektiven zu konstanten Preisen), Blätter «Referenzszenario», «Szenario
  tief» und «Szenario hoch», Spalte «MWST», 2025 bis 2040: Verhältnis zu den Einkommen beim BSV.
- `bsv_svs_2026_ahv_finanzen` (BSV, Finanzen der AHV), Blatt «AHV_AVS_2.2», Zeile «Mehrwertsteuer», 2015 bis 2025.
- `bsv_svs_2026_rahmendaten` (BSV, Gesamtwirtschaftliche Rahmendaten), Blatt «VW_EC_3», Zeile 11: AHV-pflichtiges
  Einkommen 2015 bis 2025.
- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen 2026), S. 1, Zeile «MWST-Entwicklung (sportevent-bereinigt)
  real», Spalte «2040»: 1,4 Prozent (Szenario «tief» 0,7, «hoch» 2,0) für die Alternative.

**Verworfene Alternativen:**

- Reales Wachstum fest 1,4 Prozent nach 2040 (Wert des BSV für 2040): Die Mehrwertsteuer wüchse über Jahrzehnte
  schneller als die Wirtschaft im Modell; steht als Lauf `alternative_mwst_real_fest.yaml`.
- Der Trend 2015–2025 (−0,21 Prozent pro Jahr gegenüber den Einkommen) im Basisfall: schriebe einen unruhigen
  Zehnjahrestrend über 90 Jahre fort; steht als Lauf `alternative_mwst_trend_2015_2025.yaml`.
- Wachstum mit dem nominalen BIP wie in der Rückrechnung: Nach 2040 gibt es keine amtliche Projektion des BIP; das
  Modell bräuchte dafür eine weitere eigene Annahme.

**Wirkung:** Bis 2040 keine. Mit realem Wachstum von 1,4 Prozent läge der Fonds 2130 bei 121’099 statt −483’611 Mio.
Franken (24,7 statt −98,7 Prozent einer Jahresausgabe), das Umlageergebnis 2100 um 3’846 Mio. Franken höher
([Kernzahlen der Läufe](kernzahlen.md#alternative_mwst_real_fest)). Mit dem Trend 2015–2025 läge der Fonds 2130 bei
−999’780 Mio. Franken (−204,0 Prozent einer Jahresausgabe), das Umlageergebnis 2100 um 2’995 Mio. Franken tiefer
([Kernzahlen der Läufe](kernzahlen.md#alternative_mwst_trend_2015_2025)). Alle Werte nach 2040 tragen den Hinweis auf
die Abweichung vom BSV ([Entscheid D-4.7 (Hinweis bei Ergebnissen nach 2040)](D-4-abgleich-mit-dem-bsv.md#d-4-7)).

**Im Modell:** Parameter `vat_income_link_year` (2041), `vat_income_ratio_trend` (0) und
`vat_real_growth_after_2040` (1,4 Prozent; wirkt nur, wenn `vat_income_link_year` nach 2040 liegt, mit 2131 = nie).
Szenariodateien `alternative_mwst_real_fest.yaml` (`vat_income_link_year` = 2131) und
`alternative_mwst_trend_2015_2025.yaml` (`vat_income_ratio_trend` = −0,21 Prozent pro Jahr); Bandbreite `vat_ratio_trend`
in `parameters/sensitivity.yaml` (±0,21 Prozent pro Jahr). Gleichung `@eq-mwst-grundlage` im Kapitel «Finanzierung und
Fonds». Code `src/ahv_model/finance/revenue.py`, Funktionen `vat_base_growth` und `income_growth`.

**Regler:** ja: `vat_income_ratio_trend` (−1 bis +1 Prozent pro Jahr), `vat_income_link_year` (2026 bis 2131) und
`vat_real_growth_after_2040` (−3 bis +8 Prozent pro Jahr).

**Geprüft:** `tests/test_finance.py` (`test_vat_base_grows_with_the_assumption_then_with_the_income`,
`test_vat_base_falls_behind_the_income_with_a_ratio_trend`,
`test_vat_link_year_moves_only_the_vat_and_only_from_then_on`,
`test_without_link_the_vat_grows_with_its_real_growth_after_2040`, `test_alternatives_change_the_fund_after_2040_only`).
Das Verhältnis 2015–2025 steht als Tabelle im Kapitel «Unklarheiten und Streitpunkte».

**Festgelegt von:** der KI (Claude).

<a id="d-1-6"></a>

## D-1.6 Übrige Einnahmen

**Frage:** Wie entwickeln sich die Spielbankenabgabe, die Einnahmen aus Regress und die übrigen Erträge?

**Entscheid:** Sie bleiben bis 2040 nominal fest auf dem Wert des Basisjahres, wie das Bundesamt für Sozialversicherungen
rechnet, und wachsen ab 2041 mit den AHV-pflichtigen Einkommen.

1. In der Rückrechnung bleiben sie nominal fest auf dem Wert ihres Basisjahres; ein einmaliger Betrag gehört nicht in
   den Startwert ([Entscheid V-2.2 (Einmalige Beträge im Startwert)](V-2-rueckrechnung-2015-bis-2025.md#v-2-2)).

**Begründung:** Das BSV weist «Spielbankenabgabe, Ertrag aus Regress und weitere Erträge» zusammen aus und hält sie ab
2027 nominal fest (372 Mio. Franken 2027–2035, laufende Preise). Das Modell startet mit der Rechnung 2025 (353,2 Mio.
Franken Spielbankenabgabe und 3,2 Mio. Franken Regress) und hält sie bis 2040 ebenso fest. Den Wert des BSV zu
übernehmen, wäre eine Eichung an seiner Projektion; der Unterschied von rund 16 Mio. Franken pro Jahr steht in der
Überleitung ([Entscheid D-4.4 (Überleitung je Jahr)](D-4-abgleich-mit-dem-bsv.md#d-4-4)).

Über 90 Jahre nominal fest wäre der Betrag real fast verschwunden: Bei 1 Prozent Teuerung behielte er bis 2130 nur
rund 41 Prozent seines realen Werts (Handrechnung: $1{,}01^{-90}$). Die Spielbankenabgabe wuchs aber 2015–2025 nominal um
rund 2,7 Prozent pro Jahr (271,6 auf 353,2 Mio. Franken, Rechnung). Nach 2040 wachsen die übrigen Einnahmen darum mit den
AHV-pflichtigen Einkommen, wie die Mehrwertsteuer
([Entscheid D-1.5 (Mehrwertsteuer nach 2040)](D-1-einnahmen.md#d-1-5)). Ihr Anteil an der Wirtschaft des Modells
bleibt so gleich. Die Beträge sind klein, unter einem Prozent der Einnahmen ohne Kapitalertrag; darum gibt es keine
eigene Regel je Posten.

**Quellen:**

- `bsv_svs_2026_ahv_finanzen` (BSV, Finanzen der AHV), Blatt «AHV_AVS_2.2», Zellen CD12 (Spielbankenabgabe 2025) und
  CD15 (Einnahmen aus Regress 2025); Zeile «Spielbankenabgabe», 2015 bis 2025.
- `bsv_fp_2026_geltende_ordnung_nominal` (BSV, Finanzperspektiven zu laufenden Preisen), Blatt «Referenzszenario»,
  Spalte «Spielbankenabgabe, Ertrag aus Regress und weitere Erträge», Zellen J14 bis J22: 372 Mio. Franken von 2027 bis
  2035.

**Verworfene Alternativen:**

- Auch nach 2040 nominal fest: real fast null; steht als Lauf `alternative_uebrige_fest.yaml`.
- 2026–2040 den Betrag des BSV (372 Mio. Franken): wäre eine Eichung an der Projektion statt des Startwerts aus der
  Rechnung.

**Wirkung:** Bis 2040 keine gegenüber der Regel des BSV ausser dem Unterschied im Startwert. Blieben die übrigen
Einnahmen auch nach 2040 nominal fest, läge der Fonds 2130 bei −656’836 statt −483’611 Mio. Franken (−134,0 statt −98,7
Prozent einer Jahresausgabe), das Umlageergebnis 2130 um 2’062 Mio. Franken tiefer
([Kernzahlen der Läufe](kernzahlen.md#alternative_uebrige_fest)).

**Im Modell:** Parameter `casino_levy_start`, `other_revenue_start` und `other_revenue_income_link_year` (2041; 2131
heisst nie); Szenariodatei `alternative_uebrige_fest.yaml` mit `other_revenue_income_link_year` = 2131. Gleichung
`@eq-uebrige` im Kapitel «Finanzierung und Fonds». Code `src/ahv_model/finance/revenue.py`, Funktion
`fixed_then_with_income`.

**Regler:** ja: `other_revenue_income_link_year` (2026 bis 2131) und die Startwerte `casino_levy_start` (0 bis 600 Mio.
Franken) und `other_revenue_start` (0 bis 50 Mio. Franken).

**Geprüft:** `tests/test_finance.py` (`test_other_revenue_is_fixed_then_follows_the_income`,
`test_other_revenue_link_year_moves_only_casino_levy_and_other_revenue`, `test_base_year_revenue_equals_the_accounts`).

**Festgelegt von:** der KI (Claude).

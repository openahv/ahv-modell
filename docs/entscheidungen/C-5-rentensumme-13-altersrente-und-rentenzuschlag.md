# C-5 Rentensumme, 13. Altersrente und Rentenzuschlag

Teil von [C Leistungen](README.md#c-leistungen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Wie aus dem Bestand im Dezember die Renten eines ganzen Jahres
werden, wie das Modell das Startjahr an der Betriebsrechnung misst, und wie es die 13. Altersrente und den
Rentenzuschlag der Übergangsgeneration (AHV 21) rechnet.

<a id="c-5-1"></a>

## C-5.1 Renten eines Jahres: Dezember mal zwölf

**Frage:** Wie wird aus dem Rentenbestand im Dezember die Rentensumme eines ganzen Jahres?

**Entscheid:** Die Renten eines Jahres sind zwölf Monatsrenten mal den Bestand im Dezember mal einen festen Faktor,
mit dem offenen Vorbehalt, dass die Daten diesen Weg nicht vom Mittel zweier Dezember trennen.

1. $A_{\text{ord}}(t) = \kappa_R \cdot 12 \cdot m_{\min}(t) \cdot Z(t)$, mit dem Bestand $Z(t)$ in Minimalrenten und
   dem Faktor $\kappa_R$ aus
   [Entscheid C-5.2 (Kalibrierungsfaktor der Renten)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-2).
2. Vorbehalt: Der Faktor ist 2025 gemessen und enthält den Unterschied zwischen Dezemberbestand und Jahresmittel beim
   Wachstum der Jahre 2015 bis 2025. Wächst der Bestand später langsamer, kann er die Ausgaben unterschätzen.
3. Beide Wege stehen mit ihrer Wirkung auf Ausgaben, Umlageergebnis und Fonds im Methodenbericht. Der Basisfall
   bleibt beim Dezemberbestand, solange ein Fehler nicht belegt ist.
4. Die 13. Altersrente rechnet nach bezogenen Monaten
   ([Entscheid C-5.3 (13. Altersrente)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-3)), der
   Rentenzuschlag mit dem Mittel zweier Jahresenden
   ([Entscheid C-5.5 (Rentenzuschlag: Bemessung und Anpassung)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-5)).

**Begründung:** Die AHV-Statistik zählt die Renten im Dezember, die Betriebsrechnung bucht die Renten des ganzen
Jahres. Nach der Zahlungsweise läge das Mittel der Bestände am Ende des Vorjahres und des Jahres näher, weil Renten
über das ganze Jahr fliessen. Die Daten trennen die beiden Wege aber nicht. Netto der Rückerstattungsforderungen, wie
der Faktor gemessen ist, lag das Verhältnis der gebuchten ordentlichen Renten zum Dezemberbestand mal zwölf 2016 bis
2024 bei 0,9947 bis 0,9965, zum Mittel zweier Dezember bei 1,0032 bis 1,0051; dabei ist der Dezember des Vorjahres auf
die Minimalrente des Jahres gehoben, damit eine Anpassung am 1. Januar nicht als Wachstum zählt. Beide Verhältnisse
schwanken ähnlich wenig (Spanne 0,0018 und 0,0019).

Ein Test trennt die Wege im Prinzip: Wären die gebuchten Renten der Dezemberbestand mal einem festen Faktor, hätte das
Verhältnis zum Dezemberbestand gegen das reale Wachstum des Bestands die Steigung 0 und jenes zum Mittel +0,5; wären
sie das Mittel mal einem festen Faktor, −0,5 und 0. Gemessen sind −0,21 ± 0,13 und +0,28 ± 0,13, also dazwischen.
Keiner der beiden Wege wird getroffen. Der Unterschied zählt, weil der Bestand 2015 bis 2025 real um 1,6 bis 2,1
Prozent pro Jahr wuchs, im Modell 2040 aber nur noch um 0,74, 2070 um 0,62 und 2130 um 0,36 Prozent. Wächst der
Bestand um $g$, liegt das Jahresmittel etwa um $g/2$ unter dem Dezemberbestand. Ein fester Faktor auf dem
Dezemberbestand passt darum nur bei ähnlichem Wachstum.

Der Basisfall bleibt beim Dezemberbestand mal zwölf, wie im Basismodell des BSV. Ein Fehler dieser Rechnung ist nicht
belegt, und ein Wechsel hätte grosse Wirkung: Das Vorzeichen des Fonds 2130 kehrte sich. Eine Annahme mit dieser
Wirkung braucht einen Beleg, nicht nur Plausibilität. Darum stehen beide Wege offen nebeneinander, mit dem Vorbehalt
im Parameter. Das ist ein Streitpunkt im Kapitel «Unklarheiten und Streitpunkte» des Methodenberichts
([Entscheid L-3.4 (Unklarheiten und Streitpunkte)](L-3-sensitivitaet-und-unsicherheit.md#l-3-4)).

**Quellen:**

- `bsv_svs_2026_ahv_finanzen` (BSV, AHV 2: Finanzen im Detail), Fundstelle: Blatt «AHV_AVS_2.2», Zeile «Ordentliche
  Renten», 2016 bis 2025, mit den Rückerstattungsforderungen der alten Rechnungslegung.
- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten nach Rententyp und Wohnsitz), Fundstelle: Würfel
  px-x-1305000000_101, Rentensummen im Dezember 2015 bis 2025.
- `rentenanpassung_2015` bis `rentenanpassung_2025` (Fedlex, Verordnungen über Anpassungen), Fundstelle: je Art. 3
  (Minimalrente, um den Dezember des Vorjahres zu heben).

**Verworfene Alternativen:**

- Mittel zweier Dezember mit festem Faktor als Basisfall: Die Daten belegen es nicht besser; es steht als Alternative
  mit Wirkung daneben.
- Faktor je Jahr, der dem Wachstum folgt: wäre ein Zeitpfad eines Kalibrierungsfaktors; ein Faktor hat einen Wert für
  alle Jahre ([Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4)).

**Wirkung:** Mit dem Mittel zweier Dezember und dem Faktor, den es 2025 braucht, lägen die Ausgaben 2027 bis 2032 um
bis zu 0,3 Prozent tiefer (am meisten 2029), danach höher: 2040 um 0,5, 2070 um 0,6 und 2130 um 0,7 Prozent,
höchstens 0,7 Prozent (2090). Das Umlageergebnis änderte sich 2040, 2070 und 2130 um −0,4, −0,4 und −0,6
Prozentpunkte einer Jahresausgabe, der Fonds um −1,5, −15,0 und −77,6 Punkte; der Fonds 2130 wäre −247’593 statt
+132’249 Mio. Franken (Methodenbericht, Kapitel «Unklarheiten und Streitpunkte», Abschnitt «Streitpunkt: Renten
eines Jahres aus dem Dezemberbestand oder dem Jahresmittel»; gerechnet von `uv run ahv build-docs` mit den Funktionen
`december_mean_alternative` und `december_mean_factor` in `src/ahv_model/docs_finance.py`).

**Im Modell:** Parameter `pension_calibration` (der Vorbehalt steht in seiner Beschreibung). Gleichung
`@eq-rentensumme` im Kapitel «Leistungen». Code: `src/ahv_model/benefits/yearly_amounts.py`, Funktionen
`yearly_amount` und `paid_in_year`.

**Regler:** nein für die Rechenweise. Die Alternative rechnet der Bericht als eigenen Lauf; der Faktor selbst hat einen
Regler ([Entscheid C-5.2 (Kalibrierungsfaktor der Renten)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-2)).

**Geprüft:** `tests/test_benefits_other.py` (`test_yearly_amount_is_twelve_monthly_minimum_pensions_times_the_december_stock`,
`test_yearly_amount_by_group_uses_the_minimum_pension_of_each_year`); `tests/test_validation_numbers.py`
(`test_december_table_reads_the_ratios_in_the_two_accountings`, `test_the_pensions_booked_against_the_stock_of_december`);
`tests/test_drift.py` (`test_the_pensions_of_the_accounts_are_net_of_the_claims`);
`tests/test_rules_across_modules.py` (`test_the_mean_of_two_decembers_keeps_the_base_year_and_its_factor`: der Lauf
mit dem Mittel zweier Dezember lässt das Basisjahr und seinen Faktor unverändert).

**Festgelegt von:** der KI (Claude).

<a id="c-5-2"></a>

## C-5.2 Kalibrierungsfaktor der Renten

**Frage:** Wie trifft das Modell die gebuchten ordentlichen Renten im Startjahr?

**Entscheid:** Ein einziger, zeitlich fester Faktor von 0,994611 auf alle Renten sorgt dafür, dass die ordentlichen
Renten 2025 die Betriebsrechnung treffen.

1. $\kappa_R$ = (52’092,06 − 5,01) / 52’369,29 = 0,994611: gebuchte ordentliche Renten 2025 ohne die eigens
   gerechneten Rentenzuschläge, geteilt durch den Dezemberbestand mal zwölf, in Mio. Franken.
2. Der Faktor ist netto der Rückerstattungsforderungen gemessen.
3. Er gilt auch für die 13. Altersrente und für die Renten der Verstorbenen.
4. Ein Wert für alle Jahre und Szenarien; eine Szenariodatei darf ihm keinen Zeitpfad geben.

**Begründung:** Die Statistik eines Monats und die Rechnung eines Jahres unterscheiden sich: durch Zu- und Abgänge im
Lauf des Jahres, Nachzahlungen, Rückforderungen und Abgrenzungen der Rechnungslegung. Keine Quelle weist diese Teile
aus. Ein fester Faktor, im Basisjahr gemessen, lässt den Start stimmen, ohne den Verlauf zu biegen. Ein Faktor je
Jahr, etwa auf den Verlauf des BSV, machte den Abgleich wertlos
([Entscheid V-1.3 (Die Vergangenheit prüft, sie eicht nicht)](V-1-grundsaetze.md#v-1-3)). Je Modul gibt es höchstens
einen Faktor ([Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4)).

Seit 2025 verrechnet die Rechnungslegung die Rückerstattungsforderungen mit den ordentlichen Renten; in der alten
standen sie als eigener negativer Posten (2016 bis 2024 zwischen −414 und −597 Mio. Franken). Der Faktor ist an der
neuen Rechnung gemessen und gilt darum netto; die Rückrechnung vergleicht die alten Jahre ebenfalls netto. Die
Rentenzuschläge der Übergangsgeneration rechnet das Modell eigens (2025: 5,01 Mio. Franken); sie stehen nicht im
Bestand und werden vor dem Teilen abgezogen. Darum ist der Faktor etwas kleiner als das reine Verhältnis 0,9947.

Der Faktor ist stabil: In den fünf rollierenden Rückrechnungen liegen 27 von 30 Verhältnissen innerhalb ±0,5 Punkte
um ihn, die Steigung beträgt −0,030 ± 0,008 Punkte je Jahr Horizont. Auf die 13. Altersrente trägt er das Niveau der
Rechnung auf eine Leistung, die es 2015 bis 2025 nicht gab; das ist mit dem Wortlaut des Gesetzes vereinbar, «ein
Zwölftel der im betreffenden Kalenderjahr bezogenen Altersrente» (Art. 34ter Abs. 2 AHVG). Zum Vorbehalt beim
Wachstum des Bestands:
[Entscheid C-5.1 (Renten eines Jahres: Dezember mal zwölf)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-1).

**Quellen:**

- `bsv_svs_2026_ahv_finanzen` (BSV, AHV 2: Finanzen im Detail), Fundstelle: Blatt «AHV_AVS_2.2», Zelle CD26
  (Ordentliche Renten 2025: 52’092,06 Mio. Franken).
- `bfs_ahv_renten_alter` und `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten), Fundstelle: Würfel
  px-x-1305000000_103 und px-x-1305000000_101, Rentensummen im Dezember 2025 (Bestand mal zwölf: 52’369,29 Mio.
  Franken).
- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 34ter Abs. 2, S. 28.

**Verworfene Alternativen:**

- Ein Faktor je Jahr auf den Verlauf des BSV: machte den Abgleich wertlos.
- Kein Faktor (Wert 1): Der Start widerspräche der Betriebsrechnung; Wirkung unten.
- Faktor brutto der Rückerstattungen: misst an der alten Rechnungslegung; der Sprung 2024 kommt allein von der
  Verrechnung.
- Faktor auf dem Mittel zweier Dezember:
  [Entscheid C-5.1 (Renten eines Jahres: Dezember mal zwölf)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-1).

**Wirkung:** Ohne Faktor lägen die Ausgaben 2040, 2070 und 2130 um je 0,53 Prozent höher, und 14 von 15 Jahren
lägen innerhalb ±1 Prozent neben dem BSV (Methodenbericht, Kapitel «Leistungen», Tabelle der Alternativen). Das
Umlageergebnis läge 2040, 2070 und 2130 um 0,4, 0,4 und 0,5 Prozentpunkte einer Jahresausgabe tiefer, der Fonds um
6,7, 22,7 und 83,6 Punkte (Kapitel «Unklarheiten und Streitpunkte», Tabelle «Wirkung der Alternativen»; beides
gerechnet von `uv run ahv build-docs`).

**Im Modell:** Parameter `pension_calibration` (`kind: calibration`, `set_by: KI (Claude)`,
[Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)](Q-2-parameter.md#q-2-9)), `ordinary_pensions_start`. Gleichung
`@eq-rentensumme` im Kapitel «Leistungen». Code: `src/ahv_model/benefits/yearly_amounts.py`, Funktion `paid_in_year`;
`src/ahv_model/back_calculation.py`, Funktionen `calibration_ratios` und `check_calibration`.

**Regler:** ja, `pension_calibration` (0,985 bis 1,005), ein Wert für alle Jahre.

**Geprüft:** `tests/test_benefits_model.py` (`test_calibration_factor_is_close_to_one`,
`test_expenditure_2025_meets_the_accounts_item_by_item`); `tests/test_benefits_docs.py`
(`test_the_model_reproduces_the_total_of_the_accounts_2025`,
`test_without_the_calibration_factor_the_expenditure_is_higher_in_every_year`); `tests/test_parameters.py`
(`test_constant_calibration_factors_that_no_scenario_file_changes`); `tests/test_drift.py`
(`test_twenty_seven_of_thirty_ratios_lie_within_half_a_point_of_the_factor`,
`test_the_pensions_of_the_accounts_are_net_of_the_claims`).

**Festgelegt von:** der KI (Claude).

<a id="c-5-3"></a>

## C-5.3 13. Altersrente

**Frage:** Wie rechnet das Modell die 13. Altersrente?

**Entscheid:** Die 13. Altersrente ist ein Zwölftel der im Jahr bezogenen Altersrenten, ohne die Renten jener, die
von Januar bis November sterben.

1. Ab 2026, ausbezahlt im Dezember. Wer im Dezember stirbt, hat noch Anspruch.
2. $A_{13}(t) = \tfrac{1}{12}\bigl(A_{\text{AR}}(t) - A^{\dagger}_{\text{AR}}(t)\bigr)$; je Todesfall des Jahres
   fallen im Mittel $\tfrac{11}{12} \cdot 6 = 5{,}5$ Monatsrenten weg.
3. Für die Renten im Ausland gilt derselbe Anteil ohne Anspruch.
4. Keine 13. Altersrente auf dem Rentenzuschlag der Übergangsgeneration und auf Hinterlassenen-, Kinder- und
   Zusatzrenten; der Verwitwetenzuschlag zählt mit.

**Begründung:** Das Gesetz: Wer im Dezember Anspruch auf eine Altersrente hat, erhält eine 13. Altersrente; sie
entspricht einem Zwölftel der im Kalenderjahr bezogenen Altersrente (Art. 34ter Abs. 1 und 2 AHVG). Der Anspruch auf
die Altersrente erlischt mit dem Tod. Die Botschaft hält fest, dass wer zwischen Januar und November stirbt, im
Dezember keine Altersrente und damit keine 13. Altersrente hat. Das Modell rechnet die Altersrenten eines Jahres aus
dem Dezemberbestand mal zwölf und zieht die fehlenden Monate der Verstorbenen eigens ab. Bei gleichmässig verteilten
Todesfällen sterben elf Zwölftel der Verstorbenen eines Jahres vor Dezember, und eine Rente läuft bis zum Sterbemonat,
im Mittel also sechs Monate. Die Monate neuer Renten stecken im Kalibrierungsfaktor, der die Renten des ganzen Jahres
2025 trifft. Die Todesfälle kommen aus der Sterblichkeit der Demografie; im Ausland gilt derselbe Anteil, weil das
Alter der Beziehenden dort nicht publiziert ist.

Der Rentenzuschlag der Übergangsgeneration gehört nach der Botschaft nicht zur Altersrente; auf ihm wird keine
13. Altersrente gewährt. Hinterlassenen-, Kinder- und Zusatzrenten sind keine Altersrenten. Eine eigene Prüfschwelle
gegen das BSV hat die 13. Altersrente nicht: Sie ist ein Zwölftel der Altersrenten, ihre Abweichung ist jene der
Altersrenten, und die Schwelle gilt für die Ausgaben
([Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](D-4-abgleich-mit-dem-bsv.md#d-4-1)).

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 34ter Abs. 1 bis 3, S. 28.
- `as_2025_704` (Fedlex, Änderung des AHVG vom 21.3.2025, Umsetzung der 13. Altersrente), Fundstelle: S. 1,
  Art. 34ter Abs. 1 bis 3; S. 3, Inkraftsetzung auf den 1.1.2026.
- `bbl_2024_2747` (Fedlex, Botschaft zur 13. AHV-Rente), Fundstelle: Ziff. 5.1.1, Erläuterung zu Art. 34ter Abs. 1
  (kein Anspruch bei Tod zwischen Januar und November); Ziff. 4.1.4 (keine 13. Altersrente auf dem Rentenzuschlag).

**Verworfene Alternativen:**

- Auch Todesfälle im Dezember ohne Anspruch: widerspricht dem Gesetz, der Anspruch besteht im Sterbemonat noch.
- Ein Zwölftel des Dezemberbestands mal zwölf ohne Abzug: zählte die Verstorbenen mit.
- Eigene Prüfschwelle für die 13. Altersrente: Ihre Abweichung ist jene der Altersrenten.

**Wirkung:** Die 13. Altersrente kostet 2026 4’133 Mio. Franken; der Anteil der Altersrenten ohne Anspruch beträgt
2026 1,6 Prozent (Methodenbericht, Kapitel «Leistungen», Abschnitt «13. Altersrente»; gerechnet von
`uv run ahv build-docs`).

**Im Modell:** Parameter `thirteenth_pension_twelfths`, `pension_calibration`. Gleichung `@eq-13-altersrente` im
Kapitel «Leistungen». Code: `src/ahv_model/benefits/thirteenth.py`, Funktionen `pensions_of_deceased`,
`paid_to_deceased`, `thirteenth_pension` und `with_pensions_abroad`.

**Regler:** ja, `thirteenth_pension_twelfths` (0 bis 2 Zwölftel; Gesetz 1 ab 2026), als Reformhebel.

**Geprüft:** `tests/test_benefits_formulas.py` (`test_pensions_of_deceased_apply_the_death_probability_of_the_age_reached`,
`test_paid_to_deceased_is_five_and_a_half_monthly_pensions_per_death`,
`test_thirteenth_pension_is_one_twelfth_of_the_pensions_of_the_living`,
`test_thirteenth_pension_with_a_fraction_of_the_twelfths_scales_linearly`); `tests/test_benefits_model.py`
(`test_first_thirteenth_pension_in_2026`, `test_thirteenth_pension_against_the_bsv`,
`test_share_without_thirteenth_pension_is_empty_before_there_is_one`).

**Festgelegt von:** der KI (Claude). Die Regel steht im Gesetz.

<a id="c-5-4"></a>

## C-5.4 Anspruch auf den Rentenzuschlag: Vorbezug und Jahrgänge

**Frage:** Welche Frauen erhalten den Rentenzuschlag der Übergangsgeneration, und welchem Jahr ordnet das Modell jeden
Jahrgang zu?

**Entscheid:** Den Zuschlag erhalten die Frauen der Jahrgänge 1961 bis 1969 ohne Vorbezug, mit 13,8 Prozent Vorbezug
je Jahrgang, und jeder Jahrgang hängt fest am Jahr, in dem er nach dem Recht des Basisjahres 65 wird.

1. Abzug: Anteil der Frauen eines Jahrgangs mit Vorbezug, $e_w$ = 10’083 / 73’000 = 0,138 (Jahrgang 1961), gleich
   für die Jahrgänge 1961 bis 1969.
2. Der Jahrgang 1969 zählt mit 25 Prozent mit.
3. Der Wert eines Jahres im Pfad `transition_supplement_share` gilt für den Jahrgang, der in diesem Jahr 65 wird: 2026
   für den Jahrgang 1961, 2034 für den Jahrgang 1969, auch wenn ein Szenario ein anderes Referenzalter setzt.

**Begründung:** Frauen der Übergangsgeneration, die ihre Altersrente nicht vorbeziehen, haben Anspruch auf den
Zuschlag (Art. 34bis Abs. 1 AHVG). Massgebend ist also der Anteil eines Jahrgangs, der vorbezieht. Vom Jahrgang 1961,
dem ersten mit den tieferen Kürzungssätzen (Art. 40c AHVG), haben bis Ende 2025 10’083 Frauen vorbezogen. Diese Zahl enthält das
Ausland. Zum Vergleich gehören darum alle versicherten Frauen des Jahrgangs und nicht nur jene in der Schweiz. Für den Jahrgang
1959 nennt das BSV 67’600, für den grösseren Jahrgang 1961 sind es rund 73’000. Der
Anteil im Bestand im Dezember (8 Prozent, [Entscheid C-1.6](C-1-rentenalter-und-rentenbezug.md#c-1-6)) ist kleiner, weil viele
nur wenige Monate vorbeziehen; er misst nicht, wer keinen Zuschlag erhält. Dass die Jahrgänge 1962 bis 1969 gleich häufig
vorbeziehen, ist eine Annahme.

Wer zur Übergangsgeneration gehört, sagt das Gesetz an zwei Stellen. Nach Art. 34bis Abs. 3 AHVG sind es die Frauen,
die das Referenzalter in den ersten neun Jahren nach Inkrafttreten der Bestimmung erreichen; Art. 34bis gilt vom
1.1.2025 bis zum 31.12.2033. Die Tabelle in Abs. 2 nennt die neun Jahrgänge 1961 bis 1969 einzeln, je mit ihrem
Anteil am Grundzuschlag. Ganz decken sich die beiden Stellen nicht: Nach Kalenderjahren erreicht der Jahrgang 1969 das
Referenzalter von 65 Jahren erst 2034, nach dem Ende der Befristung. Das Modell folgt der Tabelle, weil sie die
Jahrgänge ausdrücklich nennt und dem Jahrgang 1969 einen eigenen Anteil von 25 Prozent gibt, der ohne Anspruch keinen
Sinn hätte. Darum zählt der Jahrgang 1969 mit; was sein Weglassen ausmacht, steht unter «Wirkung» und im Kapitel
«Unklarheiten und Streitpunkte» des Methodenberichts (Abschnitt «Weitere Annahmen von Modul C»).

Der Parameter ist ein Pfad über Jahre, damit ein einziger Parameter genügt. Jeder Jahrgang ist darin dem Jahr
zugeordnet, in dem er nach dem Recht des Basisjahres 65 wird. Hinge die Zuordnung am Referenzalter eines Szenarios
oder am ersten Jahr mit einem Anteil, verschöbe ein Regler den Zuschlag auf andere Jahrgänge, als das Gesetz nennt.

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 34bis Abs. 1 und 2, S. 27–28 (Zuschlag nur ohne Vorbezug; Anteile je
  Jahrgang 1961 bis 1969); Art. 34bis Abs. 3, S. 28 (Übergangsgeneration: Referenzalter in den ersten neun Jahren nach
  Inkrafttreten); Fussnote 182, S. 27 (Art. 34bis in Kraft vom 1. Januar 2025 bis zum 31. Dezember 2033); Art. 40c,
  S. 32 (Vorbezug der Übergangsgeneration).
- `as_2023_92` (Fedlex, AHV 21), Fundstelle: S. 3–4, Art. 34bis Abs. 2 und 3; S. 9, Ziff. V Abs. 4 (Art. 34bis und 40c
  gelten neun Jahre); S. 10, Inkraftsetzung (vom 1. Januar 2025 bis zum 31. Dezember 2033).
- BSV, «AHV 21: Wer nutzt den flexiblen Rentenbezug?» (CHSS, 26.5.2026), Grafik 1 (10’083 Vorbezüge des Jahrgangs 1961) und Text
  (67’600 Frauen des Jahrgangs 1959), noch ins Quellenverzeichnis aufzunehmen.
- `bfs_staendige_wohnbevoelkerung_alter` (BFS, ständige Wohnbevölkerung nach Alter), Fundstelle: Würfel
  px-x-0102030000_101, Jahr 2025, Geschlecht «Frau», Alter «64 Jahre» (57’121) und «66 Jahre» (52’942).

**Verworfene Alternativen:**

- Anteil im Bestand im Dezember: misst nicht, wer keinen Zuschlag erhält.
- 7’100 Vorbezüge des Jahrgangs 1960 durch 54’815 Frauen in der Schweiz (12,95 Prozent, der frühere Wert): Der Zähler enthält das
  Ausland, der Nenner nicht, und für den Jahrgang 1960 galten noch die alten Kürzungssätze.
- Jahrgang 1969 weglassen, weil er das Referenzalter erst nach der Befristung erreicht: widerspricht der Tabelle des
  Gesetzes, die ihm einen eigenen Anteil gibt; Wirkung unten.
- Zuordnung der Jahrgänge über das erste Jahr mit einem Anteil oder über das Referenzalter des Szenarios: verschöbe
  den Zuschlag auf andere Jahrgänge.

**Wirkung:** Ohne den Jahrgang 1969 wären die Zuschläge ab 2036 um bis zu 18 Mio. Franken pro Jahr tiefer (0,02
Prozent der Ausgaben). Bezöge niemand vor, wären die Zuschläge 15 Prozent höher (Methodenbericht, Kapitel
«Leistungen», Abschnitt «Rentenzuschlag der Übergangsgeneration (AHV 21)», und Kapitel «Unklarheiten und Streitpunkte»,
Abschnitt «Weitere Annahmen von Modul C»; gerechnet von `uv run ahv build-docs`).

**Im Modell:** Parameter `transition_supplement_early_share` (Annahme, `set_by: KI (Claude)`),
`transition_supplement_share`, `reference_age_base_year`. Gleichung `@eq-rentenzuschlag` im Kapitel «Leistungen».
Code: `src/ahv_model/benefits/transition_supplement.py`, Funktionen `supplement_recipients` und
`transition_supplements`.

**Regler:** ja, `transition_supplement_early_share` (0 bis 0,5).

**Geprüft:** `tests/test_benefits_formulas.py` (`test_supplement_recipients_weight_the_cohorts_by_the_year_they_reach_the_age`,
`test_supplement_recipients_take_the_early_share_of_each_year`,
`test_supplement_recipients_with_a_higher_cohort_age_shift_the_shares_by_that_age`,
`test_supplement_recipients_are_never_negative_when_early_drawers_exceed_pensioners`); `tests/test_benefits_model.py`
(`test_supplement_goes_to_the_women_who_did_not_draw_early`, `test_supplement_stays_with_the_cohorts_1961_to_1969`);
`tests/test_rules_across_modules.py` (`test_a_path_without_the_cohort_1961_lowers_the_supplements`: ein Lauf ohne den
Anteil des Jahres 2026 senkt die Zuschläge des Jahrgangs 1961).

**Festgelegt von:** der KI (Claude).

<a id="c-5-5"></a>

## C-5.5 Rentenzuschlag: Bemessung und Anpassung

**Frage:** Wie behandelt das Modell den Rentenzuschlag der Übergangsgeneration bei Anpassung, Bemessung und Zahlung?

**Entscheid:** Der Rentenzuschlag ist ein fester Frankenbetrag je Monat, den das Modell nicht an Löhne und Preise
anpasst.

1. Er zählt weder zur 13. Altersrente noch zum Kalibrierungsfaktor.
2. Anteil je Jahrgang laut Gesetz: 25, 50, 75, 100, 100, 81, 63, 44 und 25 Prozent des Grundzuschlags für die
   Jahrgänge 1961 bis 1969.
3. Bezahlt für das Mittel der Bestände am Ende des Vorjahres und des Jahres, weil er 2025 bei null beginnt.
4. Im Ausland kommt er im festen Verhältnis der Rentensummen der Frauen 2025 dazu ($\alpha$ = 0,132948).

**Begründung:** Der Zuschlag wird nicht der Lohn- und Preisentwicklung angepasst (Art. 53quater Abs. 2 AHVV), und
massgebend ist das Einkommen beim Erreichen des Referenzalters (Abs. 1). Er wird zusätzlich zur Rente nach Art. 34
AHVG ausbezahlt und unterliegt nicht der Plafonierung (Art. 34bis Abs. 4 AHVG). Nach der Botschaft zur 13. AHV-Rente
gehört er nicht zur Altersrente; auf ihm wird keine 13. Altersrente gewährt. Das Modell führt ihn darum in Franken,
nicht in Minimalrenten; in Minimalrenten gemessen schrumpft er mit jeder Anpassung.

Der Zuschlag läuft 2025 neu an. Der Dezemberbestand mal zwölf überschätzte die Anlaufjahre, weil der Bestand im
Lauf des Jahres erst wächst; darum zählt hier das Mittel zweier Jahresenden. Im Ausland folgt der Zuschlag dem
Verhältnis der Rentensummen der Frauen, das die dort kürzere Beitragsdauer enthält. Den Kalibrierungsfaktor misst das
Modell an Renten, in denen der Zuschlag 2025 fast fehlt; trüge er den Faktor, verzerrte er ihn. Ob die Rentensummen
der Statistik 2025 den Zuschlag enthalten, sagt die Statistik nicht; 2025 ist er klein (5,01 Mio. Franken).

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 34bis Abs. 1, 2 und 4, S. 27–28.
- `ahvv_2026` (Fedlex, AHVV), Fundstelle: Art. 53quater Abs. 1 und 2, S. 42.
- `bbl_2024_2747` (Fedlex, Botschaft zur 13. AHV-Rente), Fundstelle: Ziff. 4.1.4.
- `as_2023_92` (Fedlex, AHV 21), Fundstelle: S. 3–4, Art. 34bis.

**Verworfene Alternativen:**

- Zuschlag mit der Minimalrente anpassen: widerspricht Art. 53quater Abs. 2 AHVV.
- Zuschlag aus dem Dezemberbestand mal zwölf: überschätzte die Anlaufjahre.
- Zuschlag im Kalibrierungsfaktor: verzerrte den Faktor, der an den Renten 2025 gemessen ist.

**Wirkung:** Der Zuschlag erreicht 2035 mit 410 Mio. Franken seinen Höchstwert (Methodenbericht, Kapitel «Leistungen»,
Abschnitt «Rentenzuschlag der Übergangsgeneration (AHV 21)»; gerechnet von `uv run ahv build-docs`).

**Im Modell:** Parameter `transition_supplement_share`. Gleichung `@eq-rentenzuschlag` im Kapitel «Leistungen». Code:
`src/ahv_model/benefits/transition_supplement.py`, Funktionen `supplement_amount` und `transition_supplements`;
`src/ahv_model/benefits/yearly_amounts.py`, Funktion `mean_of_year_ends`. Jahrestabelle, Spalte
`transition_supplements`.

**Regler:** ja, `transition_supplement_share` (0 bis 1; amtlicher Pfad). Ein einzelner Wert am Regler gilt für jeden
Jahrgang, der ab 2026 65 wird; das ist eine Reform, kein Recht von heute.

**Geprüft:** `tests/test_benefits_formulas.py` (`test_supplement_amount_is_twelve_monthly_supplements_with_the_share_abroad`);
`tests/test_benefits_other.py` (`test_mean_of_year_ends_is_half_of_the_first_stock_in_the_first_year`,
`test_mean_of_year_ends_averages_the_end_of_the_previous_year_and_the_end_of_the_year`);
`tests/test_benefits_model.py` (`test_supplement_of_the_transition_cohorts_rises_and_fades`).

**Festgelegt von:** der KI (Claude). Anteile und Anpassung stehen in Gesetz und Verordnung.

<a id="c-5-6"></a>

## C-5.6 Mittlerer Grundzuschlag

**Frage:** Wie hoch ist der Grundzuschlag des Rentenzuschlags im Mittel?

**Entscheid:** Der mittlere Grundzuschlag ist 116 Franken pro Monat, gewichtet mit der Verteilung der Rentnerinnen in
der Schweiz auf die drei Einkommensstufen des Gesetzes im Dezember 2025, gleich für alle Jahrgänge 1961 bis 1969.

1. $\bar g$ = 0,490 · 160 + 0,249 · 100 + 0,261 · 50 = 116 Franken.

**Begründung:** Das Gesetz stuft den Grundzuschlag nach dem massgebenden Einkommen ab: 160 Franken bis zur
vierfachen minimalen jährlichen Altersrente, 100 Franken bis zur fünffachen, darüber 50 Franken (Art. 34bis Abs. 1
AHVG); 2025 sind das 60’480 und 75’600 Franken. Diese Grenzen sind Klassengrenzen der AHV-Statistik. Im Dezember 2025
lagen 492’310 Rentnerinnen in der Schweiz in der ersten Stufe, 250’485 in der zweiten und 262’341 in der dritten,
also 49,0, 24,9 und 26,1 Prozent. Die Einkommen der Jahrgänge 1961 bis 1969 sind nicht publiziert. Die Annahme:
Sie verteilen sich wie der Bestand 2025. Spätere Jahrgänge haben im Mittel höhere Einkommen; der Mittelwert könnte
darum sinken. Das Modell kennt nur den mittleren Zuschlag, weil es keine Einkommen je Person führt
([Entscheid C-3.2 (Ohne Rentenformel je Person)](C-3-hoehe-der-altersrenten.md#c-3-2)).

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 34bis Abs. 1, S. 27–28 (160, 100 und 50 Franken je nach
  massgebendem Einkommen).
- `bfs_ahv_t09_2_einkommen_frauen` (BFS, Bezügerinnen nach massgebendem Einkommen, T9.2), Fundstelle: Blatt «2025»,
  Spalte «Total», Zeilen der Einkommensklassen.
- `bfs_ahv_t09_3_einkommen_paare` (BFS, Ehepaare nach massgebendem Einkommen, T9.3), Fundstelle: Blatt «2025», Spalte
  «Frauen», Zeilen der Einkommensklassen.

**Verworfene Alternativen:**

- Höchster Grundzuschlag (160 Franken) für alle: überschätzte den Zuschlag; Wirkung unten.
- Verschiebung um 10 Prozentpunkte von der Stufe zu 160 in die Stufe zu 50 Franken im Basisfall (Mittel 105 Franken:
  0,390 · 160 + 0,249 · 100 + 0,361 · 50): eine Vermutung ohne Daten zu den Jahrgängen; sie steht als Alternative mit
  Wirkung.

**Wirkung:** Mit 105 Franken wären es im Höchstjahr 2035 rund 39 Mio. Franken oder 0,05 Prozent der Ausgaben weniger.
Die Ausgaben 2040 lägen mit 50 Franken um 0,26 Prozent tiefer, mit 105 Franken um 0,04 Prozent tiefer und mit 160
Franken um 0,17 Prozent höher; 2070 und 2130 wirkt die Annahme gerundet nicht mehr (Methodenbericht, Kapitel
«Leistungen», Abschnitt «Rentenzuschlag der Übergangsgeneration (AHV 21)» und Tabelle der Alternativen; gerechnet von
`uv run ahv build-docs`).

**Im Modell:** Parameter `transition_supplement_mean` (Annahme, `set_by: KI (Claude)`). Gleichung
`@eq-rentenzuschlag` im Kapitel «Leistungen». Code: `src/ahv_model/benefits/transition_supplement.py`, Funktion
`supplement_amount`.

**Regler:** ja, `transition_supplement_mean` (50 bis 160 Franken).

**Geprüft:** `tests/test_benefits_model.py` (`test_supplement_follows_its_two_assumptions`);
`tests/test_benefits_docs.py` (`test_alternatives_table_shows_the_deviation_for_each_alternative`).

**Festgelegt von:** der KI (Claude).

<a id="c-5-7"></a>

## C-5.7 Kürzung des Rentenzuschlags bei unvollständiger Beitragsdauer

**Frage:** Wie kürzt das Modell den Rentenzuschlag bei unvollständiger Beitragsdauer?

**Entscheid:** Das Modell kürzt den Zuschlag mit dem mittleren Beitragsverhältnis 0,95 aus den Rentenskalen der
Altersrenten in der Schweiz, und das Aufrunden auf ganze Franken entfällt als Vereinfachung.

1. $h$ = ((21’629 · 8 + 59’688 · 23 + 251’995 · 37) / 44 + 1’382’788) / 1’716’100 = 0,950.

**Begründung:** Bei unvollständiger Beitragsdauer wird der Zuschlag im Verhältnis der vollen Beitragsjahre der
Versicherten zu denen ihres Jahrgangs gekürzt (Art. 53quater Abs. 3 AHVV). Nach Geschlecht und Jahrgang ist die
Rentenskala nicht publiziert. Die einzige Auszählung nach Rentenskala
([Entscheid C-3.3 (Verteilung der Altersrenten auf Rentenskalen)](C-3-hoehe-der-altersrenten.md#c-3-3)) zeigt die
Altersrenten in der Schweiz im
Dezember 2022: 21’629 in den Skalen 1 bis 15, 59’688 in 16 bis 30, 251’995 in 31 bis 43 und 1’382’788 Vollrenten
(Skala 44). Mit den Klassenmitten 8, 23 und 37 von 44 Beitragsjahren ergibt sich 0,950. Die Annahme: Die Frauen der
Jahrgänge 1961 bis 1969 verteilen sich wie der ganze Bestand. Im Ausland folgt der Zuschlag dem Verhältnis der
Rentensummen und enthält so die dort kürzere Beitragsdauer. Das Aufrunden jedes Zuschlags auf den nächsten ganzen
Franken (Art. 53quater Abs. 4 AHVV) macht höchstens einen Franken pro Monat und Bezügerin aus; das Modell kennt nur
den mittleren Zuschlag und rechnet es nicht.

**Quellen:**

- `ahvv_2026` (Fedlex, AHVV), Fundstelle: Art. 53quater Abs. 3 und 4, S. 42.
- `bsv_altersrenten_uebersicht_2024` (BSV, AHV-Altersrenten: eine statistische Übersicht), Fundstelle: S. 5, Tabelle
  T3, Block «In der Schweiz», Zeilen «Total 1-15», «Total 16-30», «Total 31-43» und «Total 44», Spalte «Total».

**Verworfene Alternativen:**

- Keine Kürzung (Verhältnis 1): widerspricht der Verordnung; Wirkung unten.
- Aufrunden auf ganze Franken rechnen: braucht die Zuschläge je Person.

**Wirkung:** Ohne Kürzung wären die Zuschläge 5 Prozent höher, im Höchstjahr 2035 rund 22 Mio. Franken (Methodenbericht,
Kapitel «Unklarheiten und Streitpunkte», Abschnitt «Weitere Annahmen von Modul C»; gerechnet von
`uv run ahv build-docs`).

**Im Modell:** Parameter `transition_supplement_contribution_ratio` (Annahme, `set_by: KI (Claude)`),
`pensions_scale_1_15_switzerland`, `pensions_scale_16_30_switzerland`, `pensions_scale_31_43_switzerland`,
`pensions_scale_44_switzerland`. Gleichung `@eq-rentenzuschlag` im Kapitel «Leistungen». Code:
`src/ahv_model/benefits/transition_supplement.py`, Funktion `supplement_amount`.

**Regler:** ja, `transition_supplement_contribution_ratio` (0,8 bis 1).

**Geprüft:** `tests/test_benefits_formulas.py` (`test_supplement_amount_is_reduced_by_the_ratio_of_the_contribution_period`);
`tests/test_benefits_model.py` (`test_supplement_follows_its_two_assumptions`).

**Festgelegt von:** der KI (Claude).

<a id="c-5-8"></a>

## C-5.8 Jahresbeträge aus zwei Jahresenden

**Frage:** Mit welchem Bestand rechnet das Modell Beträge, die über ein ganzes Jahr fliessen?

**Entscheid:** Das Modell nimmt das Mittel der Bestände am 1. Januar und am Ende des Jahres. Die Regel gilt für Renten und
Beiträge gleich.

1. Renten: jede Gruppe für sich, mit einem festen Kalibrierungsfaktor von 1,003481.
2. Beiträge: Erwerbsvolumen. Die Erwerbstätigen nach dem Referenzalter zählt das Modell schon nach dem Anteil des Jahres.
3. Hilflosenentschädigung: Bevölkerung nach Altersklassen.
4. Der Bestand am 1. Januar ist jener vom Dezember davor, nach den Regeln des neuen Jahres. Eine Reform, die laufende Renten
   sofort ändert, zählt darum im ersten Jahr ganz. Sinkt das Referenzalter, gilt das auch für Beiträge, Kinderrenten und
   Hinterlassenenrenten.
5. Den Stand am Ende des Jahres vor dem Basisjahr nimmt das Modell aus der Statistik. Beim Erwerbsvolumen rechnet es mit dem
   Wachstum der Vollzeitstellen im Basisjahr zurück, das die Erwerbstätigenstatistik misst: 2025 0,19 Prozent bei den Männern und
   0,11 Prozent bei den Frauen. Ein Jahresende ist das Mittel aus viertem und folgendem erstem Quartal.
6. Der Entscheid ersetzt C-5.1 und den Punkt zum Jahresende in B-4.1.

**Begründung:** Renten und Löhne fliessen über das ganze Jahr, nicht am 31. Dezember. Die Betriebsrechnung zeigt es: Von 2005
bis 2025 streut das Verhältnis der gebuchten Renten zum Bestand mal zwölf beim Dezember um 0,19 Prozentpunkte, beim Mittel
zweier Dezember um 0,06. Beim Dezember hängt es am Wachstum des Bestands (Steigung −0,45 ± 0,03), beim Mittel nicht
(0,04 ± 0,03). In den Jahren 2016 bis 2025 allein sieht man das nicht, weil das Wachstum kaum schwankt.

Mit dem Dezember enthält der Kalibrierungsfaktor das Wachstum des Jahres 2025 (1,8 Prozent) und trägt es bis 2130 weiter,
obwohl der Bestand später langsamer wächst. Bei einer Reform rechnete das Modell im ersten Jahr doppelt so viel Ersparnis
wie in Wirklichkeit, weil Ende Jahr ein ganzer Jahrgang fehlt, im Lauf des Jahres aber nur ein halber.

Renten und Beiträge gehören zusammen, denn beide fliessen über das ganze Jahr. Von der Wirkung auf den Fonds 2070 kommen rund 15 Punkte
von den Renten und 4 von den Beiträgen. Bei den Beiträgen trennen die Daten die zwei Wege nicht, dort trägt die Logik.

*Welche Statistik für das Wachstum der Vollzeitstellen?* Zwei amtliche Reihen sagen für 2025 Verschiedenes. Die Erwerbstätigenstatistik
(ETS) nennt 0,19 Prozent bei den Männern und 0,11 Prozent bei den Frauen, die Beschäftigungsstatistik (BESTA) 1,00 und 1,11 Prozent. Die
Regel für die Wahl: Es gilt die Reihe, welche die Beiträge der letzten Jahre besser trifft. Ist der Unterschied nicht klar, gilt jene, die
das Modell sonst schon verwendet.

Ein eigener Prüfer schrieb Zielgrösse, Zeitraum, Mass und die Schwelle für «klar» auf, bevor er Daten sah. Die Reihen bekam er ohne
Namen, und die Wirkung auf den Fonds kannte er nicht. Ergebnis: nicht klar. Rechnet man je ein Jahr voraus (2012 bis 2019 und 2023 bis 2025), liegen
die Beiträge im Mittel 0,69 Prozent daneben mit der BESTA und 0,75 Prozent mit der ETS. Vertauscht man die Vorzeichen der
Jahresunterschiede zufällig, ist der Abstand in 1600 von 2048 Fällen mindestens so gross. Für «klar» wären höchstens 204 erlaubt.
Offen zu sagen ist: Wer die Regel wählte, kannte die Wirkung der ETS auf den Fonds schon. Blind war nur der Prüfer.

Für die ETS spricht, dass das Modell sie schon für Grenzgänger und Kurzaufenthalter nimmt. Ihr Wachstum von 2015 bis 2025 (0,89 Prozent im Jahr)
und der Strukturfaktor (0,41) geben zusammen 1,30 Prozent. Um 1,32 Prozent im Jahr wuchsen die AHV-Einkommen stärker als der Lohnindex. In den
Jahren 2023 bis 2025 liegt sie jedes Mal näher an den Beiträgen. Dagegen spricht: Die BESTA fragt die Betriebe nach Stellen im Sinn der AHV und trifft
die Schwankungen von Jahr zu Jahr etwas besser. In der Rückrechnung liegt sie im ersten Jahr nach dem Start näher (0,21 gegen
0,41 Prozent im Mittel von fünf Startjahren). Und 2025 war ein schwaches Jahr. Holt die Beschäftigung das auf, ist der Basisfall
zu vorsichtig.

**Quellen:**

- `bsv_svs_2026_ahv_finanzen` (BSV), Blatt «AHV_AVS_2.2», Zeilen «Ordentliche Renten», «Ausserordentliche Renten» und
  «Rückerstattungsforderungen, netto», 2005 bis 2025.
- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, Würfel px-x-1305000000_101), Rentensumme nach Rententyp, Dezember 2004 bis
  2025.
- `bfs_staendige_wohnbevoelkerung_alter` (BFS, Würfel px-x-0102030000_101), Bestand Ende 2014 bis 2024.
- `bfs_ets_erwerbstaetige_vzae` (BFS, Erwerbstätigenstatistik), Vollzeitäquivalente nach Geschlecht, Quartalswerte 2014 bis 2026.
- `bfs_besta_vollzeitstellen_geschlecht` (BFS, Beschäftigungsstatistik), Vollzeitäquivalente im 2. und 3. Sektor nach Geschlecht,
  Quartalswerte 2014 bis 2026.

**Verworfene Alternativen:**

- Dezember mal zwölf (bisher, wie das BSV): widerspricht der Rechnung ab 2005 und verdoppelt die Ersparnis im ersten Jahr einer
  Reform.
- Zwölf gleiche Monatsschritte: gleich gut belegt, ändert den Fonds 2070 um 0,3 Punkte und braucht eine zweite Formel.
- Nur die Renten umstellen: einseitig, siehe Begründung.
- Wachstum der Vollzeitstellen nach der BESTA: Der Fonds stünde 2040 um 4,5 und 2070 um 16 Punkte höher. Die Beiträge entscheiden nicht
  klar, siehe Begründung.
- Das Mittel beider Statistiken (Fonds 2040 2,3 Punkte höher): keine Messung, sondern ein Kompromiss, den die Regel nicht
  vorsieht.
- Die Gerade zwischen den Erwerbsquoten von 2022 und dem Szenario 2025 (0,6 und 1,7 Prozent): keine Messung von 2024.
- Erwerbsquoten der Arbeitskräfteerhebung mal Bevölkerung (0,65 und 1,00 Prozent): Jahresmittel und Stichprobe, trifft die Beiträge am
  schlechtesten (0,77 Prozent daneben).

**Wirkung:** Gegen den Dezember mal zwölf liegt der Fonds im Basisfall 2040 um 4 und 2070 um 19 Punkte tiefer. Die Wirkung eines
höheren Referenzalters ist im ersten Jahr halb so gross, jene eines höheren Plafonds für alle Renten bleibt gleich.

**Im Modell:** Schalter `amounts_from_two_year_ends`, Parameter `pension_calibration`, `labour_volume_growth_start_men` und
`labour_volume_growth_start_women`, Tabellen `pension_sums_by_type` und `population_before_start`. Gleichungen `@eq-jahresmittel` und
`@eq-rentensumme` im Kapitel «Leistungen», `@eq-lohnsumme` und `@eq-volumen-vorjahr` im Kapitel «Erwerb». Code
`src/ahv_model/numerics.py`, Funktion `mean_of_year_ends`, `src/ahv_model/benefits/yearly_amounts.py`,
`src/ahv_model/year_before.py` und `src/ahv_model/labour/__init__.py`, Funktion `labour_before_start`. Das Skript
`scripts/erwerbsvolumen_vorjahr.py` rechnet das Wachstum beider Statistiken für jedes Startjahr.

**Regler:** nein; eine Rechenregel, keine Stellgrösse einer Reform.

**Geprüft:** `tests/test_two_year_ends.py`.

**Festgelegt von:** der KI (Claude).

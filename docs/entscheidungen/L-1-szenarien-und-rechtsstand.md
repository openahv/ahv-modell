# L-1 Szenarien und Rechtsstand

Teil von [L Langfrist und Szenarien](README.md#l-langfrist-und-szenarien). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Diese Entscheide legen fest, was die drei
Szenarien bedeuten, mit welchem Recht das Modell rechnet, wie es spätere Beschlüsse behandelt, dass die Ergebnisse
keine Reformen enthalten und was grundsätzlich nach den amtlichen Horizonten gilt.

<a id="l-1-1"></a>

## L-1.1 Drei Szenarien des BFS

**Frage:** Was bedeuten die Szenarien Tief, Basis und Hoch?

**Entscheid:** Tief, Basis und Hoch sind die Bevölkerungsszenarien «tief», Referenz und «hoch» des Bundesamts für
Statistik (BFS), und Wirtschaftsannahmen unterscheiden sich nur, wo das Bundesamt für Sozialversicherungen (BSV) je
Szenario einen eigenen Wert nennt.

1. «Hoch» heisst «BFS hoch», nicht «günstig für die AHV»; Grafiken nennen die Linien «BFS tief», «BFS Referenz» und
   «BFS hoch».
2. Alle übrigen Wirtschaftsannahmen sind in den drei Szenarien gleich; ihre Wirkung zeigt die Sensitivität.
3. Wer andere Szenarien rechnen will, legt eigene Parametersätze daneben
   ([Entscheid Q-2.5 (Szenariodateien)](Q-2-parameter.md#q-2-5)).

**Begründung:** Die drei Szenarien des BFS sind die amtlichen, in sich stimmigen und bis 2055 erläuterten Pfade der
Bevölkerung; das BSV rechnet seine Finanzperspektiven auf ihnen. Das Modell übernimmt sie als Ganzes, mit Geburten,
Lebenserwartung, Wanderung und Grenzgängern je Szenario. Das BSV nennt je Szenario einen eigenen Strukturfaktor der
Löhne und eine eigene Entwicklung der Mehrwertsteuer; Teuerung und Reallohn setzt es in allen drei Szenarien gleich an.
So hält es auch das Modell. Andere Wirtschaftsannahmen je Szenario zu kombinieren, etwa «hoch» mit hohem Reallohn,
wäre eine eigene Konstruktion ohne Quelle; ihre Wirkung zeigt stattdessen die Sensitivität
([Entscheid L-3.1 (Bandbreiten der Sensitivität)](L-3-sensitivitaet-und-unsicherheit.md#l-3-1)).

Die Szenarien sind keine Prognosen, und die Wirklichkeit lag oft daneben. Die Verwaltungskontrolle des Parlaments hat 2018 die Szenarien von 2002, 2005 und
2010 geprüft. Die Zunahme der Bevölkerung war in fast allen Jahren unterschätzt, sogar im hohen Szenario, vor allem wegen der Zuwanderung (BBl 2019
1983 und 1984). Bei den Menschen im Rentenalter war es zuletzt umgekehrt. Die Szenarien von 2015 und 2020 erwarteten für 2025 mehr, als es gab (Kapitel
«Validierung», Abschnitt «Zerlegung des Fehlers»).

Die Namen beschreiben die Bevölkerung, nicht die Lage der AHV. Das hohe Szenario verbindet mehr Geburten, mehr
Zuwanderung und eine höhere Lebenserwartung; für die AHV heben sich diese Wirkungen teilweise auf, weil mehr Erwerbstätige
mehr Beiträge bringen und eine höhere Lebenserwartung mehr Renten kostet. Dass «hoch» im Modell in jedem Jahr über der
Referenz liegt, kommt nach 2040 vor allem vom Strukturfaktor des BSV-Szenarios
([Entscheid B-1.4 (Strukturfaktor nach 2040)](B-1-loehne.md#b-1-4)). Das BSV zeigt selbst ein Szenario «hoch» und
«tief», baut diese aber so, dass die Spanne des Umlageergebnisses möglichst gross wird; sie sind darum kein Ziel des
Abgleichs ([Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](D-4-abgleich-mit-dem-bsv.md#d-4-1)).

**Quellen:**

- `bfs_szenarien_2025_publikation` (BFS, Szenarien zur Bevölkerungsentwicklung 2025–2055), Fundstelle: Kapitel 1.2
  (Szenarien und Varianten: Referenzszenario A-00-2025, «hohes» Szenario B-00-2025, «tiefes» Szenario C-00-2025).
- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen 2026), Fundstelle: S. 1, Tabelle «Exogene Annahmen,
  Indikatoren», Block «Alle Szenarien» (Teuerung, Reallohn) und Blöcke «Referenzszenario», «Szenario tief», «Szenario
  hoch» (Strukturfaktoren).
- `pvk_bevoelkerungsszenarien_2018` (Parlamentarische Verwaltungskontrolle, Zweckmässigkeit der Bevölkerungsszenarien des BFS), Fundstelle: BBl 2019
  1983 und 1984.

**Verworfene Alternativen:**

- Eigene Szenarien «günstig» und «ungünstig»: ohne amtliche Grundlage; wer abweichen will, legt einen eigenen
  Parametersatz daneben.
- Die Umlage-Szenarien des BSV als Tief und Hoch: Sie verbinden Bevölkerung und Rentenhöhe gegenläufig, um die
  Spanne zu maximieren, und sind keine Szenarien der Bevölkerung.
- Alle Wirtschaftsannahmen je Szenario variieren: eine Kombination ohne Quelle, deren Teile sich nicht mehr trennen
  liessen.

**Wirkung:** Der Fonds liegt 2040 bei 29,8 (Basis), −6,8 (Tief) und 62,5 Prozent (Hoch) einer Jahresausgabe, 2130 bei
−98,7, −2’654,8 und 1’247,3 Prozent ([Kernzahlen der Läufe](kernzahlen.md)).
Die Komponenten der Bevölkerung wirken gegenläufig: Ihre Werte «hoch» ändern den Fonds 2130 durch die Lebenserwartung
um −1’228,1, durch die Einwanderungen um +1’043,8 und durch die Geburtenziffer um +374,3 Prozentpunkte (Kapitel
«Unsicherheit», Tabelle der Sensitivität, erzeugt von `uv run ahv build-docs`).

**Im Modell:** Feld `scenarios` jedes Parameters (Werte für Tief und Hoch,
[Entscheid Q-2.4 (Szenariowerte im Parameter)](Q-2-parameter.md#q-2-4)); Gleichung @eq-szenario im Kapitel
«Unsicherheit»; Funktion `load_inputs` in `src/ahv_model/model.py`, `resolve` in `src/ahv_model/parameters.py`.

**Regler:** nein; das Szenario ist eine Wahl zwischen drei Sätzen, kein Wert.

**Geprüft:** `tests/test_demography_model.py`, Tests `test_scenarios_are_ordered_like_those_of_the_bfs` und
`test_population_stays_within_the_tolerances_of_the_bfs_comparison` (alle drei Szenarien);
`tests/test_parameters.py`, Test `test_official_scenarios_use_parameter_values`; `tests/test_longterm.py`, Test
`test_the_high_scenario_is_better_for_the_ahv_and_the_low_one_worse_in_every_year`. Der Name des Tests wertet nicht:
Der Test prüft nur, dass das Umlageergebnis in Prozent der Ausgaben ab 2026 in jedem Jahr im Szenario «hoch» über und
im Szenario «tief» unter der Basis liegt.

**Festgelegt von:** der KI (Claude).

<a id="l-1-2"></a>

## L-1.2 Geltende Ordnung als Rechtsstand

**Frage:** Mit welchem Recht rechnet der Basisfall?

**Entscheid:** Der Basisfall rechnet mit dem Recht, mit dem das Bundesamt für Sozialversicherungen (BSV) seine
Finanzperspektiven vom 2.7.2026 gerechnet hat, mit der 13. Altersrente und ohne deren Zusatzfinanzierung.

1. Die Zusatzfinanzierung führt das BSV als eigene Variante; das Modell nutzt diese Variante nur, um den Verlauf der
   Mehrwertsteuer zu prüfen ([Entscheid D-1.3 (Mehrwertsteuer im ersten Jahr einer Änderung)](D-1-einnahmen.md#d-1-3)).
2. Volk und Stände haben die Zusatzfinanzierung am 29.11.2026 abgelehnt; sie ist nicht in Kraft und gehört nicht zur
   geltenden Ordnung.

**Begründung:** Der Basisfall soll sich mit den Finanzperspektiven des BSV vergleichen lassen
([Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](D-4-abgleich-mit-dem-bsv.md#d-4-1)). Das geht nur mit
demselben Recht: Rechnete das Modell mit einem anderen Recht, mässe der Vergleich den Unterschied im Recht statt jenen
in Mechanik und Annahmen. Die 13. Altersrente ist seit dem 1.1.2026 in Kraft und gehört dazu. Ihre Finanzierung über
eine höhere Mehrwertsteuer war ein eigener Bundesbeschluss, über den abgestimmt wurde; das BSV wies sie darum als
Variante aus. Seit der Ablehnung am 29.11.2026 deckt sich die geltende Ordnung der Finanzperspektiven auch mit dem
geltenden Recht. Was nach dem Stichtag beschlossen wird, regelt
[Entscheid L-1.3 (Beschlüsse nach dem Stichtag des Rechts)](L-1-szenarien-und-rechtsstand.md#l-1-3).

**Quellen:**

- `bsv_fp_2026_geltende_ordnung` (BSV, Finanzperspektiven der AHV gemäss geltender Ordnung bis 2040), Fundstelle: Blatt
  «Referenzszenario».
- `ahvg_2026` (AHVG, Stand 1.1.2026), Fundstelle: Art. 34ter Abs. 2, S. 28 (13. Altersrente, in Kraft seit 1.1.2026);
  `as_2025_704` (Änderung des AHVG, 13. Altersrente), Fundstelle: S. 1, Art. 34ter Abs. 1 bis 3; S. 3, Inkraftsetzung.
- `bbl_2026_1757` (Bundesbeschluss über die Zusatzfinanzierung der AHV durch eine Erhöhung der Mehrwertsteuer),
  Fundstelle: S. 1, Art. 130 Abs. 3quinquies und 3sexies BV (Vorlage der Abstimmung).
- `edi_abstimmung_2026_11_29` (EDI, Volk und Stände lehnen AHV-Zusatzfinanzierung ab), Fundstelle: erster Absatz.

**Verworfene Alternativen:**

- Rechtsstand von heute statt jenem der Finanzperspektiven: Das Modell liesse sich nicht mehr mit den
  Finanzperspektiven vergleichen, die mit dem Recht vom Juli rechnen.
- Die Zusatzfinanzierung im Basisfall: Sie ist nicht in Kraft und wurde abgelehnt.

**Wirkung:** Ohne eigenen Lauf; der Rechtsstand bestimmt alle Werte des Basisfalls
([Kernzahlen der Läufe](kernzahlen.md)).

**Im Modell:** Kopf von `parameters/base.yaml` (Rechtsstand); Parameter `thirteenth_pension_twelfths` (13. Altersrente)
und `vat_ahv_standard_rate_points` (1,4 Prozentpunkte, ohne die abgelehnte Erhöhung); Funktion `vat_variant_check` in
`src/ahv_model/finance_comparison.py` (Prüfung an der Variante des BSV).

**Regler:** nein für den Rechtsstand; einzelne Parameter des Rechts haben Regler für eigene Läufe.

**Geprüft:** `tests/test_base_parameters.py`, Test `test_parameter_equals_the_exogenous_assumptions_of_the_bsv`;
`tests/test_finance.py`, Tests `test_vat_points_for_the_ahv_by_law` und
`test_vat_variant_full_years_within_rounding_first_year_three_quarters`.

**Festgelegt von:** der KI (Claude). Der Rechtsstand selbst ist jener der Finanzperspektiven des BSV vom 2.7.2026.

<a id="l-1-3"></a>

## L-1.3 Beschlüsse nach dem Stichtag des Rechts

**Frage:** Was geschieht mit Beschlüssen, die nach dem 2.7.2026 gefasst werden?

**Entscheid:** Bestätigt ein späterer Beschluss die Annahme des Bundesamts für Sozialversicherungen (BSV), steht er mit
Gesetzesquelle in der Basis, und weicht er ab, kommt er bis zu neuen Finanzperspektiven des BSV in einen markierten
Parametersatz «Recht heute».

**Begründung:** Der Basisfall bleibt beim Rechtsstand des BSV
([Entscheid L-1.2 (Geltende Ordnung als Rechtsstand)](L-1-szenarien-und-rechtsstand.md#l-1-2)), damit der Vergleich
mit den Finanzperspektiven aussagekräftig bleibt. Ein späterer Beschluss, der nur bestätigt, was das BSV schon annahm,
ändert daran nichts und bekommt in der Basis seine Gesetzesquelle. Ein abweichender Beschluss gehört nicht still in
die Basis, sonst mässe der Vergleich mit dem BSV einen Unterschied im Recht. Er soll aber sichtbar sein; darum kommt er
in einen eigenen, markierten Satz. Publiziert das BSV neue Finanzperspektiven, rückt die Basis auf deren Rechtsstand
nach.

Stand Dezember 2026 gibt es drei Fälle:

- Die Minimalrente von 1’280 Franken ab 2027 (Verordnung vom 2.10.2026) entspricht der Annahme des BSV und steht mit
  der Verordnung als Quelle in der Basis.
- Das Parlament hat am 2.10.2026 den Sondersatz der Mehrwertsteuer für Beherbergung bis Ende 2031 verlängert; das BSV
  rechnete mit dem Auslaufen Ende 2027. Der Bund schätzt die Mindereinnahmen auf rund 300 Mio. Franken im Jahr (für 2028, 3,8 statt 8,1
  Prozent). Der AHV fehlen davon 0,8 von 4,3 Punkten (1,4 Punkte im Normalsatz, 0,6 im Sondersatz), also rund 56 Mio. Franken im Jahr. Eine
  amtliche Zahl für die AHV gibt es nicht. Die Referendumsfrist läuft bis 21.1.2027, darum ist ein Satz «Recht heute» noch nicht angelegt.
- Volk und Stände haben am 29.11.2026 die Zusatzfinanzierung abgelehnt. Das bestätigt die geltende Ordnung, wie das BSV
  sie rechnet; die Basis ändert sich nicht.

**Quellen:**

- `rentenanpassung_2027` (Verordnung über Anpassungen an die Lohn- und Preisentwicklung ab 2027), Fundstelle: Art. 3
  (1’280 Franken ab 1.1.2027, beschlossen am 2.10.2026).
- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen 2026), Fundstelle: S. 1, Block «Alle Szenarien», Zeile
  «Minimalrente in CHF, laufende Preise», Spalte 2027 (1’280).
- `bbl_2026_2723` (Änderung des MWSTG, Sondersatz für Beherbergungsleistungen), Fundstelle: S. 1, Art. 25 Abs. 4
  zweiter Satz (bis 31. Dezember 2031). `bbl_2026_1140` (Botschaft dazu), Fundstelle: S. 13 (rund 300 Mio. Franken im Jahr).
- `mwst_anhebung_ahv_1999` und `mwst_anhebung_ahv_2020` (Mehrwertsteuersätze für die AHV) sowie `bv_2024`, Art. 130 Abs. 3ter: Punkte der AHV je Satz.
- `bsv_fp_2026_lesehilfe` (BSV, Lesehilfe), Fundstelle: S. 3–5, Kommentar 6 (Auslaufen des Sondersatzes Ende 2027).
- `edi_abstimmung_2026_11_29` (EDI, Mitteilung vom 29.11.2026), Fundstelle: erster Absatz.

**Verworfene Alternativen:**

- Jeden neuen Beschluss in die Basis übernehmen: Der Vergleich mit dem BSV mässe dann Unterschiede im Recht.
- Spätere Beschlüsse übergehen: Die Ergebnisse veralteten, ohne dass es jemand sieht.
- Den Satz «Recht heute» für die Beherbergung schon jetzt anlegen: Die Referendumsfrist läuft noch.

**Wirkung:** Keine auf den Basisfall: Die Minimalrente 2027 ist jene des BSV, die übrigen Fälle ändern die Basis
nicht. Die Verlängerung für Beherbergung ist nicht gebaut. Eigene Rechnung: 56 Mio. Franken weniger im Jahr von 2028 bis 2031 senken den Fonds 2040 und
2070 um rund 0,4 Punkte einer Jahresausgabe.

**Im Modell:** Parameter `minimum_pension` (Zeitpfad mit dem Wert 2027 und der Verordnung als Quelle); in
`data/sources.yaml` die Belege zu Ereignissen von 2026, auf denen kein Parameter beruht; ein Satz «Recht heute» käme
nach `parameters/scenarios/`.

**Regler:** nein für die Regel; `minimum_pension` hat einen Regler (1’100 bis 2’000 Franken im Monat).

**Geprüft:** `tests/test_benefits_formulas.py`, Test `test_minimum_pension_follows_the_bsv_assumptions_to_1490_francs_in_2040`;
`uv run ahv check` prüft, dass jeder Wert der Basis eine amtliche Quelle hat.

**Festgelegt von:** der KI (Claude).

<a id="l-1-4"></a>

## L-1.4 Geltende Ordnung ohne Reformen

**Frage:** Enthalten die Ergebnisse Reformen oder Reaktionen der Politik?

**Entscheid:** Nein, die Ergebnisse zeigen die geltende Ordnung ohne Reformen und ohne Reaktion der Politik, und
Reformen kommen als eigene, schaltbare Reformmodule über eine feste Schnittstelle dazu.

1. Wo Ergebnisse bis 2130 stehen, steht der Satz: «Das Ergebnis zeigt die geltende Ordnung ohne Reformen. Ein Fonds,
   der stark wächst oder tief ins Minus fällt, wäre politisch kaum stabil; die Politik würde vorher handeln.»
2. Wann ein Reformpaket ins Repo kommt, regelt
   [Entscheid G-1.4 (Vertrauliches und Personendaten)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-4); ein
   Paket ausserhalb des Repos dockt an derselben Schnittstelle an.
3. Was das Gesetz festlegt, etwa das Gewicht der Löhne im Rentenindex, ist ein Hebel für Reformen, keine Annahme.

**Begründung:** Eine Projektion der geltenden Ordnung ist der Massstab, an dem sich jede Reform messen lässt; so rechnen
auch die Finanzperspektiven des BSV. Reaktionen der Politik lassen sich nicht vorhersagen. Baute das Modell sie ein,
verschwände genau die Lücke, die es zeigen soll. Die Ergebnisse bis 2130 zeigen darum Fonds, die das Gesetz nicht
zulässt: Der Fonds darf in der Regel nicht unter eine Jahresausgabe sinken (Art. 107 Abs. 3 AHVG). Ein negativer Fonds
zeigt nur, wie gross die Lücke wäre ([Entscheid D-2.5 (Negativer Fonds)](D-2-fonds-und-anlageergebnis.md#d-2-5)); der
feste Satz sagt das an jeder Stelle.

Reformmodule sind je ein- und ausschaltbar, haben eigene Parameter, Doku und Tests und wirken nur über Parameter und
Zwischengrössen auf die Module A bis D, nie über deren Formeln (Kapitel «E Reformmodule», @eq-reform). So bleibt die
geltende Ordnung unverändert prüfbar. Diese Fragen sind Reformen und stehen nicht im Basisfall:

- ein anderes Gewicht der Löhne im Rentenindex (Art. 33ter Abs. 2 AHVG;
  [Entscheid C-4.2 (Rentenindex)](C-4-rentenanpassung.md#c-4-2));
- Beiträge von Jüngeren als 18 Jahren
  ([Entscheid B-2.3 (Erstes beitragspflichtiges Alter)](B-2-erwerbstaetige.md#b-2-3));
- Reformen, die nach Einkommen unterscheiden
  ([Entscheid B-4.4 (Ohne Einkommensverteilung)](B-4-beitraege.md#b-4-4));
- die Wirkung der Mehrwertsteuer auf das Budget der Haushalte;
- Rückwirkungen einer Massnahme auf Bruttoinlandprodukt, Lohnsumme oder Wanderung, als eigene spätere Stufe.

*Wie gross die Rückwirkungen sind.* Das BSV hat sie 2026 für drei Massnahmen schätzen lassen (BAK Economics, Forschungsbericht 08/26). Höhere
Lohnbeiträge senken dort die Reallöhne und die Zahl der Stellen etwas. Eine höhere Mehrwertsteuer hebt vor allem die Preise. Setzt man diese Zahlen in das
Modell ein, passen sich auch die Renten an. Die Wirkung des Hebels auf den Fonds ändert sich dann um so viel:

| Hebel ab 2030 | Fonds 2040 | Fonds 2070 |
|---|---:|---:|
| Lohnbeiträge 1 Punkt höher | −3,2 Prozent | −2,7 Prozent |
| Mehrwertsteuer 1 Punkt höher | 0,0 Prozent | −0,3 Prozent |
| Referenzalter 1 Jahr höher | −1,2 Prozent | −0,4 Prozent |

Das rechnet `scripts/rueckwirkung.py`, ohne die Minimalrente auf 5 Franken zu runden, weil ein einziger Schritt so viel ausmacht wie die ganze
Rückwirkung. Dass bei einem höheren Referenzalter mehr Menschen arbeiten, rechnet das Modell schon selbst. Die Beiträge wachsen dadurch 2040 um 0,9 Prozent,
so stark wie die Lohnsumme in der Studie.

Die Rechnung hat drei Grenzen. Die Studie nimmt 0,75 Punkte höhere Lohnbeiträge an, hier sind sie linear auf einen Punkt umgerechnet. Sie endet 2040, hier
gilt die Abweichung von 2040 auch danach. Und sie ist selbst ein Modell: Die meisten Arbeiten über frühere Reformen finden keine gesicherte Wirkung
höherer Lohnbeiträge auf die Beschäftigung (Demografik, Forschungsbericht 07/26, S. v). Weil die Rückwirkungen klein und unsicher sind, rechnet das Modell
ohne sie.

Ein offener Punkt für die Reformmodule betrifft die Hinterlassenen im Ausland: Ihr Treiber folgt der Zahl der
Altersrenten im Ausland des anderen Geschlechts und damit dem Referenzalter der verstorbenen Person
([Entscheid C-2.4 (Hinterlassenenrenten im Ausland)](C-2-hinterlassenen-und-kinderrenten.md#c-2-4)). Im Basisfall
wirkt das nicht; mit Reglern auf dem Referenzalter schon (siehe Wirkung). Ein Treiber über die Bevölkerung ab der Grenze
der hinterbliebenen Person ist noch nicht gebaut.

**Quellen:**

- `ahvg_2026` (AHVG, Stand 1.1.2026), Fundstelle: Art. 107 Abs. 3 (Fonds in der Regel nicht unter einer
  Jahresausgabe); Art. 33ter Abs. 2, S. 26 (Mischindex mit gesetzlichem Gewicht der Löhne).
- `bsv_fp_2026_geltende_ordnung` (BSV, Finanzperspektiven gemäss geltender Ordnung), Fundstelle: Blatt
  «Referenzszenario» (Projektion der geltenden Ordnung als Massstab).
- `bak_2026_finanzierungsoptionen` (BAK Economics für das BSV, Auswirkungen von Massnahmen zur Stabilisierung der AHV), Fundstelle: Tab. 2-4, S. 10;
  Tab. 3-3, S. 23; Tab. 5-3, S. 38 (Reallohn, Vollzeitstellen und Preisniveau 2030 bis 2040).
- `demografik_2026_literaturstudie` (Demografik für das BSV, Literaturstudie zu denselben Massnahmen), Fundstelle: S. v.

**Verworfene Alternativen:**

- Reaktionen der Politik einbauen, etwa eine Erhöhung der Mehrwertsteuer, sobald der Fonds sinkt: nicht Gesetz, nicht
  vorhersagbar, und die Lücke verschwände aus den Ergebnissen.
- Die Projektion bei 2040 enden lassen: verbirgt die langfristige Lücke, die die Finanzierung der AHV bestimmt.
- Die geschätzten Rückwirkungen fest einbauen: Sie enden 2040, gelten nur für drei Massnahmen in einer Grösse und sind unsicher.
- Hebel des Gesetzes als Annahmen in der Sensitivität: Das Gewicht der Löhne im Rentenindex ist Gesetz; eine Änderung
  ist eine Reform.

**Wirkung:** Im Basisfall fällt der Fonds 2070 auf −111,8 und 2100 auf −213,8 Prozent einer Jahresausgabe und steigt
bis 2130 auf −98,7 Prozent ([Kernzahlen der Läufe](kernzahlen.md)); das zeigt
die Grösse der Lücke, keine Prognose der Politik. Mit dem Referenzalter der Männer 67 ab 2030 sänken die Witwenrenten
2032 um 133 Mio. Franken (−6,1 Prozent) und 2040 um 138 Mio. Franken (−5,5 Prozent), allein über den Teil im Ausland
(Kapitel «Unklarheiten und Streitpunkte», Abschnitt «Treiber der Hinterlassenen-, Kinder- und Zusatzrenten», erzeugt
von `uv run ahv build-docs`).

**Im Modell:** Ordner `src/ahv_model/reforms/` (Modul E mit zwei angelegten Töpfen, im Basisfall aus:
[D-5](D-5-kapital-pro-geburt.md) und [D-6](D-6-ergaenzungsleistungen-und-solidaritaetsfonds.md)); Gleichung @eq-reform im Kapitel
«E Reformmodule»; der erste Satz steht im Textkatalog `src/ahv_model/texts/de.yaml` (Schlüssel `cases_note` und
`cases_note_life_expectancy`), beide Sätze stehen in den Kapiteln «Unsicherheit» und «Unklarheiten und Streitpunkte».

**Regler:** nein für die Regel. Die Regler auf Parametern des Rechts, etwa `reference_age_men`, haben ein Startjahr und einen Übergang
([Entscheid Q-2.13 (Reformen mit Startjahr und Übergang)](Q-2-parameter.md#q-2-13)) und rechnen Reformen als Was-wäre-wenn-Läufe.

**Geprüft:** Kein eigener Test für den Satz; er steht im Textkatalog, dessen Schlüssel `tests/test_texts.py` prüft. Die
Zahlen zu den Hinterlassenen im Ausland prüft `tests/test_benefits_docs.py`, Test `test_variables_have_every_key_as_text`
(Variablen `widows_men_67_2032` und `widows_men_67_2040`), jene zu den Rückwirkungen `tests/test_lever_feedback.py`.

**Festgelegt von:** der KI (Claude).

<a id="l-1-5"></a>

## L-1.5 Annahmen nach den amtlichen Horizonten

**Frage:** Was gilt grundsätzlich nach dem letzten Jahr, für das eine amtliche Quelle einen Wert nennt?

**Entscheid:** Nach dem letzten amtlichen Jahr bleiben Geburtenziffer, Wanderung, Erwerbsquoten, Grenzgänger,
Reallohn, Strukturfaktor, Teuerung und reale Rendite auf ihrem letzten amtlichen Wert, als eigene Annahme ausgewiesen.

1. Die Horizonte sind 2040 für die Annahmen des BSV und 2055 für jene des BFS
   ([Entscheid Q-2.7 (Horizonte der amtlichen Quellen)](Q-2-parameter.md#q-2-7)).
2. Jede Fortsetzung ist ein eigener Parameter der Art «Annahme» mit Regler, bei den Erwerbsquoten eine Tabelle mit
   `after_horizon`, je mit Entscheid
   ([Entscheid Q-2.6 (Amtlicher Horizont und Fortsetzung)](Q-2-parameter.md#q-2-6)); Ergebnisse kennzeichnen die
   Jahre danach als eigene Fortschreibung.
3. Die Sensitivität variiert die Fortsetzungen von Geburtenziffer, Einwanderungen, Reallohn, Strukturfaktor, Teuerung
   und realer Rendite; Erwerbsquoten, Auswanderungen und Grenzgänger nach 2055 haben keine Bandbreite.
4. Ausnahme ist die Sterblichkeit: Sie sinkt nach 2075 mit festen Raten
   ([Entscheid A-3.6 (Sterblichkeit nach 2075: feste Rückgangsraten)](A-3-nach-dem-amtlichen-horizont.md#a-3-6)); auch
   ihr Rückgang hat eine Bandbreite.
5. Eigene Regeln gelten für Mehrwertsteuer und übrige Einnahmen nach 2040
   ([Entscheid D-1.5 (Mehrwertsteuer nach 2040)](D-1-einnahmen.md#d-1-5),
   [Entscheid D-1.6 (Übrige Einnahmen)](D-1-einnahmen.md#d-1-6)).

**Begründung:** Nach dem Horizont erläutert kein Amt mehr, womit es rechnet. Jeder Wert ist darum eine eigene Annahme. Für die Sterblichkeit gibt es ältere
Tafeln des BFS von 2023, die bis 2150 reichen. Das Modell folgt ihnen nicht, weil das Szenario von 2025 neuer ist, und zeigt den Unterschied als
Vergleichslauf ([Entscheid L-2.4 (Vergleichsläufe zur Lebenserwartung)](L-2-alternative-parametersaetze.md#l-2-4)). Den letzten
amtlichen Wert zu halten, ist die einfachste und durchsichtigste: Sie fügt keinen eigenen Trend hinzu, den niemand
begründet, und lässt sich für Aussenstehende in einem Satz prüfen. Die Annahmen des BSV sind schon vor 2040 konstant
(Reallohn 0,6 und Teuerung 1,0 Prozent), die Würfel (Datentabellen) des BFS halten Geburten und Wanderung 2056 bis
2075 fest, und so
halten es auch andere Stellen: Die Langfristperspektiven der EFV setzen Arbeitsproduktivität, Realzins und Teuerung
langfristig fest, die Trustees der USA und der kanadische Chefaktuar halten ihre Endwerte nach dem Endjahr. Die
Einzelheiten stehen in den Entscheiden je Grösse
([Entscheid A-3.1 (Geburten, Wanderung und Geschlechterverhältnis nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-1),
[Entscheid B-1.3 (Teuerung und Reallohn nach 2040)](B-1-loehne.md#b-1-3),
[Entscheid B-1.4 (Strukturfaktor nach 2040)](B-1-loehne.md#b-1-4),
[Entscheid B-2.1 (Erwerbsquoten aus den Szenarien des BFS)](B-2-erwerbstaetige.md#b-2-1),
[Entscheid B-3.1 (Grenzgängerinnen und Grenzgänger)](B-3-grenzgaenger-und-kurzaufenthalter.md#b-3-1),
[Entscheid D-2.4 (Reale Rendite nach 2040)](D-2-fonds-und-anlageergebnis.md#d-2-4)).

Die Sterblichkeit ist die Ausnahme. Sie fest zu halten, hiesse, dass die Lebenserwartung ab 2056 nicht mehr steigt;
das nimmt keine der Stellen an, die ihre Sozialversicherung langfristig rechnen. Weil die Annahmen nach dem Horizont
das Ergebnis über Jahrzehnte prägen, variiert die Sensitivität die Fortsetzungen der Wirtschaft, der Geburten, der
Einwanderungen und der Sterblichkeit einzeln
([Entscheid L-3.1 (Bandbreiten der Sensitivität)](L-3-sensitivitaet-und-unsicherheit.md#l-3-1)). Die Erwerbsquoten
nach 2055 sind eine Tabelle nach Alter ohne Regler
([Entscheid B-2.1 (Erwerbsquoten aus den Szenarien des BFS)](B-2-erwerbstaetige.md#b-2-1)); andere Quoten verlangen
einen eigenen Parametersatz. Auswanderungen und Grenzgänger nach 2055 lassen sich am Regler ändern.

**Quellen:**

- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen 2026), Fundstelle: S. 1, Spalten 2026 bis 2040 (Endwerte
  2040).
- `efv_langfristperspektiven_2024` (EFV, Langfristperspektiven 2024), Fundstelle: S. 21, Tabelle 2 (langfristige
  Annahmen des Basisszenarios).
- `ssa_trustees_2026` (Social Security Administration, Trustees Report 2026), Fundstelle: Abschnitt V (Einleitung) und
  V.A.1 «Fertility».
- `cpp_actuarial_report_32` (Office of the Chief Actuary Kanada), Fundstelle: S. 19, Tabelle 1.

**Verworfene Alternativen:**

- Trends der letzten amtlichen Jahre fortschreiben: eigene Prognosen ohne Quelle; ein Trend aus zehn Jahren über 90
  Jahre fortgeschrieben, prägt das Ergebnis mehr als jede Quelle.
- Die langfristigen Werte von UNO, Eurostat oder EU als Basis: Sie sind Vergleichswerte ohne amtlichen Herausgeber
  ([Entscheid Q-1.8 (Vergleichszahlen aus dem Ausland und der Forschung)](Q-1-quellen.md#q-1-8)).
- Die Projektion am Horizont enden lassen: Die Frage, die das Modell beantworten soll, reicht bis 2130.

**Wirkung:** 2040 wirken die Annahmen nach dem Horizont nicht. Auf den Fonds 2130 wirken ihre Bandbreiten in
Prozentpunkten einer Jahresausgabe: Strukturfaktor −1’627,8 und +1’265,7, Reallohn −1’133,2 und +804,2, Rückgang der
Sterblichkeit +486,3 und −382,4, Einwanderungen −403,0 und +353,6, Geburtenziffer −278,7 und +225,6, Teuerung −173,3
und +176,1, Schuldzins +138,5 und −297,6, reale Rendite −0,2 und +0,2 (Kapitel «Unsicherheit», Tabelle der Sensitivität, erzeugt von
`uv run ahv build-docs`).

**Im Modell:** Parameter `total_fertility_rate_after_2055`, `immigration_after_2055`, `emigration_after_2055`,
`sex_ratio_at_birth_after_2055`, `cross_border_commuters_men_after_2055`, `cross_border_commuters_women_after_2055`,
`inflation_after_2040`, `real_wage_growth_after_2040`, `structural_factor_men_after_2040`,
`structural_factor_women_after_2040`, `fund_real_return_after_2040`; Tabellen mit `after_horizon`; Funktion `resolve` in
`src/ahv_model/parameters.py`, `last_official_year` in `src/ahv_model/demography/inputs.py` und
`src/ahv_model/labour/__init__.py`.

**Regler:** ja, jeder Parameter der Fortsetzung hat seinen Regler (Bereiche in den Entscheiden je Grösse); die
Tabellen der Erwerbsquoten nach 2055 haben keinen.

**Geprüft:** `tests/test_horizon.py`, Tests `test_resolve_takes_official_values_to_the_horizon_and_the_continuation_after_it`
und `test_deviation_of_an_official_path_alone_is_rejected`; `tests/test_longterm.py`, Test
`test_ranges_after_the_horizon_have_no_effect_in_2040`; `tests/test_demography_model.py`, Test
`test_results_name_the_last_official_year`; `tests/test_labour_model.py`, Test `test_module_b_is_official_until_2040`.

**Festgelegt von:** der KI (Claude).

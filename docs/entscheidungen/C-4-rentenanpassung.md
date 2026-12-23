# C-4 Rentenanpassung

Teil von [C Leistungen](README.md#c-leistungen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Wie die Minimalrente und mit ihr alle Renten an Löhne und Preise
angepasst werden: Zeitpunkt und Auslöser, Aufbau des Mischindexes, der feste Stand, ab dem er
misst, seine Verzögerung und die Rundung. Bis 2027 gelten die Beträge der Verordnungen, danach rechnet das Modell
die Anpassung selbst.

<a id="c-4-1"></a>

## C-4.1 Zeitpunkt und Auslöser der Anpassung

**Frage:** Wann passt das Modell die Renten an Löhne und Preise an?

**Entscheid:** Bis 2027 gelten die Beträge der Verordnungen, danach passt das Modell auf den 1. Januar an, wenn die
letzte Erhöhung mindestens zwei Jahre zurückliegt oder die Teuerung des Vorjahres über 4 Prozent lag.

1. Das letzte Jahr mit einer Verordnung ist das letzte Jahr, in dem der amtliche Rentenindex sich ändert; kommt eine
   neue Verordnung dazu, verschiebt es sich von selbst.
2. «Ende Juni innert Jahresfrist» wird zur Jahresteuerung des Vorjahres, weil das Modell in Jahren rechnet.
3. Die Minimalrente 2027 von 1’280 Franken ist nach dem Stichtag des Rechts beschlossen, entspricht aber der Annahme
   des BSV und steht darum im Basisfall.

**Begründung:** Das Gesetz: Der Bundesrat passt die ordentlichen Renten in der Regel alle zwei Jahre auf Beginn des
Kalenderjahres an (Art. 33ter Abs. 1 AHVG), früher, wenn der Landesindex der Konsumentenpreise innerhalb eines Jahres
um mehr als 4 Prozent gestiegen ist (Abs. 4). Die Verordnung nennt, wann die Kommission Antrag stellt: wenn der
Landesindex Ende Juni innert Jahresfrist um mehr als 4 Prozent gestiegen ist oder die Renten auf den vorangehenden
1. Januar nicht erhöht wurden (Art. 51ter Abs. 1 AHVV). Das Modell bildet beides ab. Es kennt nur Jahreswerte; die
Teuerung bis Ende Juni wird darum zur Teuerung des ganzen Vorjahres.

Für die Jahre mit einer Verordnung gilt deren Betrag, weil er feststeht. Die Verordnung über die Anpassungen ab 2027
setzt die Minimalrente auf 1’280 Franken. Der Bundesrat hat sie am 2.10.2026 beschlossen, nach dem Stichtag des
Rechts vom 2.7.2026; das BSV hatte in seinen Finanzperspektiven schon mit 1’280 Franken gerechnet. Ein Beschluss, der
die Annahme des BSV bestätigt, steht im Basisfall
([Entscheid L-1.3 (Beschlüsse nach dem Stichtag des Rechts)](L-1-szenarien-und-rechtsstand.md#l-1-3)). Danach rechnet
das Modell die Anpassung selbst; der Zyklus von zwei Jahren beginnt mit der letzten Erhöhung der Verordnungen.

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 33ter Abs. 1 und 4, S. 26.
- `ahvv_2026` (Fedlex, AHVV), Fundstelle: Art. 51ter Abs. 1 (Antrag der Kommission).
- `rentenanpassung_2015`, `rentenanpassung_2019`, `rentenanpassung_2020`, `rentenanpassung_2021`,
  `rentenanpassung_2023`, `rentenanpassung_2025`, `rentenanpassung_2027` (Fedlex, Verordnungen über die Anpassungen an
  die Lohn- und Preisentwicklung), Fundstelle: je Art. 3 (Minimalrente) und Art. 4 (Rentenindex).
- `bsv_svs_2026_ahv_renten_entwicklung` (BSV, AHV 5.1), Fundstelle: Blatt «AHV_AVS_5.1», Zellen BN4 bis BQ4
  (Minimalrente 2011 bis 2014).
- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen der Finanzperspektiven 2026), Fundstelle: S. 1, Block «Alle
  Szenarien», Zeile «Minimalrente in CHF, laufende Preise», Spalte «2027» (1’280).

**Verworfene Alternativen:**

- Anpassung jedes Jahr: widerspricht der Regel des Gesetzes.
- Rechnung in Halbjahren oder Monaten, um «Ende Juni» genau abzubilden: Das Modell rechnet in Jahren; die
  Jahresteuerung des Vorjahres ist die nächste Grösse.
- Minimalrente 2027 aus der eigenen Regel statt aus der Verordnung: Der Betrag steht fest.

**Wirkung:** Mit dieser Regel und den Annahmen des BSV zu Teuerung und Löhnen trifft das Modell dessen Minimalrenten:
2026 1’260, 2027 und 2028 1’280, 2029 1’305 und 2040 1’490 Franken. Für 2030 bis 2039 sind es im Mittel 1’396,5 gegen 1’396
Franken (Methodenbericht, Kapitel «Leistungen», Tabelle der Minimalrenten; gerechnet von `uv run ahv build-docs`).

**Im Modell:** Parameter `minimum_pension` (Beträge 2011 bis 2027), `pension_index` (Indexstände 2015 bis 2027),
`pension_adjustment_interval_years`, `pension_adjustment_inflation_threshold`; Teuerung aus dem Erwerb. Gleichung
`@eq-minimalrente` im Kapitel «Leistungen». Code: `src/ahv_model/benefits/pension_adjustment.py`, Funktionen
`minimum_pension`, `last_change` und `minimum_pension_path`.

**Regler:** ja, als Reformhebel: `pension_adjustment_interval_years` (1 bis 5 Jahre; Gesetz 2),
`pension_adjustment_inflation_threshold` (0 bis 10 Prozent; Gesetz 4), `minimum_pension` (1’100 bis 2’000 Franken).

**Geprüft:** `tests/test_benefits_formulas.py`
(`test_minimum_pension_is_adjusted_early_when_inflation_exceeds_the_threshold`,
`test_minimum_pension_inflation_of_exactly_the_threshold_does_not_trigger_early_adjustment`,
`test_minimum_pension_takes_the_last_increase_of_the_ordinances_as_start_of_the_cycle`,
`test_minimum_pension_keeps_the_amounts_of_the_ordinances_up_to_the_last_legal_year`); `tests/test_benefits_model.py`
(`test_minimum_pension_is_that_of_the_bsv`, `test_minimum_pension_is_adjusted_every_second_year_and_never_falls`,
`test_inflation_above_four_percent_brings_the_adjustment_forward`); `tests/test_benefits_docs.py`
(`test_minimum_pension_table_lists_the_years_and_the_period_of_the_bsv`).

**Festgelegt von:** der KI (Claude). Die Regel der Anpassung steht in Gesetz und Verordnung.

<a id="c-4-2"></a>

## C-4.2 Rentenindex

**Frage:** Wie ist der Rentenindex aufgebaut, mit dem das Modell die Renten nach der letzten Verordnung anpasst?

**Entscheid:** Der Rentenindex ist das Mittel aus einem Lohn- und einem Preisteilstand mit dem gesetzlichen Gewicht
von je einem Halb. Beide Teilstände messen den Lohn- und den Preisindex an den festen Ständen des Rechts für 100 Punkte.

1. $M(t) = 100\,\bigl(w\, I_L(t - \ell) / \tilde I_L + (1 - w)\, I_p(t - \ell) / \tilde I_p\bigr)$ mit $w = 1/2$.
2. Bis zur letzten Verordnung gilt deren Index. Die Verordnung über die Anpassungen ab 2027 nennt 261,0 Punkte für die Löhne
   und 204,4 für die Preise, im Mittel 232,7 Punkte.
3. Der Bezug $\tilde I$, der Stand bei 100 Punkten, folgt
   [Entscheid C-4.3 (Stand des Mischindexes seit der letzten Verordnung)](C-4-rentenanpassung.md#c-4-3), die
   Verzögerung $\ell$
   [Entscheid C-4.4 (Verzögerung des Rentenindexes)](C-4-rentenanpassung.md#c-4-4).
4. Das Gewicht der Löhne ist Gesetz. Eine Änderung ist eine Reform, keine Bandbreite der Sensitivität.

**Begründung:** Das Gesetz definiert den Rentenindex als «das arithmetische Mittel» des Lohnindexes des BFS und des
Landesindexes der Konsumentenpreise (Art. 33ter Abs. 2 AHVG). Die Verordnung nennt die Stände der beiden Indizes, die 100 Punkten
entsprechen: 1’004 Punkte beim Lohnindex und 104,1 Punkte beim Landesindex (Art. 51ter Abs. 1bis AHVV). Das Modell teilt
den Nominallohnindex und den Preisindex des Erwerbs durch diese Stände und nimmt das Mittel. Die Minimalrente des Jahres $t$ ist
dann 5,50 Franken mal $M(t)$, gerundet auf 5 Franken. So rechnet auch der Bundesrat, und so ergeben 232,7 Punkte die 1’280 Franken
der Verordnung ab 2027.

Das Gewicht ist keine Annahme: Das Gesetz legt es fest, und der Bundesrat kann nur eine Änderung beantragen, je nach
finanzieller Lage (Art. 33ter Abs. 3 AHVG). Eine Bandbreite auf dem Gewicht nach 2040 zeigte vor allem einen Sprung im
ersten Jahr, weil die beiden Teilstände verschieden weit vom Stand der Verordnung entfernt sind. Eine sinnvolle
Variante bräuchte einen verketteten Index, also eine neue Formel. Darum gehört das Gewicht zu den Reformmodulen
([Entscheid L-1.4 (Geltende Ordnung ohne Reformen)](L-1-szenarien-und-rechtsstand.md#l-1-4)). Im Kapitel steht der
Satz: «Das Gewicht der Löhne im Rentenindex ist Gesetz; eine Änderung wäre eine Reform und wird mit den
Reformmodulen gerechnet.»

**Nachführung nach der Rückmeldung eines Fachmanns (Reformhebel Mischindex).** Ein Fachmann stellte «Löhne 25 %» ein und sah zwischen 2027
und 2028 einen Sprung im Rentenindex (232,7 auf 220,4 Punkte statt 235,2): Der Regler wirkte schon auf den Stand der
Verordnung 2027, und die beiden Teilstände sind verschieden weit von den Indexständen entfernt, auf die sich die
Verordnung stützt. Im Basisfall gibt es keinen Knick (Anpassung alle zwei Jahre: die Minimalrente steigt 2027, 2029,
2031 und bleibt in den Jahren dazwischen). Die Regel jetzt:

1. Bis 2027 (letzte Verordnung) gilt das Gewicht des Gesetzes; eine Änderung wirkt frühestens ab 2028.
2. Das Gewicht ist ein Reformhebel mit Startjahr und Übergang ([Entscheid Q-2.13 (Reformen mit Startjahr und Übergang)](Q-2-parameter.md#q-2-13)).
3. Im Jahr, in dem sich das Gewicht ändert, setzt der Index vom Stand des Vorjahres fort, mit dem Wachstum der Formel
   unter dem neuen Gewicht (ein Faktor, der die Formel von da an skaliert; `@eq-mischindex-wechsel`). Ein gleichbleibendes
   Gewicht, das Gesetz, lässt den Faktor bei 1: Der Basisfall ist die Formel oben, Bit für Bit. Beginnt die Änderung im
   Jahr nach der letzten Verordnung, zählt als Stand des Vorjahres jener der Verordnung (261,0 und 204,4 Punkte): Der Index
   holt den Unterschied zu ihrem gerundeten Stand nach, wie [Entscheid C-4.3](#c-4-3) es verlangt. Bis Dezember 2026 fehlte
   das, und jede Änderung ab 2026 bis 2028 senkte die Renten zusätzlich um 0,19 Prozent, auch ein höheres Gewicht der Löhne.
4. Die Karte der Webseite zeigt Löhne und Preise gekoppelt; die Summe bleibt 100 %.

Der Index folgt dem Gesetz (Mittel der Indexstände), solange das Gewicht gleich bleibt, und er springt bei einer Reform
nicht. Die verworfene Alternative «verketteter Index im Basisfall» bleibt verworfen.

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 33ter Abs. 2 und 3, S. 26 (arithmetisches Mittel; Antrag auf Änderung
  des Verhältnisses).
- `rentenanpassung_2027` (Fedlex, Verordnung über Anpassungen ab 2027), Fundstelle: Art. 3 Abs. 1 (1’280 Franken),
  Art. 4 Bst. a und b (204,4 und 261,0 Punkte, Rentenindex 232,7).
- `rentenanpassung_2025` (Fedlex, Verordnung über Anpassungen ab 2025), Fundstelle: Art. 4 Bst. a und b (203,7 und
  254,5 Punkte, Rentenindex 229,1).
- `ahvv_2026` (Fedlex, AHVV), Fundstelle: Art. 51ter Abs. 1bis Bst. a und b, S. 35 (Basis des Rentenindexes: 104,1
  Punkte Landesindex, 1’004 Punkte Nominallohnindex).

**Verworfene Alternativen:**

- Gewicht der Löhne als Bandbreite der Sensitivität nach 2040: zeigte vor allem den Sprung im ersten Jahr; eine
  sinnvolle Variante bräuchte einen verketteten Index.
- Verketteter Index (Gewicht auf dem Wachstum) im Basisfall: nicht die Definition des Gesetzes, die mit Indexständen
  rechnet.

**Wirkung:** in Worten und aus dem Lauf des Basisfalls: Der Index steigt mit dem Mittel aus Lohn- und Preisentwicklung,
also langsamer als die Löhne. Das ist ein eigener Treiber des Umlageergebnisses in der Zerlegung 2040 bis 2130
([Entscheid L-3.3 (Zerlegung des Umlageergebnisses)](L-3-sensitivitaet-und-unsicherheit.md#l-3-3)). 2028 steht der
Index bei 235,181 Punkten, die Minimalrente bleibt bei 1’280 Franken, weil 2028 keine Anpassung fällig ist
(Methodenbericht, Kapitel «Leistungen», Abschnitt «Rentenanpassung (Mischindex)»; gerechnet von
`uv run ahv build-docs`).

**Im Modell:** Parameter `pension_index_wage_weight`, `pension_index_base_wage_index` und `pension_index_base_price_index`; bis
zur letzten Verordnung `pension_index`, `pension_index_wage_component` und `pension_index_price_component`. Gleichung
`@eq-mischindex` im Kapitel «Leistungen». Code:
`src/ahv_model/benefits/pension_adjustment.py`, Funktionen `pension_index` und `minimum_pension_path`. Jahrestabelle,
Spalte `pension_index`.

**Regler:** `pension_index_wage_weight` hat einen Regler (0 bis 1; Gesetz 0,5) als Reformhebel; in der Sensitivität
steht er nicht. Die Teilstände sind Werte der Verordnung; ihre Regler (`pension_index_wage_component` 200 bis 300,
`pension_index_price_component` 150 bis 300 Punkte) erlauben in Szenariodateien den Stand einer anderen Verordnung. Die
Webseite bietet sie nicht an, weil die fünf Stände zusammengehören ([Entscheid Q-2.10 (Regler und Reglerbereiche)](Q-2-parameter.md#q-2-10), Punkt 7).

**Geprüft:** `tests/test_rueckmeldung_104.py` (`test_the_pension_index_does_not_jump_when_the_weight_changes`,
`test_a_change_acts_at_the_earliest_from_the_start_year`, `test_a_start_year_before_2028_acts_from_2028`,
`test_the_base_case_is_the_formula_of_the_law`, `test_no_stop_over_the_whole_range_of_the_mixed_index`),
`tests/test_benefits_formulas.py`
(`test_pension_index_is_the_weighted_mean_of_lagged_wage_and_price_components`,
`test_pension_index_in_the_year_of_the_ordinance_is_the_mean_of_its_components`,
`test_pension_index_with_the_assumptions_of_the_bsv_for_2027_to_2029`); `tests/test_benefits_model.py`
(`test_minimum_pension_is_that_of_the_bsv`).

**Festgelegt von:** der KI (Claude). Aufbau und Gewicht des Mischindexes stehen im Gesetz.

<a id="c-4-3"></a>

## C-4.3 Stand des Mischindexes seit der letzten Verordnung

**Frage:** Ab welchem Stand von Lohn- und Preisindex misst das Modell die Anpassungen nach der letzten Verordnung?

**Entscheid:** Ab den festen Ständen des Rechts, nicht ab der letzten Verordnung: 100 Punkte des Rentenindexes sind 1’004 Punkte
Lohnindex, 104,1 Punkte Landesindex und 550 Franken Minimalrente. Das gilt auch in der Prüfung an der Vergangenheit.

1. $\tilde I = I(t_0) \cdot I^{100} / I^{\text{obs}}(t_0)$ mit dem Stand $I^{100}$ bei 100 Punkten; Lohn- und Preisindex des Modells
   sind im Basisjahr 1.
2. Die Minimalrente ist 5,50 Franken mal Rentenindex in Punkten, gerundet nach
   [Entscheid C-4.5 (Rundung der Minimalrente)](C-4-rentenanpassung.md#c-4-5).
3. Beobachtet 2025: Nominallohnindex 2’602 Punkte (Juni 1939 = 100), Jahresmittel des Landesindexes 211,6 Punkte (September
   1977 = 100).

_Gilt ab Version 1.1._ Vorher mass das Modell ab den Ständen der letzten Verordnung, also 2’620 und 212,8 Punkten für 1’280 Franken.

**Begründung:** Der Anfang des Rentenindexes steht im Recht. Die 9. AHV-Revision setzte ihn und seine beiden Teile auf 100 Punkte und
die Minimalrente auf 550 Franken. Die Verordnung nennt die Stände der beiden Indizes dazu (Art. 51ter Abs. 1bis AHVV). Die
Erläuterungen zur Verordnung ab 2027 beschreiben denselben Weg: Die beiden Indizes werden in Punkte umgerechnet, 100 Punkte sind 550
Franken, und der Betrag wird auf 5 Franken gerundet. Alle Minimalrenten der Verordnungen seit 2015 passen dazu.

Die Stände in Art. 4 der Verordnung ab 2027 sind keine Schätzung. Der Bundesrat rechnete für 2026 wie das Modell mit 1,0 Prozent
Lohnwachstum und 0,6 Prozent Teuerung, also mit 2’628 und 212,9 Punkten. Das ergibt 233,13 Punkte und 1’282,24 Franken, gerundet
1’280. Die Verordnung nennt danach die Stände, die zu 1’280 Franken gehören, also 2’620 und 212,8 Punkte. Die Anpassung 2029 holt
diese Rundung nach, weil sie wieder ab dem festen Anfang misst. Wer ab dem gerundeten Betrag weiterrechnet, schleppt die Rundung für
immer mit.

Um die festen Stände in den Index des Modells zu übertragen, braucht es den beobachteten Stand des
Basisjahres auf derselben Basis: 1’004 / 2’602 beim Lohnindex und 104,1 / 211,6 beim Landesindex. Dieselbe Regel gilt,
wenn die letzte Verordnung vor dem Basisjahr liegt, also in der Prüfung an der Vergangenheit
([Entscheid V-3.5 (Minimalrente nach den bekannten Verordnungen)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-5));
die Urteile zu deren Schwellen fällt dort aber der Lauf nach dem vorab festgelegten Plan, der Lauf mit dieser Regel
steht daneben ([Entscheid V-3.12 (Urteile zu den Schwellen b1 bis b3)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12)).

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Schlussbestimmungen der Änderung vom 24. Juni 1977 (9. AHV-Revision), Bst. a Abs. 1
  und 2, S. 76 (100 Punkte, 550 Franken); Art. 33ter Abs. 2, S. 26.
- `ahvv_2026` (Fedlex, AHVV), Fundstelle: Art. 51ter Abs. 1bis Bst. a und b, S. 35 (104,1 und 1’004 Punkte).
- `edi_erlaeuterungen_rentenanpassung_2027` (EDI, Erläuterungen zur Verordnung ab 2027), Fundstelle: S. 3 zu Art. 4 (Rechenweg, Schätzung
  2’628 und 212,9 Punkte für 2026).
- `rentenanpassung_2027` (Fedlex, Verordnung über Anpassungen ab 2027), Fundstelle: Art. 4 Bst. a (Landesindex 212,8
  Punkte, September 1977 = 100) und Bst. b (Nominallohnindex 2’620 Punkte, Juni 1939 = 100).
- `bfs_lohnindex_t39` (BFS, Nominallöhne, Konsumentenpreise und Reallöhne, T 39), Fundstelle: Blatt «2010-2025»,
  Zelle B29 (Nominallohnindex 2025: 2’602).
- `bfs_lik_indexierungstabellen` (BFS, LIK auf allen Indexbasen), Fundstelle: Blatt «Index_y», Zelle E116
  (Jahresdurchschnitt 2025, September 1977 = 100: 211,6).

**Verworfene Alternativen:**

- Stände der letzten Verordnung als Bezug (bis Version 1.0): trägt die Rundung des letzten Betrags für immer mit. 2039 läge
  der Betrag ungerundet bei 1’492,67 statt 1’492,41 Franken, knapp über statt unter der Rundungsgrenze von 1’492,50.
- Eigener Lohn- und Preisindex des Modells im Jahr vor der Anpassung als Bezug: verliert die Rundung der Verordnung
  dauernd und entspricht nicht dem Recht.
- In der Prüfung an der Vergangenheit das gemessene Wachstum der Jahresmittel als Bezug: Fachlich richtig sind die festen
  Stände des Rechts.

**Wirkung:** Mit dieser Regel ergibt der Basisfall 2035 eine Minimalrente von 1’415 Franken (ungerundet 1’414,55) und
2039 und 2040 von 1’490 Franken (ungerundet 1’492,41), wie beim BSV (Methodenbericht, Kapitel «Leistungen», Abschnitt
«Rentenanpassung (Mischindex)»; [Kernzahlen der Läufe](kernzahlen.md), Basisfall). Mit den Ständen der Verordnung als Bezug
läge die Minimalrente in zehn Jahren bis 2130 eine Stufe von 5 Franken höher, zuerst 2039 und 2040. Die Ausgaben 2040 sind mit der neuen Regel um 289
Mio. Franken tiefer, der Fonds liegt 2040 um 0,6 und 2070 um 1,8 Prozentpunkte einer Jahresausgabe höher.

**Im Modell:** Parameter `minimum_pension_at_100_points`, `pension_index_base_wage_index`, `pension_index_base_price_index`,
`wage_index_level_start` und `price_index_level_start`. Die Stände der Verordnung (`pension_index_wage_level`,
`pension_index_price_level`) stehen nur noch als Beleg. Gleichung `@eq-mischindex` im Kapitel «Leistungen». Code:
`src/ahv_model/benefits/pension_adjustment.py`, Funktionen `index_reference` und `minimum_pension_path`.

**Regler:** Die Parameter haben Regler, weil sie amtliche Stände sind; sie sind keine Annahme. Die Webseite bietet
die drei festen Stände des Rechts nicht an, wohl aber den Lohn- und den Preisindex des Basisjahres.

**Geprüft:** `tests/test_benefits_formulas.py` (`test_pension_index_measures_from_the_fixed_levels_of_the_law`,
`test_the_way_of_the_ordinance_2027_by_hand`,
`test_before_the_base_year_the_components_of_the_ordinance_stand_in`,
`test_minimum_pension_follows_the_bsv_assumptions_to_1490_francs_in_2040`); `tests/test_pension_index_levels.py`
(`test_every_file_of_the_past_brings_the_levels_of_its_ordinance` und
`test_the_levels_belong_to_the_same_ordinance_as_the_components`: jede Datei der Prüfung an der Vergangenheit bringt
die Indexstände ihrer Verordnung mit; `test_the_base_case_measures_from_the_levels_of_the_ordinance_2027`: der
Basisfall misst ab den festen Ständen des Rechts, der Name des Tests stammt noch von der Regel bis Version 1.0).

**Festgelegt von:** der KI (Claude). Die festen Stände stehen in Gesetz und Verordnung.

<a id="c-4-4"></a>

## C-4.4 Verzögerung des Rentenindexes

**Frage:** Welche Stände von Lohn- und Preisindex gelten für die Anpassung eines Jahres?

**Entscheid:** Der Rentenindex auf den 1. Januar eines Jahres nimmt die Stände von Lohn- und Preisindex des Vorjahres,
also mit einem Jahr Verzögerung.

1. Die Verzögerung bleibt auch mit dem Bezug auf die festen Stände des Rechts
   ([Entscheid C-4.3 (Stand des Mischindexes seit der letzten Verordnung)](C-4-rentenanpassung.md#c-4-3)).

**Begründung:** Das Gesetz sagt nicht, welches Jahr zählt; die Verordnungen zeigen es. Der Lohnstand der Verordnung ab
2025 (2’555 Punkte) ist der Jahresindex 2024 des BFS, für die Verordnung ab 2027 schätzte der Bundesrat den Index 2026 (2’628
Punkte, 1,0 Prozent über dem Index 2025). Der Bundesrat setzt den Index im Herbst für den nächsten 1. Januar fest; bekannt
ist dann der Stand des laufenden Jahres, teils geschätzt. Im Modell heisst das: Die Anpassung auf den 1.1.2029 nimmt
die Stände von 2028. Mit dieser Verzögerung und der Rundung ergibt sich die Minimalrente des BSV für 2029 (1’305
Franken). Ohne Verzögerung stiegen die Renten früher, und das Modell verfehlte die Minimalrenten des BSV.

**Quellen:**

- `rentenanpassung_2025` (Fedlex, Verordnung über Anpassungen ab 2025), Fundstelle: Art. 4 Bst. b (Nominallohnindex 2’555
  Punkte).
- `edi_erlaeuterungen_rentenanpassung_2027` (EDI, Erläuterungen zur Verordnung ab 2027), Fundstelle: S. 3 zu Art. 4 (Nominallohnindex
  2026 geschätzt 2’628 Punkte).
- `bfs_lohnindex_t39` (BFS, T 39), Fundstelle: Blatt «2010-2025», Zeilen 2024 und 2025, Nominallohnindex Total (2’555
  und 2’602 Punkte, 1939 = 100).

**Verworfene Alternativen:**

- Ohne Verzögerung: widerspricht den Verordnungen und trifft die Minimalrenten des BSV nicht; Wirkung unten.
- Zwei Jahre Verzögerung: Keine Verordnung stützt sie.

**Wirkung:** Ohne Verzögerung läge die Minimalrente 2029 bei 1’325 und 2040 bei 1’515 Franken statt 1’305 und 1’490;
die Ausgaben lägen 2040 um 1,67 Prozent, 2070 um 1,34 und 2130 um 1,36 Prozent höher, und nur 6 von 15 Jahren
lägen innerhalb ±1 Prozent neben dem BSV (Methodenbericht, Kapitel «Leistungen», Abschnitt «Rentenanpassung
(Mischindex)» und Tabelle der Alternativen; gerechnet von `uv run ahv build-docs`).

**Im Modell:** Parameter `pension_index_lag_years` (Annahme, `set_by: KI (Claude)`,
[Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)](Q-2-parameter.md#q-2-9)). Gleichung `@eq-mischindex` im
Kapitel «Leistungen». Code: `src/ahv_model/benefits/pension_adjustment.py`, Funktion `pension_index`.

**Regler:** ja, `pension_index_lag_years` (0 bis 2 Jahre).

**Geprüft:** `tests/test_benefits_formulas.py` (`test_pension_index_with_a_lag_of_two_years`,
`test_pension_index_is_the_weighted_mean_of_lagged_wage_and_price_components`); `tests/test_benefits_model.py`
(`test_minimum_pension_without_lag_misses_the_bsv`).

**Festgelegt von:** der KI (Claude).

<a id="c-4-5"></a>

## C-4.5 Rundung der Minimalrente

**Frage:** Wie rundet das Modell die angepasste Minimalrente?

**Entscheid:** Die angepasste Minimalrente wird auf 5 Franken gerundet und sinkt nie unter den Betrag des Vorjahres,
und ergibt die Rundung keine Erhöhung, prüft das Modell im Folgejahr neu.

1. $m(t) = \max\bigl(m(t-1),\ \operatorname{round}_5(5{,}50\, M(t))\bigr)$ in einem Jahr der Anpassung, mit dem Rentenindex $M(t)$ in Punkten.
2. Die Hälfte wird aufgerundet.
3. Nennt eine Reform einen anderen Betrag, gilt er zum Stand der letzten Verordnung ($t^{*}$, 2027), gleich in welchem Jahr
   sie beginnt. Die Minimalrente ohne Reform folgt weiter den Verordnungen und danach Punkt 1. Ab dem Startjahr ist sie um
   denselben Anteil höher oder tiefer, wieder auf 5 Franken gerundet. 1’500 statt 1’280 Franken heisst 17 Prozent mehr: Mit
   Start 2026 sind es 2026 1’475 statt 1’260 Franken und 2027 1’500 statt 1’280 Franken, mit jedem Start bis 2030 sind es
   2030 1’530 statt 1’305 Franken. Ein Übergang in Schritten beginnt beim Betrag der letzten Verordnung. Der Betrag, der in einem
   Jahr schon gilt (1’260 Franken im Jahr 2026), ändert dieses Jahr nicht.

Punkt 3 gilt ab Version 1.1. Vorher las das Modell den Betrag nur bis zur letzten Verordnung, und eine Reform mit Start ab
2028 änderte keine Zahl.

**Begründung:** Alle Minimalrenten der Verordnungen 2015 bis 2027 sind Vielfache von 5 Franken (1’175, 1’185, 1’195,
1’225, 1’260 und 1’280 Franken). Das Gesetz erlaubt dem Bundesrat, den Rentenindex auf- oder abzurunden (Art. 33ter
Abs. 5 AHVG); die Rundung der Minimalrente auf 5 Franken ist seine Praxis. Die Verordnung hält fest, dass die neuen
Renten nicht niedriger sein dürfen als die bisherigen (Art. 3 Abs. 3). Gäbe die Rundung keine Erhöhung, wartete das
Modell sonst zwei Jahre; es prüft darum im Folgejahr neu.

Wer eine höhere Minimalrente vorschlägt, nennt den Betrag in Franken von heute. Darum misst das Modell ihn am Betrag der
letzten Verordnung und lässt ihn mit dem Mischindex wachsen, wie alle Renten. So gibt dieselbe Reform gleich viel mehr
Rente, ob sie 2026, 2027 oder 2040 beginnt.

Der Beleg: Mit Verzögerung und Rundung und den Annahmen des BSV ergibt sich für 2029 ungerundet 1’306,94, gerundet
1’305 Franken wie beim BSV. Für 2039, gültig auch 2040, ergibt sich ungerundet 1’492,41, gerundet 1’490 Franken, ebenfalls wie
beim BSV. Dieser Betrag liegt nur 0,09 Franken unter der Rundungsgrenze von 1’492,5 Franken. Weil auf
5 Franken gerundet wird und das BSV seine Annahmen nur auf ein Zehntelprozent veröffentlicht, trennt der Vergleich so
kleine Unterschiede nicht. Der Test auf 1’490 Franken hält das Ergebnis fest; er ist keine Prüfschwelle.

**Quellen:**

- `rentenanpassung_2015`, `rentenanpassung_2019`, `rentenanpassung_2021`, `rentenanpassung_2023`,
  `rentenanpassung_2025`, `rentenanpassung_2027` (Fedlex, Verordnungen über Anpassungen), Fundstelle: je Art. 3
  (1’175, 1’185, 1’195, 1’225, 1’260 und 1’280 Franken); `rentenanpassung_2027`, Art. 3 Abs. 3 (nicht niedriger als die
  bisherigen Renten).
- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 33ter Abs. 5 (Rentenindex auf- oder abrunden).
- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen), Fundstelle: S. 1, Zeile «Minimalrente in CHF, laufende
  Preise» (Werte des BSV für den Vergleich).

**Verworfene Alternativen:**

- Ohne Rundung: glatter, aber bis 0,2 Prozent neben den Minimalrenten des BSV; Wirkung unten.
- Rundung, die auch eine Senkung zulässt: widerspricht der Verordnung.
- Ohne neue Prüfung im Folgejahr: Eine knapp verfehlte Erhöhung fiele für zwei Jahre aus.
- Den Betrag einer Reform als Franken ihres Startjahres lesen: 1’300 Franken ab 2045 wären dann eine Kürzung, obwohl der
  Regler eine Erhöhung zeigt.
- Den Betrag einer Reform mit Start 2026 oder 2027 wie den Betrag einer Verordnung lesen: Die Anpassungen danach folgen
  dem Rentenindex des Gesetzes und holten die Erhöhung ein. 1’500 Franken ab 2027 gäben 2070 noch 2’270 statt 2’240
  Franken, mit der gewählten Regel 2’625 Franken.

**Wirkung:** Ohne Rundung lägen die Ausgaben 2040 um 0,16 Prozent höher, 2070 um 0,02 Prozent höher und 2130 um
0,04 Prozent tiefer; 15 von 15 Jahren lägen innerhalb ±1 Prozent neben dem BSV (Methodenbericht, Kapitel
«Leistungen», Tabelle der Alternativen; gerechnet von `uv run ahv build-docs`).

**Im Modell:** Parameter `minimum_pension_rounding` (Annahme, `set_by: KI (Claude)`). Gleichungen `@eq-minimalrente` und
`@eq-minimalrente-reform` im Kapitel «Leistungen». Code: `src/ahv_model/benefits/pension_adjustment.py`, Funktionen
`round_to_step`, `minimum_pension` und `reformed_minimum_pension`.

**Regler:** ja, `minimum_pension_rounding` (0,05 bis 10 Franken).

**Geprüft:** `tests/test_benefits_formulas.py` (`test_round_to_step_goes_to_the_nearest_multiple_and_rounds_a_half_up`,
`test_minimum_pension_follows_the_bsv_assumptions_to_1490_francs_in_2040`,
`test_minimum_pension_ignores_an_increase_that_rounds_back_to_the_old_amount`,
`test_minimum_pension_never_falls_when_the_index_falls_or_stands_still`,
`test_minimum_pension_adjusted_every_year_follows_the_rounded_target`,
`test_a_reform_of_the_minimum_pension_moves_it_by_its_share_from_the_start_year_on`); `tests/test_every_slider.py`
(`test_a_minimum_pension_from_2030_on_moves_the_pensions_by_its_share`,
`test_another_minimum_pension_gives_the_same_share_whatever_its_start_year`,
`test_a_year_earlier_or_later_changes_the_effect_of_a_reform_only_a_little`); `tests/test_rechenblatt.py`
(«Minimalrente 1500 ab 2027», «Minimalrente 1200 sofort»).

**Festgelegt von:** der KI (Claude).

<a id="c-4-6"></a>

## C-4.6 Wachstum der Ausgaben und Wirkung des Mischindexes

**Frage:** Was enthalten die 100 Prozent des Fonds in Prozent der Ausgaben, und wie gross ist die Wirkung, wenn die
Löhne im Mischindex weniger zählen?

**Entscheid:** Die 100 Prozent sind alle Ausgaben des Jahres und enthalten darum die Rentenanpassung; die Webseite
zerlegt das Wachstum seit dem Basisjahr in sechs Ursachen und weist die Wirkung des Gewichts in Milliarden Franken pro
Jahr aus.

1. «100 Prozent» sind die Ausgaben $E(t)$ desselben Jahres, nicht ein fester Betrag
   ([Entscheid D-3.1 (Kennzahlen)](D-3-kennzahlen.md#d-3-1)). Das Infofeld nennt das Jahr und den Betrag.
2. Das Wachstum $E(t) - E(t_0)$ zerfällt ohne Rest in: Teuerung, Rentenanpassung über die Teuerung hinaus (der Anteil
   der Löhne im Mischindex), mehr Altersrenten, höhere Durchschnittsrente in Minimalrenten, 13. Altersrente und
   Übriges. Die Rechnung ist eine Zerlegung mit dem logarithmischen Mittel (@eq-wachstum-zerlegung im Kapitel
   «Leistungen»). Zahlt jemand auf der Webseite in einen Topf ein, sind die Einlagen und ihre Entlastung eine eigene
   Ursache.
3. Ein anderes Gewicht der Löhne ändert die Ausgaben nur über die Minimalrente: Alle Leistungen, die ihr folgen, ändern
   sich im Verhältnis der Rentenindizes. Die Neurenten ändern sich in Minimalrenten gemessen nicht (Begründung unten).

**Begründung:** *Was steckt in den 100 Prozent?* Die Ausgaben des Jahres sind die Summe aller Leistungen. Jede Rente ist
zwölf Monatsrenten des mittleren Bestands in Minimalrenten mal die Minimalrente
([Entscheid C-5.8 (Jahresbeträge aus zwei Jahresenden)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-8)),
und die Minimalrente folgt dem Rentenindex. Auch die Zahl der Altersrenten ist hier das Mittel des Jahres. Im Basisfall wachsen die Ausgaben von 2025 bis 2050 um 54,7 Milliarden
Franken (laufende Preise). Davon sind 32 Prozent die Teuerung, 9 Prozent die Rentenanpassung über die Teuerung hinaus,
40 Prozent mehr Altersrenten, 14 Prozent die 13. Altersrente und 5 Prozent alles Übrige
([Wachstum der Ausgaben](../hebelwirkung.md#woraus-das-wachstum-der-ausgaben-besteht)). Die Rentenanpassung zählt also
zu den 100 Prozent, nicht nur die Zahl der Rentnerinnen und Rentner. Wer das Gewicht der Löhne senkt, senkt auch die
100 Prozent: Mit 25 Prozent Löhnen ab 2029 ist der Anteil über die Teuerung hinaus 2050 noch 5 statt 9 Prozent.

*Warum nur die Minimalrente.* Der Aufwertungsfaktor der Einkommen ist der Rentenindex geteilt durch das 1,1fache des
mittleren Lohnindexes der Beitragsjahre (Art. 51bis Abs. 2 AHVV). Die Rentenformel misst in Vielfachen des
Rentenindexes (Mindest- und Höchstbetrag wachsen mit ihm). Wer stets den Indexlohn verdient, hat in jedem Jahrgang
dieselbe Rente in Minimalrenten, wie auch immer das Gewicht der Löhne ist; die Neurente hängt nur an den Löhnen im
Verhältnis zum Lohnindex ([Entscheid C-3.1 (Renten je Jahrgang in Minimalrenten)](C-3-hoehe-der-altersrenten.md#c-3-1)).
Eine zweite Wirkung über die Aufwertung gibt es darum nicht: Das Gewicht zählt in der Aufwertung und im Betrag der
Rentenformel gleich und hebt sich dort auf.

*Wie gross ist die Wirkung?* Der Rentenindex ist das arithmetische Mittel der Stände von Lohn- und Preisindex
(Art. 33ter Abs. 2 AHVG). Bei 25 statt 50 Prozent Löhnen wächst er Jahr für Jahr um rund $0{,}25\,(g_L - g_p)$
langsamer, mit dem Wachstum $g_L$ der Löhne und $g_p$ der Preise; im Basisfall (reales Lohnwachstum 0,6 Prozent) sind das
rund 0,15 Prozent pro Jahr. Weil der Stand der Löhne den der Preise übersteigt, zählen die Löhne im Mittel etwas mehr,
als das Gewicht sagt («mit leichter Übergewichtung der Lohnentwicklung», so der erläuternde Bericht zur AHV 2030). Das summiert sich: Mit einem
Start 2029 spart die AHV 2031 rund 0,3, 2035 rund 0,8, 2040 rund 1,4, 2050 rund 3,5 und 2070 rund 10 Milliarden
Franken pro Jahr (laufende Preise). **Im Mittel der Jahre 2030 bis 2040 sind es 0,8 Milliarden pro Jahr; «rund eine
Milliarde pro Jahr» stimmt für den Zeitraum der amtlichen Finanzperspektiven also in der Grösse.** Später ist es mehr,
weil sich die Anpassungen aufbauen. Der Bund zahlt 20,2 Prozent der Ausgaben und bekommt darum ein Fünftel der Ersparnis
zurück (Einnahmen der AHV 2040 minus 0,3 Milliarden Franken zu Preisen von 2025): Für den Fonds zählt der Unterschied.

*Die Stufen der Rundung.* Die Minimalrente springt in Stufen von 5 Franken
([Entscheid C-4.5 (Rundung der Minimalrente)](C-4-rentenanpassung.md#c-4-5)); eine Stufe sind 0,2 bis 0,3 Milliarden
Franken pro Jahr. Ein einzelnes Jahr kann darum um eine Stufe daneben liegen: Der Lauf des Modells zeigt 2041 2,04
Milliarden, ohne Rundung wären es 1,81. Wer eine Zahl nennt, soll das Mittel über mehrere Jahre nennen.

*Gegenrechnung ohne das Modell.* Dieselbe Rechnung nur mit amtlichen Zahlen: die Ausgaben der Finanzperspektiven des BSV
(2040 85,7 Milliarden Franken), seine Annahmen zu Löhnen und Preisen und Art. 4 der Verordnung 2027. Sie ergibt 0,83
Milliarden im Jahr 2035, 1,44 im Jahr 2040 und im Mittel 2030 bis 2040 0,82 Milliarden pro Jahr (Modell: 0,82, 1,44 und
0,81), ohne Rundung 0,85, 1,46 und 0,80. Die Minimalrente dieser Rechnung ist 2040 1’490 Franken, wie beim BSV und im Modell. Mit
einem Start 2028 statt 2029 sind es im Mittel 0,9 Milliarden. Das Skript braucht dafür kein Ergebnis des Modells
([Gegenrechnung](../hebelwirkung.md#gegenrechnung-ohne-das-modell)).

*Der Fonds in Prozent.* Der Fonds sammelt die Ersparnis aller Jahre samt Zins: 2040 liegt er um 6,9 Milliarden Franken
höher (zu Preisen von 2025), 2070 um 134 Milliarden. In Prozent einer Jahresausgabe sind das 2040 +9,8 Punkte. Davon
kommen +9,2 vom höheren Bestand und +0,7 von den tieferen Ausgaben im Nenner; die Verstärkung durch den Nenner ist
klein, der Ausschlag entsteht, weil ein Bestand mit der Zeit anwächst und mit der Ausgabe eines Jahres verglichen wird
([Fonds in Prozent: Zähler und Nenner](../hebelwirkung.md#der-fonds-in-prozent-zähler-und-nenner)).

*Vergleich mit amtlichen und wissenschaftlichen Zahlen.*

- Eine amtliche Schätzung für ein anderes Gewicht gibt es nicht, soweit gefunden. Der Bundesrat hat für die Reform AHV
  2030 geprüft, die Renten nur den Preisen folgen zu lassen oder das Verhältnis der beiden Indizes bei Bedarf zu ändern,
  und beides verworfen: Der Mischindex habe «sich als zweckmässig und effizient erwiesen». Einen Betrag nennt der Bericht
  nicht. Zum Vergleich rechnet die Gegenrechnung oben auch diesen Fall: Nur die Preise ab 2029 sparten im Mittel 2030
  bis 2040 1,6 Milliarden Franken pro Jahr.
- Die Anpassung auf den 1. Januar 2027 (+1,59 Prozent) kostet die AHV laut Bundesrat 940 Millionen Franken, davon
  190 Millionen der Bund. Ein Prozent höhere Renten kosten also rund 590 Millionen Franken. Das Modell rechnet für
  dieselbe Anpassung 945 Millionen Franken, ein Prozent 596 Millionen: Der Eichwert stimmt auf 0,6 Prozent.
- Die Annahmen des BSV zur Botschaft über die 13. AHV-Rente nehmen ein reales Lohnwachstum von 0,9 Prozent ab 2029 an
  (Lohnindex nominal 1,9 Prozent, Teuerung 1,0 Prozent). Mit dieser Annahme wäre die Wirkung des Gewichts grösser, nicht
  kleiner: rund 0,23 statt 0,15 Prozent pro Jahr. Das Modell rechnet mit 0,6 Prozent Reallohn, der Annahme der
  aktuellen Finanzperspektiven ([Entscheid B-1.3 (Teuerung und Reallohn nach 2040)](B-1-loehne.md#b-1-3)), und liegt damit
  unter dem Wert, den die Annahmen der Botschaft ergäben.
- Die Expertise der KOF der ETH Zürich für das BSV (Oktober 2024) rechnet mit einer eigenen Prognose des Mischindexes
  (reales Lohnwachstum 0,5 statt 0,9 Prozent ab 2029; Gewicht der Löhne unverändert 50 Prozent): Die Ausgaben 2040 liegen
  «fast 2 Milliarden Franken» tiefer, weil sich die Anpassungen über die Jahre summieren. Derselbe Mechanismus:
  Der Unterschied von 0,4 Prozentpunkten Reallohn wirkt mit dem halben Gewicht (0,2 Prozent pro Jahr) und ergibt über
  elf Jahre 2,2 Prozent von rund 91 Milliarden Franken, also rund 2 Milliarden. Die Wirkung ist von derselben
  Grössenordnung wie die des Modells (1,4 Milliarden Franken bei 0,15 Prozent pro Jahr).

Das Modell überschätzt die Wirkung des Mischindexes also nicht; es verbindet die amtlichen Anpassungen mit den
Annahmen des BSV zu Löhnen und Preisen. Ob die Löhne langfristig real um 0,6 Prozent wachsen, ist eine Annahme
([Entscheid B-1.3 (Teuerung und Reallohn nach 2040)](B-1-loehne.md#b-1-3)); die Wirkung ist etwa proportional zu ihr:
Mit 0,9 Prozent ab 2029 wären es im Mittel 2030 bis 2040 1,2, mit 0,4 Prozent 0,5 Milliarden pro Jahr.

**Quellen:**

- `bundesrat_mm_rentenanpassung_2027` (Bundesrat, Medienmitteilung vom 2. Oktober 2026), Fundstelle: Abschnitt «Kosten
  der höheren Renten» (940 Millionen Franken für die AHV, davon 190 Millionen der Bund).
- `kof_2024_parsimonious_model` (KOF ETH Zürich für das BSV, A Parsimonious Model of AHV Expenditures), Fundstelle:
  Abschnitt 2.2 und S. 30 bis 33, Szenario «Alt. Mixed Index».
- `bsv_ahv2030_erlaeuternder_bericht_2026` (Erläuternder Bericht zur Vernehmlassung AHV 2030, 20. Mai 2026), Fundstelle:
  S. 17 («mit leichter Übergewichtung der Lohnentwicklung»), S. 27 und 28, Abschnitt «Anpassung der Renten an die
  Teuerung» (geprüfte und verworfene Änderungen).
- `bsv_fp_2026_geltende_ordnung_nominal` und `bsv_fp_2026_exogene_annahmen` (BSV, Finanzperspektiven vom 2. Juli 2026),
  Fundstelle: Ausgaben zu laufenden Preisen 2028 bis 2040; Lohnindex nominal und Jahresteuerung 2026 bis 2029 und Mittel
  2030–2039 (Gegenrechnung).
- `rentenanpassung_2027` (Fedlex, Verordnung über Anpassungen ab 2027), Fundstelle: Art. 4 (Teilstände und Indexstände).
- `bbl_2024_2747` (Botschaft zur Umsetzung und Finanzierung der 13. AHV-Rente), Fundstelle: Anhang, Tabelle 1, S. 43
  (Lohnindex nominal und real, Jahresteuerung).
- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 33ter Abs. 2 (Rentenindex ist das Mittel), Art. 107 Abs. 3 (Richtgrösse
  eine Jahresausgabe).
- `ahvv_2026` (Fedlex, AHVV), Fundstelle: Art. 51bis Abs. 2 (Aufwertungsfaktoren), Art. 51ter Abs. 1bis (Grundlagen des
  Rentenindexes).

**Verworfene Alternativen:**

- Das Wachstum nur nach Demografie und Rest zerlegen: Die Rentenanpassung ginge im Rest unter, und die Frage, was in den
  100 Prozent steckt, bliebe offen.
- Die Zerlegung eine Ursache nach der anderen (zuerst die Preise, dann die Zahl der Renten): Das Ergebnis hinge von der
  Reihenfolge ab; die logarithmische Zerlegung ist eindeutig und lässt keinen Rest.
- Die Wirkung des Gewichts nur als Faustregel zeigen: Sie unterschätzt die Ersparnis, weil das Mittel der Stände den
  Löhnen mit ihrem Stand mehr Gewicht gibt; das Modell rechnet den Index selbst.
- Eine zweite Wirkung über die Aufwertung der Neurenten: Sie hebt sich in der Rentenformel auf (Begründung oben).

**Wirkung:** keine auf den Basisfall, er rechnet bitgleich; neu sind die Zerlegung des Wachstums und die Anzeige. Die
Zahlen der Begründung stammen aus [`docs/hebelwirkung.md`](../hebelwirkung.md) (erzeugt von
`scripts/hebelwirkung.py`): Gewicht der Löhne 25 statt 50 Prozent ab 2029, sofort, Ausgaben im Mittel 2030 bis 2040
−0,8 Milliarden Franken pro Jahr, 2070 −10,3 Milliarden (laufende Preise), Fonds 2040 39,6 statt 29,8 Prozent.

**Im Modell:** Parameter `pension_index_wage_weight` (Regler, Reform mit Startjahr nach
[Entscheid Q-2.13 (Reformen mit Startjahr und Übergang)](Q-2-parameter.md#q-2-13)); Gleichungen @eq-wachstum-produkt
und @eq-wachstum-zerlegung im Kapitel «Leistungen», Abschnitt «Woraus das Ausgabenwachstum besteht»; Code:
`src/ahv_model/expenditure_growth.py`, Funktionen `growth_causes` und `logarithmic_mean`;
`src/ahv_model/web_export.py`, Funktion `growth`; Skript `scripts/hebelwirkung.py`.

**Regler:** ja für das Gewicht (`pension_index_wage_weight`); die Zerlegung ist eine Anzeige und hat keinen Regler.

**Geprüft:** `tests/test_mischindex_gegenrechnung.py` (die Gegenrechnung aus amtlichen Zahlen trifft die Minimalrenten
des BSV und das Mittel des Modells); `tests/test_hebelwirkung.py`
(`test_the_pension_index_follows_the_hand_calculation`, `test_the_rule_of_thumb_of_the_yearly_gap_holds`,
`test_the_saving_of_the_mixed_index_reproduces_the_hand_calculation`,
`test_the_mixed_index_saves_about_a_billion_by_the_mid_thirties`,
`test_the_cost_of_the_adjustment_2027_is_the_figure_of_the_federal_council`,
`test_the_federal_contribution_takes_a_fifth_of_the_saving_back`,
`test_the_growth_of_the_expenditure_splits_without_a_rest`, `test_the_hundred_percent_contain_the_pension_adjustment`,
`test_a_lower_weight_of_wages_shrinks_only_the_part_beyond_prices`,
`test_the_13th_pension_is_its_own_cause_from_2026`).

**Festgelegt von:** der KI (Claude).


# C-4 Rentenanpassung

Teil von [C Leistungen](README.md#c-leistungen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Wie die Minimalrente und mit ihr alle Renten an Löhne und Preise
angepasst werden: Zeitpunkt und Auslöser, Aufbau des Mischindexes, der Stand, ab dem er nach der letzten Verordnung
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
2026 1’260, 2027 und 2028 1’280, 2029 1’305 Franken; für 2030 bis 2039 im Mittel 1’397 gegen 1’396 Franken, 2040
1’495 gegen 1’490 Franken (Methodenbericht, Kapitel «Leistungen», Tabelle der Minimalrenten; gerechnet von
`uv run ahv build-docs`). Den Unterschied 2040 erklärt
[Entscheid C-4.5 (Rundung der Minimalrente)](C-4-rentenanpassung.md#c-4-5).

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
von je einem Halb, ausgehend von den Teilständen der letzten Verordnung und fortgeschrieben mit Lohn- und Preisindex.

1. $M(t) = w\, C_L\, I_L(t - \ell) / \tilde I_L + (1 - w)\, C_p\, I_p(t - \ell) / \tilde I_p$ mit $w = 1/2$.
2. Teilstände der Verordnung über die Anpassungen ab 2027: 261,0 Punkte für die Löhne und 204,4 für die Preise; ihr
   Mittel ist der Rentenindex von 232,7 Punkten.
3. Der Bezug $\tilde I$ folgt
   [Entscheid C-4.3 (Stand des Mischindexes seit der letzten Verordnung)](C-4-rentenanpassung.md#c-4-3), die
   Verzögerung $\ell$
   [Entscheid C-4.4 (Verzögerung des Rentenindexes)](C-4-rentenanpassung.md#c-4-4).
4. Das Gewicht der Löhne ist Gesetz. Eine Änderung ist eine Reform, keine Bandbreite der Sensitivität.

**Begründung:** Das Gesetz definiert den Rentenindex als «das arithmetische Mittel» des Lohnindexes des BFS und des
Landesindexes der Konsumentenpreise (Art. 33ter Abs. 2 AHVG). Jede Verordnung nennt die beiden Teilstände und die
Indexstände, auf die sie sich stützen (Art. 4): Die Verordnung ab 2027 setzt 204,4 Punkte für die Preise und 261,0
Punkte für die Löhne, im Mittel 232,7 Punkte; ihm entspricht die Minimalrente von 1’280 Franken. Von dort schreibt das
Modell jeden Teilstand mit seinem Index fort: den Lohnteilstand mit dem Nominallohnindex des Erwerbs, den Preisteil
mit dem Preisindex. Die Minimalrente des Jahres $t$ ist dann die Minimalrente der letzten Verordnung mal $M(t)$
geteilt durch deren Index.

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
   unter dem neuen Gewicht (ein Faktor, der die Formel von da an skaliert). Ein gleichbleibendes Gewicht, das Gesetz,
   lässt den Faktor bei 1: Der Basisfall ist die Formel oben, Bit für Bit.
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
Index bei 235,193 Punkten, die Minimalrente bleibt bei 1’280 Franken, weil 2028 keine Anpassung fällig ist
(Methodenbericht, Kapitel «Leistungen», Abschnitt «Rentenanpassung (Mischindex)»; gerechnet von
`uv run ahv build-docs`).

**Im Modell:** Parameter `pension_index`, `pension_index_wage_weight`, `pension_index_wage_component`,
`pension_index_price_component`, `pension_index_base_price_index`, `pension_index_base_wage_index` (die beiden letzten
belegen die Basis; das Modell braucht sie nicht). Gleichung `@eq-mischindex` im Kapitel «Leistungen». Code:
`src/ahv_model/benefits/pension_adjustment.py`, Funktionen `pension_index` und `minimum_pension_path`. Jahrestabelle,
Spalte `pension_index`.

**Regler:** `pension_index_wage_weight` hat einen Regler (0 bis 1; Gesetz 0,5) als Reformhebel; in der Sensitivität
steht er nicht. Die Teilstände sind Werte der Verordnung; ihre Regler (`pension_index_wage_component` 200 bis 300,
`pension_index_price_component` 150 bis 300 Punkte) erlauben den Stand einer anderen Verordnung.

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

**Entscheid:** Ab den Indexständen, die Art. 4 der letzten Verordnung nennt, umgerechnet mit den beobachteten Ständen
des Basisjahres auf derselben Indexbasis, und dieselbe Regel gilt in der Prüfung an der Vergangenheit.

1. $\tilde I = I(t_0) \cdot I^{\text{VO}} / I^{\text{obs}}(t_0)$; Lohn- und Preisindex des Modells sind im
   Basisjahr 1.
2. Verordnung ab 2027: Nominallohnindex 2’620 Punkte (Juni 1939 = 100), Landesindex 212,8 Punkte (September 1977 =
   100).
3. Beobachtet 2025: Nominallohnindex 2’602 Punkte, Jahresmittel des Landesindexes 211,6 Punkte.

**Begründung:** Der Rentenindex ist ein Verhältnis von Indexständen (Art. 33ter Abs. 2 AHVG, Art. 51ter Abs. 1bis
AHVV). Jede Verordnung nennt in Art. 4 die Stände, auf die sich ihre Teilstände stützen: beim Landesindex 212,1
Punkte in der Verordnung ab 2025 und 212,8 Punkte in jener ab 2027. Die nächste Anpassung misst ab diesem Stand.
Schätzt eine Verordnung einen Stand zu tief oder zu hoch, holt die nächste Anpassung den Unterschied nach. Die
Verordnung ab 2027 schätzt den Lohnindex 2026 auf 2’620 Punkte, 0,7 Prozent über dem Jahresindex 2025 des BFS
(2’602). Das Modell rechnet nach den Annahmen des BSV mit 1,0 Prozent Lohnwachstum 2026
([Entscheid D-4.3 (Basisfall mit den veröffentlichten Annahmen)](D-4-abgleich-mit-dem-bsv.md#d-4-3)). Die Anpassung
2029 holt den Unterschied darum nach. Würde das Modell ab seinem eigenen Lohnindex 2026 messen, ginge die
Unterschätzung der Verordnung dauernd verloren; das entspräche nicht dem Gesetz.

Um den Stand der Verordnung in den Index des Modells zu übertragen, braucht es den beobachteten Stand des
Basisjahres auf derselben Basis: 2’620 / 2’602 beim Lohnindex und 212,8 / 211,6 beim Landesindex. Dieselbe Regel gilt,
wenn die letzte Verordnung vor dem Basisjahr liegt, also in der Prüfung an der Vergangenheit
([Entscheid V-3.5 (Minimalrente nach den bekannten Verordnungen)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-5));
die Urteile zu deren Schwellen fällt dort aber der Lauf nach dem vorab festgelegten Plan, der Lauf mit dieser Regel
steht daneben ([Entscheid V-3.12 (Urteile zu den Schwellen b1 bis b3)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12)).

**Quellen:**

- `rentenanpassung_2027` (Fedlex, Verordnung über Anpassungen ab 2027), Fundstelle: Art. 4 Bst. a (Landesindex 212,8
  Punkte, September 1977 = 100) und Bst. b (Nominallohnindex 2’620 Punkte, Juni 1939 = 100).
- `rentenanpassung_2025` (Fedlex, Verordnung über Anpassungen ab 2025), Fundstelle: Art. 4 Bst. a (Landesindex 212,1
  Punkte) und Bst. b (Nominallohnindex 2’555 Punkte).
- `bfs_lohnindex_t39` (BFS, Nominallöhne, Konsumentenpreise und Reallöhne, T 39), Fundstelle: Blatt «2010-2025»,
  Zelle B29 (Nominallohnindex 2025: 2’602).
- `bfs_lik_indexierungstabellen` (BFS, LIK auf allen Indexbasen), Fundstelle: Blatt «Index_y», Zelle E116
  (Jahresdurchschnitt 2025, September 1977 = 100: 211,6).
- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 33ter Abs. 2; `ahvv_2026` (Fedlex, AHVV), Fundstelle: Art. 51ter
  Abs. 1bis.

**Verworfene Alternativen:**

- Eigener Lohn- und Preisindex des Modells im Jahr vor der Anpassung als Bezug: verliert die Schätzung der Verordnung
  dauernd und entspricht nicht dem Gesetz.
- Schätzung der Verordnung für 2026 auch für Beiträge und Renten übernehmen: widerspräche dem Basisfall mit den
  veröffentlichten Annahmen des BSV.
- In der Prüfung an der Vergangenheit das gemessene Wachstum der Jahresmittel als Bezug: Fachlich richtig ist der
  Indexstand, den die Verordnung nennt.

**Wirkung:** Mit dieser Regel ergibt der Basisfall 2035 eine Minimalrente von 1’415 Franken (ungerundet 1’414,79) und
2039 und 2040 von 1’495 Franken (ungerundet 1’492,67) (Methodenbericht, Kapitel «Leistungen», Abschnitt
«Rentenanpassung (Mischindex)»; [Kernzahlen der Läufe](kernzahlen.md), Basisfall). Mit dem eigenen Index des Modells
als Bezug läge die Minimalrente tiefer, weil die Anpassung 2029 den Unterschied zur Schätzung der Verordnung nicht
nachholte. Der Methodenbericht nennt dafür ab 2035 eine Rundungsstufe (5 Franken) weniger (Kapitel «Unklarheiten und
Streitpunkte», Abschnitt «Weitere Annahmen von Modul C»); diese Zahl hat keinen Lauf im Repo und ist darum nicht
nachprüfbar.

**Im Modell:** Parameter `pension_index_wage_level`, `pension_index_price_level`, `wage_index_level_start`,
`price_index_level_start`. Gleichung `@eq-mischindex` im Kapitel «Leistungen». Code:
`src/ahv_model/benefits/pension_adjustment.py`, Funktionen `ordinance_reference` und `minimum_pension_path`.

**Regler:** Die vier Parameter haben Regler mit weitem Bereich, weil sie amtliche Stände sind, die mit jeder
Verordnung und jedem Basisjahr wechseln; sie sind keine Annahme.

**Geprüft:** `tests/test_benefits_formulas.py` (`test_pension_index_measures_from_the_levels_of_the_ordinance`,
`test_ordinance_reference_expresses_the_level_of_the_ordinance_in_the_model`,
`test_before_the_base_year_the_level_of_the_ordinance_stands_in`,
`test_minimum_pension_follows_the_bsv_assumptions_to_1495_francs_in_2040`); `tests/test_pension_index_levels.py`
(`test_every_file_of_the_past_brings_the_levels_of_its_ordinance` und
`test_the_levels_belong_to_the_same_ordinance_as_the_components`: jede Datei der Prüfung an der Vergangenheit bringt
die Indexstände ihrer Verordnung mit; `test_the_base_case_measures_from_the_levels_of_the_ordinance_2027`: der
Basisfall misst ab den Ständen der Verordnung ab 2027).

**Festgelegt von:** der KI (Claude). Die Regel folgt aus Art. 33ter Abs. 2 AHVG; die Stände stehen in den
Verordnungen.

<a id="c-4-4"></a>

## C-4.4 Verzögerung des Rentenindexes

**Frage:** Welche Stände von Lohn- und Preisindex gelten für die Anpassung eines Jahres?

**Entscheid:** Der Rentenindex auf den 1. Januar eines Jahres nimmt die Stände von Lohn- und Preisindex des Vorjahres,
also mit einem Jahr Verzögerung.

1. Die Verzögerung bleibt auch mit dem Bezug auf die Indexstände der Verordnung
   ([Entscheid C-4.3 (Stand des Mischindexes seit der letzten Verordnung)](C-4-rentenanpassung.md#c-4-3)).

**Begründung:** Das Gesetz sagt nicht, welches Jahr zählt; die Verordnungen zeigen es. Der Lohnstand der Verordnung ab
2025 (2’555 Punkte) ist der Jahresindex 2024 des BFS, jener der Verordnung ab 2027 (2’620 Punkte) der Index 2025
(2’602) mal geschätzte 0,7 Prozent. Der Bundesrat setzt den Index im Herbst für den nächsten 1. Januar fest; bekannt
ist dann der Stand des laufenden Jahres, teils geschätzt. Im Modell heisst das: Die Anpassung auf den 1.1.2029 nimmt
die Stände von 2028. Mit dieser Verzögerung und der Rundung ergibt sich die Minimalrente des BSV für 2029 (1’305
Franken). Ohne Verzögerung stiegen die Renten früher, und das Modell verfehlte die Minimalrenten des BSV.

**Quellen:**

- `rentenanpassung_2025` und `rentenanpassung_2027` (Fedlex, Verordnungen über Anpassungen), Fundstelle: je Art. 4
  Bst. b (Nominallohnindex 2’555 und 2’620 Punkte).
- `bfs_lohnindex_t39` (BFS, T 39), Fundstelle: Blatt «2010-2025», Zeilen 2024 und 2025, Nominallohnindex Total (2’555
  und 2’602 Punkte, 1939 = 100).

**Verworfene Alternativen:**

- Ohne Verzögerung: widerspricht den Verordnungen und trifft die Minimalrenten des BSV nicht; Wirkung unten.
- Zwei Jahre Verzögerung: Keine Verordnung stützt sie.

**Wirkung:** Ohne Verzögerung läge die Minimalrente 2029 bei 1’325 und 2040 bei 1’515 Franken statt 1’305 und 1’495;
die Ausgaben lägen 2040 um 1,33 Prozent, 2070 um 1,34 und 2130 um 1,45 Prozent höher, und nur 11 von 15 Jahren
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

1. $m(t) = \max\bigl(m(t-1),\ \operatorname{round}_5(m(t^{*})\, M(t) / M(t^{*}))\bigr)$ in einem Jahr der Anpassung.
2. Die Hälfte wird aufgerundet.

**Begründung:** Alle Minimalrenten der Verordnungen 2015 bis 2027 sind Vielfache von 5 Franken (1’175, 1’185, 1’195,
1’225, 1’260 und 1’280 Franken). Das Gesetz erlaubt dem Bundesrat, den Rentenindex auf- oder abzurunden (Art. 33ter
Abs. 5 AHVG); die Rundung der Minimalrente auf 5 Franken ist seine Praxis. Die Verordnung hält fest, dass die neuen
Renten nicht niedriger sein dürfen als die bisherigen (Art. 3 Abs. 3). Gäbe die Rundung keine Erhöhung, wartete das
Modell sonst zwei Jahre; es prüft darum im Folgejahr neu.

Der Beleg: Mit Verzögerung und Rundung und den Annahmen des BSV ergibt sich für 2029 ungerundet 1’307,17, gerundet
1’305 Franken wie beim BSV. Für 2039, gültig auch 2040, ergibt sich ungerundet 1’492,67 Franken. Dieser Betrag liegt
nur 0,17 Franken über der Rundungsgrenze von 1’492,5 Franken und ergibt 1’495 Franken; das BSV nennt 1’490. Weil auf
5 Franken gerundet wird und das BSV seine Annahmen nur auf ein Zehntelprozent veröffentlicht, trennt der Vergleich so
kleine Unterschiede nicht. Der Test auf 1’495 Franken hält das Ergebnis fest; er ist keine Prüfschwelle.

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

**Wirkung:** Ohne Rundung lägen die Ausgaben 2040 um 0,16 Prozent tiefer, 2070 um 0,04 Prozent höher und 2130 um
0,02 Prozent tiefer; 15 von 15 Jahren lägen innerhalb ±1 Prozent neben dem BSV (Methodenbericht, Kapitel
«Leistungen», Tabelle der Alternativen; gerechnet von `uv run ahv build-docs`).

**Im Modell:** Parameter `minimum_pension_rounding` (Annahme, `set_by: KI (Claude)`). Gleichung `@eq-minimalrente` im
Kapitel «Leistungen». Code: `src/ahv_model/benefits/pension_adjustment.py`, Funktionen `round_to_step` und
`minimum_pension`.

**Regler:** ja, `minimum_pension_rounding` (0,05 bis 10 Franken).

**Geprüft:** `tests/test_benefits_formulas.py` (`test_round_to_step_goes_to_the_nearest_multiple_and_rounds_a_half_up`,
`test_minimum_pension_follows_the_bsv_assumptions_to_1495_francs_in_2040`,
`test_minimum_pension_ignores_an_increase_that_rounds_back_to_the_old_amount`,
`test_minimum_pension_never_falls_when_the_index_falls_or_stands_still`,
`test_minimum_pension_adjusted_every_year_follows_the_rounded_target`).

**Festgelegt von:** der KI (Claude).

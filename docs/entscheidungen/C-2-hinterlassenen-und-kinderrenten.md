# C-2 Hinterlassenen- und Kinderrenten

Teil von [C Leistungen](README.md#c-leistungen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Witwen-, Witwer-, Waisen-, Kinder- und Zusatzrenten. Jeder Teil
startet mit seiner Rentensumme vom Dezember 2025 und folgt einem Treiber aus Gesetz und Demografie,
$X(t) = X(2025) \cdot D(t) / D(2025)$; die Treiber stehen fest, bevor die Rückrechnung sie prüft. Zusammen sind
diese Renten 4,8 Prozent der ordentlichen Renten 2025 (Methodenbericht, Kapitel «Leistungen», Abschnitt
«Vereinfachungen»).

<a id="c-2-1"></a>

## C-2.1 Treiber der Witwenrenten

**Frage:** Womit wachsen die Witwenrenten in der Schweiz?

**Entscheid:** Sie starten mit der Rentensumme vom Dezember 2025 und folgen den Todesfällen der Männer vom ersten
Beitragsalter bis unter das Referenzalter, das die Frauen ihres Jahrgangs haben.

1. Die Todesfälle sind die erwarteten Todesfälle des Jahres
   ([Entscheid C-2.8 (Todesfälle im Treiber)](C-2-hinterlassenen-und-kinderrenten.md#c-2-8)).
2. Die Grenze gehört der hinterbliebenen Person. Liegt sie in einem Altersjahr (Frauen der Jahrgänge 1961 bis 1963),
   zählt dieses Altersjahr anteilig.
3. Mit AHV 21 behalten Witwen ihre Witwenrente bis zum höheren Referenzalter.

**Begründung:** Eine Witwenrente entsteht, wenn ein verheirateter Mann stirbt und die Witwe die Bedingungen des
Gesetzes erfüllt (Art. 23 und 24 AHVG). Sie endet nicht mit einem Alter des Verstorbenen. Erreicht die Witwe das
Referenzalter, erhält sie die höhere der beiden Renten, in der Regel die Altersrente mit Verwitwetenzuschlag
(Art. 24b AHVG). Neue Witwenrenten entstehen darum vor allem aus den Todesfällen von Männern, deren Frauen das Referenzalter noch
nicht erreicht haben. Wie alt Witwe und Verstorbener zusammen sind, ist nicht veröffentlicht. Das Modell nimmt an, sie gehören
zum selben Jahrgang.

Ein Viertel der Witwenrenten in der Schweiz geht aber an Frauen im Rentenalter, 11’518 von 46’742 im Dezember 2023 (BBl 2024 2768,
Tabelle 1-1). Bei ihnen ist die Witwenrente höher als die eigene Altersrente. Ihre Zahl hängt nicht an neuen Todesfällen vor dem
Referenzalter. Das Modell rechnet sie trotzdem mit demselben Treiber, das ist eine Vereinfachung. Nach Einzelalter stehen die Witwen in einem Auszug des
Rentenregisters, den das BSV dem Code seines Basismodells beilegt (`bsv_basismodell_2025_code`). Das Modell nutzt diese Daten
nicht, weil ihre Weitergabe nicht geklärt ist.

Der Treiber ist eine Grösse aus Gesetz und Demografie. Er sieht die Zahl der Männer im Erwerbsalter, ihre
Sterblichkeit und das Referenzalter der Frauen. Mit AHV 21 steigt das Referenzalter der Frauen von 64 auf 65 Jahre:
Witwen der Jahrgänge ab 1961 behalten ihre Witwenrente länger, und die Witwenrenten steigen bis 2028. Nähme man die
Grenze der verstorbenen Person (das Referenzalter der Männer), wirkte AHV 21 nicht auf die Witwenrenten, und ein
Regler auf dem Referenzalter der Männer änderte sie, obwohl das Gesetz den Anspruch nicht an das Alter des Mannes
knüpft.

Eine Grenze bleibt: Seit 2026 zählen bei der Vergleichsrechnung nach Art. 24b AHVG auch die 13. Altersrente und
gegebenenfalls der Rentenzuschlag zur Altersrente. Das steckt weder im Bestand vom Dezember 2025 noch in den
Altersfaktoren; die Wirkung ist nicht beziffert und steht im Kapitel «Unklarheiten und Streitpunkte»
([Entscheid L-3.4 (Unklarheiten und Streitpunkte)](L-3-sensitivitaet-und-unsicherheit.md#l-3-4)).

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 23 und 24 (Anspruch auf Witwenrente), Art. 24b (Zusammentreffen mit
  einer Altersrente; Vergleichsrechnung mit der 13. Altersrente und dem Rentenzuschlag).
- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten nach Rententyp und Wohnsitz), Fundstelle: Würfel
  px-x-1305000000_101, Rententyp «Witwer/Witwe», Wohnsitzstaat «Schweiz», Geschlecht «Frau», Rentensumme 2025
  (Startwert).
- `bbl_2024_2768` (Botschaft zur Anpassung der Hinterlassenenrenten), Fundstelle: S. 8, Tabelle 1-1 (Witwen nach Altersklasse
  und Wohnort, Dezember 2023).

**Verworfene Alternativen:**

- Festes Verhältnis zu einer Bezugsbevölkerung (Frauen im Beitragsalter unter dem Referenzalter): Witwenrenten
  entstehen aus Todesfällen von Ehemännern, nicht aus der Zahl der Frauen; die Bezugsbevölkerung sieht den Rückgang
  der Sterblichkeit nicht.
- Grenze der verstorbenen Person (Todesfälle der Männer bis unter das Referenzalter der Männer): AHV 21 wirkte nicht,
  und ein Regler auf dem Referenzalter der Männer änderte die Witwenrenten ohne Grund im Gesetz.
- Zu- und Abgang je Alter wie das BSV: Der Würfel der AHV-Statistik (eine Datentabelle des BFS) gibt die
  Hinterlassenenrenten nicht nach Alter, und die Daten im Code des BSV nutzt das Modell nicht (siehe Begründung).
- Trend des Verhältnisses 2015–2025:
  [Entscheid C-2.9 (Drift der Hinterlassenen- und Kinderrenten)](C-2-hinterlassenen-und-kinderrenten.md#c-2-9).

**Wirkung:** Im Basisfall steigen die Witwenrenten bis 2028 durch AHV 21 und folgen danach den Todesfällen der Männer
im Erwerbsalter. In der Rückrechnung driften die Witwenrenten um −1,09 ± 0,18 Prozentpunkte je Jahr Horizont
(Verhältnis Modell ohne Faktor zur Statistik; Methodenbericht, Kapitel «Validierung», Tabelle der Drift je Posten;
gerechnet von `uv run ahv build-docs`). Die Drift kommt von den Witwen im Ausland (−2,62 ± 0,14). Jene in der Schweiz sinken
im Modell etwas zu langsam (+0,61 ± 0,20; beides eigene Rechnung, ohne Skript im Repo).

**Im Modell:** Parameter `widow_pension_sum_switzerland_start`; die Grenze kommt aus dem gemeinsamen Referenzalter
([Entscheid C-1.1 (Referenzalter je Jahrgang, einmal für alle Module)](C-1-rentenalter-und-rentenbezug.md#c-1-1)),
die untere Grenze aus `contribution_first_age`. Methodenbericht, Kapitel «Leistungen», Abschnitt «Weitere
Leistungen» (Gleichung `@eq-treiber-hinterlassene`). Code: `src/ahv_model/benefits/survivors.py`, Funktionen
`survivor_and_child_pensions` und `deaths_between`; `src/ahv_model/benefits/drivers.py`, Funktionen
`population_between` und `scaled_with`.

**Regler:** kein eigener. Der Treiber folgt dem Referenzalter der Frauen (`reference_age_women`, 60 bis 70 Jahre) und
dem ersten Beitragsalter (`contribution_first_age`, 15 bis 25 Jahre).

**Geprüft:** `tests/test_benefits_other.py` (`test_population_between_counts_a_quarter_of_age_64_for_bound_64_25`,
`test_population_between_takes_a_bound_by_cohort`); `tests/test_benefits_survivors.py`
(`test_deaths_between_count_the_ages_below_the_bound_by_their_share`,
`test_the_parts_of_the_base_year_add_up_to_the_statistics`); `tests/test_drift.py` (`test_drift_by_pension_item`,
`test_widows_widowers_and_orphans_are_the_survivors`).

**Festgelegt von:** der KI (Claude).

<a id="c-2-2"></a>

## C-2.2 Treiber der Witwerrenten

**Frage:** Womit wachsen die Witwerrenten in der Schweiz?

**Entscheid:** Ohne den Zusatzbestand nach dem Urteil des Europäischen Gerichtshofs für Menschenrechte (EGMR) folgen
sie den Todesfällen der Frauen vom ersten Beitragsalter bis unter das Referenzalter der Männer ihres Jahrgangs.

1. Wie bei den Witwenrenten gehört die Grenze der hinterbliebenen Person
   ([Entscheid C-2.1 (Treiber der Witwenrenten)](C-2-hinterlassenen-und-kinderrenten.md#c-2-1)).
2. Der Zusatzbestand nach dem Urteil des EGMR kommt dazu
   ([Entscheid C-2.3 (Witwerrenten nach dem Urteil des EGMR)](C-2-hinterlassenen-und-kinderrenten.md#c-2-3)).

**Begründung:** Die Witwerrente entsteht beim Tod der Ehefrau (Art. 23 und 24 AHVG) und weicht der Altersrente, wenn
der Witwer sein Referenzalter erreicht (Art. 24b AHVG). Darum zählen die Todesfälle der Frauen bis unter das
Referenzalter der Männer. Die Begründung ist dieselbe wie bei den Witwenrenten; nur das Geschlecht ist vertauscht.
Mit der Grenze der hinterbliebenen Person verlieren die Witwerrenten den Sprung, den das steigende Referenzalter der
Frauen sonst in ihren Treiber brächte, und ein höheres Referenzalter der Männer hebt sie, wie es das Gesetz verlangt:
Witwer beziehen ihre Rente dann länger.

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 23, 24 und 24b.
- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten nach Rententyp und Wohnsitz), Fundstelle: Würfel
  px-x-1305000000_101, Rententyp «Witwer/Witwe», Wohnsitzstaat «Schweiz», Geschlecht «Mann», Rentensumme 2025.

**Verworfene Alternativen:**

- Festes Verhältnis zu einer Bezugsbevölkerung: wie bei den Witwenrenten.
- Grenze der verstorbenen Person (Referenzalter der Frauen): Das steigende Referenzalter der Frauen hätte die
  Witwerrenten bis 2028 gehoben, ohne Grund im Gesetz.

**Wirkung:** In der Rückrechnung driften die Witwerrenten wenig (+0,23 ± 0,18 Prozentpunkte je Jahr Horizont;
Methodenbericht, Kapitel «Validierung», Tabelle der Drift je Posten; gerechnet von `uv run ahv build-docs`, alle
Posten in [Entscheid C-2.9 (Drift der Hinterlassenen- und Kinderrenten)](C-2-hinterlassenen-und-kinderrenten.md#c-2-9)).
Mit einem höheren Referenzalter der Männer steigen die Witwerrenten, die Waisenrenten bleiben gleich (Test unten).

**Im Modell:** Parameter `widower_pension_sum_switzerland_start`. Code: `src/ahv_model/benefits/survivors.py`,
Funktionen `survivor_and_child_pensions` und `deaths_between`; `src/ahv_model/benefits/drivers.py`, Funktion
`scaled_with`.

**Regler:** kein eigener. Der Treiber folgt dem Referenzalter der Männer (`reference_age_men`, 60 bis 70 Jahre).

**Geprüft:** `tests/test_benefits_survivors.py` (`test_deaths_between_count_the_ages_below_the_bound_by_their_share`);
`tests/test_rules_across_modules.py` (`test_a_higher_reference_age_of_men_moves_the_widowers_and_keeps_the_orphans`:
ein Lauf mit dem Referenzalter der Männer 67 ab 2030, in dem die Witwerrenten steigen und die Waisenrenten gleich
bleiben); `tests/test_drift.py` (`test_drift_by_pension_item`).

**Festgelegt von:** der KI (Claude).

<a id="c-2-3"></a>

## C-2.3 Witwerrenten nach dem Urteil des EGMR

**Frage:** Wie bildet das Modell die zusätzlichen Witwerrenten ab, die seit dem Urteil des Europäischen Gerichtshofs
für Menschenrechte (EGMR) vom 11.10.2022 entstehen?

**Entscheid:** Zu den Witwerrenten auf dem Niveau vor dem Urteil kommt ein Zusatzbestand mit festem Zugang, der den
Todesfällen der Frauen folgt, und einer festen Abgangsrate von einem Zwölftel pro Jahr.

1. $E(t) = E(t-1)\,(1 - x) + z \cdot D_F(t) / D_F(2025)$ ab 2023.
2. Niveau vor dem Urteil: Mittel der Rentensummen 2019 bis 2021 in Minimalrenten (Schweiz 1,733, Ausland 0,213
   Tausend Minimalrenten). Was 2025 darüber liegt, ist der Zusatzbestand.
3. Zugang $z$ = 0,920 Tausend Minimalrenten pro Jahr: der gleichbleibende Zugang, der den Zusatzbestand von 2022 in
   drei Jahren auf jenen von 2025 führt.
4. Abgangsrate $x = 1/12$. $D_F$ sind die Todesfälle der Frauen wie bei den Witwerrenten.

**Begründung:** Seit dem Urteil endet die Witwerrente nicht mehr, wenn das jüngste Kind 18 wird. Die Zahl der
Witwerrenten stieg von 2’019 im Dezember 2022 auf 6’437 im Dezember 2025. Ein Treiber aus Todesfällen allein sähe
diesen neuen Bestand nicht. Das BSV rechnet die Witwerrenten nach Alter, mit Zugängen aus den Einzeldaten von STATPOP
und dem Rentenregister und mit dem Ende beim Referenzalter (Methodenbeschrieb des Basismodells, S. 26–28). Diese
Einzeldaten sind nicht öffentlich.

Das Modell rechnet darum mit einem Bestand über dem Niveau vor dem Urteil. Der Zugang wächst mit den Todesfällen der
Frauen, weil daraus neue Witwer entstehen. Die Abgangsrate folgt aus einer Rechnung zum Alter: Väter sind bei der
Geburt im Mittel rund 35 Jahre alt, das jüngste Kind wird 18, wenn sie rund 53 sind; bis zum Referenzalter 65
bleiben 12 Jahre. Im Gleichgewicht strebt der Zusatzbestand gegen $z/x$ mal den Treiber, also rund zwölf
Jahreszugänge. Art. 24 Abs. 2 AHVG beendet die Witwerrente dem Wortlaut nach weiterhin mit dem 18. Geburtstag des
jüngsten Kindes; der Zusatzbestand bildet die Praxis nach dem Urteil ab, nicht den Gesetzestext. In den Daten zeigt
sich der Zuwachs ab 2023; das erste Jahr zählt nur in der Rückrechnung.

Strittig ist die Dauer: Der Zugang $z$ ist knapp halb so gross wie der ganze Bestand vor dem Urteil, was im
Gleichgewicht eine Bezugsdauer von rund zwei Jahren hiesse. Bei längeren Bezugsdauern wäre ein Teil der Zugänge 2023
bis 2025 ein einmaliger Vorrat an Altfällen, und der Zusatzbestand im Modell wäre zu gross. Die Zugänge 2026 und 2027
werden es zeigen. Das steht als Streitpunkt im Kapitel «Unklarheiten und Streitpunkte» des Methodenberichts
([Entscheid L-3.4 (Unklarheiten und Streitpunkte)](L-3-sensitivitaet-und-unsicherheit.md#l-3-4)).

Das Modell schreibt eine Übergangsregel bis 2130 fort. Sie gilt nur, bis das Parlament die Hinterlassenenrenten neu regelt. Die
Reform (Geschäft 24.078) ist nicht in Kraft und gehört darum nicht in den Basisfall
([Entscheid L-1.2 (Geltende Ordnung als Rechtsstand)](L-1-szenarien-und-rechtsstand.md#l-1-2)). Ihre Wirkung hängt an der Fassung. Tritt sie 2030 in Kraft, liegt der
Fonds 2040 nach dem BSV mit dem Entwurf des Bundesrates bei 29 Prozent einer Jahresausgabe, mit dem Beschluss des Nationalrates
bei 16 und ohne Reform bei 23. Der Nationalrat hebt auch den Plafond für neue Ehepaarrenten auf.

**Quellen:**

- `bsv_basismodell_2025_methodenbeschrieb` (BSV, Methodenbeschrieb zum Basismodell der AHV-Ausgaben), Fundstelle:
  S. 26–27 (Urteil und Massnahme, im Rentenregister ab 2023 sichtbar); S. 27–28, Gleichungen 3.2 bis 3.4 (Abgänge
  mit Sterblichkeit und Ende beim Referenzalter).
- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten nach Rententyp und Wohnsitz), Fundstelle: Würfel
  px-x-1305000000_101, Rententyp «Witwer/Witwe», Geschlecht «Mann», Anzahl Renten und Rentensumme 2019 bis 2025.
- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 24 Abs. 2; Art. 34 Abs. 5 (Minimalrente, für die Umrechnung in
  Minimalrenten).
- `bsv_fp_24078_2026` (BSV, Finanzperspektiven zur Änderung des AHVG 24.078, Stand 9.12.2026), Fundstelle: Tabellen S. 1 und S. 4 der
  Zählung im Fuss, Spalte «Kapital in % der Ausgaben», 2040; zum Vergleich `bsv_fp_2026_geltende_ordnung`, Blatt «Referenzszenario», Zelle V27.

**Verworfene Alternativen:**

- Witwerrenten nach Alter wie das BSV: ohne die Einzeldaten von STATPOP und Rentenregister nicht möglich.
- Witwerrenten nur mit dem Treiber der Todesfälle, ohne Zusatzbestand: verfehlte den Anstieg seit 2022 dauerhaft.
- Halbe oder doppelte Abgangsrate (1/24, 1/6) im Basisfall: Keine Quelle stützt sie besser als die Rechnung aus dem
  Alter der Väter; ihre Wirkung steht unten.

**Wirkung:** Mit der halben Abgangsrate (1/24) läge der Fonds 2040, 2070 und 2130 um 0,4, 3,0 und 13,9 Prozentpunkte
einer Jahresausgabe tiefer, mit der doppelten (1/6) um 0,5, 2,6 und 9,4 Punkte höher; das Umlageergebnis ändert sich
um höchstens 0,1 Punkte (Methodenbericht, Kapitel «Unklarheiten und Streitpunkte», Tabelle «Wirkung der
Alternativen»; gerechnet von `uv run ahv build-docs`).

**Im Modell:** Parameter `widower_level_before_ruling_switzerland`, `widower_level_before_ruling_abroad`,
`widower_ruling_inflow`, `widower_ruling_exit_rate`, `widower_ruling_first_year`,
`widower_pension_sum_switzerland_start`, `widower_pension_sum_abroad_start`; die Annahmen tragen `set_by: KI (Claude)`
([Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)](Q-2-parameter.md#q-2-9)). Methodenbericht, Kapitel
«Leistungen», Abschnitt «Weitere Leistungen» (Gleichung `@eq-witwer-egmr`). Code:
`src/ahv_model/benefits/survivors.py`, Funktionen `survivor_and_child_pensions` und `stock_with_inflow`. Jahrestabelle,
Spalte
`widower_pensions_after_ruling`.

**Regler:** ja: `widower_ruling_inflow` (0 bis 5 Tausend Minimalrenten pro Jahr), `widower_ruling_exit_rate` (0,02 bis
0,5), `widower_level_before_ruling_switzerland` (0 bis 3,374), `widower_level_before_ruling_abroad` (0 bis 1,17),
`widower_ruling_first_year` (2015 bis 2131).

**Geprüft:** `tests/test_benefits_survivors.py`
(`test_stock_with_inflow_keeps_the_start_before_the_first_year_then_adds_and_loses`,
`test_the_widowers_after_the_ruling_grow_towards_inflow_over_exit_rate`); `tests/test_drift.py`
(`test_drift_by_pension_item`). Nachrechnung von $z$ im Parameter `widower_ruling_inflow`:
$z = (E_{2025} - E_{2022} \cdot (11/12)^3) / (1 + 11/12 + (11/12)^2)$.

**Festgelegt von:** der KI (Claude).

<a id="c-2-4"></a>

## C-2.4 Hinterlassenenrenten im Ausland

**Frage:** Womit wachsen die Witwen- und Witwerrenten an Personen mit Wohnsitz im Ausland?

**Entscheid:** Sie folgen der Zahl der Altersrenten im Ausland des anderen Geschlechts mal der Sterberate dieses
Geschlechts in der Schweiz ab dem Referenzalter der hinterbliebenen Person.

1. Witwenrenten im Ausland: Zahl der Altersrenten der Männer im Ausland mal die Sterberate der Männer ab dem
   Referenzalter der Frauen ihres Jahrgangs; Witwerrenten umgekehrt.
2. Bei Reglern auf dem Referenzalter hängt der Treiber über die Zahl der Altersrenten im Ausland am Referenzalter
   der verstorbenen Person. Im Basisfall wirkt das nicht.
3. Ein Treiber über die Bevölkerung ab der Grenze ist ein offener Punkt für die Reformmodule, nicht Teil des
   Basisfalls.

**Begründung:** Personen im Ausland fehlen in der Bevölkerung des BFS, und den Würfel nach Alter gibt es nur für den
Wohnsitz Schweiz. Nach Einzelalter stehen die Renten im Ausland in einem Auszug des Rentenregisters, den das BSV dem Code seines
Basismodells beilegt. Das Modell nutzt diese Daten nicht, weil ihre Weitergabe nicht geklärt ist, und zählt die Todesfälle im Ausland
darum nicht nach Alter. Was das Modell kennt, ist die Zahl der Altersrenten im Ausland je Geschlecht
([Entscheid C-6.1 (Verhältnis zu den Renten in der Schweiz)](C-6-renten-im-ausland.md#c-6-1)). Neue Witwenrenten im
Ausland entstehen vor allem aus Todesfällen dieser Rentner. Ihre Sterblichkeit ist unbekannt; das Modell nimmt jene
der Wohnbevölkerung desselben Geschlechts ab derselben Grenze wie in der Schweiz (Art. 24b AHVG).

Die Grenze ist offen ausgewiesen. In der Schweiz kennt das Modell Bevölkerung und Todesfälle nach Alter und setzt die
Grenze der hinterbliebenen Person. Im Ausland folgt der Treiber der Zahl der Altersrenten des verstorbenen
Geschlechts, und diese Zahl sinkt mit einem höheren Referenzalter dieses Geschlechts. Ein Regler auf dem Referenzalter
der Männer senkt darum die Witwenrenten im Ausland, obwohl das Gesetz die Witwenrente nicht an das Alter des Mannes
knüpft. Im Basisfall gibt es keinen solchen Regler, und der Treiber bleibt. Ein Umbau über die Bevölkerung ab der
Grenze gehört zu den Reformmodulen, weil erst dort Regler auf dem Referenzalter zum Gegenstand werden
([Entscheid L-1.4 (Geltende Ordnung ohne Reformen)](L-1-szenarien-und-rechtsstand.md#l-1-4)). Das steht als
Streitpunkt im Kapitel «Unklarheiten und Streitpunkte»
([Entscheid L-3.4 (Unklarheiten und Streitpunkte)](L-3-sensitivitaet-und-unsicherheit.md#l-3-4)).

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 24b (Zusammentreffen von Hinterlassenen- und Altersrente).
- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten nach Rententyp und Wohnsitz), Fundstelle: Würfel
  px-x-1305000000_101, Rententyp «Witwer/Witwe», Wohnsitzstaat «Ausland», Rentensumme 2025 (Startwerte).
- `bfs_ahv_renten_alter` (BFS, AHV-Renten in der Schweiz nach Alter), Fundstelle: Hinweis im Quellenverzeichnis: nur
  Wohnsitz Schweiz, kein Würfel nach Alter für Renten im Ausland.
- `bsv_basismodell_2025_code` (BSV, Code zum Basismodell), Fundstelle: Ordner data/input. Nur als Verweis, ohne Zahl daraus.

**Verworfene Alternativen:**

- Todesfälle unter dem Referenzalter wie in der Schweiz: Für das Ausland fehlt die Bevölkerung, und das Alter der
  Beziehenden nutzt das Modell nicht (siehe Begründung).
- Treiber über die Bevölkerung ab der Grenze schon im Basisfall: Im Basisfall gleich wirksam; der Umbau betrifft nur
  Regler auf dem Referenzalter und gehört zu den Reformmodulen.

**Wirkung:** Im Basisfall keine. Mit dem Referenzalter der Männer 67 ab 2030 änderten sich die Witwenrenten 2032 um
−133 Mio. Franken (−6,1 Prozent) und 2040 um −138 Mio. Franken (−5,5 Prozent), allein über den Teil im Ausland
(Methodenbericht, Kapitel «Unklarheiten und Streitpunkte», Abschnitt «Treiber der Hinterlassenen-, Kinder- und
Zusatzrenten»; gerechnet von `uv run ahv build-docs`). In der Rückrechnung ist der Teil der Witwen im Ausland der
grösste Posten der Drift in Franken: Ihr Bestand wuchs 2015–2025 stärker als ihr Treiber (Kapitel «Validierung»).

**Im Modell:** Parameter `widow_pension_sum_abroad_start`, `widower_pension_sum_abroad_start`,
`widower_level_before_ruling_abroad`; die Zahl der Altersrenten im Ausland aus
[Entscheid C-6.1 (Verhältnis zu den Renten in der Schweiz)](C-6-renten-im-ausland.md#c-6-1). Code:
`src/ahv_model/benefits/survivors.py`, Funktionen `survivor_and_child_pensions` und `death_rate_from`.

**Regler:** kein eigener; der Treiber folgt den Reglern der Renten im Ausland und dem Referenzalter.

**Geprüft:** `tests/test_benefits_survivors.py` (`test_death_rate_from_the_bound_counts_the_rest_of_the_ages`);
`tests/test_benefits_docs.py` (`test_variables_have_every_key_as_text`, mit den Variablen `widows_men_67_2032` und
`widows_men_67_2040`); `tests/test_drift.py` (`test_drift_by_pension_item`).

**Festgelegt von:** der KI (Claude).

<a id="c-2-5"></a>

## C-2.5 Treiber der Waisenrenten

**Frage:** Womit wachsen die Waisenrenten?

**Entscheid:** Die Waisenrenten folgen den Todesfällen von Frauen und Männern vom ersten Beitragsalter bis unter ein
festes Alter von 65 Jahren, unabhängig vom Referenzalter, in der Schweiz und im Ausland gemeinsam.

1. Das feste Alter ist ein Parameter mit Regler (`orphan_driver_age_limit`).
2. Die Grenze bestimmt nur das Wachstum der Waisenrenten, nicht ihren Stand 2025.

**Begründung:** Das Gesetz knüpft die Waisenrente an das Kind (Art. 25 AHVG): Anspruch hat ein Kind beim Tod des
Vaters oder der Mutter, bis 18 Jahre, in Ausbildung längstens bis zum vollendeten 25. Altersjahr. Wer eine
Waisenrente auslöst, hat meist Kinder unter 25 Jahren; das ist eine Frage des Alters der Eltern, nicht ihres
Referenzalters. Mit dem Referenzalter der verstorbenen Person als Grenze änderte ein Regler auf dem Referenzalter die
Waisenrenten, ohne dass sich am Anspruch der Kinder etwas ändert. Ein festes Alter vermeidet das. 65 Jahre ist das
Referenzalter der Männer nach dem Recht des Basisjahres; im Basisfall zählen damit dieselben Todesfälle der Männer
wie mit dem Referenzalter. Ohne obere Grenze zählten die Todesfälle der Hochbetagten mit, die keine Waisenrenten
auslösen. Der Würfel gibt die Waisenrenten nur für alle Wohnsitze zusammen; darum gilt ein Treiber für die Schweiz
und das Ausland.

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 25 Abs. 1 und 5, S. 18 (Anspruch des Kindes, längstens bis zum
  vollendeten 25. Altersjahr).
- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten nach Rententyp und Wohnsitz), Fundstelle: Würfel
  px-x-1305000000_101, Rententypen «Waise (Vater)», «Waise (Mutter)» und «Waise (doppelt)», Wohnsitzstaat «Total»,
  Rentensumme 2025.

**Verworfene Alternativen:**

- Todesfälle bis unter das Referenzalter der verstorbenen Person: Ein Regler auf dem Referenzalter änderte die
  Waisenrenten ohne Grund im Gesetz.
- Todesfälle ohne obere Altersgrenze: Todesfälle der Hochbetagten lösen keine Waisenrenten aus.
- Festes Verhältnis zu einer Bezugsbevölkerung (Personen unter 25 Jahren): Waisenrenten entstehen aus Todesfällen der
  Eltern, nicht aus der Zahl der Jungen.
- Zu- und Abgang je Alter wie das BSV: Der Würfel gibt die Waisenrenten nicht nach Alter.

**Wirkung:** Mit 60 Jahren als Grenze läge der Fonds 2040, 2070 und 2130 um 0,1, 0,1 und 0,3 Prozentpunkte einer
Jahresausgabe tiefer, mit 70 Jahren um 0,2, 0,4 und 1,2 Punkte tiefer; das Umlageergebnis ändert sich gerundet nicht
(Methodenbericht, Kapitel «Unklarheiten und Streitpunkte», Tabelle «Wirkung der Alternativen»; gerechnet von
`uv run ahv build-docs`). In der Rückrechnung steigen die Waisenrenten im Modell, in der Statistik sinken sie: Drift
+1,65 ± 0,25 Prozentpunkte je Jahr Horizont (Kapitel «Validierung», Tabelle der Drift je Posten, ebenfalls von
`uv run ahv build-docs`; alle Posten in
[Entscheid C-2.9 (Drift der Hinterlassenen- und Kinderrenten)](C-2-hinterlassenen-und-kinderrenten.md#c-2-9)). Ein
Bestand aus den Todesfällen vieler Jahre folgt einem Treiber aus den Todesfällen eines Jahres nur ungefähr.

**Im Modell:** Parameter `orphan_driver_age_limit` (Annahme, `set_by: KI (Claude)`), `orphan_pension_sum_start`,
`contribution_first_age`. Code: `src/ahv_model/benefits/survivors.py`, Funktionen `survivor_and_child_pensions` und
`deaths_between`; `src/ahv_model/benefits/drivers.py`, Funktion `scaled_with`.

**Regler:** ja, `orphan_driver_age_limit` (50 bis 75 Jahre).

**Geprüft:** `tests/test_benefits_model.py` (`test_orphan_pensions_follow_the_deaths_below_a_fixed_age`);
`tests/test_rules_across_modules.py` (`test_a_higher_reference_age_of_men_moves_the_widowers_and_keeps_the_orphans`:
ein Lauf mit dem Referenzalter der Männer 67 ab 2030 lässt die Waisenrenten gleich); `tests/test_drift.py`
(`test_drift_by_pension_item`).

**Festgelegt von:** der KI (Claude).

<a id="c-2-6"></a>

## C-2.6 Treiber der Kinderrenten

**Frage:** Womit wachsen die Kinderrenten zu den Altersrenten?

**Entscheid:** Die Kinderrenten im Ausland folgen der Zahl der Altersrenten im Ausland mal dem Anteil der Personen unter 25
Jahren an der Wohnbevölkerung. In der Schweiz zählt das Modell die Kinder der Rentnerinnen und Rentner.

1. Die Zählung in der Schweiz und die Wirkung einer Reform auf alle Kinderrenten regelt
   [Entscheid C-2.10](C-2-hinterlassenen-und-kinderrenten.md#c-2-10).
2. Die Altersgrenze der Kinderrenten ist der amtliche Wert von 25 Jahren (`child_pension_age_limit`).

_Gilt ab Version 2.0._ Vorher galt der Treiber des Auslands auch in der Schweiz.

**Begründung:** Wer eine Altersrente bezieht, hat für jedes Kind, das beim eigenen Tod eine Waisenrente beanspruchen
könnte, Anspruch auf eine Kinderrente (Art. 22ter AHVG); sie läuft bis 18 Jahre, in Ausbildung längstens bis zum
vollendeten 25. Altersjahr (Art. 25 Abs. 5 AHVG). Die Zahl der Kinderrenten wächst darum mit der Zahl der
Altersrentnerinnen und Altersrentner und mit dem Anteil, der noch Kinder in diesem Alter hat. In der Schweiz folgt dieser Anteil
aus den Geburten nach Alter der Eltern. Für das Ausland gibt es keine solchen Zahlen. Der Anteil der Personen unter 25 Jahren an
der Bevölkerung ist dort die nächste Grösse, die das Modell kennt; er bildet ab, dass weniger Geburten weniger Kinderrenten
bedeuten. Schweiz und Ausland sind getrennt, weil die Zahl der Altersrenten im Ausland eigenen Regeln folgt
([Entscheid C-6.1 (Verhältnis zu den Renten in der Schweiz)](C-6-renten-im-ausland.md#c-6-1)).

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 22ter (Kinderrente); Art. 25 Abs. 5, S. 18 (längstens bis zum
  vollendeten 25. Altersjahr).
- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten nach Rententyp und Wohnsitz), Fundstelle: Würfel
  px-x-1305000000_101, Rententypen «Zusatzrente für Kinder (Vater)» und «Zusatzrente für Kinder (Mutter)»,
  Wohnsitzstaat «Schweiz» und «Ausland», Rentensumme 2025.

**Verworfene Alternativen:**

- Festes Verhältnis zu den Personen unter 25 Jahren: Kinderrenten hängen an Altersrentnerinnen und Altersrentnern,
  nicht an allen Jungen; mit der Alterung wüchse die Zahl der Rentner, ohne dass der Treiber es sieht.
- Kinder nach dem Alter der Eltern zählen wie in der Schweiz: Für das Ausland fehlen die Geburten nach Alter der Eltern.
- Trend des Verhältnisses 2015–2025:
  [Entscheid C-2.9 (Drift der Hinterlassenen- und Kinderrenten)](C-2-hinterlassenen-und-kinderrenten.md#c-2-9).

**Wirkung:** In der Rückrechnung wachsen die Kinderrenten in der Statistik noch etwas stärker als im Modell. Kinder- und
Zusatzrenten zusammen driften um −0,29 ± 0,07 Prozentpunkte je Jahr Horizont, mit dem Treiber des Auslands auch in der Schweiz waren es
bis Version 1.0 −1,88 (Methodenbericht, Kapitel
«Validierung», Tabelle der Drift je Posten; gerechnet von `uv run ahv build-docs`, alle Posten in
[Entscheid C-2.9 (Drift der Hinterlassenen- und Kinderrenten)](C-2-hinterlassenen-und-kinderrenten.md#c-2-9)). Je 100
Altersrenten gab es 2015 1,10 und 2025 1,35 Kinderrenten. Der Anteil der Kinder an der Bevölkerung erklärt das nicht, die
spätere Vaterschaft schon. Darum gilt in der Schweiz [Entscheid C-2.10](C-2-hinterlassenen-und-kinderrenten.md#c-2-10).
Geldmässig sind die Kinderrenten klein, unter einem Prozent der Ausgaben 2025 (Kapitel «Validierung»).

**Im Modell:** Parameter `child_pension_age_limit`, `child_pension_sum_switzerland_start`,
`child_pension_sum_abroad_start`. Code: `src/ahv_model/benefits/survivors.py`, Funktion
`survivor_and_child_pensions`; `src/ahv_model/benefits/drivers.py`, Funktionen `population_between` und
`scaled_with`.

**Regler:** ja, `child_pension_age_limit` (18 bis 30 Jahre; amtlicher Wert 25), als Reformhebel.

**Geprüft:** `tests/test_benefits_model.py` (`test_children_pensions_follow_the_old_age_pensions_times_the_share_of_the_young`);
`tests/test_drift.py` (`test_drift_by_pension_item`).

**Festgelegt von:** der KI (Claude). Die Altersgrenze steht im Gesetz.

<a id="c-2-7"></a>

## C-2.7 Zusatzrenten für Ehepartner

**Frage:** Was geschieht mit den Zusatzrenten für Ehepartner?

**Entscheid:** Die Zusatzrenten für Ehepartner laufen aus, ihre Summe in Minimalrenten sinkt jedes Jahr um 10,76
Prozent, den mittleren Rückgang ihrer Zahl 2015 bis 2025.

1. $X(t) = X(2025) \cdot (1 - r)^{t - 2025}$ mit $r$ = 0,107624.

**Begründung:** Die 10. AHV-Revision (Änderung des AHVG vom 7.10.1994, in Kraft seit 1.1.1997) hat die Zusatzrente
für die Ehefrau in der AHV aufgehoben. Ihre Schlussbestimmungen (Bst. e) heben die untere Altersgrenze der Ehefrau
nach dem alten Recht, 55 Jahre, jedes Kalenderjahr um ein Jahr an und lassen diese Zusatzrenten so auslaufen.
Seither gibt es eine Zusatzrente in der AHV nur noch nach Art. 22bis Abs. 1 AHVG: Wer bis zum Anspruch auf die
Altersrente eine Zusatzrente der Invalidenversicherung bezog, erhält sie weiter, bis der Ehegatte selbst eine Alters-
oder Invalidenrente erwirbt. Neue Fälle entstehen also nur noch aus der Invalidenversicherung, und jeder Fall läuft
nur bis zur eigenen Rente des Ehegatten. Die Zahl der Renten sinkt seit Jahren: Die Abgänge überwiegen die Zugänge.
Ein Treiber aus der Bevölkerung passt darum nicht, die Renten laufen aus. Den Rückgang misst das Modell an der Zahl
der Renten im Würfel der AHV-Statistik: 32’616 (2015) und 10’445 (2025), also
$r = 1 - (10’445 / 32’616)^{1/10}$ = 0,107624. Bei diesem Rückgang halbiert sich der Bestand etwa alle sechs Jahre
(Rechnung aus dem Parameter). Das Modell wendet den Rückgang der Zahl auf die Summe in Minimalrenten an, nimmt also
an, dass die Höhe je Fall der Minimalrente folgt.

**Quellen:**

- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten nach Rententyp und Wohnsitz), Fundstelle: Würfel
  px-x-1305000000_101, Rententyp «Zusatzrente für Ehepartner», Wohnsitzstaat «Total», Anzahl Renten 2015 und 2025,
  Rentensumme 2025.
- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 22bis Abs. 1, S. 15 (eine Zusatzrente der Invalidenversicherung läuft
  mit der Altersrente weiter, bis der Ehegatte selbst eine Alters- oder Invalidenrente erwirbt);
  Schlussbestimmungen der Änderung vom 7. Oktober 1994 (10. AHV-Revision), Bst. e, S. 79 («Aufhebung der Zusatzrente
  für die Ehefrau in der AHV»: untere Altersgrenze von 55 Jahren steigt jedes Kalenderjahr um ein Jahr).

**Verworfene Alternativen:**

- Treiber aus Bevölkerung oder Altersrenten: Neue Fälle entstehen nur noch aus der Invalidenversicherung, und der
  Bestand sinkt; ein Treiber, der mit Bevölkerung oder Altersrenten wächst, liefe in die falsche Richtung.
- Rückgang der Summe in Minimalrenten statt der Zahl: Die Summe sank schneller, weil die Höhe je Fall in Minimalrenten
  sank; die Zahl ist die Grösse, die das Auslaufen misst.

**Wirkung:** Klein: Die Zusatzrenten sind unter einem Prozent der Ausgaben 2025 und gehen weiter zurück. In der
Rückrechnung sinken sie in der Statistik schneller als im Modell (Drift +2,83 ± 0,27 Prozentpunkte je Jahr Horizont;
Methodenbericht, Kapitel «Validierung», Tabelle der Drift je Posten; gerechnet von `uv run ahv build-docs`, alle
Posten in [Entscheid C-2.9 (Drift der Hinterlassenen- und Kinderrenten)](C-2-hinterlassenen-und-kinderrenten.md#c-2-9)).
Weil der Rückgang am Zeitraum 2015–2025 selbst gemessen ist, prüft die Rückrechnung die Zahl nicht unabhängig.

**Im Modell:** Parameter `spouse_supplement_sum_start`, `spouse_supplement_decline` (Annahme, `set_by: KI (Claude)`).
Code: `src/ahv_model/benefits/survivors.py`, Funktionen `running_off` und `survivor_and_child_pensions`.

**Regler:** ja, `spouse_supplement_decline` (0 bis 0,5 pro Jahr).

**Geprüft:** `tests/test_benefits_survivors.py` (`test_running_off_loses_the_same_share_every_year`);
`tests/test_drift.py` (`test_drift_by_pension_item`).

**Festgelegt von:** der KI (Claude).

<a id="c-2-8"></a>

## C-2.8 Todesfälle im Treiber

**Frage:** Wie misst das Modell die Todesfälle, an denen die Treiber der Hinterlassenenrenten hängen?

**Entscheid:** Die Todesfälle eines Treibers sind die erwarteten Todesfälle des Jahres, Sterbewahrscheinlichkeit mal
Bevölkerung am Jahresende, vom ersten Beitragsalter bis unter die Grenze, mit dem Anteil des Altersjahres unter der
Grenze.

1. $D^{\text{H}}_s(t) = \sum_{a \ge a^B(t)} q_s(a, t)\,P_s(a, t)\,\min\bigl(1, \max(0, a^G - a)\bigr)$.
2. Das erste Beitragsalter $a^B(t)$ gilt je Jahr wie im Erwerb (18 Jahre,
   [Entscheid B-2.3 (Erstes beitragspflichtiges Alter)](B-2-erwerbstaetige.md#b-2-3)).
3. Die Sterberate ab der Grenze, für die Renten im Ausland, ist
   $m_s(t) = \sum_a q_s(a,t)\,P_s(a,t)\,(1 - \lambda) / \sum_a P_s(a,t)\,(1 - \lambda)$ mit
   $\lambda = \min(1, \max(0, a^G - a))$.

**Begründung:** Die erwarteten Todesfälle entstehen aus denselben Grössen wie die Bevölkerung: der
Sterbewahrscheinlichkeit und dem Bestand der Demografie. Sie bestehen darum in jedem Jahr der Projektion und auch in
der Rückrechnung, ohne Bruch zwischen Vergangenheit und Zukunft. Beobachtete Todesfälle gäbe es nur bis 2025. Die
Rückrechnung rechnet mit der beobachteten Lebenserwartung jedes Jahres, damit der Treiber auch den Rückgang der
Sterblichkeit 2015–2025 zeigt. Am 31. Dezember liegt das genaue Alter der Personen des Alters $a$ zwischen $a$ und
$a + 1$. Bei gleichmässiger Verteilung ist $\min(1, \max(0, a^G - a))$ der Anteil, der noch unter der Grenze liegt;
bei einer Grenze von 64,25 Jahren zählt das Alter 64 zu einem Viertel. Die untere Grenze ist das erste Beitragsalter,
wie im Erwerb: Ein Modul, das das erste Beitragsalter verschiebt, verschiebt es so auch hier.

**Quellen:** keine eigene amtliche Quelle; die Grössen kommen aus der Demografie (Sterbewahrscheinlichkeiten und
Bevölkerung, Kapitel «Demografie» des Methodenberichts) und aus `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 3 Abs. 2
Bst. a, S. 4 (erstes beitragspflichtiges Alter).

**Verworfene Alternativen:**

- Festes Verhältnis zu einer Bezugsbevölkerung (Personen statt Todesfälle): sieht den Rückgang der Sterblichkeit
  nicht, und Hinterlassenenrenten entstehen aus Todesfällen.
- Beobachtete Todesfälle des BFS: gibt es nur für die Vergangenheit; Rückrechnung und Projektion rechneten
  verschieden.
- Ganze Altersjahre an der Grenze: Bei den Grenzen der Frauen der Jahrgänge 1961 bis 1963 (64,25 bis 64,75 Jahre)
  zählte ein ganzes Altersjahr falsch.

**Wirkung:** in Worten: Der Treiber folgt der Sterblichkeit der Demografie. Wer die Lebenserwartung oder ihren
Rückgang verstellt, verändert auch die Hinterlassenenrenten. Die Witwenrenten in der Schweiz folgen den Todesfällen
eines Jahres, nicht den aufgelaufenen Fällen; der Bestand schwankt im Modell mit der Sterblichkeit eines Jahres.

**Im Modell:** Parameter `contribution_first_age`; Sterblichkeit und Bevölkerung aus der Demografie. Methodenbericht,
Kapitel «Leistungen», Abschnitt «Weitere Leistungen» (Gleichung `@eq-treiber-hinterlassene`). Code:
`src/ahv_model/benefits/survivors.py`, Funktionen `deaths_between` und `death_rate_from`;
`src/ahv_model/benefits/drivers.py`, Funktion `population_between`.

**Regler:** kein eigener; der Treiber folgt den Reglern der Sterblichkeit (Demografie) und des ersten Beitragsalters.

**Geprüft:** `tests/test_benefits_survivors.py` (`test_deaths_between_count_the_ages_below_the_bound_by_their_share`,
`test_death_rate_from_the_bound_counts_the_rest_of_the_ages`); `tests/test_benefits_other.py`
(`test_population_between_leaves_out_the_ages_below_the_first_age`,
`test_population_between_counts_three_quarters_of_age_64_for_bound_64_75`); `tests/test_rules_across_modules.py`
(`test_the_first_age_of_the_deaths_may_change_by_year`: mit dem ersten Beitragsalter 18 und dann 20 gilt die Grenze
je Jahr).

**Festgelegt von:** der KI (Claude).

<a id="c-2-9"></a>

## C-2.9 Drift der Hinterlassenen- und Kinderrenten

**Frage:** Was gilt, wenn die Rückrechnung zeigt, dass ein Posten der Hinterlassenen- oder Kinderrenten von seinem
Treiber abweicht?

**Entscheid:** Die Treiber stehen vor dem Test an der Rückrechnung fest und bleiben, wie die Rückrechnung auch
ausfällt, und die Drift jedes Postens wird offen ausgewiesen.

1. Ein Treiber ändert sich nur aus Gründen des Gesetzes, nie wegen der Drift.
2. Die Drift je Posten ist die Steigung des Verhältnisses Modell ohne Kalibrierungsfaktor zur Statistik über den
   Horizont der rollierenden Rückrechnung.

**Begründung:** Die Vergangenheit prüft das Modell, sie eicht es nicht
([Entscheid V-1.3 (Die Vergangenheit prüft, sie eicht nicht)](V-1-grundsaetze.md#v-1-3)). Ein Treiber, den man nach
der Rückrechnung wählt, etwa der Trend des Verhältnisses zur Bezugsgrösse 2015–2025, trifft die Rückrechnung per Bau
und prüft nichts. Ein Treiber aus Gesetz und Demografie dagegen macht eine Aussage, die an der Vergangenheit
scheitern kann. Darum stehen die Treiber fest, bevor die Rückrechnung je Posten läuft, und die Abweichungen stehen
offen im Bericht. Aus Gründen des Gesetzes bestimmt ist die Grenze der hinterbliebenen Person
([Entscheid C-2.1 (Treiber der Witwenrenten)](C-2-hinterlassenen-und-kinderrenten.md#c-2-1)).

Die Rückrechnung zeigt: Witwen-, Waisen- und Zusatzrenten driften deutlich, die Kinderrenten wenig und die ordentlichen Renten zusammen
kaum. Bei den Witwen kommt die Drift vom Teil im Ausland (frühere Gastarbeiter, deren Jahrgänge jetzt
verwitwen), in der Schweiz ist sie kleiner und geht in die andere Richtung
([Entscheid C-2.1 (Treiber der Witwenrenten)](C-2-hinterlassenen-und-kinderrenten.md#c-2-1)). Waisen-, Kinder- und Zusatzrenten sind je unter einem Prozent der Ausgaben 2025. Der Kalibrierungsfaktor
skaliert alle Renten gemeinsam; ein eigener Faktor je Posten widerspräche der Regel von höchstens einem Faktor je
Modul ([Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4)).

**Quellen:** keine amtliche Quelle für die Regel; Grundlage ist die Rückrechnung gegen die AHV-Statistik
(`bfs_ahv_renten_wohnsitz_staatsangehoerigkeit`, Würfel px-x-1305000000_101, Rentensummen im Dezember 2015 bis 2025)
und gegen die Betriebsrechnungen (`bsv_svs_2026_ahv_finanzen`, Blatt «AHV_AVS_2.2»).

**Verworfene Alternativen:**

- Treiber als Trend des Verhältnisses 2015–2025 bis 2040: träfe die Rückrechnung per Bau und prüfte nichts.
- Treiber nachjustieren, bis die Drift klein ist: eine Eichung an der Vergangenheit.
- Eigener Kalibrierungsfaktor je Posten: höchstens ein Faktor je Modul.

**Wirkung:** Steigung des Verhältnisses Modell ohne Faktor zur Statistik in Prozentpunkten je Jahr Horizont, mit dem
gewöhnlichen Standardfehler: Hinterlassenenrenten −0,77 ± 0,18 (Witwen −1,09 ± 0,18, Witwer +0,23 ± 0,18, Waisen
+1,65 ± 0,25), Kinder- und Zusatzrenten −0,29 ± 0,07 (Zusatzrenten +2,83 ± 0,27), ordentliche Renten zusammen
+0,05 ± 0,01. Verglichen wird das Mittel zweier Dezember, wie das Modell ein Jahr zählt
([Entscheid C-5.8](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-8)) (Methodenbericht, Kapitel «Validierung», Tabelle der Drift je Posten; gerechnet von
`uv run ahv build-docs` aus den Läufen `parameters/scenarios/rueckrechnung_2015.yaml` bis `rueckrechnung_2023.yaml`).
Der Standardfehler nimmt die 30 Punkte als unabhängig und unterschätzt die Unsicherheit darum.

**Im Modell:** Code: `src/ahv_model/back_calculation.py`, Funktionen `drift_by_pension_item` und
`calibration_ratios`; Läufe der rollierenden Rückrechnung
([Entscheid V-2.5 (Rollierende Rückrechnung)](V-2-rueckrechnung-2015-bis-2025.md#v-2-5)).

**Regler:** nein; das ist eine Regel des Vorgehens, keine Annahme mit einem Wert.

**Geprüft:** `tests/test_drift.py` (`test_drift_by_pension_item`, `test_drift_of_made_up_pensions`,
`test_the_sum_of_a_year_from_two_decembers`,
`test_december_sums_cover_the_years_of_the_cube`, `test_the_four_types_add_up_to_the_total_in_every_year`).

**Festgelegt von:** der KI (Claude).

<a id="c-2-10"></a>

## C-2.10 Kinderrenten nach dem Alter von Eltern und Kindern

**Frage:** Wie viele Kinder von Altersrentnerinnen und Altersrentnern haben künftig Anspruch auf eine Kinderrente, auch bei einem anderen Referenzalter?

**Entscheid:** Das Modell zählt die Kinder mit Anspruch aus den Geburten nach Alter der Väter und der Mütter. Ihre Zahl
treibt die Kinderrenten in der Schweiz und die Wirkung von Reformen auf alle Kinderrenten.

1. Ein Kind zählt, wenn der Elternteil das Referenzalter erreicht hat: bis 17 Jahre ganz, danach mit dem Anteil in
   Ausbildung bis zur Altersgrenze.
2. Der Anteil in Ausbildung ist 80 Prozent mit 18 Jahren und sinkt je Altersjahr um 16 Prozent.
3. Künftig bleiben die Geburtenziffern der Väter auf dem Mittel der letzten fünf Jahre, im Verhältnis zu allen Geburten.
4. Im Ausland gibt es keine Geburten nach Alter der Eltern. Dort gilt weiter der Treiber von Entscheid C-2.6, nur die
   Wirkung einer Reform folgt der Schweiz.
5. Die Rente je Kind folgt in der Schweiz und im Ausland der Neurente der Männer. Es zählt die Neurente nach Beitragsjahren und
   Einkommen, ohne die Kürzung beim Vorbezug und ohne den Plafond der Ehepaare.

_Gilt ab Version 2.0._ Vorher galt der Treiber von Entscheid C-2.6 auch in der Schweiz, und die Rente je Kind folgte der Minimalrente.

**Begründung:** Je 100 Altersrenten gab es 2015 1,10 und 2025 1,35 Kinderrenten. Der Anteil der Jungen an der Bevölkerung
erklärt das nicht, die spätere Vaterschaft schon: Ab 41 Jahren hatten Väter 2007 11’231 Kinder und 2025 12’480. Aus den
Geburten folgt die Zahl der Kinder je Alter der Eltern, und diese Zählung trifft die Kinderrenten der Väter und der Mütter
2015 bis 2025 ohne Anpassung auf 1 bis 10 Prozent. Die meisten Kinder, die bis 2040 zählen, sind schon geboren.

Dieselbe Zählung zeigt, was ein höheres Referenzalter bewirkt. Knapp ein Viertel aller Kinder mit Anspruch hat einen
Elternteil im ersten Jahr nach dem Referenzalter. Bei 66 statt 65 Jahren fallen darum rund 23 Prozent der Kinderrenten
weg, vorher rechnete das Modell mit 3 Prozent. Ein Vorbezug ändert daran nichts, weil in dieser Zeit keine Kinderrente
fliesst. Auch die Altersgrenze wirkt stärker: 61 bis 69 Prozent der Kinder mit Anspruch sind 18 bis 24 Jahre alt.
Die Anteile in Ausbildung sind eine Annahme ohne amtliche Quelle. Im Basisfall ändern sie fast nichts, die Wirkung einer
tieferen Altersgrenze hängt aber daran.

Die Kinderrente ist nach Gesetz ein Anteil der Altersrente des Elternteils: 40 Prozent der Altersrente, die seinem
massgebenden Einkommen entspricht (Art. 35ter Abs. 1 AHVG). Der Plafond der Ehepaare und die Kürzung beim Vorbezug kommen in
dieser Bestimmung nicht vor. In der Schweiz sank die mittlere Kinderrente von 0,635 (2015) auf 0,607 Minimalrenten (2025). Neun
von zehn dieser Renten gehören Vätern. Darum folgt die Rente je Kind der Neurente der Männer, die im Modell bis 2040 um 3
Prozent sinkt.

*Was dagegen spricht.* Das BSV nennt, was die Aufhebung aller neuen Kinderrenten ab 2030 spart: 79 Mio. Franken im Jahr 2030, 264
Mio. im Jahr 2035 und 300 Mio. im Jahr 2040 (Preise 2025). Teilt man durch den Anteil der neuen Renten, kostet das Ganze 337, 333
und 318 Mio. Ohne Rentenanpassung sind das 16, 11 und 6 Prozent mehr als 2025. Das Modell rechnet mit 21, 35 und 33 Prozent,
der alte Treiber lag bei 10, 17 und 20 Prozent. Für das Modell spricht die Statistik: Von 2015 bis 2025 stieg die Zahl der Kinderrenten von Vätern
in der Schweiz um 50 Prozent, und 95 Prozent der Kinder, die 2035 zählen, sind schon geboren. Das BSV beschreibt nicht, wie es
rechnet. Offen ist auch, ob seine Zahl die Renten im Ausland enthält. Zählt sie nur die Schweiz, passt sie ab 2033 zum Modell.
Klären könnte das nur das BSV. Zwischen dem alten Treiber und der neuen Zählung liegen beim Fonds 2040 rund 0,8 und 2070 rund 2,6
Prozentpunkte einer Jahresausgabe.

**Quellen:**

- `bfs_geburten_alter_vater` (BFS, su-d-01.04.01.01), Lebendgeburten nach Alter des Vaters 2007 bis 2025.
- `bfs_eheliche_geburten_alter_vater` (BFS, su-d-01.04.01.01.28), eheliche Lebendgeburten 1991 bis 2006.
- `bfs_geburten_geburtenziffer` (BFS, je-d-01.04.01.01), Lebendgeburten nach Altersklasse der Mutter 1991 bis 2025.
- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, Würfel px-x-1305000000_101), Zusatzrenten für Kinder (Vater) und
  (Mutter), Schweiz, 2015 bis 2025, zum Vergleich.
- `ahvg_2026` (AHVG), Art. 22ter, Art. 25 Abs. 4 und 5, Art. 35ter Abs. 1, Art. 40 Abs. 3.
- `bsv_fp_24078_2026` (BSV, Finanzperspektiven zur Anpassung der Hinterlassenenrenten, Stand 9.12.2026), Blatt 6, Spalte (7)
  «Kinderrenten Aufhebung» mit Erläuterung.

**Verworfene Alternativen:**

- Treiber von Entscheid C-2.6 auch in der Schweiz: verfehlt das Wachstum seit 2015 und die Wirkung von Reformen.
- Sinkende Geburten älterer Väter: ihr Anteil an allen Geburten blieb 2021 bis 2025 bei 16 Prozent.
- Gleiche Zählung im Ausland: Daten zum Alter der Eltern fehlen.
- Die Rente je Kind bleibt in Minimalrenten gleich: widerspricht dem Gesetz und der Statistik. Der Fonds läge 2070 rund 0,4
  Prozentpunkte tiefer.
- Die Rente je Kind sinkt weiter wie seit 2015 (0,5 Prozent im Jahr): Sie fiele schneller als die Rente der Eltern, und das hat im Gesetz
  keinen Grund.

**Wirkung:** Etwas höhere Ausgaben, weil bis 2035 mehr Kinder Anspruch haben: 2030 35, 2040 54 und 2070 106 Mio. Franken mehr als mit
dem Treiber des Auslands. Der Fonds liegt 2040 um 0,8 und 2070 um 2,6 Prozentpunkte einer Jahresausgabe tiefer (Lauf mit
`child_pension_growth_by_births` = 0 zum Vergleich). Ein höheres Referenzalter und eine tiefere Altersgrenze sparen mehr als vorher.
Endet die Kinderrente ab 2030 mit 18 statt 25 Jahren, sinken die Ausgaben 2040 um 306 Mio. Franken, und der Fonds liegt 2040 um 3,4 und 2070 um
13,4 Punkte höher. Mit der früheren Regel waren es 137 Mio. Franken, 1,6 und 6,0 Punkte.

**Im Modell:** Tabellen `births_by_age_of_father` und `births_by_age_of_mother`. Parameter `education_share_at_18`,
`education_share_decline`, `child_pension_education_age`, `births_all_per_married_birth`,
`births_of_fathers_married_last_year`, `births_of_fathers_mean_years` und die Schalter `child_pension_growth_by_births`,
`child_pensions_by_parents_age` und `child_pension_follows_new_pension`. Gleichungen `@eq-kinder-bestand` bis `@eq-kinder-treiber` im Kapitel «Leistungen». Code
`src/ahv_model/benefits/children.py`.

**Regler:** nein; keine Stellgrössen einer Reform. Die Altersgrenze hat einen Regler
([Entscheid C-2.6 (Treiber der Kinderrenten)](C-2-hinterlassenen-und-kinderrenten.md#c-2-6)).

**Geprüft:** `tests/test_children.py`.

**Festgelegt von:** der KI (Claude).

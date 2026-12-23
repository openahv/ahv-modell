# B-3 Grenzgänger und Kurzaufenthalter

Teil von [B Erwerb und Beiträge](README.md#b-erwerb-und-beitraege). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Grenzgängerinnen, Grenzgänger und erwerbstätige
Kurzaufenthalter zahlen AHV-Beiträge, gehören aber nicht zur ständigen Wohnbevölkerung. Diese Entscheide legen fest,
wie sie ins Erwerbsvolumen kommen. Ihre späteren Renten im Ausland regelt [C-6](C-6-renten-im-ausland.md).

<a id="b-3-1"></a>

## B-3.1 Grenzgängerinnen und Grenzgänger

**Frage:** Wie kommen Grenzgängerinnen und Grenzgänger in die Beitragsbasis, und wie entwickelt sich ihre Zahl?

**Entscheid:** Ihre Zahl folgt bis 2055 den Szenarien des BFS und bleibt danach fest, und sie arbeiten im Mittel
gleich viele Vollzeitäquivalente und verdienen gleich viel wie die beitragspflichtigen Erwerbspersonen ihres
Geschlechts.

1. Erwerbsvolumen: $V_s(t) = \varphi_s(t)\,(\hat P^{\text{erw}}_s(t) + P^{\text{GG}}_s(t) + P^{\text{KA}}_s(t))$ mit
   den beitragspflichtigen Erwerbspersonen der Wohnbevölkerung $\hat P^{\text{erw}}_s$, den Grenzgängern
   $P^{\text{GG}}_s$, den Kurzaufenthaltern $P^{\text{KA}}_s$ und $\varphi_s$, den Vollzeitäquivalenten je
   beitragspflichtiger Erwerbsperson der Wohnbevölkerung.
2. Nach 2055 bleibt die Zahl von 2055 je Szenario und Geschlecht, als eigene Annahme mit Regler.

**Begründung:** Das BFS publiziert zu jedem Bevölkerungsszenario ein eigenes Szenario der ausländischen Grenzgängerinnen
und Grenzgänger, je Geschlecht und mit Stichtag am 31. Dezember. Das BSV nimmt dieselben Szenarien für die Renten im
Ausland. Eine amtliche Prognose liegt also vor; ein eigener Trend oder ein fester Anteil wäre eine eigene Annahme
neben einer amtlichen Zahl. Nach 2055 hält das Modell die Zahl fest
([Entscheid L-1.5 (Annahmen nach den amtlichen Horizonten)](L-1-szenarien-und-rechtsstand.md#l-1-5)).

Das Modell gibt ihnen die Vollzeitäquivalente je Person und das Einkommen je Vollzeitstelle der beitragspflichtigen Erwerbspersonen der
Wohnbevölkerung desselben Geschlechts. In Wirklichkeit verdienen sie etwas weniger. Nach der Volkswirtschaftlichen Gesamtrechnung erhielten sie und die Kurzaufenthalter 2025 je Person 81’200
Franken Arbeitnehmerentgelt, die übrigen Erwerbstätigen 94’300, also 14 Prozent mehr als sie. Die Vereinfachung bleibt, weil eine zweite sie fast aufhebt: Das Modell
gibt auch allen Altern denselben Lohn, obwohl Ältere mehr verdienen und ihr Anteil steigt. Beides zusammen ändert den Fonds 2040 um −0,5 und 2070 um +3,6 Prozentpunkte. Ihre Altersstruktur braucht das Modell dafür nicht. Weil ihr Einkommen 2025
im gemessenen AHV-pflichtigen Einkommen steckt, zählt nur ihr Wachstum: Wachsen sie gleich schnell wie die
Wohnbevölkerung, ändern sie die Beiträge nicht. Das Modell startet mit dem Szenario des BFS (417’592 Ende 2025), nicht mit der Messung (408’396,
provisorisch). Mit der Messung läge der Fonds 2040 um 0,2 und 2070 um 0,5 Prozentpunkte tiefer. Mehr zählt das Wachstum: 2025 waren es 1,2 Prozent mehr
Grenzgänger, das Szenario nimmt für 2026 2,5 Prozent an.

Auch das BSV zählt die Grenzgänger bei den Beiträgen mit und nimmt dafür dieselben Szenarien. Das schreibt es im August 2025, und der erläuternde Bericht zu AHV 2030
bestätigt es. Dazu passt das Wachstum von 2030 bis 2040: Mit den Grenzgängern wächst das
Erwerbsvolumen des Modells fast so schnell wie die Annahme des BSV, ohne sie deutlich langsamer. Offen bleibt, ob die Grenzgänger auch in den Vollzeitstellen stecken, aus denen
das BSV den Strukturfaktor schätzt ([Entscheid B-1.2 (Strukturfaktor je Geschlecht bis 2040)](B-1-loehne.md#b-1-2))
(Kapitel [«Unklarheiten und Streitpunkte»](../methodenbericht/unklarheiten.qmd#sec-weitere-unklarheiten)).

**Quellen:**

- `bfs_szenarien_2025_grenzgaenger` (BFS, Szenarien zur Entwicklung der ausländischen Grenzgänger/innen 2025–2055),
  Fundstelle: Szenario (Referenz, hoch, tief), Geschlecht, Jahre 2025 bis 2055, Stichtag 31. Dezember (Parameter
  `cross_border_commuters_men`, `cross_border_commuters_women`).
- `bsv_hintergrund_referenzalter_2026` (BSV, Methodik einer Referenzaltererhöhung), Fundstelle: S. 5, Fussnote 3 (das
  BSV nimmt diese Szenarien für die Renten im Ausland).
- `bsv_hintergrund_demografieszenarien_2025` (BSV, Demografieszenarien und Finanzperspektiven, 20.8.2025), Fundstelle: S. 1 (Grenzgänger bei der
  Schätzung der Erwerbstätigen), und `bsv_ahv2030_erlaeuternder_bericht_2026` (Erläuternder Bericht zu AHV 2030), S. 14 (rund 2500 Arbeitskräfte mehr im Jahr
  stützen die Beiträge).
- `bfs_bip_einkommensarten` (BFS, Volkswirtschaftliche Gesamtrechnung), Zeilen «D1» und «D1p», 2025: Arbeitnehmerentgelt, davon 36’115 Mio. Franken an die
  übrige Welt.
- `bfs_grenzgaengerstatistik` (BFS, Grenzgängerstatistik), 4. Quartal 2024 und 2025: beobachteter Bestand.

**Verworfene Alternativen:**

- Grenzgänger als fester Anteil von 2025: übergeht die eigenen Szenarien des BFS.
- Grenzgänger im Trend 2015 bis 2025 fortschreiben: eine eigene Prognose, obwohl eine amtliche vorliegt.
- Grenzgänger nach Alter: Das Szenario des BFS nennt kein Alter, und für die Beiträge braucht das Modell keines.

**Wirkung:** Im Referenzszenario sind es 417’592 Grenzgängerinnen und Grenzgänger 2025, 550’524 im Jahr 2040 und
657’305 im Jahr 2055 (Kapitel «Erwerb und Lohnsumme», erzeugt von `uv run ahv build-docs`). Bliebe ihre Zahl auf dem
Stand von 2025, lägen die Beiträge 2040 um 2,2 Prozent tiefer; verdienten sie je Vollzeitstelle 10 Prozent weniger, um
0,15 Prozent (2040) und 0,28 Prozent (2055) (Läufe in den Tests
`test_constant_cross_border_commuters_lower_the_contributions` und
`test_commuters_earning_ten_percent_less_lower_the_contributions`, `tests/test_labour_model.py`). Ihre Werte «tief» und
«hoch» des BFS ändern den Fonds 2130 um −161,7 und +192,0 Prozentpunkte einer Jahresausgabe (Kapitel «Unsicherheit»,
Tabelle der Sensitivität).

**Im Modell:** Parameter `cross_border_commuters_men`, `cross_border_commuters_women` (amtlich bis 2055),
`cross_border_commuters_men_after_2055`, `cross_border_commuters_women_after_2055` (Annahme); Gleichung
@eq-erwerbsvolumen im Kapitel «Erwerb und Lohnsumme»; Funktion `labour_volume` in `src/ahv_model/labour/income.py`.

**Regler:** ja, alle vier Parameter (je 0 bis 1’000’000 Personen).

**Geprüft:** `tests/test_labour_model.py`, Tests `test_cross_border_commuters_equal_the_cube_in_every_year`,
`test_commuters_growing_like_residents_give_the_contributions_without_them` und
`test_contributions_2025_do_not_depend_on_the_number_of_commuters`; `tests/test_labour_formulas.py`, Tests
`test_labour_volume_is_fte_per_person_times_residents_plus_non_residents` und
`test_cross_border_commuters_are_not_added_to_the_measured_income`.

**Festgelegt von:** der KI (Claude).

<a id="b-3-2"></a>

## B-3.2 Kurzaufenthalter

**Frage:** Wie zählen erwerbstätige Kurzaufenthalter, für die es kein Szenario gibt?

**Entscheid:** Ihre Zahl bleibt in allen Jahren auf dem Jahresmittel 2025 der Erwerbstätigenstatistik (rund 40’000), und
das Modell rechnet sie wie die Grenzgänger in Vollzeitäquivalente um.

**Begründung:** Kurzaufenthalter mit weniger als zwölf Monaten Aufenthalt zahlen Beiträge, gehören aber nicht zur
ständigen Wohnbevölkerung. Das BFS publiziert für sie keine Szenarien. Ohne amtliche Prognose ist der zuletzt
gemessene Wert die Annahme, die nichts Eigenes hinzufügt: 26’884 Männer und 12’881 Frauen im Jahresmittel 2025. Wie bei
den Grenzgängern gelten für sie die Vollzeitäquivalente je Person und das Einkommen der Wohnbevölkerung desselben
Geschlechts ([Entscheid B-3.1 (Grenzgängerinnen und Grenzgänger)](B-3-grenzgaenger-und-kurzaufenthalter.md#b-3-1)).

Zwei Vereinfachungen sind ausgewiesen. Wer zwölf Monate oder länger bleibt, zählt schon in der ständigen
Wohnbevölkerung; welcher Teil der Kurzaufenthalter das ist, ist nicht publiziert. Und die Zahl ist ein Jahresmittel,
während die übrigen Bestände am 31. Dezember zählen. Bei einer festen Zahl wirken beide kaum (siehe Wirkung).

**Quellen:**

- `bfs_ets_erwerbstaetige_aufenthaltsstatus` (BFS, Erwerbstätige nach Geschlecht, Nationalität und
  Aufenthaltsstatus), Fundstelle: Blatt «Jahreswerte», Zellen AJ29 (Kurzaufenthalter, 2025) und AJ42
  (Kurzaufenthalterinnen, 2025), in 1000.

**Verworfene Alternativen:**

- Kurzaufenthalter wachsen mit dem Erwerbsvolumen: eine Prognose ohne Quelle.
- Kurzaufenthalter weglassen: Sie zahlen Beiträge; ihr Einkommen steckt im Startwert.
- Trend 2015 bis 2025 fortschreiben (2015 rund 34’200 Männer und 14’900 Frauen, 2025 weniger): eine eigene Prognose aus
  zehn unruhigen Jahren.

**Wirkung:** Ganz ohne Kurzaufenthalter lägen die Beiträge 2040 um 0,07 Prozent und 2130 um 0,14 Prozent höher, weil
eine feste Zahl das Wachstum des Erwerbsvolumens leicht dämpft (Lauf im Test
`test_without_short_term_residents_contributions_are_a_little_higher`, `tests/test_labour_model.py`). Von 2025 bis 2040
tragen Grenzgänger und Kurzaufenthalter zusammen 1,56 Prozent zum Wachstum der Beiträge bei (Kapitel «Erwerb und
Lohnsumme», Zerlegung des Wachstums, erzeugt von `uv run ahv build-docs`).

**Im Modell:** Parameter `short_term_residents_men`, `short_term_residents_women` (Annahme); Gleichung
@eq-erwerbsvolumen im Kapitel «Erwerb und Lohnsumme»; Funktion `labour_volume` in `src/ahv_model/labour/income.py`.

**Regler:** ja, `short_term_residents_men` und `short_term_residents_women` (je 0 bis 100’000 Personen).

**Geprüft:** `tests/test_labour_model.py`, Test `test_without_short_term_residents_contributions_are_a_little_higher`;
`tests/test_labour_formulas.py`, Test `test_labour_volume_is_fte_per_person_times_residents_plus_non_residents`.

**Festgelegt von:** der KI (Claude).

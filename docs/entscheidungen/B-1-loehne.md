# B-1 Löhne

Teil von [B Erwerb und Beiträge](README.md#b-erwerb-und-beitraege). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Diese Entscheide legen fest, wie die Löhne in
die AHV-pflichtigen Einkommen kommen: das reale Lohnwachstum als Eingabe, der Strukturfaktor des BSV bis 2040 und die
Annahmen für Teuerung, Reallohn und Strukturfaktor nach 2040. Der Strukturfaktor ist der grösste Hebel des
Langfristteils und an zwei Stellen strittig.

<a id="b-1-1"></a>

## B-1.1 Reales Lohnwachstum als Eingabe

**Frage:** Welche Lohngrösse ist Eingabe des Modells: das nominale oder das reale Lohnwachstum?

**Entscheid:** Eingabe ist das reale Lohnwachstum, bis 2025 gemessen vom BFS und 2026 bis 2040 nach dem BSV, und das
nominale Wachstum rechnet das Modell aus Teuerung und Reallohn.

1. $g_L(t) = (1 + \pi(t))(1 + g_r(t)) - 1$ mit der Teuerung $\pi$ und dem realen Lohnwachstum $g_r$; der Lohnindex
   wächst mit $g_L$.
2. Reallohn und Teuerung sind in allen drei Szenarien gleich, wie beim BSV.

**Begründung:** Das BSV nennt in seinen exogenen Annahmen die Jahresteuerung und die «Veränderung Lohnindex real»
(0,4 Prozent 2026, 0,5 Prozent 2027, danach 0,6 Prozent). Das Modell übernimmt genau diese zwei Grössen. Stünde das
Nominallohnwachstum als Eingabe, senkte eine höhere Teuerung am Regler still den Reallohn; mit dem Reallohn als
Eingabe ändert die Teuerung die Nominallöhne mit, und die Kaufkraft der Löhne bleibt. Das ist die Logik, mit der
Fachleute eine Teuerungsannahme lesen.

Langfristig wachsen die realen Durchschnittslöhne etwa mit der Arbeitsproduktivität. Das ist die Begründung der
Annahme, nicht der Parameter: Gleich sind beide nur, wenn Lohnquote und Arbeitszeit konstant bleiben, und der Lohnindex
misst davon nur den Teil bei gleicher Struktur der Beschäftigung; den Rest trägt der Strukturfaktor
([Entscheid B-1.2 (Strukturfaktor je Geschlecht bis 2040)](B-1-loehne.md#b-1-2)). Für 2015 bis 2025 gelten die
gemessenen Reallöhne des Lohnindexes des BFS; sie dienen der Rückrechnung. Reallohn und Teuerung unterscheiden sich
zwischen den Szenarien nicht, weil das BSV sie in allen drei Szenarien gleich ansetzt
([Entscheid L-1.1 (Drei Szenarien des BFS)](L-1-szenarien-und-rechtsstand.md#l-1-1)).

**Quellen:**

- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen der Finanzperspektiven 2026), Fundstelle: S. 1, Tabelle
  «Exogene Annahmen, Indikatoren», Block «Alle Szenarien», Zeilen «Veränderung Lohnindex real» und «Jahresteuerung
  (Veränderung LIK)», Spalten 2026 bis 2040.
- `bfs_lohnindex_t39` (BFS, Lohnindex), Fundstelle: Blatt «2010-2025», Zellen L19 bis L29 (Reallöhne 2015 bis 2025).
- `bfs_lik_indexierungstabellen` (BFS, Landesindex der Konsumentenpreise), Fundstelle: Blatt «Index_y», Zellen M106
  bis M116 (Jahresteuerung 2015 bis 2025).

**Verworfene Alternativen:**

- Nominallohnwachstum als Eingabe: Eine höhere Teuerung am Regler senkte den Reallohn.
- Arbeitsproduktivität als Eingabe: gleich dem Reallohn nur bei konstanter Lohnquote und Arbeitszeit; das BSV nennt
  den Reallohn.

**Wirkung:** Ohne Wirkung auf den Basisfall: Mit den Werten des BSV ergibt die Formel 2030 ein Nominalwachstum von
1,606 Prozent (1,0 Prozent Teuerung und 0,6 Prozent Reallohn; Test
`test_nominal_wages_follow_inflation_and_real_wage_growth`, `tests/test_labour_model.py`). Die Regel wirkt nur an den
Reglern: Die Teuerung ändert die Nominallöhne, nicht die Reallöhne.

**Im Modell:** Parameter `real_wage_growth`, `inflation`; Gleichung @eq-lohnwachstum im Kapitel «Erwerb und
Lohnsumme»; Funktionen `nominal_wage_growth` und `index_from_growth` in `src/ahv_model/labour/income.py`.

**Regler:** ja, `real_wage_growth` (−3 bis +3 Prozent pro Jahr) und `inflation` (−2 bis +5 Prozent pro Jahr).

**Geprüft:** `tests/test_labour_formulas.py`, Tests `test_nominal_wage_growth_multiplies_inflation_and_real_growth` und
`test_index_from_growth_starts_at_one_and_ignores_growth_of_base_year`; `tests/test_labour_model.py`, Test
`test_nominal_wages_follow_inflation_and_real_wage_growth`; `tests/test_base_parameters.py`, Test
`test_parameter_equals_the_exogenous_assumptions_of_the_bsv`.

**Festgelegt von:** der KI (Claude).

<a id="b-1-2"></a>

## B-1.2 Strukturfaktor je Geschlecht bis 2040

**Frage:** Wie kommt die Veränderung der Lohnstruktur bis 2040 in die AHV-pflichtigen Einkommen?

**Entscheid:** Wie das BSV schlägt das Modell bis 2040 den veröffentlichten Strukturfaktor je Geschlecht auf die
Einkommen auf, gewichtet mit dem Anteil am AHV-pflichtigen Einkommen (Männer 64, Frauen 36 Prozent).

1. Der Strukturfaktor wächst je Geschlecht als Index und multipliziert das Einkommen je Vollzeitstelle.
2. Die Gewichte sind die Anteile am Einkommen 2023, dem letzten Jahr mit Beitragsdaten der AHV-Statistik.

**Begründung:** Der Lohnindex misst Löhne bei gleicher Struktur der Beschäftigung. Was er ausklammert, steigende
Qualifikation, mehr Erwerbsbeteiligung der Frauen in besser bezahlten Stellen, Verschiebungen zwischen Branchen, hebt
aber die Lohnsumme, auf der die Beiträge liegen. Das BSV schlägt darum einen Strukturfaktor auf die Entwicklung von
Beschäftigung und Löhnen auf, je Geschlecht und Szenario (Referenz: Männer 0,3, Frauen 0,6 Prozent pro Jahr). Das
Modell übernimmt diese Werte. Gewichtet mit den Anteilen der Geschlechter am AHV-pflichtigen Einkommen ergibt das
$0{,}64 \cdot 0{,}3 + 0{,}36 \cdot 0{,}6 = 0{,}408$ Prozent pro Jahr. Die Anteile teilen den Startwert 2025 auf die
Geschlechter auf und geben so den zwei Faktoren ihr Gewicht.

Das BSV beschreibt den Faktor in Worten: Er ist das geometrische Mittel der seit 2003 beobachteten Differenz zwischen dem Wachstum des Durchschnittslohns
je Geschlecht und jenem des Lohnindexes. Im Mai 2026 nannte es dafür rund 0,2 Prozent bei den Männern und 0,6 Prozent bei den Frauen, in den Annahmen vom Juli 0,3 und 0,6. Über alle hinweg
waren es in den letzten zwei Jahrzehnten 0,4 Prozent im Jahr, nach einer internen Schätzung.

Drei Punkte sind strittig, weil das BSV die Rechnung selbst nicht veröffentlicht; sie stehen im Kapitel
[«Unklarheiten und Streitpunkte»](../methodenbericht/unklarheiten.qmd#sec-streit-strukturfaktor):

- **Woran der Faktor gemessen ist.** Offen ist, ob an den Lohnbeiträgen oder an allen Beiträgen, ob die Grenzgänger in den Vollzeitstellen des
  Nenners stecken und ob der Faktor die Alterung und die steigende Erwerbsbeteiligung der Frauen enthält. Das zählt viel, denn das Modell
  zählt Grenzgänger und Erwerbsbeteiligung schon im Erwerbsvolumen. Stecken sie auch im Faktor, zählen sie doppelt. Teilt man das AHV-pflichtige Einkommen durch die
  Vollzeitstellen samt Grenzgängern, wie es das Modell tut, wuchs es von 2003 bis 2024 nur um 0,23 Prozent im Jahr schneller als der Lohnindex, ohne sie im Nenner um 0,38
  Prozent. Bei den Lohnbeiträgen allein sind es 0,41 Prozent (2013 bis 2025, eigene Rechnungen).
- **Gewichtung und Anwendung beim BSV.** Wie das BSV die zwei Faktoren gewichtet und anwendet, ist nicht publiziert. Rechnet man aus den Tabellen des BSV zurück (Wachstum der Beiträge geteilt
  durch die Annahmen zu Vollzeitäquivalenten und Reallohn), liegt der angewendete Faktor 2026 bis 2037 bei 0,30 bis
  0,39 Prozent, also unter den 0,41 Prozent des Modells. Die Alternative ist der BSV-Nachbau
  ([Entscheid D-4.5 (BSV-Nachbau)](D-4-abgleich-mit-dem-bsv.md#d-4-5)); der Basisfall bleibt bei den veröffentlichten
  Werten ([Entscheid D-4.3 (Basisfall mit den veröffentlichten Annahmen)](D-4-abgleich-mit-dem-bsv.md#d-4-3)).
- **Addition oder Multiplikation.** Das BSV beschreibt den Faktor als Zuschlag, den es zu den Wachstumsraten von
  Beschäftigung und Löhnen addiert. Das Modell multipliziert, wie es die Identität «Lohnsumme gleich Erwerbsvolumen mal
  Durchschnittslohn» verlangt. Ob das BSV tatsächlich addiert oder es nur so beschreibt, ist nicht publiziert.

**Quellen:**

- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen der Finanzperspektiven 2026), Fundstelle: S. 1, Tabelle
  «Exogene Annahmen, Indikatoren», Zeilen «Strukturfaktor Männer» und «Strukturfaktor Frauen», Blöcke
  «Referenzszenario», «Szenario tief» und «Szenario hoch», Spalten 2026 bis 2040.
- `bsv_fp_2026_lesehilfe` (BSV, Lesehilfe zur AHV-Tabelle), Fundstelle: S. 3–5, Kommentar 5 (Strukturfaktor als
  Zuschlag auf Beschäftigung und Löhne).
- `bsv_ahv_statistik_2025` (BSV, AHV-Statistik 2025), Fundstelle: S. 6, Text zu Grafik G6 (64 Prozent Männer,
  36 Prozent Frauen, Jahr 2023).
- `bsv_hintergrund_referenzalter_2026` (BSV, Methodik einer Referenzaltererhöhung), Fundstelle: S. 7 (Strukturfaktor je
  Alterskategorie geschätzt) und S. 10 (0,4 Prozent im Mittel der letzten zwei Jahrzehnte).
- `bsv_hintergrund_lohnbeitrag_mwst_2026` (BSV, Hintergrunddokument vom 20.5.2026), Fundstelle: S. 2 (geometrisches Mittel seit 2003,
  rund 0,2 Prozent bei den Männern und 0,6 Prozent bei den Frauen).
- `bsv_svs_2026_rahmendaten` (BSV, Rahmendaten), Blatt «VW_EC_3», `bfs_ets_erwerbstaetige_vzae` und `bfs_lohnindex_t39` (BFS): Einkommen,
  Vollzeitstellen und Lohnindex für die eigenen Rechnungen.

**Verworfene Alternativen:**

- Ohne Strukturfaktor: Das BSV schlägt selbst einen auf; das Modell läge weit unter seinen Beiträgen (siehe Wirkung).
- Basisfall mit dem BSV-Nachbau: Dessen Werte sind aus dem Ergebnis des BSV zurückgerechnet; es gilt die
  veröffentlichte Zahl.
- Addition statt Multiplikation: widerspricht der Identität von Lohnsumme, Erwerbsvolumen und Durchschnittslohn.
- Gewichte nach den Vollzeitäquivalenten (Frauen rund 41 Prozent des Erwerbsvolumens 2025): Der Faktor schlägt auf
  Einkommen auf; sein Gewicht ist darum der Anteil am Einkommen, nicht am Arbeitsvolumen.

**Wirkung:** Ohne Strukturfaktor lägen die Beiträge 2040 um 6,0 Prozent und 2070 um 16,9 Prozent tiefer (Lauf im Test
`test_without_structural_factor_contributions_are_lower`, `tests/test_labour_model.py`). Mit Addition statt
Multiplikation lägen die AHV-pflichtigen Einkommen 2040 um 0,14 Prozent und 2070 um 0,35 Prozent tiefer (Test
`test_structural_factor_added_instead_of_multiplied`). Von 2025 bis 2040 trägt der Strukturfaktor 6,39 Prozent zum
Wachstum der Beiträge bei (Kapitel «Erwerb und Lohnsumme», Zerlegung des Wachstums, erzeugt von
`uv run ahv build-docs`). Ein Prozentpunkt mehr Anteil der Männer senkt den gewichteten Faktor um 0,003 Prozentpunkte
pro Jahr (Rechnung: 0,01 · (0,6 − 0,3)). Steckt das schnellere Wachstum der Grenzgänger schon im Faktor, lägen die Beiträge 2040 um 1,5 und 2070 um 2,8 Prozent
tiefer, der Fonds um 8,5 und 72,5 Prozentpunkte (eigener Lauf: Grenzgänger und Kurzaufenthalter wachsen wie die übrigen Erwerbspersonen).

**Im Modell:** Parameter `structural_factor_men`, `structural_factor_women` (amtlich, je Szenario) und
`ahv_income_share_men` (Annahme, 0,64); Gleichung @eq-lohnsumme im Kapitel «Erwerb und Lohnsumme», Gleichung
@eq-strukturfaktor-bsv im Kapitel «Unklarheiten und Streitpunkte»; Funktionen `gross_income_start`, `ahv_income` und
`index_from_growth` in `src/ahv_model/labour/income.py`, `implied_structural_factor_of_bsv` in
`src/ahv_model/validation.py`.

**Regler:** ja, `structural_factor_men` und `structural_factor_women` (je −0,5 bis +1,5 Prozent pro Jahr),
`ahv_income_share_men` (0,40 bis 0,80).

**Geprüft:** `tests/test_labour_formulas.py`, Test `test_ahv_income_follows_volume_wages_and_structure`;
`tests/test_labour_model.py`, Tests `test_without_structural_factor_contributions_are_lower`,
`test_structural_factor_added_instead_of_multiplied` und
`test_the_assumptions_of_the_bsv_give_more_than_its_contributions`; Vergleich mit dem zurückgerechneten Faktor des BSV
(0,30 bis 0,39 Prozent 2026 bis 2037, in jedem Jahr unter dem Wert des Modells) in `tests/test_bsv_reconstruction.py`,
Test `test_structural_factor_implied_by_the_tables_of_the_bsv_is_lower`; die Tabelle steht im Kapitel «Unklarheiten
und Streitpunkte».

**Festgelegt von:** der KI (Claude). Die Werte je Geschlecht stammen vom BSV, die Gewichte aus der AHV-Statistik.

<a id="b-1-3"></a>

## B-1.3 Teuerung und Reallohn nach 2040

**Frage:** Welche Teuerung und welches reale Lohnwachstum gelten nach 2040, dem Ende der Annahmen des Bundesamts für
Sozialversicherungen (BSV)?

**Entscheid:** Beide bleiben auf ihrem Wert von 2040, die Teuerung bei 1,0 Prozent und das reale Lohnwachstum bei
0,6 Prozent pro Jahr, je als eigene Annahme mit Regler und in allen Szenarien gleich.

**Begründung:** Das BSV nennt seine Annahmen bis 2040; danach gibt es keine amtliche Projektion für die AHV. Den Wert
von 2040 zu halten, fügt nichts Eigenes hinzu
([Entscheid L-1.5 (Annahmen nach den amtlichen Horizonten)](L-1-szenarien-und-rechtsstand.md#l-1-5)), und beide Werte
passen zu den langfristigen Annahmen des Bundes. Die Teuerung von 1 Prozent liegt in der Mitte des Zielbandes der
Schweizerischen Nationalbank; so rechnet auch die EFV in ihren Langfristperspektiven. Ein realer Lohnanstieg von
0,6 Prozent plus ein Strukturfaktor von rund 0,4 Prozent ergeben rund 1,0 Prozent reales Wachstum des Einkommens je
Vollzeitstelle; genau so rechnet die EFV für die Finanzplanung des Bundes (0,6 Prozent Reallohn und 0,4 Prozent
Strukturwandel ergeben 1,0 Prozent Arbeitsproduktivität je Vollzeitstelle).

Die Bandbreiten der Sensitivität zeigen, wie stark die Annahmen wirken: Reallohn ±0,5 Prozentpunkte, wie die EFV die
Arbeitsproduktivität variiert, und Teuerung 0 bis 2 Prozent, das Zielband der Nationalbank
([Entscheid L-3.1 (Bandbreiten der Sensitivität)](L-3-sensitivitaet-und-unsicherheit.md#l-3-1)).

**Quellen:**

- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen 2026), Fundstelle: S. 1, Block «Alle Szenarien», Zeilen
  «Jahresteuerung (Veränderung LIK)» und «Veränderung Lohnindex real», Spalte 2040.
- `efv_langfristperspektiven_2024` (EFD, Langfristperspektiven 2024), Fundstelle: S. 21, Tabelle 2, und S. 22
  (Teuerung 1 Prozent in der Mitte des Zielbandes); S. 28 (Variante der Arbeitsproduktivität ±0,5 Prozentpunkte).
- `efv_lohnwachstum_2024` (EFV, Überlegungen zum Lohnwachstum für die Finanzplanung), Fundstelle: S. 1 und S. 8
  (0,6 Prozent Reallohn, 0,4 Prozent Strukturwandel, 1,0 Prozent Arbeitsproduktivität je Vollzeitstelle).

**Verworfene Alternativen:**

- Reallohn gleich der langfristigen Arbeitsproduktivität von 1,2 Prozent: zählte den Strukturfaktor doppelt, weil
  Lohnindex und Strukturfaktor zusammen das Einkommen je Vollzeitstelle bilden.
- Trend der Jahre bis 2040 fortschreiben: Die Annahmen des BSV sind schon ab 2028 (Reallohn) und ab 2030 (Teuerung)
  konstant; ein Trend hätte keine Grundlage.
- Werte je Szenario: Das BSV nennt für Teuerung und Reallohn keinen Unterschied zwischen den Szenarien.

**Wirkung:** Die Bandbreite des Reallohns (0,1 bis 1,1 Prozent) ändert den Fonds 2130 um −1’133,2 und +804,2
Prozentpunkte einer Jahresausgabe, die Bandbreite der Teuerung (0 bis 2 Prozent) um −173,3 und +176,1 Prozentpunkte;
2040 wirken beide nicht (Kapitel «Unsicherheit», Tabelle der Sensitivität, erzeugt von `uv run ahv build-docs`).

**Im Modell:** Parameter `inflation_after_2040` und `real_wage_growth_after_2040` (setzen `inflation` und
`real_wage_growth` fort); Abschnitt «Nach dem amtlichen Horizont» im Kapitel «Erwerb und Lohnsumme»; Funktion
`resolve` in `src/ahv_model/parameters.py`.

**Regler:** ja, `inflation_after_2040` (−2 bis +5 Prozent pro Jahr) und `real_wage_growth_after_2040` (−1 bis
+3 Prozent pro Jahr).

**Geprüft:** `tests/test_labour_model.py`, Test `test_nominal_wages_follow_inflation_and_real_wage_growth` (2130 wie
2030 1,606 Prozent nominal); `tests/test_longterm.py`, Tests `test_every_range_is_checked_like_a_scenario_file` und
`test_ranges_after_the_horizon_have_no_effect_in_2040`.

**Festgelegt von:** der KI (Claude).

<a id="b-1-4"></a>

## B-1.4 Strukturfaktor nach 2040

**Frage:** Wie entwickelt sich der Strukturfaktor nach 2040?

**Entscheid:** Er bleibt je Szenario auf dem mit 64 zu 36 gewichteten Wert von 2040, gleich für Männer und Frauen:
Referenz 0,408, «tief» 0,044 und «hoch» 0,708 Prozent pro Jahr.

1. Die Werte folgen aus den Faktoren des BSV-Szenarios im Jahr 2040, gewichtet wie in
   [Entscheid B-1.2 (Strukturfaktor je Geschlecht bis 2040)](B-1-loehne.md#b-1-2).
2. Ein Auslaufen bis 2070 läuft als Streitpunkt mit seiner Wirkung.

**Begründung:** Drei Gründe tragen den festen Wert:

- **Makroökonomie.** Reallohn 0,6 Prozent plus Strukturfaktor rund 0,4 Prozent ergeben rund 1,0 Prozent reales
  Wachstum des Einkommens je Vollzeitstelle, nahe der Arbeitsproduktivität, die EFV und EU langfristig annehmen
  (1,2 Prozent). Ohne Strukturfaktor wüchse das Einkommen je Vollzeitstelle real nur mit 0,6 Prozent, und der
  Lohnanteil am Bruttoinlandprodukt sänke dauernd.
- **Praxis des Bundes.** Die EFV rechnet für die Finanzplanung mit 0,4 Prozent Strukturwandel. Das BSV nennt 0,4 Prozent als Mittel der letzten zwei
  Jahrzehnte.
- **Gesetz.** Die Einkommen werden für die Rente mit dem Rentenindex aufgewertet (Art. 30 AHVG, Art. 51bis AHVV).
  Höhere relative Einkommen heben die Renten, aber nur bis zur Maximalrente, während die Beiträge ohne Obergrenze
  wachsen. Diese Asymmetrie steht im Gesetz; das Modell bildet sie über die Neurente ab
  ([Entscheid C-3.7 (Neurente nach 2040 und Strukturfaktor)](C-3-hoehe-der-altersrenten.md#c-3-7)).

Männer und Frauen bekommen nach 2040 denselben Wert, damit der Zuschlag auf die ganze Lohnsumme ungefähr bleibt wie
2040. Getrennt fortgeschrieben, wüchse das Einkommen je Vollzeitstelle der Frauen 90 Jahre lang um 0,3 Prozentpunkte
schneller als jenes der Männer; das hebt ihr Verhältnis um rund 31 Prozent ($1{,}003^{90} \approx 1{,}31$), und die
Frauen überholten die Männer: Mit getrennten Strukturfaktoren verdienen Frauen je Vollzeitstelle ab 2094 mehr als
Männer, 2130 um rund 12 Prozent (11,7 Prozent mit dem beobachteten Startbestand, 11,8 Prozent mit jenem des BFS;
Lauf im Test `test_structural_factors_after_2040_by_sex_would_let_women_overtake_men`, `tests/test_labour_model.py`). Im Szenario «tief» sänke zudem das Einkommen je Vollzeitstelle der Männer gegenüber dem
Lohnindex bis 2130 jedes Jahr um 0,1 Prozent (Strukturfaktor −0,1 Prozent).
Je Szenario bleibt der Wert des BSV-Szenarios, weil das BSV seine Szenarien so unterscheidet
([Entscheid L-1.1 (Drei Szenarien des BFS)](L-1-szenarien-und-rechtsstand.md#l-1-1)).

Vier Punkte sprechen dagegen, und sie gehören dazu:

- **Messung.** Rechnet man wie das Modell, liegt der Faktor je nach Zeitraum bei 0,18 (2010 bis 2025), 0,25 (2003 bis 2025), 0,45 (2015 bis 2025) oder rund 0,39 Prozent (1996 bis
  2025), je mit einer Unsicherheit von rund 0,2. Der Wert 0,408 liegt darin, aber eher oben.
- **Vorbehalt der EFV.** Ihre 0,4 Prozent messen den Lohn je Vollzeitstelle ohne die Grenzgänger im Nenner. Sie nennt den Wert selbst leicht zu hoch, auch weil
  Boni mitzählen. Beim AHV-Einkommen fand sie 0,3 Prozent (1995 bis 2019) und −0,1 Prozent (2010 bis 2019).
- **Summe mit dem Reallohn.** Reallohn und Strukturfaktor ergeben zusammen 1,0 Prozent im Jahr. Gemessen wuchs das AHV-Einkommen je Vollzeitstelle real um 0,65 bis 0,86
  Prozent, je nach Zeitraum.
- **Doppelt gezählt.** Ein Teil des Faktors, die steigende Erwerbsbeteiligung der Frauen, steckt bis 2055 vielleicht auch in den Erwerbsquoten des BFS. Das BSV nennt sie in einem
  Text als Grund für den Faktor, in einem anderen nicht.

Strittig bleibt auch, ob ein dauerhafter Abstand zwischen Lohnindex und Durchschnittslohn über 90 Jahre anhält; keine
amtliche Stelle schreibt ihn ausdrücklich so weit fort. Das alles steht im Kapitel
[«Unklarheiten und Streitpunkte»](../methodenbericht/unklarheiten.qmd#sec-streit-strukturfaktor-2040). Auf den Fonds 2130 wirkt keine Annahme stärker
([Entscheid L-3.2 (Grösste Hebel)](L-3-sensitivitaet-und-unsicherheit.md#l-3-2)).

**Quellen:**

- `bsv_fp_2026_exogene_annahmen` (BSV, Exogene Annahmen 2026), Fundstelle: S. 1, Zeilen «Strukturfaktor Männer» und
  «Strukturfaktor Frauen», Spalte 2040, Blöcke «Referenzszenario», «Szenario tief» und «Szenario hoch».
- `efv_lohnwachstum_2024` (EFV, Überlegungen zum Lohnwachstum für die Finanzplanung), Fundstelle: S. 1 und S. 8
  (0,4 Prozent Strukturwandel), S. 5, Fussnote 13 (Nenner ohne Grenzgänger), S. 6, Tabelle 2 (AHV-Lohnsumme) und S. 7 (Boni).
- `bsv_hintergrund_referenzalter_2026` (BSV, Methodik einer Referenzaltererhöhung), Fundstelle: S. 10 (0,4 Prozent im Mittel zweier Jahrzehnte).
- `bsv_fp_2026_lesehilfe` (BSV, Lesehilfe), Fundstelle: S. 3–5, Kommentar 5 (Erwerbsbeteiligung der Frauen als Grund), und
  `bsv_fp_2026_veraenderungsanalyse`, S. 3 (Umverteilung über die Branchen).
- `efv_langfristperspektiven_2024` (EFD, Langfristperspektiven 2024), Fundstelle: S. 21, Tabelle 2
  (Arbeitsproduktivität 1,2 Prozent).
- `ec_ageing_report_2024_assumptions` (Europäische Kommission, Ageing Report 2024), Fundstelle: S. 71
  (Arbeitsproduktivität 1,2 Prozent).
- `ahvg_2026` (AHVG), Fundstelle: Art. 30 (Aufwertung der Einkommen); `ahvv_2026` (AHVV), Fundstelle: Art. 51bis.

**Verworfene Alternativen:**

- Strukturfaktor nach 2040 auf null: eine eigene, pessimistische Annahme ohne Quelle; der Lohnanteil sänke dauernd.
- 0,3 Prozent ab 2041: näher an der langen Messung und an früheren Annahmen des BSV (0,3 Prozent in den Botschaften von 2019 und 2024). Ein gleich gut
  belegter Wert, kein klar besserer. Ob er in den Basisfall gehört, müssen Menschen entscheiden (siehe Wirkung).
- Auslaufen bis 2070: makroökonomisch nicht stimmig; bleibt als Lauf und Streitpunkt (siehe Wirkung).
- Strukturfaktoren je Geschlecht bis 2130 getrennt: Das Einkommen je Vollzeitstelle der Frauen überholte jenes der
  Männer ab 2094 und läge 2130 um rund 12 Prozent darüber (Test
  `test_structural_factors_after_2040_by_sex_would_let_women_overtake_men`).

**Wirkung:** Mit 0,3 statt 0,408 Prozent ab 2041 läge der Fonds 2050 um 4,5, 2070 um 38,8 und 2100 um 170,4 Prozentpunkte einer Jahresausgabe tiefer. Läuft der
Strukturfaktor bis 2070 aus, liegen der Fonds 2130 um 5’262’838 Mio. Franken
(−1’140,0 Prozentpunkte einer Jahresausgabe) und das Umlageergebnis 2130 um 96’472 Mio. Franken tiefer
([Kernzahlen der Läufe](kernzahlen.md#strukturfaktor_auslaufen_2070), Datei `strukturfaktor_auslaufen_2070.yaml`).
Die Bandbreite 0 bis 0,7 Prozent ändert den Fonds 2130 um −1’627,8 und +1’265,7 Prozentpunkte (Kapitel
«Unsicherheit», Tabelle der Sensitivität). Von 2040 bis 2130 trägt der Strukturfaktor +27,3 Prozentpunkte zur
Veränderung des Umlageergebnisses bei (Kapitel «Unsicherheit», Zerlegung des Umlageergebnisses, erzeugt von
`uv run ahv build-docs`).

**Im Modell:** Parameter `structural_factor_men_after_2040` und `structural_factor_women_after_2040` (setzen die
Faktoren je Geschlecht fort, gleicher Wert); Abschnitt «Nach dem amtlichen Horizont» im Kapitel «Erwerb und
Lohnsumme»; Funktion `ahv_income` in `src/ahv_model/labour/income.py`.

**Regler:** ja, `structural_factor_men_after_2040` und `structural_factor_women_after_2040` (je −0,5 bis +1,5 Prozent
pro Jahr).

**Geprüft:** `tests/test_longterm.py`, Test `test_the_high_scenario_is_better_for_the_ahv_and_the_low_one_worse_in_every_year`;
`tests/test_labour_model.py`, Tests `test_growth_factors_multiply_to_the_growth_of_the_contributions` (Zerlegung mit
dem gemeinsamen Wert nach 2040) und `test_structural_factors_after_2040_by_sex_would_let_women_overtake_men` (gemeinsamer gegen getrennten Wert); die Kernzahlen des Laufs prüft `tests/test_kernzahlen.py`, Test
`test_page_matches_a_new_run`.

**Festgelegt von:** der KI (Claude).

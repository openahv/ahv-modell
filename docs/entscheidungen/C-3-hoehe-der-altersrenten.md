# C-3 Höhe der Altersrenten

Teil von [C Leistungen](README.md#c-leistungen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Wie hoch die Altersrenten sind: die Einheit (Durchschnittsrente je
Jahrgang in Minimalrenten), was das Modell bewusst nicht je Person rechnet, die Erziehungs- und
Betreuungsgutschriften, die Neurente bis und nach 2040, wie Trends gerechnet werden, wie sich die Rente eines
Jahrgangs mit dem Alter ändert und wie ein höherer Höchstbetrag der Renten eines Ehepaares wirkt.

<a id="c-3-1"></a>

## C-3.1 Renten je Jahrgang in Minimalrenten

**Frage:** In welcher Grösse führt das Modell die Höhe der Altersrenten, und wie entwickelt sich eine laufende Rente?

**Entscheid:** Das Modell führt für jeden Jahrgang die Durchschnittsrente in Minimalrenten, mit Start im Dezember
2025 nach Alter, und laufende Renten folgen genau der Minimalrente.

1. Mit 65 Jahren tritt ein Jahrgang mit der Neurente ein
   ([Entscheid C-3.5 (Neurente bis 2040)](C-3-hoehe-der-altersrenten.md#c-3-5),
   [Entscheid C-3.7 (Neurente nach 2040 und Strukturfaktor)](C-3-hoehe-der-altersrenten.md#c-3-7)).
2. Danach ändert sich seine Rente nur mit dem Altersfaktor
   ([Entscheid C-3.8 (Altersfaktor des Bestands)](C-3-hoehe-der-altersrenten.md#c-3-8)).
3. Keine Durchschnittsrente eines Jahrgangs steigt über die Maximalrente von zwei Minimalrenten.
4. Wer unter 65 Jahren das Referenzalter erreicht hat, bezieht die Neurente. Wer vorbezieht, bezieht weniger: 0,74 der Neurente, die
   Frauen der Jahrgänge 1961 bis 1969 0,81 ([C-1.6](C-1-rentenalter-und-rentenbezug.md#c-1-6),
   [C-1.7](C-1-rentenalter-und-rentenbezug.md#c-1-7)).
5. Ab 100 Jahren ist der Altersfaktor 1.
6. Die Plafonierung der Ehepaarrenten steckt in den Durchschnittsrenten der Statistik; die Maximalrente weist das
   Modell aus. Einen höheren Plafond rechnet es seit Version 1.1 über veröffentlichte Grössen
   ([Entscheid C-3.11 (Höchstbetrag der Renten eines Ehepaars)](C-3-hoehe-der-altersrenten.md#c-3-11)); bis dahin
   wies es den Plafond nur aus.

**Begründung:** Bei jeder Anpassung wird das massgebende Einkommen jeder laufenden Rente um denselben Prozentsatz
erhöht wie die Minimalrente (Verordnung über die Anpassungen ab 2027, Art. 3 Abs. 2). Eine laufende Rente bleibt
darum, in Minimalrenten gemessen, gleich, und nur die Minimalrente hängt von Löhnen und Preisen ab
([Entscheid C-4.2 (Rentenindex)](C-4-rentenanpassung.md#c-4-2)). Auch Neurenten folgen nicht dem Lohnwachstum: Die
Einkommen der Beitragsjahre werden mit dem Rentenindex aufgewertet, geteilt durch 1,1 mal den mittleren Lohnindex der
Beitragsjahre (Art. 30 AHVG, Art. 51bis Abs. 2 AHVV). Wer stets den Indexlohn verdient, hat in jedem Jahrgang
dasselbe massgebende Einkommen in Minimalrenten. Die Statistik bestätigt das: Die Rente der 66-Jährigen mit Schweizer
Pass liegt seit 25 Jahren bei rund 1,59 Minimalrenten. Was sich bewegt, ist die Zusammensetzung, nicht das Niveau der
Rentenformel.

Die Rechnung in Minimalrenten trennt so die Mechanik der Anpassung von der Struktur der Renten. Sie läuft je
Jahrgang, nicht für den Bestand als Ganzes: Ändern Referenzalter oder Bevölkerung die Zusammensetzung nach Alter,
ändert sich die Durchschnittsrente des Bestands von selbst. Die Maximalrente ist eine Grenze des Gesetzes (Art. 34
Abs. 3 AHVG). In den drei Szenarien greift sie für den Bestand nicht; sie verhindert aber, dass der Altersfaktor eine
Rente, die die Neurente schon an die Grenze gebracht hat, darüber hebt. Unter 65 Jahren sind es bei den Männern
gekürzte Vorbezüge, bei den Frauen 2025 vor allem ungekürzte Renten des Jahrgangs 1961 im Referenzalter. Die
Plafonierung der Ehepaarrenten auf 150 Prozent der Maximalrente (Art. 35 Abs. 1 AHVG) steckt in den
Durchschnittsrenten; das Modell rechnet sie nicht je Ehepaar. Einen höheren Plafond rechnet es über die Zahlen des
Bundes ([Entscheid C-3.11](C-3-hoehe-der-altersrenten.md#c-3-11)).

**Quellen:**

- `rentenanpassung_2027` (Fedlex, Verordnung über Anpassungen an die Lohn- und Preisentwicklung ab 2027), Fundstelle:
  Art. 3 (Mindestbetrag der vollen Altersrente; Abs. 2: Anpassung der laufenden Renten).
- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 30 (Aufwertung), Art. 34 Abs. 3, S. 27 (Höchstbetrag = doppelter
  Mindestbetrag), Art. 35 Abs. 1, S. 29 (Plafonierung auf 150 Prozent).
- `ahvv_2026` (Fedlex, AHVV), Fundstelle: Art. 51bis Abs. 2 (Aufwertungsfaktor).
- `bfs_ahv_renten_alter` (BFS, AHV-Renten in der Schweiz nach Alter), Fundstelle: Würfel px-x-1305000000_103,
  Rentensumme und Anzahl Renten nach Geschlecht und Alter, Dezember 2025; Renten-Mittelwert nach Staatsangehörigkeit,
  Jahre 2001 bis 2025.
- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten nach Rententyp und Wohnsitz), Fundstelle: Würfel
  px-x-1305000000_101, Altersrenten in der Schweiz, Rentensumme 2025 (Renten unter 65 Jahren als Differenz).

**Verworfene Alternativen:**

- Neurenten wachsen mit den Löhnen: widerspricht der Aufwertung nach Art. 51bis AHVV und der Statistik.
- Durchschnittsrente des ganzen Bestands fortschreiben, wie das Basismodell des BSV: Verschiebungen der Altersstruktur
  und des Referenzalters wirkten nicht von selbst auf die Durchschnittsrente; der Altersfaktor hätte keinen Ort.
  Ausführlich, mit beiden Bauweisen im Vergleich:
  [Entscheid G-3.7 (Eigener Rechenweg statt Code des BSV)](G-3-technik-und-aufbau.md#g-3-7).

**Wirkung:** in Worten: Die Durchschnittsrente in Minimalrenten hängt nicht vom realen Lohnwachstum ab, und eine
laufende Rente wächst in Franken genau mit der Minimalrente. Die Ausgaben hängen darum bis 2040 nur über die
Minimalrente an Löhnen und Preisen, danach zusätzlich über die Neurente
([Entscheid C-3.7 (Neurente nach 2040 und Strukturfaktor)](C-3-hoehe-der-altersrenten.md#c-3-7)).

**Im Modell:** Parameter `minimum_pension`, `maximum_pension_factor`, `couple_pension_cap_factor`,
`old_age_pension_sum_early_men`, `old_age_pension_sum_early_women`, `old_age_pensions_early_men`,
`old_age_pensions_early_women`; Tabellen `old_age_pensions_switzerland`, `old_age_pension_sums_switzerland`.
Gleichung `@eq-rente-jahrgang` im Kapitel «Leistungen». Code: `src/ahv_model/benefits/pension_level.py`, Funktionen
`pension_by_cohort`, `pension_levels`, `maximum_pension` und `couple_cap`; `src/ahv_model/benefits/yearly_table.py`,
Funktion `check_benefits` (Abbruch, wenn eine Durchschnittsrente über der Maximalrente liegt).

**Regler:** Das Startniveau ist Statistik und hat keinen Regler. Als Reformhebel haben `maximum_pension_factor` (1,75
bis 3; Gesetz 2) und `couple_pension_cap_factor` (1,5 bis 2; Gesetz 1,5; seit Version 1.1 mit Wirkung auf die Ausgaben,
[Entscheid C-3.11](C-3-hoehe-der-altersrenten.md#c-3-11)) einen Regler. Die Webseite bietet den Faktor der Maximalrente
nicht an: Er begrenzt nur Durchschnittsrenten, und ein höherer Faktor änderte keine Zahl, obwohl die Renten in
Wirklichkeit stiegen ([Entscheid Q-2.10 (Regler und Reglerbereiche)](Q-2-parameter.md#q-2-10), Punkt 7).

**Geprüft:** `tests/test_benefits_model.py` (`test_pensions_in_minimum_pensions_do_not_depend_on_real_wage_growth`,
`test_current_pensions_follow_the_minimum_pension`, `test_current_pensions_in_francs_rise_with_the_minimum_pension`,
`test_pension_sums_2025_are_those_of_the_statistics`); `tests/test_benefits_formulas.py`
(`test_pension_by_cohort_follows_cohorts_with_the_ageing_factor_and_new_pensions_at_entry`,
`test_pension_by_cohort_stops_at_the_maximum_pension_after_the_base_year`); `tests/test_benefits_other.py`
(`test_maximum_pension_is_the_factor_times_the_minimum_pension`, `test_couple_cap_is_the_cap_factor_times_the_maximum_pension`).

**Festgelegt von:** der KI (Claude).

<a id="c-3-2"></a>

## C-3.2 Ohne Rentenformel je Person

**Frage:** Rechnet das Modell die Renten nach Nationalität oder mit der Rentenformel für einzelne Personen?

**Entscheid:** Nein, das Modell rechnet Durchschnittsrenten je Jahrgang und Geschlecht ohne Nationalität und ohne
Rentenformel je Person und weist die fehlende Wirkung der Zuwanderung auf die Rentenhöhe als Grenze aus.

**Begründung:** Eine Rentenformel je Person braucht die Beitragsgeschichte jeder Person: Einkommen, Beitragsjahre,
Gutschriften, Splitting. Diese Daten sind nicht öffentlich, und eine amtliche Verteilung der AHV-Einkommen gibt es
nicht ([Entscheid B-4.4 (Ohne Einkommensverteilung)](B-4-beitraege.md#b-4-4)). Nach Nationalität kann das Modell
nicht rechnen, weil die Demografie keine Staatsangehörigkeit führt
([Entscheid A-1.2 (Ohne Staatsangehörigkeit)](A-1-fortschreibung-der-bevoelkerung.md#a-1-2)). Eine Regel, die die
Beitragsdauer aus den Aufenthaltsjahren rechnet, hat die vorab festgelegte Rückrechnung verfehlt
([Entscheid C-3.5 (Neurente bis 2040)](C-3-hoehe-der-altersrenten.md#c-3-5)).

Daraus folgt eine Grenze. Wer zugewandert ist, hat oft Beitragslücken und erhält eine Teilrente. Die AHV-Statistik
zeigt es: Die Rente der 66-Jährigen mit ausländischem Pass sank von 2005 bis 2025 von 1,37 auf 1,12 Minimalrenten,
jene mit Schweizer Pass blieb bei 1,59. Mehr Zuwanderung heisst später mehr Renten, aber tiefere. Im Szenario selbst wirkt die
Zuwanderung auf die Zahl der Renten, nicht auf ihre Höhe. Verstellt jemand die Ein- oder Auswanderung, zählt das Modell seit
Version 1.1 die Beitragsjahre der zusätzlich Gewanderten
([Entscheid C-6.6](C-6-renten-im-ausland.md#c-6-6)). Vorher überschätzte es deren spätere Renten.

Auch die Zahl der Renten kann das Modell überschätzen: Das BSV rechnet die Bezugsquoten nach Nationalität
(Methodenbeschrieb des Basismodells, S. 9), das Modell ohne. Wie gross der Unterschied ist, zeigt eine Handrechnung
aus zwei Würfeln (Datentabellen des BFS) im Repo: Im Dezember 2023 gab es in der Schweiz 8’518 Altersrenten an
71-Jährige mit ausländischer Staatsangehörigkeit, Ende 2023 lebten 9’558 solche Personen in der Schweiz. Rund 11
Prozent bezogen demnach keine Rente der AHV in der Schweiz (1 − 8’518 / 9’558 = 0,109), bei den Männern 8,1, bei den
Frauen 13,7 Prozent; der Würfel zählt Altersrenten einschliesslich Witwen- und Witwerrenten im Rentenalter. Bei den 71-Jährigen mit Schweizer Pass decken sich Renten und Bestand fast genau (72’351 und
72’336). Beide Wirkungen auf die Ausgaben sind nicht beziffert.

Wie sich die Renten auf Voll- und Teilrenten verteilen, weist das Modell dennoch aus
([Entscheid C-3.3 (Verteilung der Altersrenten auf Rentenskalen)](C-3-hoehe-der-altersrenten.md#c-3-3)).

**Quellen:**

- `bfs_ahv_renten_alter` (BFS, AHV-Renten in der Schweiz nach Alter), Fundstelle: Würfel px-x-1305000000_103,
  Renten-Mittelwert nach Staatsangehörigkeit, Alter 66 Jahre, 2005 und 2025; Anzahl Renten, Staatsangehörigkeit
  «Ausland» und «Schweiz», Geschlecht «Geschlecht - Total», «Mann» und «Frau», Alter «71 Jahre», 2023.
- `bfs_demografische_bilanz_alter` (BFS, Demografische Bilanz nach Alter), Fundstelle: Würfel px-x-0102020000_103,
  Komponente «Bestand am 31. Dezember», Staatsangehörigkeit «Ausland» und «Schweiz», Alter «71 Jahre», 2023.
- `bsv_basismodell_2025_methodenbeschrieb` (BSV, Methodenbeschrieb zum Basismodell der AHV-Ausgaben), Fundstelle:
  S. 9 (Bezugsquoten nach Geschlecht, Nationalität und Alter).

**Verworfene Alternativen:**

- Renten nach Nationalität: Die Demografie führt keine Staatsangehörigkeit.
- Rentenformel je Person: Die Beitragsgeschichten sind nicht öffentlich.
- Neurente aus der Beitragsdauer nach Aufenthaltsjahren: verfehlte die vorab festgelegte Rückrechnung
  ([Entscheid C-3.5 (Neurente bis 2040)](C-3-hoehe-der-altersrenten.md#c-3-5)).

**Wirkung:** in Worten: Die Wirkung der Zuwanderung im Szenario auf die Rentenhöhe fehlt; sie ist eine ausgewiesene Grenze des
Modells (Methodenbericht, Kapitel «Unklarheiten und Streitpunkte», Abschnitt «Streitpunkt: Höhe der Neurenten und
Wirkung der Zuwanderung», und Kapitel «Grenzen des Modells»).

**Im Modell:** keine eigenen Parameter; die Rechenweise steht in `src/ahv_model/benefits/pension_level.py` und
`src/ahv_model/benefits/pensioners.py` (Renten je Jahrgang und Geschlecht, ohne Nationalität). Methodenbericht, Kapitel
«Leistungen».

**Regler:** nein, eine Rechenweise.

**Geprüft:** Die Grenze steht im Kapitel «Unklarheiten und Streitpunkte»; die Rentensumme ohne Nationalität trifft die
Betriebsrechnung 2025 mit dem Kalibrierungsfaktor
([Entscheid C-5.2 (Kalibrierungsfaktor der Renten)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-2)).
Die Handrechnung zu den 71-Jährigen lässt sich mit den zwei Würfeln im Repo nachrechnen (Fundstellen unter
«Quellen»).

**Festgelegt von:** der KI (Claude).

<a id="c-3-3"></a>

## C-3.3 Verteilung der Altersrenten auf Rentenskalen

**Frage:** Wie verteilen sich die Altersrenten eines Jahres auf Voll- und Teilrenten und auf Minimal- und
Maximalrenten?

**Entscheid:** Das Modell verteilt die Altersrenten jedes Jahres mit den festen Anteilen der einzigen amtlichen
Auszählung vom Dezember 2022 auf vier Klassen der Rentenskala und weist die Verteilung aus, ohne Wirkung auf die
Ausgaben.

1. Klassen: Rentenskalen 1 bis 15, 16 bis 30, 31 bis 43 und 44 (Vollrente), je in der Schweiz und im Ausland.
2. Dazu die Zahl der Renten in der Höhe der Minimalrente ihrer Skala oder darunter und der Maximalrente ihrer Skala.

**Begründung:** Eine Vollrente (Rentenskala 44) erhält, wer vom 21. Altersjahr bis zum Referenzalter jedes Jahr
Beiträge bezahlt hat; jedes fehlende Beitragsjahr kürzt die Rente um ein Vierundvierzigstel. Wie viele Menschen eine
Voll- oder Teilrente beziehen, interessiert für jede Reform, die bei kleinen Renten ansetzt. Das Rentenregister weist
die Altersrenten nach Rentenskala in absoluten Zahlen nur für Dezember 2022 aus: in der Schweiz 80,6 Prozent
Vollrenten, im Ausland 4,8 Prozent. Das Modell rechnet die Renten nicht je Person
([Entscheid C-3.2 (Ohne Rentenformel je Person)](C-3-hoehe-der-altersrenten.md#c-3-2)) und kann die Verteilung darum
nicht selbst fortschreiben. Es nimmt die Anteile von 2022 für jedes Jahr:
$R_k(t) = R(t)\, R^{\text{obs}}_k / R^{\text{obs}}$, mit den Renten $R(t)$ des Jahres und den beobachteten Renten
$R^{\text{obs}}_k$ der Klasse $k$. Die Ausgaben folgen aus den Durchschnittsrenten je Jahrgang
([Entscheid C-3.1 (Renten je Jahrgang in Minimalrenten)](C-3-hoehe-der-altersrenten.md#c-3-1)); die Verteilung ist
nur ein ausgewiesenes Ergebnis.

**Quellen:**

- `bsv_altersrenten_uebersicht_2024` (BSV, AHV-Altersrenten: eine statistische Übersicht), Fundstelle: S. 5, Tabelle
  T3 (Rentenbeziehende nach Rentenskala, Wohnort, Minimal- und Maximalrente, Dezember 2022).

**Verworfene Alternativen:**

- Die Anteile je Jahr fortschreiben (etwa mit mehr Teilrenten bei mehr Zuwanderung): braucht die Beitragsgeschichten
  je Person, die nicht öffentlich sind.
- Die Verteilung nicht ausweisen: Sie ist die einzige amtliche Grundlage, um die Zahl der Voll- und Teilrenten zu
  zeigen; ohne sie fehlte jeder Anhaltspunkt.

**Wirkung:** keine auf die Kernzahlen; die Verteilung ändert die Ausgaben nicht. Ausgewiesen wird sie in den Spalten
der Rentenskalen der Jahresergebnisse und im Kapitel «Leistungen».

**Im Modell:** Parameter `pensions_scale_1_15_switzerland`, `pensions_scale_16_30_switzerland`,
`pensions_scale_31_43_switzerland`, `pensions_scale_44_switzerland`, `pensions_at_minimum_switzerland`,
`pensions_at_maximum_switzerland` und die gleichen sechs Parameter mit `_abroad`. Methodenbericht, Kapitel
«Leistungen», Abschnitt «Rentenverteilung». Code `src/ahv_model/benefits/distribution.py`, Funktionen
`pensions_by_class` und `distribution_columns`.

**Regler:** ja, die zwölf Parameter der Auszählung (Zahl der Renten je Klasse) haben Regler; sie wirken nur auf die
ausgewiesene Verteilung, nicht auf die Ausgaben.

**Geprüft:** `tests/test_benefits_docs.py` (`test_variables_give_the_shares_of_the_pensions`); `uv run ahv check`
prüft die Fundstelle jedes Werts.

**Festgelegt von:** der KI (Claude).

<a id="c-3-4"></a>

## C-3.4 Erziehungs- und Betreuungsgutschriften

**Frage:** Wie berücksichtigt das Modell die Erziehungs- und Betreuungsgutschriften?

**Entscheid:** Sie sind im Rentenniveau von 2025 enthalten und werden als Teil der Neurente ausgewiesen (rund 3 Prozent). Im Basisfall ändern sie nichts; ihre Höhe und die Geburtenziffer verschieben sie.

_Gilt ab Version 1.1._ Bis Version 1.0 hiess der Entscheid: im Rentenniveau enthalten, nicht eigens gerechnet, und der Bund weise ihre Wirkung nicht aus. Der zweite Teil war falsch: Das BSV und der Bundesrat nennen Zahlen, wenn auch nur als Spanne (siehe «Was der Bund veröffentlicht»).

1. **Grösse.** Der Teil der Neurente (in Minimalrenten), den die Gutschriften geben, ist $g_0 = q\,\Delta / m$ mit dem Anteil $q$ der Neurenten mit Gutschriften (69’000 von 91’000, also 0,758), der mittleren Erhöhung $\Delta$ der Rente bei Personen mit Gutschriften (75 Franken im Monat, die Mitte der Spanne von 50 bis 100) und der Minimalrente $m$ (1’225 Franken): $g_0$ = 0,0464, für beide Geschlechter gleich.
2. **Basisfall.** Die Neurente der Entscheide [C-3.5](C-3-hoehe-der-altersrenten.md#c-3-5) und [C-3.7](C-3-hoehe-der-altersrenten.md#c-3-7) enthält diesen Teil schon, in ihrem Trend. Das Modell ändert die Neurente nur um $g_0\,(f\,\kappa - 1)$. Ohne Abweichung ist die Änderung genau 0; der Basisfall und die Szenarien Tief und Hoch rechnen bitgleich wie vorher.
3. **Höhe der Gutschriften.** $f$ ist die Höhe der Gutschriften im Verhältnis zum geltenden Recht (Regler `credit_effect_factor`, 0 bis 2, heute 1). Er wirkt als Gesetzesregler mit Startjahr und Übergang auf die Neurenten ab dem Startjahr; die laufenden Renten bleiben. Welche Renten neu sind, sagt [Entscheid C-3.11](C-3-hoehe-der-altersrenten.md#c-3-11), Punkt 7. Der Regler ist auch die Empfindlichkeit «Wirkung der Gutschriften künftig −50 Prozent und +50 Prozent» (Szenariodateien `gutschriften_halbe_hoehe` und `gutschriften_anderthalbfache_hoehe`).
4. **Geburtenziffer.** $\kappa$ ist die Folge der Geburtenziffer für die Gutschriftsjahre des Jahrgangs, der in diesem Jahr in Rente geht ([Entscheid C-3.10 (Gutschriften folgen der Geburtenziffer)](C-3-hoehe-der-altersrenten.md#c-3-10)). Ohne Abweichung der Geburtenziffer vom Szenario ist $\kappa = 1$.
5. **Erwerbstätigkeit der Eltern.** Nicht verknüpft. Mehr Erwerbsarbeit der Mütter schwächt die Wirkung der Gutschriften (siehe Begründung); wie stark, lässt sich ohne Verteilung der Einkommen nicht rechnen. Der Regler $f$ zeigt die Grössenordnung.
6. **Wortlaut.** Langform: «Erziehungs- und Betreuungsgutschriften sind im Rentenniveau von 2025 enthalten, mit dem das Modell startet. Das Modell weist sie als Teil der Neurente aus: rund 3 Prozent, nach einer Spanne des Bundes von 50 bis 100 Franken im Monat bei Personen mit Gutschriften. Im Basisfall bleibt dieser Teil gleich. Er folgt mit Jahrzehnten Verzögerung der Geburtenziffer, wenn sie vom Szenario abweicht, und der Höhe der Gutschriften, wenn der Regler sie ändert. Nicht verknüpft ist die Erwerbstätigkeit der Eltern. Der Bund weist die Wirkung weder nach Geschlecht noch als Zeitreihe aus.»
7. Die Langform steht im Methodenbericht in den Kapiteln «Grenzen des Modells» und «Unklarheiten und Streitpunkte».
8. Kurzform: «Erziehungs- und Betreuungsgutschriften: im Rentenniveau 2025 enthalten, als Teil der Neurente ausgewiesen und an die Geburtenziffer gebunden.»
9. Die Kurzform steht im Textkatalog (Schlüssel `credits_note` in `src/ahv_model/texts/de.yaml`) und auf jeder Grafik und Folie.

**Begründung:** Die Gutschriften sind fiktive Einkommen. Sie kommen zu den Erwerbseinkommen hinzu, werden mit ihnen durch die Beitragsjahre geteilt und bestimmen so das massgebende durchschnittliche Jahreseinkommen der Rentenformel (Art. 29quater, Art. 30 Abs. 2 AHVG). Ein Jahr mit Gutschrift zählt zudem als Beitragsjahr (Art. 29ter Abs. 2 Bst. c). Die Regeln im Überblick:

- **Höhe.** Eine Gutschrift ist die dreifache minimale jährliche Altersrente im Zeitpunkt der Entstehung des Rentenanspruchs, 2025 also 45’360 Franken (Art. 29sexies Abs. 2 und Art. 29septies Abs. 4). Weil sie an der Minimalrente hängt, bleibt ihr Wert in Minimalrenten gleich; das ist die Einheit des Modells ([Entscheid C-3.1 (Renten je Jahrgang in Minimalrenten)](C-3-hoehe-der-altersrenten.md#c-3-1)).
- **Erziehungsgutschrift.** Für jedes Jahr, in dem die elterliche Sorge für ein Kind unter 16 Jahren besteht (Art. 29sexies Abs. 1). Pro Kalenderjahr gibt es nur eine Gutschrift, wie viele Kinder es auch sind, und Eltern mit gemeinsamer Sorge erhalten nicht zwei. Bei Ehepaaren wird sie in den Ehejahren hälftig geteilt (Abs. 3); unverheiratete Eltern vereinbaren die Aufteilung, sonst erhält sie die Mutter.
- **Betreuungsgutschrift.** Für Verwandte in auf- oder absteigender Linie und Geschwister mit anerkannter Hilflosenentschädigung, die leicht erreichbar sind; jährlich schriftlich anzumelden, nicht zugleich mit einer Erziehungsgutschrift (Art. 29septies Abs. 1, 2, 5).
- **Grenzen der Wirkung.** Die Gutschrift wirkt nur zwischen der Minimal- und der Maximalrente (Art. 34 Abs. 2 und 3). Die beiden Renten eines Ehepaares sind auf 150 Prozent der Maximalrente plafoniert (Art. 35 Abs. 1).

**Was der Bund veröffentlicht.** Bis Version 1.0 stand hier, der Bund weise die Wirkung nicht aus. Das trifft nur halb zu. Er nennt Zahlen, aber keine Reihe und keine nach Geschlecht:

| Grösse | Wert | Quelle |
|---|---|---|
| Altersrentenbeziehende mit Gutschriften | rund 1,9 Millionen von rund 2,5 Millionen (76 Prozent); die Botschaft des Bundesrates nennt 1,7 Millionen | BSV, Bericht an die SGK-N 2025, S. 4; Botschaft 2025, S. 45 |
| Davon mit Betreuungsgutschriften | rund 8’400 (Bericht) oder 8’350 (Botschaft); 2019 bei 400 von 91’000 Neurenten | dieselben; BSV 2021, S. 3 |
| Neurenten 2019 mit Erziehungsgutschriften | 69’000 von 91’000 (75,8 Prozent) | BSV, Bericht an die SGK-N 2021, S. 3 |
| Mittlere Erhöhung der Altersrente | Erziehungsgutschriften 50 bis 100 Franken im Monat, Betreuungsgutschriften 100 bis 150 Franken | BSV, Bericht an die SGK-N 2025, S. 4 f.; Botschaft 2025, S. 45 |
| Ohne Wirkung, Stand Januar 2005 | Ehepaare mit zwei Renten: 92 Prozent mit Gutschriften, bei 70 Prozent davon ohne Wirkung (Plafonierung), bei 9 Prozent voll wirksam; Verheiratete mit einer Rente: 85 Prozent mit, 53 Prozent voll wirksam | Bundesrat, Antwort auf die Anfrage 05.1143, S. 3 |
| Stellungnahme einer Bundeskommission 2026 | im Schnitt 81 Franken, bei Frauen 99 Franken im Monat; Quelle und Jahr der Zahl nennt sie nicht | Kommission für Frauenfragen, S. 3 |

Nicht veröffentlicht sind die Wirkung nach Geschlecht, ihre Verteilung, die Wirkung allein auf die Neurenten, eine Zeitreihe und die Kosten insgesamt. Der Bericht an die SGK-N nennt das Jahr der Auswertung bei den Gutschriften nicht; bei der Einkommensteilung steht «Rentenregister 2023». Die zwei Texte des Bundes unterscheiden sich in der Zahl der Betroffenen (1,9 gegen 1,7 Millionen); der Grund steht in keinem von beiden.

**Grösse im Modell.** Eine Rentenformel je Person kann das Modell nicht rechnen ([Entscheid C-3.2 (Ohne Rentenformel je Person)](C-3-hoehe-der-altersrenten.md#c-3-2)). Die Zahlen des Bundes reichen aber für die Grösse: 0,758 mal 75 Franken, geteilt durch 1’225 Franken, ergibt $g_0$ = 0,0464 Minimalrenten, 2,9 Prozent der Neurente der Männer (1,591) und 3,2 Prozent jener der Frauen (1,457). Mit 50 und 100 Franken wären es 0,031 und 0,062. Kreuzprobe über den Bestand: 1,9 Millionen Personen mal 75 Franken mal 12 Monate sind 1,7 Milliarden Franken im Jahr (1,9 mit der 13. Altersrente), das Modell setzt 2,9 Prozent der Altersrentensumme von 49,6 Milliarden Franken an, also 1,4 Milliarden: innerhalb der Spanne von 1,1 bis 2,3 Milliarden. Das ist eine eigene Rechnung, keine Zahl des Bundes. Hergeleitet mit `scripts/gutschriften.py`.

**Warum die Wirkung so klein ist.** Eine Alleinerziehende mit 16 Jahren Erziehungsgutschrift und 44 Beitragsjahren (Rentenformel, Minimalrente 1’260 Franken, Einkommen ohne Gutschriften 30’000 Franken) hat 16 · 45’360 / 44 = 16’495 Franken mehr massgebendes Einkommen: die Rente steigt von 1’582 auf 1’930 Franken, um 348 Franken im Monat (0,74 · 1’260 + 13/600 · 30’000 gegen 1,04 · 1’260 + 8/600 · 46’495). Der Durchschnitt beträgt 50 bis 100 Franken, aus drei Gründen: Bei Ehepaaren sind die Gutschriften geteilt, die Wirkung ist also etwa halb so gross (179 Franken im selben Beispiel). Fast 90 Prozent der Verheirateten mit zwei Renten sind plafoniert (2023, im Mittel rund 300 Franken weniger Rente, BSV 2025, S. 2), und dann bleibt die Gutschrift bis zum Plafond ohne Wirkung; 2005 war sie bei 70 Prozent der Ehepaare mit Gutschriften ganz ohne Wirkung. Und wer schon ohne Gutschriften die Maximalrente erreicht oder bei der Minimalrente bleibt, hat nichts davon.

**Drei Wege in die Zukunft.** Die Kinderzahl verknüpft das Modell mit den Gutschriften ([Entscheid C-3.10](C-3-hoehe-der-altersrenten.md#c-3-10)). Die Erwerbstätigkeit der Mütter verknüpft es nicht: Wer mehr verdient, liegt öfter über dem Knick bei 36 Minimalrenten, wo eine Gutschrift nur mit 8/600 statt 13/600 wirkt (38 Prozent weniger), und öfter an der Maximalrente, wo sie nichts bringt; die Richtung ist klar, die Grösse nicht, weil es keine amtliche Verteilung der Einkommen gibt ([Entscheid B-4.4 (Ohne Einkommensverteilung)](B-4-beitraege.md#b-4-4)). Das Recht kann sich ändern: Der Vorentwurf AHV 2030 vom Mai 2026 will die Gutschriften individuell anrechnen, je Elternteil mit dem halben Betrag, und die Massnahme kostenneutral halten; eine Kommission des Bundes verlangt höhere Gutschriften. Das Modell rechnet das geltende Recht und zeigt die Grössenordnung einer Änderung mit dem Regler.

**Weg A oder B.** Weg A rechnet die Gutschriften ausdrücklich, Weg B lässt sie im Rentenniveau und fügt nur einen Regler hinzu. Die Daten tragen A für die Grösse und den Anteil (Mitte einer amtlichen Spanne, eine amtliche Zahl zu den Neurenten) und für die Geburtenziffer über das Recht (eine Gutschrift je Jahr mit Kind unter 16). Sie tragen A nicht für die Aufteilung nach Geschlecht, für die Neurenten allein, für den Verlauf in der Zeit und für die Erwerbstätigkeit; dort gilt B (Regler, Grenze im Text). Das Modell geht darum den gemischten Weg: eine ausdrückliche Grösse, ein Basisfall, der bitgleich bleibt, und zwei Reglern.

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 29ter Abs. 2 Bst. c, S. 20; Art. 29quater, S. 20 f.; Art. 29sexies, S. 21 f.; Art. 29septies, S. 22 f.; Art. 30 Abs. 2, S. 23; Art. 34 Abs. 2 und 3 und Art. 35 Abs. 1.
- `bsv_sgkn_zivilstand_2025` (Bericht des BSV an die SGK-N, 2025), Fundstelle: S. 2 (Plafonierung), S. 4 f., Abschnitt 2.6.
- `br_botschaft_ehepaarinitiative_2025` (Botschaft des Bundesrates, 7.3.2025), Fundstelle: S. 11 f., S. 25 und S. 45, Abschnitt 4.5.3.6.
- `bsv_sgkn_rentenzuschlag_2021` (Bericht des BSV an die SGK-N, 2021), Fundstelle: S. 3, Abschnitt 2.4.
- `parlament_anfrage_05_1143` (Antwort des Bundesrates auf die Anfrage Hochreutener, 2005), Fundstelle: S. 2 f.
- `bsv_ahv2030_erlaeuternder_bericht_2026` (Erläuternder Bericht zur Vernehmlassung AHV 2030, 2026), Fundstelle: S. 54, Abschnitt 3.1.4.
- `ekf_stellungnahme_ahv2030_2026` (Stellungnahme der Kommission für Frauenfragen, 2026), Fundstelle: S. 3; Vergleichswert, kein amtlicher Herausgeber im Sinn von Entscheid Q-1.2.
- `bsv_svs_2026_ahv_renten_entwicklung` (BSV, AHV 5.1), Fundstelle: Blatt «AHV_AVS_5.1», Zelle BZ4 (Minimalrente 2023).

**Verworfene Alternativen:**

- Die Gutschriften weiter nicht eigens ausweisen und nur den Wortlaut ändern: liesse die Frage des Fachmanns, wie stark sie wirken, unbeantwortet, obwohl der Bund eine Spanne nennt.
- Die Gutschriften je Person aus Beitragsgeschichten rechnen: verlangte die Verteilung der Gutschriftsjahre und der Einkommen, die nicht veröffentlicht ist ([Entscheid C-3.2](C-3-hoehe-der-altersrenten.md#c-3-2)).
- Die Zahl von 81 und 99 Franken der Kommission für Frauenfragen als Wert nehmen: keine Quelle, kein Jahr; sie liegt in der Spanne des BSV und dient nur als Vergleich.
- Die Zahl nach Geschlecht aufteilen (Frauen 99 Franken): Das Gewicht der Männer und Frauen in der Zahl 81 ist nicht veröffentlicht; eine Aufteilung wäre erfunden.
- Die Gutschriften an die Erwerbstätigkeit der Frauen binden: keine amtliche Verteilung der Einkommen, kein Wert für die Wirkung.

**Wirkung:** Basisfall, «BFS tief» und «BFS hoch»: keine, bitgleich (Test `tests/test_credits.py`). Mit dem Regler ([Kernzahlen der Läufe](kernzahlen.md)): Wirken die Gutschriften ab 2027 nur halb so stark (`gutschriften_halbe_hoehe`), liegt die Neurente um 0,023 Minimalrenten (1,5 Prozent) tiefer, die Ausgaben 2040 um 0,87, 2070 um 1,47 und 2130 um 1,40 Prozent; der Fonds liegt 2040 bei 35,9 statt 29,8 Prozent einer Jahresausgabe und 2070 bei −68,7 statt −111,8. Bei anderthalbfacher Wirkung (`gutschriften_anderthalbfache_hoehe`) steigen die Ausgaben um denselben Betrag, und der Fonds liegt 2040 bei 23,7, 2070 bei −153,7 Prozent. Auf 2130 wirkt die Annahme über Jahrzehnte aufsummiert: 92,7 und −285,0 Prozent statt −98,7.

**Spanne.** Der Bund nennt 50 bis 100 Franken, das Modell nimmt die Mitte. Die Wirkung des Reglers ist darum um ein Drittel unsicher. Halb so hohe Gutschriften ab 2027
(Test `test_the_range_of_the_federal_administration_moves_the_effect_by_a_third`):

| Mittlere Erhöhung der Rente | Ausgaben 2040 | Ausgaben 2070 | Fonds 2040 | Fonds 2070 |
|---|---|---|---|---|
| 50 Franken im Monat | −0,58 % | −0,98 % | 33,8 % | −83,2 % |
| **75 Franken (Voreinstellung)** | **−0,87 %** | **−1,47 %** | **35,9 %** | **−68,7 %** |
| 100 Franken | −1,16 % | −1,97 % | 37,9 % | −54,0 % |

Im Basisfall ändert die Spanne nichts, weil die Gutschriften schon im gemessenen Rentenniveau stecken. Eine Zahl nach Geschlecht oder eine neuere Studie
des Bundes gibt es nicht: Der Jahresbericht 2024 zur Forschung des BSV nennt keine, und eine Suche am 22.12.2026 fand keine.

**Im Modell:** Parameter `credit_effect_new_pension` (Annahme, `set_by: KI (Claude)`), `credit_effect_factor` (Gesetz, Startjahr und Übergang nach [Entscheid Q-2.13](Q-2-parameter.md#q-2-13)) und `credit_fertility_elasticity` ([Entscheid C-3.10](C-3-hoehe-der-altersrenten.md#c-3-10)). Gleichung `@eq-gutschriften` im Kapitel «Leistungen». Code: `src/ahv_model/benefits/credits.py` (`credit_shift`), angewendet in `pension_levels`; neue Spalten `new_pension_credits_men` und `new_pension_credits_women`. Textkatalog `src/ahv_model/texts/de.yaml`, Schlüssel `credits_note`.

**Regler:** ja, `credit_effect_factor` (0 bis 2, Gruppe «Gesetz» auf der Seite «Selbst rechnen»). `credit_effect_new_pension` hat einen Regler im Modell (0 bis 0,1), aber nicht auf der Webseite: Er ändert im Basisfall nichts.

**Geprüft:** `tests/test_credits.py` (Grösse aus den Zahlen des Bundes, Handbeispiele der Rentenformel, Basisfall bitgleich, Regler, Reglerränder ohne Abbruch); `tests/test_texts.py` und `tests/test_benefits_docs.py` (Wortlaut, `test_the_credits_note_has_the_short_wording_of_the_decision`, `test_chapters_carry_the_long_wording_of_the_decision_on_the_credits`); `uv run ahv check` (Quellen und Fundstellen).

**Festgelegt von:** der KI (Claude).

<a id="c-3-5"></a>

## C-3.5 Neurente bis 2040

**Frage:** Wie entwickelt sich die Höhe der Neurenten bis 2040?

**Entscheid:** Die Neurente der 65-Jährigen in Minimalrenten folgt je Geschlecht bis 2040 der mittleren jährlichen
Veränderung über fünf Jahre in der AHV-Statistik, bei den Männern bis 2024, bei den Frauen bis 2025.

1. Start Dezember 2025: Männer 1,591, Frauen 1,457 Minimalrenten.
2. Trend: Männer −0,0034 (Wert 2024 − Wert 2019, geteilt durch 5), Frauen −0,0030 (Wert 2025 − Wert 2020) Minimalrenten
   pro Jahr ([Entscheid C-3.6 (Wie Trends gerechnet werden)](C-3-hoehe-der-altersrenten.md#c-3-6)).
3. Letztes Jahr des Trends ist 2040; danach gilt
   [Entscheid C-3.7 (Neurente nach 2040 und Strukturfaktor)](C-3-hoehe-der-altersrenten.md#c-3-7).

**Begründung:** Die Neurente in Minimalrenten bewegt sich vor allem über die Zusammensetzung, mehr Personen mit
Beitragslücken, nicht über die Rentenformel
([Entscheid C-3.1 (Renten je Jahrgang in Minimalrenten)](C-3-hoehe-der-altersrenten.md#c-3-1)). Den Trend der
Statistik fortzuschreiben, ist die Bauweise des Basismodells des BSV für seine Durchschnittsrenten. Fünf Jahre geben
die jüngste Zusammensetzung wieder. Die Rechnung: Die Rente der 65-jährigen Männer lag 2019 bei 1’912,43 Franken, bei
einer Minimalrente von 1’185 Franken also 1,6139 Minimalrenten; 2024 bei 1,5971. (1,5971 − 1,6139) / 5 = −0,0034. Bei
den Frauen 2020 1,4720 und 2025 1,4570, also −0,0030. Die 65-jährigen Frauen von 2025 gehören zum Jahrgang 1960 mit dem
Referenzalter 64, ihr höheres Referenzalter verzerrt ihre Reihe also nicht. Bei den Männern verzerrt es das Jahr 2025, weil ihre Frauen später
beziehen ([Entscheid C-3.12 (Spätere Kürzung der Ehemänner)](C-3-hoehe-der-altersrenten.md#c-3-12)). Eine andere Wirkung von AHV 21 auf
diese Reihe ist nicht ausgeschlossen: Seit 2024 kann man einen Teil der Rente beziehen, und die Statistik zählt ihn als eine Rente. Der Trend endet 2040, am Horizont der Finanzperspektiven des
BSV: Ein linearer Trend ohne Ende ist nicht haltbar, und wie lange er anhält, weiss niemand. Die externe Prüfung des Basismodells hält zehn Jahre für
angemessen (BSS, S. v). Das Modell geht mit fünfzehn Jahren weiter, wie das BSV. Was ein Ende nach zehn Jahren änderte, steht unter Wirkung.

Eine Neurente aus der Beitragsdauer, gerechnet aus den Jahren in der Schweiz zwischen 21 und 64, hätte die
Zuwanderung auch auf die Rentenhöhe wirken lassen. Für sie war vorab eine Rückrechnung festgelegt: Neurente der
65-Jährigen 2016 bis 2025 je Jahr innerhalb ±2 Prozent der Statistik, sonst ohne Nachjustieren die Bauweise des
BSV-Basismodells. Die Regel hat die Schwelle verfehlt: Sie lag in den ersten Prüfjahren deutlich zu hoch
(Methodenbericht, Kapitel «Unklarheiten und Streitpunkte», Abschnitt «Streitpunkt: Höhe der Neurenten und Wirkung der
Zuwanderung»). Die Regel und diese Rückrechnung haben keinen Code im Repo; die Aussage ist darum im Repo nicht
nachprüfbar. Gründe für das Verfehlen: Wer auswandert, ist meist erst kurz hier, und für 1971 bis 1980 publiziert das
BFS nur den Wanderungssaldo.

**Quellen:**

- `bfs_ahv_renten_alter` (BFS, AHV-Renten in der Schweiz nach Alter), Fundstelle: Würfel px-x-1305000000_103,
  Renten-Mittelwert in Franken, Alter 65 Jahre, Männer 2019 und 2024, Frauen 2020 und 2025.
- `rentenanpassung_2019` und `rentenanpassung_2025` (Fedlex, Verordnungen zur Rentenanpassung), Fundstelle: je Art. 3
  (Minimalrente 1’185 und 1’260 Franken). Minimalrente 2024 von 1’225 Franken: Parameter `minimum_pension`.
- `bsv_basismodell_2025_methodenbeschrieb` (BSV, Methodenbeschrieb zum Basismodell), Fundstelle: S. 13,
  Gleichung (2.3) (Trend der Durchschnittsrente, in ersten Differenzen geschätzt).
- `bss_basismodell_2025` (BSS für das BSV, Analyse des Basismodells), Fundstelle: S. v (zehn Jahre angemessen) und S. 13 (18 Datenpunkte für 16
  Jahre).

**Verworfene Alternativen:**

- Neurente aus der Beitragsdauer nach Aufenthaltsjahren: verfehlte die vorab festgelegte Rückrechnung; nicht
  nachjustiert.
- Neurente ab 2025 fest: bräche die Entwicklung der letzten Jahre ab; Wirkung unten.
- Strukturfaktor schon vor 2040 (Neurente wächst um 0,1 oder 0,41 Prozent pro Jahr schneller): 25 Jahre Statistik
  zeigen keinen solchen Anstieg; Wirkung unten.
- Trend bis 2055 oder ohne Ende: Ein linearer Trend über Jahrzehnte ist nicht haltbar; Wirkung unten.
- Trend der Männer mit dem Jahr 2025 (−0,0036): zählte einen einmaligen Effekt von AHV 21 fünfzehn Jahre lang fort. Der Fonds läge
  2070 rund 2 Prozentpunkte einer Jahresausgabe höher.

**Wirkung:** Ausgaben gegenüber dem Basisfall, wenn nur diese Annahme anders ist (Methodenbericht, Kapitel
«Leistungen», Tabelle der Alternativen; gerechnet von `uv run ahv build-docs`):

- Neurente ab 2025 fest: +1,01 Prozent (2040), +3,06 (2070), +3,11 (2130); 12 von 15 Jahren innerhalb ±1 Prozent
  neben dem BSV.
- Neurente 0,1 Prozent pro Jahr schneller bis 2040: +0,49, +1,48, +1,51 Prozent; 14 von 15 Jahren.
- Neurente 0,41 Prozent pro Jahr schneller bis 2040: +1,97, +5,98, +6,07 Prozent; 10 von 15 Jahren.
- Trends bis 2055 statt 2040 (Neurente und Renten im Ausland): 0,00, −4,61, −5,41 Prozent. Nur gut ein Drittel davon kommt von
  den Trends selbst, 2070 rund −1,6 und 2130 rund −2,2 Prozent (Nebenrechnung ohne Skript). Der Rest kommt daher, dass dasselbe
  Jahr auch den Strukturfaktor in der Neurente und den Zuschlag für die Grenzgänger beginnen lässt, beide dann erst 2056.
- Letztes Jahr der Trends 2030 oder 2035: Fonds 2130 um 324,5 oder 184,9 Prozentpunkte einer Jahresausgabe tiefer. Mit 2035, also nach zehn
  Jahren, liegt er 2040 um 0,9 und 2070 um 31,3 Prozentpunkte tiefer
  (Kapitel «Unklarheiten und Streitpunkte», Tabelle «Wirkung der Alternativen»).

**Im Modell:** Parameter `new_pension_trend_men`, `new_pension_trend_women`, `pension_trend_last_year` (Annahmen,
`set_by: KI (Claude)`, [Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)](Q-2-parameter.md#q-2-9)). Gleichung
`@eq-neurente` im Kapitel «Leistungen». Code: `src/ahv_model/benefits/pension_level.py`, Funktion
`trend_then_constant` und `pension_levels`.

**Regler:** ja: `new_pension_trend_men` und `new_pension_trend_women` (−0,01 bis 0,01 Minimalrenten pro Jahr),
`pension_trend_last_year` (2025 bis 2100).

**Geprüft:** `tests/test_benefits_formulas.py`
(`test_trend_then_constant_follows_the_trend_up_to_the_last_year_and_stays_constant`,
`test_trend_then_constant_with_the_last_trend_year_in_the_base_year_stays_at_the_start`);
`tests/test_benefits_model.py` (`test_new_pensions_follow_the_trend_until_2040_then_the_structural_factor`);
`tests/test_hindcast.py` (`test_trends_by_the_rule_of_the_base_case_reproduce_the_base_case`: die Regel, bis 2025
gemessen, ergibt die Werte des Parameters); `tests/test_benefits_docs.py`
(`test_alternatives_move_the_expenditure_in_the_expected_direction`).

**Festgelegt von:** der KI (Claude).

<a id="c-3-6"></a>

## C-3.6 Wie Trends gerechnet werden

**Frage:** Wie rechnet das Modell lineare Trends aus der AHV-Statistik?

**Entscheid:** Als Ausgleichsgerade über alle Jahre des Zeitraums, ausser die Methodik des Bundesamts für
Sozialversicherungen (BSV) legt für dieselbe oder die nächstverwandte Grösse ausdrücklich eine andere Rechnung fest.

1. Die Trendbasis enthält keine Wirkung von AHV 21, die das Modell selbst rechnet. Ist das Jahr 2025 so verzerrt,
   kommt die Steigung aus den Jahren bis 2024, und der beobachtete Wert 2025 ist der Startwert.
2. Neurente in der Schweiz: erste Differenzen (Mittel der jährlichen Veränderungen) wie das Basismodell des BSV, bei den
   Männern über 2019 bis 2024, bei den Frauen über 2020 bis 2025.
3. Renten im Ausland: Ausgleichsgerade, bei den Männern durch 2015 bis 2025, bei den Frauen durch 2015 bis 2024.

**Begründung:** «Linearer Trend» heisst üblicherweise kleinste Quadrate über alle Jahre. Ein einzelnes Jahr wiegt dann
weniger schwer als bei einer Geraden durch zwei Endpunkte; bei den Renten der Frauen im Ausland hätte der Endpunkt
2025 sonst zu viel Gewicht. Die Ausnahme folgt der Methodik des BSV: Das Basismodell schätzt die Trends seiner
Durchschnittsrenten ausdrücklich in ersten Differenzen, damit die Fortschreibung am letzten beobachteten Wert
ansetzt (Methodenbeschrieb, S. 13, Gleichung 2.3). Das BSV wendet das auf die Durchschnittsrente des ganzen Bestands
an und wählt vier bis sechs Jahre; das Modell wendet es auf die Neurente der 65-Jährigen und fünf Jahre an, weil sie
im Modell die Grösse ist, die der Durchschnittsrente des BSV am nächsten kommt. So bleibt die Überleitung zum BSV
einfach. Für die Renten im Ausland schätzt das BSV Zahl und Durchschnittsrente ebenfalls in ersten Differenzen
(Gleichungen 2.2 und 2.3); das Modell führt dort aber eine andere Grösse, das Verhältnis zu den Renten in der
Schweiz über zehn Jahre, und nimmt die Ausgleichsgerade.

Die Bedingung zu AHV 21 verhindert, dass eine Wirkung doppelt zählt. AHV 21 senkt 2025 den Bestand der Frauen in der
Schweiz und im Ausland; das Modell rechnet diese Wirkung selbst über das Referenzalter. Ob sie sich im Verhältnis
aufhebt, trennt das Modell nicht, weil es das Alter der Beziehenden im Ausland nicht führt
([Entscheid C-6.1](C-6-renten-im-ausland.md#c-6-1)). Darum kommt die
Steigung der Frauen aus den Jahren 2015 bis 2024. Mit dem Jahr 2025 wäre die Steigung der Rentensumme gerundet
dieselbe (0,00020 statt 0,00018) und jene der Zahl −0,0033 statt −0,0032. Bei der Neurente der Frauen ist die Bedingung
erfüllt: Die 65-jährigen Frauen von 2025 haben Jahrgang 1960. Bei den Männern ist sie es nicht: Seit das Modell die spätere
Kürzung der Ehemänner rechnet ([Entscheid C-3.12](C-3-hoehe-der-altersrenten.md#c-3-12)), steckt in ihrer Neurente von 2025 eine
Wirkung von AHV 21 von rund 0,3 Prozent. Darum endet ihr Trend 2024.

**Quellen:**

- `bsv_basismodell_2025_methodenbeschrieb` (BSV, Methodenbeschrieb zum Basismodell), Fundstelle: S. 13, Gleichungen
  (2.2) und (2.3).
- `bfs_ahv_renten_wohnsitz_staatsangehoerigkeit` (BFS, AHV-Renten nach Rententyp und Wohnsitz), Fundstelle: Würfel
  px-x-1305000000_101, Altersrenten nach Wohnsitzstaat und Geschlecht, Anzahl Renten und Rentensumme, 2015 bis 2025.
- `bfs_ahv_renten_alter` (BFS, AHV-Renten in der Schweiz nach Alter), Fundstelle: Würfel px-x-1305000000_103,
  Renten-Mittelwert, Alter 65 Jahre, 2019 bis 2025.

**Verworfene Alternativen:**

- Gerade durch zwei Endpunkte für alle Trends: Zwei einzelne Jahre bestimmen die Steigung; bei den Renten im Ausland
  wären es 0,0019 und 0,0003 statt 0,0018 und 0,0002 (Rentensumme), und die Ausgaben lägen höher.
- Ausgleichsgerade auch für die Neurente (−0,0028 bei beiden): weicht von der ausdrücklichen Methode des BSV ab und
  erschwert die Überleitung; Wirkung unten.
- Den Wert der Männer von 2025 um die Wirkung von AHV 21 zurückrechnen statt weglassen: ergibt −0,0046 und stützt sich auf eine
  eigene Rechnung des Modells statt auf die Statistik.
- Erste Differenzen auch für die Renten im Ausland: Das Modell führt dort eine andere Grösse als das BSV.
- Trend der Frauen im Ausland mit dem Jahr 2025: zählte die Wirkung von AHV 21 doppelt.

**Wirkung:** Neurente mit der Ausgleichsgeraden durch dieselben Jahre (−0,0028 bei beiden): Ausgaben +0,13 Prozent (2040), +0,37 (2070), +0,38 (2130),
15 von 15 Jahren innerhalb ±1 Prozent neben dem BSV (Methodenbericht, Kapitel «Leistungen», Tabelle der
Alternativen; gerechnet von `uv run ahv build-docs`). Die Wahl der Jahre bei den Frauen im Ausland ändert die
Ausgaben nicht (Kapitel «Leistungen», Abschnitt «Altersrenten ins Ausland»).

**Im Modell:** Parameter `new_pension_trend_men`, `new_pension_trend_women`, `abroad_pension_ratio_trend_men`,
`abroad_pension_ratio_trend_women`, `abroad_pension_count_ratio_trend_men`, `abroad_pension_count_ratio_trend_women`.
Code: `src/ahv_model/hindcast.py`, Funktion `trends_until` (die Regel für jedes Startjahr, auch in der Prüfung an der
Vergangenheit, [Entscheid V-3.7 (Trends nur mit Daten bis zum Startjahr)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-7)).

**Regler:** nein für die Rechenweise; die Trendparameter selbst haben Regler
([Entscheid C-3.5 (Neurente bis 2040)](C-3-hoehe-der-altersrenten.md#c-3-5),
[Entscheid C-6.1 (Verhältnis zu den Renten in der Schweiz)](C-6-renten-im-ausland.md#c-6-1)).

**Geprüft:** `tests/test_hindcast.py` (`test_trends_by_the_rule_of_the_base_case_reproduce_the_base_case`,
`test_trends_use_no_value_after_the_start_year`); Nachrechnung der Steigungen in den Beschreibungen der Parameter
(elf Verhältnisse 2015 bis 2025 bei den Männern, zehn bis 2024 bei den Frauen).

**Festgelegt von:** der KI (Claude).

<a id="c-3-7"></a>

## C-3.7 Neurente nach 2040 und Strukturfaktor

**Frage:** Folgt die Neurente nach 2040 den höheren relativen Einkommen, die der Strukturfaktor beschreibt?

**Entscheid:** Ja, gedämpft: Nach 2040 wächst die Neurente in Minimalrenten jedes Jahr um $\eta \cdot \sigma(t)$,
höchstens bis zur Maximalrente, mit der Elastizität $\eta$ = 0,2329 aus der Rentenformel.

1. $r^{N}_s(t) = \min\bigl(f_{\max},\ r^{N}_s(t - 1)\,(1 + \eta\,\sigma_s(t))\bigr)$ für $t > 2040$, mit dem
   Strukturfaktor $\sigma_s(t)$ aus dem Erwerb.
2. $\eta$ folgt aus Art. 34 Abs. 2 und 3 AHVG und der Verteilung der Altersrenten in der Schweiz nach Höhe im
   Dezember 2025.
3. Der Regler reicht von 0 bis 0,513, der höchsten Elastizität einer einzelnen Rente. Beide Ränder stehen als
   Streitpunkte mit eigenem Lauf.
4. Bis 2040 steckt der Strukturfaktor des Szenarios schon im gemessenen Trend. Nur eine Abweichung davon, etwa mit dem Regler,
   bewegt die Neurente, mit derselben Elastizität (@eq-neurente-abweichung).
5. In der Prüfung an der Vergangenheit ist das Szenario die Annahme der damaligen Fassung des BSV, nicht jene von 2026.

**Begründung:** Der Strukturfaktor hebt die AHV-pflichtigen Einkommen je Vollzeitstelle schneller als den Lohnindex
([Entscheid B-1.2 (Strukturfaktor je Geschlecht bis 2040)](B-1-loehne.md#b-1-2),
[Entscheid B-1.4 (Strukturfaktor nach 2040)](B-1-loehne.md#b-1-4)). Die Einkommen werden mit dem Rentenindex
aufgewertet (Art. 30 AHVG, Art. 51bis AHVV); höhere relative Einkommen geben darum höhere Renten. Die Rentenformel
setzt sie aber nur zwischen Minimal- und Maximalrente um. Eine Rente wächst um ihren variablen Teil: 13/600 des
Einkommens bis zum 36-fachen Mindestbetrag, mit einem festen Teil von 74 Prozent des Mindestbetrags, darüber 8/600
mit einem festen Teil von 104 Prozent. Die Elastizität einer Rente ist ihr variabler Anteil. Minimal- und
Maximalrenten, Renten darüber und plafonierte Ehepaare (3’780 Franken) wachsen nicht mit. Über alle Altersrenten in
der Schweiz im Dezember 2025, mit den Klassenmitten und mit Teilrenten wie Vollrenten, ergibt das $\eta$ = 0,2329
(Einzelrenten allein 0,29; wüchsen die Teilrenten nicht mit, 0,2244). Am Knick der Rentenformel (1,52
Minimalrenten) ist die Elastizität einer einzelnen Rente am grössten: (1,52 − 0,74) / 1,52 = 0,513. Mehr kann die
mittlere Rente nicht folgen.

Damit steht eine Asymmetrie aus dem Gesetz im Modell: Die Beiträge wachsen mit den Einkommen ohne Obergrenze, die
Renten nur bis zur Maximalrente. Bis 2040 nimmt das Modell keinen eigenen Anstieg an, weil der Trend der Statistik
schon enthält, was die Struktur bewirkt hat
([Entscheid C-3.5 (Neurente bis 2040)](C-3-hoehe-der-altersrenten.md#c-3-5)); nach 2040 gibt es keine Beobachtung
mehr. Die Elastizität bleibt 90 Jahre gleich, obwohl mit steigenden Einkommen mehr Renten an der Maximalrente liegen
werden; das Modell ist damit für den Fonds eher vorsichtig. Die Hinterlassenenrenten folgen der Minimalrente, die Kinderrenten der
Neurente der Männer ([Entscheid C-2.10](C-2-hinterlassenen-und-kinderrenten.md#c-2-10)). Wie stark die Neurente den Einkommen folgt, ist nicht beobachtbar; die Annahme gehört zu den
grössten Unsicherheiten der langen Frist und steht als Streitpunkt im Kapitel «Unklarheiten und Streitpunkte»
([Entscheid L-3.4 (Unklarheiten und Streitpunkte)](L-3-sensitivitaet-und-unsicherheit.md#l-3-4)).

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 30 (Aufwertung); Art. 34 Abs. 2 und 3 (fester und variabler
  Rententeil, Höchstbetrag).
- `ahvv_2026` (Fedlex, AHVV), Fundstelle: Art. 51bis (Aufwertungsfaktoren).
- `bfs_ahv_t08_1_rentenhoehe_maenner`, `bfs_ahv_t08_2_rentenhoehe_frauen` (BFS, Bezüger von Altersrenten nach
  Rentenhöhe, T8.1 und T8.2), Fundstelle: Blatt «2025», Spalte «Total», Zeilen «< 1260» bis «mehr als 2520», «Total»
  und «Durchschnitt».
- `bfs_ahv_t08_3_rentenhoehe_ehepaare` (BFS, T8.3, Ehepaare), Fundstelle: Blatt «2025», Spalte «Total», Zeilen
  «0 - 500» bis «mehr als 3780».

**Verworfene Alternativen:**

- $\eta = 0$, die Neurente folgt nicht: widerspräche der Aufwertung der Einkommen nach Art. 30 AHVG; bleibt als
  Streitpunkt mit Lauf.
- Obergrenze 0,6: ohne Herleitung; 0,513 ist die höchste Elastizität, die die Rentenformel einer einzelnen Rente gibt.
- Feste Annahme $\eta$ = 0,3 ohne Herleitung: Die Herleitung aus Rentenformel und Verteilung ist möglich und prüfbar.
- Volle Elastizität 1: übersähe die Maximalrente und die festen Teile der Rentenformel.

**Wirkung:** Im Basisfall, «BFS tief» und «BFS hoch» bis 2040 keine. Danach ([Kernzahlen der Läufe](kernzahlen.md#neurente_ohne_strukturfaktor)):

- Elastizität 0 (`parameters/scenarios/neurente_ohne_strukturfaktor.yaml`): Fonds 2130 975’722 statt −483’611 Mio.
  Franken (+1’459’334), in Prozent der Ausgaben 213,1 statt −98,7 (+311,8 Punkte); Ausgaben 2130 −32’306 Mio. Franken.
- Elastizität 0,513 ([Kernzahlen](kernzahlen.md#neurente_elastizitaet_obergrenze),
  `parameters/scenarios/neurente_elastizitaet_obergrenze.yaml`): Fonds 2130 −2’333’739 Mio. Franken (−1’850’128), in
  Prozent der Ausgaben −438,5 (−339,8 Punkte); Ausgaben 2130 +42’046 Mio. Franken.

**Im Modell:** Parameter `new_pension_structure_elasticity` (Annahme, `set_by: KI (Claude)`), `maximum_pension_factor`,
`pension_trend_last_year`; Strukturfaktor aus dem Erwerb (`structural_factor_men_after_2040`,
`structural_factor_women_after_2040`). Bandbreite `new_pension_elasticity` in `parameters/sensitivity.yaml`.
Methodenbericht, Kapitel «Leistungen», Abschnitt «Rentenhöhe». Code: `src/ahv_model/benefits/pension_level.py`,
Funktion `following_the_structure` (Gleichung `@eq-neurente-struktur`); Skript `scripts/elastizitaet_neurente.py`, Funktionen `elasticity`,
`maximum_elasticity` und `variable_part`.

**Regler:** ja, `new_pension_structure_elasticity` (0 bis 0,513); dieselbe Spanne ist die Bandbreite der Sensitivität
([Entscheid L-3.1 (Bandbreiten der Sensitivität)](L-3-sensitivitaet-und-unsicherheit.md#l-3-1)).

**Geprüft:** `tests/test_benefits_survivors.py`
(`test_new_pension_grows_with_eta_times_the_structural_factor_up_to_the_maximum`,
`test_elasticity_of_the_parameter_is_that_of_the_pension_formula`,
`test_the_upper_elasticity_is_the_highest_of_a_single_pension_everywhere`,
`test_variable_part_of_a_pension_follows_article_34`); `tests/test_benefits_model.py`
(`test_new_pensions_follow_the_trend_until_2040_then_the_structural_factor`); `tests/test_hindcast.py`
(`test_the_structural_change_of_the_time_is_the_scenario_of_the_run`,
`test_the_scenario_of_the_time_changes_no_run_that_ends_in_2025`); `tests/test_benefits_formulas.py`
(`test_pension_by_cohort_stops_at_the_maximum_pension_after_the_base_year`).

**Festgelegt von:** der KI (Claude).

<a id="c-3-8"></a>

## C-3.8 Altersfaktor des Bestands

**Frage:** Wie ändert sich die Durchschnittsrente eines Jahrgangs von einem Jahr aufs nächste?

**Entscheid:** Um einen festen Altersfaktor je Geschlecht und Alter, gemessen als Mittel über die letzten zwei
Jahrespaare der AHV-Statistik ohne Rentenanpassung dazwischen.

1. Faktor = Durchschnittsrente des Jahrgangs im zweiten Dezember eines Paares geteilt durch jene im ersten. Für das
   Basisjahr 2025 sind das die Paare 2021/2022 und 2023/2024.
2. Ein Paar zählt nur, wenn die Minimalrente in beiden Jahren gleich ist und beide Dezember vor dem Basisjahr liegen.
3. Gibt es zu wenige Paare, bricht der Lauf mit einer Meldung ab. Den Verlauf der Minimalrente vor dem Basisjahr
   nimmt das Modell immer aus `parameters/base.yaml`, nicht aus einem Regler oder einer Szenariodatei.
4. Ab 100 Jahren ist der Faktor 1; jener des Alters 99 kommt aus der Klasse «100 und mehr».

**Begründung:** Die Rente eines Jahrgangs ändert sich mit dem Alter, auch ohne Anpassung: Wer verwitwet, erhält einen
Zuschlag von 20 Prozent, und die Plafonierung der Ehepaarrenten entfällt (Art. 35 Abs. 1 und Art. 35bis AHVG). Dazu
kommt, wer mit welcher Rente stirbt. Diese Wirkungen misst die Statistik direkt. Zwischen zwei Dezembern ohne
Rentenanpassung lassen sich die Franken unmittelbar vergleichen; auf den 1. Januar 2022 und 2024 wurden die Renten
nicht angepasst. Zwei Paare glätten den Zufall eines Jahres und bleiben nahe beim Basisjahr.

Die Paare prüft das Modell an der Reihe der Minimalrente, statt feste Jahre zu nehmen. Bei einem geraden Basisjahr
wie 2026 rücken sie so um ein Jahr zurück, und das Modell rechnet richtig oder bricht ab, nie still falsch. Das ist
wichtig für die jährliche Aktualisierung
([Entscheid Q-1.9 (Jährliche Aktualisierung der Daten)](Q-1-quellen.md#q-1-9)). Die Vergangenheit ist beobachtet
wie das Basisjahr; ein Regler auf der Minimalrente darf darum die Paare nicht verschieben.

Eine Regel fehlt im Altersfaktor. Seit 2024 kann, wer nach dem Referenzalter weiterarbeitet, seine Rente einmal neu berechnen lassen
(Art. 29bis Abs. 3 und 4 AHVG). Das hebt die Renten nach 65 Jahren. Der Bundesrat rechnete 2022 mit 80 Mio. Franken im Jahr 2032. In der
Statistik von 2024 und 2025 zeigt sich davon nichts Messbares, höchstens 3 Mio. Franken im Jahr passen dazu. Kommt so viel jedes Jahr
dazu, liegt der Fonds 2040 um 0,5 und 2070 um 3,2 Prozentpunkte einer Jahresausgabe tiefer (eigene Rechnung, ohne Skript im Repo). Das
Modell rechnet die Regel darum nicht und nennt sie als Grenze.

**Quellen:**

- `bfs_ahv_renten_alter` (BFS, AHV-Renten in der Schweiz nach Alter), Fundstelle: Würfel px-x-1305000000_103,
  Anzahl Renten und Rentensumme nach Geschlecht und Alter, Dezember 2021 bis 2024 (Tabellen
  `old_age_pensions_switzerland`, `old_age_pension_sums_switzerland`).
- `bsv_svs_2026_ahv_renten_entwicklung` (BSV, AHV 5.1, Entwicklung der Renten), Fundstelle: Blatt «AHV_AVS_5.1»,
  Zellen BN4 bis BQ4 (Minimalrente 2011 bis 2014); `rentenanpassung_2015` bis `rentenanpassung_2027` (Fedlex), je
  Art. 3 (Minimalrente ab 2015).
- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 35 Abs. 1 (Plafonierung), Art. 35bis (Verwitwetenzuschlag); Art. 29bis Abs. 3
  und 4, S. 19 (Neuberechnung nach dem Referenzalter).
- `bbl_2022_1711` (Botschaft zur Renteninitiative), Fundstelle: S. 51, Tabelle 5, Spalte «Rentenverbesserung» (2032 80 Mio.
  Franken, Preise 2022).

**Verworfene Alternativen:**

- Ohne Altersfaktor (alle 1): unterschätzte die Renten deutlich, weil Verwitwung und das Ende der Plafonierung die
  Rente mit dem Alter heben.
- Paare über eine Rentenanpassung hinweg: Die Anpassung flösse in den Faktor ein.
- Feste Kalenderjahre statt der Prüfung an der Minimalrente: Bei einem geraden Basisjahr wäre der Faktor still falsch.
- Ein oder drei Paare im Basisfall: Ein Paar trägt den Zufall eines Jahres; drei Paare mitteln ältere Muster ein.
  Wirkung unten.

**Wirkung:** Mit einem Paar läge das Umlageergebnis 2040, 2070 und 2130 um 0,1, 0,1 und 0,2 Prozentpunkte einer
Jahresausgabe höher und der Fonds um 0,9, 4,9 und 21,3 Punkte; mit drei Paaren der Fonds um 0,1, 0,4 und 1,7 Punkte
tiefer (Methodenbericht, Kapitel «Unklarheiten und Streitpunkte», Tabelle «Wirkung der Alternativen»; gerechnet von
`uv run ahv build-docs`).

**Im Modell:** Parameter `ageing_factor_pairs` (Annahme, `set_by: KI (Claude)`), `minimum_pension` (Verlauf ab 2011);
Tabellen `old_age_pensions_switzerland`, `old_age_pension_sums_switzerland`. Gleichung `@eq-rente-jahrgang` im Kapitel
«Leistungen». Code: `src/ahv_model/benefits/pension_level.py`, Funktionen `ageing_pairs`, `ageing_factors`,
`pension_by_cohort` und `pension_levels`.

**Regler:** ja, `ageing_factor_pairs` (1 bis 3 Paare).

**Geprüft:** `tests/test_ageing_pairs.py` (`test_pairs_lie_between_two_adjustments`,
`test_too_few_pairs_stop_the_model_with_a_message`, `test_the_base_case_would_choose_the_right_pairs_for_the_base_year_2026`,
`test_every_odd_base_year_takes_the_four_years_before_it`, `test_the_run_stops_without_the_history`,
`test_a_slider_on_the_minimum_pension_keeps_the_observed_history`); `tests/test_benefits_formulas.py`
(`test_ageing_factors_average_the_ratios_of_two_pairs_of_years`,
`test_ageing_factors_use_the_older_age_after_and_the_younger_age_before`).

**Festgelegt von:** der KI (Claude).

<a id="c-3-9"></a>

## C-3.9 Beitragsjahre für eine volle Rente

**Frage:** Wie bildet das Modell einen Hebel ab, der die Beitragsjahre für eine volle Rente von 44 auf 45 setzt?

**Entscheid:** Zwei Regler mit Startjahr und Übergang: 45 Jahre für die volle Rente (B, kürzt Neurenten, ausser wo Jugendjahre das
fehlende Jahr füllen) und ein früherer Beginn der Zählung (A, bringt nur die Mindestbeiträge der Nichterwerbstätigen).

_Gilt ab Version 1.1; Auslegung am 22.12.2026 berichtigt._ Bis dahin rechnete A mit Beiträgen der 17-Jährigen und B kürzte alle
Neurenten um 1/45. Beides passte nicht zum Recht: Erwerbstätige zahlen schon ab 18 (Art. 3 AHVG), und Beitragsjahre vor dem 21. Altersjahr
füllen fehlende Jahre auf (Art. 52b AHVV).
Am 23.12.2026 berichtigt: Mit einem Referenzalter unter 65 und mehr als 44 Jahren für die volle Rente rechnete das Modell die Kürzung zu
klein, weil es den Jahrgang an 44 Jahren mass, die er nicht haben kann.

1. **Heutiges Recht.** Beitragsjahre zählen ab dem 1. Januar nach dem 20. Geburtstag bis zum Referenzalter (Art. 29bis
   Abs. 2 AHVG). Die Beitragsdauer ist vollständig, wenn eine Person so viele Beitragsjahre hat wie ihr Jahrgang
   (Art. 29ter Abs. 1); das sind 44 bei Referenzalter 65. Die Teilrente ist der Bruchteil der Vollrente nach den
   vollen Beitragsjahren im Verhältnis zu jenen des Jahrgangs (Art. 38 Abs. 1 und 2). Beiträge zahlen Erwerbstätige ab dem 1. Januar nach dem
   17. Geburtstag (Art. 3 Abs. 2 Bst. a), Nichterwerbstätige ab dem 1. Januar nach dem 20. (Art. 3 Abs. 1bis). Die Jahre mit 18 bis 20
   («Jugendjahre») zählen für die Rente nur, um spätere Lücken zu füllen (Art. 52b Abs. 1 AHVV; Erläuternder Bericht zu AHV 2030, S. 64).
2. **B «45 Jahre für die volle Rente bei gleichem Rentenalter».** Parameter `full_pension_contribution_years`
   (Wert 44, Regler 44 bis 46). Zwischen 21 und 65 liegen nur 44 Jahre, es fehlt also allen eines. Wer keine anderen Lücken hat und mit 18 bis 20
   gearbeitet hat, füllt es mit einem Jugendjahr und behält die volle Rente. Alle anderen bekommen 1/45 weniger: 44/45 statt 1, und mit Lücken
   $n/45$ statt $n/44$. Das Modell rechnet keine Beitragsjahre je Person
   ([Entscheid C-3.2 (Ohne Rentenformel je Person)](C-3-hoehe-der-altersrenten.md#c-3-2)). Es multipliziert die Neurente mit
   $\varphi = 1 - (1 - v)(1 - \varphi^{\max})$ und $\varphi^{\max} = \min(n, N) / N$, wenn $N > N_0$, sonst 1, mit der Zahl $N$ der Jahre für die
   volle Rente (heute $N_0 = 44$), der Höchstzahl $n$ der Jahre des Jahrgangs und dem Anteil $v$ der Rentensumme, bei dem Jugendjahre das
   fehlende Jahr füllen (@eq-beitragsjahre im Kapitel «Leistungen»). Die laufenden Renten bleiben, und es zählt die Zahl der Jahre, die gilt, wenn
   der Jahrgang zu beziehen beginnt ([Entscheid C-3.11](C-3-hoehe-der-altersrenten.md#c-3-11), Punkt 7). Bei einem tieferen Referenzalter kann
   ein Jahrgang weniger als 44 Jahre haben: Ohne Reform ist er damit vollständig (Art. 29ter Abs. 1), bei 45 fehlen ihm mehr als eines,
   bei Referenzalter 64 zwei (43/45).
3. **Anteil mit Jugendjahren.** Parameter `youth_years_fill_share`, 0,53: Anteil der Vollrenten (80,6 Prozent in der Schweiz, 4,8 Prozent im
   Ausland, Dezember 2022) mal Anteil der Schweizerinnen und Schweizer, die mit 18, 19 oder 20 Jahren erwerbstätig waren (75,2 Prozent), gewichtet mit den
   Rentensummen in der Schweiz (86 Prozent) und im Ausland. Der Regler reicht von 0 (Jugendjahre zählen nicht mehr, obere Grenze der Ersparnis)
   bis 1. Herleitung: `scripts/beitragsjahre.py`.
4. **A «Beitragsjahre zählen ein Jahr früher».** Parameter `contribution_years_earlier` (Wert 0, Regler 0 bis 1). Die Zählung beginnt am 1. Januar
   nach dem 19. statt nach dem 20. Geburtstag. Wer arbeitet, zahlt in diesem Jahr schon heute. Neu zahlen nur die Nichterwerbstätigen dieses
   Alters, und zwar den Mindestbeitrag (435 Franken, `minimum_contribution_non_employed`): Bevölkerung mal eins minus Erwerbsquote. Für alle
   zählt das zusätzliche Jahr erst, wenn der Jahrgang es gezahlt hat, 45 Jahre nach dem Startjahr.
5. **Zusammenspiel.** Beide Regler sind einzeln und gemeinsam einstellbar; der Basisfall bleibt bitgleich. B mit A
   hebt die Kürzung auf, sobald die Jahrgänge das zusätzliche Jahr gezahlt haben (ab 2075 bei Start 2030). Setzt man das Rentenalter mit dem
   bestehenden Regler auf 66, hat ein Jahrgang ohne Lücken 45 Jahre und B kürzt nichts: Das Modell zeigt dann dieselben
   Zahlen wie das Rentenalter 66 allein.
6. **Übergang.** Beide Regler haben ein Startjahr und einen Übergang. Das Beispiel der Webseite hebt die 44 Jahre ab 2030 um drei Monate pro Jahr,
   ganz ab 2033, im selben Schritt wie AHV 21 das Referenzalter der Frauen. Laufende Renten kürzt es nie.
7. **Neutrale Benennung.** Beide Regler heissen, was sie ändern; wie jeder Hebel zeigen sie Wirkung und Grenzen, keine
   Wertung.

**Begründung:** Der Hebel kann zwei Dinge heissen. «45 statt 44» ist entweder ein längerer Zeitraum, der zählt (A), oder eine höhere Hürde für die
volle Rente bei gleichem Zeitraum (B).

*Warum A fast nichts bringt.* Die Beitragspflicht der Erwerbstätigen beginnt schon mit 18. Verschiebt man den Beginn der Zählung um ein Jahr,
entsteht für sie keine neue Pflicht. 2030 zahlen rund 27 000 Nichterwerbstätige den Mindestbeitrag zusätzlich, das sind 12 Mio. Franken im Jahr oder 0,02 Prozent
der Ausgaben. Eine Beitragspflicht der 17-Jährigen wäre eine andere Reform; sie gäbe Jugendjahre, nicht das 45. Jahr.

*Warum Jugendjahre zählen.* Die Verordnung füllt mit ihnen jede Lücke, die entsteht, weil die Beitragsdauer «nicht vollständig» ist. Braucht die volle Dauer 45
Jahre, ist sie bei 44 nicht vollständig, und das Jugendjahr zählt. Eine Reform kann das ändern: Im «Modell Beitragsjahre», das der Bundesrat
geprüft und verworfen hat, fielen die Jugendjahre weg (Erläuternder Bericht, S. 63 f.). Diesen Fall zeigt der Regler bei 0; er steht als obere Grenze auf der
Karte des Beispiels.

*Wie gross der Anteil ist.* Übrig sind Jugendjahre nur bei Personen ohne andere Lücken, also bei Vollrenten. Die Erwerbsquote der Schweizerinnen und
Schweizer mit 18 bis 20 ist seit 1991 stabil: Die höchste der drei Quoten liegt in den neun Zeiträumen des BFS zwischen 71 und 81 Prozent, im Mittel bei 75. Wer in
einem Jahr arbeitet, zahlt mehr als den Mindestbeitrag, und das Jahr zählt ganz. Drei Unschärfen: Die Quoten beginnen 1991, die Jahrgänge, die ab
2030 in Rente gehen, waren in den 1980er-Jahren jung (eher höhere Quoten). Wer in mindestens einem der drei Jahre arbeitete, ist häufiger als die höchste
Quote eines Jahres (der Anteil ist eher zu tief). Und einige Vollrenten haben ihre Jugendjahre schon für Lücken verbraucht (der Anteil ist eher zu hoch).

*Mit Referenzalter 66 und einer Lücke von einem Jahr* hat eine Person 44 von 45 Jahren (97,8 Prozent), heute 43 von 44 (97,7 Prozent). Die Kürzung wird dadurch nicht
grösser. Bis zum 22.12.2026 stand hier, die Wirkung sei in diesem Fall eher zu klein gerechnet; das war falsch.

Vereinfachungen und offene Punkte:

- **Keine amtliche Schätzung.** Weder die Botschaften noch die Unterlagen zu AHV 2030 nennen einen Betrag für 45 statt 44 Jahre (gesucht am 22.12.2026 im
  Erläuternden Bericht und auf den Seiten des Bundes). Die Gegenprobe ist darum die Regel selbst: 1/45 weniger auf 47 Prozent der Rentensumme sind 1,04
  Prozent tiefere Neurenten, und die Altersrenten in der Schweiz liegen 2070 um 1,04 Prozent tiefer.
- Der Anteil $v$ gilt im Modell auch für die Renten im Ausland, weil sie jenen in der Schweiz folgen
  ([Entscheid C-6.1](C-6-renten-im-ausland.md#c-6-1)); die Gewichte der Herleitung gleichen das aus.
- Der Mindestbeitrag wächst im Modell mit den Löhnen, nach dem Gesetz folgt er dem Rentenindex (Art. 9bis AHVG). Der Unterschied liegt bei wenigen
  Millionen Franken.
- Beitragsjahre mit Erziehungs- und Betreuungsgutschriften (Art. 29ter Abs. 2 Bst. c) zählen wie bisher.

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 3 Abs. 1bis und Abs. 2 Bst. a, S. 4; Art. 10 Abs. 1, S. 8; Art. 29bis Abs. 2 und 5, S. 19;
  Art. 29ter Abs. 1 und 2, S. 20; Art. 38 Abs. 1 und 2, S. 30.
- `ahvv_2026` (Fedlex, AHVV), Fundstelle: Art. 52b Abs. 1, S. 38.
- `bfs_sake_erwerbsquoten_einzelalter` (BFS, SAKE), Fundstelle: Blatt «Erwerbsquoten», Block «Schweizer/innen», Zeilen 18 bis 20 Jahre.
- `bsv_altersrenten_uebersicht_2024` (BSV), Fundstelle: S. 5, Tabelle T3 (Vollrenten, Rentenskala 44).
- `bsv_ahv2030_erlaeuternder_bericht_2026` (BSV, Erläuternder Bericht zur Vernehmlassung AHV 2030), Fundstelle: S. 63 f. («Modell Beitragsjahre», Jugendjahre).

**Verworfene Alternativen:**

- Ein Regler «45 Jahre» ohne zwei Varianten: unterschlüge, dass der Hebel Beiträge (A) und Renten (B) betrifft.
- A als Beitragspflicht der 17-Jährigen (bis 22.12.2026): Sie gibt kein 45. Beitragsjahr, und ihr Ertrag hing an einem geschätzten Lohn (15 Prozent des Mittels).
  Mit der richtigen Auslegung braucht es diese Schätzung nicht mehr; der Parameter `young_income_ratio` ist weg.
- B ohne Jugendjahre als Voreinstellung (bis 22.12.2026): widerspricht Art. 52b AHVV und überschätzt die Ersparnis um das Doppelte; bleibt als obere Grenze.
- Beitragsjahre je Person rechnen: verlangte Daten zur Verteilung der Beitragslücken, die es nicht in dieser Form gibt
  ([Entscheid C-3.2 (Ohne Rentenformel je Person)](C-3-hoehe-der-altersrenten.md#c-3-2)).
- Die Kürzung auch auf die laufenden Renten: Das Gesetz kürzt keine laufenden Renten.

**Wirkung:** Szenario «BFS Referenz», Start 2030 in Schritten von drei Monaten pro Jahr, ganz ab 2033 (`scripts/beitragsjahre.py`). Fonds in Prozent einer
Jahresausgabe, Beträge in Mio. Franken pro Jahr zu Preisen von 2025:

| Lauf | Geld aufgebraucht im Jahr | Fonds 2040 | Fonds 2070 | Tiefere Ausgaben 2030 / 2040 / 2050 / 2070 | Mehr Beiträge 2040 |
|---|---|---|---|---|---|
| Basisfall | 2045 | 29,8 | −111,8 | – | – |
| A: Beitragsjahre zählen ein Jahr früher | 2045 | 29,9 | −111,0 | 0 | 14 |
| **B: 45 Jahre für die volle Rente** | **2045** | **31,7** | **−88,3** | **6 / 298 / 617 / 1053** | 0 |
| B ohne Jugendjahre (obere Grenze) | 2047 | 33,9 | −61,1 | 12 / 634 / 1313 / 2240 | 0 |
| A und B | 2045 | 31,9 | −87,4 | 6 / 298 / 617 / 1053 | 14 |

Ab 2030 sofort statt in Schritten steht der Fonds 2040 und 2070 mit A bei 30,0 und −110,9 Prozent, mit B bei 32,3 und −86,5. Das
Referenzalter 66 ab 2030 sofort gibt mit und ohne B dieselben Zahlen (78,2 und 92,0 Prozent).

**Im Modell:** Parameter `full_pension_contribution_years`, `contribution_years_earlier` (Gesetz, Startjahr und
Übergang nach [Entscheid Q-2.13 (Reformen mit Startjahr und Übergang)](Q-2-parameter.md#q-2-13)), `youth_years_fill_share` (Annahme,
`set_by: KI (Claude)`) und `minimum_contribution_non_employed` (Gesetz). Code: `src/ahv_model/benefits/contribution_years.py`
(`new_pension_factor`), angewendet in `pension_levels`; `earlier_count_contributions` in `src/ahv_model/labour/income.py`. Herleitung:
`scripts/beitragsjahre.py`.

**Regler:** ja, beide Gesetzesregler in der Gruppe «Gesetz» der Seite «Selbst rechnen», `youth_years_fill_share` unter «Mehr Regler: alle übrigen».

**Geprüft:** `tests/test_contribution_years.py` (unter anderem `test_only_the_non_employed_pay_and_only_the_minimum_contribution`,
`test_the_share_with_early_years_is_the_one_of_the_script`,
`test_variant_b_cuts_the_new_pension_by_a_forty_fifth_for_those_without_early_years`,
`test_a_lower_reference_age_with_45_years_leaves_two_years_missing`).

**Festgelegt von:** der KI (Claude).

<a id="c-3-10"></a>

## C-3.10 Gutschriften folgen der Geburtenziffer

**Frage:** Ändern sich die Erziehungsgutschriften der künftigen Neurenten, wenn die Geburtenziffer vom Szenario abweicht?

**Entscheid:** Ja, mit Jahrzehnten Verzögerung: Die Gutschriftsjahre eines Jahrgangs folgen mit der Elastizität 0,65 der Kinderzahl, die er hatte, gemessen am Pfad der Geburtenziffer des Szenarios.

1. Ein Jahrgang geht 65 Jahre nach seiner Geburt in Rente und hatte seine Kinder, wenn die Mütter 15 bis 49 Jahre alt waren (Profil der Geburten nach Alter im Basisjahr, Mittel 32,5 Jahre). Die Kinderzahl $F(c)$ des Jahrgangs $c$ ist das mit dem Profil gewichtete Mittel der Geburtenziffer in diesen Jahren.
2. Die Folge für die Gutschriften ist $\kappa(t) = 1 + \varepsilon\,\sum_a w_a\,(\mathrm{TFR}(c + a) - \mathrm{TFR}^{\text{Sz}}(c + a)) / \sum_a w_a\,\mathrm{TFR}^{\text{Sz}}(c + a)$ mit $c = t - 65$ und der Geburtenziffer $\mathrm{TFR}^{\text{Sz}}$ des Szenarios ohne Abweichung. Die Jahre vor dem Basisjahr sind beobachtet; dort ist die Abweichung 0.
3. Die Neurente ändert sich um $g_0\,(\kappa - 1)$ ([Entscheid C-3.4 (Erziehungs- und Betreuungsgutschriften)](C-3-hoehe-der-altersrenten.md#c-3-4)).
4. Ohne Abweichung der Geburtenziffer vom Szenario ist $\kappa$ genau 1: Basisfall, «BFS tief» und «BFS hoch» rechnen wie vorher.

**Begründung:** Eine Erziehungsgutschrift gibt es für jedes Kalenderjahr, in dem ein Kind unter 16 Jahren unter elterlicher Sorge steht (Art. 29sexies Abs. 1 AHVG, Obhut allein genügt nach Art. 52e AHVV), und nur eine je Jahr, wie viele Kinder es auch sind. Eine Frau mit einem Kind hat 16 Jahre mit Gutschrift, jedes weitere Kind fügt nur den Abstand der Geburten an, rund 3 Jahre. Bei 23 Prozent Kinderlosen und 1,49 Kindern je Frau sind es im Mittel $E = (16 - 3)\,(1 - 0{,}23) + 3 \cdot 1{,}49$ = 14,5 Jahre. Weniger Kinder heissen darum nicht im gleichen Mass weniger Gutschriftsjahre: Fehlt das dritte Kind, fehlen drei Jahre; fehlt das erste, 16. Die Elastizität $\varepsilon$ der Gutschriftsjahre auf die Kinderzahl hängt davon ab, wie sich der Rückgang verteilt. Trifft er nur Mütter mit mehreren Kindern, ist sie $\varepsilon_A = 3 \cdot 1{,}49 / 14{,}5$ = 0,31; trifft er nur die Zahl der Mütter (die mittlere Kinderzahl der Mütter bleibt 1,93), ist sie $\varepsilon_B$ = 1,0. Das Modell nimmt die Mitte, 0,65. Die Kinderlosigkeit (23 Prozent der Frauen von 50 bis 59, 2018) stammt aus einer Umfrage des BFS, die Kinderzahl aus dem Mittel der Geburtenziffern 1990 bis 2014; beides sind Anhaltspunkte für die Jahrgänge, die jetzt in Rente gehen, keine Messwerte. Das Ergebnis ist eine Grössenordnung, keine gemessene Grösse.

Die Verzögerung folgt aus dem Recht: Die Gutschriften wirken erst bei der Pensionierung. Weichen die Geburten ab 2026 ab, erreicht das die Neurenten von 2042 an, weil die Kinder der ältesten Mütter (49) zuerst zählen. Die Hälfte der Wirkung eines dauernden Rückgangs ist 2058 erreicht, 95 Prozent 2067.

Warum am Pfad des Szenarios gemessen wird: Die Neurente der Entscheide C-3.5 und C-3.7 folgt dem Trend der Statistik und enthält, was die Kinderzahl der Jahrgänge bis heute bewirkt hat. Das Modell darf diesen Trend nicht ein zweites Mal um die Kinderzahl im Szenario selbst bereinigen: Es änderte den Basisfall und zählte doppelt. Es verfolgt nur, was der Nutzer oder eine Szenariodatei an der Geburtenziffer ändert. Das ist auch die Bedingung, dass der Basisfall bitgleich bleibt.

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 29sexies Abs. 1, S. 21 f.; `ahvv_2026` (Fedlex, AHVV), Fundstelle: Art. 52e, S. 39.
- `bfs_familien_schweiz_2021` (BFS, Familien in der Schweiz, Statistischer Bericht 2021), Fundstelle: S. 21 (PDF-Seite 23), Abschnitt 4.1.
- `bfs_geburten_geburtenziffer` (BFS, Lebendgeburten nach Alter der Mutter und zusammengefasste Geburtenziffer), Fundstelle: Zeile 25 der Blätter «1960-1989», «1990-2001» und «2002-2020»; Alter der Mutter bei der Geburt aus den Tabellen `fertility_rates`.

**Verworfene Alternativen:**

- Die Gutschriften auch im Szenario selbst der Kinderzahl folgen lassen (gemessen am Jahrgang des Basisjahres, mit den beobachteten Geburtenziffern seit 1981): zählte den Trend der Neurente doppelt und änderte den Basisfall. Wirkung (`uv run python scripts/gutschriften.py --alternative`): Neurente der Männer −0,06 Prozent (2040), −0,14 (2070) und −0,12 (2130), Ausgaben −0,04, −0,11 und −0,12 Prozent; Fonds 2130 bei −85,4 statt −98,7 Prozent einer Jahresausgabe.
- Die Gutschriften im gleichen Mass wie die Kinderzahl ändern ($\varepsilon$ = 1): übersähe, dass ein Kind mehr oder weniger bei Müttern mit mehreren Kindern nur wenige Jahre ausmacht.
- Die Gutschriften gar nicht an die Geburten binden ($\varepsilon$ = 0): bliebe falsch in der Richtung. Wer die Geburtenziffer senkt, senkt auch die späteren Gutschriften.
- Die Jahrgänge der Väter um drei Jahre verschieben: Väter sind bei der Geburt im Mittel älter als Mütter; die Verschiebung ist kleiner als die Unsicherheit der Elastizität und im Modell nicht gerechnet.

**Wirkung:** Bleibt die Geburtenziffer ab 2026 bei 1,28 statt im Referenzszenario auf 1,40 zu steigen (`geburtenrate_alternativ_basis`, [Kernzahlen](kernzahlen.md)), liegt die Neurente der Männer 2070 um 0,17 und 2130 um 0,18 Prozent tiefer als ohne Verknüpfung; die Ausgaben sinken dadurch um 0,09 (2070) und 0,18 Prozent (2130) mehr. Gegen die Wirkung auf die Zahl der Menschen (Ausgaben 2130 −4,3 Prozent) ist das klein; der Fonds 2130 liegt wegen der Verknüpfung bei −447,6 statt −459,8 Prozent einer Jahresausgabe. Mit den Grenzen der Elastizität, 0,31 und 1,0, wären es −454,0 und −441,1 Prozent; die Wahl der Mitte ist also ohne Belang für die Aussage. Lauf: `uv run python scripts/gutschriften.py --link` (mit und ohne Verknüpfung), Test `test_the_link_to_the_births_in_the_scenario_with_a_constant_birth_rate`.

**Im Modell:** Parameter `credit_fertility_elasticity` (Annahme, `set_by: KI (Claude)`); die Geburtenziffer des Szenarios ohne Abweichung steht in `ResolvedParameters.scenario_paths`. Gleichung `@eq-gutschriften-geburten` im Kapitel «Leistungen». Code: `src/ahv_model/benefits/credits.py`, Funktionen `fertility_exposure` und `credit_shift`; Herleitung in `scripts/gutschriften.py`.

**Regler:** ja, `credit_fertility_elasticity` (0 bis 1; nicht auf der Webseite, weil er nur zusammen mit einer abweichenden Geburtenziffer wirkt). Auf der Webseite ändert der Regler der Geburtenziffer die Gutschriften mit.

**Geprüft:** `tests/test_credits.py` (`test_exposure_without_a_deviation_is_exactly_one`, `test_exposure_falls_when_the_births_of_the_cohort_fall_and_not_before`, `test_fewer_births_give_lower_new_pensions_only_after_the_first_affected_cohort`, `test_without_the_link_fewer_births_do_not_change_the_new_pensions`, `test_the_elasticity_is_the_middle_of_the_two_limits_of_the_law`, `test_years_of_credit_by_hand`).

**Festgelegt von:** der KI (Claude).

<a id="c-3-11"></a>

## C-3.11 Höchstbetrag der Renten eines Ehepaars

**Frage:** Wie rechnet das Modell einen höheren Höchstbetrag der beiden Renten eines Ehepaares (Plafonierung, Art. 35 AHVG), obwohl es keine Ehepaare kennt?

**Entscheid:** Über veröffentlichte Grössen: Ein Plafond $f$ über dem geltenden Recht hebt die Durchschnittsrenten um $u_s = h(f)\,\pi_s\,d$, mit der Form $h$ aus den Kosten des Bundesrates, dem Anteil $\pi_s$ aus der AHV-Statistik und der Kürzung $d$, geeicht am Bundesrat.

_Gilt ab Version 1.1._ Bis dahin wies das Modell den Plafond nur aus; ein anderer Wert änderte die Ausgaben nicht ([Entscheid C-3.1 (Renten je Jahrgang in Minimalrenten)](C-3-hoehe-der-altersrenten.md#c-3-1), Punkt 6).

1. **Auslegung.** Der Plafond ist der Höchstbetrag der Summe der beiden Renten eines Ehepaares in Prozent der Maximalrente der massgebenden Rentenskala (Art. 35 Abs. 1 AHVG): heute 150 Prozent, 2025 also 3’780 Franken im Monat bei zwei Vollrenten. Liegt die Summe darüber, werden beide Renten im gleichen Verhältnis gekürzt. Er gilt, sobald beide eine Rente der AHV oder eine der AHV und eine der IV beziehen. Jede Rente ist höchstens die Maximalrente (Art. 34 Abs. 3), die Summe also höchstens 200 Prozent: Bei 200 Prozent wird keine Rente mehr gekürzt. Der Bundesrat rechnet die Aufhebung ebenso als Plafond von 200 Prozent (Botschaft, Anhang, S. 68, Fussnote 2).
2. **Regler.** `couple_pension_cap_factor` von 150 bis 200 Prozent in Schritten von 5 Prozentpunkten, als Gesetz mit Startjahr und Übergang ([Entscheid Q-2.13 (Reformen mit Startjahr und Übergang)](Q-2-parameter.md#q-2-13)). Er wirkt ab dem Startjahr auf laufende und neue Renten, wie die Kostentabellen 16 und 17 des Bundesrates; mit `couple_cap_new_pensions_only` = 1 nur auf neue Renten (Tabellen 19 und 20). Der Initiativtext lässt offen, was gilt. Einen Plafond unter 150 Prozent rechnet das Modell nicht und bricht ab ([Entscheid Q-2.11 (Unstimmige Eingaben brechen den Lauf ab)](Q-2-parameter.md#q-2-11)): Wie viele Ehepaare er kürzen würde, ist nicht veröffentlicht.
3. **Formel.** Mit dem Plafond $f_0$ des Basisjahres und $x = (f - f_0) / (2 - f_0)$:

   $h = 1 - (1 - x)^{k}, \qquad u_s(t) = h(t)\,\pi_s(t)\,d, \qquad \pi_s(t) = \pi_s(2025) + \theta_s\,\bigl(\min(t, 2040) - 2025\bigr)$

   Die Durchschnittsrente jedes Jahrgangs wird $\min(f_{\max},\ r_s(a, t)\,(1 + u_s(t)))$ (Gleichungen `@eq-plafond-form` und `@eq-plafond-anhebung` im Kapitel «Leistungen»). Die Renten im Ausland folgen jenen in der Schweiz ([Entscheid C-6.1](C-6-renten-im-ausland.md#c-6-1)), die 13. Altersrente den Altersrenten ([Entscheid C-5.3](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-3)), der Bundesbeitrag den Ausgaben ([Entscheid D-1.1 (Bundesbeitrag)](D-1-einnahmen.md#d-1-1)).
4. **Werte.** $k$ = 1,94 (`couple_cap_form`), $\pi$ = 0,4736 bei den Männern und 0,3812 bei den Frauen (`couple_cap_share_men`, `couple_cap_share_women`), Trend $\theta$ = −0,0030 und −0,0002 pro Jahr bis 2040 (`couple_cap_share_trend_men`, `couple_cap_share_trend_women`), $d$ = 0,1572 (`couple_cap_mean_cut`). Alle sind Annahmen der KI, hergeleitet mit `scripts/plafonierung.py`; die Tabellen stehen in [`docs/plafonierung.md`](../plafonierung.md).
5. **Eichung.** Der Bundesrat schätzt die Aufhebung ab 2030 im Jahr 2030 auf 3’843 Mio. Franken zu Preisen von 2023 (4’112 Mio. zu laufenden Preisen), bei Ausgaben ohne Aufhebung von 62’978 Mio. Franken: 6,10 Prozent der Ausgaben. Das Modell trifft diesen Anteil (6,10 Prozent, 4’025 Mio. Franken zu laufenden Preisen). Der Betrag liegt 2,1 Prozent unter dem des Bundesrates, weil das Modell nach den neueren Finanzperspektiven für 2030 tiefere Ausgaben rechnet (65’946 statt 67’387 Mio. Franken, Minimalrente 1’305 statt 1’325 Franken).
6. **Basisfall.** Beim geltenden Plafond ist $x = 0$, also $u = 0$, und die Renten bleiben bis aufs letzte Bit gleich. Ohne den Regler ändert der Entscheid keine Zahl.
7. **Was eine neue Rente ist.** Eine Rente hat die Regeln des Jahres, in dem der Jahrgang zu beziehen beginnt. Das ist das Jahr, in dem er sein Bezugsalter erreicht ([Entscheid C-1.4](C-1-rentenalter-und-rentenbezug.md#c-1-4) und [C-1.5](C-1-rentenalter-und-rentenbezug.md#c-1-5)): mit Referenzalter 66 ein Jahr später als mit 65, mit 64 ein Jahr früher. Fällt der Beginn in zwei Jahre, zählen beide anteilig. Das gilt für den Plafond, wenn er nur neue Renten hebt, für die Gutschriften ([Entscheid C-3.4](C-3-hoehe-der-altersrenten.md#c-3-4)) und für die Beitragsjahre ([Entscheid C-3.9](C-3-hoehe-der-altersrenten.md#c-3-9)). Wer vorbezieht, hat bis zum Bezugsalter die Regeln des Jahres, in dem der Jahrgang 65 wird, und vor 65 jene des Kalenderjahres (Gleichung `@eq-beginn`).

   Punkt 7 kam am 23. Dezember 2026 dazu. Bis dahin war ein Jahrgang neu, wenn er ab dem Startjahr 65 wurde, auch bei einem anderen Referenzalter. Mit 66 fehlte dem Hebel darum ein ganzer Jahrgang, mit 64 änderte er eine laufende Rente.

**Begründung:** Das Modell rechnet keine Renten je Person und kennt keine Ehepaare ([Entscheid C-3.2 (Ohne Rentenformel je Person)](C-3-hoehe-der-altersrenten.md#c-3-2)). Die Plafonierung steckt in den Durchschnittsrenten der Statistik, mit denen es startet. Ein höherer Plafond hebt einen Teil der Kürzung auf. Wie gross die Kürzung ist und wie sie sich auf Plafonds zwischen 150 und 200 Prozent verteilt, veröffentlicht der Bund an drei Stellen, und diese drei Stellen tragen die drei Teile der Formel.

**Was der Bund veröffentlicht:**

| Grösse | Wert | Quelle |
|---|---|---|
| Ehepaare in der Schweiz mit zwei Altersrenten, Dezember 2025 | 434’000, davon 384’000 (88 Prozent) plafoniert; 56 Prozent genau beim Plafond von 3’780 Franken | AHV-Statistik 2025, S. 8 |
| Dasselbe nach Tabelle | 435’057 Ehepaare (beide mit Altersrente, beide in der Schweiz), 2015 374’841 | Tabelle T8.3, Blätter 2015 bis 2025 |
| Altersrenten in der Schweiz, Dezember 2025 | Männer 810’729, Frauen 1’007’429 | Tabelle T16 |
| Mittlere Kürzung | Die plafonierten Renten wären 2023 ohne Plafonierung im Durchschnitt rund 300 Franken im Monat höher; 89 Prozent der Verheirateten mit zwei Renten sind plafoniert | BSV, Bericht an die SGK-N 2025, S. 2 |
| Kosten der Plafonierung 2023 (mit 13. Altersrente) | 3,3 Mrd. Franken weniger Ausgaben | Botschaft 2025, S. 13, Tabelle 1; BSV 2025, S. 6 |
| Kosten eines höheren Plafonds 2030 (Preise 2023) | 160 %: 1’388, 170 %: 2’449, 180 %: 3’154, 190 %: 3’597, Aufhebung: 3’843 Mio. Franken | Botschaft 2025, S. 57, Tabelle 16 |
| Dasselbe 2035 | 1’560, 2’750, 3’540, 4’030, 4’310 Mio. Franken | Botschaft 2025, S. 57, Tabelle 17 |
| Aufhebung ab 2030, Jahre 2030 bis 2035 (Preise 2023) | 3’843, 3’990, 4’015, 4’154, 4’170, 4’310 Mio. Franken; Bundesbeitrag 776 bis 870 | Botschaft 2025, Anhang, S. 66 |
| Ehepaare, die ein höherer Plafond nicht mehr kürzt (2030) | 160 %: 81’000 Ehepaare (19 Prozent der heute plafonierten), 180 %: 275’000 (64 Prozent), 190 %: 335’000 (78 Prozent) | Botschaft 2025, S. 58 |
| Höchstbetrag und Einkommen (2030, Skala 44) | 150 %: 3’975 Franken (Einkommen des Paares 95’400), 170 %: 4’505, Aufhebung: 5’300 Franken | Botschaft 2025, S. 58, Tabelle 18 |
| Nur für neue Renten, Stand März 2025 (Preise 2023) | 2030: 334, 2035: 1’610 Mio. Franken bei der Aufhebung (9 und 37 Prozent der Kosten für alle Renten) | Botschaft 2025, S. 59, Tabellen 19 und 20 |
| Nur für neue Renten, Stand Dezember 2026 (Preise 2025) | Aufhebung ab 2030: 234 (2030), 1’260 (2035) und 2’290 Mio. Franken (2040) | BSV, Finanzperspektiven zu 24.078, S. 5, Spalte (6) |
| Studie für das BSV (Preise 2019) | Aufhebung: rund 3 Mrd. Franken im ersten Jahr, 2030 rund 3,7, 2040 rund 4,3 Mrd. Franken | BSV 2025, S. 10 |

Nicht veröffentlicht sind die Verteilung der ungekürzten Summen der beiden Renten, die Kürzung nach Geschlecht und Alter und eine Zeitreihe der Kürzung.

**Form der Kosten.** Die Kosten eines Plafonds $f$ sind die Summe von $\min(S, f) - 1{,}5$ über die plafonierten Ehepaare, mit der ungekürzten Summe $S$ in Vielfachen der Maximalrente. Im Verhältnis zur Aufhebung sind es 2030 0,361, 0,637, 0,821 und 0,936 (bei 160 bis 190 Prozent), 2035 fast gleich (0,362, 0,638, 0,821, 0,935). Die Form ist also über die Zeit fest. Die Formel $h = 1 - (1 - x)^{k}$ mit $k$ = 1,94 (kleinste Quadrate über die acht Punkte) gibt 0,351, 0,629, 0,831 und 0,956, höchstens 2,1 Prozentpunkte der Kosten der Aufhebung daneben. $k = 2$ hiesse: Die ungekürzten Summen liegen gleichmässig zwischen 150 und 200 Prozent. Die Ableitung der Formel ist der Anteil der Ehepaare, die ein Plafond $f$ noch kürzt; sie ergibt 81, 42 und 22 Prozent bei 160, 180 und 190 Prozent, der Bundesrat nennt 81, 36 und 22 Prozent. Die Zahlen des Bundesrates passen also auch untereinander.

**Anteil und Trend.** 384’000 plafonierte Ehepaare sind 47,4 Prozent der Altersrenten der Männer und 38,1 Prozent jener der Frauen in der Schweiz. Jedes Ehepaar hat eine Rente eines Mannes und eine einer Frau; die Ehen gleichen Geschlechts (seit Juli 2022) sind nicht getrennt ausgewiesen. Der Anteil der Ehepaare mit zwei Renten an den Altersrenten der Männer ist von 57,4 Prozent (2015) auf 53,7 Prozent (2025) gesunken, jener an den Renten der Frauen ist fast gleich geblieben (43,3 und 43,2 Prozent). Die Männer leben länger, und mehr von ihnen sind verwitwet, geschieden oder ledig. Die Trends kommen wie bei den Renten im Ausland aus der Ausgleichsgeraden, hier durch 2015 bis 2024, weil AHV 21 das Jahr 2025 verzerrt ([Entscheid C-3.6 (Wie Trends gerechnet werden)](C-3-hoehe-der-altersrenten.md#c-3-6)), und laufen bis 2040 wie die übrigen Trends der Statistik. Der Anteil der plafonierten Ehepaare blieb bei 88 bis 89 Prozent (2020, 2023, 2025). **Prüfstein:** Mit diesen Trends trifft das Modell den Verlauf, den der Bundesrat für 2031 bis 2035 rechnet, im Verhältnis zu den Ausgaben auf 0,06 Prozentpunkte (6,01, 5,99, 5,98, 5,96, 5,95 gegen 6,07, 6,05, 6,02, 6,01, 5,99 Prozent). Ohne Trend wäre der Anteil der Kosten konstant und läge 2035 bei 6,1 Prozent.

**Mittlere Kürzung.** $d$ = 0,1572 ist die Kürzung einer plafonierten Rente im Verhältnis zur mittleren Altersrente. Mal die mittlere Altersrente in der Schweiz 2025 (1,563 Minimalrenten) und die Minimalrente von 2023 (1’225 Franken) sind das 301 Franken im Monat. Das BSV nennt für 2023 «rund 300 Franken»: Die Eichung am Bundesrat und die unabhängige Angabe des BSV stimmen überein. Die Kürzung ist für beide Geschlechter gleich gesetzt, weil beide Renten eines Ehepaares im gleichen Verhältnis gekürzt werden und die plafonierten Renten der Männer und Frauen fast gleich hoch sind (beim Plafond 1’907 und 1’873 Franken, Tabelle T8.3 2025). $d$ ist eine Annahme, keine Kalibrierung im Sinn von [Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4), die das Basisjahr an die Rechnung angleicht.

**Warum der Anteil an den Ausgaben und nicht der Betrag.** Die Schätzung des Bundesrates beruht auf seinen damaligen Finanzperspektiven. Das Modell rechnet für 2030 2,1 Prozent tiefere Ausgaben. Mit demselben Anteil an den Ausgaben überträgt das Modell die Schätzung in seine eigene Projektion; mit demselben Betrag läge der Anteil bei 6,24 statt 6,10 Prozent, das Modell würde die Kürzung um 2,2 Prozent überschätzen.

**Nur für neue Renten, und das Altersprofil.** Gilt der höhere Plafond nur für Renten, die ab dem Startjahr beginnen, hängen die Kosten der ersten Jahre daran, wie oft
jüngere und ältere Rentnerinnen und Rentner plafoniert sind. Das ist nicht veröffentlicht. Bei den Älteren sind mehr verwitwet, und dann endet die Plafonierung. Das
Modell lässt den Anteil darum mit dem Alter sinken, um $\delta$ = 0,5 Prozent je Altersjahr (`couple_cap_age_decline`). Der Wert ist so gewählt, dass die Kosten der
Aufhebung 2030 bis 2040 im Mittel am nächsten bei der Reihe des BSV vom 9.12.2026 liegen (234 bis 2’290 Mio. Franken, Preise 2025). Gleich gezählt wie beim BSV, das neue
Renten im ersten Jahr ganz zählt, liegt das Modell im Mittel 4 und höchstens 7 Prozent daneben. Ganz ohne Altersprofil wären es 6 und 10 Prozent. In der eigenen Zählung des Modells
zählt eine neue Rente im ersten Jahr im Mittel ein halbes Jahr ([Entscheid C-5.8](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-8)). Darum kostet die Aufhebung
dort 2030 123 statt 244 Mio. Franken.

_Der Wert gilt ab Version 1.1._ Vorher waren es 3,1 Prozent je Altersjahr, so gewählt, dass die Zahl der Botschaft vom März 2025 für 2035 stimmte (1’610 Mio. Franken). Das
BSV hat diese Zahl seither zweimal tiefer angesetzt. Nach rund 35 Jahren kosten beide Wege fast gleich viel (2060 97 Prozent). Für einen Plafond, der für alle Renten
gilt, spielt das Altersprofil keine Rolle: Dort zählt nur der mittlere Anteil, und der ist gemessen.

**Zusammenspiel mit anderen Regeln.**

- *Verwitwetenzuschlag (Art. 35bis AHVG).* Stirbt ein Ehegatte, endet die Plafonierung, und die Rente des überlebenden Ehegatten steigt um 20 Prozent, höchstens bis zur Maximalrente. Im Modell steckt das im Altersfaktor des Bestands ([Entscheid C-3.8 (Altersfaktor des Bestands)](C-3-hoehe-der-altersrenten.md#c-3-8)). Ohne Plafonierung bliebe nur der Zuschlag; der Übergang beim Tod wäre kleiner. Das Modell hebt alle Renten eines Geschlechts im selben Verhältnis und lässt den Altersfaktor unverändert: Die Anhebung gilt im Mittel über alle Alter, nicht je Alter.
- *Einkommensteilung (Splitting).* Sie geschieht, sobald beide Ehegatten das Referenzalter erreicht haben (Art. 29quinquies Abs. 3 AHVG, dazu bei Verwitwung, Scheidung und Renten der IV), und bleibt mit jedem Plafond gleich. Plafoniert werden die Renten nach der Teilung.
- *Erziehungs- und Betreuungsgutschriften.* Bei Ehepaaren sind sie geteilt, und die Plafonierung lässt sie oft ohne Wirkung (2005 bei 70 Prozent der Ehepaare mit Gutschriften, [Entscheid C-3.4](C-3-hoehe-der-altersrenten.md#c-3-4)). Ein höherer Plafond macht sie wirksamer. Wie viel, regelt [Entscheid C-3.13](C-3-hoehe-der-altersrenten.md#c-3-13).
- *Ergänzungsleistungen.* Nach dem Bundesrat wären rund 13’000 Ehepaare mit Ergänzungsleistungen betroffen; die Ergänzungsleistungen sänken 2030 um rund 30 Mio. Franken (Botschaft, S. 28). Sie gehören nicht zur Rechnung der AHV; das Modell rechnet sie nicht.
- *Beitragsbefreiung der nichterwerbstätigen Ehegatten.* Die Initiative will auch sie aufheben (2030 rund 214 Mio. Franken mehr Beiträge). Das ist ein anderer Hebel und nicht Teil dieses Reglers.
- *IV.* Die Kosten bei der IV (2030 rund 20 Mio. Franken) gehören nicht zur AHV.

**Grenzen und Empfindlichkeit.** Nicht belegbar sind die Entwicklung der Ehepaare nach 2040 (das BFS schreibt den Zivilstand in seinen Szenarien nicht fort) und die Rentenhöhe künftiger Ehefrauen: Mehr Erwerbsarbeit der Frauen hebt die ungekürzten Summen und damit die Kürzung, mehr Ledige und Geschiedene senken die Zahl der Ehepaare. Beides ist bis 2035 im Verlauf des Bundesrates enthalten, den das Modell trifft; danach hält das Modell den Anteil von 2040 fest. Ohne Trend der Anteile (neu geeicht) kostete die Aufhebung 2050 6,63 statt 6,39 Mrd. Franken, der Fonds läge 2070 bei −334,5 statt −327,9 Prozent einer Jahresausgabe. Mit $k = 2$ statt 1,94 kostete ein Plafond von 175 Prozent 2030 3,02 statt 2,98 Mrd. Franken. Die mittlere Kürzung wirkt im Verhältnis: «rund 300 Franken» lässt etwa ±5 Prozent offen, die Kosten ebenso. Die Renten im Ausland hebt das Modell im selben Verhältnis wie jene in der Schweiz; dort sind weniger Ehepaare plafoniert, die Eichung am Gesamtbetrag des Bundesrates gleicht das im Jahr 2030 aus. Ändert ein anderer Regler die Maximalrente, bleibt die Form $h$ gleich.

**Quellen:**

- `ahvg_2026` (Fedlex, AHVG), Fundstelle: Art. 34 Abs. 3, Art. 35 Abs. 1 (150 Prozent), Art. 35bis (Verwitwetenzuschlag), Art. 29quinquies (Einkommensteilung).
- `br_botschaft_ehepaarinitiative_2025` (Botschaft des Bundesrates zur Volksinitiative «Ja zu fairen AHV-Renten auch für Ehepaare – Diskriminierung der Ehe endlich abschaffen!», 7.3.2025), Fundstelle: S. 9 (Regel), S. 13, Tabelle 1, S. 26 f., Tabellen 2 und 3, S. 28 (Ergänzungsleistungen), S. 57 bis 59, Abschnitt 4.6, Tabellen 16 bis 20, Anhang S. 64, 66 und 68.
- `bsv_sgkn_zivilstand_2025` (Bericht des BSV an die SGK-N, 20.3.2025), Fundstelle: S. 2, Abschnitt 2.1; S. 6, Tabelle 3; S. 10, Abschnitt 4.2.3.
- `bsv_ahv_statistik_2025` (AHV-Statistik 2025), Fundstelle: S. 8, Rentenhöhe bei verheirateten Ehepaaren mit zwei Renten.
- `bfs_ahv_t08_3_rentenhoehe_ehepaare` (Tabelle T8.3), Fundstelle: Blätter 2015 bis 2025, Zeile «Total», Spalte «Mann: AV, Frau: AV»; Blatt 2025, Zeile 3780 (Durchschnitt der Männer und Frauen).
- `bfs_ahv_t16_rentenart_wohnort_nationalitaet` (Tabelle T16), Fundstelle: Blätter 2015 bis 2025, Zeilen «Altersrente, Männer» und «Altersrente, Frauen», Spalte «In der Schweiz, Total».
- `bsv_min_max_plafonierte_renten_2021` (BSV, Minimalrente, Maximalrente und plafonierte Renten, 2021), Fundstelle: S. 7 (88 Prozent der Ehepaare plafoniert, 2020; Rechnung des Plafonds bei Teilrenten).
- `parlament_anfrage_05_1143` (Antwort des Bundesrates, 2005), Fundstelle: S. 3 (Gutschriften ohne Wirkung bei plafonierten Ehepaaren).
- `bsv_fp_24078_2026` (BSV, Finanzperspektiven zur Änderung des AHVG 24.078, Stand 9.12.2026), Fundstelle: S. 5 der Zählung im Fuss, Spalte (6) «Rentenplafond Aufhebung» (neue Renten, 2030 bis 2040).

**Verworfene Alternativen:**

- *Ehepaare einzeln rechnen:* verlangte Paare mit beiden Erwerbsbiografien; das Modell rechnet keine Renten je Person ([Entscheid C-3.2](C-3-hoehe-der-altersrenten.md#c-3-2)).
- *Die Verteilung aus Tabelle T8.3:* Sie zeigt die Summen nach der Kürzung; wer beim Plafond steht, steht dort, wie weit die ungekürzte Summe auch darüber liegt. Die ungekürzte Verteilung ist nicht veröffentlicht.
- *Die Tabelle des Bundesrates linear verbinden:* träfe die vier Punkte genau, aber Parameter des Modells sind Zahlen oder Zeitreihen, keine Tabellen über dem Plafond; die Formel mit einem Wert weicht höchstens 2,1 Prozentpunkte ab und gibt eine Deutung (fast gleichmässige Verteilung).
- *Am Betrag des Bundesrates eichen:* überträgt die tieferen Ausgaben des Modells nicht und überschätzt die Kürzung um 2,2 Prozent (siehe oben).
- *Anteil ohne Trend:* träfe 2030, aber nicht den Verlauf des Bundesrates bis 2035 und nicht die Statistik 2015 bis 2024.
- *Altersprofil aus der Bevölkerung nach Zivilstand (BFS):* zeigt die Verheirateten, aber nicht, ob der Ehegatte schon eine Rente bezieht; erst dann gilt der Plafond. Ein Altersprofil der Ehepaare mit zwei Renten ist nicht veröffentlicht. Das Modell leitet es aus den Kosten «nur für neue Renten» ab (siehe oben).
- *Plafond unter 150 Prozent:* Wie viele heute nicht plafonierte Ehepaare er kürzte, ist nicht veröffentlicht.

**Wirkung:** Basisfall, «BFS tief», «BFS hoch» und alle Szenariodateien: keine, bitgleich. Mit dem Regler, ab 2030 sofort ([`docs/plafonierung.md`](../plafonierung.md)): Ein Plafond von 175 Prozent kostet 2030 2,98, 2040 3,76 und 2050 4,72 Mrd. Franken (zu Preisen von 2025: 2,87, 3,28, 3,73); der Fonds liegt 2040 bei −10,2 statt 29,8 Prozent einer Jahresausgabe, 2070 bei −274,0 statt −111,8, und sein Geld ist 2038 statt 2045 aufgebraucht. Die Aufhebung (200 Prozent) kostet 2030 4,03, 2040 5,09 und 2050 6,39 Mrd. Franken (3,88, 4,43, 5,04 zu Preisen von 2025); Fonds 2040 −23,5 Prozent, 2070 −327,9 Prozent, aufgebraucht 2037. Nur für neue Renten kostet die Aufhebung 2030 0,13, 2040 2,38 und 2050 5,03 Mrd. Franken; Fonds 2040 15,0 und 2070 −253,7 Prozent, aufgebraucht 2041. Bei 175 Prozent sind es 0,09, 1,76 und 3,72 Mrd. Franken; Fonds 2040 18,8 und 2070 −218,3 Prozent, aufgebraucht 2042. Der Bund trägt davon 20,2 Prozent von selbst (2030 813 Mio. Franken; der Bundesrat: 776 Mio. zu Preisen von 2023).

Punkt 7 ändert Ergebnisse nur, wenn zugleich das Referenzalter ändert oder die Regel vor 2029 beginnt. Mit Referenzalter 66 ab 2028 und der Aufhebung nur für neue Renten ab 2030 liegt der Fonds 2040 um 2,7 und 2070 um 6,4 Punkte tiefer als vorher, mit 64 um 2,5 und 6,5 Punkte höher. Halbe Gutschriften ab 2030 geben mit Referenzalter 66 2070 1,7 Punkte mehr, 45 Beitragsjahre mit 64 2,3 Punkte weniger. Ohne anderes Referenzalter zählt es nur, weil die Frauen von 1961 bis 1963 mit 64¼ bis 64¾ Jahren beginnen: Gilt die Aufhebung für neue Renten ab 2027, liegt der Fonds 2070 um 1,6 Punkte höher.

**Im Modell:** Parameter `couple_pension_cap_factor` (Gesetz, Startjahr und Übergang), `couple_cap_share_men`, `couple_cap_share_women`, `couple_cap_share_trend_men`, `couple_cap_share_trend_women`, `couple_cap_mean_cut`, `couple_cap_form`, `couple_cap_new_pensions_only`, `couple_cap_age_decline` (Annahmen, `set_by: KI (Claude)`). Gleichungen `@eq-plafond-form`, `@eq-plafond-anhebung`, `@eq-plafond-neue-renten` und `@eq-beginn` im Kapitel «Leistungen». Code: `src/ahv_model/benefits/new_pensions.py` (`beginning`, `rule_of_the_beginning`, `with_rules_of_the_beginning`) und `src/ahv_model/benefits/couple_cap.py` (`share_undone`, `capped_share`, `couple_cap_lift`, `lift_of_new_pensions`, `cap_lift`, `lifted`), angewendet in `run_benefits`; neue Spalten `couple_cap_lift_men` und `couple_cap_lift_women`. Herleitung: `scripts/plafonierung.py`.

**Regler:** ja, `couple_pension_cap_factor` (150 bis 200 Prozent, Gruppe «Gesetz» auf der Seite «Selbst rechnen», Karte «Höchstbetrag der Renten eines Ehepaars»), und `couple_cap_new_pensions_only` (Karte «Höherer Plafond nur für neue Renten» unter «Mehr Regler: alle übrigen»). Die übrigen Annahmen haben Regler im Modell, aber nicht auf der Webseite: Sie ändern im Basisfall nichts.

**Geprüft:** `tests/test_couple_cap.py` (Basisfall bitgleich, Form gegen die Tabellen des Bundesrates, Anteile und Trend aus der Statistik, Eichung 2030 und Verlauf 2031 bis 2035, Gegenprobe mit rund 300 Franken, Wirkung steigt mit dem Plafond und ist bei 150 Prozent genau 0, Bundesbeitrag geht mit, Regler ohne Abbruch über den ganzen Bereich, auch genau 200 Prozent und 200 Prozent in jedem Jahr mit dem Basisjahr, das Basisjahr bleibt unberührt, Abbruch unter 150 Prozent, nur neue Renten gegen die Reihe des BSV vom 9.12.2026); `tests/test_new_pensions.py` (Punkt 7: jeder Hebel trifft genau die neuen Renten, bei Referenzalter 64, 65 und 66); `uv run ahv check` (Quellen und Fundstellen).

**Festgelegt von:** der KI (Claude).

<a id="c-3-12"></a>

## C-3.12 Spätere Kürzung der Ehemänner

**Frage:** Ab wann senkt die Rente der Frau die Rente des Ehemanns, wenn Frauen ihre Rente später beziehen?

**Entscheid:** Plafond und Teilung der Einkommen treffen den Ehemann um so viele Jahre später, wie die Frauen ihre
Rente später beziehen. Das gilt für AHV 21 und für jedes andere Referenzalter der Frauen.

1. Massgebend ist das Alter, ab dem die Frauen Ende Jahr beziehen: 64 Jahre bis 2024, 64,25 Jahre 2025, 65 Jahre ab
   2028. Mit einem höheren Referenzalter folgt es dem Bezug, also dem Anteil der Weitergabe.
2. Die Kürzungen je Altersjahr stehen in den Altersfaktoren der Männer. Unter 65 Jahren ist es eine Annahme aus dem
   Altersunterschied der Paare.
3. Bei den Frauen ändert sich nichts. Ihre Männer beziehen meist schon eine Rente, wenn sie selbst beginnen.

_Gilt ab Version 1.1._ Vorher änderte das Rentenalter der Frauen die Renten ihrer Männer nicht.

**Begründung:** Die Renten eines Ehepaares werden erst gekürzt, wenn beide Anspruch auf eine Altersrente haben (Art. 35
Abs. 1 AHVG), und die Einkommen der Ehejahre werden erst geteilt, wenn beide das Referenzalter erreicht haben
(Art. 29quinquies Abs. 3 AHVG). Darum sinkt die mittlere Rente eines Jahrgangs Männer zwischen 65 und 74 Jahren. Die
Altersfaktoren ([Entscheid C-3.8 (Altersfaktor des Bestands)](C-3-hoehe-der-altersrenten.md#c-3-8)) messen das an den
Jahren 2021 bis 2024, als die Frauen mit 64 Jahren bezogen. Ab 2028 beziehen sie mit 65 Jahren. Die Kürzung fällt nicht
weg, sie kommt ein Jahr später.

Die neuen Kürzungen eines Altersjahres sind der Abstand zwischen dem gemessenen Faktor und dem Anstieg, den es ohne neue
Kürzungen gäbe. Diesen Anstieg gibt es, weil verwitwete Männer einen Zuschlag erhalten. Mit 80 Jahren steht er in der
Statistik, mit 65 Jahren ist er fast null. Zusammengezählt ergeben die Kürzungen den Teil der Rente, der einem Mann bis
zu einem Alter bleibt. Verschiebt man diese Kurve um die Jahre, die die Frauen später beziehen, folgt die neue Rente.

**Quellen:**

- `ahvg_2026` (AHVG), Art. 29quinquies Abs. 3 Bst. a (S. 21), Art. 35 Abs. 1 Bst. a und Art. 35bis (S. 29).
- `bfs_ahv_renten_alter` (BFS, Würfel px-x-1305000000_103), Männer 65 bis 82 Jahre, Dezember 2021 bis 2024.
- `bfs_familien_schweiz_2021` (BFS, Familien in der Schweiz), S. 16, Grafik 3.2: Altersunterschied bei Paaren.

**Verworfene Alternativen:**

- Die Altersfaktoren 2026 bis 2028 anheben: Diese Jahrgänge behielten den Zuschlag ein Leben lang, spätere bekämen
  nichts.
- Nur AHV 21 abbilden: Ein höheres Referenzalter verschiebt die Kürzung nach derselben Regel.
- Ehepaare einzeln rechnen: verlangt Paare mit beiden Erwerbsbiografien
  ([Entscheid C-3.2 (Ohne Rentenformel je Person)](C-3-hoehe-der-altersrenten.md#c-3-2)).

**Wirkung:** Die Ausgaben sind ab 2026 etwas höher, weil die Männer die ungekürzte Rente ein Jahr länger erhalten: 2030 89, 2040 57 und
2070 58 Mio. Franken. Der Fonds liegt 2040 um 1,2 und 2070 um 2,8 Prozentpunkte einer Jahresausgabe tiefer (Lauf mit
`couple_cut_follows_wife` = 0 zum Vergleich). Ein höheres Referenzalter spart etwas weniger.

**Im Modell:** Parameter `couple_cut_follows_wife`, `couple_cut_men_before_entry`, `couple_cut_men_ratio_younger`,
`widowed_rise_men_at_entry` und `couple_cut_men_last_age`. Gleichungen `@eq-plafond-spaeter` und
`@eq-plafond-verschiebung` im Kapitel «Leistungen». Code `src/ahv_model/benefits/later_couple_cut.py`.

**Regler:** nein auf der Webseite; die Regel ist Gesetz, die übrigen Werte sind Hilfswerte.

**Geprüft:** `tests/test_later_couple_cut.py`.

**Festgelegt von:** der KI (Claude).

<a id="c-3-13"></a>

## C-3.13 Plafond der Ehepaare zusammen mit Gutschriften und Referenzalter

**Frage:** Was ändert ein höherer Plafond für Ehepaare an der Wirkung der Gutschriften und an der späteren Kürzung der Ehemänner?

**Entscheid:** Ohne Plafond geben die Gutschriften der Neurente 0,031 Minimalrenten mehr als heute. Dazwischen wächst ihre
Wirkung wie die Kosten des Plafonds. Die spätere Kürzung der Ehemänner wird im gleichen Mass kleiner.

1. Der Teil der Gutschriften ist 0,0464 Minimalrenten beim Plafond von 150 Prozent, 0,0693 bei 175 und 0,0774 bei 200 Prozent.
   So viel fällt nach der Anhebung durch den Plafond weg, wenn die Gutschriften wegfallen.
2. Der Faktor der späteren Kürzung ([Entscheid C-3.12 (Spätere Kürzung der
   Ehemänner)](C-3-hoehe-der-altersrenten.md#c-3-12)) gilt hoch eins minus den aufgehobenen Teil.
3. Jeder Hebel allein und der Basisfall ändern sich durch Punkt 1 nicht.

_Gilt ab Version 1.1._ Vorher wirkten Plafond und Gutschriften unabhängig voneinander.

**Begründung:** Von 434’000 Ehepaaren mit zwei Altersrenten sind 384’000 plafoniert. Bei ihnen ändern Gutschriften nichts,
weil beide Renten zusammen schon am Höchstbetrag stehen. Der Bundesrat sagt dasselbe: 92 Prozent der Paare haben
Gutschriften, bei 70 Prozent davon ohne Wirkung. Fällt der Plafond weg, wirken die Gutschriften auch bei ihnen. Schafft man
sie gleichzeitig ab, spart die AHV darum mehr als mit dem heutigen Plafond.

Zwischen 150 und 200 Prozent folgt die Wirkung dem Anteil der Paare, die nicht mehr plafoniert sind. Eine Rechnung mit der
Rentenformel und den Einkommen der Ehepaare gibt bei 160, 170, 180 und 190 Prozent 25, 53, 77 und 93 Prozent der ganzen
Wirkung. Die Kosten des Plafonds, die der Bundesrat nennt, liegen bei 36, 64, 82 und 94 Prozent. Die Formel dafür (`@eq-plafond-form`)
weicht für die Gutschriften höchstens 10 Prozentpunkte ab, eine gerade Linie 17. Mit einer geraden Linie hätte zudem ein
Plafond von 200 statt 195 Prozent den Fonds erhöht, sobald die Gutschriften wegfallen. Das kann nicht sein.

Die spätere Kürzung der Ehemänner ist zum grössten Teil der Plafond, der erst mit der Rente der Frau beginnt. Gibt es
keinen Plafond mehr, kommt auch nichts später.

**Quellen:**

- `bsv_ahv_statistik_2025` (AHV-Statistik 2025), S. 8: 384’000 von 434’000 Ehepaaren plafoniert.
- `ahvg_2026` (AHVG), Art. 29sexies Abs. 3, Art. 34 und Art. 35.
- `parlament_anfrage_05_1143` (Antwort des Bundesrates auf die Anfrage 05.1143, 2005), S. 3 (92 und 70 Prozent).
- `bfs_ahv_t09_3_einkommen_paare` (BFS, AHV-Statistik, Tabelle T9.3), Dezember 2025: massgebende Einkommen der Ehepaare für die
  Rechnung mit der Rentenformel.
- `br_botschaft_ehepaarinitiative_2025` (Botschaft des Bundesrates zur Volksinitiative, 2025), S. 57, Tabellen 16 und 17.

**Verworfene Alternativen:**

- Die Wirkung der Gutschriften unabhängig vom Plafond: rechnet die gemeinsame Wirkung beider Hebel zu klein.
- Eine gerade Linie zwischen 150 und 200 Prozent: weicht stärker von der Rentenformel ab und gibt nahe bei 200 Prozent ein
  falsches Vorzeichen.
- Den Wegfall der Gutschriften vor der Anhebung durch den Plafond abziehen: Der Plafond höbe ihn noch einmal an.

**Wirkung:** Nur wenn der Plafond höher ist als heute und zugleich die Gutschriften oder das Bezugsalter der Frauen
anders sind. Hebt man ab 2030 den Plafond auf und schafft zugleich die Gutschriften ab, liegt der Fonds 2040 bei −12,6 und 2070 bei −215,4
Prozent einer Jahresausgabe. Ohne diese Regel wären es −17,0 und −261,8 Prozent (`credit_effect_capped` = 0).

**Im Modell:** Parameter `credit_effect_capped`, Gleichung `@eq-gutschriften-plafond` im Kapitel «Leistungen». Code
`src/ahv_model/benefits/credits.py` und `later_couple_cut.py`.

**Regler:** nein; Plafond und Gutschriften haben eigene Regler.

**Geprüft:** `tests/test_cap_with_credits.py`.

**Festgelegt von:** der KI (Claude).

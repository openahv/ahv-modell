# C-7 Hilflosenentschädigung und übrige Ausgaben

Teil von [C Leistungen](README.md#c-leistungen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Zwei Posten neben den Renten: die Hilflosenentschädigung und die
übrigen Ausgaben (Durchführung und Verwaltung, Hilfsmittel, Beiträge an Organisationen, Rückvergütungen). Beide
starten mit ihrem gebuchten Betrag 2025; das sind Startwerte aus der Rechnung, keine Kalibrierungsfaktoren.

<a id="c-7-1"></a>

## C-7.1 Hilflosenentschädigung

**Frage:** Wie entwickelt sich die Hilflosenentschädigung der AHV?

**Entscheid:** Die Hilflosenentschädigung startet mit dem gebuchten Betrag 2025 und wächst mit der Minimalrente und
der Bevölkerung nach Altersklasse und Geschlecht, gewichtet mit dem Betrag je Person der AHV-Statistik.

1. Betrag$(t)$ = Betrag 2025 · $m_{\min}(t) / m_{\min}(2025)$ · $\sum_{k,s}$ (Dezembersumme 2025 · Bevölkerung$(t)$ /
   Bevölkerung 2025) / $\sum_{k,s}$ Dezembersumme 2025, je Fünfjahresklasse $k$ ab 60 Jahren und Geschlecht $s$. Die Bevölkerung
   ist das Mittel der beiden Jahresenden
   ([Entscheid C-5.8](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-8)).
2. Der Betrag je Person der Bevölkerung, in Minimalrenten gemessen, bleibt in jeder Klasse auf dem Stand vom
   Dezember 2025.
3. Der Startwert ist der gebuchte Betrag (732 Mio. Franken), kein Kalibrierungsfaktor.

**Begründung:** Mit dem Alter steigt der Anteil der Personen mit Hilflosenentschädigung stark, und die Zahl der
Hochaltrigen wächst bis 2130 stark. Ein festes Verhältnis zu den Altersrenten würde das unterschätzen, weil es nicht
sieht, dass die Bevölkerung innerhalb des Rentenalters älter wird. Die AHV-Statistik weist die Hilflosenentschädigungen
nach Geschlecht und Fünfjahresklasse aus; daraus folgt der Betrag je Person jeder Klasse. Die Entschädigung hängt
von der Höhe der Altersrente ab und folgt darum der Minimalrente (Verordnung über die Anpassungen ab 2027, Art. 5).

Die Statistik bestimmt die Verteilung nach Alter, die Betriebsrechnung die Höhe: Der gebuchte Betrag 2025 ist das
1,169-Fache der Dezembersummen der Statistik mal zwölf. Ein Startwert aus der Rechnung ist kein
Kalibrierungsfaktor; er steht aber mit seinem Verhältnis zur Statistik in derselben Tabelle des Methodenberichts
([Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4)). In der Rückrechnung liegt der
Betrag je Person der Klassen ab 80 Jahren 2021 bis 2023 unter jenem von 2015; die Hilflosenentschädigung des Modells
liegt dort über der Rechnung (Kapitel «Validierung»).

**Quellen:**

- `bfs_ahv_hilflosenentschaedigung_alter` (BFS, Hilflosenentschädigungen der AHV nach Geschlecht und Altersklasse),
  Fundstelle: Würfel px-x-1305000000_202, Summe der Leistungen, alle Grade, Dezember 2015 bis 2025 (Tabelle
  `helplessness_allowance_sums`).
- `bsv_svs_2026_ahv_finanzen` (BSV, AHV 2: Finanzen im Detail), Fundstelle: Blatt «AHV_AVS_2.2», Zelle CD29
  (Hilflosenentschädigungen 2025: 732,26 Mio. Franken).
- `bss_expertise_atlas_2026` (BSS, externe Expertise des revidierten AHV-Gesamtmodells für das BSV), Fundstelle: S. 18
  (Hilflosenentschädigung im festen Verhältnis zu den Altersrenten).
- `rentenanpassung_2027` (Fedlex, Verordnung über Anpassungen ab 2027), Fundstelle: Art. 5 (Leistungen, die vom
  Betrag der ordentlichen Rente abhängen, werden entsprechend erhöht).

**Verworfene Alternativen:**

- Festes Verhältnis zu den Altersrenten, wie das Gesamtmodell des BSV: unterschätzt das Wachstum der Hochaltrigen. Die
  Wirkung unten rechnet mit den Altersrenten in der Schweiz, das BSV nimmt die ganze Altersrentensumme.
- Kalibrierungsfaktor auf die Statistik statt Startwert aus der Rechnung: höchstens ein Faktor je Modul.
- Einzelne Alter: Die Statistik weist nur Fünfjahresklassen aus.

**Wirkung:** Im festen Verhältnis zu den Altersrenten lägen die Ausgaben 2040 um 0,22, 2070 um 0,49 und 2130 um 0,70
Prozent tiefer; 15 von 15 Jahren lägen innerhalb ±1 Prozent neben dem BSV (Methodenbericht, Kapitel «Leistungen»,
Tabelle der Alternativen; gerechnet von `uv run ahv build-docs`).

**Im Modell:** Parameter `helplessness_allowance_start` und `helplessness_onset_shift` (Beginn der Pflege, im Basisfall 0,
[Entscheid L-3.6](L-3-sensitivitaet-und-unsicherheit.md#l-3-6)); Tabelle `helplessness_allowance_sums`. Methodenbericht,
Kapitel «Leistungen», Abschnitt «Weitere Leistungen» (Gleichung `@eq-hilflosenentschaedigung`). Code:
`src/ahv_model/benefits/other_expenditure.py`, Funktion `helplessness_allowances`; `src/ahv_model/age_groups.py`,
Funktion `population_by_age_class`; `src/ahv_model/benefits/drivers.py`, Funktion `scaled_with`.

**Regler:** ja, technisch: `helplessness_allowance_start` (500 bis 1’200 Mio. Franken). Der Startwert ist ein gebuchter
Betrag, keine Annahme; der Regler erlaubt den Betrag einer anderen Rechnung.

**Geprüft:** `tests/test_benefits_docs.py` (`test_helplessness_row_follows_the_formula_of_the_text`,
`test_alternatives_have_one_row_per_alternative_and_the_helplessness_row`); `tests/test_benefits_model.py`
(`test_expenditure_2025_meets_the_accounts_item_by_item`).

**Festgelegt von:** der KI (Claude).

<a id="c-7-2"></a>

## C-7.2 Übrige Ausgaben

**Frage:** Wie entwickeln sich die übrigen Ausgaben der AHV?

**Entscheid:** Die übrigen Ausgaben starten mit dem gebuchten Betrag 2025 und wachsen mit den ordentlichen Renten.

1. Startwert: Ausgaben 2025 minus ordentliche Renten minus Hilflosenentschädigungen = 53’334,92 − 52’092,06 − 732,26
   = 510,60 Mio. Franken.
2. Der Startwert ist kein Kalibrierungsfaktor.

**Begründung:** Die übrigen Ausgaben umfassen Durchführung und Verwaltung, Hilfsmittel, Beiträge an Organisationen und
Rückvergütungen. Sie entstehen mit den Leistungen, die die AHV ausrichtet; eine amtliche Projektion je Unterposten
gibt es nicht. Darum wachsen sie mit den ordentlichen Renten. Der Startwert ist die Differenz der Betriebsrechnung
2025, damit die Ausgaben 2025 genau stimmen. In der Rückrechnung zeigt das Verhältnis zu den ordentlichen Renten
2015 bis 2023 keinen Trend; 2024 bricht es durch die Kosten der Fondsverwaltung (Kapitel «Validierung»).

**Quellen:**

- `bsv_svs_2026_ahv_finanzen` (BSV, AHV 2: Finanzen im Detail), Fundstelle: Blatt «AHV_AVS_2.2», Zellen CD47
  (Ausgaben 2025), CD26 (Ordentliche Renten 2025) und CD29 (Hilflosenentschädigungen 2025).

**Verworfene Alternativen:**

- Eigener Treiber je Unterposten: keine amtliche Grundlage je Posten.
- Nominal feste übrige Ausgaben: sie würden real schrumpfen, obwohl die Zahl der Renten und Leistungen wächst.

**Wirkung:** in Worten: Der Posten macht 2025 rund ein Prozent der Ausgaben aus (510,60 von 53’334,92 Mio. Franken)
und behält diesen Anteil an den ordentlichen Renten. Ein eigener Lauf mit einer Alternative liegt nicht im Repo.

**Im Modell:** Parameter `expenditure_start`, `ordinary_pensions_start`, `helplessness_allowance_start`. Code:
`src/ahv_model/benefits/other_expenditure.py`, Funktion `other_expenditure_start` (Abbruch, wenn die Ausgaben kleiner
wären als Renten und Hilflosenentschädigungen); `src/ahv_model/benefits/drivers.py`, Funktion `scaled_with`.
Jahrestabelle, Spalte `other_expenditure`.

**Regler:** ja, technisch: `expenditure_start` (53’000 bis 56’000 Mio. Franken), `ordinary_pensions_start` (50’000 bis
52’500 Mio. Franken) und `helplessness_allowance_start` (500 bis 1’200 Mio. Franken). Die Startwerte sind gebuchte
Beträge, keine Annahmen; die Regler erlauben die Beträge einer anderen Rechnung.

**Geprüft:** `tests/test_benefits_model.py` (`test_expenditure_is_the_sum_of_its_items`,
`test_expenditure_2025_meets_the_accounts_item_by_item`); `tests/test_benefits_docs.py`
(`test_the_model_reproduces_the_total_of_the_accounts_2025`).

**Festgelegt von:** der KI (Claude).

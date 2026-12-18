# D-6 Ergänzungsleistungen und Solidaritätsfonds

Teil von [D Finanzen](README.md#d-finanzen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Das Modell rechnet die Ergänzungsleistungen (EL) zur AHV als eigene Linie neben der AHV: Sie zahlen Bund und Kantone, nicht der AHV-Fonds. Der Reformhebel «Solidaritätsfonds für EL» legt dafür ein Kapital pro Geburt an. Diese Seite regelt die Zahlengrundlage der EL, ihre Fortschreibung, die Aufteilung auf Bund und Kantone und den Solidaritätsfonds. Die Formeln stehen im Kapitel «Reformmodule» des Methodenberichts.

<a id="d-6-1"></a>

## D-6.1 Grundlage der Ergänzungsleistungen zur AHV

**Frage:** Welche amtlichen Zahlen tragen die Rechnung der Ergänzungsleistungen zur AHV, und was zählt dazu?

**Entscheid:** Das Modell stützt die EL zur AHV (Alters- und Hinterlassenenversicherung) auf die Statistik des BSV für 2025: Ausgaben, Personen mit EL und Aufteilung nach Art der Leistung.

1. Ausgaben 2025: 3’639,7 Mio. Franken (Altersversicherung 3’590,9, Hinterlassenenversicherung 48,8), davon Existenzsicherung 1’778,6, heimbedingte Mehrkosten 1’514,7, Krankheits- und Behinderungskosten 346,4.
2. Personen mit EL zur AHV 2025: 235’102 (231’853 zur Altersversicherung, 3’249 zur Hinterlassenenversicherung). Die mittlere EL je Person und Jahr ist 15’481 Franken.
3. Die EL zur IV zählen nicht; sie hängen nicht an der Zahl der Altersrenten.
4. Die EL sind kein Teil der Rechnung der AHV und verändern den AHV-Fonds nicht.

**Begründung:** Die amtliche Statistik gibt die Ausgaben je Jahr, die Personen und die Aufteilung nach Art der Leistung; das reicht für eine Rechnung «Fälle mal mittlere EL». Die EL zur Alters- und Hinterlassenenversicherung zusammen sind die Kosten, die aus Sicht der AHV-Bevölkerung anfallen. Die EL stehen ausserhalb der AHV (Art. 13 ELG: Bund und Kantone tragen sie), darum bleibt der Fonds der AHV unberührt; ein Test prüft das. Die Zahlen liegen nur als Excel-Datei des BSV vor, die das BSV nicht zur Weitergabe freigibt: Die Originaldatei liegt lokal, im Repo stehen Verweis und Prüfsumme (Entscheid Q-1).

**Quellen:**

- `bsv_svs_2026_el_finanzen`: BSV, Blatt «EL_PC_2.2», Zeilen 3 bis 5, 14 bis 17, 26 und 29, Spalte BK (2025).
- `bsv_svs_2026_el_beziehende`: BSV, Blatt «EL_PC_3.3», Zeilen 3, 4 und 7, Spalte BL (2025).
- `elg_2026`: ELG, Art. 13 (Finanzierung durch Bund und Kantone).

**Verworfene Alternativen:**

- Nur die EL zur Altersversicherung: liesse die Hinterlassenen aus, die die AHV ebenfalls betreffen; der Unterschied ist 1,3 Prozent der Ausgaben.
- EL zur AHV und IV zusammen: Die IV-Fälle folgen nicht der Zahl der Altersrenten.
- Rechnung der EL im AHV-Fonds: verfälschte die Finanzlage der AHV um Beträge, die sie nicht zahlt.

**Wirkung:** Im Basisfall zeigt das Modell die EL als eigene Linie: 3’640 Mio. Franken 2025, 6’936 Mio. 2050 und 17’318 Mio. 2100 zu laufenden Preisen (8’309 Mio. zu Preisen von 2025); auf den AHV-Fonds wirken sie nicht (Läufe der Jahrestabelle des Basisfalls).

**Im Modell:** Parameter `el_ahv_cost_per_case_start`; Funktion `run_supplementary_benefits` in `src/ahv_model/benefits/supplementary.py`; Spalten `el_ahv_*` der Jahrestabelle.

**Regler:** ja: mittlere EL je Person im Basisjahr (8’000 bis 30’000 Franken).

**Geprüft:** `tests/test_el_solidarity.py` (`test_el_of_the_base_year_hits_the_official_numbers`, `test_el_do_not_touch_the_fund_of_the_ahv`).

**Festgelegt von:** der KI (Claude).

<a id="d-6-2"></a>

## D-6.2 Fortschreibung der Ergänzungsleistungen

**Frage:** Wie schreibt das Modell die Zahl der EL-Fälle und die mittlere EL je Fall fort?

**Entscheid:** Fälle gleich Altersrenten in der Schweiz mal Quote (letzter Wert, einstellbar); mittlere EL je Fall gleich Wert des Basisjahres mal Rentenindex, mit einem zusätzlichen realen Wachstum (Vorgabe 0, einstellbar).

1. Fälle: $Z(t) = \pi\,Z^{\text{AHV}}(t)$, mit $\pi = 0{,}1293$ (235’102 Personen je 1’818’158 Altersrenten in der Schweiz, Dezember 2025).
2. Mittlere EL je Fall: $c(t) = c(0)\,I(t)/I(0)\,(1+g)^t$ mit dem Rentenindex (Mischindex) $I$ und dem Wachstum $g$ (Vorgabe 0).
3. Die EL sind das Produkt: $\mathrm{EL}(t) = Z(t)\,c(t)$.

**Begründung:** Wer nur seine Altersrente hat, bezieht EL, wenn sie zum Leben nicht reicht; mit mehr Altersrenten steigt die Zahl der EL-Fälle. Die Quote lag 2012 bis 2025 zwischen 12,2 und 12,7 Prozent der Rentnerinnen und Rentner (Altersversicherung, Definition des BSV): Der letzte Wert ist eine ruhige Annahme, und sie bleibt als Einstellung veränderbar. Das Modell rechnet die Quote mit seiner eigenen Grundgesamtheit (Altersrenten in der Schweiz im Dezember), damit der Fall 2025 aufgeht; die Quote des BSV (12,28 Prozent) hat eine andere Grundgesamtheit. Die Beträge für den Lebensbedarf kann der Bundesrat bei der Neufestsetzung der Renten anpassen (Art. 19 ELG, Art. 33ter AHVG); der Rentenindex ist darum der gesetzlich verankerte Massstab für den Teil der Existenzsicherung. Heimkosten und Krankheitskosten bestimmen Kantone und Versicherer, ohne amtliche Fortschreibung. Die mittlere EL je Person stieg von 2015 bis 2025 um 12,1 Prozent, der Rentenindex um 7,3 Prozent, also rund 0,4 Prozent pro Jahr schneller. Die Vorgabe 0 folgt dem Gesetz und ist die eher tiefe Rechnung; das zusätzliche Wachstum ist einstellbar. Der Test rechnet die mittlere EL von 2025 mit dem Rentenindex auf 2015, 2018, 2020, 2022 und 2024 zurück und trifft die amtlichen Werte auf 5 Prozent.

**Quellen:**

- `bsv_svs_2026_el_finanzen`, `bsv_svs_2026_el_beziehende`: Ausgaben und Personen 2012 bis 2025.
- `elg_2026`: ELG, Art. 19 (Anpassung der Leistungen).
- `ahvg_2026`: AHVG, Art. 33ter (Anpassung der Renten an die Lohn- und Preisentwicklung).
- `bfs_ahv_renten_alter`: Altersrenten in der Schweiz im Dezember 2025.

**Verworfene Alternativen:**

- Quote der Altersversicherung nach der Definition des BSV: andere Grundgesamtheit, der Fall 2025 ginge nicht auf.
- Fortschreibung mit dem Lohnindex allein: rechnet die Kosten der EL höher, als das Gesetz für den Lebensbedarf vorsieht.
- Fortschreibung des Trends 2015 bis 2025: ohne Begründung für die Zukunft.
- Quote nach Alter: Die Statistik des BSV liegt nicht nach Alter vor.

**Wirkung:** Die EL zur AHV steigen im Basisfall mit den Altersrenten und dem Rentenindex von 3’640 Mio. Franken (2025) auf 6’936 Mio. (2050) und 17’318 Mio. (2100), zu Preisen von 2025 von 3’640 auf 5’473 und 8’309 Mio. Mit einem zusätzlichen Wachstum von 1 Prozent pro Jahr liegen sie 2060 über dem 1,3-fachen des Basisfalls (Test).

**Im Modell:** Parameter `el_ahv_take_up_rate`, `el_ahv_real_cost_growth`; Gleichungen `@eq-el-faelle` und `@eq-el-kosten` im Kapitel «Reformmodule»; Funktion `run_supplementary_benefits`.

**Regler:** ja: Quote 8 bis 20 Prozent, zusätzliches reales Wachstum −1 bis +3 Prozent pro Jahr.

**Geprüft:** `tests/test_el_solidarity.py` (`test_back_calculation_with_the_pension_index_hits_the_official_years`, `test_el_follow_the_pension_index_and_the_take_up_rate`).

**Festgelegt von:** der KI (Claude).

<a id="d-6-3"></a>

## D-6.3 Aufteilung auf Bund und Kantone

**Frage:** Wie teilt das Modell die EL zur AHV auf Bund und Kantone auf?

**Entscheid:** Der Bund trägt fünf Achtel des Teils «Existenzsicherung», die Kantone den Rest. Der Anteil der Existenzsicherung an den EL bleibt auf dem Wert des Basisjahres (48,9 Prozent).

1. Bund gleich $\tfrac58 \cdot \sigma \cdot \mathrm{EL}$, Kantone gleich $\mathrm{EL}$ minus Bund (Gleichung `@eq-el-bund`).
2. Heimbedingte Mehrkosten und Krankheits- und Behinderungskosten tragen die Kantone allein.

**Begründung:** Das Gesetz teilt die jährlichen EL zu fünf Achteln dem Bund und zu drei Achteln den Kantonen zu (Art. 13 Abs. 1 ELG); bei Personen im Heim trägt der Bund fünf Achtel nur bis zur Höhe von Lebensbedarf, Mietzins und Pauschalen (Art. 13 Abs. 2), und die Krankheits- und Behinderungskosten finanzieren die Kantone allein (Art. 16). Die amtlichen Zahlen stimmen mit dieser Auslegung überein: Der Bundesbeitrag war 2012 bis 2025 in jedem Jahr genau fünf Achtel der Existenzsicherung (2025: 1’111,6 von 1’778,6 Mio. Franken, Test). Den Anteil der Existenzsicherung hält das Modell fest, weil keine amtliche Fortschreibung vorliegt; verschiebt sich das Verhältnis zu den Heimkosten, trägt der Bund einen anderen Anteil.

**Quellen:**

- `elg_2026`: ELG, Art. 13 Abs. 1 und 2, Art. 16.
- `bsv_svs_2026_el_finanzen`: Blatt «EL_PC_2.2», Zeilen 4, 5 und 15.

**Verworfene Alternativen:**

- Bund gleich fünf Achtel aller EL: stimmt nicht mit den Zahlen überein (er trüge 2’275 statt 1’112 Mio. Franken).
- Fester Anteil des Bundes von 30,5 Prozent: richtig für 2025, aber ohne Regel dahinter.

**Wirkung:** 2025 trägt der Bund 1’112 und tragen die Kantone 2’528 Mio. Franken; 2100 sind es 5’289 und 12’029 Mio. zu laufenden Preisen (Basisfall).

**Im Modell:** Parameter `el_ahv_federal_share`, `el_ahv_subsistence_share`; Gleichung `@eq-el-bund`.

**Regler:** Anteil der Existenzsicherung ja (20 bis 80 Prozent); der Bundesanteil von fünf Achteln nein (Gesetz).

**Geprüft:** `tests/test_el_solidarity.py` (`test_federal_share_is_five_eighths_of_the_subsistence_part_in_every_official_year`).

**Festgelegt von:** der KI (Claude).

<a id="d-6-4"></a>

## D-6.4 Solidaritätsfonds für Ergänzungsleistungen

**Frage:** Wie rechnet das Modell einen Fonds, der pro Geburt gespeist wird und später Ergänzungsleistungen zur AHV zahlt?

**Entscheid:** Ein gemeinsamer Fonds nimmt ab dem Startjahr (Vorgabe 2030) pro Geburt einen Betrag auf (Vorgabe beim Einschalten 5’000 Franken) und zahlt ab dem Auszahlungsjahr (Vorgabe 2095) die EL zur AHV, bis er leer ist. Er entlastet Bund und Kantone, nicht die AHV.

1. Einlage, Finanzierung (Bund oder AHV-Fonds), Preisanpassung und Rendite wie beim Kapital pro Geburt ([Entscheid D-5.2 (Finanzierung und Anlage)](D-5-kapital-pro-geburt.md#d-5-2)); im Basisfall ist der Fonds aus.
2. Auszahlung: Anteil der EL zur AHV, höchstens der Fonds (Vorgabe: alle EL), Gleichung `@eq-sol-fonds`; der Fonds wird nie negativ.
3. Der Fonds zeigt Vermögen, Auszahlungen und den Anteil der EL, den er deckt; die EL nach dem Fonds und der Rest für Bund und Kantone sind eigene Spalten.
4. Zahlt der AHV-Fonds die Einlagen, sind sie eine Ausgabe der AHV und zählen nicht zur Grundlage des Bundesbeitrags ([Entscheid D-5.4 (Ersatz der AHV-Rente)](D-5-kapital-pro-geburt.md#d-5-4)).

**Begründung:** Die Idee eines gemeinsamen Fonds aus Geburtenbeiträgen, der erst Jahrzehnte später Ergänzungsleistungen zahlt, verlangt keine Rente je Person: Die Leistung ist der Betrag, den die EL kosten, und der Fonds trägt ihn, solange sein Vermögen reicht. Das Auszahlungsjahr 2095 ist das Jahr, in dem der erste Jahrgang das Referenzalter erreicht. Dass der Fonds Bund und Kantone entlastet, folgt aus Art. 13 ELG: Sie tragen die EL, die AHV nicht. Zahlt der AHV-Fonds die Einlagen, kostet das die AHV, ohne dass sie von den EL entlastet wird; das macht die Einstellung sichtbar. Der Fonds deckt die EL zu 100 Prozent bis zum Jahr, in dem er leer wird; danach deckt er nur noch, was die jüngsten Einlagen hergeben.

**Quellen:**

- `elg_2026`: ELG, Art. 13 (Bund und Kantone tragen die EL).
- `bsv_fp_2026_lesehilfe`: BSV, Finanzperspektiven 2026, S. 4, Kommentar 11 (Rendite).

**Verworfene Alternativen:**

- Feste jährliche Auszahlung: braucht einen Betrag, den das Gesetz nicht nennt.
- Auszahlung nur an Personen des Jahrgangs, der eingezahlt hat: verlangt einen Anspruch je Person, den es bei den EL nicht gibt (sie hängen am Bedarf).
- Fonds ohne Grenze (nie leer): wäre eine Schuld, kein Fonds.

**Wirkung:** Mit 5’000 Franken pro Geburt ab 2030, dem Bund als Zahler und 2 Prozent real beträgt das Vermögen 2094 rund 56,6 Mrd. Franken (Preise von 2025); der Fonds zahlt 2095 bis 2101 alle EL zur AHV (8,0 Mrd. 2095, 8,3 Mrd. 2100 zu Preisen von 2025) und ist 2102 leer; 2130 deckt er noch 4,5 Prozent. Bei 3 Prozent real reicht er bis 2106, bei 4 Prozent bis 2118 (Tabelle in [Empfindlichkeit der Reformhebel](../hebel-empfindlichkeit.md), erzeugt von `scripts/hebel_empfindlichkeit.py`).

**Im Modell:** Parameter `solidarity_fund_amount`, `solidarity_fund_start_year`, `solidarity_fund_payout_start_year`, `solidarity_fund_payout_share`, `solidarity_fund_price_indexed`, `solidarity_fund_financed_by_ahv`, `solidarity_fund_return_difference`; Funktion `solidarity_fund` in `src/ahv_model/reforms/solidarity.py`.

**Regler:** ja: Betrag 0 bis 50’000 Franken in Stufen von 500, Startjahr, Auszahlungsjahr, Anteil, Preisanpassung, Finanzierung, Rendite.

**Geprüft:** `tests/test_el_solidarity.py` (`test_solidarity_fund_balance_closes_and_never_pays_more_than_the_el`, `test_solidarity_fund_by_hand`, `test_solidarity_fund_runs_empty_and_the_ahv_pays_only_when_it_finances`).

**Festgelegt von:** der KI (Claude).

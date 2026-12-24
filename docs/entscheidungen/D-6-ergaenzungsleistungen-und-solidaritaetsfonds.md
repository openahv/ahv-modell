# D-6 Ergänzungsleistungen und Solidaritätsfonds

Teil von [D Finanzen](README.md#d-finanzen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Das Modell rechnet die Ergänzungsleistungen (EL) zur AHV als eigene Linie neben der AHV: Sie zahlen Bund und Kantone, nicht der AHV-Fonds. Der Reformhebel «Solidaritätsfonds für EL» legt dafür einen gemeinsamen Topf an, in den pro Geburt ein Betrag fliesst. Diese Seite regelt die Zahlengrundlage der EL, ihre Fortschreibung, die Aufteilung auf Bund und Kantone und den Solidaritätsfonds. Die Formeln stehen im Kapitel «Reformmodule» des Methodenberichts.

<a id="d-6-1"></a>

## D-6.1 Grundlage der Ergänzungsleistungen zur AHV

**Frage:** Welche amtlichen Zahlen tragen die Rechnung der Ergänzungsleistungen zur AHV, und was zählt dazu?

**Entscheid:** Das Modell stützt die EL zur AHV (Alters- und Hinterlassenenversicherung) auf die Statistik des BSV für 2025: Ausgaben, Personen mit EL und Aufteilung nach Art der Leistung.

1. Ausgaben 2025: 3’639,7 Mio. Franken (Altersversicherung 3’590,9, Hinterlassenenversicherung 48,8), davon Existenzsicherung 1’778,6, heimbedingte Mehrkosten 1’514,7, Krankheits- und Behinderungskosten 346,4.
2. Personen mit EL zur AHV 2025: 235’102 (231’853 zur Altersversicherung, 3’249 zur Hinterlassenenversicherung). Die mittlere EL je Person und Jahr ist 15’481 Franken.
3. Die EL zur IV zählen nicht; sie hängen nicht an der Zahl der Altersrenten.
4. Die Personen zählen Ende Jahr, die Beträge folgen der mittleren Zahl der Altersrenten des Jahres, wie die Renten
   ([Entscheid C-5.8](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-8)).
5. Die EL sind kein Teil der Rechnung der AHV und verändern den AHV-Fonds nicht.

**Begründung:** Die amtliche Statistik gibt die Ausgaben je Jahr, die Personen und die Aufteilung nach Art der Leistung; das reicht für eine Rechnung «Fälle mal mittlere EL». Die EL zur Alters- und Hinterlassenenversicherung zusammen sind die Kosten, die aus Sicht der AHV-Bevölkerung anfallen. Die EL sind kein Teil der AHV, auch wenn sie «EL zur AHV» heissen: Sie ergänzen die Rente, wenn sie nicht zum Leben reicht, und Bund und Kantone zahlen sie aus Steuern (Art. 13 ELG). Sinken die EL, sparen Bund und Kantone; die AHV spart dadurch nichts, ihr Fonds bleibt unberührt (ein Test prüft das). Umgekehrt gilt: Sinken die AHV-Renten, steigen die EL. Die Zahlen liegen nur als Excel-Datei des BSV vor, die das BSV nicht zur Weitergabe freigibt: Die Originaldatei liegt lokal, im Repo stehen Verweis und Prüfsumme ([Entscheid Q-1.5 (Originaldateien und Prüfsummen)](Q-1-quellen.md#q-1-5)).

**Quellen:**

- `bsv_svs_2026_el_finanzen`: BSV, Blatt «EL_PC_2.2», Zeilen 3 bis 5, 14 bis 17, 26 und 29, Spalte BK (2025).
- `bsv_svs_2026_el_beziehende`: BSV, Blatt «EL_PC_3.3», Zeilen 3, 4 und 7, Spalte BL (2025).
- `elg_2026`: ELG, Art. 13 (Finanzierung durch Bund und Kantone).

**Verworfene Alternativen:**

- Nur die EL zur Altersversicherung: liesse die Hinterlassenen aus, die die AHV ebenfalls betreffen; der Unterschied ist 1,3 Prozent der Ausgaben.
- EL zur AHV und IV zusammen: Die IV-Fälle folgen nicht der Zahl der Altersrenten.
- Rechnung der EL im AHV-Fonds: verfälschte die Finanzlage der AHV um Beträge, die sie nicht zahlt.

**Wirkung:** Im Basisfall zeigt das Modell die EL als eigene Linie: 3’640 Mio. Franken 2025, 6’947 Mio. 2050 und 17’381 Mio. 2100 zu laufenden Preisen (8’339 Mio. zu Preisen von 2025); auf den AHV-Fonds wirken sie nicht (Läufe der Jahrestabelle des Basisfalls).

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

**Begründung:** Wer nur seine Altersrente hat, bezieht EL, wenn sie zum Leben nicht reicht; mit mehr Altersrenten steigt die Zahl der EL-Fälle. Die Quote lag 2012 bis 2025 zwischen 12,2 und 12,7 Prozent der Rentnerinnen und Rentner (Altersversicherung, Definition des BSV): Der letzte Wert ist eine ruhige Annahme, und sie bleibt als Einstellung veränderbar. Das Modell rechnet die Quote mit seiner eigenen Grundgesamtheit (Altersrenten in der Schweiz im Dezember), damit der Fall 2025 aufgeht; die Quote des BSV (12,28 Prozent) hat eine andere Grundgesamtheit. Die Beträge für den Lebensbedarf kann der Bundesrat bei der Neufestsetzung der Renten anpassen (Art. 19 ELG, Art. 33ter AHVG); der Rentenindex ist darum der gesetzlich verankerte Massstab für den Teil der Existenzsicherung. Heimkosten und Krankheitskosten bestimmen Kantone und Versicherer. Das BSV schreibt sie bis 2030 fort, für die Jahre danach gibt es keine amtliche Zahl. Die mittlere EL je Person stieg von 2015 bis 2025 um 12,1 Prozent, der Rentenindex um 7,3 Prozent, also rund 0,4 Prozent pro Jahr schneller. Die Vorgabe 0 folgt dem Gesetz und ist die eher tiefe Rechnung; das zusätzliche Wachstum ist einstellbar.

Vergleich mit dem BSV: Dessen Finanzperspektiven der EL vom 2.7.2026 reichen bis 2030 und nennen für die jährlichen EL zur AHV (ohne Krankheitskosten, Preise von 2025) 3’293 Mio. Franken für 2025, 3’555 für 2027 und 3’907 für 2030. Das Modell liegt 2027 um 4 und 2030 um 6 Prozent tiefer (3’426 und 3’682). Das BSV schätzt für die mittlere EL ein Wachstum, das nicht vom Rentenindex kommt, und für die Heimkosten eine eigene Rate aus den letzten zehn Jahren. Über 2030 hinaus publiziert es nichts, darum bleibt die Vorgabe bei 0, und die Empfindlichkeit steht in der Tabelle: Mit 0,4 Prozent zusätzlichem Wachstum pro Jahr kosten die EL 2095 10,6 statt 8,1 Mrd. Franken. Der Test rechnet die mittlere EL von 2025 mit dem Rentenindex auf 2015, 2018, 2020, 2022 und 2024 zurück und trifft die amtlichen Werte auf 5 Prozent.

Ein Gesetz fehlt in dieser Rechnung. Das Parlament hat am 20. Juni 2025 beschlossen, dass die EL auch Hilfe und Unterstützung zu Hause bezahlen, voraussichtlich ab dem 1. Januar 2028 und auf Kosten der Kantone. Das BSV rechnet es in zwei Varianten ein: Die Krankheits- und Behinderungskosten der EL zur AHV steigen bis 2030 auf 578 bis 756 Mio. Franken, von 375 Mio. im Jahr 2027. Mit allen EL kommt das BSV 2030 auf 4’486 bis 4’664 Mio. Franken, das Modell auf 4’070 Mio., also 9 bis 13 Prozent weniger (Preise von 2025). Davon erklärt das Gesetz 168 bis 346 Mio. Den Fonds der AHV berührt das nicht.

**Quellen:**

- `bsv_svs_2026_el_finanzen`, `bsv_svs_2026_el_beziehende`: Ausgaben und Personen 2012 bis 2025.
- `elg_2026`: ELG, Art. 19 (Anpassung der Leistungen).
- `ahvg_2026`: AHVG, Art. 33ter (Anpassung der Renten an die Lohn- und Preisentwicklung).
- `bsv_el_finanzperspektiven_2026`: BSV, Tabelle 2 und Tabelle 5 (EL zur AHV bis 2030, Preise von 2025, mit den höchsten und den tiefsten Kosten des neuen Gesetzes; Kopf der Tabellen: Inkrafttreten vorgesehen am 1.1.2028).
- `bfs_el_quote_alter`: BFS, Würfel px-x-1305020000_105 (EL-Quoten nach Altersklasse, 2008 bis 2025).
- `bfs_ahv_renten_alter`: Altersrenten in der Schweiz im Dezember 2025.

**Verworfene Alternativen:**

- Quote der Altersversicherung nach der Definition des BSV: andere Grundgesamtheit, der Fall 2025 ginge nicht auf.
- Fortschreibung mit dem Lohnindex allein: rechnet die Kosten der EL höher, als das Gesetz für den Lebensbedarf vorsieht.
- Fortschreibung des Trends 2015 bis 2025: ohne Begründung für die Zukunft.
- Quote nach Alter: Das BFS veröffentlicht sie (Ende 2025 11,1 Prozent von 65 bis 79 und 15,0 Prozent ab 80 Jahren). Sie ist nicht stabil: Ab 80 Jahren sinkt sie seit 2012, darunter steigt sie, zusammen bleibt sie bei 12 bis 13 Prozent. Bleiben die Quote und der Anteil im Heim jeder Altersgruppe wie 2025, kosten die EL 2050 nach eigener Rechnung rund 9 Prozent mehr, mit der Quote allein 3 Prozent. Läuft der Trend weiter, sind es bis zu 9 Prozent weniger. Eine Annahme über das Profil wäre nicht besser belegt als die feste Quote.
- Die amtliche Reihe bis 2030 übernehmen, samt dem neuen Gesetz: wäre eine Eichung an einer fremden Projektion und endet 2030.

**Wirkung:** Die EL zur AHV steigen im Basisfall mit den Altersrenten und dem Rentenindex von 3’640 Mio. Franken (2025) auf 6’947 Mio. (2050) und 17’381 Mio. (2100), zu Preisen von 2025 von 3’640 auf 5’482 und 8’339 Mio. Mit einem zusätzlichen Wachstum von 1 Prozent pro Jahr liegen sie 2060 über dem 1,3-fachen des Basisfalls (Test).

**Im Modell:** Parameter `el_ahv_take_up_rate`, `el_ahv_real_cost_growth`; Gleichungen `@eq-el-faelle` und `@eq-el-kosten` im Kapitel «Reformmodule»; Funktion `run_supplementary_benefits`.

**Regler:** ja: Quote 8 bis 20 Prozent, zusätzliches reales Wachstum −1 bis +3 Prozent pro Jahr.

**Geprüft:** `tests/test_el_solidarity.py` (`test_back_calculation_with_the_pension_index_hits_the_official_years`, `test_el_follow_the_pension_index_and_the_take_up_rate`, `test_el_against_the_financial_perspectives_of_the_bsv`).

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

**Wirkung:** 2025 trägt der Bund 1’112 und tragen die Kantone 2’528 Mio. Franken; 2100 sind es 5’308 und 12’072 Mio. zu laufenden Preisen (Basisfall).

**Im Modell:** Parameter `el_ahv_federal_share`, `el_ahv_subsistence_share`; Gleichung `@eq-el-bund`.

**Regler:** Anteil der Existenzsicherung ja (20 bis 80 Prozent); der Bundesanteil von fünf Achteln nein (Gesetz).

**Geprüft:** `tests/test_el_solidarity.py` (`test_federal_share_is_five_eighths_of_the_subsistence_part_in_every_official_year`).

**Festgelegt von:** der KI (Claude).

<a id="d-6-4"></a>

## D-6.4 Solidaritätsfonds für Ergänzungsleistungen

**Frage:** Wie rechnet das Modell einen Fonds, der pro Geburt gespeist wird und später Ergänzungsleistungen zur AHV zahlt?

**Entscheid:** Ein gemeinsamer Topf nimmt ab 2030 pro Geburt einen Betrag auf (Vorschlag 5’000 Franken). Ab 2095 zahlt er dauerhaft so viel an die EL, dass sein Wert zu festen Preisen gleich bleibt. Er entlastet Bund und Kantone, nicht die AHV.

1. Einlage, Zahler, Rendite und Bundesbeitrag wie beim Kapital pro Geburt, mit eigenen Reglern ([Entscheid D-5.2 (Finanzierung und Anlage)](D-5-kapital-pro-geburt.md#d-5-2), [Entscheid D-5.4 (Ersatz der AHV-Rente)](D-5-kapital-pro-geburt.md#d-5-4)); im Basisfall ist der Topf aus.
2. Auszahlung «dauerhaft» (Vorgabe): jedes Jahr die reale Rendite und die neuen Einlagen, Gleichung `@eq-sol-dauerhaft`; der Topf schrumpft real nicht und wird nie leer.
3. Auszahlung «alle EL, bis der Topf leer ist» (Einstellung, vorher Vorgabe): Gleichung `@eq-sol-fonds` ohne Rest im Topf.
4. In beiden Fällen zahlt der Topf nie mehr als die EL kosten; ein tieferer Höchstanteil ist einstellbar.
5. Die Entlastung verteilt sich wie die EL: Der Bund spart fünf Achtel des Teils der Existenzsicherung (30,5 Prozent der Auszahlung), die Kantone den Rest ([Entscheid D-6.3](#d-6-3)).
6. Dauer der Anlage: Die Auszahlung beginnt eine feste Zahl von Jahren nach der ersten Einlage, Vorgabe 65 (2030 plus 65 gleich 2095), einstellbar. Ein anderes erstes Einlagejahr verschiebt die Auszahlung mit, ein anderes Referenzalter nicht.

Gilt ab Version 2.0; vorher (unveröffentlicht) zahlte der Fonds alle EL, bis er leer war, und das Auszahlungsjahr war fest eingestellt. Alte Links der Webseite mit einem festen Auszahlungsjahr geben weiter dasselbe Jahr.

**Begründung:** Ein Topf, der allen gehört, soll nicht nur die ersten Jahrgänge entlasten, die ihn leeren, sondern auch die späteren. «Dauerhaft» heisst: Der Topf zahlt nur, was er in einem Jahr dazubekommt, nach Abzug der Teuerung.

Zur Dauer: 65 Jahre sind die Vorgabe, weil so lange auch das Kapital pro Geburt angelegt ist (Referenzalter 65) und weil die Rechnung aus der Fachdiskussion so lange aufzinst. Eingestellt wird die Dauer und kein Kalenderjahr: Beginnen die Einlagen später, braucht der Topf gleich viel Zeit zum Wachsen. Er folgt bewusst nicht dem Referenzalter. Anders als das Kapital pro Geburt gehört er keinem Jahrgang, und die EL, die er mitzahlt, beziehen Menschen aller Jahrgänge im Rentenalter. Kein Jahrgang wartet also auf sein eigenes Geld.

Gegenprobe einer Rechnung aus der Fachdiskussion: 78’000 Geburten mal 5’000 Franken sind 0,39 Mrd. Franken pro Jahr. 65 solche Einlagen (2030 bis 2094) mit 3,66 Prozent real geben $0{,}39 \cdot (1{,}0366^{65} - 1) / 0{,}0366 = 99{,}6$ Mrd. Franken. Davon lassen sich 3,66 Prozent, also 3,6 Mrd. Franken pro Jahr, entnehmen, ohne dass der Topf schrumpft. Die Rechnung («rund 100 Mrd., rund 3,5 Mrd. pro Jahr») stimmt. Das Modell gibt 110,5 Mrd. und 4,4 Mrd. pro Jahr. Der Unterschied hat drei Gründe: mehr Geburten nach dem Referenzszenario des BFS (im Mittel 89’200 statt 78’000), Einlagen im Lauf des Jahres statt am Jahresende, und Preise von 2025 statt 2030. Bei der Auszahlung kommen 0,45 Mrd. neue Einlagen dazu, die der Topf ab 2095 ebenfalls ausgeben kann.

Dass der Topf Bund und Kantone entlastet und nicht die AHV, folgt aus Art. 13 ELG: Sie tragen die EL. Zahlt die AHV die Einlagen, kostet das die AHV, ohne dass sie etwas zurückbekommt; die Tabelle «Wer zahlt was?» der Webseite sagt das.

**Grenzen:** Für die Auszahlung braucht der Topf jedes Jahr flüssige Mittel; das Modell rechnet ohne Reserve und ohne Schwankungen ([Entscheid D-5.2](D-5-kapital-pro-geburt.md#d-5-2)). In einem schlechten Börsenjahr würde ein Topf, der seinen Wert halten muss, wenig oder nichts auszahlen. Der Anteil der EL, den er deckt, sinkt mit der Zeit, weil die EL wachsen und der Topf nicht.

**Quellen:**

- `elg_2026`: ELG, Art. 13 (Bund und Kantone tragen die EL).
- Rendite, Teuerung und Kosten: wie Entscheid D-5.2.

**Verworfene Alternativen:**

- Alle EL zahlen, bis der Topf leer ist (bisherige Vorgabe): leert den Topf 2113 und entlastet nur die ersten 18 Jahre voll; bleibt als Einstellung.
- Nur die Rendite auszahlen und die neuen Einlagen im Topf lassen: Der Topf wüchse immer weiter, ohne dass jemand etwas davon hat.
- Feste jährliche Auszahlung in Franken: braucht einen Betrag ohne Begründung und kann den Topf leeren.
- Festes Auszahlungsjahr (bisher): Wer die Einlagen später beginnen lässt, kürzt damit ungewollt die Zeit zum Wachsen.
- Beginn der Auszahlung nach dem Referenzalter: verlangt einen Jahrgang, dem der Topf gehört.
- Auszahlung nur an Personen des Jahrgangs, der eingezahlt hat: verlangt einen Anspruch je Person, den es bei den EL nicht gibt (sie hängen am Bedarf).

**Wirkung:** Mit 5’000 Franken pro Geburt ab 2030 liegen Ende 2095 110,5 Mrd. Franken im Topf (Preise von 2025). Er zahlt ab dann 4,4 Mrd. pro Jahr, 2095 55 Prozent der EL zur AHV, 2130 noch 43 Prozent. Der Bund spart 1,3 und die Kantone 3,1 Mrd. Franken pro Jahr. Zehn Jahre weniger Zeit (Auszahlung ab 2085) geben 73,4 Mrd. im Topf und 3,1 Mrd. pro Jahr, zehn Jahre mehr (ab 2105) 163,7 und 6,3 Mrd. Bei 4 Prozent nominaler Rendite sind es 73,6 Mrd. im Topf und 2,4 Mrd. pro Jahr (29 Prozent der EL). Wachsen die EL 0,4 Prozent pro Jahr schneller, deckt der Topf 41 statt 55 Prozent (Tabelle in [Empfindlichkeit der zwei Töpfe](../hebel-empfindlichkeit.md), erzeugt von `scripts/hebel_empfindlichkeit.py`).

**Im Modell:** Parameter `solidarity_fund_amount`, `solidarity_fund_start_year`, `solidarity_fund_payout_after_years`, `solidarity_fund_lasting_payout`, `solidarity_fund_payout_share`, `solidarity_fund_price_indexed`, `solidarity_fund_nominal_return`, `solidarity_fund_inflation`, `solidarity_fund_cost_rate`, `solidarity_fund_financed_by_ahv`, `solidarity_fund_in_federal_base`; Gleichungen `@eq-sol-fonds` und `@eq-sol-dauerhaft`; Funktion `solidarity_fund` in `src/ahv_model/reforms/solidarity.py`; Spalten `solidarity_fund_*` der Jahrestabelle.

**Regler:** ja: Betrag 0 bis 50’000 Franken in Stufen von 500, Startjahr, Dauer bis zur Auszahlung (0 bis 104 Jahre, vom ersten möglichen Einlagejahr 2026 bis 2130), Art der Auszahlung, Höchstanteil, Preisanpassung, Zahler, Bundesbeitrag, Rendite, Teuerung und Kosten.

**Geprüft:** `tests/test_web_link.py` (`test_an_old_link_with_a_fixed_payout_year_of_the_solidarity_fund_still_holds`), `tests/test_el_solidarity.py` (`test_the_payout_begins_a_number_of_years_after_the_first_payment`, `test_the_calculation_of_the_expert_feedback`, `test_why_the_model_gives_more_than_the_calculation_by_hand`, `test_a_lasting_payout_keeps_the_fund_at_constant_prices`, `test_a_lasting_payout_never_exceeds_the_share_of_the_el`, `test_a_lasting_payout_with_a_loss_pays_nothing_instead_of_draining_the_fund`, `test_the_fund_relieves_confederation_and_cantons_as_they_pay_the_el`, `test_solidarity_fund_balance_closes_and_never_pays_more_than_the_el`, `test_solidarity_fund_by_hand`, `test_solidarity_fund_runs_empty_and_the_ahv_pays_only_when_it_finances`).

**Festgelegt von:** der KI (Claude).

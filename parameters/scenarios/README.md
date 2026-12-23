# Zusätzliche Parametersätze

Hier liegen Parametersätze neben den offiziellen Szenarien Tief, Basis und Hoch, zum Beispiel eine
alternative Geburtenrate (Entscheid L-2.2). Die Werte für Tief und Hoch selbst stehen im jeweiligen
Parameter in `parameters/base.yaml` (Entscheid Q-2.4).

Eine Datei enthält **nur Abweichungen** von einem offiziellen Szenario (`based_on: base | low | high`).
Jede Abweichung nennt Quellen und Begründung. Ein Wert, der gleich ist wie im Ausgangsszenario, wird
abgewiesen. Geprüft wird mit `uv run ahv check`. Beispiel: `bsv_nachbau.yaml` in diesem Ordner.

Ist eine Abweichung eine Annahme (`kind: assumption` oder ein Parameter der Art `assumption`), nennt sie im Feld
`set_by`, wer sie festgelegt hat: `KI (Claude)` oder `Projekt OpenAHV` (Entscheid Q-2.9).

Vorhanden:

- `bsv_nachbau.yaml`: BSV-Nachbau nach Entscheid D-4.5: der beste Versuch aus dem vollen Raster von 729 Kombinationen
  (jede der sechs Annahmen um −0,05, 0 oder +0,05 Prozentpunkte), sechs veröffentlichte Annahmen des BSV (Teuerung,
  reales Lohnwachstum, Strukturfaktor der Männer und der Frauen, reales Wachstum der Mehrwertsteuer, reale Rendite) je
  um −0,05 Prozentpunkte ab 2026. Er hält die Schwellen nicht: Es gibt keine Kombination innerhalb der Rundung des BSV,
  die alle Schwellen 2026–2040 hält (Zahlen im Kapitel «Finanzierung und Fonds»). Aus dem Ergebnis des BSV
  zurückgerechnet, darum nicht der Basisfall.
- `alternative_mwst_real_fest.yaml`: Alternative nach 2040 (Entscheid D-1.5): Die Mehrwertsteuer wächst nach
  2040 weiter mit ihrem realen Wachstum von 1,4 Prozent und der Teuerung statt mit den AHV-pflichtigen Einkommen
  (`vat_income_link_year` = 2131, «nie»).
- `alternative_uebrige_fest.yaml`: Alternative nach 2040 (Entscheid D-1.6): Spielbankenabgabe und übrige
  Einnahmen bleiben bis 2130 nominal fest (`other_revenue_income_link_year` = 2131, «nie»).
- `alternative_rendite_minus_1.yaml` und `alternative_rendite_plus_1.yaml`: Empfindlichkeit der realen Rendite nach
  2040 um −1 und +1 Prozentpunkt, also 1 und 3 statt 2 Prozent (`fund_real_return_after_2040`). Sie gilt nur, solange
  der Fonds Vermögen hat. Es gibt keine amtliche Bandbreite (Entscheid D-2.4).
- `alternative_schuldzins_minus_1.yaml` und `alternative_schuldzins_plus_1.yaml`: Empfindlichkeit des realen Zinses auf
  einem negativen Fonds um −1 und +1 Prozentpunkt, also 1 und 3 statt 2 Prozent (`fund_debt_real_interest`;
  Entscheid D-2.5).
- `alternative_iv_zins_1_ab_2027.yaml`: Zins auf der Schuld der IV ab 2027 1 statt 2,1 Prozent, wie ihn das BSV für die
  Reform der IV annimmt; nicht beschlossen (`iv_debt_interest`; Entscheid D-2.6).
- `alternative_ohne_mwst_ab_2036.yaml`: Wegfall der Mehrwertsteuer nach 2035, weil die Befugnis zur Erhebung in der
  Verfassung bis Ende 2035 befristet ist (`vat_levied_until` = 2035; Entscheid D-1.4). Im ersten Jahr danach geht
  noch das vierte Quartal ein. Der Basisfall nimmt an, dass sie verlängert wird.
- `geburtenrate_alternativ_tief.yaml`, `geburtenrate_alternativ_basis.yaml` und `geburtenrate_alternativ_hoch.yaml`:
  Geburtenrate alternativ nach Entscheid L-2.2, je mit einem Szenario des BFS: Geburtenziffer ab 2026 fest bei
  1,15 («tief»), 1,28 (Referenz, Ist 2025) und 1,40 («hoch»). Eigene Annahme, kein Szenario des Bundes.
- `gutschriften_halbe_hoehe.yaml` und `gutschriften_anderthalbfache_hoehe.yaml`: Empfindlichkeit der Erziehungs- und
  Betreuungsgutschriften nach Entscheid C-3.4: Ihre Wirkung auf die Neurenten ist ab 2027 halb so gross oder anderthalbmal
  so gross wie im geltenden Recht (`credit_effect_factor` 0,5 und 1,5). Keine Vorlage, nur die Grenzen der Empfindlichkeit.
- `geburtenrate_erholung.yaml`: Geburtenziffer von 1,28 (2026) linear auf 1,55 im Jahr 2100, danach fest
  (Entscheid L-2.3).
- `lebenserwartung_gerade.yaml` und `lebenserwartung_uno_eurostat.yaml`: Vergleichsläufe zur Sterblichkeit nach 2075
  (Entscheid L-2.4): die Lebenserwartung als Gerade und plus 0,1 Jahre pro Jahr wie UNO und Eurostat. Im Basisfall
  sinkt die Sterblichkeit ab 2076 mit festen Raten je Alter (Entscheid A-3.6).
- `lebenserwartung_bfs_periodentafeln.yaml`: Vergleichslauf (Entscheid L-2.4): nach 2055 wächst die
  Lebenserwartung bei Geburt wie in den Periodensterbetafeln 2023 des BFS. Geschrieben von
  `scripts/vergleich_periodensterbetafeln.py`, nicht von Hand ändern.
- `sterblichkeit_plateau_0_5.yaml`: Vergleichslauf (Entscheide A-3.7 und L-2.4): Die
  Sterbewahrscheinlichkeit fällt ab 105 Jahren nicht unter 0,5 statt 0,4.
- `strukturfaktor_auslaufen_2070.yaml`, `neurente_ohne_strukturfaktor.yaml` und
  `neurente_elastizitaet_obergrenze.yaml`: Streitpunkte zum Strukturfaktor (Entscheide B-1.4 und C-3.7). Im Basisfall
  bleibt er nach 2040 auf dem Wert 2040, und die Neurente folgt ihm mit der Elastizität 0,23 bis zur Maximalrente. Die
  Läufe lassen ihn bis 2070 auslaufen, setzen die Elastizität auf 0 oder auf 0,513, die höchste Elastizität einer
  einzelnen Rente nach der Rentenformel.
- `alternative_mwst_trend_2015_2025.yaml`: Streitpunkt Mehrwertsteuer (Entscheid D-1.5): Das Verhältnis des
  Ertrags eines Punktes zu den AHV-Einkommen sinkt nach 2040 um 0,21 Prozent pro Jahr wie 2015–2025.
- `ausgaben_01_…` bis `ausgaben_12_…`: Alternativen der Ausgaben von Modul C (Rentenindex ohne Verzögerung,
  Minimalrente ohne Rundung, Trends der Neurenten und der Renten im Ausland, mittlerer Grundzuschlag), je mit ihrem
  Entscheid. Ihre Wirkung auf die Ausgaben zeigt die Tabelle der Alternativen im Kapitel «Leistungen»
  (`ahv_model.validation.expenditure_alternatives`, Reihenfolge nach der Nummer im Dateinamen); die Kernzahlen der
  Läufe zeigen sie nicht. Die Zeile «Ohne Kalibrierungsfaktor» derselben Tabelle ist keine Datei, weil keine
  Szenariodatei einen Kalibrierungsfaktor ändert (Entscheid V-1.4).

Eine Datei mit einem einzelnen Wert (`value`) für einen Parameter mit Zeitpfad ändert die Jahre nach dem Basisjahr;
das Basisjahr bleibt beobachtet. Ein Zeitpfad (`path`) setzt jedes Jahr, das er abdeckt. Ein Kalibrierungsfaktor
hat einen Wert für alle Jahre; einen Zeitpfad weist `uv run ahv check` ab (Entscheid V-1.4). Die Bandbreiten der
Sensitivität stehen nicht hier, sondern in `parameters/sensitivity.yaml`; sie werden wie Szenariodateien geprüft.

- `rueckrechnung_2015.yaml`, `rueckrechnung_2017.yaml`, `rueckrechnung_2019.yaml`, `rueckrechnung_2021.yaml` und
  `rueckrechnung_2023.yaml`: die Rückrechnung (Entscheide V-2.1 und V-2.5). Jede Datei setzt mit `years` ein
  eigenes Basisjahr (Beginn 2015, 2017, 2019, 2021 oder 2023, Ende 2025) und enthält die Startwerte dieses Jahres aus
  Betriebsrechnung und AHV-Statistik. Sie rechnen mit der Ist-Bevölkerung jedes Jahres: `ahv run --scenario
  parameters/scenarios/rueckrechnung_2015.yaml` tut das, und im Code heisst der Aufruf `run(parameter, "actual")`.
  Mit dem Start «observed» oder «bfs_scenario» rechnet ein solcher Lauf mit der projizierten Bevölkerung, die zu
  diesem Basisjahr nicht passt. Die Basisjahre sind ungerade, weil die Renten in ungeraden Jahren angepasst wurden;
  Modul C wählt die Jahrespaare der Altersfaktoren an der Minimalrente (Entscheid C-3.8). Die beiden
  Kalibrierungsfaktoren sind dieselben wie im Basisfall. Die Preisbasis der Spalten «zu Preisen von 2025» ist in diesen
  Läufen das Basisjahr der Datei. Keine dieser Dateien ist ein Szenario der Zukunft. Die Annahmen der Rückrechnung
  stehen als Annahmen mit `set_by` in den Dateien: die Mehrwertsteuer mit dem nominalen BIP (`vat_real_growth`
  2016–2025), die Strukturfaktoren 2016–2025 und die Grenzgänger. Der Startwert der Spielbankenabgabe in
  `rueckrechnung_2023.yaml` lässt einen einmaligen Betrag von 109,55 Mio. Franken weg (Entscheid V-2.2).

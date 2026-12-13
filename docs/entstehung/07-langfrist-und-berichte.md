# Block 7: Langfrist, Szenarien, Sensitivität, Grafiken, Berichte

## Ziel

Die Projektion bis 2130 verantwortbar machen: Jede Annahme nach dem letzten amtlichen Jahr ist eine eigene, markierte
Annahme mit Entscheid und Regler; neben den drei Szenarien Tief, Basis und Hoch zeigen zusätzliche Parametersätze, was
andere Annahmen ändern; die Sensitivität setzt jede Annahme einzeln tief und hoch und ordnet die Hebel nach ihrer
Wirkung; eine Zerlegung erklärt die Entwicklung des Umlageergebnisses. Dazu die Darstellung: Grafiken, Folien und die
übrigen Kapitel des Methodenberichts. Alle Zahlen darin kommen aus Läufen des Rechenkerns.

## Bauauftrag für diesen Block

```text
Baue die Langfristprojektion bis 2130, die Szenarien, die Sensitivität und die Darstellung von OpenAHV. Lies zuerst
die Entscheide der Gruppe G, die Entscheide L-1 bis L-3 und die Kapitel A bis D und «Validierung» des
Methodenberichts. Der Rechenkern run() steht (Block 6); die Darstellung liest nur seine Ergebnisse.

ZIEL
- Drei Szenarien (BFS «tief», Referenz, «hoch») bis 2130 und zusätzliche Parametersätze für andere Annahmen.
- Sensitivität (Tornado), Rangfolge der grössten Hebel und Zerlegung des Umlageergebnisses 2040 bis 2130.
- Grafiken (Plotly), Folien (PowerPoint) und die erzeugten Teile des Methodenberichts, dazu die Kapitel
  «Reformmodule», «Unsicherheit», «Grenzen des Modells», die englische Kurzfassung und «Das Modell in einfachen
  Worten».

EINGABEN UND QUELLEN
- Die Annahmen der Blöcke 3 bis 6 und ihre amtlichen Horizonte (BFS bis 2055, BSV bis 2040).
- Vergleichszahlen für Bandbreiten nach den Horizonten: Vereinte Nationen, Eurostat, Statistikämter und Rentenbehörden
  anderer Länder, EFV (Langfristperspektiven, Notiz zum Lohnwachstum, Working Paper zu den Geburtenraten),
  Periodensterbe- tafeln des BFS. Sie tragen nie einen amtlichen Wert (Q-1.8).

REGELN
- Das Modell zeigt die geltende Ordnung ohne Reformen und ohne Reaktion der Politik (L-1.4). Reformen kommen später
  als schaltbare Module über die feste Schnittstelle src/ahv_model/reforms/.
- Nach dem letzten amtlichen Jahr bleiben Geburtenziffer, Wanderung, Erwerbsquoten, Grenzgänger, Reallohn,
  Strukturfaktor, Teuerung und reale Rendite auf ihrem letzten amtlichen Wert, als eigene Annahme mit set_by und
  Entscheid (L-1.5). Jede Bandbreite der Sensitivität nennt Entscheid, Quelle mit Fundstelle und Begründung und wird
  geprüft wie eine Szenariodatei (Regler, Art, set_by).
- Ein zusätzlicher Parametersatz enthält nur echte Abweichungen von einem Szenario (based_on) und heisst, was er ist
  (Q-2.5). Seine Wirkung wird gegen das Szenario gerechnet, von dem er ausgeht (L-2.1).
- Ein Lauf mit einem Regler am Rand des Bereichs gibt ein mögliches Ergebnis oder bricht mit einer Meldung ab
  (Q-2.10).
- Die Darstellung rechnet nie: Grafiken, Folien und Tabellen lesen nur Ergebnisse (G-3.2). Alle Texte stehen im
  Textkatalog (G-2.2). Jede Zahl im Bericht kommt aus einem Lauf, und kein Kapitel verspricht etwas für später
  (G-4.6).
- Jede Auswertung mit Werten nach 2040 trägt den festen Hinweis zum Abgleich mit dem BSV (D-4.7).
- Stresstest (G-4.4): Mehrere unabhängige Agenten suchen gezielt Annahmen und Reglerwerte, die zu unsinnigen
  Ergebnissen der Projektion bis 2130 führen. Grafiken, Folien und Routine gehören an Hilfsagenten mit Claude Sonnet.

ENTSCHEIDE, DIE GELTEN
L-1.1 bis L-1.5 (drei Szenarien, Rechtsstand, Beschlüsse nach dem Stichtag, ohne Reformen, Annahmen nach den
Horizonten), L-2.1 bis L-2.4 (Wirkung der Sätze, Geburtenrate alternativ, Erholung, Vergleichsläufe zur
Lebenserwartung), L-3.1 bis L-3.3 (Bandbreiten, grösste Hebel, Zerlegung des Umlageergebnisses).

WAS ZU BAUEN IST
1. Zusätzliche Parametersätze in parameters/scenarios/ (17 Dateien) mit README: Alternativen nach 2040
   (Mehrwertsteuer, übrige Einnahmen, reale Rendite minus und plus ein Prozentpunkt, Wegfall der Mehrwertsteuer nach
   2035), Geburtenrate alternativ (tief, Basis, hoch) und Erholung der Geburtenziffer, Vergleichsläufe zur
   Lebenserwartung (Gerade, wie UNO und Eurostat, Periodensterbetafeln des BFS) und Plateau der Sterblichkeit,
   Streitpunkte zum Strukturfaktor und zur Neurente.
2. parameters/sensitivity.yaml mit zehn Bandbreiten: Geburtenziffer, Rückgang der Sterblichkeit und Einwanderungen
   nach 2055; Reallohn, Strukturfaktor, Teuerung, reale Rendite und Trend der Mehrwertsteuer nach 2040; Elastizität
   der Neurente; Abstand zwischen Grenzarbeit und Rente.
3. src/ahv_model/scenarios.py: Sensitivität (jede Annahme einzeln tief und hoch, alle anderen wie im Referenzszenario;
   zusätzlich jede Komponente der Szenarien des BFS einzeln ab 2026), Rangfolge der Hebel nach der Spannweite der
   Wirkung auf den Fonds 2130 (der Code rechnet sie, der Text nennt sie), Zerlegung des Umlageergebnisses.
4. charts.py (Plotly: Alterspyramide, Abweichung zum BFS, Beiträge und Ausgaben gegen das BSV, Tornado, Szenariolinien
   mit schattierten Jahren nach den amtlichen Horizonten), slides.py (uv run ahv slides: eine PowerPoint-Datei je
   Szenario mit Titelfolie, je einer Folie je Grafik und den Folien aller Annahmen, mit Notizen).
5. docs_build.py, docs_finance.py, docs_longterm.py: schreiben die Tabellen, Grafiken und Zahlen des Methodenberichts
   (uv run ahv build-docs); Quarto ruft den Befehl vor jedem Render.
6. Methodenbericht: Kapitel E «Reformmodule», F «Unsicherheit» (Szenarien, zusätzliche Sätze, Annahmen nach dem
   Horizont, Sensitivität, Grafiken), «Grenzen des Modells», «Summary» auf Englisch, «Das Modell in einfachen Worten».
7. scripts/vergleich_periodensterbetafeln.py schreibt den Vergleichslauf zu den Periodensterbetafeln.

PRÜFUNG UND ABSCHLUSS
- Tests: test_longterm (Parametersätze, Sterblichkeit nach 2075, Sensitivität, Treiber), test_ageing_pairs,
  test_benefits_survivors, test_finance, test_charts_v1, test_demography_charts, test_labour_charts, test_slides,
  test_cli, test_validation_numbers und test_texts (jeder Schlüssel des Textkatalogs wird benutzt, jeder benutzte
  besteht); test_demography_model rechnet Modul A im Ganzen gegen die Szenarien des BFS und hält den Leistungstest:
  ein ganzer Lauf von 2025 bis 2130 unter 100 ms.
- Jeder Parametersatz und jede Bandbreite läuft einmal (uv run ahv check); die Wirkung der Reglerränder ist getestet.
- uv run pytest, ruff, pyright, uv run ahv check und uv run quarto render docs sind grün.
- Bericht am Schluss: Ergebnis des Stresstests, grösste Hebel, was offen ist.
```

## Was dazukommt

Der Commit bringt 45 neue Dateien; `docs/_quarto.yml`, `parameters/base.yaml`, `cli.py` und der Textkatalog wachsen.

- **Code (`src/ahv_model/`):** `scenarios.py`, `charts.py`, `slides.py`, `docs_build.py`, `docs_finance.py`,
  `docs_longterm.py`.
- **Bandbreiten:** `parameters/sensitivity.yaml`.
- **Parametersätze:** `parameters/scenarios/README.md` und 17 Dateien: `alternative_*` (sechs), `geburtenrate_*`
  (vier), `lebenserwartung_*` (drei), `neurente_*` (zwei), `sterblichkeit_plateau_0_5.yaml`,
  `strukturfaktor_auslaufen_2070.yaml`.
- **Skript und Ordner:** `scripts/vergleich_periodensterbetafeln.py`, `charts/README.md`.
- **Tests:** zwölf Dateien: `test_longterm.py`, `test_ageing_pairs.py`, `test_benefits_survivors.py`,
  `test_finance.py`, `test_charts_v1.py`, `test_demography_charts.py`, `test_labour_charts.py`, `test_slides.py`,
  `test_cli.py`, `test_validation_numbers.py`, `test_texts.py` und `test_demography_model.py` mit dem Leistungstest.
- **Dokumentation:** Kapitel [E Reformmodule](../methodenbericht/e-reformen.qmd), [F
  Unsicherheit](../methodenbericht/f-unsicherheit.qmd), [Grenzen des Modells](../methodenbericht/grenzen.qmd),
  [Summary](../methodenbericht/summary.qmd) (englische Kurzfassung) und [Das Modell in einfachen
  Worten](../methodenbericht/einfach.qmd).
- **Entstehung:** diese Seite (`docs/entstehung/07-langfrist-und-berichte.md`)

## Quellen

Dieser Block trägt keine neuen amtlichen Werte. Die Quellen stützen Bandbreiten und Vergleichsläufe nach den amtlichen
Horizonten; sie tragen nie einen amtlichen Wert des Modells ([Entscheid Q-1.8 (Vergleichszahlen aus dem Ausland und
der Forschung)](../entscheidungen/Q-1-quellen.md#q-1-8)). Das Modell nennt einzelne Zahlen mit Fundstelle.

| Herausgeber | Quelle (ID) | Fundstelle | Wofür |
|---|---|---|---|
| BFS | `bfs_geburten_geburtenziffer` | Blatt «2020-2025», Zelle G25 (zusammengefasste Geburtenziffer 2025: 1,28) | Ausgangswert der Sätze zur Geburtenrate (L-2.2, L-2.3) |
| BFS | `bfs_periodensterbetafeln_2023` | PX-Würfel «Periodensterbetafeln»: Jahr 1876–2150, Geschlecht, Alter 0–120; Überlebende, Sterbewahrscheinlichkeit, Todesfälle, Lebenserwartung | Vergleichslauf zur Lebenserwartung (L-2.4) |
| BFS | `bfs_szenarien_2025_ziffern` | PX-Würfel «Ziffern und Indikatoren» der Szenarien 2025, Szenarien «tief» und «hoch» | Komponenten der Szenarien in der Sensitivität (L-3.1) |
| Vereinte Nationen | `un_wpp_2024_tfr_intervalle` | Blätter «Lower 95», «Lower 80», «Median», «Upper 80», «Upper 95», «Mean»; Zeile «Switzerland» (756), Spalte 2100 | Bandbreite der Geburtenziffer |
| Vereinte Nationen | `un_wpp_2024` | Zeilen «Switzerland», Variante «Medium», Jahre 2055 und 2100; Spalten «TFR», «LEx», «LExMale», «LExFemale» | Vergleich Geburtenziffer und Lebenserwartung |
| Eurostat | `eurostat_europop_2025_geburtenziffer` | Datensatz proj_25naasfr, Schweiz, Alter «TOTAL», Arten BSL und LFRT, Jahre 2055 und 2100 | Vergleich Geburtenziffer (L-2.3) |
| Eurostat | `eurostat_europop_2025_lebenserwartung` | Datensatz proj_25nalexp, Schweiz, Alter «Y_LT1», Basis, Jahre 2055 und 2100 | Vergleichslauf zur Lebenserwartung (L-2.4) |
| ONS (Vereinigtes Königreich) | `ons_npp_2024_fertility`, `ons_npp_2024_variants` | Abschnitt 1, Abschnitt 3, Tabelle 2 (Varianten); Abschnitt 2, Tabelle 1 | Bandbreite der Geburtenziffer |
| SSA (USA) | `ssa_demographic_assumptions_2026` | «Demography, Page 4», Tabelle «Key Demographic Summary Measures for the Long-Range (75-Year) Projection Period» | Bandbreite der Geburtenziffer |
| OSFI Kanada | `cpp_actuarial_report_32` | S. 193, Anhang E.3, Text «Mortality Rates» | Bandbreite des Rückgangs der Sterblichkeit |
| EFV | `efv_langfristperspektiven_2024` | S. 21, Tabelle 2 (Realzins langfristig); S. 22 (Teuerung); S. 28, Abschnitt 2.4 (Migration, Arbeitsproduktivität) | Bandbreiten von Rendite, Teuerung, Wanderung, Reallohn |
| EFV | `efv_lohnwachstum_2024` | S. 1, S. 7 (Abschnitt 4.2 «Strukturwandel», Tabelle 4), S. 8 und 9 | Reallohn und Strukturwandel nach 2040 |
| EFV | `efv_wp30_geburtenraten_2026` | S. 11 (Abschnitt 2.1), S. 41 (Abschnitt 6.2) | Einordnung niedriger Geburtenraten |
| BSV | `bsv_svs_2026_rahmendaten` | Blatt «VW_EC_3», AHV-pflichtiges Einkommen 2015–2025 | Trend der Mehrwertsteuer gegenüber den Einkommen |
| Fedlex | `bv_2024`, `ahvg_2026` | BV Art. 196 Ziff. 14 Abs. 1 (Befristung der Mehrwertsteuer bis Ende 2035); AHVG Art. 34 Abs. 2 und 3 (Rentenformel) | Wegfall der Mehrwertsteuer nach 2035, Elastizität der Neurente |

### Wie gesucht wurde

- **Vereinte Nationen:** Die probabilistische Projektion der Geburtenziffer für die Schweiz (Datei PPP/TFR der
  «Probabilistic Population Projections based on the World Population Prospects 2024») liefert 80- und
  95-Prozent-Intervalle für 2100; die mittlere Variante steht in den Demographic Indicators.
- **Eurostat:** Die Projektionen EUROPOP2025 kommen über die Schnittstelle von Eurostat für die Schweiz (`geo=CH`).
- **Andere Länder:** Die Berichte der Statistikämter und Rentenbehörden (Vereinigtes Königreich, USA, Kanada) sind mit
  Abschnitt und Seite gelesen; im Eintrag steht, welche Zahl dort für die Geburtenziffer und die Sterblichkeit gilt.
- **EFV:** Die Langfristperspektiven, die Notiz zum Lohnwachstum und das Working Paper zu den Geburtenraten sind
  Publikationen des Bundes; sie geben die Grössenordnung der Bandbreiten für Wirtschaftsannahmen, nicht einen
  amtlichen Wert.
- **Bandbreite des BSV:** Die Szenarien «tief» und «hoch» des BSV sind anders gebaut als jene des Modells und kein
  Ziel der Sensitivität; das Kapitel «Unsicherheit» erklärt den Unterschied.

## Entscheide

**L-1 Szenarien und Rechtsstand**

- [Entscheid L-1.1 (Drei Szenarien des BFS)](../entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-1)
- [Entscheid L-1.2 (Geltende Ordnung als Rechtsstand)](../entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-2)
- [Entscheid L-1.3 (Beschlüsse nach dem Stichtag des Rechts)](../entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-3)
- [Entscheid L-1.4 (Geltende Ordnung ohne Reformen)](../entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-4)
- [Entscheid L-1.5 (Annahmen nach den amtlichen Horizonten)](../entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-5)

**L-2 Alternative Parametersätze**

- [Entscheid L-2.1 (Wirkung der Parametersätze und Tabelle «Alle Annahmen»)](../entscheidungen/L-2-alternative-parametersaetze.md#l-2-1)
- [Entscheid L-2.2 (Geburtenrate alternativ)](../entscheidungen/L-2-alternative-parametersaetze.md#l-2-2)
- [Entscheid L-2.3 (Erholung der Geburtenziffer)](../entscheidungen/L-2-alternative-parametersaetze.md#l-2-3)
- [Entscheid L-2.4 (Vergleichsläufe zur Lebenserwartung)](../entscheidungen/L-2-alternative-parametersaetze.md#l-2-4)

**L-3 Sensitivität und Unsicherheit**

- [Entscheid L-3.1 (Bandbreiten der Sensitivität)](../entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-1)
- [Entscheid L-3.2 (Grösste Hebel)](../entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-2)
- [Entscheid L-3.3 (Zerlegung des Umlageergebnisses)](../entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-3)
- [Entscheid L-3.4 (Unklarheiten und Streitpunkte)](../entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-4)

Den Entscheid L-3.4 (Kapitel «Unklarheiten und Streitpunkte») setzt Block 8 um.

## Gebaut mit und geprüft mit

**Gebaut mit:** Claude Opus 5.5 mit Ultracode (Entscheid G-4.4: ein Stresstest der Projektion durch mehrere
unabhängige Agenten mit Claude Sonnet); Grafiken und Folien mit Claude Sonnet. Den Endstand hat Claude Opus 5.5
durchgesehen und überarbeitet (Code-Review, Docstrings, Texte).

**Geprüft mit:** Claude Sonnet 5.5 (mehrere unabhängige Prüfer, ein Skeptiker), dazu `/code-review` von Anthropic und
die automatischen Tests des Blocks (unter anderem `test_longterm.py`, `test_slides.py`, `test_charts_v1.py`,
`test_texts.py` und der Leistungstest in `test_demography_model.py`).

## Weiter lesen

- [Methodenbericht, Kapitel F «Unsicherheit»](../methodenbericht/f-unsicherheit.qmd)
- [Methodenbericht, Kapitel E «Reformmodule»](../methodenbericht/e-reformen.qmd)
- [Methodenbericht, «Grenzen des Modells»](../methodenbericht/grenzen.qmd)
- [Zusätzliche Parametersätze (README)](../../parameters/scenarios/README.md)

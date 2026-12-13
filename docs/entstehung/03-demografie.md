# Block 3: Modul A Demografie

## Ziel

Die ständige Wohnbevölkerung der Schweiz nach Geschlecht und Alter Jahr für Jahr von 2025 bis 2130 fortschreiben, mit
der Kohorten-Komponenten-Methode des Bundesamts für Statistik (BFS), in den drei Szenarien Tief, Basis und Hoch. Bis
2055 stammen alle Annahmen aus den Szenarien des BFS, danach sind sie eigene, ausgewiesene Annahmen mit Entscheid und
Regler. Der Block legt auch fest, wie nah das Modul an den Szenarien des BFS liegen muss, bevor es verglichen wird.

## Bauauftrag für diesen Block

```text
Baue Modul A «Demografie» von OpenAHV nach der Kohorten-Komponenten-Methode des BFS, in src/ahv_model/demography/.
Lies zuerst die Entscheide der Gruppe G, die Entscheide A-1 bis A-4, data/sources.yaml und die Kapitel «Parameter» und
«Datenquellen» des Methodenberichts.

ZIEL
Die ständige Wohnbevölkerung nach Geschlecht und Alter von 2025 bis 2130 in drei Szenarien (BFS «tief», Referenz,
«hoch»). Zusätzliches Ergebnis: die Restlebenserwartung ab dem Referenzalter je Jahr, Geschlecht und Szenario.
Zwischengrössen des Moduls kommen mit ins Ergebnis, damit sich ein Stichjahr nachrechnen lässt (G-3.5).

EINGABEN UND QUELLEN
- BFS-Szenarien 2025–2055: Würfel zu Bevölkerung nach Einzelalter, nach Altersklasse und zu Ziffern (Geburtenziffern,
  prospektive Sterbewahrscheinlichkeiten, Auswanderungsziffern, Lebenserwartung), dazu Publikation und Anhang.
- BFS: ständige Wohnbevölkerung nach Alter und Geschlecht 2015–2025.
- Vergleichswerte nach dem amtlichen Horizont (UNO, Eurostat, Rentenbehörden und Statistikämter anderer Länder,
  Fachartikel). Sie begrenzen Reglerbereiche und stützen Annahmen, sie tragen nie einen amtlichen Wert (Q-1.8).
- Das BFS nennt seine Eingaben, aber keine Formeln. Leite die Rechenregeln an den Datenwürfeln der Szenarien her und
  prüfe, wo sie auf die Person genau aufgehen und wo nur bis auf die Rundung.

REGELN
- Keine empirischen Werte im Code, nur Formeln. Auch das Geschlechterverhältnis bei Geburt ist ein Parameter mit
  Fundstelle (A-1.7).
- Werte aus den Szenarien des BFS sind amtlich bis 2055 (horizon: 2055). Danach gilt nichts still als amtlich: Jede
  Fortsetzung ist ein eigener Parameter der Art assumption mit Entscheid, set_by und Regler (Q-2.6, Q-2.7, A-3).
- Altersprofile (Sterbewahrscheinlichkeiten, Geburtenziffern, Wanderung nach Alter) sind Tabellen in data/processed/
  mit unveränderten Zellwerten und Quelle und Fundstelle je Zeile. Die Regler skalieren nur Niveaus (A-2, Q-2.8).
- Jede Formel so schreiben, dass man sie neben der Gleichung im Methodenbericht wiedererkennt: sprechende Namen,
  Einheiten, kurze Funktionen. Keine Abstraktionen oder Sonderfälle auf Vorrat.
- Rechne jede Formel und jeden Referenzwert von ein oder zwei Hilfsagenten unabhängig nach (G-4.4). Gib ihnen Quelle,
  Gleichung und Code, nicht dein Ergebnis, und lass sie Fehler suchen. Routine (Tests nach Vorgabe, Grafiken,
  Formatierung) gehört an Hilfsagenten mit Claude Sonnet.

ENTSCHEIDE, DIE GELTEN
A-1.1 bis A-1.8 (Stichtag 31. Dezember und Startbestand Ende 2025; ohne Staatsangehörigkeit; Alter einzeln bis 109,
offene Klasse 110+; Wanderung brutto; halbes Jahr für Zu- und Wegziehende; Restlebenserwartung als Periodenwert),
A-2.1 bis A-2.4 (Tabellen je Szenario mit drei Stützjahren, Regler skalieren Profile, Lebenserwartung bei Geburt
steuert die Sterblichkeit), A-3.1 bis A-3.8 (Zeit nach 2055), A-4.1 und A-4.2 (Prüfschwellen und Startbestand für den
Abgleich mit dem BFS).

WAS ZU BAUEN IST
1. Parameter in parameters/base.yaml: Geburtenziffer, Lebenserwartung bei Geburt und mit 65 (Männer und Frauen),
   Einwanderungen, Auswanderungen und Geschlechterverhältnis aus den Szenarien des BFS mit Tief und Hoch; die
   Fortsetzungen nach 2055; die Regler der Sterblichkeit nach 2055 (Verschiebung der Lebenserwartung, Skala und Alter
   des Rückgangs, Untergrenze bei den Ältesten); sieben Tabellen nach Alter.
2. scripts/processed_demografie.py schreibt die sieben Tabellen nach data/processed/demography/: beobachtete
   Bevölkerung 2015–2025, Bevölkerung Ende 2025 je Szenario, die ältesten Jahrgänge, Sterbewahrscheinlichkeiten,
   Geburtenziffern, Einwanderungen nach Alter, Auswanderungsziffern. Jede Zeile ist eine Zelle der Originaldatei.
   Nichts wird dort normiert, summiert oder skaliert. Das Skript prüft mit --check, ob die Dateien aktuell sind.
3. Ein Jahr in sechs Schritten (projection.py): Jahresanfang (alle werden ein Jahr älter, die offene Klasse behält
   ihre Mitglieder), Einwanderungen (Zahl mal Profil), Auswanderungen (Ziffer mal Bestand), Todesfälle (Zu- und
   Wegziehende zählen im Wanderungsjahr ein halbes Jahr), Jahresende, Geburten (Mittel der Frauen am Anfang und Ende
   des Jahres, Aufteilung nach Geschlecht).
4. Sterblichkeit (mortality.py): Zwei Tafeln des BFS (2025 und 2055) und ein Faktor je Jahr und Geschlecht, der die
   Sterbeintensität zwischen ihnen und darüber hinaus verschiebt. Er wird so bestimmt, dass die Lebenserwartung bei
   Geburt dem Pfad des Szenarios entspricht. Die Sterbewahrscheinlichkeit der offenen Klasse ist nie kleiner als jene
   mit 109 Jahren. Ab 2076 gelten feste Rückgangsraten je Alter und Geschlecht; ein Wächter bricht den Lauf ab, wenn
   die gerechnete Lebenserwartung vom verschobenen Pfad abweicht.
5. Eingaben (inputs.py), Altersgruppen (age_groups.py) und der Ablauf des Moduls mit Jahrestabelle (__init__.py).
6. Prüfungen in jedem Lauf: Kein Bestand wird negativ (der Lauf hält im ersten solchen Jahr an und nennt Jahr,
   Geschlecht, Alter und die Parameter Einwanderung und Auswanderung); die Bevölkerungsbilanz geht auf ein
   Milliardstel des Bestands genau auf (Q-2.11).
7. Kapitel A des Methodenberichts mit den Gleichungen und der Codestelle je Gleichung, den Vereinfachungen (zum
   Beispiel ohne Staatsangehörigkeit) und den Annahmen nach 2055. Glossar nachführen.
8. Den Abgleich mit dem BFS legt A-4 fest: Prüfschwellen vorab, Startbestand je Szenario Ende 2025, der Lauf mit dem
   beobachteten Bestand daneben. Verglichen wird, sobald alle Module über run() laufen (Block 6).

PRÜFUNG UND ABSCHLUSS
- Tests pro Formel mit handgerechneten Beispielen (tests/test_demography_formulas.py), dazu Grenzfälle an den
  Reglerrändern.
- Die Jahrespfade der Parameter sind maschinell aus den Würfeln des BFS übernommen. Ein Test
  (tests/test_base_parameters.py, ab Block 6 im Repo) vergleicht sie bei jedem Lauf mit den Würfeln, für alle drei
  Szenarien und jedes Jahr 2025–2055.
- uv run pytest, ruff, pyright, uv run ahv check und uv run python scripts/processed_demografie.py --check sind grün.
- Bericht am Schluss: was steht, was offen ist, welche Annahmen eigene sind und wer sie festgelegt hat (set_by).
```

## Was dazukommt

Der Commit bringt 25 neue Dateien. Die wichtigsten:

- **Code (`src/ahv_model/`):** `demography/` mit `inputs.py`, `mortality.py`, `projection.py`, `__init__.py`, dazu
  `age_groups.py`.
- **Parameter:** `parameters/base.yaml` mit den 29 Parametern der Demografie (15 amtliche, 14 Annahmen).
- **Aufbereitete Daten:** sieben Tabellen in `data/processed/demography/` (`population_observed.csv`,
  `population_scenarios.csv`, `population_oldest_ages.csv`, `mortality_rates.csv`, `fertility_rates.csv`,
  `immigration_by_age.csv`, `emigration_rates.csv`) und `data/processed/README.md`.
- **Skript:** `scripts/processed_demografie.py`.
- **Tests:** `tests/test_demography_formulas.py`.
- **Dokumentation:** Kapitel [A Demografie](../methodenbericht/a-demografie.qmd); die Entscheide A-1 bis A-4 und die
  Seiten L-2, L-3 und V-2, auf die Parameter und Skripte dieses Blocks verweisen.
- **Entstehung:** diese Seite (`docs/entstehung/03-demografie.md`)

## Quellen

### Amtliche Quellen des Moduls

| Herausgeber | Quelle (ID) | Fundstelle | Datei |
|---|---|---|---|
| BFS | `bfs_szenarien_2025_ziffern` | PX-Würfel «Ziffern und Indikatoren» der Szenarien 2025: Szenario-Variante, Staatsangehörigkeit, Geschlecht, Alter, Jahr 2024–2075; Geburtenziffern, prospektive Sterbewahrscheinlichkeiten, Auswanderungsziffern, zusammengefasste Geburtenziffer, Lebenserwartung im Alter x | Repo |
| BFS | `bfs_szenarien_2025_einzelalter` | PX-Würfel «nach Einzelalter» der Szenarien 2025: Bevölkerung und Bewegungen nach Einzelalter 0 bis 120, Jahr 2024–2075 | Repo |
| BFS | `bfs_szenarien_2025_altersklassen` | PX-Würfel «nach Altersklasse» der Szenarien 2025: Bevölkerung und Bewegungen nach Altersklasse, Jahr 2024–2075 | Repo |
| BFS | `bfs_szenarien_2025_anhang` | Blätter T1 (Geburtenhäufigkeit) und T2 (Lebenserwartung bei Geburt): Hypothesen je Szenario für 2025 und 2055; T3 und T4 (Wanderung): für 2025, 2030 und 2055 | Repo |
| BFS | `bfs_szenarien_2025_publikation` | Kapitel 2 (Hypothesen, Tabellen T1–T6), Anhang 1 (Methode, verwendete Daten) | lokal |
| BFS | `bfs_staendige_wohnbevoelkerung_alter` | PX-Würfel «Ständige Wohnbevölkerung nach Geschlecht und Alter»: ständige Wohnbevölkerung am 31. Dezember nach Jahr, Geschlecht und Einzelalter (oberste Klasse «99 Jahre und mehr»), 2015–2025 | Repo |

Weitere amtliche Datensätze, die das Kapitel A nennt: `bfs_geburten_geburtenziffer` (Lebendgeburten und
zusammengefasste Geburtenziffer 1960–2025, Blatt «2020-2025», Zelle G25) und `bfs_periodensterbetafeln_2023`
(Periodensterbetafeln 1876–2150, für die Vergleichsläufe).

### Vergleichsquellen für Bereiche und Annahmen nach 2055

Sie tragen nie einen amtlichen Wert ([Entscheid Q-1.8 (Vergleichszahlen aus dem Ausland und der
Forschung)](../entscheidungen/Q-1-quellen.md#q-1-8)). Das Modell nennt einzelne Zahlen mit Fundstelle und legt keine
Datei ab.

| Herausgeber | Quelle (ID) | Fundstelle | Wofür |
|---|---|---|---|
| Vereinte Nationen | `un_wpp_2024_lebenserwartung_intervalle` | Dateien e0Mproj*.txt und e0Fproj*.txt, Zeile «Switzerland» (756), Spalten 2055, 2075 und 2100 | 95-Prozent-Bereich der Verschiebung der Lebenserwartung (A-3.5) |
| Eurostat | `eurostat_europop_2025_lebenserwartung_varianten` | Datensatz proj_25nalexp, Schweiz, Alter «Y_LT1», Jahre 2055, 2075 und 2100, Arten BSL und LMRT | Vergleich der Lebenserwartung |
| OSFI Kanada | `cpp_actuarial_report_32` | S. 20–21 (Abschnitte 4.2.1 und 4.2.2), S. 193 (Anhang E.3, Text «Mortality Rates») | feste Rückgangsraten nach einem Endjahr |
| ONS (Vereinigtes Königreich) | `ons_npp_2024_mortality` | Abschnitte 1, 3 und 5 | feste Rückgangsraten nach einem Endjahr |
| SSA (USA) | `ssa_trustees_2026` | Abschnitt V.A.2, Tabelle V.A1; Abschnitt VI.D.2, Tabelle VI.D2 | feste Rückgangsraten nach einem Endjahr |
| Science | `barbi_2018_plateau` | Tabelle 2 und der Absatz danach | Sterblichkeit der Hochaltrigen (A-3.7) |
| Royal Society Open Science | `belzile_2021_extreme_age` | Abschnitt 3 und Schlussabschnitt | Sterblichkeit der Hochaltrigen (A-3.7) |

### Wie gesucht wurde

- **BFS:** Die Szenarien 2025–2055 stehen im Katalog des BFS als drei Würfel (Altersklasse, Einzelalter, Ziffern) mit
  fester Asset-Nummer und als Publikation mit Anhang. Die Publikation nennt die Eingaben der Szenarien
  (Geburtenziffern, prospektive Sterbewahrscheinlichkeiten, Einwanderungen, Auswanderungsziffern, Anteil der Knaben an
  den Geburten), aber keine Formeln; die Rechenregeln sind darum an den Würfeln nachgerechnet. Die Würfel sind
  PC-Axis-Dateien, die `src/ahv_model/px.py` liest.
- **Vereinte Nationen:** Das Datenpaket `wpp2024` (`github.com/PPgp/wpp2024`, Ordner `data-raw`) enthält die
  probabilistische Projektion der Lebenserwartung für die Schweiz; sie liefert die Bereiche für 2055, 2075 und 2100.
- **Eurostat:** Der Datensatz `proj_25nalexp` kommt über die Schnittstelle von Eurostat für die Schweiz (`geo=CH`).
- **Rentenbehörden und Statistikämter:** Die Berichte der Sozialversicherung der USA, des Aktuars des kanadischen
  Rentenplans und des britischen Statistikamts sind mit Abschnitt und Seite gelesen; im Eintrag steht, was dort für
  die Sterblichkeit nach dem Endjahr der Tafeln gilt.
- **Fachartikel:** Zwei Artikel belegen, dass die Sterblichkeit im sehr hohen Alter ein Plateau erreicht. Für den
  Artikel in Science verlangen die Bedingungen eine Bewilligung für die Übernahme von Text und Abbildungen; das Modell
  zitiert aus beiden nur einzelne Zahlen mit Fundstelle.

## Entscheide

**A-1 Fortschreibung der Bevölkerung**

- [Entscheid A-1.1 (Stichtag, Alter und Startbestand)](../entscheidungen/A-1-fortschreibung-der-bevoelkerung.md#a-1-1)
- [Entscheid A-1.2 (Ohne Staatsangehörigkeit)](../entscheidungen/A-1-fortschreibung-der-bevoelkerung.md#a-1-2)
- [Entscheid A-1.3 (Altersgrenze der Rechnung: einzeln bis 109, offene Klasse 110+)](../entscheidungen/A-1-fortschreibung-der-bevoelkerung.md#a-1-3)
- [Entscheid A-1.4 (Aufteilung der Klasse «99 und mehr» im Startbestand)](../entscheidungen/A-1-fortschreibung-der-bevoelkerung.md#a-1-4)
- [Entscheid A-1.5 (Wanderung brutto statt netto)](../entscheidungen/A-1-fortschreibung-der-bevoelkerung.md#a-1-5)
- [Entscheid A-1.6 (Wanderung und Geburten im Lauf des Jahres)](../entscheidungen/A-1-fortschreibung-der-bevoelkerung.md#a-1-6)
- [Entscheid A-1.7 (Geschlechterverhältnis bei Geburt)](../entscheidungen/A-1-fortschreibung-der-bevoelkerung.md#a-1-7)
- [Entscheid A-1.8 (Restlebenserwartung als Periodenwert)](../entscheidungen/A-1-fortschreibung-der-bevoelkerung.md#a-1-8)

**A-2 Altersprofile und Steuerung**

- [Entscheid A-2.1 (Tabellen je Szenario mit drei Stützjahren)](../entscheidungen/A-2-altersprofile-und-steuerung.md#a-2-1)
- [Entscheid A-2.2 (Regler skalieren die Profile)](../entscheidungen/A-2-altersprofile-und-steuerung.md#a-2-2)
- [Entscheid A-2.3 (Lebenserwartung bei Geburt steuert die Sterblichkeit)](../entscheidungen/A-2-altersprofile-und-steuerung.md#a-2-3)
- [Entscheid A-2.4 (Sterblichkeit der offenen Klasse 110+)](../entscheidungen/A-2-altersprofile-und-steuerung.md#a-2-4)

**A-3 Nach dem amtlichen Horizont**

- [Entscheid A-3.1 (Geburten, Wanderung und Geschlechterverhältnis nach 2055)](../entscheidungen/A-3-nach-dem-amtlichen-horizont.md#a-3-1)
- [Entscheid A-3.2 (Altersprofile nach 2055)](../entscheidungen/A-3-nach-dem-amtlichen-horizont.md#a-3-2)
- [Entscheid A-3.3 (Lebenserwartung 2056 bis 2075)](../entscheidungen/A-3-nach-dem-amtlichen-horizont.md#a-3-3)
- [Entscheid A-3.4 (Verschiebung der Lebenserwartung nach 2055)](../entscheidungen/A-3-nach-dem-amtlichen-horizont.md#a-3-4)
- [Entscheid A-3.5 (Bereich der Lebenserwartung nach 2055)](../entscheidungen/A-3-nach-dem-amtlichen-horizont.md#a-3-5)
- [Entscheid A-3.6 (Sterblichkeit nach 2075: feste Rückgangsraten)](../entscheidungen/A-3-nach-dem-amtlichen-horizont.md#a-3-6)
- [Entscheid A-3.7 (Sterblichkeit der Hochaltrigen)](../entscheidungen/A-3-nach-dem-amtlichen-horizont.md#a-3-7)
- [Entscheid A-3.8 (Wächter der Lebenserwartung nach 2075)](../entscheidungen/A-3-nach-dem-amtlichen-horizont.md#a-3-8)

**A-4 Abgleich mit dem BFS**

- [Entscheid A-4.1 (Prüfschwellen gegen die Bevölkerungsszenarien)](../entscheidungen/A-4-abgleich-mit-dem-bfs.md#a-4-1)
- [Entscheid A-4.2 (Startbestand für den Abgleich mit dem BFS)](../entscheidungen/A-4-abgleich-mit-dem-bfs.md#a-4-2)

## Gebaut mit und geprüft mit

**Gebaut mit:** Claude Fable 5.2, Routinearbeit (Tests nach Vorgabe, Grafiken, Formatierung) mit Claude Sonnet;
Formeln und Referenzwerte von ein oder zwei unabhängigen Hilfsagenten gegengeprüft. Den Endstand hat Claude Opus 5.5
durchgesehen und überarbeitet (Code-Review, Docstrings, Texte).

**Geprüft mit:** Claude Sonnet 5.5 (mehrere unabhängige Prüfer, ein Skeptiker) und zusätzlich Claude Opus 5.5, dazu
`/code-review` von Anthropic und die automatischen Tests des Blocks (`test_demography_formulas.py`).

## Weiter lesen

- [Methodenbericht, Kapitel A «Demografie»](../methodenbericht/a-demografie.qmd)
- [Methodenbericht, Kapitel «Datenquellen»](../methodenbericht/datenquellen.qmd)

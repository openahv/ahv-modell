# So ist OpenAHV entstanden

OpenAHV ist ein offenes Projektionsmodell der AHV-Finanzen von 2025 bis 2130. Gebaut wurde es mit Claude, den
KI-Modellen von Anthropic. Bis Version 1.0 prüfte die Rechnung immer ein anderes Claude-Modell als jenes, das sie gebaut
hat. Nur bei Routinearbeit und den späteren Teilen der Webseite war das nicht so (siehe unten). Dazu kommen automatische Tests, eine Nachrechnung eines Stichjahres ohne Blick in den Code und der Abgleich mit
amtlichen Zahlen. **Bisher nur von KI geprüft; eine Prüfung durch Fachleute steht aus.** Diese Seiten zeigen, wie das
Modell in acht Bauschritten und mit der Webseite entstanden ist, mit Ziel, Bauauftrag, Quellen, Entscheiden und
Prüfung je Schritt. Was die Prüfungen im Einzelnen ergaben und wo das Modell seine Ziele verfehlt, steht auf den
Seiten [Qualitätssicherung](../qualitaetssicherung.md) und [Grenzen und offene
Punkte](../grenzen-und-offene-punkte.md).

## Acht grosse Schritte, dann die Webseite

Die Geschichte dieses Repos zeigt neun Commits. Acht davon sind Bauschritte, einer je Schritt, den wir «Block» nennen.
Jeder dieser Commits enthält den fertigen Stand seines Blocks, und jeder Stand wurde vor seinem Commit mehrfach
geprüft: mit anderen KI-Modellen, mit Tests und mit Nachrechnung. Darum zeigt die Geschichte wenige, grosse Schritte
statt hunderter kleiner. Als neunter Commit kommt mit Version 1.0 die Webseite dazu. Die Commits tragen ihr echtes
Datum; nichts ist zurückdatiert. Jeder Commit läuft für sich, mit grünen Tests und `uv run ahv check` ([Entscheid
G-1.5 (Inhalt und Geschichte des öffentlichen
Repos)](../entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-5)).

Diese Seiten beschreiben den Bau bis Version 1.0, auch die Bauaufträge. Einige Regeln haben sich seither geändert, zum Beispiel zählt das
Modell die Renten eines Jahres aus zwei Jahresenden statt aus dem Dezember. Was gilt, steht im [Entscheidkatalog](../entscheidungen/README.md), was
sich geändert hat und wie es geprüft ist, im [Änderungsprotokoll](../../CHANGELOG.md).

## Die Blöcke

| Block | Titel | Inhalt | Seite |
|---:|---|---|---|
| 1 | Fundament | Gerüst, Regeln, Parameterschema, Quellenverzeichnis, Prüfwerkzeuge, Entscheidkatalog und Schutz des Hauptzweigs | [01-fundament.md](01-fundament.md) |
| 2 | Quellen und Referenzwerte | amtliche Quellen mit Fundstelle und Prüfsumme, Referenzwerte von BSV und BFS, Befehl zum Nachführen der Daten | [02-quellen-und-referenzwerte.md](02-quellen-und-referenzwerte.md) |
| 3 | Modul A Demografie | Bevölkerung nach Alter und Geschlecht bis 2130 mit den Szenarien des BFS und eigenen Annahmen danach | [03-demografie.md](03-demografie.md) |
| 4 | Modul B Erwerb und Beiträge | Erwerbspersonen, Löhne, AHV-pflichtige Einkommen und Beiträge | [04-erwerb-und-beitraege.md](04-erwerb-und-beitraege.md) |
| 5 | Modul C Leistungen | Renten und übrige Ausgaben in Minimalrenten, 13. Altersrente, Rentenzuschlag der Übergangsgeneration | [05-leistungen.md](05-leistungen.md) |
| 6 | Modul D Finanzen, Abgleich mit dem BSV, Rückrechnung | Einnahmen und Fonds, der Rechenkern `run()`, Abgleich mit den Finanzperspektiven des BSV, Rückrechnung 2015–2025 | [06-finanzen.md](06-finanzen.md) |
| 7 | Langfrist, Szenarien, Sensitivität, Grafiken, Berichte | Projektion bis 2130, zusätzliche Parametersätze, Sensitivität, Grafiken, Folien, Kapitel des Methodenberichts | [07-langfrist-und-berichte.md](07-langfrist-und-berichte.md) |
| 8 | Prüfung an der Vergangenheit und «Unklarheiten und Streitpunkte» | Prognose mit dem Wissen früherer Jahre neben dem BSV, Korrektur von 2024, Schluss-PDF mit allen Annahmen und Streitpunkten | [08-pruefung-an-der-vergangenheit.md](08-pruefung-an-der-vergangenheit.md) |
| 9 | Webseite | statische Seite mit Kernzahlen, Grafiken, Reglern und einem Rechner im Browser; jede Zahl mit Quelle und Entscheid | [09-webseite.md](09-webseite.md) |

Der Rechenkern `run()` (`src/ahv_model/model.py`) kommt erst mit Block 6, weil er die Module A bis D verbindet. Die
Module A bis C haben vorher ihre Formeltests; ihre Ergebnisse als Ganzes, den Abgleich mit BFS und BSV und die
Berichte gibt es ab Block 6 und 7.

Einige Entscheidseiten kommen mit einem früheren Commit als ihr Block. Parameter und Skripte dieser Commits zitieren
sie, und `uv run ahv check` verlangt, dass jedes zitierte Kürzel im Katalog steht. Darum kommen L-2, L-3 und V-2 schon
mit Commit 3 und L-1 und V-1 mit Commit 4; die Seite ihres eigenen Blocks erklärt sie später.

## Was auf jeder Blockseite steht

- **Ziel:** was der Block erreichen soll.
- **Bauauftrag für diesen Block:** der Auftrag, mit dem man den Block heute nachbauen könnte. Er beschreibt den
  direkten Weg zum Endstand: Ziel, Eingaben und Quellen, Regeln, geltende Entscheide, was zu bauen ist, Prüfung und
  Abschluss ([Entscheid G-4.3 (Bauaufträge)](../entscheidungen/G-4-pruefung-und-freigabe.md#g-4-3)).
- **Was dazukommt:** die wichtigsten Dateien des Commits, gruppiert; die Rohdaten nur als Anzahl.
- **Quellen:** die amtlichen Quellen des Blocks mit Herausgeber, Quellen-ID aus
  [`data/sources.yaml`](../../data/sources.yaml) und Fundstelle, dazu, wie sie gesucht wurden und was sich nicht
  finden liess.
- **Entscheide:** die Entscheide des Blocks im [Entscheidkatalog](../entscheidungen/README.md), in der Endfassung.
- **Gebaut mit und geprüft mit:** welche Modelle gebaut und geprüft haben.
- **Weiter lesen:** die zugehörigen Kapitel des Methodenberichts.

## Wer gebaut und wer geprüft hat

Gebaut wird je nach Aufgabe mit Claude Fable, Claude Opus oder Claude Sonnet; geprüft wird immer mit einem anderen
Modell als beim Bau, und Fable prüft nie ([Entscheid G-4.2 (Wahl der KI-Modelle für Bau und
Prüfung)](../entscheidungen/G-4-pruefung-und-freigabe.md#g-4-2)). Hilfsagenten sind weitere Instanzen eines Modells,
denen das bauende Modell abgegrenzte Teilaufgaben übergibt; Routinearbeit geht an Hilfsagenten mit Claude Sonnet.
«Ultracode» heisst: Mehrere unabhängige Agenten bearbeiten dieselbe Frage aus verschiedenen Blickwinkeln und
versuchen, die Ergebnisse und Regeln der anderen zu widerlegen ([Entscheid G-4.4 (Gegenprüfung beim
Bau)](../entscheidungen/G-4-pruefung-und-freigabe.md#g-4-4)).

| Block | Gebaut mit | Geprüft mit |
|---:|---|---|
| 1 | Claude Opus 5.5 | Claude Sonnet 5.5 |
| 2 | Claude Fable 5.2, Routinearbeit mit Claude Sonnet, mit Ultracode | Claude Sonnet 5.5 und Claude Opus 5.5 |
| 3 | Claude Fable 5.2, Routinearbeit mit Claude Sonnet | Claude Sonnet 5.5 und Claude Opus 5.5 |
| 4 | Claude Opus 5.5 | Claude Sonnet 5.5 |
| 5 | Claude Fable 5.2 (Teile Claude Opus 5.5 und Claude Sonnet) | Claude Sonnet 5.5 und Claude Opus 5.5 |
| 6 | Claude Opus 5.5, mit Ultracode | Claude Sonnet 5.5 |
| 7 | Claude Opus 5.5, mit Ultracode (Stresstest) | Claude Sonnet 5.5 |
| 8 | Claude Opus 5.5 | Claude Sonnet 5.5 |
| 9 | Claude Fable 5.2 (Seiten «Methode» mit Claude Opus 5.5, Routine und Tests mit Claude Sonnet) | erster Stand: Claude Opus 5.5 (Zahlen und Technik) und Claude Sonnet 5.5 (Texte); spätere Teile mit Tests |

In den Schritten 1, 4, 6 und 7 hat Claude Sonnet Routinearbeit gebaut und auch geprüft. Die späteren Teile der Webseite prüfte bis
Version 1.0 noch kein anderes Modell.

Die Prüfung mit Claude Sonnet 5.5 setzt mehrere unabhängige Prüfer ein, mit getrennten Prüfpunkten, und einen
Skeptiker, der jeden gemeldeten Fehler nachprüft. Bei Bauten von Fable prüfte zusätzlich Claude Opus 5.5. Dazu kommen
das Werkzeug `/code-review` von Anthropic, das den Code auf Fehler durchsieht, und die automatischen Tests des Blocks.
Den Endstand der Blöcke 1 bis 8 hat Claude Opus 5.5 am Schluss durchgesehen und überarbeitet (Code-Review, Docstrings,
Texte). Bei jedem Entscheid nennt das Feld «Festgelegt von», ob ihn die KI (Claude) oder das Projekt OpenAHV
festgelegt hat; bei jeder Annahme im Modell nennt das Feld `set_by` dasselbe.

## Was in jedem Block gilt

- Keine Zahl ohne Quelle. Jeder Wert nennt seine Fundstelle (Blatt, Zelle, Seite oder Artikel), jede Originaldatei
  ihre SHA-256-Prüfsumme.
- Startwerte kommen aus amtlichen Quellen (BFS, BSV, ZAS, compenswiss, EFV, ESTV, SEM, SECO, für Gesetze Fedlex).
  Eigene Annahmen sind als solche markiert und haben einen Entscheid.
- Formeln stehen nur im Code und als Gleichung im Methodenbericht; Werte stehen nur in Parameterdateien; alle Texte
  stehen im Textkatalog.
- Eine Regel des Modells ändert sich nur per Entscheid im Katalog ([Vorlage](../entscheidungen/vorlage.md)).
- Jede Zahl im Methodenbericht kommt aus einem Lauf des Modells ([Entscheid G-4.6 (Jede Zahl aus einem
  Lauf)](../entscheidungen/G-4-pruefung-und-freigabe.md#g-4-6)).

## Weiter lesen

- [Qualitätssicherung](../qualitaetssicherung.md): jede Prüfung am Endstand mit ihrem Ergebnis
- [Grenzen und offene Punkte](../grenzen-und-offene-punkte.md): was das Modell nicht kann und was offen ist
- [Entscheidkatalog](../entscheidungen/README.md) und das Register [«Geprüft und bewusst so
  belassen»](../entscheidungen/gepruefte-punkte.md)
- [Methodenbericht](../index.qmd)

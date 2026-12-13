# Block 1: Fundament

## Ziel

Ein Gerüst, auf dem jede spätere Zahl nachprüfbar steht: ein Schema, das Parameter ohne Quelle abweist, ein
Quellenverzeichnis mit Prüfsummen, Werkzeuge, die beides bei jedem Lauf prüfen, ein Entscheidkatalog für das «Warum»
und Regeln für die Arbeit mit KI. Dazu eine Leitplanke, die verhindert, dass eine KI im Repo aus Versehen auf den
Hauptzweig schreibt oder eine Änderung selbst zusammenführt. Echte Zahlen kommen in diesem Block noch nicht; die
ersten Parameter folgen mit Block 3.

## Bauauftrag für diesen Block

```text
Baue das Fundament von OpenAHV, einem offenen, prüfbaren Projektionsmodell der AHV-Finanzen 2025–2130 (Python). Lies
zuerst die Entscheide der Gruppen G und Q-2 in docs/entscheidungen/. Sie sind verbindlich. Melde Lücken, Widersprüche
und fachliche Fehler darin als Liste. Von einem Entscheid weichst du nur mit einem neuen Entscheid im Katalog ab
(Vorlage: vorlage.md).

ZIEL
Ein Gerüst, auf dem jede spätere Zahl nachprüfbar steht. Echte Zahlen gehören noch nicht in diesen Block. Quellen,
Referenzwerte und die Module A bis D folgen in den nächsten Blöcken.

EINGABEN
- Die Entscheide G-1 bis G-5 (Grundsätze, Technik, Arbeitsweise, Prüfung) und Q-2.1 bis Q-2.11 (Parameterschema) des
  Katalogs docs/entscheidungen/.
- Das Gerüst des Methodenberichts (Vorwort, Kapitel «Parameter») entsteht in diesem Block.

REGELN (gelten für den ganzen Bau)
- Keine Zahl ohne Quelle. Erfinde nie einen Wert und nie eine Adresse. Was du nicht findest, meldest du als offenen
  Punkt.
- Formeln stehen nur im Code. Empirische und gesetzliche Werte stehen nur in Parameterdateien, mit Quelle und
  Fundstelle.
- Es gibt einen einzigen Rechenkern run(parameter) -> resultate (G-3.1). Keine Formel steht zweimal. Der Kern kommt
  mit Block 6; bereite Schichten und Schnittstellen so vor, dass alles andere ihn nur aufruft.
- Alle Texte der Darstellung stehen im Textkatalog src/ahv_model/texts/de.yaml. Der Code nennt nur Schlüssel, und ein
  fehlender Schlüssel ist ein Fehler (G-2.2).
- Code und Bezeichner Englisch. Dokumentation und Oberfläche Deutsch (Schweiz, immer «ss») (G-2.1).
- Docstrings im NumPy-Stil: Zweck, Einheiten, Gleichung im Methodenbericht, Gesetzesartikel, Kürzel des Entscheids.
- Code einfach und lesbar für Ökonominnen und Ökonomen: kurze Funktionen, keine Optionen auf Vorrat.
- Nichts Vertrauliches, keine Personendaten, keine Zugangsdaten. Texte nennen Rollen statt Namen (G-1.4).
- Routine (Konfiguration, Lizenztexte, Formatierung) gibst du an Hilfsagenten mit Claude Sonnet (G-4.2).

ENTSCHEIDE, DIE GELTEN
G-1 Name, Lizenzen, Herausgeber, Vertrauliches, Inhalt und Geschichte des Repos, Veröffentlichung, Zitierbarkeit,
Weiterentwicklung. G-2 Sprachen, Textkatalog, Glossar. G-3 Rechenkern, vier Schichten, Werkzeuge, Rechenzeit,
Zwischengrössen. G-4 Freigabe, Modellwahl, Bauaufträge, Gegenprüfung, Verschiebung der Ergebnisse, Zahlen aus einem
Lauf, das «Warum» im Repo, Qualitätssicherung. G-5 Schutz des Hauptzweigs. Q-2 Parameterschema.

WAS ZU BAUEN IST
1. Gerüst. uv-Projekt mit Python 3.12 und Paket src/ahv_model; ruff, pyright, pytest mit hypothesis, pre-commit;
   Devcontainer; Zeilenenden per .gitattributes. CI bei jedem Pull Request mit den Jobs «Lint, Typen, Tests»,
   «Doku-Build», «Vergleich mit main» (G-4.5) und «Änderungen an Schutz und CI». Jede Action steht an die Prüfsumme
   ihres Commits gebunden, Quarto wird als Paket gegen seine SHA-256 geprüft (G-3.3).
2. Öffentliche Dokumente. README (Zweck, Schnellstart, Aufbau, Zitierweise, Mitarbeit, Herausgeber, Lizenzen, Name),
   CONTRIBUTING, SECURITY, LICENSE (AGPL-3.0-or-later), LICENSE-docs (CC BY 4.0).
3. Parameterschema in src/ahv_model/parameters.py (pydantic):
   - Arten: official (jeder Wert aus einer amtlichen Quelle), assumption und calibration (je mit eigenem Entscheid).
   - Jeder Wert nennt seine Fundstelle: sources: [{id, at, for}]. Das Feld set_by nennt bei Annahmen, wer sie
     festgelegt hat (Q-2.9).
   - Tief und Hoch stehen beide im Parameter (scenarios) oder gar nicht ({}); «gleich wie Basis» heisst ausdrücklich
     base. Ein Wert, der in jedem Jahr der Basis gleicht, wird abgewiesen (Q-2.4).
   - Zeitpfade: linear zwischen Stützjahren, davor und danach konstant. Raten als Dezimalbruch mit ausdrücklicher
     Einheit (Q-2.2, Q-2.3).
   - Amtlicher Horizont (horizon) und Fortsetzung danach (continues) als eigener Parameter der Art assumption (Q-2.6,
     Q-2.7). Altersprofile als Tabellen mit Quelle und Fundstelle je Zeile (Q-2.8).
   - Regler (slider: min, max, step) mit Bereich; Parameter ohne Regler sind Recht des Basisjahres (Q-2.10).
   - Szenariodateien (based_on) enthalten nur echte Abweichungen; ein amtlicher Wert wird nur durch eine amtliche
     Quelle ersetzt, sonst wird die Abweichung eine Annahme mit Entscheid (Q-2.5).
   - Unstimmige Eingaben brechen den Lauf mit einer Meldung ab, statt still ein falsches Ergebnis zu rechnen (Q-2.11).
4. Quellenverzeichnis data/sources.yaml mit src/ahv_model/sources.py: Kopf mit dem Aufbau eines Eintrags, Liste der
   amtlichen Herausgeber samt Web-Domains (official_publishers), Arten dataset, publication, law und decision, Feld
   redistributable, SHA-256-Prüfsumme je Originaldatei (Q-1.2 bis Q-1.7).
5. Entscheidkatalog docs/entscheidungen/: Vorlage mit zehn Feldern in fester Reihenfolge, Index in der README, die
   Entscheide G-1 bis G-5 und das Register «Geprüft und bewusst so belassen». src/ahv_model/decisions.py liest den
   Katalog; uv run ahv check weist Kürzel ab, die dort nicht stehen.
6. Hilfsmodule: paths.py, yaml_io.py, numerics.py, formatting.py (Zahlenformate und Tabellenzellen), compare.py
   (Schlüsselgrössen zweier Stände mit Differenz, G-4.5), texts/ (Textkatalog mit Lader).
7. Kommandozeile uv run ahv mit check (Quellen, Prüfsummen, Kürzel, Parameter, Szenariodateien) und compare. Ein
   Fehler erscheint als Meldung mit Exit-Code 1, nie als Traceback.
8. Schutz des Hauptzweigs (G-5) in drei Schichten, die im Zweifel blockieren:
   - Hook für Befehle (.claude/hooks/guard_git.py): liest Befehlszeilen samt verschachtelten Shells, Skripten und
     Programmcode; blockiert Pushes auf main, Zusammenführen und schreibende Aufrufe an GitHub.
   - Hook für MCP-Werkzeuge, die zusammenführen, Auto-Merge einschalten oder auf main schreiben.
   - Git-Hook vor dem Push (.claude/hooks/pre-push): bricht jeden Push ab, der main ändert.
   - Versagt ein Hook, ist der Befehl blockiert ("onFailure": "block", eigene Zeitgrenze, Längengrenze). Die KI ändert
     den Schutz nicht; Änderungen daran legt sie als Patch vor, ein Mensch wendet ihn an (G-5.2).
9. Methodenbericht als Quarto-Gerüst: docs/_quarto.yml, Vorwort docs/index.qmd, Kapitel «Parameter» (aus dem Schema
   erzeugt), Vorbereitungsschritt docs/_prerender.py, Erweiterung «generated» zum Einfügen erzeugter Teile.

PRÜFUNG UND ABSCHLUSS
- Tests: Hook mit erlaubten und verbotenen Beispielbefehlen und mit Umgehungsversuchen (tests/test_guard_hook.py);
  Lader mit amtlichem Horizont und Fortsetzung (test_horizon.py); Zahlenformate (test_formatting.py); CI-Datei
  (test_ci.py). Prüfe das Schema zusätzlich mit eigenen Grenzfällen: Parameter ohne Quelle, Wert ausserhalb des
  Reglerbereichs, unbekannte Quellen-ID, nur ein Szenariowert, amtlicher Wert ohne amtliche Quelle.
- uv run pytest, uv run ruff check ., uv run ruff format --check ., uv run pyright und uv run ahv check sind grün.
- Beschreibe ehrlich, was ein Hook nicht abdeckt: Er schützt vor Versehen, nicht vor Absicht (G-5.3).
- Bericht am Schluss: was steht, was offen ist, deine Kritik an den Entscheiden, welche Einstellungen ein Mensch auf
  GitHub von Hand setzen muss.
```

## Was dazukommt

Der Commit bringt 58 neue Dateien. Die wichtigsten:

- **Regeln und Schutz des Hauptzweigs:** `.claude/settings.json`, `.claude/hooks/` (`guard_git.py`, `guard_git.sh`,
  `pre-push`, `session_start.sh`).
- **Gerüst:** `pyproject.toml`, `uv.lock`, `.python-version`, `.pre-commit-config.yaml`, `.gitattributes`,
  `.gitignore`, `.devcontainer/`, `.github/workflows/ci.yml`.
- **Öffentliche Dokumente:** `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `LICENSE`, `LICENSE-docs`,
  `scripts/README.md`.
- **Quellenverzeichnis:** `data/sources.yaml` (Schema und Liste der amtlichen Herausgeber; die Einträge folgen mit
  Block 2).
- **Code (`src/ahv_model/`):** `parameters.py`, `sources.py`, `decisions.py`, `cli.py`, `compare.py`, `formatting.py`,
  `numerics.py`, `paths.py`, `yaml_io.py`, `texts/` (Textkatalog `de.yaml`), `reforms/` (Schnittstelle für spätere
  Reformmodule).
- **Tests:** `test_guard_hook.py`, `test_horizon.py`, `test_formatting.py`, `test_ci.py` sowie `conftest.py` und
  `helpers.py`. Die Tests des Schemas (`test_parameters.py`), der Pfade (`test_paths.py`) und des Textkatalogs
  (`test_texts.py`) kommen mit späteren Blöcken dazu, weil sie Parameter, Module und Berichte voraussetzen, die erst
  dann bestehen.
- **Dokumentation:** `docs/index.qmd`, `docs/_quarto.yml`, `docs/_prerender.py`, `docs/_extensions/generated/`,
  Kapitel `docs/methodenbericht/parameter.qmd`.
- **Entscheide:** die Seiten G-1 bis G-5, die [Vorlage](../entscheidungen/vorlage.md), das [Register der geprüften
  Punkte](../entscheidungen/gepruefte-punkte.md) und der [Index](../entscheidungen/README.md) des Katalogs.
- **Entstehung:** die Übersicht `docs/entstehung/README.md` und diese Seite (`docs/entstehung/01-fundament.md`)

## Quellen

**Amtliche Quellen:** keine. Dieser Block trägt keine Zahl. Er legt fest, welche Herausgeber als amtlich gelten und
wie jede Quelle erfasst wird. Die Liste `official_publishers` in `data/sources.yaml` ändert sich nur per Entscheid
([Entscheid Q-1.2 (Amtliche Herausgeber und ihre Adressen)](../entscheidungen/Q-1-quellen.md#q-1-2)):

| Herausgeber | Web-Domains in der Liste |
|---|---|
| BFS | bfs.admin.ch, disseminate.stats.swiss |
| BSV | bsv.admin.ch, sozialversicherungen.admin.ch, newsd.admin.ch |
| EDI | edi.admin.ch, newsd.admin.ch |
| ZAS | zas.admin.ch |
| compenswiss | compenswiss.ch |
| EFV | efv.admin.ch |
| ESTV | estv.admin.ch |
| SEM | sem.admin.ch |
| SECO | seco.admin.ch |
| Fedlex (Gesetzestexte) | fedlex.admin.ch, fedlex.data.admin.ch |

**Grundlage des Blocks:** die Entscheide der Gruppe G (Grundsätze, Technik, Arbeitsweise, Prüfung) und Q-2
(Parameterschema). Die Regeln des Schutzes im Einzelnen stehen im Kopf von `.claude/hooks/guard_git.py`.

**Wie gesucht wurde:** Es gab nichts zu suchen. Die Regeln kommen aus den Entscheiden der Gruppen G und Q-2. Den
Schutz des Hauptzweigs prüft `tests/test_guard_hook.py` mit Beispielbefehlen für Bash, PowerShell, die GitHub-API und
MCP-Werkzeuge.

## Entscheide

**G-1 Offenheit, Name und Veröffentlichung**

- [Entscheid G-1.1 (Name und Namensschutz)](../entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-1)
- [Entscheid G-1.2 (Lizenzen)](../entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-2)
- [Entscheid G-1.3 (Herausgeber)](../entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-3)
- [Entscheid G-1.4 (Vertrauliches und Personendaten)](../entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-4)
- [Entscheid G-1.5 (Inhalt und Geschichte des öffentlichen Repos)](../entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-5)
- [Entscheid G-1.6 (Zeitpunkt der Veröffentlichung)](../entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-6)
- [Entscheid G-1.7 (Zitierbarkeit)](../entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-7)
- [Entscheid G-1.8 (Weiterentwicklung ab Version 1.0)](../entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-8)

**G-2 Sprachen und Texte**

- [Entscheid G-2.1 (Sprachen)](../entscheidungen/G-2-sprachen-und-texte.md#g-2-1)
- [Entscheid G-2.2 (Textkatalog und Übersetzung)](../entscheidungen/G-2-sprachen-und-texte.md#g-2-2)
- [Entscheid G-2.3 (Glossar)](../entscheidungen/G-2-sprachen-und-texte.md#g-2-3)

**G-3 Technik und Aufbau**

- [Entscheid G-3.1 (Ein Rechenkern)](../entscheidungen/G-3-technik-und-aufbau.md#g-3-1)
- [Entscheid G-3.2 (Vier getrennte Schichten)](../entscheidungen/G-3-technik-und-aufbau.md#g-3-2)
- [Entscheid G-3.3 (Werkzeuge)](../entscheidungen/G-3-technik-und-aufbau.md#g-3-3)
- [Entscheid G-3.4 (Rechenzeit)](../entscheidungen/G-3-technik-und-aufbau.md#g-3-4)
- [Entscheid G-3.5 (Zwischengrössen für die Nachrechnung)](../entscheidungen/G-3-technik-und-aufbau.md#g-3-5)

**G-4 Prüfung und Freigabe**

- [Entscheid G-4.1 (Freigabe durch Menschen)](../entscheidungen/G-4-pruefung-und-freigabe.md#g-4-1)
- [Entscheid G-4.2 (Wahl der KI-Modelle für Bau und Prüfung)](../entscheidungen/G-4-pruefung-und-freigabe.md#g-4-2)
- [Entscheid G-4.3 (Bauaufträge)](../entscheidungen/G-4-pruefung-und-freigabe.md#g-4-3)
- [Entscheid G-4.4 (Gegenprüfung beim Bau)](../entscheidungen/G-4-pruefung-und-freigabe.md#g-4-4)
- [Entscheid G-4.5 (Verschiebung der Ergebnisse in jedem Pull Request)](../entscheidungen/G-4-pruefung-und-freigabe.md#g-4-5)
- [Entscheid G-4.6 (Jede Zahl aus einem Lauf)](../entscheidungen/G-4-pruefung-und-freigabe.md#g-4-6)
- [Entscheid G-4.7 (Das «Warum» im Repo)](../entscheidungen/G-4-pruefung-und-freigabe.md#g-4-7)
- [Entscheid G-4.8 (Qualitätssicherung am Endstand)](../entscheidungen/G-4-pruefung-und-freigabe.md#g-4-8)

**G-5 Schutz des Hauptzweigs**

- [Entscheid G-5.1 (Schutz des Hauptzweigs)](../entscheidungen/G-5-schutz-des-hauptzweigs.md#g-5-1)
- [Entscheid G-5.2 (Was nur Menschen ändern)](../entscheidungen/G-5-schutz-des-hauptzweigs.md#g-5-2)
- [Entscheid G-5.3 (Grenzen des Schutzes)](../entscheidungen/G-5-schutz-des-hauptzweigs.md#g-5-3)

**Q-2 Parameter**

- [Entscheid Q-2.1 (Arten von Parametern)](../entscheidungen/Q-2-parameter.md#q-2-1)
- [Entscheid Q-2.2 (Schreibweise der Werte und Einheiten)](../entscheidungen/Q-2-parameter.md#q-2-2)
- [Entscheid Q-2.3 (Verlauf zwischen und ausserhalb der Stützjahre)](../entscheidungen/Q-2-parameter.md#q-2-3)
- [Entscheid Q-2.4 (Szenariowerte im Parameter)](../entscheidungen/Q-2-parameter.md#q-2-4)
- [Entscheid Q-2.5 (Szenariodateien)](../entscheidungen/Q-2-parameter.md#q-2-5)
- [Entscheid Q-2.6 (Amtlicher Horizont und Fortsetzung)](../entscheidungen/Q-2-parameter.md#q-2-6)
- [Entscheid Q-2.7 (Horizonte der amtlichen Quellen)](../entscheidungen/Q-2-parameter.md#q-2-7)
- [Entscheid Q-2.8 (Altersprofile als Tabellen)](../entscheidungen/Q-2-parameter.md#q-2-8)
- [Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)](../entscheidungen/Q-2-parameter.md#q-2-9)
- [Entscheid Q-2.10 (Regler und Reglerbereiche)](../entscheidungen/Q-2-parameter.md#q-2-10)
- [Entscheid Q-2.11 (Unstimmige Eingaben brechen den Lauf ab)](../entscheidungen/Q-2-parameter.md#q-2-11)

## Gebaut mit und geprüft mit

**Gebaut mit:** Claude Opus 5.5; Routine (Konfiguration, Lizenztexte, Formatierung) nach Entscheid G-4.2 mit Claude
Sonnet. Den Endstand hat Claude Opus 5.5 durchgesehen und überarbeitet (Code-Review, Docstrings, Texte).

**Geprüft mit:** Claude Sonnet 5.5 (mehrere unabhängige Prüfer, ein Skeptiker), dazu `/code-review` von Anthropic und
die automatischen Tests des Blocks (`test_guard_hook.py`, `test_horizon.py`, `test_formatting.py`, `test_ci.py`).

## Weiter lesen

- [Methodenbericht, Kapitel «Parameter»](../methodenbericht/parameter.qmd)
- [Entscheidkatalog](../entscheidungen/README.md)
- [Qualitätssicherung](../qualitaetssicherung.md) und [Grenzen und offene Punkte](../grenzen-und-offene-punkte.md)

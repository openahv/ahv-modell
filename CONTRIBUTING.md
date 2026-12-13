# Mitarbeit an OpenAHV

Neues hinzufügen und Bestehendes überprüfen ist ausdrücklich erwünscht, auch durch Fachleute von aussen. Diese Seite
erklärt, wie eine Frage, ein Einwand oder eine Änderung ins Modell kommt
([Entscheid G-1.8 (Weiterentwicklung ab Version 1.0)](docs/entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-8)).

## Fragen, Fehler und Einwände

Öffne ein [Issue](https://github.com/openahv/ahv-modell/issues). Am meisten hilft ein Issue mit

- der Stelle im Modell (Parameter, Formel, Kapitel des Methodenberichts oder Entscheid mit Kürzel, zum Beispiel C-2.1),
- der Quelle mit Fundstelle (Tabelle, Seite oder Zelle), wenn es um eine Zahl geht,
- und, wenn möglich, der Wirkung, die du erwartest.

Bevor du einen Befund meldest: Das Register
[«Geprüft und bewusst so belassen»](docs/entscheidungen/gepruefte-punkte.md) nennt Punkte, die schon geprüft und mit
Grund nicht geändert wurden. Ein neues Argument dazu ist willkommen.

Alles, was du schreibst, ist öffentlich. Schreibe nie Vertrauliches, Personendaten oder Zugangsdaten in Issues,
Kommentare oder Commit-Nachrichten
([Entscheid G-1.4 (Vertrauliches und Personendaten)](docs/entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-4)).
Sicherheitslücken meldest du nicht als Issue, sondern wie in
[`SECURITY.md`](SECURITY.md) beschrieben.

## Änderungen als Pull Request

1. **Ein Thema pro Zweig (Branch)** und pro Pull Request. Öffne den Pull Request früh, gern als Entwurf.
2. **Prüfungen bestanden:** Tests, Typen, Format und `uv run ahv check` (siehe unten). Die CI (automatische Prüfung
   auf GitHub) prüft jeden Pull Request ebenso.
3. **Verschiebung der Ergebnisse:** Die CI schreibt die Schlüsselgrössen von Pull Request und Hauptzweig mit der
   Differenz in die Zusammenfassung des Laufs. Soll deine Änderung Zahlen verschieben, nennt der Pull Request die
   Kernzahlen vorher und nachher. Soll sie keine Zahl verschieben, zeigt er, dass alle Szenarien Bit für Bit gleich
   bleiben: `git worktree add ../ahv-main origin/main`, dann
   `uv run python scripts/vergleich_mit_main.py ../ahv-main`
   ([Entscheid G-4.5 (Verschiebung der Ergebnisse in jedem Pull Request)](docs/entscheidungen/G-4-pruefung-und-freigabe.md#g-4-5)).
4. **Prüfung und Freigabe:** Jeder Pull Request wird von einem KI-Modell geprüft, das ihn nicht gebaut hat; danach
   gibt ihn ein Mensch des Projekts frei, auch wer den Auftrag gab, mit dem Kommentar `Geprüft: <GitHub-Konto>`.
   Nur Menschen führen zusammen; niemand pusht direkt auf `main`
   ([Entscheid G-4.1 (Freigabe durch Menschen)](docs/entscheidungen/G-4-pruefung-und-freigabe.md#g-4-1)).
5. **Version und Änderungsprotokoll:** Jede Änderung, die in den Hauptzweig kommt, hat einen Eintrag in
   [`CHANGELOG.md`](CHANGELOG.md), getrennt nach Mechanik, Daten und Resultaten.

Hat eine KI die Änderung gebaut, nennt der Pull Request `Auftrag: <GitHub-Konto>` (wer den Auftrag gab) und
`Modell: <Claude-Modell>` (welches Modell gebaut hat); geprüft wird dann mit einem anderen Modell als beim Bau
([Entscheid G-4.2 (Wahl der KI-Modelle für Bau und Prüfung)](docs/entscheidungen/G-4-pruefung-und-freigabe.md#g-4-2)).
Ändert ein Pull Request etwas unter `.claude/` oder `.github/workflows/`, nennt er das ausdrücklich; die CI zeigt
solche Änderungen als Warnung an
([Entscheid G-5.1 (Schutz des Hauptzweigs)](docs/entscheidungen/G-5-schutz-des-hauptzweigs.md#g-5-1),
[Entscheid G-5.3 (Grenzen des Schutzes)](docs/entscheidungen/G-5-schutz-des-hauptzweigs.md#g-5-3)). Die Actions der
CI sind an Commits gebunden, Quarto an seine Prüfsumme
([Entscheid G-3.3 (Werkzeuge)](docs/entscheidungen/G-3-technik-und-aufbau.md#g-3-3)).

## Einrichten

Du brauchst [uv](https://docs.astral.sh/uv/). Für den Methodenbericht brauchst du zusätzlich
[Quarto](https://quarto.org).

```bash
uv sync
uv run pre-commit install
```

Alternativ arbeitest du im Devcontainer oder in GitHub Codespaces. Dort ist alles eingerichtet
(siehe [`.devcontainer/README.md`](.devcontainer/README.md)).

## Prüfen vor dem Pull Request

```bash
uv run ruff check .
uv run ruff format .
uv run pyright
uv run pytest
uv run ahv check
uv run quarto render docs
```

`ahv check` prüft Quellen mit Originaldateien und Prüfsummen, den Entscheidkatalog, Parameter, Szenariodateien,
Toleranzen und Referenzwerte. Dazu rechnet es Basis, Tief, Hoch, jede Szenariodatei und jede Bandbreite der
Sensitivität einmal; die Eingaben der Prüfung an der Vergangenheit (`vergangenheit_*.yaml`) lädt es nur, gerechnet
werden sie in `uv run ahv vergangenheit`. `quarto render docs` baut den Methodenbericht.

## Regeln

- **Keine Zahl ohne Quelle.** Jeder Wert steht in einer Parameterdatei (`parameters/`) und verweist auf eine Quelle in
  `data/sources.yaml`, mit Fundstelle für jeden Wert. Eine eigene Annahme braucht einen Entscheid
  ([Entscheid Q-1.7 (Fundstelle je Wert)](docs/entscheidungen/Q-1-quellen.md#q-1-7),
  [Entscheid Q-2.1 (Arten von Parametern)](docs/entscheidungen/Q-2-parameter.md#q-2-1)).
- **Nur amtliche Daten als Startwerte.** Eine eigene Alternative läuft als eigener Parametersatz daneben
  (`parameters/scenarios/`;
  [Entscheid Q-1.1 (Amtliche Quellen als Grundlage)](docs/entscheidungen/Q-1-quellen.md#q-1-1),
  [Entscheid Q-2.5 (Szenariodateien)](docs/entscheidungen/Q-2-parameter.md#q-2-5)).
- **Keine Zahlen im Rechencode.** Im Code stehen nur Formeln; jede Formel steht auch als Gleichung im
  Methodenbericht, und keine Formel steht zweimal im Code (`run()` in `src/ahv_model/model.py` ist der einzige
  Rechenkern; [G-3.1](docs/entscheidungen/G-3-technik-und-aufbau.md#g-3-1),
  [G-3.2](docs/entscheidungen/G-3-technik-und-aufbau.md#g-3-2)).
- **Rohdaten nie von Hand ändern**, nur mit `uv run ahv update-data --apply`
  ([Q-1.5](docs/entscheidungen/Q-1-quellen.md#q-1-5)).
- **Doku im selben Pull Request wie der Code.**
- **Von einem Entscheid nur mit einem neuen Entscheid abweichen.** Ein neuer Entscheid bekommt die nächste
  freie Nummer seines Überthemas in `docs/entscheidungen/` (Vorlage: `vorlage.md`); ein geänderter Entscheid behält
  sein Kürzel und sagt, ab welcher Version er gilt und was vorher galt.
- **Sprache:** Code und Bezeichner Englisch; Doku und Oberfläche Deutsch (Schweiz, immer «ss»). Texte, die eine
  Leserin oder ein Leser sieht, stehen im Textkatalog `src/ahv_model/texts/de.yaml`
  ([G-2.1](docs/entscheidungen/G-2-sprachen-und-texte.md#g-2-1), [G-2.2](docs/entscheidungen/G-2-sprachen-und-texte.md#g-2-2)).

## Versionen

OpenAHV folgt der Semantischen Versionierung (SemVer):

- **Hauptversion:** Die Mechanik ändert sich.
- **Nebenversion:** Ein neues Modul oder ein neuer Datenjahrgang kommt dazu.
- **Patch:** Ein Fehler wird behoben.

Jede Version nennt zusätzlich den Datenstand, zum Beispiel «Daten BSV 07/2026».

## Lizenz deines Beitrags

Mit deinem Beitrag stimmst du zu, dass dein Code unter AGPL-3.0-or-later und deine Dokumentation unter CC BY 4.0
steht.

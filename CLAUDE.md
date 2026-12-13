# Wissenskarte für KI-Sitzungen in OpenAHV

OpenAHV ist ein offenes, prüfbares Projektionsmodell der AHV-Finanzen 2025–2130. Fachleute sollen jede Zahl bis zur
Quelle nachvollziehen können. Diese Datei sagt, wo das «Warum» steht und welche Regeln gelten. Sie ändert nur ein
Mensch ([Entscheid G-5.2 (Was nur Menschen ändern)](docs/entscheidungen/G-5-schutz-des-hauptzweigs.md#g-5-2)).

## Wo das «Warum» steht

| Frage | Ort |
|---|---|
| Warum rechnet das Modell so? | Entscheidkatalog [`docs/entscheidungen/`](docs/entscheidungen/README.md): ein Entscheid pro Frage, Kürzel wie C-2.1, mit Begründung, Quellen, verworfenen Alternativen, Wirkung, Ort im Modell und Prüfung |
| Was wurde geprüft und bewusst so belassen? | Register [`docs/entscheidungen/gepruefte-punkte.md`](docs/entscheidungen/gepruefte-punkte.md); ein bekannter Punkt wird nicht neu gemeldet, wer ihn anders sieht, setzt bei der Begründung an |
| Woher kommen die Zahlen der Entscheide? | [`docs/entscheidungen/kernzahlen.md`](docs/entscheidungen/kernzahlen.md), erzeugt von `scripts/kernzahlen_entscheide.py` |
| Wie lauten die Formeln? | Methodenbericht `docs/methodenbericht/` (Quarto), je Modul ein Kapitel mit Gleichungen; die Docstrings im Code nennen die Gleichung und das Kürzel des Entscheids |
| Welcher Wert gilt, und woher stammt er? | [`parameters/base.yaml`](parameters/base.yaml): jeder Wert mit Quelle und Fundstelle, Einheit, Szenariowerten, Reglerbereich, Begründung und `set_by`; Quellen in [`data/sources.yaml`](data/sources.yaml) mit Link, Abrufdatum, Prüfsumme und Nutzungsbedingungen |
| Wie ist das Modell entstanden? | [`docs/entstehung/`](docs/entstehung/README.md): je Bauschritt Ziel, Bauauftrag, Quellen, Entscheide und Prüfung |
| Wie gut ist es geprüft, was kann es nicht? | [`docs/qualitaetssicherung.md`](docs/qualitaetssicherung.md) und [`docs/grenzen-und-offene-punkte.md`](docs/grenzen-und-offene-punkte.md) |

## Regeln

- **Freigabe und Prüfung:** Jede Änderung kommt als Pull Request; geprüft wird mit einem anderen Modell als beim Bau,
  freigegeben und zusammengeführt nur von Menschen (Entscheide G-4.1 bis G-4.8,
  [`docs/entscheidungen/G-4-pruefung-und-freigabe.md`](docs/entscheidungen/G-4-pruefung-und-freigabe.md)). Ändert
  sich ein Ergebnis, zeigt der Pull Request die Verschiebung
  ([Entscheid G-4.5](docs/entscheidungen/G-4-pruefung-und-freigabe.md#g-4-5)).
- **Schutz des Hauptzweigs:** Nie auf `main` pushen, nie einen Pull Request zusammenführen, nie Auto-Merge einschalten.
  Die Hooks in `.claude/` blockieren das, sind aber nur Leitplanken (Entscheide G-5.1 bis G-5.3,
  [`docs/entscheidungen/G-5-schutz-des-hauptzweigs.md`](docs/entscheidungen/G-5-schutz-des-hauptzweigs.md)). Wird ein
  harmloser Befehl blockiert, ihn einfacher schreiben, statt den Hook zu umgehen.
- **Keine Zahl ohne Quelle:** Jeder Wert steht in einer Parameterdatei und verweist auf eine Quelle mit Fundstelle
  (`sources: [{id: …, at: …, for: [base, low, high]}]`). `official` braucht für jeden Wert eine amtliche Quelle,
  `assumption` und `calibration` einen Entscheid. Nie Werte oder URLs erfinden; fehlt eine amtliche Zahl, fragen.
- **Herkunft der Annahmen:** `set_by` heisst «KI (Claude)» oder «Projekt OpenAHV»
  ([Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)](docs/entscheidungen/Q-2-parameter.md#q-2-9)).
- **Ein Rechenkern:** `run(parameter)` in `src/ahv_model/model.py`; keine Formel steht zweimal, im Rechencode stehen
  keine empirischen oder gesetzlichen Werte ([Entscheid G-3.1](docs/entscheidungen/G-3-technik-und-aufbau.md#g-3-1)).
- **Rohdaten** in `data/raw/` nie von Hand ändern, nur mit `uv run ahv update-data`.
- **Entscheide:** Neue Frage, neuer Entscheid nach `docs/entscheidungen/vorlage.md`, mit der nächsten freien Nummer
  seines Überthemas; ändert sich ein Entscheid, steht darin, ab welcher Version er gilt und was vorher galt
  ([Entscheid G-1.8](docs/entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-8)).
- **Vertraulichkeit:** Keine vertraulichen Unterlagen, Personendaten oder Zugangsdaten ins Repo, auch nicht in Issues,
  Kommentare oder Commit-Nachrichten ([Entscheid G-1.4](docs/entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-4)).
- **Sprache und Code:** Code und Bezeichner Englisch, Doku und Oberfläche Deutsch (Schweiz, «ss»), Texte der Ausgabe im
  Textkatalog `src/ahv_model/texts/de.yaml`. Kurze Funktionen, Docstrings im NumPy-Stil mit Formel, Einheit und Kürzel
  des Entscheids. Bei Unklarheit fragen statt raten.

## Befehle

```bash
uv sync                          # Umgebung
uv run pytest                    # Tests (inkl. Leistungstest: Lauf unter 100 ms)
uv run ruff check . && uv run ruff format .
uv run pyright                   # Typen
uv run ahv check                 # Quellen, Katalog, Parameter, Szenarien, Toleranzen, Referenzwerte
uv run ahv run --scenario high   # Szenario rechnen
uv run ahv update-data           # Quellen neu holen, Änderungen melden (--apply übernimmt)
uv run quarto render docs        # Methodenbericht (ruft vorher «ahv build-docs» auf)
```

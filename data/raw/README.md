# Rohdaten

Hier liegen die Originaldateien der Ämter. Sie bleiben unverändert und werden nie von Hand bearbeitet.

- Nur `uv run ahv update-data` legt Dateien hier ab.
- Jede Datei hat einen Eintrag in `data/sources.yaml` mit URL, Abrufdatum und SHA-256-Prüfsumme.
- Es gibt einen Unterordner je Quelle. Er trägt die Quellen-ID.
- Die Lizenz der Quelle gilt. Dateien ohne Erlaubnis zur Weitergabe kommen nicht ins Repo: Der Eintrag
  trägt `redistributable: false`, die Datei liegt nur lokal in `data/raw-local/<quellen_id>/` (von Git
  ignoriert). Im Repo bleiben der Verweis und die Prüfsumme in `data/sources.yaml`.
- `uv run ahv check` prüft, dass jede Datei vorhanden ist, dass ihre SHA-256-Prüfsumme stimmt und dass hier
  keine Datei ohne Quelle liegt.
- Keine Datei hier ist grösser als 50 MB ([Entscheid Q-1.5 (Originaldateien und Prüfsummen)](../../docs/entscheidungen/Q-1-quellen.md#q-1-5); Test in
  `tests/test_sources.py`).
  Ist ein Original grösser, kommt es mit Prüfsumme und Ladeanleitung nach `data/raw-local/<quellen_id>/`, und nur der
  nötige Auszug kommt ins Repo, mit seiner Herkunft.

## Erlasse des Bundes (Fedlex)

Die Gesetze und Verordnungen in diesem Ordner sind unveränderte Kopien der Dateien von
[Fedlex](https://www.fedlex.admin.ch), der Publikationsplattform des Bundesrechts. Für sie gilt nach Art. 49 Abs. 1
der Publikationsverordnung (SR 170.512.1):

> Dies ist keine amtliche Veröffentlichung. Massgebend ist allein die Veröffentlichung durch die Bundeskanzlei.

## Statistische Daten des Bundes (BFS)

Die Dateien aus dem Katalog des Bundesamtes für Statistik in diesem Ordner dürfen mit Quellenangabe frei genutzt und
weiterverbreitet werden (Nutzungsbedingung «Freie Nutzung. Quellenangabe ist Pflicht» je Datei; seit dem
15. Juli 2026 laut Medienmitteilung des Bundesrates vom 5.6.2026). Quelle jeder Datei: so, wie sie das Feld `license`
in `data/sources.yaml` nennt, mit Titel und Adresse; meist Bundesamt für Statistik (BFS), bei Daten des BSV im
Katalog des BFS das Bundesamt für Sozialversicherungen (BSV).

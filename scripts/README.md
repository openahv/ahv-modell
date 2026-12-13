# Skripte

Diese Skripte bereiten Rohdaten auf. Rohdaten holt nur `uv run ahv update-data` (anhand von `data/sources.yaml`).

- Es gibt ein Skript je Quelle oder Aufbereitungsschritt.
- Ein Skript liest nur aus `data/raw/` und `data/raw-local/` (Originaldateien ohne Erlaubnis zur Weitergabe) und
  schreibt nur nach `data/processed/` (aufbereitete Daten) oder `validation/reference/` (Referenzwerte für den
  Abgleich).
- Der Docstring nennt die Quelle (ID in `data/sources.yaml`) und die Tabelle.
- Jedes Skript ist wiederholbar: Gleiche Originaldatei, gleiches Ergebnis. Mit `--check` schreibt es nichts und
  meldet nur, ob die Datei im Repo dem Ergebnis entspricht.
- Aufruf: `uv run python scripts/<name>.py`

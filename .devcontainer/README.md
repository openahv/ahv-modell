# Devcontainer

Der Devcontainer gibt allen dieselbe Entwicklungsumgebung: dem Modellteam, GitHub Codespaces und externen
Prüferinnen und Prüfern. Python 3.12, uv, Quarto und die GitHub-CLI sind schon eingerichtet.

## Start lokal

1. VS Code und Docker installieren.
2. Das Repo in VS Code öffnen.
3. «Reopen in Container» wählen.

## Start in GitHub Codespaces

Im Repo auf GitHub «Code» → «Codespaces» → «Create codespace» wählen.

## Was danach läuft

Beim ersten Start führt der Container `uv sync` und `uv run pre-commit install` aus.
Danach laufen die Tests mit:

```bash
uv run pytest
```

## Browser für Grafiken und Folien

`uv sync` installiert kaleido, aber keinen Browser. `uv run ahv slides` und der Export der Grafiken als Bild brauchen
einen Chrome oder Chromium (Meldung «Für die Bilder der Grafiken braucht kaleido einen Browser»). Im Container einmal
ausführen:

```bash
uv run plotly_get_chrome
```

Der Befehl lädt «Chrome for Testing» von `storage.googleapis.com` in den Ordner der Benutzerdaten; kaleido findet ihn
dort selbst. Fehlen danach Systembibliotheken, nennt das README im Abschnitt «Browser für Grafiken und Folien» die
nötigen Pakete. Der Container lädt nichts von selbst: Der Download läuft nur, wenn jemand den Befehl ausführt.

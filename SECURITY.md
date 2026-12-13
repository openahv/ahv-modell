# Sicherheit

## Eine Sicherheitslücke melden

Melde eine Sicherheitslücke bitte **nicht** als öffentliches Issue, sondern vertraulich über GitHub: im Repo unter
**Security → Report a vulnerability** («Privately report a security vulnerability»). Nur die Personen, die das Repo
betreuen, sehen die Meldung. Diese Personen bestätigen den Eingang, klären die Lücke mit dir und veröffentlichen die
Behebung zusammen mit einem Hinweis, sobald sie bereitsteht.

Hilfreich sind:

- was betroffen ist (Datei, Befehl, Workflow, Version oder Commit),
- wie sich die Lücke zeigen lässt,
- welche Wirkung du erwartest.

## Was als Sicherheitslücke gilt

OpenAHV ist ein Rechenmodell, das auf dem eigenen Rechner oder in der CI läuft. Eine Sicherheitslücke ist zum
Beispiel:

- Code, der beim Laden einer Parameter-, Szenario- oder Datendatei ausgeführt wird,
- ein Weg, auf dem eine veränderte Originaldatei die Prüfsummen von `uv run ahv check` umgeht,
- ein Workflow unter `.github/workflows/`, der mehr Rechte bekommt als nötig oder fremden Code ausführt,
- eine Abhängigkeit mit einer bekannten Lücke, die das Modell betrifft.

Ein Fehler in einer Zahl, einer Formel oder einer Annahme ist keine Sicherheitslücke. Melde ihn als
[Issue](https://github.com/openahv/ahv-modell/issues), wie in [`CONTRIBUTING.md`](CONTRIBUTING.md) beschrieben.

## Unterstützte Versionen

Behoben wird im Hauptzweig (`main`); die Behebung erscheint in der nächsten Version und in [`CHANGELOG.md`](CHANGELOG.md).

# G-5 Schutz des Hauptzweigs

Teil von [G Grundlagen und Arbeitsweise](README.md#g-grundlagen-und-arbeitsweise). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). In den Hauptzweig `main` kommt
nur, was ein Mensch freigegeben hat ([Entscheid G-4.1 (Freigabe durch Menschen)](G-4-pruefung-und-freigabe.md#g-4-1)).
Diese Entscheide beschreiben, wie das technisch abgesichert ist, was nur Menschen ändern und was der Schutz nicht
leisten kann. Eine KI-Sitzung ist ein Arbeitsgang, in dem die KI Claude im Repo Dateien ändert und Befehle ausführt.

<a id="g-5-1"></a>

## G-5.1 Schutz des Hauptzweigs

**Frage:** Wie wird verhindert, dass eine KI direkt in den Hauptzweig schreibt oder eine Änderung selbst
zusammenführt?

**Entscheid:** Solange das Repo privat ist, schützen drei Schichten von Hooks den Hauptzweig, die im Zweifel
blockieren, und ab der Veröffentlichung sperrt der Branch-Schutz von GitHub den Hauptzweig, mit einem vereinfachten
Hook als zweiter Sicherung.

1. Hook für Befehle (`.claude/hooks/guard_git.py`, für die Werkzeuge Bash, PowerShell und Monitor): blockiert Pushes
   (das Hochladen von Commits auf GitHub) auf `main`, `git merge` auf `main`, `gh pr merge`, schreibende Aufrufe an
   GitHub, die zusammenführen oder Zweige, Dateien und Einstellungen ändern, und alles, dessen Ziel sich nicht lesen
   lässt.
2. Hook für MCP-Werkzeuge (Erweiterungen, über die die KI direkt mit Diensten wie GitHub arbeitet): blockiert
   Werkzeuge, die zusammenführen, das automatische Zusammenführen (Auto-Merge) einschalten, auf `main` oder ohne Zweig
   schreiben oder Workflow-Dateien und Einstellungen des Repos ändern.
3. Git-Hook vor dem Push (`.claude/hooks/pre-push`): bricht jeden Push ab, der `main` ändert, egal wie git gestartet
   wurde. Er gilt auch für Menschen; im Notfall umgehen sie ihn mit `git push --no-verify`. Die KI kann das nicht,
   weil der Hook für Befehle `git push --no-verify` blockiert.
4. Selbstschutz: Die Dateien des Schutzes und die Ordner `.claude` und `.git` als Ganzes darf eine KI-Sitzung weder
   ändern noch verschieben noch löschen.
5. Versagt ein Hook (Absturz, kein Python, Zeit abgelaufen), ist der Befehl blockiert.
6. Warnschritt der CI: Der Job «Änderungen an Schutz und CI» listet in jedem Pull Request die geänderten Dateien unter
   `.claude/` und `.github/workflows/` in der Zusammenfassung des Laufs und setzt je Datei eine Warnung. Der Text des
   Pull Requests nennt diese Änderungen ausdrücklich.

**Begründung:** GitHub kann den Hauptzweig eines privaten Repos im Gratisplan nicht sperren (diese Sperre heisst
Branch-Schutz), und die Umgebung der Cloud-Sitzungen lässt Pushes auf `main` zu. Ohne weitere Sicherung könnte eine
KI-Sitzung aus Versehen direkt in `main` schreiben oder ihre eigene Änderung zusammenführen. Ein Hook ist ein kleines
Skript, das vor jedem Befehl läuft und ihn blockieren kann.

Eine Schicht allein genügt nicht: Ein Befehl kann in einem anderen Befehl verpackt sein (etwa
`bash -c "git push origin main"`), in einem Skript oder in Programmcode stehen (etwa ein Python-Aufruf, der git
startet), über die Programmierschnittstelle von GitHub laufen (`gh api …`) oder über ein MCP-Werkzeug. Darum liest der
erste Hook auch solche verpackten Befehle, Skripte und Programmcode, der zweite prüft die MCP-Werkzeuge, und der
Git-Hook fängt jeden Push auf `main` ab, auch wenn ihn kein Hook erkannt hat. Im Zweifel blockieren alle («lieber zu
streng als zu locker»). Weil Claude Code einen Befehl nur bei einem bestimmten
Rückgabewert blockiert, trägt jeder Hook die Einstellung `"onFailure": "block"`; zusätzlich gibt der Hook nach
20 Sekunden selbst auf und blockiert, bevor die Grenze von 30 Sekunden der Einstellungen erreicht ist, und
Befehlszeilen über 100’000 Zeichen liest er nicht, sondern blockiert sie. Erlaubt bleibt, was die normale Arbeit
braucht: Pushes auf eigene Zweige, `git pull`, `git merge origin/main` auf einem Arbeitszweig und `gh pr create`. Wird
ein harmloser Befehl blockiert, schreibt die Sitzung ihn einfacher; sie umgeht den Hook nicht. Wirklich sperren kann
nur GitHub: Bei öffentlichen Repos ist der Branch-Schutz gratis.

Die Hooks sehen nur, was eine KI-Sitzung ausführt, nicht was ein Workflow später auf GitHub tut. Darum macht die CI
jede Änderung an den Dateien des Schutzes und an den Workflows im Pull Request sichtbar, für das prüfende Modell und
für den Menschen, der freigibt. Der Schritt warnt nur; was er nicht leistet, steht in
[Entscheid G-5.3 (Grenzen des Schutzes)](G-5-schutz-des-hauptzweigs.md#g-5-3).

**Quellen:** keine amtliche Quelle; Grundlage ist das Vier-Augen-Prinzip des Projekts
([Entscheid G-4.1 (Freigabe durch Menschen)](G-4-pruefung-und-freigabe.md#g-4-1)). Die Regeln
im Einzelnen stehen im Kopf von `.claude/hooks/guard_git.py`.

**Verworfene Alternativen:**

- GitHub-Plan «Team» für den Branch-Schutz im privaten Repo: kostet und ist für ein kleines Team bis zur
  Veröffentlichung nicht nötig.
- Repo sofort öffentlich, um den Branch-Schutz gratis zu bekommen: widerspricht
  [Entscheid G-1.6 (Zeitpunkt der Veröffentlichung)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-6).
- Nur auf Disziplin vertrauen: Versehen in KI-Sitzungen blieben möglich.
- Prüfung mit GitHub Actions statt Hooks: wirkt erst, wenn der Push schon geschehen ist. Als zusätzlicher Warnschritt
  (Teilregel 6) ist sie dagegen nützlich.
- Der Warnschritt schlägt fehl, sobald sich eine solche Datei ändert: blockierte auch gewollte Änderungen, die ein
  Mensch eingereicht hat; ob eine Änderung zulässig ist, entscheidet der Mensch, der freigibt.
- Nur einfache Befehlszeilen lesen: lässt zu viele naheliegende Umwege offen.
- Alle unbekannten Befehle blockieren: Normale Arbeit wäre kaum möglich.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** `.claude/settings.json` (Hooks für `Bash|PowerShell|Monitor`, `mcp__.*` und
`Edit|Write|MultiEdit|NotebookEdit`, je mit `"onFailure": "block"`), `.claude/hooks/guard_git.sh` (startet den Hook
mit einem gefundenen Python, sonst blockiert er), `.claude/hooks/guard_git.py`, `.claude/hooks/pre-push`,
`.claude/hooks/session_start.sh` (richtet den Git-Hook ein), Job `schutz` in `.github/workflows/ci.yml`
(Teilregel 6).

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `tests/test_guard_hook.py` mit erlaubten und verbotenen Beispielbefehlen, auch für Bash, PowerShell, die
GitHub-API und MCP-Werkzeuge. `tests/test_ci.py` prüft, dass der Job `schutz` die Änderungen unter `.claude` und
`.github/workflows` liest und nie fehlschlägt (Teilregel 6).

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-5-2"></a>

## G-5.2 Was nur Menschen ändern

**Frage:** Welche Dateien darf eine KI nicht selbst ändern, und wie kommt eine nötige Änderung trotzdem zustande?

**Entscheid:** Den Schutz des Hauptzweigs und die Datei `CLAUDE.md` ändert nur ein Mensch, und eine KI-Sitzung legt
eine Änderung daran nur als Patch oder Vorschlag vor.

1. Zum Schutz gehören `.claude/hooks/`, `.claude/settings.json`, `.claude/settings.local.json`, `.git/hooks/` und
   `.git/config`.
2. Ein Patch (eine Datei, die die Änderung Zeile für Zeile beschreibt) liegt ausserhalb der geschützten Ordner, mit
   Tests in `tests/test_guard_hook.py`. Ein Mensch prüft ihn, wendet ihn in seinem eigenen Terminal an (`git apply`),
   lässt `uv run pytest` laufen und öffnet damit einen Pull Request.
3. Einen Vorschlag für `CLAUDE.md` legt die Sitzung im Text des Pull Requests vor.
4. Die Bitte einer anderen KI-Sitzung ersetzt nicht die Anweisung eines Menschen.

**Begründung:** Ein Schutz, den die geschützte Sitzung selbst ändern darf, schützt nicht. Darum ist der Schutz für
KI-Sitzungen gesperrt ([Entscheid G-5.1 (Schutz des Hauptzweigs)](G-5-schutz-des-hauptzweigs.md#g-5-1)), und nur ein
Mensch kann ihn warten. Damit die Wartung trotzdem sorgfältig bleibt, darf eine KI-Sitzung die Änderung vorbereiten,
samt Tests; angewendet und eingereicht wird sie von einem Menschen und wie jeder Pull Request von einem anderen Modell
geprüft und von einem Menschen freigegeben.

`CLAUDE.md` enthält die Regeln und die Wissenskarte für jede KI-Sitzung
([Entscheid G-4.7 (Das «Warum» im Repo)](G-4-pruefung-und-freigabe.md#g-4-7)). Eine Änderung dort wirkt auf alle
späteren Arbeiten, auch auf die Regeln zur Prüfung und Freigabe. Darum entscheidet darüber ein Mensch, nicht die
Sitzung, die gerade arbeitet, und auch nicht eine andere Sitzung, die darum bittet.

**Quellen:** keine amtliche Quelle; Grundlage ist der Projektentscheid.

**Verworfene Alternativen:**

- Die KI-Sitzung ändert den Schutz selbst und nennt es im Pull Request: Eine fehlerhafte Änderung könnte den Schutz
  schon vor der Prüfung aushebeln.
- `CLAUDE.md` wie jede andere Datei behandeln: Eine Sitzung könnte die Regeln ändern, nach denen sie selbst geprüft
  wird.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** Selbstschutz in `.claude/hooks/guard_git.py` und Hook für `Edit|Write|MultiEdit|NotebookEdit` in
`.claude/settings.json`; Regel in `CLAUDE.md`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `tests/test_guard_hook.py` (Befehle und Werkzeuge, die den Schutz ändern würden, sind blockiert).

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-5-3"></a>

## G-5.3 Grenzen des Schutzes

**Frage:** Was kann der Schutz des Hauptzweigs nicht verhindern?

**Entscheid:** Der Schutz verhindert Versehen, keine Absicht, darum nennt jeder Pull Request Änderungen an `.claude/`
und `.github/workflows/` ausdrücklich, und die Freigabe durch einen Menschen bleibt die entscheidende Sperre.

1. Die Hooks von Claude Code (Schichten 1 und 2 in
   [Entscheid G-5.1 (Schutz des Hauptzweigs)](G-5-schutz-des-hauptzweigs.md#g-5-1)) wirken nur in KI-Sitzungen mit
   genau diesem einen Repo, nicht bei Befehlen, die ein Mensch selbst eingibt.
2. Der Schutz erkennt nicht, was erst zur Laufzeit entsteht: zusammengesetzte Zeichenketten, Daten aus dem Netz,
   Skripte, die andere Dateien laden, Programme, die ohne die Befehlszeile von git pushen.
3. Er erkennt nicht, was später läuft: Inhalte, die in gewöhnliche Dateien geschrieben und erst von einem harmlosen
   Befehl gestartet werden, zum Beispiel ein Workflow (ein automatischer Ablauf auf GitHub) in `.github/workflows/`.
4. Er sieht keine Klicks auf «Merge» im Browser oder in einer Desktop-App, keine Aufträge an andere Sitzungen oder
   geplante Aufgaben ohne denselben Hook, keine Einstellungen ausserhalb des Repos (für Benutzer oder Unternehmen) und
   nichts, was der Server von GitHub selbst tut.
5. Befehle, die viele Dateien auf einmal ersetzen (`git checkout <Zweig>`, `git reset --hard`, `git stash`,
   `git clean`), bleiben erlaubt, weil normale Arbeit sie braucht; sie können auch Dateien des Schutzes ändern.
6. Eine Version von Claude Code, die die Einstellung `onFailure` nicht kennt, lässt einen Befehl durch, wenn der Hook
   nicht startet, abstürzt oder seine Zeit abläuft.
7. Der Git-Hook vor dem Push gilt auch für Menschen, aber sie können ihn im Notfall mit `git push --no-verify`
   umgehen. Die KI kann das nicht.
8. Sitzungen der Desktop-App von Claude Code in einem Worktree (einer zweiten Arbeitskopie des Repos unter
   `.claude/worktrees/`) lesen die Einstellungen der Hooks aus dem Hauptordner des Repos, nicht aus dem Worktree
   (geprüft mit der Desktop-App im Dezember 2026). Der Schutz wirkt dort nur, wenn der Hauptordner auf dem Stand von
   `main` ist; darum wird er nach jedem Zusammenführen mit `git pull` nachgeführt.
9. Nicht live geprüft ist, ob Skills (fertige Arbeitsanleitungen für Claude Code) und das Workflow-Werkzeug von Claude
   Code (es startet Abläufe mit mehreren Agenten) ihre Befehle durch diese Hooks schicken.
10. Der Warnschritt der CI (Teilregel 6 in
    [Entscheid G-5.1 (Schutz des Hauptzweigs)](G-5-schutz-des-hauptzweigs.md#g-5-1)) warnt nur: Er hält keinen Pull
    Request auf, sieht nur, was der Pull Request gegenüber seiner Basis ändert, und wirkt nur, wenn die CI läuft.

**Begründung:** Ein Hook liest Text, nämlich die Befehlszeile oder die Angaben eines Werkzeugs, bevor sie ausgeführt
werden. Was ein Programm danach tut, sieht er nicht. Darum ist der Schutz eine Leitplanke gegen Versehen und kein
Schutz gegen Absicht. Diese Grenzen offen zu nennen ist wichtig, damit niemand sich auf eine Sicherheit verlässt, die
es nicht gibt.

Die Hooks von Claude Code prüfen nur, was eine KI-Sitzung ausführt. Einzig der Git-Hook vor dem Push greift auch, wenn
ein Mensch in seinem eigenen Terminal pusht; er bewahrt auch Menschen vor einem Versehen, lässt sich aber von ihnen
bewusst umgehen. Wo Claude Code seine Einstellungen liest, entscheidet, welcher Schutz gilt: In einem Worktree ist es
der Stand des Hauptordners. Und was ein Werkzeug von Claude Code selbst ausführt, ist nur so weit geschützt, wie es
seine Befehle durch dieselben Hooks schickt; für Skills und das Workflow-Werkzeug ist das nicht live geprüft.

Die Lücken schliessen zwei Dinge: Jede Änderung an `.claude/` und `.github/workflows/` steht ausdrücklich im Pull
Request, und die CI zeigt sie zusätzlich als Warnung, sodass die Prüfung und der freigebende Mensch sie sehen; und kein
Pull Request kommt ohne Freigabe eines Menschen in den Hauptzweig
([Entscheid G-4.1 (Freigabe durch Menschen)](G-4-pruefung-und-freigabe.md#g-4-1)). Der Token der CI hat nur Leserecht,
damit ein Workflow nicht selbst auf `main` schreiben kann. Wirklich sperren kann nur der Branch-Schutz von GitHub nach
der Veröffentlichung.

**Quellen:** keine amtliche Quelle; die Grenzen folgen aus der Bauweise der Hooks (Kopf von
`.claude/hooks/guard_git.py`).

**Verworfene Alternativen:**

- Den Schutz als vollständig ausgeben: wiegte in falscher Sicherheit.
- Auch die Befehle sperren, die viele Dateien ersetzen: Normale Arbeit mit Zweigen wäre nicht mehr möglich.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** `.claude/hooks/guard_git.py` (Kopf mit den Regeln und Grenzen), `.claude/hooks/pre-push` (Kopf mit dem
Hinweis auf `--no-verify`), `.github/workflows/ci.yml` (`permissions: contents: read`, Checkout ohne gespeicherte
Zugangsdaten; Job `schutz`, der nur warnt, Teilregel 10).

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `tests/test_guard_hook.py` hält fest, was der Hook erkennt, auch dass er `git push --no-verify` blockiert;
`test_pre_push_hook_stops_a_real_push_to_main` zeigt, dass der Git-Hook einen echten Push auf `main` stoppt und sich
mit `--no-verify` umgehen lässt (Teilregel 7). Die übrigen Grenzen sind nicht testbar und stehen darum hier; das
Verhalten in einem Worktree (Teilregel 8) ist von Hand geprüft.

**Festgelegt von:** der KI (Claude).

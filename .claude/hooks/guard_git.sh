#!/usr/bin/env bash
# Startet guard_git.py mit dem ersten Python, das wirklich läuft (python3, python, py -3).
# Unter Windows ist «python3» oft nur ein Verweis auf den Microsoft Store und startet nicht.
# Claude Code blockiert nur bei Exit-Code 2. Darum wird jeder andere Fehler (Absturz,
# fehlendes Python) zu 2: Im Zweifel ist der Befehl blockiert (Entscheid 0011).
input="$(cat)"
script="$(dirname "$0")/guard_git.py"
for candidate in "python3" "python" "py -3"; do
  if $candidate -c 'import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)' >/dev/null 2>&1; then
    printf '%s' "$input" | $candidate "$script"
    status=$?
    [ "$status" -eq 0 ] && exit 0
    [ "$status" -ne 2 ] && echo "guard_git: Hook mit Fehler beendet ($status), vorsichtshalber blockiert." >&2
    exit 2
  fi
done
echo "guard_git: kein Python 3.8+ gefunden, Befehl vorsichtshalber blockiert." >&2
exit 2

#!/usr/bin/env bash
# SessionStart-Hook von OpenAHV.
# 1. In jeder Sitzung: den Git-Hook «pre-push» einrichten, der Pushes auf main abbricht
#    (.claude/hooks/pre-push, Entscheid 0011). Ein fremder pre-push-Hook bleibt unangetastet.
# 2. Nur in Claude-Cloud-Sitzungen: die Python-Umgebung einrichten (uv sync). Lokal genügt
#    einmal «uv sync». Siehe docs/entwicklung/cloud-umgebung.md.
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

source_hook=".claude/hooks/pre-push"
if [ -f "$source_hook" ] && hooks_dir="$(git rev-parse --git-path hooks 2>/dev/null)"; then
  target="$hooks_dir/pre-push"
  if [ -f "$target" ] && ! grep -q "OpenAHV-Schutz" "$target"; then
    echo "session_start: fremder pre-push-Hook vorhanden, OpenAHV-Schutz nicht eingerichtet" >&2
  elif ! cmp -s "$source_hook" "$target"; then
    mkdir -p "$hooks_dir" && cp "$source_hook" "$target" && chmod +x "$target" \
      || echo "session_start: pre-push-Hook nicht eingerichtet" >&2
  fi
fi

[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0
if command -v uv >/dev/null 2>&1; then
  uv sync --frozen --quiet || echo "session_start: uv sync fehlgeschlagen" >&2
fi
exit 0

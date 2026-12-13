"""The page «Kernzahlen der Läufe» that the decisions cite is up to date (catalog decision G-4.6).

``scripts/kernzahlen_entscheide.py`` runs the base case, Tief, Hoch and every additional parameter
set and writes ``docs/entscheidungen/kernzahlen.md``. The page must match a new run.
"""

from tests.helpers import load_script


def test_page_matches_a_new_run() -> None:
    script = load_script("kernzahlen_entscheide")
    current = script.PAGE.read_text(encoding="utf-8")
    assert current == script.page(), (
        "Seite veraltet: uv run python scripts/kernzahlen_entscheide.py"
    )

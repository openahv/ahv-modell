"""Names private notes hang on: ``uv run python web/anker.py`` writes ``web/anker-bekannt.txt``.

A note stays where it was written as long as the name of its place exists. The list holds every
name a released version had. If one of them is missing today, ``web/anker-umzug.yaml`` has to say
what became of it, or the notes there would lose their place without anybody noticing
(``tests/test_web_anker.py``).
"""

from __future__ import annotations

import re
import sys
from collections.abc import Mapping
from pathlib import Path

import ahv_model
from ahv_model import paths
from ahv_model.yaml_io import read_yaml

WEB_DIR = Path(__file__).resolve().parent
KNOWN = WEB_DIR / "anker-bekannt.txt"
MOVES = WEB_DIR / "anker-umzug.yaml"
CATALOG = paths.REPO_ROOT / "docs" / "entscheidungen"
UNCERTAIN = WEB_DIR / "texts" / "de" / "unsicher.yaml"
FACTS = WEB_DIR / "fakten"
NO_FACTS = {"alltagswoerter", "quellen"}
"""Files next to the facts that are no fact themselves."""

DECISION = re.compile(r"(?m)^## ([A-Z]-\d+\.\d+) ")
HEADER = "# Orte für Notizen, geschrieben von web/anker.py für Modell {version}\n"


def names_today() -> set[str]:
    """Every place that has a name of its own today. Sections of a page are not among them."""
    decisions = [
        code
        for page in CATALOG.glob("*.md")
        for code in DECISION.findall(page.read_text(encoding="utf-8"))
    ]
    names = {
        "regler": read_yaml(paths.BASE_PARAMETERS_FILE)["parameters"],
        "quelle": read_yaml(paths.SOURCES_FILE)["sources"],
        "annahme": read_yaml(UNCERTAIN)["annahmen"],
        "entscheid": decisions,
        "fakt": [path.stem for path in FACTS.glob("*.yaml") if path.stem not in NO_FACTS],
    }
    return {f"{kind}:{name}" for kind, entries in names.items() for name in entries}


def read_known(path: Path = KNOWN) -> tuple[str, set[str]]:
    """The version of the model the list was written for, and its names."""
    header, *names = path.read_text(encoding="utf-8").splitlines()
    return header.rsplit(" ", 1)[-1], set(names)


def lost(known: set[str], today: set[str], moves: Mapping[str, str | None]) -> list[str]:
    """Names that are gone although no entry says where to."""
    return sorted(known - today - set(moves))


def dead_ends(today: set[str], moves: Mapping[str, str | None]) -> list[str]:
    """Moves that lead to a name which does not exist, or in a circle."""
    wrong = []
    for start, target in moves.items():
        name = target
        seen = {start}
        while name is not None and name in moves and name not in seen:
            seen.add(name)
            name = moves[name]
        if name is not None and (name in moves or name not in today):
            wrong.append(start)
    return sorted(wrong)


def main() -> int:
    """Add the names of today. A name once in the list stays, notes get old."""
    known = read_known()[1] if KNOWN.is_file() else set()
    names = sorted(known | names_today())
    content = HEADER.format(version=ahv_model.__version__) + "".join(f"{name}\n" for name in names)
    KNOWN.write_text(content, encoding="utf-8", newline="\n")
    print(f"{len(names)} Orte -> {KNOWN}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

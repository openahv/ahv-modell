"""Search every text file of the repository for words and patterns from a list.

The list (one regular expression per line, ``#`` starts a comment, case is ignored) lives outside
the repository, so that the words it searches for do not stand in the repository themselves. A
second, optional list names accepted hits as ``Datei :: Muster :: Ausschnitt`` (one per line). The
original files in ``data/raw/`` are skipped: they stay as their publisher made them (Entscheid
Q-1.5).

Usage::

    uv run python scripts/pruefe_spuren.py --muster <liste> [--ausnahmen <liste>]

Exit code 0 without a hit that is not accepted, 1 otherwise (one line per hit).
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
"""Root of the repository."""

SKIPPED = ("data/raw/",)
"""Folders that are not searched."""


def tracked_files() -> list[str]:
    """The files of the repository, relative to its root (``git ls-files`` if possible)."""
    try:
        return subprocess.run(
            ["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True
        ).stdout.splitlines()
    except (OSError, subprocess.CalledProcessError):
        skip = {
            ".venv",
            ".git",
            "_book",
            ".quarto",
            "out",
            "__pycache__",
            ".hypothesis",
            ".pytest_cache",
        }
        return [
            p.relative_to(ROOT).as_posix()
            for p in sorted(ROOT.rglob("*"))
            if p.is_file() and not skip & set(p.relative_to(ROOT).parts)
        ]


def read_list(path: Path) -> list[str]:
    """The lines of a list without comments and empty lines."""
    lines = path.read_text(encoding="utf-8").splitlines()
    return [line.strip() for line in lines if line.strip() and not line.lstrip().startswith("#")]


def hits(patterns: list[str]) -> list[tuple[str, int, str, str]]:
    """Every hit of the patterns in the text files.

    Parameters
    ----------
    patterns : list of str
        Regular expressions, searched without regard to case.

    Returns
    -------
    list of (str, int, str, str)
        File, line, pattern and the line around the hit.
    """
    compiled = [(p, re.compile(p, re.IGNORECASE)) for p in patterns]
    found = []
    for name in tracked_files():
        if name.startswith(SKIPPED):
            continue
        try:
            text = (ROOT / name).read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            continue
        for number, line in enumerate(text.splitlines(), 1):
            for pattern, regex in compiled:
                match = regex.search(line)
                if match:
                    start = max(match.start() - 40, 0)
                    found.append((name, number, pattern, line[start : match.end() + 40].strip()))
    return found


def main() -> int:
    """Search, print the hits that are not accepted and return the exit code."""
    parser = argparse.ArgumentParser(description="Sucht Wörter und Muster aus einer Liste.")
    parser.add_argument("--muster", type=Path, required=True, help="Liste der Muster")
    parser.add_argument("--ausnahmen", type=Path, help="Liste der angenommenen Treffer")
    args = parser.parse_args()
    accepted = []
    if args.ausnahmen:
        accepted = [line.split(" :: ", 2) for line in read_list(args.ausnahmen)]
    open_hits = []
    for name, number, pattern, excerpt in hits(read_list(args.muster)):
        if any(
            name == a[0] and pattern == a[1] and (len(a) < 3 or a[2] in excerpt) for a in accepted
        ):
            continue
        open_hits.append(f"{name}:{number}: «{pattern}»: {excerpt}")
    for line in open_hits:
        print(line)
    print(f"{len(open_hits)} Treffer")
    return 1 if open_hits else 0


if __name__ == "__main__":
    sys.exit(main())

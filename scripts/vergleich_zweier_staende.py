"""Compare this checkout with another state of the model: the same files and the same results.

Two parts: first every file of both checkouts, byte for byte, then every scenario with
``scripts/vergleich_mit_main.py`` (results of ``run`` bit for bit). Files that may differ or
stand on one side only are listed in an optional file, one per line, as ``nur-hier: <Pfad>``,
``nur-dort: <Pfad>`` or ``anders: <Pfad>``; a path ending in ``/`` stands for a whole folder.

Usage::

    uv run python scripts/vergleich_zweier_staende.py <anderer Stand> [--erwartet <liste>]

Exit code 0 if only expected files differ and every run is equal, 1 otherwise.
"""

from __future__ import annotations

import argparse
import hashlib
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
"""Root of this checkout."""


def files_of(root: Path) -> dict[str, str]:
    """Path -> SHA-256 of every file of a checkout (``git ls-files``, else every file).

    Parameters
    ----------
    root : pathlib.Path
        Root of a checkout.

    Returns
    -------
    dict of str to str
        Path relative to the root, with ``/``, and the checksum of the content.
    """
    try:
        names = subprocess.run(
            ["git", "ls-files"], cwd=root, capture_output=True, text=True, check=True
        ).stdout.splitlines()
    except (OSError, subprocess.CalledProcessError):
        skip = {".venv", ".git", "__pycache__", ".pytest_cache", ".ruff_cache", ".hypothesis"}
        names = [
            p.relative_to(root).as_posix()
            for p in sorted(root.rglob("*"))
            if p.is_file() and not skip & set(p.relative_to(root).parts)
        ]
    return {name: hashlib.sha256((root / name).read_bytes()).hexdigest() for name in names}


def expected(path: Path | None) -> dict[str, list[str]]:
    """The expected differences by kind (``nur-hier``, ``nur-dort``, ``anders``)."""
    kinds: dict[str, list[str]] = {"nur-hier": [], "nur-dort": [], "anders": []}
    if path is None:
        return kinds
    for line in path.read_text(encoding="utf-8").splitlines():
        kind, _, name = line.partition(":")
        if kind.strip() in kinds and name.strip():
            kinds[kind.strip()].append(name.strip())
    return kinds


def listed(name: str, patterns: list[str]) -> bool:
    """True if a path is listed, itself or through its folder."""
    return any(name == p or (p.endswith("/") and name.startswith(p)) for p in patterns)


def main() -> int:
    """Compare the files, then the results, and print what differs."""
    parser = argparse.ArgumentParser(description="Vergleicht zwei Stände des Modells.")
    parser.add_argument("other", type=Path, help="Wurzel des anderen Stands")
    parser.add_argument("--erwartet", type=Path, help="Liste der erwarteten Unterschiede")
    args = parser.parse_args()
    here, there = files_of(ROOT), files_of(args.other.resolve())
    allowed = expected(args.erwartet)
    differences = {
        "nur-hier": sorted(set(here) - set(there)),
        "nur-dort": sorted(set(there) - set(here)),
        "anders": sorted(n for n in set(here) & set(there) if here[n] != there[n]),
    }
    unexpected = 0
    for kind, names in differences.items():
        for name in names:
            mark = "erwartet" if listed(name, allowed[kind]) else "UNERWARTET"
            unexpected += mark == "UNERWARTET"
            print(f"{kind}: {name} ({mark})")
    same = len(set(here) & set(there)) - len(differences["anders"])
    print(f"Dateien: {same} gleich, {unexpected} unerwartete Unterschiede", flush=True)
    runs = subprocess.run(
        [sys.executable, str(ROOT / "scripts" / "vergleich_mit_main.py"), str(args.other)],
        cwd=ROOT,
        check=False,
    )
    return 1 if unexpected or runs.returncode else 0


if __name__ == "__main__":
    sys.exit(main())

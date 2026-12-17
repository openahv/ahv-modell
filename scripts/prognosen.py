"""Archive the forecast of this version and write the accuracy table (decision V-1.6).

Without argument the script writes ``validation/prognosen/v<Haupt>.<Neben>.csv`` (the base case of
this checkout, years after the base year) and ``validation/prognosen/treffsicherheit.csv`` (every
archived forecast against the observed values of ``validation/reference/``). With ``--check`` it
writes nothing and reports whether the files are as a run would write them (exit code 0 = up to
date, 1 = deviation).

Usage: ``uv run python scripts/prognosen.py [--check]``
"""

from __future__ import annotations

import sys

import pandas as pd

from ahv_model.forecast_archive import (
    ACCURACY_FILE,
    ARCHIVE_DIR,
    accuracy_table,
    archive_path,
    build_archive,
    check_archive,
    current_version,
)


def _csv(table: pd.DataFrame) -> str:
    """The table as CSV text with LF line ends and up to 15 significant digits."""
    return table.to_csv(index=False, lineterminator="\n", float_format="%.15g")


def main(argv: list[str]) -> int:
    """Write or check the archive file of this version and the accuracy table."""
    version = current_version()
    if argv == ["--check"]:
        problems = check_archive(version)
        if ACCURACY_FILE.is_file():
            if ACCURACY_FILE.read_text(encoding="utf-8") != _csv(accuracy_table()):
                problems.append(f"{ACCURACY_FILE.name} ist veraltet")
        else:
            problems.append(f"{ACCURACY_FILE.name} fehlt")
        print("\n".join(problems) if problems else "Prognosen aktuell.")
        return 1 if problems else 0
    ARCHIVE_DIR.mkdir(parents=True, exist_ok=True)
    path = archive_path(version)
    path.write_text(_csv(build_archive(version)), encoding="utf-8", newline="")
    ACCURACY_FILE.write_text(_csv(accuracy_table()), encoding="utf-8", newline="")
    print(f"{path.name} und {ACCURACY_FILE.name} geschrieben.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

"""Write the bandwidth of earlier forecasts (decision V-5.1).

Runs the test against the past (test b, about half a minute), takes the largest earlier error per
quantity and horizon and writes ``validation/prognosen/bandbreite.csv``. With ``--check`` it
writes nothing and reports whether the file is as a run would write it (exit code 0 = up to
date, 1 = deviation).

Usage: ``uv run python scripts/bandbreite.py [--check]``
"""

from __future__ import annotations

import sys

from ahv_model.bandwidth import BAND_FILE, bandwidth_table, to_csv
from ahv_model.hindcast import errors_of_test_b, load_plan


def main(argv: list[str]) -> int:
    """Write or check the band file."""
    text = to_csv(bandwidth_table(errors_of_test_b(load_plan())))
    if argv == ["--check"]:
        if not BAND_FILE.is_file():
            print(f"{BAND_FILE.name} fehlt")
            return 1
        if BAND_FILE.read_text(encoding="utf-8") != text:
            print(f"{BAND_FILE.name} ist veraltet")
            return 1
        print("Bandbreite aktuell.")
        return 0
    BAND_FILE.write_text(text, encoding="utf-8", newline="")
    print(f"{BAND_FILE.name} geschrieben.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

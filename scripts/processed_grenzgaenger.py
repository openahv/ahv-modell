"""Write the observed cross-border commuters and employed persons from the employment statistics.

Two files in ``data/processed/benefits/``, each line one cell of the original file, unchanged, with
its source and location (decision Q-2.8). Module C needs the share of cross-border
commuters in the employed persons of the years before the base year, to link the pensions abroad
with the commuters (decision C-6.4).

``cross_border_commuters_observed.csv``
    Cross-border commuters («Grenzgänger», «Grenzgängerinnen»), mean of the year, in thousands,
    men and women, 1991 to 2025 (before the second quarter of 1995 from the central register of
    foreigners, footnote 2 of the sheet).
``employed_persons_observed.csv``
    Employed persons (domestic concept, «Erwerbstätige, Männer» and «Erwerbstätige, Frauen»),
    mean of the year, in thousands, same years.

Source: ``bfs_ets_erwerbstaetige_aufenthaltsstatus``, sheet «Jahreswerte»; the rows are found by
their label, the years by row 3. The series have no age; the column ``age`` holds 0 for «all ages».

Checks (a ``LayoutError`` instead of wrong numbers): every number is finite and positive, and the
commuters of men and women add up to the row «Grenzgänger/innen» of the total to 1e-6.

Usage::

    uv run python scripts/processed_grenzgaenger.py          # write the two files
    uv run python scripts/processed_grenzgaenger.py --check  # only compare
"""

import math
import sys
from collections.abc import Callable
from pathlib import Path

import pandas as pd
from openpyxl.worksheet.worksheet import Worksheet

from ahv_model.excel import get_sheet, open_workbook
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

TARGET_DIR = Path("data/processed/benefits")
EXTRA_COLUMNS = ("sex", "age")
SOURCE_ID = "bfs_ets_erwerbstaetige_aufenthaltsstatus"
SHEET = "Jahreswerte"
YEARS = range(1991, 2026)
YEAR_ROW = 3
LABEL_COLUMN = 1
UNIT = "tausend Personen"

ROWS = {  # file -> sex -> (label of the row in column A, label of the line)
    "cross_border_commuters_observed": {
        "men": ("Grenzgänger 2", "Grenzgänger, Jahresmittel"),
        "women": ("Grenzgängerinnen 2", "Grenzgängerinnen, Jahresmittel"),
    },
    "employed_persons_observed": {
        "men": ("Erwerbstätige, Männer", "Erwerbstätige Männer (Inlandkonzept), Jahresmittel"),
        "women": ("Erwerbstätige, Frauen", "Erwerbstätige Frauen (Inlandkonzept), Jahresmittel"),
    },
}
TOTAL_COMMUTERS = "Grenzgänger/innen 2"


def row_of(table: Worksheet, label: str) -> int:
    """The only row whose first cell is ``label`` (spaces at the ends ignored)."""
    found = [
        r
        for r in range(1, table.max_row + 1)
        if str(table.cell(r, LABEL_COLUMN).value or "").strip() == label
    ]
    if len(found) != 1:
        raise LayoutError(f"Blatt «{SHEET}»: Zeile «{label}» {len(found)}-mal statt einmal")
    return found[0]


def columns_of_years(table: Worksheet) -> dict[int, int]:
    """Column of each year in row 3."""
    found = {
        int(value): c
        for c in range(1, table.max_column + 1)
        if isinstance(value := table.cell(YEAR_ROW, c).value, int)
    }
    missing = [year for year in YEARS if year not in found]
    if missing:
        raise LayoutError(f"Blatt «{SHEET}»: Jahre {missing} fehlen in Zeile {YEAR_ROW}")
    return found


def value_at(table: Worksheet, row: int, column: int) -> float:
    """The positive number in a cell; a layout error otherwise."""
    value = table.cell(row, column).value
    if not isinstance(value, int | float) or not math.isfinite(value) or value <= 0:
        raise LayoutError(f"Blatt «{SHEET}», Zeile {row}, Spalte {column}: {value!r}")
    return float(value)


def build(name: str, registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """One file as a table: one line per sex and year, with source and cell."""
    path = raw_file(registry, SOURCE_ID, repo_root)
    table = get_sheet(open_workbook(path), SHEET, path)
    years = columns_of_years(table)
    rows = []
    for sex, (label, line) in ROWS[name].items():
        row = row_of(table, label)
        for year in YEARS:
            column = years[year]
            cell = f"{table.cell(row, column).column_letter}{row}"
            rows.append(
                {
                    "quantity": name,
                    "label": line,
                    "sex": sex,
                    "age": 0,
                    "scenario": "actual",
                    "year": year,
                    "value": value_at(table, row, column),
                    "unit": UNIT,
                    "source_id": SOURCE_ID,
                    "at": f"Blatt «{SHEET}», Zelle {cell} (Zeile «{label}», Jahr {year})",
                }
            )
    frame = pd.DataFrame(rows)
    if name == "cross_border_commuters_observed":
        total_row = row_of(table, TOTAL_COMMUTERS)
        for year in YEARS:
            total = value_at(table, total_row, years[year])
            parts = frame.loc[frame["year"] == year, "value"].sum()
            if abs(parts - total) > 1e-6:
                raise LayoutError(f"Grenzgänger {year}: Männer + Frauen {parts} ≠ Total {total}")
    return frame


Build = Callable[[SourceRegistry, Path], pd.DataFrame]


def builder(name: str) -> Build:
    """The builder of one file for the common writing and checking code."""

    def build_one(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
        return build(name, registry, repo_root)

    return build_one


def main() -> int:
    """Write or check both files; exit code 1 if one of them fails."""
    description = (
        "Grenzgänger und Erwerbstätige 1991–2025 aus der Erwerbstätigenstatistik schreiben"
    )
    codes = [
        run_reference_script(builder(name), TARGET_DIR / f"{name}.csv", EXTRA_COLUMNS, description)
        for name in ROWS
    ]
    return max(codes)


if __name__ == "__main__":
    sys.exit(main())

"""Write the measured past of the assumptions with support points, 1981–2025, as reference values.

The website shows each development with support points next to its past: the life expectancy at
birth of men and women, the total fertility rate and the immigrations and emigrations of the
permanent resident population (decision Q-2.14). Reads three original files of the BFS, as
registered in ``data/sources.yaml`` (decision Q-1.5), and writes
``validation/reference/bfs_annahmen_1981_2025.csv``. Every line names its source and its cell
(column ``at``, decision Q-1.7).

* ``bfs_lebenserwartung``: columns B (men) and C (women) «Bei der Geburt»; up to 2014 only every
  few years, then every year.
* ``bfs_geburten_geburtenziffer``: row 25 «Zusammengefasste Geburtenziffer» of the sheets
  «2020-2025», «2002-2020», «1990-2001» and «1960-1989»; a year on two sheets is taken from the
  newer one.
* ``bfs_wanderung_staatsangehoerigkeit``: columns B (immigration, total) and E (emigration, total).

Checks (``LayoutError`` if one fails): titles and headers, the years, every cell a number.

Usage::

    uv run python scripts/reference_bfs_annahmen.py          # write the CSV file
    uv run python scripts/reference_bfs_annahmen.py --check  # only compare
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

import pandas as pd
from openpyxl.utils import get_column_letter

from ahv_model import excel
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

TARGET = Path("validation/reference/bfs_annahmen_1981_2025.csv")
FIRST_YEAR, LAST_YEAR = 1981, 2025

LIFE = "bfs_lebenserwartung"
BIRTHS = "bfs_geburten_geburtenziffer"
MIGRATION = "bfs_wanderung_staatsangehoerigkeit"

BIRTH_SHEETS = ("2020-2025", "2002-2020", "1990-2001", "1960-1989")
"""Sheets of the births, newest first."""

FERTILITY_ROW = 25
"""Row of the total fertility rate on every sheet of the births."""


def _line(quantity: str, label: str, unit: str, year: int, value: float, source: str, at: str):
    """One line of the reference table."""
    return {
        "quantity": quantity,
        "label": label,
        "scenario": "actual",
        "year": year,
        "value": value,
        "unit": unit,
        "source_id": source,
        "at": at,
    }


def _year(value: Any) -> int | None:
    """A year of a header, also with a footnote mark («2010 1»); ``None`` for anything else."""
    text = str(value).strip().split(" ")[0] if value is not None else ""
    return int(text) if text.isdigit() else None


def life_expectancy(registry: SourceRegistry, repo_root: Path) -> list[dict[str, Any]]:
    """Life expectancy at birth of men and women, in years (columns B and C)."""
    path = raw_file(registry, LIFE, repo_root)
    sheet = excel.open_workbook(path).worksheets[0]
    where = f"{path.name}, Blatt «{sheet.title}»"
    if excel.normalise_text(excel.cell_value(sheet, "B", 3)) != "Bei der Geburt":
        raise LayoutError(f"{where}: B3 ist nicht «Bei der Geburt»")
    lines = []
    for row in range(5, sheet.max_row + 1):
        year = _year(excel.cell_value(sheet, "A", row))
        if year is None or not FIRST_YEAR <= year <= LAST_YEAR:
            continue
        for column, sex, label in (("B", "men", "Männer"), ("C", "women", "Frauen")):
            lines.append(
                _line(
                    f"life_expectancy_at_birth_{sex}",
                    f"Lebenserwartung der {label} bei Geburt",
                    "Jahre",
                    year,
                    excel.read_number(sheet, column, row, where),
                    LIFE,
                    f"Zelle {column}{row} (Jahr {year}, «Bei der Geburt», {label})",
                )
            )
    return lines


def fertility(registry: SourceRegistry, repo_root: Path) -> list[dict[str, Any]]:
    """Total fertility rate, in children per woman (row 25 of each sheet)."""
    path = raw_file(registry, BIRTHS, repo_root)
    workbook = excel.open_workbook(path)
    lines: dict[int, dict[str, Any]] = {}
    for name in BIRTH_SHEETS:
        sheet = excel.get_sheet(workbook, name, path)
        where = f"{path.name}, Blatt «{name}»"
        label = excel.normalise_text(excel.cell_value(sheet, "A", FERTILITY_ROW))
        if label != "Zusammengefasste Geburtenziffer":
            raise LayoutError(f"{where}: A{FERTILITY_ROW} ist nicht die Geburtenziffer")
        for number in range(2, sheet.max_column + 1):
            column = get_column_letter(number)
            year = _year(excel.cell_value(sheet, column, 2))
            if year is None or not FIRST_YEAR <= year <= LAST_YEAR or year in lines:
                continue
            lines[year] = _line(
                "total_fertility_rate",
                "Zusammengefasste Geburtenziffer",
                "Kinder je Frau",
                year,
                excel.read_number(sheet, column, FERTILITY_ROW, where),
                BIRTHS,
                f"Blatt «{name}», Zelle {column}{FERTILITY_ROW} (Jahr {year})",
            )
    return [lines[year] for year in sorted(lines)]


def migration(registry: SourceRegistry, repo_root: Path) -> list[dict[str, Any]]:
    """Immigrations and emigrations of the permanent resident population, persons per year."""
    path = raw_file(registry, MIGRATION, repo_root)
    sheet = excel.open_workbook(path).worksheets[0]
    where = f"{path.name}, Blatt «{sheet.title}»"
    heads = {"B": "Einwanderung", "E": "Auswanderung"}
    for column, head in heads.items():
        if excel.normalise_text(excel.cell_value(sheet, column, 2)) != head:
            raise LayoutError(f"{where}: {column}2 ist nicht «{head}»")
    lines = []
    for row in range(4, sheet.max_row + 1):
        year = _year(excel.cell_value(sheet, "A", row))
        if year is None or not FIRST_YEAR <= year <= LAST_YEAR:
            continue
        for column, quantity, label in (
            ("B", "immigration", "Einwanderungen"),
            ("E", "emigration", "Auswanderungen"),
        ):
            lines.append(
                _line(
                    quantity,
                    label,
                    "Personen pro Jahr",
                    year,
                    excel.read_number(sheet, column, row, where),
                    MIGRATION,
                    f"Zelle {column}{row} (Jahr {year}, {heads[column]}, Total)",
                )
            )
    return lines


def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Read the measured past of the five series.

    Parameters
    ----------
    registry : SourceRegistry
        The register of the sources (``data/sources.yaml``); it gives the path of each original
        file (decision Q-1.5).
    repo_root : Path
        The root of the repository.

    Returns
    -------
    pandas.DataFrame
        One row per series and year with the columns ``quantity``, ``label``, ``scenario``
        (``actual``), ``year``, ``value``, ``unit``, ``source_id`` and ``at`` (cell, decision
        Q-1.7).

    Raises
    ------
    LayoutError
        If a title, a header, a year or a number is not as expected.
    ReferenceValueError
        If a source or its original file is missing.
    """
    lines = (
        life_expectancy(registry, repo_root)
        + fertility(registry, repo_root)
        + migration(registry, repo_root)
    )
    return pd.DataFrame(lines)


if __name__ == "__main__":
    description = "Gemessene Vergangenheit der Annahmen mit Stützpunkten 1981–2025 schreiben"
    sys.exit(run_reference_script(build, TARGET, (), description))

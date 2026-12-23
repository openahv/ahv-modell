"""Write the births by age of the father and by age of the mother for the children's pensions.

Two files in ``data/processed/benefits/`` (decision C-2.10). Every line is one cell of a table of
the BFS, unchanged, with its source and location (decision Q-2.8).

``births_by_age_of_father.csv``
    Live births by single age of the father, 15 to 59 years and «60 und mehr» (written as 60).
    1991 to 2006 only births within marriage (``bfs_eheliche_geburten_alter_vater``), from 2007 on
    all births (``bfs_geburten_alter_vater``); the model scales the years before.
``births_by_age_of_mother.csv``
    Live births by class of age of the mother (``bfs_geburten_geburtenziffer``), 1991 to 2025. The
    column ``age`` holds the class: its lower bound divided by five (3 = under 20 years, 8 = 40 to
    44, 9 = 45 and more).

Usage::

    uv run python scripts/processed_kinderrenten.py          # write both files
    uv run python scripts/processed_kinderrenten.py --check  # only compare
"""

import re
import sys
from pathlib import Path

import openpyxl
import pandas as pd

from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

TARGET_DIR = Path("data/processed/benefits")
EXTRA_COLUMNS = ("sex", "age")
FIRST_YEAR, FIRST_YEAR_ALL, LAST_YEAR = 1991, 2007, 2025
FIRST_AGE, OLDEST_AGE = 15, 60
ALL_BIRTHS = "bfs_geburten_alter_vater"
MARRIED_BIRTHS = "bfs_eheliche_geburten_alter_vater"
MOTHERS = "bfs_geburten_geburtenziffer"
CLASSES = {
    3: "Unter 20 Jahre",
    4: "20–24 Jahre",
    5: "25–29 Jahre",
    6: "30–34 Jahre",
    7: "35–39 Jahre",
    8: "40–44 Jahre",
    9: "45 Jahre und mehr",
}

Row = dict[str, object]


def rows_of(path: Path, sheet: str | None = None) -> list[tuple[object, ...]]:
    """All rows of a sheet (the first one without a name)."""
    book = openpyxl.load_workbook(path, data_only=True)
    chosen = book[sheet] if sheet else book.worksheets[0]
    return list(chosen.iter_rows(values_only=True))


def year_columns(header: tuple[object, ...]) -> dict[int, int]:
    """Year -> position of its column; footnote marks behind a year are ignored."""
    found = {}
    for position, cell in enumerate(header):
        match = re.match(r"^(\d{4})( \d)?$", str(cell).strip())
        if position and match:
            found[int(match.group(1))] = position
    return found


def number(cell: object, where: str) -> int:
    """A whole, not negative number of births."""
    if not isinstance(cell, int | float) or cell < 0 or cell != int(cell):
        raise LayoutError(f"{where}: «{cell}» ist keine Zahl von Geburten")
    return int(cell)


def births_of_fathers(path: Path, source_id: str, years: range) -> list[Row]:
    """The cells of one table of the fathers."""
    rows = rows_of(path)
    header = next(row for row in rows if str(row[0]).strip() == "Alter")
    columns = year_columns(header)
    labels = {str(age): age for age in range(FIRST_AGE, OLDEST_AGE)} | {"≥60": OLDEST_AGE}
    result: list[Row] = []
    for row in rows:
        age = labels.get(str(row[0]).strip())
        if age is None:
            continue
        for year in years:
            at = f"Zeile «{str(row[0]).strip()}», Spalte «{year}»"
            result.append(line("births_by_age_of_father", "men", age, year, source_id, at))
            result[-1]["value"] = number(row[columns[year]], f"{path.name}, {at}")
            result[-1]["label"] = f"Lebendgeburten, Vater {str(row[0]).strip()} Jahre"
    if len(result) != len(labels) * len(years):
        raise LayoutError(f"{path.name}: {len(result)} Werte statt {len(labels) * len(years)}")
    return result


def births_of_mothers(path: Path) -> list[Row]:
    """The cells of the table of the mothers, from its sheets for 1990 to 2025."""
    result: list[Row] = []
    sheets = {"1990-2001": range(1991, 2002), "2002-2020": range(2002, 2020)}
    sheets["2020-2025"] = range(2020, 2026)
    for sheet, years in sheets.items():
        rows = rows_of(path, sheet)
        columns = year_columns(rows[1])
        by_label = {str(row[0]).strip(): row for row in rows}
        for age, label in CLASSES.items():
            for year in years:
                at = f"Blatt «{sheet}», Zeile «{label}», Spalte «{year}»"
                result.append(line("births_by_age_of_mother", "women", age, year, MOTHERS, at))
                result[-1]["value"] = number(by_label[label][columns[year]], at)
                result[-1]["label"] = f"Lebendgeburten, Mutter {label}"
    return result


def line(quantity: str, sex: str, age: int, year: int, source_id: str, at: str) -> Row:
    """One line of a processed table without label and value."""
    return {
        "quantity": quantity,
        "label": "",
        "sex": sex,
        "age": age,
        "scenario": "actual",
        "year": year,
        "value": 0,
        "unit": "Geburten",
        "source_id": source_id,
        "at": at,
    }


def in_order(rows: list[Row]) -> pd.DataFrame:
    """The lines by age and year."""
    return pd.DataFrame(rows).sort_values(["age", "year"], ignore_index=True)


def build_fathers(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """The table of the fathers from its two sources."""
    married = raw_file(registry, MARRIED_BIRTHS, repo_root)
    every = raw_file(registry, ALL_BIRTHS, repo_root)
    before, since = range(FIRST_YEAR, FIRST_YEAR_ALL), range(FIRST_YEAR_ALL, LAST_YEAR + 1)
    rows = births_of_fathers(married, MARRIED_BIRTHS, before)
    return in_order(rows + births_of_fathers(every, ALL_BIRTHS, since))


def build_mothers(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """The table of the mothers."""
    return in_order(births_of_mothers(raw_file(registry, MOTHERS, repo_root)))


def main() -> int:
    """Write or check both files; exit code 1 if one of them fails."""
    description = "Geburten nach Alter der Eltern aus den Tabellen des BFS schreiben"
    tables = {"births_by_age_of_father": build_fathers, "births_by_age_of_mother": build_mothers}
    return max(
        run_reference_script(build, TARGET_DIR / f"{name}.csv", EXTRA_COLUMNS, description)
        for name, build in tables.items()
    )


if __name__ == "__main__":
    sys.exit(main())

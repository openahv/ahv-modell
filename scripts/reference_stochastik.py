"""Write the measured series from which the stochastic projection is estimated (decision L-4.2).

The Monte Carlo simulation (:mod:`ahv_model.stochastic`) draws deviations from the path of a
scenario. How large, how persistent and how correlated they are, it estimates from these measured
series. Reads five original files, as registered in ``data/sources.yaml`` (decision Q-1.5), and
writes ``validation/reference/stochastik_messreihen.csv``. Every line names its source and its cell
(column ``at``, decision Q-1.7).

* ``bfs_geburten_geburtenziffer``: row 25 «Zusammengefasste Geburtenziffer» of the sheets
  «2020-2025», «2002-2020», «1990-2001» and «1960-1989»: 1960, 1970 and every year 1980–2025; a
  year on two sheets is taken from the newer one.
* ``bfs_periodensterbetafeln_2023``: life expectancy at birth (``Lebenserwartung (ex)``, age
  «0 Jahre») of men and women, 1950–2022. From 2023 on the cube holds projections, not
  measurements.
* ``bfs_wanderung_staatsangehoerigkeit``: columns B (immigration, total) and E (emigration,
  total), 1981–2025.
* ``bfs_lohnindex_t39``: change against the previous year of the nominal wages (column E), of the
  consumer prices (column H) and of the real wages (column L), all in percent, 1994–2025. Up to
  1993 the BFS measured wages and prices in October, from 1994 on as annual means (footnotes 1
  and 2 of the table); the years before are not measured alike and stay out.
* ``bfs_ahv_finanzen``: investment result, pay-as-you-go result and capital of the AHV in million
  francs at current prices, 1948–2025; expenditure, contributions and other revenue, with which
  the earlier versions of the BSV are compared.

Checks (``LayoutError`` if one fails): titles and headers, the years, every cell a number.

Usage::

    uv run python scripts/reference_stochastik.py          # write the CSV file
    uv run python scripts/reference_stochastik.py --check  # only compare
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

import pandas as pd
from openpyxl.utils import get_column_letter

from ahv_model import excel
from ahv_model.px import read_px
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

TARGET = Path("validation/reference/stochastik_messreihen.csv")

BIRTHS = "bfs_geburten_geburtenziffer"
BIRTH_SHEETS = ("2020-2025", "2002-2020", "1990-2001", "1960-1989")
"""Sheets of the births, newest first."""
FERTILITY_ROW = 25

LIFE_TABLES = "bfs_periodensterbetafeln_2023"
LIFE_FIRST, LIFE_LAST = 1950, 2022
"""Years of the period life tables 2023 that are kept: measured (from 2023 on projections) and
after the Second World War."""

MIGRATION = "bfs_wanderung_staatsangehoerigkeit"
MIGRATION_FIRST, MIGRATION_LAST = 1981, 2025

WAGES = "bfs_lohnindex_t39"
WAGE_SHEETS = ("2010-2025", "1976-2009")
WAGE_FIRST = 1994
"""First year measured as today: annual means of wages (SSUV) and prices (footnotes of T 39)."""
WAGE_COLUMNS = {
    "E": ("nominal_wage_growth", "Veränderung der Nominallöhne"),
    "H": ("inflation", "Veränderung der Konsumentenpreise"),
    "L": ("real_wage_growth", "Veränderung der Reallöhne"),
}
"""Column of table T 39 -> quantity and label (all: total, change against the previous year)."""

FINANCES = "bfs_ahv_finanzen"
FINANCE_SHEETS = ("2020-2025", "2010-2019", "2000-2009", "1990-1999", "1980-1989", "1948-1979")
FINANCE_ROWS = {
    "Anlageergebnis": ("investment_result", "Anlageergebnis der AHV"),
    "Umlageergebnis (Saldo ohne Anlageergebnis)": (
        "pay_as_you_go_result",
        "Umlageergebnis der AHV",
    ),
    "Kapital": ("capital", "Kapital der AHV"),
    "Total Ausgaben": ("expenditure", "Total Ausgaben der AHV"),
    "Beiträge Versicherte und Arbeitgebende": ("contributions", "Beiträge an die AHV"),
    "Übrige Einnahmen": ("other_revenue", "Übrige Einnahmen der AHV (Regress und andere)"),
}
"""Label in column A of the finances -> quantity and label."""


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


def fertility(registry: SourceRegistry, repo_root: Path) -> list[dict[str, Any]]:
    """Total fertility rate 1960, 1970 and 1980–2025, children per woman (row 25 of each sheet)."""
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
            if year is None or year in lines:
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
    if sorted(lines) != [1960, 1970, *range(1980, 2026)]:
        raise LayoutError(f"{path.name}: Geburtenziffer nicht für 1960, 1970 und 1980–2025")
    return [lines[year] for year in sorted(lines)]


def life_expectancy(registry: SourceRegistry, repo_root: Path) -> list[dict[str, Any]]:
    """Life expectancy at birth of men and women 1950–2022, in years (period life tables 2023)."""
    cube = read_px(raw_file(registry, LIFE_TABLES, repo_root))
    lines = []
    for sex, cube_sex, label in (("men", "Mann", "Männer"), ("women", "Frau", "Frauen")):
        for year in range(LIFE_FIRST, LIFE_LAST + 1):
            fixed = {
                "Jahr": str(year),
                "Geschlecht": cube_sex,
                "Alter": "0 Jahre",
                "Beobachtungseinheit": "Lebenserwartung (ex)",
            }
            lines.append(
                _line(
                    f"life_expectancy_at_birth_{sex}",
                    f"Lebenserwartung der {label} bei Geburt",
                    "Jahre",
                    year,
                    float(cube.select(fixed)),
                    LIFE_TABLES,
                    f"Würfel px-x-0102020300_102: Jahr «{year}», Geschlecht «{cube_sex}», "
                    "Alter «0 Jahre», Beobachtungseinheit «Lebenserwartung (ex)»",
                )
            )
    return lines


def migration(registry: SourceRegistry, repo_root: Path) -> list[dict[str, Any]]:
    """Immigrations and emigrations of the permanent resident population 1981–2025, persons."""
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
        if year is None or not MIGRATION_FIRST <= year <= MIGRATION_LAST:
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


def wages_and_prices(registry: SourceRegistry, repo_root: Path) -> list[dict[str, Any]]:
    """Changes of nominal wages, consumer prices and real wages 1994–2025, in percent (T 39)."""
    path = raw_file(registry, WAGES, repo_root)
    workbook = excel.open_workbook(path)
    lines: dict[tuple[str, int], dict[str, Any]] = {}
    for name in WAGE_SHEETS:
        sheet = excel.get_sheet(workbook, name, path)
        where = f"{path.name}, Blatt «{name}»"
        if excel.normalise_text(excel.cell_value(sheet, "A", 11)) != "Jahr":
            raise LayoutError(f"{where}: A11 ist nicht «Jahr»")
        for row in range(12, sheet.max_row + 1):
            year = _year(excel.cell_value(sheet, "A", row))
            if year is None or year < WAGE_FIRST:
                continue
            for column, (quantity, label) in WAGE_COLUMNS.items():
                if (quantity, year) in lines:
                    continue
                lines[(quantity, year)] = _line(
                    quantity,
                    label,
                    "Prozent gegenüber dem Vorjahr",
                    year,
                    excel.read_number(sheet, column, row, where),
                    WAGES,
                    f"Blatt «{name}», Zelle {column}{row} (Jahr {year}, Total)",
                )
    years = sorted({year for _, year in lines})
    if years != list(range(WAGE_FIRST, 2026)):
        raise LayoutError(f"{path.name}: Veränderungen nicht für jedes Jahr {WAGE_FIRST}–2025")
    return [lines[key] for key in sorted(lines)]


def finances(registry: SourceRegistry, repo_root: Path) -> list[dict[str, Any]]:
    """Investment result, pay-as-you-go result and capital of the AHV 1948–2025, million francs."""
    path = raw_file(registry, FINANCES, repo_root)
    workbook = excel.open_workbook(path)
    lines = []
    for name in FINANCE_SHEETS:
        sheet = excel.get_sheet(workbook, name, path)
        where = f"{path.name}, Blatt «{name}»"
        rows = {}
        for row in range(1, sheet.max_row + 1):
            label = excel.normalise_text(excel.cell_value(sheet, "A", row))
            if label in FINANCE_ROWS and label not in rows:
                rows[label] = row
        missing = sorted(set(FINANCE_ROWS) - set(rows))
        if missing:
            raise LayoutError(f"{where}: Zeilen fehlen: {missing}")
        for number in range(2, sheet.max_column + 1):
            column = get_column_letter(number)
            year = _year(excel.cell_value(sheet, column, 5))
            if year is None:
                continue
            for label, (quantity, text) in FINANCE_ROWS.items():
                row = rows[label]
                if excel.cell_value(sheet, column, row) == "–":  # the table says: nothing
                    continue
                lines.append(
                    _line(
                        quantity,
                        text,
                        "Millionen Franken, laufende Preise",
                        year,
                        excel.read_number(sheet, column, row, where),
                        FINANCES,
                        f"Blatt «{name}», Zelle {column}{row} (Jahr {year}, «{label}»)",
                    )
                )
    years = sorted({line["year"] for line in lines})
    if years != list(range(1948, 2026)):
        raise LayoutError(f"{path.name}: Finanzen nicht für jedes Jahr 1948–2025")
    return sorted(lines, key=lambda line: (line["quantity"], line["year"]))


def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Read the measured series of the stochastic projection.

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
        fertility(registry, repo_root)
        + life_expectancy(registry, repo_root)
        + migration(registry, repo_root)
        + wages_and_prices(registry, repo_root)
        + finances(registry, repo_root)
    )
    return pd.DataFrame(lines)


if __name__ == "__main__":
    description = "Messreihen der stochastischen Projektion schreiben (Entscheid L-4.2)"
    sys.exit(run_reference_script(build, TARGET, (), description))

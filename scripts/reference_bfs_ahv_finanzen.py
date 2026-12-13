"""Write the operating account of the AHV 2015 to 2025 of the BFS as reference values.

Reads ``je-d-13.04.01.01.xlsx`` (table T 13.04.01.01 «Finanzen der AHV», source
``bfs_ahv_finanzen``, original file in ``data/raw/``, decision Q-1.5) and writes
``validation/reference/ahv_betriebsrechnung_2015_2025.csv``: 11 quantities for the years 2015 to
2025, observed (``actual``), million francs at current prices. Every line names its source and
the cell it comes from (column ``at``, decisions Q-1.7 and Q-3.1). Ten quantities are one cell
each. One is calculated, the revenue without the investment result::

    revenue_excl_capital_income = Total Einnahmen (row 8) - Kapitalertrag (row 13)

If the BFS changes the file, a ``LayoutError`` stops the script before it writes wrong numbers:

* cell A2 of both sheets names the price basis «Laufende Preise, in Millionen Franken»;
* row 5 holds the expected year above every column that is read;
* column A holds the expected text in every row that is read;
* every cell that is read is a number, and 121 values result;
* four identities hold in every year, to 1e-6 million francs (rows as in the table)::

    Kapitalertrag (13) = Anlageergebnis (22)
    Rechnungssaldo (21) = Umlageergebnis (25) + Anlageergebnis (22)
    Umlageergebnis (25) = Total Einnahmen (8) - Kapitalertrag (13) - Total Ausgaben (16)
    Total Einnahmen (8) = Beiträge (9) + Bund (11) + MWST und Spielbanken (12)
                          + Kapitalertrag (13) + Übrige Einnahmen (14)

Usage (exit code 0 = ok, 1 = error or the file differs from the result of the script)::

    uv run python scripts/reference_bfs_ahv_finanzen.py          # write the file
    uv run python scripts/reference_bfs_ahv_finanzen.py --check  # only compare
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
from openpyxl.worksheet.worksheet import Worksheet

from ahv_model.excel import as_number, get_sheet, normalise_text, open_workbook, read_number
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

SOURCE_ID = "bfs_ahv_finanzen"
TARGET = Path("validation/reference/ahv_betriebsrechnung_2015_2025.csv")
EXTRA_COLUMNS = ("price_basis",)
PRICE_NOTE = "Laufende Preise, in Millionen Franken"
TOLERANCE = 1e-6  # largest difference (million francs) in an identity
EXPECTED_VALUES = 121  # 11 years x 11 quantities

# Sheet -> {column: year}. Row 5 of the sheet holds the year of each column.
YEAR_COLUMNS = {
    "2010-2019": {"G": 2015, "H": 2016, "I": 2017, "J": 2018, "K": 2019},
    "2020-2025": {"B": 2020, "C": 2021, "D": 2022, "E": 2023, "F": 2024, "G": 2025},
}

# Row of the table -> text in column A (footnote digit included). Every row listed is read.
ROW_TEXT = {
    8: "Total Einnahmen",
    9: "Beiträge Versicherte und Arbeitgebende",
    11: "Bund",
    12: "MWST und Spielbanken",
    13: "Kapitalertrag 1)",
    14: "Übrige Einnahmen",
    16: "Total Ausgaben",
    21: "Rechnungssaldo",
    22: "Anlageergebnis",
    25: "Umlageergebnis (Saldo ohne Anlageergebnis)",
    29: "Kapital",
}

# What is written, in the order of the file: quantity, label, row, row that is subtracted.
QUANTITIES = [
    ("expenditure", "Total Ausgaben", 16, None),
    ("contributions", "Beiträge Versicherte und Arbeitgebende", 9, None),
    ("federal_contribution", "Bund", 11, None),
    ("vat_and_casino_levy", "MWST und Spielbanken", 12, None),
    ("regress_and_other_revenue", "Übrige Einnahmen (Regress und andere Erträge)", 14, None),
    ("revenue_incl_capital_income", "Total Einnahmen (mit Anlageergebnis)", 8, None),
    ("revenue_excl_capital_income", "Total Einnahmen ohne Anlageergebnis (Differenz)", 8, 13),
    ("investment_result", "Anlageergebnis", 22, None),
    ("pay_as_you_go_result", "Umlageergebnis (Saldo ohne Anlageergebnis)", 25, None),
    ("operating_result", "Rechnungssaldo (Betriebsergebnis)", 21, None),
    ("fund", "Kapital", 29, None),
]


def check_layout(sheet: Worksheet, columns: dict[str, int], where: str) -> None:
    """Check the price note, the year above each column and the text of each row.

    Parameters
    ----------
    sheet : Worksheet
        One sheet of the table («2010-2019» or «2020-2025»).
    columns : dict[str, int]
        Column letter -> year of that column, as in ``YEAR_COLUMNS``.
    where : str
        File and sheet, for the messages.

    Raises
    ------
    LayoutError
        If cell A2 does not name the price basis, a year in row 5 is not the expected one or a
        text in column A differs from ``ROW_TEXT``.
    """
    note = normalise_text(sheet["A2"].value)
    if PRICE_NOTE.lower() not in note.lower():
        raise LayoutError(f"{where}: Zelle A2 nennt nicht «{PRICE_NOTE}» (gefunden: «{note}»)")
    for letter, year in columns.items():
        found = sheet[f"{letter}5"].value
        if as_number(found) != year:
            raise LayoutError(
                f"{where}: Zelle {letter}5 sollte das Jahr {year} enthalten (gefunden: {found!r})"
            )
    for row, text in ROW_TEXT.items():
        found = normalise_text(sheet[f"A{row}"].value)
        if found != text:
            raise LayoutError(
                f"{where}: Zelle A{row} sollte «{text}» heissen (gefunden: «{found}»)"
            )


def check_identities(v: dict[int, float], where: str) -> None:
    """Check the four identities of the module docstring for one column.

    Parameters
    ----------
    v : dict[int, float]
        The values of the column by row of the table, in million francs.
    where : str
        File, sheet and column, for the messages.

    Raises
    ------
    LayoutError
        If an identity is off by more than ``TOLERANCE`` (million francs).
    """
    identities = {  # rows of the table
        "13 = 22": (v[13], v[22]),
        "21 = 25 + 22": (v[21], v[25] + v[22]),
        "25 = 8 - 13 - 16": (v[25], v[8] - v[13] - v[16]),
        "8 = 9 + 11 + 12 + 13 + 14": (v[8], v[9] + v[11] + v[12] + v[13] + v[14]),
    }
    for rows, (left, right) in identities.items():
        if not abs(left - right) <= TOLERANCE:
            raise LayoutError(
                f"{where}: Zeilen {rows} stimmen nicht ({left!r} gegen {right!r}), "
                "siehe Identitäten im Kopf des Skripts"
            )


def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Read the Excel file, check it and return one row per reference value.

    Parameters
    ----------
    registry : SourceRegistry
        The register of the sources (``data/sources.yaml``); it gives the path of the original
        file (decision Q-1.5).
    repo_root : Path
        The root of the repository.

    Returns
    -------
    pandas.DataFrame
        121 rows (11 years x 11 quantities) with the columns ``quantity``, ``label``,
        ``price_basis``, ``scenario``, ``year``, ``value`` (million francs), ``unit``,
        ``source_id`` and ``at`` (location in the file, decision Q-1.7).

    Raises
    ------
    LayoutError
        If the file does not look as the module docstring says, or the number of values differs
        from 121.
    ReferenceValueError
        If the source or its original file is missing.
    """
    path = raw_file(registry, SOURCE_ID, repo_root)
    workbook = open_workbook(path)
    records = []
    for name, columns in YEAR_COLUMNS.items():
        sheet = get_sheet(workbook, name, path)
        where = f"{path.name}, Blatt «{name}»"
        check_layout(sheet, columns, where)
        for letter, year in columns.items():
            v = {row: read_number(sheet, letter, row, where) for row in ROW_TEXT}
            check_identities(v, f"{where}, Jahr {year} (Spalte {letter})")
            for quantity, label, row, minus_row in QUANTITIES:
                value, cell = v[row], f"Zelle {letter}{row}"
                if minus_row is not None:
                    value, cell = value - v[minus_row], f"{cell} minus Zelle {letter}{minus_row}"
                records.append(
                    {
                        "quantity": quantity,
                        "label": label,
                        "price_basis": "laufende Preise",
                        "scenario": "actual",
                        "year": year,
                        "value": value,
                        "unit": "Mio. CHF",
                        "source_id": SOURCE_ID,
                        "at": f"Blatt «{name}», {cell}",
                    }
                )
    if len(records) != EXPECTED_VALUES:
        raise LayoutError(f"{len(records)} Werte gelesen, erwartet sind {EXPECTED_VALUES}")
    return pd.DataFrame(records)


if __name__ == "__main__":
    description = "Referenzwerte aus der Betriebsrechnung der AHV des BFS 2015–2025 schreiben"
    sys.exit(run_reference_script(build, TARGET, EXTRA_COLUMNS, description))

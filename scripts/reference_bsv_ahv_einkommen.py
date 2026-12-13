"""Write the AHV income 2014 to 2025 of the statistics of the BSV as reference values.

Reads ``VW_EC_3.xlsx`` (table EC 3 «Données démographiques et économiques» of the Schweizerische
Sozialversicherungsstatistik 2026, source ``bsv_svs_2026_rahmendaten``, original file in
``data/raw-local/``, so not in the CI; decision Q-1.5) and writes
``validation/reference/ahv_einkommen_2014_2025.csv``: the AHV income (row 11, million francs at
current prices) of the years 2014 to 2025, observed (``actual``). Every value is one cell;
nothing is calculated. Every line names its source and its cell (column ``at``, decisions Q-1.7
and Q-3.1). The back-calculation uses it for the diagnosis of the observed structural factor
(decision V-2.4).

If the BSV changes the file, a ``LayoutError`` stops the script before it writes wrong numbers:

* row 2 holds the year above every column that is read;
* cell A11 names the AHV income and cell B11 holds the unit «en mio de francs»;
* every cell that is read is a number, and 12 values result.

Usage (exit code 0 = ok, 1 = error or the file differs from the result of the script)::

    uv run python scripts/reference_bsv_ahv_einkommen.py          # write the file
    uv run python scripts/reference_bsv_ahv_einkommen.py --check  # only compare
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
from openpyxl.utils import column_index_from_string, get_column_letter

from ahv_model.excel import cell_value, get_sheet, normalise_text, open_workbook, read_number
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

SOURCE_ID = "bsv_svs_2026_rahmendaten"
TARGET = Path("validation/reference/ahv_einkommen_2014_2025.csv")
EXTRA_COLUMNS = ("price_basis",)
SHEET = "VW_EC_3"
YEAR_ROW = 2
INCOME_ROW = 11
INCOME_LABEL = "Revenus soumis"
UNIT = "en mio de francs"
FIRST_COLUMN, FIRST_YEAR, LAST_YEAR = "BS", 2014, 2025
EXPECTED_VALUES = LAST_YEAR - FIRST_YEAR + 1


def columns() -> dict[str, int]:
    """Column letter -> year, from 2014 (column BS) to 2025 (column CD).

    Returns
    -------
    dict[str, int]
        The 12 columns of the sheet that are read, each with the year it holds.
    """
    first = column_index_from_string(FIRST_COLUMN)
    return {
        get_column_letter(first + offset): FIRST_YEAR + offset for offset in range(EXPECTED_VALUES)
    }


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
        12 rows (one per year) with the columns ``quantity``, ``label``, ``price_basis``,
        ``scenario`` (``actual``), ``year``, ``value`` (million francs at current prices),
        ``unit``, ``source_id`` and ``at`` (sheet and cell, decision Q-1.7).

    Raises
    ------
    LayoutError
        If row 11 is not the AHV income in million francs, a year in row 2 is not the expected
        one, or a cell is not a number.
    ReferenceValueError
        If the source or its original file is missing.
    """
    path = raw_file(registry, SOURCE_ID, repo_root)
    sheet = get_sheet(open_workbook(path), SHEET, path)
    where = f"{path.name}, Blatt «{SHEET}»"
    label = normalise_text(cell_value(sheet, "A", INCOME_ROW))
    unit = normalise_text(cell_value(sheet, "B", INCOME_ROW))
    if not label.startswith(INCOME_LABEL) or unit != UNIT:
        raise LayoutError(f"{where}: Zeile {INCOME_ROW} ist nicht «{INCOME_LABEL} …» in «{UNIT}»")
    records = []
    for letter, year in columns().items():
        header = normalise_text(cell_value(sheet, letter, YEAR_ROW))
        if header != str(year):
            raise LayoutError(f"{where}: Zelle {letter}{YEAR_ROW} ist «{header}», erwartet {year}")
        records.append(
            {
                "quantity": "ahv_income",
                "label": "AHV-pflichtiges Einkommen",
                "price_basis": "laufende Preise",
                "scenario": "actual",
                "year": year,
                "value": read_number(sheet, letter, INCOME_ROW, where),
                "unit": "Mio. CHF",
                "source_id": SOURCE_ID,
                "at": f"Blatt «{SHEET}», Zelle {letter}{INCOME_ROW}",
            }
        )
    if len(records) != EXPECTED_VALUES:
        raise LayoutError(f"{len(records)} Werte gelesen, erwartet sind {EXPECTED_VALUES}")
    return pd.DataFrame(records)


if __name__ == "__main__":
    description = "AHV-pflichtiges Einkommen 2014–2025 der Statistik des BSV als Referenzwerte"
    sys.exit(run_reference_script(build, TARGET, EXTRA_COLUMNS, description))

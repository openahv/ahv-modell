"""Write the minimum old-age pension 2001–2026 as reference values.

The test against the past (``validation/vergangenheit.yaml``, decision V-3.7) measures the
trend of the new pensions in minimum pensions with data up to its start year; for the start years
2015 and 2017 the rule of the base case (decision C-3.5) needs the minimum pensions from 2010
on (five years before the start year 2015) and from 2012 on (start year 2017). The path of
``parameters/base.yaml`` begins only in 2011; from 2011 on it must hold the same amounts as this
table. Reads row 4 («Minimum» of the
old-age pension) of sheet «AHV_AVS_5.1» of the table «AHV 5.1: Entwicklung der Renten» of the BSV
(``bsv_svs_2026_ahv_renten_entwicklung``, original file only local, decision Q-1.5) and writes
``validation/reference/ahv_minimalrente_2001_2026.csv``, in francs per month. Every line names
its source and its cell (column ``at``, decisions Q-1.7 and Q-3.1). A year marked «*» in the
header is a year with an adjustment; the mark is left out.

Checks (``LayoutError`` if one fails): the label of the row, the years in row 2, every cell a
number, and the amounts from 2011 (``LAW_FROM``) to 2026 equal the path of the base case (the
ordinances).

Usage::

    uv run python scripts/reference_bsv_minimalrente.py          # write the CSV file
    uv run python scripts/reference_bsv_minimalrente.py --check  # only compare
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
from openpyxl.utils import get_column_letter

from ahv_model import excel, paths
from ahv_model.parameters import evaluate, load_parameter_set
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

SOURCE_ID = "bsv_svs_2026_ahv_renten_entwicklung"
TARGET = Path("validation/reference/ahv_minimalrente_2001_2026.csv")
SHEET = "AHV_AVS_5.1"
YEAR_ROW, MINIMUM_ROW = 2, 4
FIRST_YEAR, LAST_YEAR = 2001, 2026
LAW_FROM = 2011
"""From this year the path of ``minimum_pension`` in the base case holds the amounts (ordinances,
and for 2011 to 2014 this table); they must be the same."""


def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Read the minimum pension of the years 2001 to 2026.

    Parameters
    ----------
    registry : SourceRegistry
        The register of the sources (``data/sources.yaml``); it gives the path of the original
        file (decision Q-1.5) and the parameters of the base case.
    repo_root : Path
        The root of the repository.

    Returns
    -------
    pandas.DataFrame
        26 rows (one per year) with the columns ``quantity``, ``label``, ``scenario``
        (``actual``), ``year``, ``value`` (francs per month), ``unit``, ``source_id`` and ``at``
        (sheet and cell, decision Q-1.7).

    Raises
    ------
    LayoutError
        If a label or a year of the sheet is not as expected, a cell is not a number, or an
        amount from 2011 on differs from the path of ``minimum_pension`` in the base case.
    ReferenceValueError
        If the source or its original file is missing.
    """
    path = raw_file(registry, SOURCE_ID, repo_root)
    sheet = excel.get_sheet(excel.open_workbook(path), SHEET, path)
    where = f"{path.name}, Blatt «{SHEET}»"
    if excel.normalise_text(excel.cell_value(sheet, "B", MINIMUM_ROW)) != "Minimum":
        raise LayoutError(f"{where}: B{MINIMUM_ROW} ist nicht «Minimum»")
    if excel.normalise_text(excel.cell_value(sheet, "B", MINIMUM_ROW - 1)) != "Altersrente":
        raise LayoutError(f"{where}: B{MINIMUM_ROW - 1} ist nicht «Altersrente»")
    columns = {}
    for column in range(3, sheet.max_column + 1):
        letter = get_column_letter(column)
        label = excel.normalise_text(excel.cell_value(sheet, letter, YEAR_ROW)).rstrip("*")
        if label.isdigit() and FIRST_YEAR <= int(label) <= LAST_YEAR:
            columns[int(label)] = letter
    if sorted(columns) != list(range(FIRST_YEAR, LAST_YEAR + 1)):
        raise LayoutError(
            f"{where}: Zeile {YEAR_ROW} nennt nicht alle Jahre {FIRST_YEAR}–{LAST_YEAR}"
        )
    parameter = load_parameter_set(paths.BASE_PARAMETERS_FILE, registry)["minimum_pension"]
    law = evaluate(parameter.spec_for("base"), np.arange(LAW_FROM, LAST_YEAR + 1))
    rows = []
    for year, letter in sorted(columns.items()):
        value = excel.read_number(sheet, letter, MINIMUM_ROW, where)
        if year >= LAW_FROM and value != law[year - LAW_FROM]:
            raise LayoutError(
                f"{where}, {year}: {value} ist nicht der Betrag im Pfad von minimum_pension "
                "(parameters/base.yaml)"
            )
        rows.append(
            {
                "quantity": "minimum_pension",
                "label": "Altersrente, Minimum",
                "scenario": "actual",
                "year": year,
                "value": value,
                "unit": "Franken pro Monat",
                "source_id": SOURCE_ID,
                "at": f"Blatt «{SHEET}», Zelle {letter}{MINIMUM_ROW} (Jahr {year})",
            }
        )
    return pd.DataFrame(rows)


if __name__ == "__main__":
    description = "Minimalrente der AHV 2001–2026 aus der Tabelle AHV 5.1 des BSV schreiben"
    sys.exit(run_reference_script(build, TARGET, (), description))

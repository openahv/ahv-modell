"""Write the annual means of the consumer price index 2014–2025 as reference values.

The test against the past (``validation/vergangenheit.yaml``) converts the operating accounts into
the prices of a version of the BSV financial perspectives, as the BSV does with its own price
assumption. Every conversion into another price basis names its source (decision Q-3.1); this
table is the source of that conversion. Reads sheet «Index_y» of the indexation tables of the BFS
(``bfs_lik_indexierungstabellen``, original file as registered in ``data/sources.yaml``, decision
Q-1.5) and writes ``validation/reference/lik_jahresmittel_2014_2025.csv``: the annual means on the
base June 1914 = 100 in index points (column B, the base with the most digits; any base gives
the same ratios up to rounding). Every line names its source and its cell (column ``at``,
decision Q-1.7).

Checks (``LayoutError`` if one fails): the sheet title, the base date in B4, the years in column A,
every cell a number.

Usage::

    uv run python scripts/reference_bfs_lik.py          # write the CSV file
    uv run python scripts/reference_bfs_lik.py --check  # only compare
"""

from __future__ import annotations

import datetime as dt
import sys
from pathlib import Path

import pandas as pd

from ahv_model import excel
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

SOURCE_ID = "bfs_lik_indexierungstabellen"
TARGET = Path("validation/reference/lik_jahresmittel_2014_2025.csv")
SHEET = "Index_y"
COLUMN = "B"
BASE_DATE = dt.datetime(1914, 6, 1)
FIRST_YEAR, LAST_YEAR = 2014, 2025
FIRST_YEAR_ROW = 105  # the row of 2014


def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Read the annual means of the years 2014 to 2025 on the base June 1914.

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
        12 rows (one per year) with the columns ``quantity``, ``label``, ``scenario``
        (``actual``), ``year``, ``value`` (index points, June 1914 = 100), ``unit``,
        ``source_id`` and ``at`` (sheet and cell, decision Q-1.7).

    Raises
    ------
    LayoutError
        If the sheet title, the base date in B4, a year in column A or a number is not as
        expected.
    ReferenceValueError
        If the source or its original file is missing.
    """
    path = raw_file(registry, SOURCE_ID, repo_root)
    sheet = excel.get_sheet(excel.open_workbook(path), SHEET, path)
    where = f"{path.name}, Blatt «{SHEET}»"
    title = excel.normalise_text(excel.cell_value(sheet, "A", 1))
    if not title.startswith("Landesindex der Konsumentenpreise"):
        raise LayoutError(f"{where}: A1 ist nicht der Landesindex der Konsumentenpreise")
    if excel.cell_value(sheet, COLUMN, 4) != BASE_DATE:
        raise LayoutError(f"{where}: {COLUMN}4 ist nicht die Basis Juni 1914")
    rows = []
    for year in range(FIRST_YEAR, LAST_YEAR + 1):
        row = FIRST_YEAR_ROW + year - FIRST_YEAR
        if excel.as_number(excel.cell_value(sheet, "A", row)) != year:
            raise LayoutError(f"{where}: A{row} ist nicht das Jahr {year}")
        rows.append(
            {
                "quantity": "consumer_price_index",
                "label": "Landesindex der Konsumentenpreise, Jahresmittel (Juni 1914 = 100)",
                "scenario": "actual",
                "year": year,
                "value": excel.read_number(sheet, COLUMN, row, where),
                "unit": "Indexpunkte (Juni 1914 = 100)",
                "source_id": SOURCE_ID,
                "at": f"Blatt «{SHEET}», Zelle {COLUMN}{row} (Jahr {year}, Basis Juni 1914 = 100)",
            }
        )
    return pd.DataFrame(rows)


if __name__ == "__main__":
    description = "Jahresmittel des Landesindexes der Konsumentenpreise 2014–2025 schreiben"
    sys.exit(run_reference_script(build, TARGET, (), description))

"""Write the debt of the IV to the AHV and the interest on it as measured series (decision L-4.3).

The simulation measures how much the return of the AHV fund swings on the money that is invested.
The loan to the IV is not: it bears a fixed interest. So both have to be taken out first
(:func:`ahv_model.stochastic.fund_real_returns`, decision D-2.3).

Reads ``IV_AI_2.xlsx`` (table IV 2.2 «Finanzen im Detail» of the Schweizerische
Sozialversicherungsstatistik 2026, source ``bsv_svs_2026_iv_finanzen``, original file in
``data/raw-local/``, so not in the CI; decision Q-1.5) and writes
``validation/reference/iv_schuld_1993_2025.csv`` in million francs at current prices:

* ``iv_debt``: row 69 «IV-Schulden bei AHV» at the end of the year, 1993 to 2025. The table shows a
  debt with a minus and a claim (1993) without; here a debt is positive.
* ``iv_debt_interest``: row 23 «Schuldzinsen», 1993 to 2024. For 2025 the table does not show the
  interest any more (new accounting); the value is the one of the accounts of the AHV
  (:data:`INTEREST_2025`).

If the BSV changes the file, a ``LayoutError`` stops the script before it writes wrong numbers.

Usage (exit code 0 = ok, 1 = error or the file differs from the result of the script)::

    uv run python scripts/reference_bsv_iv_schuld.py          # write the file
    uv run python scripts/reference_bsv_iv_schuld.py --check  # only compare
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
from openpyxl.utils import get_column_letter

from ahv_model.excel import cell_value, get_sheet, normalise_text, open_workbook, read_number
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

SOURCE_ID = "bsv_svs_2026_iv_finanzen"
TARGET = Path("validation/reference/iv_schuld_1993_2025.csv")
EXTRA_COLUMNS = ("price_basis",)
SHEET = "IV_AI_2.2"
YEAR_ROW = 3
FIRST_YEAR, LAST_YEAR = 1993, 2025
LAST_INTEREST = 2024
"""Last year for which the table of the BSV shows the interest."""
INTEREST_2025 = 215.968289
"""Interest of 2025: annual report 2025 of compenswiss, p. 73, line «Darlehenszinsen IV»."""
ROWS = {
    "iv_debt": (69, "IV-Schulden bei AHV", "Schuld der IV bei der AHV am Jahresende", -1.0),
    "iv_debt_interest": (23, "Schuldzinsen", "Zins der IV an die AHV", 1.0),
}
"""Quantity -> row, German label in column B, label of the quantity and sign."""
EXPECTED_VALUES = 2 * (LAST_YEAR - FIRST_YEAR + 1)


def _columns(sheet, where: str) -> dict[int, str]:
    """Year -> column letter; the opening balance «1.1.2025» is no year."""
    found: dict[int, str] = {}
    for number in range(3, sheet.max_column + 1):
        letter = get_column_letter(number)
        head = normalise_text(cell_value(sheet, letter, YEAR_ROW)).rstrip("*")
        year = head[:4]  # a footnote mark follows some years, «20087»
        if year.isdigit() and len(head) <= 5 and FIRST_YEAR <= int(year) <= LAST_YEAR:
            if int(year) in found:
                raise LayoutError(f"{where}: Jahr {year} steht zweimal in Zeile {YEAR_ROW}")
            found[int(year)] = letter
    if sorted(found) != list(range(FIRST_YEAR, LAST_YEAR + 1)):
        raise LayoutError(
            f"{where}: Zeile {YEAR_ROW} hat nicht jedes Jahr {FIRST_YEAR}–{LAST_YEAR}"
        )
    return found


def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Read the Excel file, check it and return one row per quantity and year.

    Raises
    ------
    LayoutError
        If a row has another label, a year is missing or a cell is not a number.
    ReferenceValueError
        If the source or its original file is missing.
    """
    path = raw_file(registry, SOURCE_ID, repo_root)
    sheet = get_sheet(open_workbook(path), SHEET, path)
    where = f"{path.name}, Blatt «{SHEET}»"
    columns = _columns(sheet, where)
    records = []
    for quantity, (row, title, label, sign) in ROWS.items():
        if normalise_text(cell_value(sheet, "B", row)) != title:
            raise LayoutError(f"{where}: B{row} ist nicht «{title}»")
        for year, letter in columns.items():
            source, at = SOURCE_ID, f"Blatt «{SHEET}», Zelle {letter}{row}"
            if quantity == "iv_debt_interest" and year > LAST_INTEREST:
                value = INTEREST_2025
                source, at = (
                    "compenswiss_geschaeftsbericht_2025",
                    "S. 73, Erfolgsrechnung der AHV, Zeile «Darlehenszinsen IV»",
                )
            else:
                value = sign * read_number(sheet, letter, row, where)
            records.append(
                {
                    "quantity": quantity,
                    "label": label,
                    "price_basis": "laufende Preise",
                    "scenario": "actual",
                    "year": year,
                    "value": value,
                    "unit": "Mio. CHF",
                    "source_id": source,
                    "at": at,
                }
            )
    if len(records) != EXPECTED_VALUES:
        raise LayoutError(f"{len(records)} Werte gelesen, erwartet sind {EXPECTED_VALUES}")
    return pd.DataFrame(records)


if __name__ == "__main__":
    description = "Schuld der IV bei der AHV und Zins darauf 1993–2025 als Messreihen"
    sys.exit(run_reference_script(build, TARGET, EXTRA_COLUMNS, description))

"""Write the BSV financial perspectives of 22.5.2024 and 16.9.2024 as reference values.

For test c of the test against the past (``validation/vergangenheit.yaml``, decision V-4.1): the
expenditure of the AHV with the 13th old-age pension from 2026, without its financing, at the
prices of 2023, in the version before the correction of the formulas (22.5.2024, annex of the
explanatory report on the consultation, table 2) and in the corrected version (16.9.2024,
tables of the BSV, table 2); and the assumptions on the economy of both versions. Reads the two
PDF files (originals only in ``data/raw-local/``, decision Q-1.5; read with ``pypdf``) and writes
``validation/reference/bsv_finanzperspektiven_2024.csv``. Every line names its source, the page
and the row it comes from (column ``at``, decisions Q-1.7 and Q-3.1); the columns ``vintage``
(date of the version) and ``price_basis`` tell the versions and price bases apart.

* ``expenditure`` («Total Ausgaben», million francs at the prices of 2023), years 2024 to 2040,
  the first number of each row of the table. Each row also prints the growth against the year
  before; the script checks that the expenditure gives this growth (within the rounding of the
  printed growth), so a number cannot come from another column. From 2034 the version of
  16.9.2024 is rounded to 100 million francs.
* ``wage_index_growth`` and ``inflation`` in percent: 22.5.2024 the rows «Lohnindex» and «Preis»
  under table 2 (2024 to 2028), 16.9.2024 the rows «Lohnindex nominal» and «LIK» of the exogenous
  indicators (2024 to 2033). ``structural_change``: 0.3 percent, note 2 of the exogenous
  indicators of 16.9.2024 («Strukturfaktor von 0,3%», decision V-3.9).

Usage::

    uv run python scripts/reference_bsv_2024.py          # write the CSV file
    uv run python scripts/reference_bsv_2024.py --check  # only compare
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

import pandas as pd
from pypdf import PdfReader
from pypdf.errors import PdfReadError

from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

TARGET = Path("validation/reference/bsv_finanzperspektiven_2024.csv")
EXTRA_COLUMNS = ("vintage", "price_basis")
BEFORE, CORRECTED = "bsv_fp_2024_vernehmlassung", "bsv_fp_2024_korrektur"
FIRST_YEAR, LAST_YEAR = 2024, 2040
PRICES = "Preise 2023"
PERCENT = "Prozent"
NUMBER = r"-?\s?\d{1,3}(?: \d{3})*"
ROW = re.compile(rf"^(\d{{4}}) ({NUMBER}) (-?\d+\.\d)\b")
"""A row of a table: year, total expenditure (thousands separated by blanks), its growth."""


def page_text(path: Path, page: int) -> str:
    """The text of one page (counted from 1), lines as ``pypdf`` gives them.

    Parameters
    ----------
    path : Path
        The PDF file.
    page : int
        Page number, counted from 1.

    Returns
    -------
    str
        The text of the page.

    Raises
    ------
    LayoutError
        If the file is not a PDF that can be read or has fewer pages.
    """
    try:
        return PdfReader(path).pages[page - 1].extract_text()
    except (OSError, PdfReadError, IndexError) as error:
        raise LayoutError(
            f"«{path.name}», Seite {page}: lässt sich nicht lesen ({error})"
        ) from error


def expenditure_rows(text: str, source_id: str, vintage: str, at: str) -> list[dict[str, object]]:
    """The expenditure 2024–2040 of one table, checked against the growth it prints.

    Parameters
    ----------
    text : str
        The text of the page with the table.
    source_id : str
        ID of the source in ``data/sources.yaml``.
    vintage : str
        Date of the version, ``YYYY-MM-DD``.
    at : str
        Location of the table (page and table); every line adds its row and column.

    Returns
    -------
    list[dict[str, object]]
        One record per year 2024 to 2040 (17 records); ``value`` is the total expenditure in
        million francs at the prices of 2023.

    Raises
    ------
    LayoutError
        If a year has no row, or the expenditure does not give the printed growth (to 0.1
        percentage points).
    """
    found: dict[int, tuple[float, float]] = {}
    for line in text.splitlines():
        match = ROW.match(line.strip())
        if match and FIRST_YEAR <= int(match.group(1)) <= LAST_YEAR:
            year = int(match.group(1))
            found.setdefault(year, (float(match.group(2).replace(" ", "")), float(match.group(3))))
    missing = [year for year in range(FIRST_YEAR, LAST_YEAR + 1) if year not in found]
    if missing:
        raise LayoutError(f"{source_id}: Jahre ohne Zeile: {missing}")
    rows = []
    for year in range(FIRST_YEAR, LAST_YEAR + 1):
        value, growth = found[year]
        if year > FIRST_YEAR:
            previous = found[year - 1][0]
            if abs((value / previous - 1) * 100 - growth) > 0.1:
                raise LayoutError(
                    f"{source_id}, {year}: Ausgaben passen nicht zum Wachstum {growth}"
                )
        rows.append(
            {
                "quantity": "expenditure",
                "label": "Total Ausgaben",
                "vintage": vintage,
                "price_basis": PRICES,
                "scenario": "base",
                "year": year,
                "value": value,
                "unit": "Mio. CHF",
                "source_id": source_id,
                "at": f"{at}, Zeile {year}, Spalte «Total Ausgaben»",
            }
        )
    return rows


def assumption_rows(
    text: str, source_id: str, vintage: str, rows_of: dict[str, tuple[str, str]], at: str
) -> list[dict[str, object]]:
    """Rows of assumptions in percent per year, one record per row and year.

    Parameters
    ----------
    text : str
        The text of the page with the assumptions.
    source_id : str
        ID of the source in ``data/sources.yaml``.
    vintage : str
        Date of the version, ``YYYY-MM-DD``.
    rows_of : dict[str, tuple[str, str]]
        Quantity -> (label of the row in the PDF, label of the row in the file).
    at : str
        Location of the table (page and heading); every line adds its row and year.

    Returns
    -------
    list[dict[str, object]]
        One record per row and year; ``value`` is the assumption in percent per year.

    Raises
    ------
    LayoutError
        If the line of the years or a row is not found.
    """
    years_line = re.search(r"(?:Jahr )?((?:20\d\d ){4,}20\d\d)", text)
    if years_line is None:
        raise LayoutError(f"{source_id}: Zeile der Jahre der Annahmen nicht gefunden")
    years = [int(y) for y in years_line.group(1).split()]
    rows = []
    for quantity, (label, name) in rows_of.items():
        match = re.search(rf"{re.escape(label)} ((?:-?\d+\.\d ?){{{len(years)}}})", text)
        if match is None:
            raise LayoutError(f"{source_id}: Zeile «{label}» nicht gefunden")
        values = [float(v) for v in match.group(1).split()]
        for year, value in zip(years, values, strict=True):
            rows.append(
                {
                    "quantity": quantity,
                    "label": f"{name} ({year})",
                    "vintage": vintage,
                    "price_basis": PERCENT,
                    "scenario": "base",
                    "year": year,
                    "value": value,
                    "unit": "Prozent pro Jahr",
                    "source_id": source_id,
                    "at": f"{at}, Zeile «{label}», Jahr {year}",
                }
            )
    return rows


def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Read both PDF files and check them.

    Parameters
    ----------
    registry : SourceRegistry
        The register of the sources (``data/sources.yaml``); it gives the path of the two
        original files (decision Q-1.5).
    repo_root : Path
        The root of the repository.

    Returns
    -------
    pandas.DataFrame
        The reference values with the columns ``quantity``, ``label``, ``vintage``,
        ``price_basis``, ``scenario`` (``base``), ``year``, ``value``, ``unit`` (million francs
        or percent per year), ``source_id`` and ``at`` (page and row, decision Q-1.7).

    Raises
    ------
    LayoutError
        If a page is not the expected table, a year or a row is missing, or the expenditure
        does not give the printed growth.
    ReferenceValueError
        If a source or its original file is missing.
    """
    before = page_text(raw_file(registry, BEFORE, repo_root), 31)
    if "Volksinitiative" not in before or "Preisen von 2023" not in before:
        raise LayoutError(f"{BEFORE}: S. 31 ist nicht die Tabelle 2 zu Preisen von 2023")
    corrected_path = raw_file(registry, CORRECTED, repo_root)
    corrected = page_text(corrected_path, 3)
    if "Volksinitiative" not in corrected or "Preisen von 2023" not in corrected:
        raise LayoutError(f"{CORRECTED}: S. 3 ist nicht die Tabelle 2 zu Preisen von 2023")
    indicators = page_text(corrected_path, 2)
    if "Strukturfaktor von 0,3%" not in indicators:
        raise LayoutError(f"{CORRECTED}: S. 2 nennt den Strukturfaktor von 0,3 % nicht")
    rows = expenditure_rows(before, BEFORE, "2024-05-22", "PDF-Seite 31, Anhang Tabelle 2")
    rows += assumption_rows(
        before,
        BEFORE,
        "2024-05-22",
        {"wage_index_growth": ("Lohnindex", "Lohnindex"), "inflation": ("Preis", "Preis")},
        "PDF-Seite 31, Annahmen über die wirtschaftliche Entwicklung vom 22.03.2024",
    )
    rows += expenditure_rows(
        corrected, CORRECTED, "2024-09-16", "PDF-Seite 3 (gedruckt 2/6), Tabelle 2"
    )
    rows += assumption_rows(
        indicators,
        CORRECTED,
        "2024-09-16",
        {
            "wage_index_growth": ("Lohnindex nominal (1)", "Lohnindex nominal"),
            "inflation": ("LIK", "Jahresteuerung LIK"),
        },
        "PDF-Seite 2 (gedruckt 1/6), Exogene Indikatoren",
    )
    rows.append(
        {
            "quantity": "structural_change",
            "label": "Strukturfaktor für die Lohnsumme (langfristig)",
            "vintage": "2024-09-16",
            "price_basis": PERCENT,
            "scenario": "base",
            "year": FIRST_YEAR,
            "value": 0.3,
            "unit": "Prozent pro Jahr",
            "source_id": CORRECTED,
            "at": "PDF-Seite 2 (gedruckt 1/6), Exogene Indikatoren, Hinweis 2 "
            "(«Strukturfaktor von 0,3%»)",
        }
    )
    return pd.DataFrame(rows)


if __name__ == "__main__":
    description = "Finanzperspektiven des BSV vom 22.5.2024 und 16.9.2024 als Referenzwerte"
    sys.exit(run_reference_script(build, TARGET, EXTRA_COLUMNS, description))

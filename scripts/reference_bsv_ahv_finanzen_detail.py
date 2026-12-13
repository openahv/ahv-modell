"""Write the detailed operating account of the AHV 2015 to 2025 of the BSV as reference values.

Reads ``AHV_AVS_2.xlsx`` (table AHV 2.2 «Finanzen im Detail» of the Schweizerische
Sozialversicherungsstatistik 2026, source ``bsv_svs_2026_ahv_finanzen``, original file in
``data/raw-local/``, so not in the CI; decision Q-1.5) and writes
``validation/reference/ahv_betriebsrechnung_detail_2015_2025.csv``: 24 quantities (the revenue
items, the capital income, the expenditure items, the results and the fund) from 12 columns of the
sheet, observed (``actual``), million francs at current prices. Every value is one cell; nothing
is calculated. Every line names its source and its cell (column ``at``, decisions Q-1.7 and
Q-3.1). The file has 278 values: 12 columns x 24 rows, less the 10 dashes of row 37.

Since 1 January 2025 a new accounting standard applies (close to IPSAS), for example the costs of
the fund management are part of the investment result. The year 2024 therefore stands twice:
column CB in the old form, column CC («1.1.2025») adapted to the new form. The column
``accounting`` tells them apart: «bis 2024» (BS to CB), «ab 2025 (angepasst)» (CC), «ab 2025» (CD).

The expenditure items are not additive: the sheet nests them. Ausgaben (47) = Sozialleistungen
(24) + Verwaltungs- und Durchführungskosten (44); Sozialleistungen (24) = Geldleistungen (25) +
Kosten für individuelle Massnahmen (32) + Beiträge an Institutionen und Organisationen (38);
Geldleistungen (25) = rows 26 to 31. «Anpassung Rückstellung für individuelle Massnahmen» (37)
is already part of row 32 (rows 33 to 37 add up to it; the sheet does not indent row 37). The
rows 33 to 36, 39 to 43, 45 and 46 are not read.

A cell with a dash (en dash, «–»: the BSV states no value) is left out, but only in the rows of
:data:`OPTIONAL_ROWS`: row 37 exists only in the new accounting, so it has no value in columns BS
to CB. In every other row a dash stops the script.

If the BSV changes the file, a ``LayoutError`` stops the script before it writes wrong numbers:

* cell B3 holds the unit «In Millionen Franken»;
* row 3 holds the expected text above every column that is read (blanks do not count);
* column B holds the expected text in every row that is read;
* every cell that is read is a number (or a dash in an optional row), and 278 values result
  (12 columns x 24 rows, less the 10 dashes of row 37);
* in every column, to 1e-6 million francs: Umlageergebnis (48) = Einnahmen (19) - Ausgaben (47)
  and the three sums of the expenditure items above (47, 24 and 25).

Usage (exit code 0 = ok, 1 = error or the file differs from the result of the script)::

    uv run python scripts/reference_bsv_ahv_finanzen_detail.py          # write the file
    uv run python scripts/reference_bsv_ahv_finanzen_detail.py --check  # only compare
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
from openpyxl.worksheet.worksheet import Worksheet

from ahv_model.excel import cell_value, get_sheet, normalise_text, open_workbook, read_number
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

SOURCE_ID = "bsv_svs_2026_ahv_finanzen"
TARGET = Path("validation/reference/ahv_betriebsrechnung_detail_2015_2025.csv")
EXTRA_COLUMNS = ("price_basis", "accounting")
SHEET = "AHV_AVS_2.2"
UNIT_NOTE = "In Millionen Franken"
TOLERANCE = 1e-6  # largest difference (million francs) in an identity
EXPECTED_VALUES = 278  # 12 columns x 24 rows, less 10 dashes (row 37, columns BS to CB)
DASH = "–"  # en dash: the BSV writes it in a cell without a value
OPTIONAL_ROWS = (37,)
"""Rows in which a dash is allowed and the value is left out."""

# Column -> text in row 3 (blanks removed), year, accounting. «20259» is 2025 with the footnote 9.
COLUMNS = {
    "BS": ("2015*", 2015, "bis 2024"),
    "BT": ("2016", 2016, "bis 2024"),
    "BU": ("2017", 2017, "bis 2024"),
    "BV": ("2018", 2018, "bis 2024"),
    "BW": ("2019*", 2019, "bis 2024"),
    "BX": ("2020", 2020, "bis 2024"),
    "BY": ("2021*", 2021, "bis 2024"),
    "BZ": ("2022", 2022, "bis 2024"),
    "CA": ("2023", 2023, "bis 2024"),
    "CB": ("2024", 2024, "bis 2024"),
    "CC": ("1.1.2025", 2024, "ab 2025 (angepasst)"),
    "CD": ("20259", 2025, "ab 2025"),
}

# What is written, in the order of the file: row, quantity, label (also the text in column B).
ROWS = [
    (4, "contributions", "Beiträge Versicherte und Arbeitgebende"),
    (6, "federal_contribution", "Bund"),
    (11, "vat", "Mehrwertsteuer"),
    (12, "casino_levy", "Spielbankenabgabe"),
    (15, "regress", "Einnahmen aus Regress"),
    (19, "revenue_excl_capital_income", "Einnahmen (Umlageergebnis)"),
    (20, "current_capital_income", "Kapitalertrag (laufend)"),
    (22, "capital_value_change", "Kapitalwertänderung"),
    (24, "social_benefits", "Sozialleistungen"),
    (25, "cash_benefits", "Geldleistungen"),
    (26, "ordinary_pensions", "Ordentliche Renten"),
    (27, "extraordinary_pensions", "Ausserordentliche Renten"),
    (
        28,
        "contribution_refunds",
        "Überweisungen und Rückvergütungen von Beiträgen bei Ausländern",
    ),
    (29, "helplessness_allowances", "Hilflosenentschädigungen"),
    (30, "welfare_abroad", "Fürsorgeleistungen an Schweizer/-innen im Ausland"),
    (31, "repayment_claims", "Rückerstattungsforderungen, netto"),
    (32, "individual_measures", "Kosten für individuelle Massnahmen"),
    (37, "individual_measures_provision", "Anpassung Rückstellung für individuelle Massnahmen"),
    (38, "institution_contributions", "Beiträge an Institutionen und Organisationen"),
    (44, "administration_costs", "Verwaltungs- und Durchführungskosten"),
    (47, "expenditure", "Ausgaben"),
    (48, "pay_as_you_go_result", "Umlageergebnis"),
    (50, "operating_result", "Betriebsergebnis"),
    (51, "fund", "Kapital"),
]
TEXT_IN_B = {20: "Kapitalertrag"}
"""Text in column B where it differs from the label."""


def check_layout(sheet: Worksheet, where: str) -> None:
    """Check the unit, the text above each column and the text of each row.

    Parameters
    ----------
    sheet : Worksheet
        The sheet «AHV_AVS_2.2».
    where : str
        File and sheet, for the messages.

    Raises
    ------
    LayoutError
        If cell B3 does not name the unit, a text in row 3 is not the expected one (``COLUMNS``)
        or a text in column B differs from the label of its row (``ROWS``).
    """
    unit = normalise_text(sheet["B3"].value)
    if unit != UNIT_NOTE:
        raise LayoutError(f"{where}: Zelle B3 sollte «{UNIT_NOTE}» enthalten (gefunden: «{unit}»)")
    for letter, (text, _, _) in COLUMNS.items():
        found = "".join(normalise_text(sheet[f"{letter}3"].value).split())
        if found != text:
            raise LayoutError(
                f"{where}: Zelle {letter}3 sollte «{text}» enthalten (gefunden: «{found}»)"
            )
    for row, _, label in ROWS:
        text = TEXT_IN_B.get(row, label)
        found = normalise_text(sheet[f"B{row}"].value)
        if found != text:
            raise LayoutError(
                f"{where}: Zelle B{row} sollte «{text}» heissen (gefunden: «{found}»)"
            )


SUMS = {47: (24, 44), 24: (25, 32, 38), 25: (26, 27, 28, 29, 30, 31)}
"""Expenditure rows that are the sum of other rows: total row -> its parts."""
LABELS = {row: label for row, _, label in ROWS}


def check_identity(v: dict[int, float], where: str) -> None:
    """Check the identities of a column.

    Umlageergebnis (48) = Einnahmen (19) - Ausgaben (47), then each row of :data:`SUMS` is the
    sum of its parts.

    Parameters
    ----------
    v : dict[int, float]
        The numbers of the column by row of the sheet, in million francs.
    where : str
        File, sheet and column, for the messages.

    Raises
    ------
    LayoutError
        If one of them is off by more than :data:`TOLERANCE` (million francs).
    """
    if not abs(v[48] - (v[19] - v[47])) <= TOLERANCE:
        raise LayoutError(
            f"{where}: Umlageergebnis (48) = Einnahmen (19) - Ausgaben (47) stimmt nicht "
            f"({v[48]!r} gegen {v[19] - v[47]!r})"
        )
    for total, parts in SUMS.items():
        summed = sum(v[part] for part in parts)
        if not abs(v[total] - summed) <= TOLERANCE:
            names = " + ".join(f"{LABELS[part]} ({part})" for part in parts)
            raise LayoutError(
                f"{where}: {LABELS[total]} ({total}) = {names} stimmt nicht "
                f"({v[total]!r} gegen {summed!r})"
            )


def read_column(sheet: Worksheet, letter: str, where: str) -> dict[int, float]:
    """The numbers of one column by row; a dash in an optional row gives no entry.

    Parameters
    ----------
    sheet : Worksheet
        The sheet «AHV_AVS_2.2».
    letter : str
        Column letter, for example ``"BS"``.
    where : str
        File and sheet, for the messages.

    Returns
    -------
    dict[int, float]
        Row of the sheet -> value in million francs, for every row of ``ROWS`` that has a number.

    Raises
    ------
    LayoutError
        If a cell is not a number (a dash is allowed only in the rows of ``OPTIONAL_ROWS``).
    """
    numbers: dict[int, float] = {}
    for row, _, _ in ROWS:
        if row in OPTIONAL_ROWS and normalise_text(cell_value(sheet, letter, row)) == DASH:
            continue
        numbers[row] = read_number(sheet, letter, row, where)
    return numbers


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
        278 rows with the columns ``quantity``, ``label``, ``price_basis``, ``accounting``,
        ``scenario`` (``actual``), ``year``, ``value`` (million francs at current prices),
        ``unit``, ``source_id`` and ``at`` (sheet and cell, decision Q-1.7). The year 2024 is
        there twice, once for each accounting.

    Raises
    ------
    LayoutError
        If the file does not look as the module docstring says, an identity does not hold or the
        number of values differs from 278.
    ReferenceValueError
        If the source or its original file is missing.
    """
    path = raw_file(registry, SOURCE_ID, repo_root)
    sheet = get_sheet(open_workbook(path), SHEET, path)
    where = f"{path.name}, Blatt «{SHEET}»"
    check_layout(sheet, where)
    numbers: dict[str, dict[int, float]] = {}
    for letter, (_, year, accounting) in COLUMNS.items():
        numbers[letter] = read_column(sheet, letter, where)
        check_identity(numbers[letter], f"{where}, Spalte {letter} (Jahr {year}, {accounting})")
    records = [  # row by row, so the quantities stand in the order of the sheet
        {
            "quantity": quantity,
            "label": label,
            "price_basis": "laufende Preise",
            "accounting": accounting,
            "scenario": "actual",
            "year": year,
            "value": numbers[letter][row],
            "unit": "Mio. CHF",
            "source_id": SOURCE_ID,
            "at": f"Blatt «{SHEET}», Zelle {letter}{row}",
        }
        for row, quantity, label in ROWS
        for letter, (_, year, accounting) in COLUMNS.items()
        if row in numbers[letter]
    ]
    if len(records) != EXPECTED_VALUES:
        raise LayoutError(f"{len(records)} Werte gelesen, erwartet sind {EXPECTED_VALUES}")
    return pd.DataFrame(records)


if __name__ == "__main__":
    description = "Referenzwerte aus der detaillierten Betriebsrechnung der AHV des BSV schreiben"
    sys.exit(run_reference_script(build, TARGET, EXTRA_COLUMNS, description))

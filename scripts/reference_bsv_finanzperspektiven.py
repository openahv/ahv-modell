"""Write the BSV financial perspectives 2026 of the AHV as reference values.

Reads four Excel files of the BSV (originals only in ``data/raw-local/``, decision Q-1.5) and
writes ``validation/reference/bsv_finanzperspektiven_2026.csv``. The values lie as the BSV
publishes them, in both price bases (constant prices of 2025 and current prices, column
``price_basis``) and, for the current law, for all three scenarios (decision Q-3.1); nothing is
converted. Every line names its source and its cell (column ``at``, decision Q-1.7). ``FILES``
says which file gives which ``variant`` and ``price_basis``; ``MAIN_COLUMNS`` and
``MEASURE_COLUMNS`` say which column of a sheet becomes which quantity. Amounts are in million
francs, ratios in percent. The years 2025 to 2040 stand in column A, rows 12 to 27. The values
are copied; the only calculation is the year of a row::

    year = 2025 + (row - 12)

Column G of the main sheets (``vat_growth``) holds the growth of the VAT revenue against the
previous year: rows 13 to 27 (2026 to 2040), 2025 has no value.

Checks (``LayoutError`` if one fails): the header of every column read (row 8 of the main sheets,
row 7 of the measure sheets); the years in column A; the price basis in A4 (constant or current
prices); for ``vat_growth`` the mark «(1)» in G10 and the note «(1) Vorjahresveränderungsraten …»
in column A below the table; every cell read is a number; 2296 values in total.

Usage::

    uv run python scripts/reference_bsv_finanzperspektiven.py          # write the CSV file
    uv run python scripts/reference_bsv_finanzperspektiven.py --check  # only compare
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
from openpyxl.worksheet.worksheet import Worksheet

from ahv_model import excel
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

TARGET = Path("validation/reference/bsv_finanzperspektiven_2026.csv")
EXTRA_COLUMNS = ("variant", "price_basis")
FIRST_ROW, LAST_ROW, FIRST_YEAR = 12, 27, 2025
EXPECTED_VALUES = 2296  # 8 main sheets x (16 x 16 + 15) + 2 measure sheets x 16 x 4

CONSTANT, CURRENT = "konstante Preise 2025", "laufende Preise"
PRICE_NOTE = {CONSTANT: "konstanten Preisen des Jahres 2025", CURRENT: "laufenden Preisen"}
"""Text that cell A4 of a main sheet must contain (case does not matter), by price basis."""
SCENARIO_SHEETS = {"Referenzszenario": "base", "Szenario tief": "low", "Szenario hoch": "high"}
FILES = (
    # source ID, variant, price basis, main sheets {name: scenario}, sheet with the measures
    ("bsv_fp_2026_geltende_ordnung", "geltende_ordnung", CONSTANT, SCENARIO_SHEETS, None),
    ("bsv_fp_2026_geltende_ordnung_nominal", "geltende_ordnung", CURRENT, SCENARIO_SHEETS, None),
    (
        "bsv_fp_2026_finanzierung_13",
        "finanzierung_13_altersrente",
        CONSTANT,
        {"Finanzierung 13 rente": "base"},
        "Massnahmen Fin 13 rente",
    ),
    (
        "bsv_fp_2026_finanzierung_13_nominal",
        "finanzierung_13_altersrente",
        CURRENT,
        {"Finanzierung 13 rente NOM": "base"},
        "Massnahmen Fin 13 rente NOM",
    ),
)

# Main sheets, header in row 8 (it reads like the label): column, quantity, label, unit
MAIN_COLUMNS = (
    ("B", "expenditure", "Total Ausgaben", "Mio. CHF"),
    ("D", "contributions", "Beiträge", "Mio. CHF"),
    ("F", "vat", "MWST", "Mio. CHF"),
    ("H", "federal_contribution", "Bundesbeitrag", "Mio. CHF"),
    ("J", "other_revenue", "Spielbankenabgabe, Ertrag aus Regress und weitere Erträge", "Mio. CHF"),
    ("L", "revenue_excl_capital_income", "Total Einnahmen", "Mio. CHF"),
    ("N", "pay_as_you_go_result", "Umlageergebnis", "Mio. CHF"),
    ("O", "investment_result", "Anlageergebnis", "Mio. CHF"),
    ("P", "operating_result", "Betriebsergebnis", "Mio. CHF"),
    ("Q", "fund", "Kapital", "Mio. CHF"),
    ("R", "fund_excl_iv_debt", "Kapital ohne IV-Schuld", "Mio. CHF"),
    ("S", "expenditure_share_of_wage_bill", "Ausgaben in % der AHV-Lohnsumme", "%"),
    (
        "T",
        "pay_as_you_go_result_vat_points",
        "Umlageergebnis in MWST-Punkten",
        "MWST-Prozentpunkte",
    ),
    ("U", "pay_as_you_go_result_share_of_wage_bill", "Umlageergebnis in % der AHV-Lohnsumme", "%"),
    ("V", "fund_ratio", "Kapital in % der Ausgaben", "%"),
    ("W", "fund_ratio_excl_iv_debt", "Kapital ohne IV-Schuld in % der Ausgaben", "%"),
)
# Column G of the main sheets, header «(1)» in row 10 (the label is ours): column, header,
# quantity, label, unit
VAT_GROWTH = ("G", "(1)", "vat_growth", "MWST, Veränderung zum Vorjahr", "%")
# Measure sheets, header in row 7, unit Mio. CHF: column, header, quantity, label. The columns E
# and F repeat B, C and D and are not read.
MEASURE_COLUMNS = (
    ("B", "13. Altersrente", "thirteenth_pension_expenditure", "13. Altersrente (Ausgaben)"),
    ("C", "MWST", "measure_vat_revenue", "MWST (Einnahmen der Massnahme)"),
    (
        "D",
        "Bundesbeitrag",
        "measure_federal_contribution",
        "Bundesbeitrag (Einnahmen der Massnahme)",
    ),
    ("G", "Wirkung Total", "measure_total_effect", "Wirkung Total (Einnahmen − Ausgaben)"),
)


def check_years(sheet: Worksheet, where: str) -> None:
    """Column A must hold the years 2025 to 2040 in the rows 12 to 27.

    Parameters
    ----------
    sheet : Worksheet
        A main sheet or a measure sheet.
    where : str
        Sheet and file, for the messages.

    Raises
    ------
    LayoutError
        If a cell of column A is not the expected year.
    """
    for row in range(FIRST_ROW, LAST_ROW + 1):
        year, found = FIRST_YEAR + row - FIRST_ROW, excel.cell_value(sheet, "A", row)
        if excel.as_number(found) != year:
            raise LayoutError(
                f"{where}: Zelle A{row} sollte das Jahr {year} enthalten (gefunden: «{found}»)"
            )


def check_price_note(sheet: Worksheet, price_basis: str, where: str) -> None:
    """Cell A4 of a main sheet must name the price basis of the file.

    Parameters
    ----------
    sheet : Worksheet
        A main sheet.
    price_basis : str
        ``CONSTANT`` or ``CURRENT``, the price basis the file is expected to have.
    where : str
        Sheet and file, for the messages.

    Raises
    ------
    LayoutError
        If cell A4 does not contain the text of the price basis (``PRICE_NOTE``).
    """
    expected, found = PRICE_NOTE[price_basis], excel.normalise_text(excel.cell_value(sheet, "A", 4))
    if expected.lower() not in found.lower():
        raise LayoutError(
            f"{where}: Zelle A4 nennt nicht «{expected}» (gefunden: «{found}»); "
            "falsche Preisbasis oder geänderter Aufbau"
        )


def check_header(sheet: Worksheet, letter: str, row: int, expected: str, where: str) -> None:
    """The header cell must read ``expected`` (the BSV breaks long headers: «Umlage- ergebnis»).

    Parameters
    ----------
    sheet : Worksheet
        The sheet.
    letter : str
        Column of the header cell.
    row : int
        Row of the header cell.
    expected : str
        The text the header must have, without line-break hyphens.
    where : str
        Sheet and file, for the messages.

    Raises
    ------
    LayoutError
        If the header reads otherwise.
    """
    found = excel.normalise_text(excel.cell_value(sheet, letter, row)).replace("- ", "")
    if found != expected:
        raise LayoutError(
            f"{where}: Zelle {letter}{row} sollte «{expected}» heissen (gefunden: «{found}»); "
            "die Spalten sind anders angeordnet als erwartet"
        )


def check_growth_note(sheet: Worksheet, where: str) -> None:
    """Column A below the table must hold the note «(1) Vorjahresveränderungsraten …».

    Parameters
    ----------
    sheet : Worksheet
        A main sheet.
    where : str
        Sheet and file, for the messages.

    Raises
    ------
    LayoutError
        If no cell of column A below the table starts with «(1)» and names the growth rates
        against the previous year.
    """
    below = range(LAST_ROW + 1, sheet.max_row + 1)
    notes = (excel.normalise_text(excel.cell_value(sheet, "A", row)) for row in below)
    if not any(note.startswith("(1)") and "Vorjahresveränderungsraten" in note for note in notes):
        raise LayoutError(
            f"{where}: Fussnote «(1) … Vorjahresveränderungsraten …» fehlt in Spalte A unter der "
            "Tabelle; die Spalte G enthält vielleicht keine Vorjahresveränderungsraten"
        )


def read_columns(
    sheet: Worksheet,
    where: str,
    header_row: int,
    columns: list[tuple[str, str, str, str, str]],
    fixed: dict[str, str],
    first_row: int = FIRST_ROW,
) -> list[dict[str, object]]:
    """One record per value of the columns; ``fixed`` are the fields all values share.

    Parameters
    ----------
    sheet : Worksheet
        The sheet.
    where : str
        Sheet and file, for the messages.
    header_row : int
        Row that holds the header of each column.
    columns : list[tuple[str, str, str, str, str]]
        For each column: letter, expected header, quantity, label and unit.
    fixed : dict[str, str]
        The fields that all values share (``variant``, ``price_basis``, ``source_id`` and
        ``scenario``).
    first_row : int, default FIRST_ROW
        First row that is read; the last is ``LAST_ROW``. The year of a row is
        ``FIRST_YEAR + row - FIRST_ROW``.

    Returns
    -------
    list[dict[str, object]]
        One record per column and row; ``value`` is in the unit of the column (million francs
        or percent). ``at`` names sheet and cell (decision Q-1.7).

    Raises
    ------
    LayoutError
        If a header is not the expected one or a cell is not a number.
    """
    records: list[dict[str, object]] = []
    for letter, header, quantity, label, unit in columns:
        check_header(sheet, letter, header_row, header, where)
        for row in range(first_row, LAST_ROW + 1):
            records.append(
                {
                    **fixed,
                    "quantity": quantity,
                    "label": label,
                    "unit": unit,
                    "year": FIRST_YEAR + row - FIRST_ROW,
                    "value": excel.read_number(sheet, letter, row, where),
                    "at": f"Blatt «{sheet.title}», Zelle {letter}{row}",
                }
            )
    return records


def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Read the four original files and return the table of reference values.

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
        2296 rows with the columns ``quantity``, ``label``, ``variant``, ``price_basis``,
        ``scenario`` (``base``, ``low`` or ``high``), ``year``, ``value``, ``unit`` (million
        francs, percent or VAT percentage points), ``source_id`` and ``at`` (sheet and cell,
        decision Q-1.7).

    Raises
    ------
    LayoutError
        If a sheet does not look as the module docstring says or the number of values differs
        from 2296.
    ReferenceValueError
        If a source or its original file is missing.
    """
    main = [
        (letter, label, quantity, label, unit) for letter, quantity, label, unit in MAIN_COLUMNS
    ]
    measures = [(*column, "Mio. CHF") for column in MEASURE_COLUMNS]
    records: list[dict[str, object]] = []
    for source_id, variant, price_basis, sheets, measures_sheet in FILES:
        path = raw_file(registry, source_id, repo_root)
        workbook = excel.open_workbook(path)
        common = {"variant": variant, "price_basis": price_basis, "source_id": source_id}
        for name, scenario in sheets.items():
            sheet = excel.get_sheet(workbook, name, path)
            where = f"Blatt «{name}» der Datei «{path.name}»"
            fixed = {**common, "scenario": scenario}
            check_years(sheet, where)
            check_price_note(sheet, price_basis, where)
            check_growth_note(sheet, where)
            records += read_columns(sheet, where, 8, main, fixed)
            records += read_columns(sheet, where, 10, [VAT_GROWTH], fixed, first_row=13)
        if measures_sheet:
            sheet = excel.get_sheet(workbook, measures_sheet, path)
            where = f"Blatt «{measures_sheet}» der Datei «{path.name}»"
            check_years(sheet, where)
            records += read_columns(sheet, where, 7, measures, {**common, "scenario": "base"})
    if len(records) != EXPECTED_VALUES:
        raise LayoutError(f"{len(records)} Werte gelesen, erwartet sind {EXPECTED_VALUES}")
    return pd.DataFrame(records)


if __name__ == "__main__":
    description = "Referenzwerte aus den Finanzperspektiven des BSV 2026 schreiben"
    sys.exit(run_reference_script(build, TARGET, EXTRA_COLUMNS, description))

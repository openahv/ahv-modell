"""Write the vintages 2016 to 2022 of the BSV financial perspectives of the AHV as reference values.

For the test against the past (``validation/vergangenheit.yaml``, test b, decision V-3.1): reads
the main series (current law at the time of publication) of the versions 2016, 2018, 2020 and
2022 from the Excel files of the BSV archive (originals only in ``data/raw-local/``, decision
Q-1.5) and writes ``validation/reference/bsv_finanzperspektiven_jahrgaenge.csv``. Every line
names its source and its cell (column ``at``, decisions Q-1.7 and Q-3.1); the price basis is a
column of its own, and nothing is converted except the unit of one file (see below).

Per version (column ``vintage``, the year of publication):

* expenditure («Total Ausgaben»), revenue without capital income («Total Einnahmen»; the investment
  income stands in a column of its own), pay-as-you-go result and fund («Kapital», with the claim
  on the IV), for the years after the last actual year up to 2025, at the prices of the version
  (``price_basis`` «Preise <Jahr>») and, where the BSV published a file at current prices (2020 and
  2022), at current prices;
* the assumptions on the economy printed below the table (``price_basis`` «Prozent»): wage index,
  structural change (2016 and 2018 only) and prices, in percent per year. A column «ab <Jahr>» is
  written with that year; the value holds for the later years.

The values are copied. The file of 2020 at current prices stores francs; the script writes
million francs (cell divided by 10^6, said in ``at``).

Checks (``LayoutError`` if one fails): the title, price basis and status of every sheet, the
header of every column read, the years in column A, the labels of the assumption rows, that every
cell is a number, and that revenue minus expenditure equals the pay-as-you-go result (within one
million francs of rounding).

Usage::

    uv run python scripts/reference_bsv_jahrgaenge.py          # write the CSV file
    uv run python scripts/reference_bsv_jahrgaenge.py --check  # only compare
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import NamedTuple

import pandas as pd
from openpyxl.worksheet.worksheet import Worksheet

from ahv_model import excel
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

TARGET = Path("validation/reference/bsv_finanzperspektiven_jahrgaenge.csv")
EXTRA_COLUMNS = ("vintage", "price_basis")
LAST_YEAR = 2025
CURRENT = "laufende Preise"
PERCENT = "Prozent"
MILLION = 1e6


class Layout(NamedTuple):
    """Where one sheet of one version holds what.

    Attributes
    ----------
    source_id : str
        ID of the source in ``data/sources.yaml``.
    vintage : int
        Year of publication of the version.
    sheet : str
        Name of the sheet that is read.
    price_basis : str
        Price basis as written to the file, «Preise <Jahr>» or «laufende Preise».
    price_note : str
        Text (lower case) that cell A3 must contain; it names the price basis.
    status : str
        Text (lower case) of the status of the accounts that cell R3 or X3 must hold.
    first_row : int
        Row of the first year of the table.
    first_year : int
        Year in ``first_row``, the last actual year of the version.
    columns : dict[str, tuple[str, str]]
        Quantity -> (column, header in row 7).
    assumption_year_row : int
        Row with the years of the assumptions.
    assumption_label_column : str
        Column with the labels of the assumption rows.
    assumption_columns : tuple[str, ...]
        Columns of the years of the assumptions; empty if the file has none.
    assumption_rows : dict[str, tuple[int, str]]
        Quantity -> (row, label).
    in_francs : bool
        True if the file stores francs; the script then writes million francs.
    """

    source_id: str
    vintage: int
    sheet: str
    price_basis: str
    price_note: str
    status: str
    first_row: int
    first_year: int
    columns: dict[str, tuple[str, str]]  # quantity -> (column, header in row 7)
    assumption_year_row: int
    assumption_label_column: str
    assumption_columns: tuple[str, ...]
    assumption_rows: dict[str, tuple[int, str]]  # quantity -> (row, label)
    in_francs: bool


OLD_COLUMNS = {
    "expenditure": ("B", "Total Ausgaben"),
    "revenue_excl_capital_income": ("G", "Total Einnahmen"),
    "pay_as_you_go_result": ("H", "Umlage- ergebnis"),
    "fund": ("K", "Kapital"),
}
NEW_COLUMNS = {
    "expenditure": ("B", "Total Ausgaben"),
    "revenue_excl_capital_income": ("L", "Total Einnahmen"),
    "pay_as_you_go_result": ("N", "Umlage- ergebnis"),
    "fund": ("Q", "Kapital"),
}
LABELS = {
    "expenditure": "Total Ausgaben",
    "revenue_excl_capital_income": "Total Einnahmen (ohne Ertrag der Anlagen)",
    "pay_as_you_go_result": "Umlageergebnis",
    "fund": "Kapital (Stand des AHV-Fonds, mit der Forderung gegenüber der IV)",
    "wage_index_growth": "Lohnindex",
    "structural_change": "Strukturwandel",
    "inflation": "Preis",
}

LAYOUTS = (
    Layout(
        "bsv_fp_2016",
        2016,
        "AHV_gO",
        "Preise 2016",
        "zu preisen von 2016",
        "stand: abrechnung 2015",
        10,
        2015,
        OLD_COLUMNS,
        35,
        "K",
        ("M", "N", "O", "P", "Q", "R"),
        {
            "wage_index_growth": (36, "Lohnindex"),
            "structural_change": (37, "Strukturwandel"),
            "inflation": (38, "Preis"),
        },
        False,
    ),
    Layout(
        "bsv_fp_2018",
        2018,
        "AHV_gO_d",
        "Preise 2018",
        "zu preisen von 2018",
        "stand: abrechnung 2017",
        10,
        2017,
        OLD_COLUMNS,
        33,
        "K",
        ("M", "N", "O", "P", "Q", "R"),
        {
            "wage_index_growth": (34, "Lohnindex"),
            "structural_change": (35, "Strukturwandel"),
            "inflation": (36, "Preis"),
        },
        False,
    ),
    Layout(
        "bsv_fp_2020",
        2020,
        "Finanzperspektiven AHV",
        "Preise 2020",
        "zu preisen von 2020",
        "stand: abrechnung 2019",
        10,
        2019,
        NEW_COLUMNS,
        26,
        "O",
        ("Q", "R", "S", "T", "U", "V", "W", "X"),
        {"wage_index_growth": (27, "Lohnindex"), "inflation": (28, "Preis")},
        False,
    ),
    Layout(
        "bsv_fp_2020_nominal",
        2020,
        "Finanzperspektiven AHV nom",
        CURRENT,
        "zu laufenden preisen",
        "stand: abrechnung 2019",
        10,
        2019,
        NEW_COLUMNS,
        26,
        "O",
        (),
        {},
        True,
    ),
    Layout(
        "bsv_fp_2022",
        2022,
        "Finanzperspektiven AHV",
        "Preise 2022",
        "zu preisen von 2022",
        "stand: definitive abrechnung 2021",
        10,
        2021,
        NEW_COLUMNS,
        26,
        "R",
        ("T", "U", "V", "W", "X"),
        {"wage_index_growth": (27, "Lohnindex"), "inflation": (28, "Preis")},
        False,
    ),
    Layout(
        "bsv_fp_2022_nominal",
        2022,
        "Finanzperspektiven AHV",
        CURRENT,
        "zu laufenden preisen",
        "stand: definitive abrechnung 2021",
        10,
        2021,
        NEW_COLUMNS,
        26,
        "R",
        (),
        {},
        False,
    ),
)
EXPECTED_VALUES = 4 * (10 + 8 + 6 + 6 + 4 + 4) + (3 * 6 + 3 * 6 + 2 * 8 + 2 * 5)


def text_of(sheet: Worksheet, letter: str, row: int) -> str:
    """The text of a cell, comparable and in lower case.

    Parameters
    ----------
    sheet : Worksheet
        The sheet.
    letter : str
        Column of the cell.
    row : int
        Row of the cell.

    Returns
    -------
    str
        The text without blanks at the edges; empty for an empty cell.
    """
    return excel.normalise_text(excel.cell_value(sheet, letter, row)).lower()


def check_head(sheet: Worksheet, layout: Layout, where: str) -> None:
    """Title in A1, price basis in A3, status of the accounts in the last header cell of row 3.

    Also checks the header of every column that is read (row 7).

    Parameters
    ----------
    sheet : Worksheet
        The sheet of the version.
    layout : Layout
        Where the sheet holds what, and what it must say.
    where : str
        File and sheet, for the messages.

    Raises
    ------
    LayoutError
        If the title, the price basis, the status or a header is not the expected one.
    """
    if "geltender ordnung" not in text_of(sheet, "A", 1):
        raise LayoutError(f"{where}: A1 nennt nicht die geltende Ordnung")
    if layout.price_note not in text_of(sheet, "A", 3):
        raise LayoutError(f"{where}: A3 nennt nicht «{layout.price_note}»")
    status = [text_of(sheet, letter, 3) for letter in ("R", "X")]
    if layout.status not in status:
        raise LayoutError(f"{where}: Zeile 3 nennt nicht «{layout.status}»")
    for letter, header in layout.columns.values():
        if compact(text_of(sheet, letter, 7)) != compact(header.lower()):
            raise LayoutError(f"{where}: Kopf {letter}7 ist nicht «{header}»")


def compact(text: str) -> str:
    """A header without blanks and hyphens: «Umlage- ergebnis» and «Umlageergebnis» are one.

    Parameters
    ----------
    text : str
        The text of a header.

    Returns
    -------
    str
        The text without ``-`` and blanks, for comparing.
    """
    return text.replace("-", "").replace(" ", "")


def series_rows(sheet: Worksheet, layout: Layout, where: str) -> list[dict[str, object]]:
    """The four series from the year after the last actual year to 2025.

    Expenditure, revenue without capital income, pay-as-you-go result and fund. In a file that
    stores francs the cell is divided by ``MILLION`` and ``at`` says so.

    Parameters
    ----------
    sheet : Worksheet
        The sheet of the version.
    layout : Layout
        Where the sheet holds what.
    where : str
        File and sheet, for the messages.

    Returns
    -------
    list[dict[str, object]]
        One record per quantity and year; ``value`` in million francs at the price basis of the
        version.

    Raises
    ------
    LayoutError
        If a year in column A is not the expected one, a cell is not a number, or revenue minus
        expenditure differs from the pay-as-you-go result by more than one million francs.
    """
    rows: list[dict[str, object]] = []
    for year in range(layout.first_year + 1, LAST_YEAR + 1):
        row = layout.first_row + year - layout.first_year
        if excel.as_number(excel.cell_value(sheet, "A", row)) != year:
            raise LayoutError(f"{where}: A{row} ist nicht das Jahr {year}")
        values = {}
        for quantity, (letter, _) in layout.columns.items():
            value = excel.read_number(sheet, letter, row, where)
            values[quantity] = value / MILLION if layout.in_francs else value
            unit_note = ", in Franken, hier in Mio. Franken" if layout.in_francs else ""
            rows.append(
                {
                    "quantity": quantity,
                    "label": LABELS[quantity],
                    "vintage": str(layout.vintage),
                    "price_basis": layout.price_basis,
                    "scenario": "base",
                    "year": year,
                    "value": values[quantity],
                    "unit": "Mio. CHF",
                    "source_id": layout.source_id,
                    "at": f"Blatt «{layout.sheet}», Zelle {letter}{row} (Jahr {year}{unit_note})",
                }
            )
        gap = values["revenue_excl_capital_income"] - values["expenditure"]
        if abs(gap - values["pay_as_you_go_result"]) > 1:
            raise LayoutError(f"{where}, {year}: Einnahmen − Ausgaben ≠ Umlageergebnis")
    return rows


def assumption_rows(sheet: Worksheet, layout: Layout, where: str) -> list[dict[str, object]]:
    """The assumptions on the economy below the table, in percent per year.

    A column «ab <Jahr>» is written with that year; the value holds for the later years too.

    Parameters
    ----------
    sheet : Worksheet
        The sheet of the version.
    layout : Layout
        Where the sheet holds what; a layout without assumption rows gives no records.
    where : str
        File and sheet, for the messages.

    Returns
    -------
    list[dict[str, object]]
        One record per assumption and year column; ``value`` in percent per year.

    Raises
    ------
    LayoutError
        If the label «Jahr», a year or the label of a row is not as expected, or a cell is not a
        number.
    """
    year_row = layout.assumption_year_row
    if text_of(sheet, layout.assumption_label_column, year_row) != "jahr":
        raise LayoutError(f"{where}: {layout.assumption_label_column}{year_row} ist nicht «Jahr»")
    years: list[tuple[str, int, str]] = []
    for letter in layout.assumption_columns:
        label = text_of(sheet, letter, year_row)
        number = label.removeprefix("ab ").strip()
        if not number.isdigit():
            raise LayoutError(f"{where}: {letter}{year_row} ist kein Jahr («{label}»)")
        years.append((letter, int(number), label))
    rows: list[dict[str, object]] = []
    for quantity, (row, expected) in layout.assumption_rows.items():
        if text_of(sheet, layout.assumption_label_column, row) != expected.lower():
            raise LayoutError(f"{where}: Zeile {row} ist nicht «{expected}»")
        for letter, year, label in years:
            onwards = f", gilt {label}" if label.startswith("ab ") else ""
            rows.append(
                {
                    "quantity": quantity,
                    "label": f"{LABELS[quantity]} ({label})",
                    "vintage": str(layout.vintage),
                    "price_basis": PERCENT,
                    "scenario": "base",
                    "year": year,
                    "value": excel.read_number(sheet, letter, row, where),
                    "unit": "Prozent pro Jahr",
                    "source_id": layout.source_id,
                    "at": (
                        f"Blatt «{layout.sheet}», Zelle {letter}{row} (Annahmen über die "
                        f"wirtschaftliche Entwicklung, {expected}, Jahr {year}{onwards})"
                    ),
                }
            )
    return rows


def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Read every sheet of :data:`LAYOUTS` and check it.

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
        The reference values with the columns ``quantity``, ``label``, ``vintage``,
        ``price_basis``, ``scenario`` (``base``), ``year``, ``value``, ``unit`` (million
        francs or percent per year), ``source_id`` and ``at`` (sheet and cell, decision Q-1.7).

    Raises
    ------
    LayoutError
        If a sheet does not look as the module docstring says or the number of values differs
        from ``EXPECTED_VALUES``.
    ReferenceValueError
        If a source or its original file is missing.
    """
    rows: list[dict[str, object]] = []
    for layout in LAYOUTS:
        path = raw_file(registry, layout.source_id, repo_root)
        sheet = excel.get_sheet(excel.open_workbook(path), layout.sheet, path)
        where = f"{path.name}, Blatt «{layout.sheet}»"
        check_head(sheet, layout, where)
        rows += series_rows(sheet, layout, where)
        rows += assumption_rows(sheet, layout, where)
    if len(rows) != EXPECTED_VALUES:
        raise LayoutError(f"{len(rows)} Werte, erwartet {EXPECTED_VALUES}")
    return pd.DataFrame(rows)


if __name__ == "__main__":
    description = "Frühere Fassungen der Finanzperspektiven des BSV als Referenzwerte schreiben"
    sys.exit(run_reference_script(build, TARGET, EXTRA_COLUMNS, description))

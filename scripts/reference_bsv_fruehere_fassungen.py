"""Write the versions of the BSV financial perspectives before 2016 as reference values.

For the rest of the stochastic projection (decision L-4.3): reads the expenditure and the
contributions of the main series (current law at the time of publication) of the versions 2005
and 2008 to 2015 and writes
``validation/reference/bsv_finanzperspektiven_fruehere.csv``. The version 2005 stands in the
dispatch on the 11th revision of the AHV (``bbl_2006_1957``, PDF, page 2041 of the Federal
Gazette); the others are the Excel files of the BSV archive (originals only in
``data/raw-local/``, decision Q-1.5). Every line names its source and its place (column ``at``,
decisions Q-1.7 and Q-3.1); nothing is converted.

Per version (column ``vintage``, the year of the prices of the version):

* the expenditure («Ausgaben») and the contributions («Beiträge und Regress») of the last actual
  year (scenario ``actual``, at current prices) and of every later year of the table up to 2025,
  at the prices of the version (``price_basis`` «Preise <Jahr>»);
* the assumptions printed below the table, in percent per year (``price_basis`` «Prozent»):
  wages, structural change (from 2009 on) and prices. A column for several years («2011 - 2013»,
  «ab 2014») is written with its first year; the value holds until the next one.

Checks (``LayoutError`` if one fails): «geltende Ordnung» in the head, the price basis, the
status of the accounts, the date of the version, the years in column A, the labels of the
assumption rows, that every cell is a number, and the number of values.

Usage::

    uv run python scripts/reference_bsv_fruehere_fassungen.py          # write the CSV file
    uv run python scripts/reference_bsv_fruehere_fassungen.py --check  # only compare
"""

from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import NamedTuple

import pandas as pd
from openpyxl.worksheet.worksheet import Worksheet
from pypdf import PdfReader

from ahv_model import excel
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

TARGET = Path("validation/reference/bsv_finanzperspektiven_fruehere.csv")
EXTRA_COLUMNS = ("vintage", "price_basis")
LAST_YEAR = 2025
CURRENT = "laufende Preise"
PERCENT = "Prozent"
LABELS = {
    "expenditure": "Total Ausgaben",
    "contributions": "Beiträge der Versicherten und Arbeitgebenden und Regress",
    "wage_index_growth": "Lohnindex",
    "structural_change": "Strukturwandel",
    "inflation": "Preis",
}


class Layout(NamedTuple):
    """Where the main series of one Excel file stands.

    Attributes
    ----------
    vintage : int
        Year of the version and of its prices; the source is ``bsv_fp_<vintage>``.
    sheet : str
        Name of the sheet of the main scenario.
    head : dict[str, str]
        Cell -> text it must contain: current law, price basis, accounts, date of the version.
    contributions : str
        Column of the contributions; the expenditure stands in column B.
    first_row : int
        Row of the last actual year (``vintage`` − 1), column A.
    last_year : int
        Last year of the table that is read.
    year_row : int
        Row with the years of the assumptions.
    columns : str
        Columns of the assumptions, one letter each.
    rows : dict[str, tuple[int, str]]
        Quantity -> (row, label in column A).
    """

    vintage: int
    sheet: str
    head: dict[str, str]
    contributions: str
    first_row: int
    last_year: int
    year_row: int
    columns: str
    rows: dict[str, tuple[int, str]]


def _rows(first: int, wage: str = "Lohnindex (SLI)") -> dict[str, tuple[int, str]]:
    """Wage, structural change and prices in three rows one below the other."""
    return {
        "wage_index_growth": (first, wage),
        "structural_change": (first + 1, "Strukturwandel"),
        "inflation": (first + 2, "Preis"),
    }


MIDDLE_2010 = "AHV_g.O A-17-2010_Str03"
LAYOUTS = (
    Layout(
        2008,
        "g.O",
        {
            "A1": "geltende Ordnung",
            "A3": "Abrechnung 2007 - Szenario A-00-2005",
            "M5": "zu Preisen von 2008",
            "M38": "13.6.2008",
            "B7": "Ausgaben",
            "E9": "Beiträge",
        },
        "E",
        13,
        2025,
        34,
        "BCD",
        {"wage_index_growth": (35, "Nominallohn"), "inflation": (36, "Preis")},
    ),
    Layout(
        2009,
        "g.O mittleres Szenario",
        {
            "E1": "Geltende Ordnung",
            "A3": "Abrechnung 2008 - Szenario A-00-2005",
            "L5": "zu Preisen von 2009",
            "L38": "17.6.2009",
            "B7": "Ausgaben",
            "C9": "Beiträge",
        },
        "C",
        14,
        2025,
        34,
        "BCDE",
        _rows(35),
    ),
    Layout(
        2010,
        "g.O mittleres Szenario",
        {
            "E1": "Geltende Ordnung",
            "A3": "Abrechnung 2009 - Szenario A-00-2005",
            "M5": "zu Preisen von 2010",
            "M43": "30.3.2010",
            "B7": "Ausgaben",
            "C9": "Beiträge",
        },
        "C",
        14,
        2025,
        39,
        "BCDE",
        _rows(40),
    ),
    Layout(
        2011,
        MIDDLE_2010,
        {
            "E1": "Geltende Ordnung",
            "O1": "mittel",
            "A38": "Abrechnung 2010 - Szenario A-17-2010",
            "O5": "zu Preisen von 2011",
            "O43": "4.5.2011",
            "B7": "Ausgaben",
            "C9": "Beiträge",
        },
        "C",
        14,
        2025,
        39,
        "BCDEFG",
        _rows(40),
    ),
    Layout(
        2012,
        MIDDLE_2010,
        {
            "E1": "Geltende Ordnung",
            "O1": "mittel",
            "A37": "Abrechnung 2011 - Szenario A-17-2010",
            "O5": "zu Preisen von 2012",
            "O42": "13.4.2012",
            "B7": "Ausgaben",
            "C9": "Beiträge",
        },
        "C",
        14,
        2025,
        38,
        "BCDEFG",
        _rows(39),
    ),
    Layout(
        2013,
        MIDDLE_2010,
        {
            "E1": "Geltende Ordnung",
            "O1": "mittel",
            "A34": "Abrechnung 2012 - Szenario A-17-2010",
            "O5": "zu Preisen von 2013",
            "O40": "30.4.2013",
            "B7": "Ausgaben",
            "C9": "Beiträge",
        },
        "C",
        14,
        2025,
        36,
        "BCDEFG",
        _rows(37),
    ),
    Layout(
        2014,
        "AHV_gO_Abr13_A17_d",
        {
            "A1": "geltende Ordnung",
            "A44": "Abrechnung 2013 - Szenario A-17-2010",
            "O4": "zu Preisen von 2014",
            "O50": "6.5.2014",
            "B6": "Ausgaben",
            "D8": "Beiträge",
        },
        "D",
        14,
        2025,
        46,
        "DEFGHI",
        _rows(47, "Lohnindex"),
    ),
    Layout(
        2015,
        "AHV_Abr14_gO_Sz2015_d",
        {
            "U1": "Geltende Ordnung",
            "A34": "Abrechnung 2014 - Szenario A-00-2015 BFS",
            "U3": "zu Preisen von 2015",
            "U40": "22.06.2015",
            "B5": "Ausgaben",
            "E7": "Beiträge",
        },
        "E",
        11,
        2025,
        36,
        "DEFGHIJ",
        _rows(37, "Lohnindex"),
    ),
)
DISPATCH = "bbl_2006_1957"
DISPATCH_VINTAGE = 2005
DISPATCH_PAGE, DISPATCH_PRINTED = 85, 2041
DISPATCH_YEARS = (2004, 2020)
DISPATCH_HEAD = (
    "AHV-Finanzhaushalt geltende Ordnung Anhangtabelle 1",
    "Abrechnung 2004, Basisszenario",
    "Beträge in Millionen Franken zu Preisen von 2005",
    "Jahr 2005 2006 2007 bis 2009 ab 2010",
)
DISPATCH_ROW = re.compile(r"^(20\d\d) (\d\d \d{3}) (\d\d \d{3}) ", re.MULTILINE)
"""A row of the table: year, expenditure, contributions (thousands separated by a blank)."""
DISPATCH_COLUMNS = (
    ("expenditure", "Ausgaben geltende Ordnung"),
    ("contributions", "Beiträge und Regress"),
)
DISPATCH_ASSUMPTIONS = {"wage_index_growth": "Nominallohn", "inflation": "Preis"}
EXPECTED_VALUES = 2 * (17 + 19 + 18 + 17 + 16 + 15 + 14 + 13 + 12) + (
    2 * (4 + 3) + 3 * (4 + 4 + 6 + 6 + 6 + 6 + 7)
)


def first_year(label: str) -> int:
    """The first year of a column of the assumptions: «2010», «2011 - 2013» or «ab 2014»."""
    found = re.fullmatch(r"(?:ab )?(20\d\d)(?: ?- ?20\d\d)?", label.strip().lower())
    if found is None:
        raise LayoutError(f"«{label}» ist kein Jahr der Annahmen")
    return int(found.group(1))


def percent(value: object, where: str) -> float:
    """A number of the assumptions; some files store it as text with a decimal comma."""
    number = excel.as_number(value.replace(",", ".") if isinstance(value, str) else value)
    if number is None and isinstance(value, str):
        try:
            number = float(value.strip().replace(",", "."))
        except ValueError:
            number = None
    if number is None:
        raise LayoutError(f"{where} ist keine Zahl")
    return number


def _line(
    quantity: str, vintage: int, year: int, value: float, source_id: str, at: str, actual: bool
) -> dict[str, object]:
    """One line of the file; the last actual year stands at current prices."""
    money = quantity in ("expenditure", "contributions")
    basis = (CURRENT if actual else f"Preise {vintage}") if money else PERCENT
    return {
        "quantity": quantity,
        "label": LABELS[quantity],
        "vintage": str(vintage),
        "price_basis": basis,
        "scenario": "actual" if actual else "base",
        "year": year,
        "value": value,
        "unit": "Mio. CHF" if money else "Prozent pro Jahr",
        "source_id": source_id,
        "at": at,
    }


def excel_rows(sheet: Worksheet, layout: Layout, where: str) -> list[dict[str, object]]:
    """Money and assumptions of one version, with the checks of the module docstring."""
    source_id = f"bsv_fp_{layout.vintage}"
    for cell, expected in layout.head.items():
        text = excel.normalise_text(sheet[cell].value)
        if expected.lower() not in " ".join(text.split()).lower():
            raise LayoutError(f"{where}: {cell} nennt nicht «{expected}»")
    rows = []
    start = layout.vintage - 1
    for year in range(start, layout.last_year + 1):
        row = layout.first_row + year - start
        if excel.as_number(excel.cell_value(sheet, "A", row)) != year:
            raise LayoutError(f"{where}: A{row} ist nicht das Jahr {year}")
        for quantity, letter in (("expenditure", "B"), ("contributions", layout.contributions)):
            value = excel.read_number(sheet, letter, row, where)
            at = f"Blatt «{layout.sheet}», Zelle {letter}{row} (Jahr {year})"
            rows.append(_line(quantity, layout.vintage, year, value, source_id, at, year == start))
    for quantity, (row, label) in layout.rows.items():
        if excel.normalise_text(excel.cell_value(sheet, "A", row)) != label:
            raise LayoutError(f"{where}: A{row} ist nicht «{label}»")
        for letter in layout.columns:
            years = excel.normalise_text(excel.cell_value(sheet, letter, layout.year_row))
            value = percent(excel.cell_value(sheet, letter, row), f"{where}: Zelle {letter}{row}")
            at = f"Blatt «{layout.sheet}», Zelle {letter}{row} (Annahmen, {label}, {years})"
            rows.append(
                _line(quantity, layout.vintage, first_year(years), value, source_id, at, False)
            )
    return rows


def dispatch_rows(path: Path) -> list[dict[str, object]]:
    """Money and assumptions of the version 2005 from annex table 1 of the dispatch."""
    text = PdfReader(path).pages[DISPATCH_PAGE - 1].extract_text()
    text = "\n".join(" ".join(line.split()) for line in text.splitlines())
    for expected in DISPATCH_HEAD:
        if expected not in text:
            raise LayoutError(f"{path.name}: S. {DISPATCH_PRINTED} nennt nicht «{expected}»")
    found = {
        int(year): [float(value.replace(" ", "")) for value in values]
        for year, *values in DISPATCH_ROW.findall(text)
    }
    first, last = DISPATCH_YEARS
    if sorted(found) != list(range(first, last + 1)):
        raise LayoutError(f"{path.name}: Tabelle nicht für {first}–{last}")
    place = f"BBl 2006 S. {DISPATCH_PRINTED} (PDF-S. {DISPATCH_PAGE}), Anhangtabelle 1"
    rows = [
        _line(
            quantity,
            DISPATCH_VINTAGE,
            year,
            value,
            DISPATCH,
            f"{place}, Spalte «{column}», Jahr {year}",
            year == first,
        )
        for year, values in found.items()
        for (quantity, column), value in zip(DISPATCH_COLUMNS, values, strict=True)
    ]
    for quantity, label in DISPATCH_ASSUMPTIONS.items():
        line = re.search(rf"^{label} ((?:\d,\d ?){{4}})$", text, re.MULTILINE)
        if line is None:
            raise LayoutError(f"{path.name}: Annahme «{label}» nicht gefunden")
        for year, value in zip((2005, 2006, 2007, 2010), line.group(1).split(), strict=True):
            at = f"{place}, Annahmen, {label}, Jahr {year}"
            number = percent(value, at)
            rows.append(_line(quantity, DISPATCH_VINTAGE, year, number, DISPATCH, at, False))
    return rows


def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Read the dispatch and every sheet of :data:`LAYOUTS` and check them."""
    rows = dispatch_rows(raw_file(registry, DISPATCH, repo_root))
    for layout in LAYOUTS:
        path = raw_file(registry, f"bsv_fp_{layout.vintage}", repo_root)
        sheet = excel.get_sheet(excel.open_workbook(path), layout.sheet, path)
        rows += excel_rows(sheet, layout, f"{path.name}, Blatt «{layout.sheet}»")
    if len(rows) != EXPECTED_VALUES:
        raise LayoutError(f"{len(rows)} Werte, erwartet {EXPECTED_VALUES}")
    return pd.DataFrame(rows)


if __name__ == "__main__":
    description = "Fassungen der Finanzperspektiven des BSV vor 2016 als Referenzwerte schreiben"
    sys.exit(run_reference_script(build, TARGET, EXTRA_COLUMNS, description))

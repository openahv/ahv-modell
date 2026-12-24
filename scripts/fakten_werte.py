"""Write the official figures behind the charts of the platform as small tables.

A chart of ``web/fakten/`` shows official figures or a simple ratio of them. This script reads the
original files (``data/raw/``, for the BSV ``data/raw-local/``, decision Q-1.5) and writes
one table per subject into ``web/fakten/werte/``. The tables have the format of
``validation/reference/`` (``src/ahv_model/reference.py``): every value names its source and the
cell it stands in, so the build of the website needs no Excel file and every reader finds the
original of a number.

The script stops with a ``LayoutError`` instead of writing a wrong number: it looks up the years in
the header, compares the text at the start of every row it reads and expects a value in every year
unless the office marks it as missing («…»). The offices write «–» where there was nothing to pay;
that is a zero and is written as one.

Usage (exit code 0 = ok, 1 = error or a file differs from the result of the script)::

    uv run python scripts/fakten_werte.py                   # write every table
    uv run python scripts/fakten_werte.py bip preise        # only these
    uv run python scripts/fakten_werte.py --check           # only compare
"""

from __future__ import annotations

import argparse
import importlib.util
import io
import re
import sys
from collections.abc import Callable, Iterable, Iterator, Mapping
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from types import ModuleType

import numpy as np
import pandas as pd
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet
from pypdf import PdfReader

from ahv_model import paths
from ahv_model.chart_sources import load_chart_sources, raw_file
from ahv_model.excel import get_sheet, normalise_text, open_workbook
from ahv_model.px import PxTable, read_px
from ahv_model.reference import LayoutError, load_reference, reference_csv
from ahv_model.sources import SourceRegistry

TARGET = Path("web/fakten/werte")
FIRST, LAST = 1948, 2025
"""Years the charts show: from the start of the AHV to the last observed year."""
HORIZON = 2055
"""Last year of the scenarios of the BFS of 2025."""

NOTHING = {"–", "-", "—"}
"""What the offices write where there was nothing: a value of exactly zero."""
MISSING = {"…", "...", ""}
"""What they write where a figure exists but is not known."""


@dataclass(frozen=True)
class Line:
    """One row of a wide table (one column per year)."""

    quantity: str
    label: str
    """Name in the table of this script."""
    row: int
    text: str
    """Beginning of the text that must stand at the start of this row."""


# --------------------------------------------------------------------------------------
# Reading wide Excel tables
# --------------------------------------------------------------------------------------


def years_of(sheet: Worksheet, row: int, where: str) -> dict[int, str]:
    """Year -> column letter. A digit after the year is the mark of a footnote («20259»)."""
    found: dict[int, str] = {}
    for cell in next(sheet.iter_rows(min_row=row, max_row=row)):
        match = re.fullmatch(r"((?:19|20)\d\d)(?:\d|\*)?", normalise_text(cell.value))
        if match and cell.column is not None:
            year = int(match[1])
            if year in found:
                raise LayoutError(f"{where}: das Jahr {year} steht zweimal in Zeile {row}")
            found[year] = get_column_letter(cell.column)
    return found


def read_wide(
    sheet: Worksheet,
    lines: Iterable[Line],
    *,
    where: str,
    header: int,
    label_column: str,
    unit: str,
    source: str,
    years: range,
    factor: float = 1.0,
) -> Iterator[dict[str, object]]:
    """The values of some rows of a sheet with one column per year."""
    columns = years_of(sheet, header, where)
    for line in lines:
        text = normalise_text(sheet[f"{label_column}{line.row}"].value)
        if not text.lower().startswith(line.text.lower()):
            raise LayoutError(
                f"{where}, Zeile {line.row}: «{line.text}» erwartet, gefunden «{text}»"
            )
        for year in years:
            if year not in columns:
                continue
            cell = f"{columns[year]}{line.row}"
            value = sheet[cell].value
            note = ""
            if isinstance(value, str) or value is None:
                mark = normalise_text(value)
                if mark in MISSING:
                    continue
                if mark not in NOTHING:
                    raise LayoutError(f"{where}, Zelle {cell}: «{mark}» ist keine Zahl")
                value, note = 0.0, " («–», also nichts)"
            yield {
                "quantity": line.quantity,
                "label": line.label,
                "scenario": "actual",
                "year": year,
                "value": float(value) * factor,
                "unit": unit,
                "source_id": source,
                "at": f"Blatt «{sheet.title}», Zelle {cell}{note}",
            }


@dataclass(frozen=True)
class Tall:
    """A sheet with one row per year: the years in column A, the values in one other column."""

    quantity: str
    label: str
    unit: str
    source: str
    column: str = "B"
    heading: tuple[str, str] = ("", "")
    """A cell and the beginning of the text that must stand in it."""


def read_tall(
    sheet: Worksheet, tall: Tall, where: str, years: range
) -> Iterator[dict[str, object]]:
    """The values of a sheet with one row per year."""
    cell, text = tall.heading
    if not (found := normalise_text(sheet[cell].value)).startswith(text):
        raise LayoutError(f"{where}, Zelle {cell}: «{text}» erwartet, gefunden «{found}»")
    for number in range(1, sheet.max_row + 1):
        year = re.fullmatch(r"(\d{4})(?: ?\d\))?", normalise_text(sheet[f"A{number}"].value))
        value = sheet[f"{tall.column}{number}"].value
        if not year or int(year[1]) not in years or not isinstance(value, int | float):
            continue
        yield {
            "quantity": tall.quantity,
            "label": tall.label,
            "scenario": "actual",
            "year": int(year[1]),
            "value": float(value),
            "unit": tall.unit,
            "source_id": tall.source,
            "at": f"Blatt «{sheet.title}», Zelle {tall.column}{number} (Jahr {year[1]})",
        }


@cache
def text_of_pages(path: Path) -> tuple[str, ...]:
    """The text of every page of a PDF; reading a long one takes half a minute."""
    return tuple(page.extract_text() for page in PdfReader(path).pages)


def pdf_pages(registry: SourceRegistry, root: Path, source: str) -> list[str]:
    """The text of every page of an original in PDF."""
    return list(text_of_pages(raw_file(registry, source, root)))


def workbook_sheets(
    registry: SourceRegistry, root: Path, source: str, sheets: Iterable[str]
) -> Iterator[tuple[Worksheet, str]]:
    """The named sheets of the original file of a source, each with a text for messages."""
    path = raw_file(registry, source, root)
    workbook = open_workbook(path)
    for name in sheets:
        yield get_sheet(workbook, name, path), f"{path.name}, Blatt «{name}»"


def complete(rows: Iterable[dict[str, object]], years: Iterable[int], where: str) -> pd.DataFrame:
    """The rows as a table; every quantity must have a value in each of the years."""
    frame = pd.DataFrame(rows)
    wanted = set(years)
    for quantity, group in frame.groupby("quantity"):
        gone = sorted(wanted - set(group["year"]))
        if gone:
            raise LayoutError(f"{where}: «{quantity}» fehlt in den Jahren {gone}")
    return frame


# --------------------------------------------------------------------------------------
# The tables, one function per source
# --------------------------------------------------------------------------------------

EVERY_YEAR = range(FIRST, LAST + 1)


def ahv_finanzen(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Operating account of the AHV of the BFS, million francs at current prices."""
    source = "bfs_ahv_finanzen"
    lines = [
        Line("expenditure", "Total Ausgaben", 16, "Total Ausgaben"),
        Line("revenue_total", "Total Einnahmen", 8, "Total Einnahmen"),
        Line("investment_result", "Anlageergebnis", 22, "Anlageergebnis"),
        Line("pay_as_you_go_result", "Umlageergebnis", 25, "Umlageergebnis"),
        Line("fund", "Kapital am Jahresende", 29, "Kapital"),
    ]
    sheets = ("1948-1979", "1980-1989", "1990-1999", "2000-2009", "2010-2019", "2020-2025")
    rows = [
        entry
        for sheet, where in workbook_sheets(registry, root, source, sheets)
        for entry in read_wide(
            sheet,
            lines,
            where=where,
            header=5,
            label_column="A",
            unit="Mio. CHF",
            source=source,
            years=EVERY_YEAR,
        )
    ]
    return complete(rows, EVERY_YEAR, source)


def bip(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Gross domestic product at current prices, million francs."""
    source = "bfs_bip_lange_serie"
    tall = Tall(
        "gdp",
        "Bruttoinlandprodukt zu laufenden Preisen",
        "Mio. CHF",
        source,
        heading=("B4", "BIP zu laufenden Preisen, in Millionen Franken"),
    )
    rows = [
        entry
        for sheet, where in workbook_sheets(registry, root, source, ["BIP, lange Serie"])
        for entry in read_tall(sheet, tall, where, EVERY_YEAR)
    ]
    return complete(rows, EVERY_YEAR, source)


def bsv_rows(
    registry: SourceRegistry,
    root: Path,
    source: str,
    sheet_name: str,
    lines: list[Line],
    *,
    header: int,
    label_column: str,
    unit: str,
    years: range = EVERY_YEAR,
    factor: float = 1.0,
) -> list[dict[str, object]]:
    """Rows of one sheet of the statistics of the BSV (originals only on this computer)."""
    return [
        entry
        for sheet, where in workbook_sheets(registry, root, source, [sheet_name])
        for entry in read_wide(
            sheet,
            lines,
            where=where,
            header=header,
            label_column=label_column,
            unit=unit,
            source=source,
            years=years,
            factor=factor,
        )
    ]


def ahv_einnahmen(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Where the revenue of the AHV comes from, without the result of the fund (table AHV 2.2)."""
    lines = [
        Line("contributions", "Beiträge der Versicherten und Arbeitgebenden", 4, "Beiträge Vers"),
        Line("federal", "Bund", 6, "Bund"),
        Line("vat", "Mehrwertsteuer", 11, "Mehrwertsteuer"),
        Line("casinos", "Spielbankenabgabe", 12, "Spielbankenabgabe"),
        Line("cantons", "Kantone", 13, "Kantone"),
        Line("other", "Übrige Einnahmen", 14, "Übrige Einnahmen"),
        Line("revenue", "Einnahmen ohne Anlageertrag", 19, "Einnahmen (Umlageergebnis)"),
    ]
    source = "bsv_svs_2026_ahv_finanzen"
    rows = bsv_rows(
        registry,
        root,
        source,
        "AHV_AVS_2.2",
        lines,
        header=3,
        label_column="B",
        unit="Mio. CHF",
    )
    table = complete(rows, EVERY_YEAR, source)
    wide = table.pivot(index="year", columns="quantity", values="value")
    parts = wide[["contributions", "federal", "vat", "casinos", "cantons", "other"]].sum(axis=1)
    if (worst := (parts - wide["revenue"]).abs().max()) > 0.01:
        raise LayoutError(f"{source}: die Teile ergeben nicht das Ganze (Differenz {worst:.3f})")
    return table


def beitragszahlende(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """People who pay contributions to the AHV (table VW 3), missing in some early years."""
    lines = [Line("contributors", "AHV-Beitragszahlende", 9, "AHV-Beitragszahlende")]
    rows = bsv_rows(
        registry,
        root,
        "bsv_svs_2026_rahmendaten",
        "VW_EC_3",
        lines,
        header=2,
        label_column="C",
        unit="Tausend Personen",
    )
    return pd.DataFrame(rows)


def altersrenten(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """People with an old-age pension in Switzerland and abroad (table AHV 3.3)."""
    lines = [Line("pensioners", "Altersrenten, Beziehende", 6, "Altersrenten, Beziehende")]
    rows = bsv_rows(
        registry,
        root,
        "bsv_svs_2026_ahv_beziehende",
        "AHV_AVS_3.3",
        lines,
        header=3,
        label_column="B",
        unit="Personen",
    )
    return pd.DataFrame(rows)


def rentenhoehe(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Smallest and largest full old-age pension per month (table AHV 5.1), 2027 by ordinance."""
    lines = [
        Line("minimum", "Altersrente, Minimum", 4, "Minimum"),
        Line("maximum", "Altersrente, Maximum", 5, "Maximum"),
    ]
    years = range(FIRST, LAST + 2)
    source = "bsv_svs_2026_ahv_renten_entwicklung"
    rows = bsv_rows(
        registry,
        root,
        source,
        "AHV_AVS_5.1",
        lines,
        header=2,
        label_column="B",
        unit="Franken pro Monat",
        years=years,
    )
    ordinance = "rentenanpassung_2027"
    text = normalise_text(" ".join(pdf_pages(registry, root, ordinance)))
    match = re.search(
        r"Mindestbetrag der vollen Altersrente .{0,60} wird auf (\d{4}) Franken", text
    )
    if match is None:
        raise LayoutError(f"{ordinance}: Art. 3 nennt keinen Mindestbetrag")
    place = "Art. 3 Abs. 1"
    double = f"{place}, verdoppelt nach Art. 34 Abs. 3 AHVG"
    for line, factor, at in ((lines[0], 1, place), (lines[1], 2, double)):
        rows.append(
            {
                "quantity": line.quantity,
                "label": line.label,
                "scenario": "actual",
                "year": 2027,
                "value": float(match[1]) * factor,
                "unit": "Franken pro Monat",
                "source_id": ordinance,
                "at": at,
            }
        )
    return complete(rows, range(FIRST, 2028), source)


def preise(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Consumer prices, mean of each year, June 1914 = 100."""
    source = "bfs_lik_indexierungstabellen"
    tall = Tall(
        "consumer_prices",
        "Landesindex der Konsumentenpreise, Jahresmittel",
        "Index, Juni 1914 = 100",
        source,
        heading=("B4", "1914-06-01"),
    )
    rows = [
        entry
        for sheet, where in workbook_sheets(registry, root, source, ["Index_y"])
        for entry in read_tall(sheet, tall, where, EVERY_YEAR)
    ]
    return complete(rows, EVERY_YEAR, source)


def loehne(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Nominal wages, June 1939 = 100: the series the index of the pensions rests on."""
    source = "bfs_lohnindex_t39"
    tall = Tall(
        "nominal_wages",
        "Nominallohnindex, Total",
        "Index, 1939 = 100",
        source,
        heading=("B7", "Index (basis 1939 = 100)"),
    )
    sheets = ("1942-1975", "1976-2009", "2010-2025")
    rows = [
        entry
        for sheet, where in workbook_sheets(registry, root, source, sheets)
        for entry in read_tall(sheet, tall, where, EVERY_YEAR)
    ]
    return complete(rows, EVERY_YEAR, source)


def geburtenziffer(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Children per woman since 1900, and how many it takes to replace a generation.

    The series of the BFS begins in 1876, our tables in 1900. The chart says «as few as never since
    1876» and «always more than three before», so the script stops if that is not true.
    """
    source = "bfs_geburtenziffer_seit_1876"
    columns = [
        Tall(
            "births_per_woman",
            "Zusammengefasste Geburtenziffer",
            "Kinder je Frau",
            source,
            heading=("B2", "Durchschnittliche Kinderzahl je Frau"),
        ),
        Tall(
            "births_to_replace",
            "Kinder je Frau, die es für den Ersatz der Elterngeneration braucht",
            "Kinder je Frau",
            source,
            column="C",
            heading=("C2", "Ersatz der Elterngeneration"),
        ),
    ]
    years = range(1876, LAST + 1)
    rows = [
        entry
        for sheet, where in workbook_sheets(registry, root, source, ["su-d-01.04.01.02.10"])
        for tall in columns
        for entry in read_tall(sheet, tall, where, years)
    ]
    table = complete(rows, years, source)
    left_out = table["year"] < 1900
    if table.loc[left_out & (table["quantity"] == "births_per_woman"), "value"].min() <= 3:
        raise LayoutError(f"{source}: vor 1900 waren es in einem Jahr drei Kinder oder weniger")
    return table.loc[~left_out]


SEXES = {
    "men": ("Männer", "Mann", "bfs_lebenserwartung_alter_maenner", "su-d-01.04.02.03.02"),
    "women": ("Frauen", "Frau", "bfs_lebenserwartung_alter_frauen", "su-d-01.04.02.03.03"),
}
"""Quantity -> name, name in the cube of the BFS, source of the yearly table and its sheet."""

SEAM = 0.25
"""Largest difference in years between the two sources of the life expectancy where they overlap.
The yearly table is rounded to one decimal, the life tables are smoothed."""


def lebenserwartung_65(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Years a person of 65 has left: until 1980 from the life tables, then from the yearly table.

    The BFS publishes the yearly table from 1981 on. Before a value is written the two sources are
    compared in every year both have.
    """
    tables = "bfs_periodensterbetafeln_2023"
    cube = read_px(raw_file(registry, tables, root))
    rows: list[dict[str, object]] = []
    for quantity, (name, sex, source, sheet_name) in SEXES.items():
        label = f"Weitere Lebensjahre im Alter 65, {name}"
        yearly = bsv_rows(
            registry,
            root,
            source,
            sheet_name,
            [Line(quantity, label, 68, "65")],
            header=2,
            label_column="A",
            unit="Jahre",
        )
        first = min(int(str(row["year"])) for row in yearly)

        def left(year: int, sex: str = sex) -> float:
            choice = {
                "Jahr": str(year),
                "Geschlecht": sex,
                "Alter": "65 Jahre",
                "Beobachtungseinheit": "Lebenserwartung (ex)",
            }
            return float(cube.select(choice))

        for row in yearly:
            year, value = int(str(row["year"])), float(str(row["value"]))
            if year <= 2022 and abs(left(year) - value) > SEAM:
                raise LayoutError(f"{source}: {year} weicht von «{tables}» ab ({left(year):.2f})")
        rows += [
            {
                "quantity": quantity,
                "label": label,
                "scenario": "actual",
                "year": year,
                "value": left(year),
                "unit": "Jahre",
                "source_id": tables,
                "at": f"Würfel px-x-0102020300_102: Jahr «{year}», Geschlecht «{sex}», "
                "Alter «65 Jahre», Beobachtungseinheit «Lebenserwartung (ex)»",
            }
            for year in range(FIRST, first)
        ]
        rows += yearly
    return complete(rows, EVERY_YEAR, tables)


RATE_LINE = re.compile(r"(?m)^(?P<when>\d{4}|7\.75\*) (?P<rate>\d,\d) \d,\d ")
"""A line of the PDF with a new rate for employees: year (or month and year), rate, rate of the
self-employed. In the other lines the first column is empty, so two blanks follow the year."""


def beitragssatz(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Contribution rate of the AHV for employees, both halves together, whenever it changed."""
    source = "bsv_beitragssaetze_seit_1948"
    pages = pdf_pages(registry, root, source)
    if "1975 war das Inkrafttreten im Juli" not in pages[0]:
        raise LayoutError(f"{source}: die Fussnote zum Juli 1975 fehlt")
    rows: list[dict[str, object]] = []
    found = [(n, match) for n, text in enumerate(pages, 1) for match in RATE_LINE.finditer(text)]
    for page, match in found:
        mid = match["when"] == "7.75*"
        rows.append(
            {
                "quantity": "employee_rate",
                "label": "AHV-Beitragssatz für Angestellte, beide Hälften",
                "scenario": "actual",
                "year": 1975 if mid else int(match["when"]),
                "month": 7 if mid else 1,
                "value": float(match["rate"].replace(",", ".")),
                "unit": "Prozent des Lohns",
                "source_id": source,
                "at": f"S. {page}, Zeile «{match['when']}», Spalte «AHV U»",
            }
        )
    expected = [1948, 1969, 1973, 1975, 2020]
    if [row["year"] for row in rows] != expected:
        raise LayoutError(f"{source}: Änderungen {[row['year'] for row in rows]} statt {expected}")
    return pd.DataFrame(rows)


AGES = {
    "under_20": ("0 bis 19 Jahre", range(20)),
    "from_20_to_64": ("20 bis 64 Jahre", range(20, 65)),
    "from_65": ("65 Jahre und älter", range(65, 130)),
    "age_20": ("20 Jahre", range(20, 21)),
    "age_65": ("65 Jahre", range(65, 66)),
}
"""Groups of ages the charts show -> name and single ages. The last age means «and older»."""


def age_of(name: str) -> int | None:
    """The age a value of the dimension «Alter» stands for, ``None`` for totals and groups."""
    match = re.fullmatch(r"(\d+) Jahre?(?: und mehr| oder mehr| und älter)?", name.strip())
    return int(match[1]) if match else None


def by_age(
    table: PxTable, fixed: dict[str, str], dimension: str, where: str
) -> dict[str, tuple[float, str]]:
    """Sum of each group of :data:`AGES` for one choice of all other dimensions."""
    names = table.dimensions[dimension]
    ages = {age: place for place, name in enumerate(names) if (age := age_of(name)) is not None}
    if sorted(ages) != list(range(len(ages))) or len(ages) < 99:
        raise LayoutError(f"{where}: die Einzelalter sind nicht lückenlos")
    values = table.select(fixed)
    if not isinstance(values, np.ndarray):
        raise LayoutError(f"{where}: die Auswahl trifft nur eine Zahl")
    return {
        key: (float(sum(values[ages[a]] for a in group if a in ages)), text)
        for key, (text, group) in AGES.items()
    }


def bevoelkerung(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Permanent resident population on 31 December by groups of ages, 1948 to 2025."""
    source = "bfs_staendige_wohnbevoelkerung_alter"
    table = read_px(raw_file(registry, source, root))
    years, sex, age = table.dimensions
    total = table.dimensions[sex][0]
    rows: list[dict[str, object]] = []
    for year in EVERY_YEAR:
        groups = by_age(table, {years: str(year), sex: total}, age, source)
        for key, (value, text) in groups.items():
            rows.append(
                {
                    "quantity": key,
                    "label": f"Ständige Wohnbevölkerung am 31. Dezember, {text}",
                    "scenario": "actual",
                    "year": year,
                    "value": value,
                    "unit": "Personen",
                    "source_id": source,
                    "at": f"Würfel px-x-0102030000_101: Jahr «{year}», Geschlecht «{total}», "
                    f"Summe der Einzelalter ({text})",
                }
            )
    return complete(rows, EVERY_YEAR, source)


SCENARIOS = {
    "base": "Referenzszenario A-00-2025",
    "low": "'tiefes' Szenario C-00-2025",
    "high": "'hohes' Szenario B-00-2025",
}
"""Our names of the scenarios -> those of the BFS."""


def bevoelkerung_szenarien(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """The same groups of ages in the scenarios of the BFS, 2026 to 2055."""
    source = "bfs_szenarien_2025_einzelalter"
    table = read_px(raw_file(registry, source, root))
    years = range(LAST + 1, HORIZON + 1)
    rows: list[dict[str, object]] = []
    for scenario, name in SCENARIOS.items():
        for year in years:
            choice = {
                "Szenario-Variante": name,
                "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total",
                "Geschlecht": "Geschlecht - Total",
                "Jahr": str(year),
                "Beobachtungseinheit": "Bevölkerungsstand am 31. Dezember",
            }
            for key, (value, text) in by_age(table, choice, "Alter", source).items():
                rows.append(
                    {
                        "quantity": key,
                        "label": f"Ständige Wohnbevölkerung am 31. Dezember, {text}",
                        "scenario": scenario,
                        "year": year,
                        "value": value,
                        "unit": "Personen",
                        "source_id": source,
                        "at": f"Würfel px-x-0104000000_102: Szenario-Variante «{name}», "
                        f"Jahr «{year}», Stand am 31. Dezember, Summe der Einzelalter ({text})",
                    }
                )
    return complete(rows, years, source)


RESIDENCE = {
    "home_men": ("Altersrenten an Männer in der Schweiz", 4, "Schweiz", "Männer"),
    "home_women": ("Altersrenten an Frauen in der Schweiz", 5, "Schweiz", "Frauen"),
    "abroad_men": ("Altersrenten an Männer im Ausland", 18, "Ausland", "Männer"),
    "abroad_women": ("Altersrenten an Frauen im Ausland", 19, "Ausland", "Frauen"),
}
"""Quantity -> name, row, residence and sex in the long series of the BSV."""


def altersrenten_wohnsitz(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Old-age pensions in December by residence, 1948 to 2025 without 1970 to 1974."""
    source = "bsv_ahv_renten_seit_1948"
    rows: list[dict[str, object]] = []
    for sheet, where in workbook_sheets(registry, root, source, ["1"]):
        for quantity, (label, number, residence, sex) in RESIDENCE.items():
            kind = (
                normalise_text(sheet[f"C{number}"].value),
                normalise_text(sheet[f"D{number}"].value),
            )
            if kind != ("Altersrente", sex):
                raise LayoutError(f"{where}, Zeile {number}: Altersrente {sex} erwartet, {kind}")
            line = Line(quantity, label, number, residence)
            rows += read_wide(
                sheet,
                [line],
                where=where,
                header=3,
                label_column="A",
                unit="Renten",
                source=source,
                years=EVERY_YEAR,
            )
    return complete(rows, set(EVERY_YEAR) - set(range(1970, 1975)), source)


ABROAD = {
    "count_total": ("Altersrenten, alle", "Anzahl Renten", "Wohnsitzstaat - Total", "Total"),
    "count_home": ("Altersrenten in der Schweiz", "Anzahl Renten", "Schweiz", "Total"),
    "count_abroad": ("Altersrenten im Ausland", "Anzahl Renten", "Ausland", "Total"),
    "count_abroad_swiss": (
        "Altersrenten an Schweizerinnen und Schweizer im Ausland",
        "Anzahl Renten",
        "Ausland",
        "Schweiz",
    ),
    "sum_total": (
        "Rentensumme, alle",
        "Rentensumme in tausend Franken",
        "Wohnsitzstaat - Total",
        "Total",
    ),
    "sum_home": (
        "Rentensumme in der Schweiz",
        "Rentensumme in tausend Franken",
        "Schweiz",
        "Total",
    ),
    "sum_abroad": ("Rentensumme im Ausland", "Rentensumme in tausend Franken", "Ausland", "Total"),
}
"""Quantity -> name, what the cube counts, residence and nationality."""


def altersrenten_ausland(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Number and sum of the old-age pensions of December by residence, since 2001."""
    source = "bfs_ahv_renten_wohnsitz_staatsangehoerigkeit"
    cube = read_px(raw_file(registry, source, root))
    years = range(2001, LAST + 1)
    rows: list[dict[str, object]] = []
    for quantity, (label, unit, residence, nation) in ABROAD.items():
        nationality = "Staatsangehörigkeit - Total" if nation == "Total" else nation
        for year in years:
            choice = {
                "Beobachtungseinheit": unit,
                "Rententyp": "Altersrente",
                "Wohnsitzstaat (Kategorie)": residence,
                "Staatsangehörigkeit (Kategorie)": nationality,
                "Geschlecht": "Geschlecht - Total",
                "Jahr": str(year),
            }
            rows.append(
                {
                    "quantity": quantity,
                    "label": label,
                    "scenario": "actual",
                    "year": year,
                    "value": float(cube.select(choice)),
                    "unit": "Renten" if unit == "Anzahl Renten" else "Tausend CHF im Dezember",
                    "source_id": source,
                    "at": f"Würfel px-x-1305000000_101: «{unit}», Altersrente, Wohnsitz "
                    f"«{residence}», «{nationality}», Jahr «{year}»",
                }
            )
    return complete(rows, years, source)


ACTIVITY = {
    "65plus": ("65 Jahre und älter", {"all": 33, "men": 80, "women": 127}),
    "15_64": ("15-64 Jahre", {"all": 37, "men": 84, "women": 131}),
}
"""Age group -> text in the first column and the row of each sex (part «Total» of each block)."""


def erwerbsquoten(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Share of an age group that works or looks for work, 2010 to 2025, also in full-time posts."""
    rows: list[dict[str, object]] = []
    years = range(2010, LAST + 1)
    names = {"all": "alle", "men": "Männer", "women": "Frauen"}
    for prefix, source, kind in (
        ("rate", "bfs_sake_erwerbsquoten", "Erwerbsquote"),
        ("fte", "bfs_sake_erwerbsquoten_vzae", "Erwerbsquote in Vollzeitäquivalenten"),
    ):
        for sheet, where in workbook_sheets(registry, root, source, ["Alter_Jahreswerte"]):
            for block, cell in (("men", "A52"), ("women", "A99")):
                if normalise_text(sheet[cell].value) != names[block]:
                    raise LayoutError(f"{where}, Zelle {cell}: «{names[block]}» erwartet")
            for group, (text, places) in ACTIVITY.items():
                for sex, number in places.items():
                    total = max(
                        n
                        for n in range(1, number)
                        if normalise_text(sheet[f"A{n}"].value) == "Total"
                    )
                    if number - total > 12:
                        raise LayoutError(f"{where}, Zeile {number}: nicht im Teil «Total»")
                    line = Line(
                        f"{prefix}_{sex}_{group}", f"{kind}, {names[sex]}, {text}", number, text
                    )
                    rows += read_wide(
                        sheet,
                        [line],
                        where=where,
                        header=5,
                        label_column="A",
                        unit="Prozent",
                        source=source,
                        years=years,
                    )
    return complete(rows, years, "erwerbsquoten")


def ueberlebende_65(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """How many of 100 000 newborns reach 65 with the mortality of one year, 1876 to 2022.

    From 2023 on the life tables of the BFS are projections, so they are left out.
    """
    source = "bfs_periodensterbetafeln_2023"
    cube = read_px(raw_file(registry, source, root))
    years = range(1876, 2023)
    rows: list[dict[str, object]] = []
    for quantity, sex, name in (("men", "Mann", "Männer"), ("women", "Frau", "Frauen")):
        for year in years:
            choice = {
                "Jahr": str(year),
                "Geschlecht": sex,
                "Alter": "0 Jahre",
                "Beobachtungseinheit": "Überlebende (Sx)",
            }
            if cube.select(choice) != 100_000:
                raise LayoutError(f"{source}: {year} beginnt nicht mit 100 000 Geborenen")
            rows.append(
                {
                    "quantity": quantity,
                    "label": f"Überlebende bis 65 von 100 000 Geborenen, {name}",
                    "scenario": "actual",
                    "year": year,
                    "value": float(cube.select({**choice, "Alter": "65 Jahre"})),
                    "unit": "Personen",
                    "source_id": source,
                    "at": f"Würfel px-x-0102020300_102: Jahr «{year}», Geschlecht «{sex}», "
                    "Alter «65 Jahre», Beobachtungseinheit «Überlebende (Sx)»",
                }
            )
    return complete(rows, years, source)


def geburten_todesfaelle(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Live births and deaths of the permanent resident population, 1861 to 2025."""
    source = "bfs_bilanz_wohnbevoelkerung"
    years = range(1861, LAST + 1)
    columns = (("births", "Lebendgeburten", "C", "Lebend"), ("deaths", "Todesfälle", "D", "Todes"))
    rows: list[dict[str, object]] = []
    for sheet, where in workbook_sheets(registry, root, source, ["su-d-01.02.04.05"]):
        for quantity, label, column, heading in columns:
            if not normalise_text(sheet[f"{column}3"].value).startswith(heading):
                raise LayoutError(f"{where}, Zelle {column}3: «{heading}» erwartet")
            for number in range(6, sheet.max_row + 1):
                # The year 2010 carries the number of a footnote: «2010 7».
                year = re.fullmatch(r"(\d{4})(?: ?7)?", normalise_text(sheet[f"A{number}"].value))
                value = sheet[f"{column}{number}"].value
                if not year or int(year[1]) not in years or not isinstance(value, int | float):
                    continue
                rows.append(
                    {
                        "quantity": quantity,
                        "label": label,
                        "scenario": "actual",
                        "year": int(year[1]),
                        "value": float(value),
                        "unit": "Personen",
                        "source_id": source,
                        "at": f"Blatt «{sheet.title}», Zelle {column}{number} (Jahr {year[1]})",
                    }
                )
    return complete(rows, years, source)


LONG_AGES = {
    "total": ("alle Alter", 0),
    "under_20": ("0 bis 19 Jahre", 0),
    "from_65": ("65 Jahre und älter", 65),
    "from_80": ("80 Jahre und älter", 80),
}
"""Groups of the long series -> name and youngest age; «under_20» ends at 19."""


def bevoelkerung_lang(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Permanent resident population on 31 December since 1860, for the long charts on ages."""
    source = "bfs_staendige_wohnbevoelkerung_alter"
    table = read_px(raw_file(registry, source, root))
    year_name, sex, age = table.dimensions
    total = table.dimensions[sex][0]
    names = table.dimensions[age]
    ages = {a: place for place, name in enumerate(names) if (a := age_of(name)) is not None}
    if sorted(ages) != list(range(len(ages))) or len(ages) < 99:
        raise LayoutError(f"{source}: die Einzelalter sind nicht lückenlos")
    years = range(1860, LAST + 1)
    rows: list[dict[str, object]] = []
    for year in years:
        values = table.select({year_name: str(year), sex: total})
        if not isinstance(values, np.ndarray):
            raise LayoutError(f"{source}: die Auswahl trifft nur eine Zahl")
        for key, (text, youngest) in LONG_AGES.items():
            oldest = 19 if key == "under_20" else len(ages)
            rows.append(
                {
                    "quantity": key,
                    "label": f"Ständige Wohnbevölkerung am 31. Dezember, {text}",
                    "scenario": "actual",
                    "year": year,
                    "value": float(
                        sum(values[p] for a, p in ages.items() if youngest <= a <= oldest)
                    ),
                    "unit": "Personen",
                    "source_id": source,
                    "at": f"Würfel px-x-0102030000_101: Jahr «{year}», Geschlecht «{total}», "
                    f"Summe der Einzelalter ({text})",
                }
            )
    return complete(rows, years, source)


MOVES = {
    "immigration": ("Einwanderung", "B", "B2", "Einwanderung"),
    "emigration": ("Auswanderung", "E", "E2", "Auswanderung"),
    "immigration_swiss": ("Einwanderung von Schweizerinnen und Schweizern", "C", "C3", "Schweizer"),
    "emigration_swiss": ("Auswanderung von Schweizerinnen und Schweizern", "F", "F3", "Schweizer"),
}
"""Quantity -> name, column of the values, cell and text of the heading."""


def wanderung(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Moves into and out of Switzerland of the permanent resident population, since 1981."""
    source = "bfs_wanderung_staatsangehoerigkeit"
    years = range(1981, LAST + 1)
    rows: list[dict[str, object]] = []
    for sheet, where in workbook_sheets(registry, root, source, ["su-d-01.05.04.01.01"]):
        for quantity, (label, column, cell, heading) in MOVES.items():
            if not normalise_text(sheet[cell].value).startswith(heading):
                raise LayoutError(f"{where}, Zelle {cell}: «{heading}» erwartet")
            for number in range(4, sheet.max_row + 1):
                # The year 2011 carries the number of a footnote: «2011 2».
                year = re.fullmatch(r"(\d{4})(?: ?2)?", normalise_text(sheet[f"A{number}"].value))
                value = sheet[f"{column}{number}"].value
                if not year or int(year[1]) not in years or not isinstance(value, int | float):
                    continue
                rows.append(
                    {
                        "quantity": quantity,
                        "label": label,
                        "scenario": "actual",
                        "year": int(year[1]),
                        "value": float(value),
                        "unit": "Personen",
                        "source_id": source,
                        "at": f"Blatt «{sheet.title}», Zelle {column}{number} (Jahr {year[1]})",
                    }
                )
    return complete(rows, years, source)


def rentenalter_steps(registry: SourceRegistry, root: Path) -> list[tuple[str, int, float, str]]:
    """Every change of the ordinary retirement age: (sex, year, age, place), table AHV 4.1.

    The table of the SVS gives 1948, 2000 and 2024 to 2028. The years of the earlier changes for
    women stand in the text on the same page, which the script compares word for word.
    """
    source = "bsv_svs_2026"
    pages = pdf_pages(registry, root, source)
    found = [
        (n, text) for n, text in enumerate(pages, 1) if "Entwicklung des Referenzalters" in text
    ]
    if len(found) != 1:
        raise LayoutError(f"{source}: die Tabelle AHV 4.1 steht nicht auf genau einer Seite")
    page, text = found[0]
    flat = normalise_text(text.replace("-\n", "").replace("\n", " "))
    flat = re.sub(r"\s+", " ", flat)
    expected = (
        "1948 2000 2024 2025 2026 2027 2028",
        "Männer 65 65 65 65 65 65 65",
        "Frauen 65 62 64 64,25 64,50 64,75 65",
        "1957 auf 63 und 1964 auf 62",
        "(2001: 63 Jahre, 2005: 64 Jahre)",
    )
    for piece in expected:
        if piece not in flat:
            raise LayoutError(f"{source}, S. {page}: «{piece}» erwartet")
    table = f"S. {page}, Tabelle AHV 4.1, «Ordentliches Referenzalter»"
    words = f"S. {page}, Text zum Referenzalter"
    women: tuple[tuple[int, float, str], ...] = (
        (1948, 65, table),
        (1957, 63, words),
        (1964, 62, words),
        (2001, 63, words),
        (2005, 64, words),
        (2025, 64.25, table),
        (2026, 64.5, table),
        (2027, 64.75, table),
        (2028, 65, table),
    )
    men: tuple[tuple[int, float, str], ...] = ((1948, 65, table), (2028, 65, table))
    by_sex = {"men": men, "women": women}
    return [(sex, year, age, at) for sex, rows in by_sex.items() for year, age, at in rows]


def rentenalter(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Ordinary retirement age (since 2024 «Referenzalter») of men and women since 1948."""
    names = {"men": "Männer", "women": "Frauen"}
    return pd.DataFrame(
        {
            "quantity": sex,
            "label": f"Ordentliches Rentenalter, {names[sex]}",
            "scenario": "actual",
            "year": year,
            "value": float(age),
            "unit": "Jahre",
            "source_id": "bsv_svs_2026",
            "at": place,
        }
        for sex, year, age, place in rentenalter_steps(registry, root)
    )


def jahre_ab_rentenalter(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Years left at the ordinary retirement age of each year, with the mortality of that year.

    Until 1980 from the life tables, then from the yearly tables, as in :func:`lebenserwartung_65`.
    An age between two birthdays (women 2025: 64,25) is interpolated between the two.
    """
    tables = "bfs_periodensterbetafeln_2023"
    cube = read_px(raw_file(registry, tables, root))
    steps = rentenalter_steps(registry, root)
    rows: list[dict[str, object]] = []
    for quantity, (name, sex, source, sheet_name) in SEXES.items():
        label = f"Weitere Lebensjahre ab dem ordentlichen Rentenalter, {name}"
        yearly: dict[int, dict[int, dict[str, object]]] = {}
        for age in range(62, 66):
            line = Line(quantity, label, age + 3, str(age))
            found = bsv_rows(
                registry, root, source, sheet_name, [line], header=2, label_column="A", unit="Jahre"
            )
            yearly[age] = {int(str(row["year"])): row for row in found}
        first = min(yearly[65])

        def left(year: int, age: int, sex: str = sex) -> float:
            choice = {
                "Jahr": str(year),
                "Geschlecht": sex,
                "Alter": f"{age} Jahre",
                "Beobachtungseinheit": "Lebenserwartung (ex)",
            }
            return float(cube.select(choice))

        for year in EVERY_YEAR:
            age = max((y, a) for who, y, a, _ in steps if who == quantity and y <= year)[1]
            low = int(age)
            share = age - low
            ages = [(low, 1 - share)] + ([(low + 1, share)] if share else [])
            total = 0.0
            places = []
            for one, weight in ages:
                if year >= first:
                    row = yearly[one][year]
                    value = float(str(row["value"]))
                    if year <= 2022 and abs(left(year, one) - value) > SEAM:
                        raise LayoutError(f"{source}: {year}, Alter {one} weicht von «{tables}» ab")
                    places.append(str(row["at"]))
                else:
                    value = left(year, one)
                    places.append(
                        f"Würfel px-x-0102020300_102: Jahr «{year}», Geschlecht «{sex}», "
                        f"Alter «{one} Jahre», «Lebenserwartung (ex)»"
                    )
                total += weight * value
            note = " (dazwischen gerechnet)" if share else ""
            rows.append(
                {
                    "quantity": quantity,
                    "label": label,
                    "scenario": "actual",
                    "year": year,
                    "value": total,
                    "unit": "Jahre",
                    "source_id": source if year >= first else tables,
                    "at": f"Rentenalter {age:g}: " + " und ".join(places) + note,
                }
            )
    return complete(rows, EVERY_YEAR, tables)


# Change of a rate for employees: (key at the start of the line in the PDF, year, texts of the line,
# the new rates). The rates hold until the next change; the fourth value of the texts is the total.
SOCIAL_CHANGES: tuple[tuple[str, int, tuple[str, ...], dict[str, float]], ...] = (
    ("1948", 1948, ("4,0 4,0",), {"ahv": 4.0, "iv": 0.0, "eo": 0.0, "alv": 0.0}),
    ("1960", 1960, ("0,4 0,4", "4,8 4,8"), {"iv": 0.4, "eo": 0.4}),
    ("1968", 1968, ("0,5 0,5", "4,9 4,9"), {"iv": 0.5}),
    ("1969", 1969, ("5,2", "0,6 0,6", "6,2 5,6"), {"ahv": 5.2, "iv": 0.6}),
    ("1973", 1973, ("7,8 6,8", "0,8 0,8", "9,0 8,0"), {"ahv": 7.8, "iv": 0.8}),
    (
        "7.75*",
        1975,
        ("8,4 7,3", "1,0 1,0", "0,6 0,6", "10,0 8,9"),
        {"ahv": 8.4, "iv": 1.0, "eo": 0.6},
    ),
    ("4.77**", 1977, ("0,8", "10,8"), {"alv": 0.8}),
    ("1980", 1980, ("0,5", "10,5"), {"alv": 0.5}),
    ("1982", 1982, ("0,3", "10,3"), {"alv": 0.3}),
    ("1984", 1984, ("0,6", "10,6"), {"alv": 0.6}),
    ("1988", 1988, ("1,2 1,2", "0,5 0,5", "10,1 9,5", "10,7"), {"iv": 1.2, "eo": 0.5}),
    ("1990", 1990, ("0,4", "10,5"), {"alv": 0.4}),
    ("1993", 1993, ("2,0", "12,1"), {"alv": 2.0}),
    ("1995", 1995, ("1,4 1,4", "0,3 0,3", "3,0", "13,1"), {"iv": 1.4, "eo": 0.3, "alv": 3.0}),
    ("2003", 2003, ("2,5", "12,6"), {"alv": 2.5}),
    ("2004", 2004, ("2,0", "12,1"), {"alv": 2.0}),
    ("2011", 2011, ("0,5 0,5", "10,3", "2,2", "12,5"), {"eo": 0.5, "alv": 2.2}),
    ("2016", 2016, ("0,45 0,45", "10,25", "12,45"), {"eo": 0.45}),
    ("2020", 2020, ("8,7 8,1", "10,55", "12,75"), {"ahv": 8.7}),
    ("2021", 2021, ("0,5 0,5", "10,6", "12,8"), {"eo": 0.5}),
)
SOCIAL_SAME = {
    str(year)
    for year in (
        *(1951, 1957, 1962, 1964, 1979, 1986, 1992, 1994, 1996, 1998, 2000, 2005, 2007, 2009),
        *(2012, 2013, 2015, 2019, 2023, 2025, 2026),
    )
}
"""Rows that change no rate for employees, only the amounts for the self-employed."""
SOCIAL_NAMES = {"ahv": "AHV", "iv": "IV", "eo": "EO", "alv": "ALV"}


def lohnbeitraege(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Rates of AHV, IV, EO and ALV for employees, both halves, at the end of each year."""
    source = "bsv_beitragssaetze_seit_1948"
    pages = pdf_pages(registry, root, source)
    if "1975 war das Inkrafttreten im Juli" not in pages[0] or "148 200.–" not in pages[2]:
        raise LayoutError(f"{source}: die Fussnote zu 1975 oder der Höchstlohn der ALV fehlt")
    lines = {}
    for number, text in enumerate(pages[:2], 1):
        for line in text.splitlines():
            words = line.split()
            if words:
                lines.setdefault(words[0], (number, " " + " ".join(words) + " "))
    known = {key for key, *_ in SOCIAL_CHANGES} | SOCIAL_SAME
    if new := sorted(key for key in lines if key[0].isdigit() and key not in known):
        raise LayoutError(f"{source}: neue Zeilen {new}. Ändern sie einen Satz? Bitte eintragen")
    now: dict[str, float] = {}
    place: dict[str, str] = {}
    changes = {}
    for key, year, texts, rates in SOCIAL_CHANGES:
        page, line = lines.get(key, (0, ""))
        if not all(f" {text} " in line for text in texts):
            raise LayoutError(f"{source}: Zeile «{key}» lautet «{line.strip()}»")
        now.update(rates)
        for name in SOCIAL_NAMES:
            if name in rates:
                place[name] = f"S. {page}, Zeile «{key}», Spalte «{SOCIAL_NAMES[name]} U»"
        total = float(texts[-1].split()[0].replace(",", "."))
        if year > 1948 and abs(sum(now.values()) - total) > 1e-9:
            raise LayoutError(f"{source}: Zeile «{key}»: die Teile ergeben nicht {total}")
        changes[year] = (dict(now), dict(place))
    rows: list[dict[str, object]] = []
    for year in range(FIRST, LAST + 2):
        if year in changes:
            now, place = changes[year]
        for name, label in SOCIAL_NAMES.items():
            rows.append(
                {
                    "quantity": name,
                    "label": f"Beitragssatz {label} für Angestellte, beide Hälften, am Jahresende",
                    "scenario": "actual",
                    "year": year,
                    "value": now[name],
                    "unit": "Prozent des Lohns",
                    "source_id": source,
                    "at": place.get(name, f"S. 1, Spalte «{label}»: noch kein Eintrag"),
                }
            )
    return complete(rows, range(FIRST, LAST + 2), source)


VAT_STEPS = (
    ("standard_rate", 1995, 6.5, 2, "von 6,5 auf 7,5 Prozent"),
    ("standard_rate", 1999, 7.5, 2, "von 6,5 auf 7,5 Prozent"),
    ("standard_rate", 2001, 7.6, 2, "von 7,6 auf 8 Prozent"),
    ("standard_rate", 2011, 8.0, 2, "von 7,6 auf 8 Prozent"),
    ("standard_rate", 2018, 7.7, 2, "schliesslich auf 7,7 Prozent"),
    ("standard_rate", 2024, 8.1, 3, "um 0,4 Prozentpunkte auf 8,1 Prozent erfolgt 2024"),
    ("ahv_points", 1995, 0.0, 1, "in der Schweiz 1995 eingeführt"),
    ("ahv_points", 1999, 0.83, 2, "83 Prozent des Demografieprozents"),
    ("ahv_points", 2020, 1.0, 2, "ab 2020 das gesamte Demografieprozent direkt der AHV"),
    ("ahv_points", 2024, 1.4, 3, "1,4 Prozentpunkte der MwSt in die AHV"),
)
"""Quantity, year, value, page and text of the document of the BSV that says so."""


def mwst_saetze(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Standard rate of the VAT and the points that go straight to the AHV, from each change on."""
    source = "bsv_hintergrund_mwst_2026"
    pages = [" ".join(text.split()) for text in pdf_pages(registry, root, source)]
    names = {
        "standard_rate": "Mehrwertsteuer, Normalsatz",
        "ahv_points": "Prozentpunkte des Normalsatzes direkt für die AHV",
    }
    rows: list[dict[str, object]] = []
    for quantity, year, value, page, words in VAT_STEPS:
        if words not in pages[page - 1]:
            raise LayoutError(f"{source}, S. {page}: «{words}» erwartet")
        rows.append(
            {
                "quantity": quantity,
                "label": names[quantity],
                "scenario": "actual",
                "year": year,
                "value": value,
                "unit": "Prozent" if quantity == "standard_rate" else "Prozentpunkte",
                "source_id": source,
                "at": f"S. {page}, «{words}»",
            }
        )
    return pd.DataFrame(rows)


def ahv_ausgaben(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Expenditure of the AHV by kind, and the costs paid outside its account (table AHV 2.2)."""
    lines = [
        Line("ordinary_pensions", "Ordentliche Renten", 26, "Ordentliche Renten"),
        Line("extraordinary_pensions", "Ausserordentliche Renten", 27, "Ausserordentliche Renten"),
        Line("helplessness", "Hilflosenentschädigungen", 29, "Hilflosenentschädigungen"),
        Line("refunds", "Rückerstattungsforderungen, netto", 31, "Rückerstattungsforderungen"),
        Line("administration", "Verwaltungs- und Durchführungskosten", 44, "Verwaltungs"),
        Line("expenditure", "Ausgaben", 47, "Ausgaben"),
        Line(
            "external_administration", "Externe Verwaltungskosten", 55, "Externe Verwaltungskosten"
        ),
    ]
    source = "bsv_svs_2026_ahv_finanzen"
    rows = bsv_rows(
        registry, root, source, "AHV_AVS_2.2", lines, header=3, label_column="B", unit="Mio. CHF"
    )
    table = pd.DataFrame(rows)
    complete(
        [
            row
            for row in rows
            if row["quantity"] == "external_administration" and int(str(row["year"])) >= 2008
        ],
        range(2008, LAST + 1),
        source,
    )
    # The column «1.1.2025» holds 2024 once more, counted by the rules of 2025.
    for sheet, where in workbook_sheets(registry, root, source, ["AHV_AVS_2.2"]):
        columns = [
            str(c.coordinate).rstrip("0123456789")
            for c in sheet[3]
            if normalise_text(c.value) == "1.1.2025"
        ]
        if len(columns) != 1:
            raise LayoutError(f"{where}: die Spalte «1.1.2025» fehlt")
        external = table[(table["quantity"] == "external_administration") & (table["year"] == 2025)]
        if external["value"].tolist() != [sheet[f"{columns[0]}55"].value]:
            raise LayoutError(f"{where}: externe Kosten 2025 neu, verwaltungskosten.yaml anpassen")
        cell = f"{columns[0]}44"
        table.loc[len(table)] = {
            "quantity": "administration_new_rules",
            "label": "Verwaltungs- und Durchführungskosten nach den Regeln von 2025",
            "scenario": "actual",
            "year": 2024,
            "value": float(sheet[cell].value),
            "unit": "Mio. CHF",
            "source_id": source,
            "at": f"Blatt «{sheet.title}», Zelle {cell} (Spalte «1.1.2025»)",
        }
    return table


def rentensummen(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Sum of the pensions of one month by kind, 1975 to 2025 (March, January or December)."""
    source = "bfs_ahv_rentensummen"
    sheets = (
        ("1975-1989", range(1975, 1990)),
        ("1990-1999", range(1990, 2000)),
        ("2000-2009", range(2000, 2009)),
        ("Dezember 2009-2019", range(2009, 2020)),
        ("Dezember 2020-2025", range(2020, LAST + 1)),
    )
    wanted = (
        ("all", "Renten, Total", "Renten, Total"),
        ("old_age", "Alters- und Zusatzrenten", "Alters- und Zusatzrenten"),
        ("survivors", "Hinterlassenenrenten", "Hinterlassenenrenten"),
    )
    rows: list[dict[str, object]] = []
    for name, years in sheets:
        for sheet, where in workbook_sheets(registry, root, source, [name]):
            lines = []
            for quantity, label, text in wanted:
                number = next(
                    (
                        n
                        for n in range(1, sheet.max_row + 1)
                        if normalise_text(sheet[f"A{n}"].value).startswith(text)
                    ),
                    0,
                )
                lines.append(Line(quantity, label, number, text))
            # The header reads «1975 1)»: the digit names the month the sum is from.
            columns = {
                int(found[1]): str(cell.coordinate).rstrip("0123456789")
                for cell in sheet[5]
                if (found := re.match(r"(\d{4})", normalise_text(cell.value)))
            }
            for line in lines:
                if not line.row:
                    raise LayoutError(f"{where}: «{line.text}» fehlt")
                for year in years:
                    cell = f"{columns[year]}{line.row}"
                    if not isinstance(value := sheet[cell].value, int | float):
                        raise LayoutError(f"{where}, Zelle {cell}: «{value}» ist keine Zahl")
                    rows.append(
                        {
                            "quantity": line.quantity,
                            "label": line.label,
                            "scenario": "actual",
                            "year": year,
                            "value": float(value),
                            "unit": "Mio. CHF im Monat",
                            "source_id": source,
                            "at": f"Blatt «{sheet.title}», Zelle {cell}",
                        }
                    )
    table = complete(rows, range(1975, LAST + 1), source)
    wide = table.pivot(index="year", columns="quantity", values="value")
    if (worst := (wide["old_age"] + wide["survivors"] - wide["all"]).abs().max()) > 0.2:
        raise LayoutError(f"{source}: die Teile ergeben nicht das Ganze (Differenz {worst:.3f})")
    return table


def einkommen(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Income on which contributions to the AHV are paid (table VW 3), every year from 1960."""
    source = "bsv_svs_2026_rahmendaten"
    lines = [Line("ahv_income", "AHV-pflichtiges Einkommen", 11, "AHV-pflichtiges Einkommen")]
    years = range(1960, LAST + 1)
    rows = bsv_rows(
        registry,
        root,
        source,
        "VW_EC_3",
        lines,
        header=2,
        label_column="C",
        unit="Mio. CHF",
        years=years,
    )
    return complete(rows, years, source)


def durchschnittsrente(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Mean old-age pension in Switzerland in December by sex (AHV 3.3), without 1970 to 1974."""
    source = "bsv_svs_2026_ahv_beziehende"
    for sheet, where in workbook_sheets(registry, root, source, ["AHV_AVS_3.3"]):
        for cell, text in (
            ("B10", "Altersrenten in der Schweiz"),
            ("B11", "Frauen"),
            ("B14", "Männer"),
        ):
            if normalise_text(sheet[cell].value) != text:
                raise LayoutError(f"{where}, Zelle {cell}: «{text}» erwartet")
    lines = [
        Line("women", "Mittlere Altersrente in der Schweiz, Frauen", 13, "Monatsrente"),
        Line("men", "Mittlere Altersrente in der Schweiz, Männer", 16, "Monatsrente"),
    ]
    rows = bsv_rows(
        registry,
        root,
        source,
        "AHV_AVS_3.3",
        lines,
        header=3,
        label_column="B",
        unit="Franken pro Monat",
    )
    return complete(rows, set(EVERY_YEAR) - set(range(1970, 1975)), source)


def witwenrenten(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Widows' and widowers' pensions in December, in Switzerland and abroad together."""
    source = "bsv_ahv_renten_seit_1948"
    rows: list[dict[str, object]] = []
    for sheet, where in workbook_sheets(registry, root, source, ["1"]):
        for quantity, label, number, sex in (
            ("widows", "Witwenrenten", 41, "Frauen"),
            ("widowers", "Witwerrenten", 40, "Männer"),
        ):
            kind = tuple(normalise_text(sheet[f"{c}{number}"].value) for c in "BCD")
            if kind != ("Anzahl Renten", "Witwer/Witwe", sex):
                raise LayoutError(f"{where}, Zeile {number}: Witwer/Witwe {sex} erwartet, {kind}")
            line = Line(quantity, label, number, "Wohnsitzstaat - Total")
            rows += read_wide(
                sheet,
                [line],
                where=where,
                header=3,
                label_column="A",
                unit="Renten",
                source=source,
                years=EVERY_YEAR,
            )
        for quantity, label, number, sex in (
            ("widows_abroad", "Witwenrenten im Ausland", 27, "Frauen"),
            ("widowers_abroad", "Witwerrenten im Ausland", 26, "Männer"),
        ):
            kind = tuple(normalise_text(sheet[f"{c}{number}"].value) for c in "BCD")
            if kind != ("Anzahl Renten", "Witwer/Witwe", sex):
                raise LayoutError(f"{where}, Zeile {number}: Witwer/Witwe {sex} erwartet, {kind}")
            line = Line(quantity, label, number, "Ausland")
            rows += read_wide(
                sheet,
                [line],
                where=where,
                header=3,
                label_column="A",
                unit="Renten",
                source=source,
                years=EVERY_YEAR,
            )
    counted = set(EVERY_YEAR) - set(range(1970, 1975))
    since = {"widowers": 1997, "widowers_abroad": 1997}  # there were no such pensions before
    rows = [row for row in rows if int(str(row["year"])) >= since.get(str(row["quantity"]), FIRST)]
    for quantity in {str(row["quantity"]) for row in rows}:
        first = since.get(quantity, FIRST)
        part = [row for row in rows if row["quantity"] == quantity]
        complete(part, {year for year in counted if year >= first}, source)
    return pd.DataFrame(rows)


def rentenhoehe_verteilung(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """People by the amount of their old-age pension in Switzerland, December 2009 to 2025.

    Tables T8.1 and T8.2 count people whose spouse draws no pension of their own, T8.3 couples
    with two pensions. The last rows are the highest amount, what lies above it, and the total.
    """
    years = range(2009, LAST + 1)
    rows: list[dict[str, object]] = []
    highest: dict[int, float] = {}

    def add(source: str, sheet: Worksheet, quantity: str, label: str, cell: str) -> float:
        value = sheet[cell].value
        try:
            number = float(value)
        except (TypeError, ValueError):
            raise LayoutError(
                f"{source}, Blatt «{sheet.title}», Zelle {cell}: keine Zahl"
            ) from None
        unit = "Ehepaare" if quantity.startswith("couples") else "Personen"
        rows.append(
            {
                "quantity": quantity,
                "label": label,
                "scenario": "actual",
                "year": int(sheet.title),
                "value": number,
                "unit": "Franken pro Monat" if quantity.startswith("limit") else unit,
                "source_id": source,
                "at": f"Blatt «{sheet.title}», Zelle {cell}",
            }
        )
        return number

    for quantity, people, source, title in (
        ("men", "Männer", "bfs_ahv_t08_1_rentenhoehe_maenner", "T8.1 Männer, ohne Ehepartnerin"),
        ("women", "Frauen", "bfs_ahv_t08_2_rentenhoehe_frauen", "T8.2 Frauen, ohne Ehepartner"),
    ):
        for sheet, where in workbook_sheets(registry, root, source, map(str, years)):
            check_title(sheet, title, where)
            names = {number: normalise_text(sheet[f"A{number}"].value) for number in range(6, 31)}
            total = next(number for number, name in names.items() if name == "Total")
            top = float(names[total - 2])
            if top != 2 * float(names[7]) or not re.fullmatch(
                rf"(?:mehr als|>) ?{names[total - 2]}", names[total - 1]
            ):
                raise LayoutError(f"{where}: der Höchstbetrag steht nicht über dem Total")
            if highest.setdefault(int(sheet.title), top) != top:
                raise LayoutError(f"{where}: anderer Höchstbetrag als bei den Männern")
            if quantity == "men":
                add(source, sheet, "limit", "Höchstrente", f"A{total - 2}")
            counted = add(source, sheet, f"{quantity}_total", people, f"G{total}")
            label = f"{people} mit der Höchstrente"
            add(source, sheet, f"{quantity}_maximum", label, f"G{total - 2}")
            label = f"{people} mit mehr als der Höchstrente"
            add(source, sheet, f"{quantity}_above", label, f"G{total - 1}")
            if counted != sum(float(sheet[f"G{n}"].value or 0) for n in range(6, total)):
                raise LayoutError(f"{where}: die Klassen ergeben nicht das Total")

    source = "bfs_ahv_t08_3_rentenhoehe_ehepaare"
    for sheet, where in workbook_sheets(registry, root, source, map(str, years)):
        check_title(sheet, "T8.3 Ehepaare: beide Partner", where)
        heads = [normalise_text(sheet[cell].value) for cell in ("C4", "C5", "D5", "E4", "E5")]
        if heads != ["Mann: AV", "Frau: AV", "Frau: IV", "Mann: IV", "Frau: AV"]:
            raise LayoutError(f"{where}: andere Spalten: {heads}")
        counts = [n for n in range(6, 40) if sheet[f"B{n}"].value == "BezügerInnen"]
        # From 2020 to 2022 the amount stands one line below, next to the average of the men
        names = {
            n: normalise_text(sheet[f"A{n}"].value or sheet[f"A{n + 1}"].value) for n in counts
        }
        top, above, total = counts[-3:]
        if (
            float(names[top]) != 1.5 * highest[int(sheet.title)]
            or names[above] != f"mehr als {names[top]}"
            or names[total] != "Total"
        ):
            raise LayoutError(f"{where}: der Höchstbetrag steht nicht über dem Total")
        amount = top if sheet[f"A{top}"].value is not None else top + 1
        add(source, sheet, "limit_couples", "Höchstbetrag für Ehepaare", f"A{amount}")
        both = "Ehepaare mit zwei Altersrenten"
        counted = add(source, sheet, "couples_total", both, f"C{total}")
        add(source, sheet, "couples_maximum", f"{both}, genau der Höchstbetrag", f"C{top}")
        add(source, sheet, "couples_above", f"{both}, mehr als der Höchstbetrag", f"C{above}")
        add(source, sheet, "couples_man", "Ehepaare, er Altersrente, sie IV-Rente", f"D{total}")
        add(source, sheet, "couples_woman", "Ehepaare, er IV-Rente, sie Altersrente", f"E{total}")
        if counted != sum(float(sheet[f"C{n}"].value or 0) for n in counts[:-1]):
            raise LayoutError(f"{where}: die Klassen ergeben nicht das Total")
    return complete(rows, years, "T8.1 bis T8.3")


def check_title(sheet: Worksheet, text: str, where: str) -> None:
    """The title of a table must begin as expected and name the year of its sheet."""
    title = f"{normalise_text(sheet['A1'].value)} {normalise_text(sheet['A2'].value)}"
    if text not in title or sheet.title not in title:
        raise LayoutError(f"{where}: «{text}» und das Jahr erwartet, gefunden «{title}»")


def from_cube(
    registry: SourceRegistry,
    root: Path,
    source: str,
    cube_name: str,
    quantities: Mapping[str, tuple[str, str, dict[str, str]]],
    years: range,
) -> pd.DataFrame:
    """Some series of a cube of the BFS: quantity -> its label, its unit and what to hold."""
    cube = read_px(raw_file(registry, source, root))
    rows = [
        {
            "quantity": quantity,
            "label": label,
            "scenario": "actual",
            "year": year,
            "value": float(cube.select({**held, "Jahr": str(year)})),
            "unit": unit,
            "source_id": source,
            "at": f"Würfel {cube_name}: "
            + ", ".join(f"{name} «{value}»" for name, value in {**held, "Jahr": year}.items()),
        }
        for quantity, (label, unit, held) in quantities.items()
        for year in years
    ]
    return complete(rows, years, source)


def zusatzrenten(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Pensions for children and spouses of people with an old-age pension, since 2001."""
    kinds = {
        "father": ("Kinderrenten zur Rente des Vaters", "Zusatzrente für Kinder (Vater)"),
        "mother": ("Kinderrenten zur Rente der Mutter", "Zusatzrente für Kinder (Mutter)"),
        "spouse": ("Zusatzrenten für Ehepartner", "Zusatzrente für Ehepartner"),
    }
    homes = {"home": ("in der Schweiz", "Schweiz"), "abroad": ("im Ausland", "Ausland")}
    quantities = {
        f"{kind}_{home}": (
            f"{label} {place}",
            "Renten",
            {
                "Beobachtungseinheit": "Anzahl Renten",
                "Rententyp": kind_name,
                "Wohnsitzstaat (Kategorie)": state,
                "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total",
                "Geschlecht": "Geschlecht - Total",
            },
        )
        for kind, (label, kind_name) in kinds.items()
        for home, (place, state) in homes.items()
    }
    source = "bfs_ahv_renten_wohnsitz_staatsangehoerigkeit"
    years = range(2001, LAST + 1)
    return from_cube(registry, root, source, "px-x-1305000000_101", quantities, years)


def ergaenzungsleistungen_alter(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Share of the people with an old-age pension who draw supplementary benefits, by age."""
    quantities = {
        quantity: (
            f"Anteil mit EL zur Altersversicherung, {label}",
            "Prozent",
            {
                "Beobachtungseinheit": "Quote EL zur AV",
                "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total",
                "Geschlecht": "Geschlecht - Total",
                "Altersklasse": group,
            },
        )
        for quantity, (label, group) in {
            "from_65": ("65 bis 79 Jahre", "65-79 Jahre"),
            "from_80": ("80 Jahre und älter", ">=80 Jahre"),
            "all": ("alle", "Altersklasse - Total"),
        }.items()
    }
    years = range(2008, LAST + 1)
    source = "bfs_el_quote_alter"
    return from_cube(registry, root, source, "px-x-1305020000_105", quantities, years)


def hilflosenentschaedigung(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """People with a helplessness allowance of the AHV in December, by its degree."""
    total = "Hilflosigkeitsgrad - Total"
    people, francs = "Anzahl Bezüger/innen", "Summe der Leistungen in tausend Franken"
    quantities = {
        quantity: (
            label,
            "Personen" if what == people else "Tausend CHF im Dezember",
            {
                "Beobachtungseinheit": what,
                "Hilflosigkeitsgrad": degree,
                "Geschlecht": "Geschlecht - Total",
                "Altersklasse": "Altersklasse - Total",
            },
        )
        for quantity, (label, what, degree) in {
            "light": ("Hilflosenentschädigung leichten Grades", people, "Leicht"),
            "medium": ("Hilflosenentschädigung mittleren Grades", people, "Mittel"),
            "severe": ("Hilflosenentschädigung schweren Grades", people, "Schwer"),
            "all": ("Hilflosenentschädigungen, alle Grade", people, total),
            "sum": ("Summe der Hilflosenentschädigungen", francs, total),
        }.items()
    }
    years = range(2009, LAST + 1)
    source = "bfs_ahv_hilflosenentschaedigung_alter"
    return from_cube(registry, root, source, "px-x-1305000000_202", quantities, years)


def ergaenzungsleistungen(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """People with supplementary benefits to old-age insurance and their share (table EL 3.3).

    From 1998 on only: until 1997 the statistics count cases, a couple being one case.
    """
    source = "bsv_svs_2026_el_beziehende"
    years = range(1998, LAST + 1)
    rows: list[dict[str, object]] = []
    for quantity, label, number, column, unit, factor in (
        ("persons", "Personen mit EL zur Altersversicherung", 3, "D", "Personen", 1.0),
        (
            "share",
            "Personen mit EL in Prozent der Rentnerinnen und Rentner zur AV",
            7,
            "D",
            "Prozent",
            100.0,
        ),
    ):
        rows += bsv_rows(
            registry,
            root,
            source,
            "EL_PC_3.3",
            [Line(quantity, label, number, "zur AV")],
            header=2,
            label_column=column,
            unit=unit,
            years=years,
            factor=factor,
        )
    return complete(rows, years, source)


GRSV_YEARS = (1987, 1990, 2000, 2010, 2020, 2023, 2024)
"""Years the printed table GRSV 11 shows."""

GRSV_BRANCHES = {"ahv": "AHV", "bv": "BV", "kv": "KV", "iv": "IV"}


def sozialleistungen(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Social benefits paid by four social insurances (table GRSV 11), million francs."""
    source = "bsv_svs_2026"
    pages = pdf_pages(registry, root, source)
    found = [
        (n, text)
        for n, text in enumerate(pages, 1)
        if "Tabelle GRSV 11" in text and "Ausgabenstruktur" in text
    ]
    if len(found) != 1:
        raise LayoutError(f"{source}: die Tabelle GRSV 11 steht nicht auf genau einer Seite")
    page, text = found[0]
    block = [" ".join(line.split()) for line in text.splitlines()]
    heading = "In Millionen Franken " + " ".join(str(year) for year in GRSV_YEARS)
    if heading not in block or "Sozial leistungen" not in " ".join(block):
        raise LayoutError(f"{source}, S. {page}: «{heading}» erwartet")
    block = block[block.index(heading) + 1 :]
    rows: list[dict[str, object]] = []
    for quantity, name in GRSV_BRANCHES.items():
        line = next((line for line in block if line.startswith(f"{name} ")), "")
        values = re.fullmatch(rf"{name}((?: \d{{1,2}} \d{{3}}){{{len(GRSV_YEARS)}}})", line)
        if not values:
            raise LayoutError(f"{source}, S. {page}: die Zeile «{name}» lautet «{line}»")
        numbers = re.findall(r"(\d{1,2}) (\d{3})", values[1])
        for year, (thousands, rest) in zip(GRSV_YEARS, numbers, strict=True):
            if year in (1987, 2023):  # beside 1990 and 2024 they would only look like a trend
                continue
            rows.append(
                {
                    "quantity": quantity,
                    "label": f"Sozialleistungen der {name}",
                    "scenario": "actual",
                    "year": year,
                    "value": float(thousands + rest),
                    "unit": "Mio. CHF",
                    "source_id": source,
                    "at": f"S. {page}, Tabelle GRSV 11, Block «Sozialleistungen», "
                    f"Zeile «{name}», Spalte {year}",
                }
            )
    return pd.DataFrame(rows)


def reference_script(name: str) -> ModuleType:
    """One of the scripts that write ``validation/reference/``: it knows the layout of its files."""
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(f"{name}.py"))
    if spec is None or spec.loader is None:
        raise LayoutError(f"das Skript «{name}» fehlt")
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def bsv_fonds(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Fund, debt of the IV, expenditure and revenue in the scenarios of the BSV, 2025 to 2040.

    Variant «geltende Ordnung», constant prices of 2025, read from the original file.
    """
    reader = reference_script("reference_bsv_finanzperspektiven")
    source, _, price_basis, sheets, _ = reader.FILES[0]
    if source != "bsv_fp_2026_geltende_ordnung":
        raise LayoutError(f"{source}: die geltende Ordnung steht nicht an erster Stelle")
    main = [(letter, label, q, label, unit) for letter, q, label, unit in reader.MAIN_COLUMNS]
    records: list[dict[str, object]] = []
    for sheet, where in workbook_sheets(registry, root, source, sheets):
        reader.check_years(sheet, where)
        reader.check_price_note(sheet, price_basis, where)
        fixed = {"scenario": sheets[sheet.title], "source_id": source}
        records += reader.read_columns(sheet, where, 8, main, fixed)
    by_key = {(r["quantity"], r["scenario"], r["year"]): r for r in records}
    rows: list[dict[str, object]] = []
    for (quantity, scenario, year), record in by_key.items():
        if quantity not in ("fund", "expenditure", "revenue_excl_capital_income"):
            continue
        rows.append({**record, "unit": "Mio. CHF (Preise 2025)"})
        if quantity == "fund":
            rest = by_key[("fund_excl_iv_debt", scenario, year)]
            rows.append(
                {
                    **record,
                    "quantity": "iv_debt",
                    "label": "Schuld der IV (Kapital minus Kapital ohne IV-Schuld)",
                    "value": float(str(record["value"])) - float(str(rest["value"])),
                    "unit": "Mio. CHF (Preise 2025)",
                    "at": f"{record['at']} minus {rest['at']}",
                }
            )
    columns = ["quantity", "label", "scenario", "year", "value", "unit", "source_id", "at"]
    return pd.DataFrame(rows)[columns]


def dreizehnte_rente(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Cost of the 13th old-age pension, 2026 to 2040, constant prices of 2025.

    Only the variant «Finanzierung der 13. Altersrente» of the BSV shows the cost in a column of
    its own. Read from ``validation/reference/``; the script stops if the expenditure of this
    variant differs from that of the current law, which would mean another cost.
    """
    path = root / "validation/reference/bsv_finanzperspektiven_2026.csv"
    frame = load_reference(path)
    real = frame[(frame["price_basis"] == "konstante Preise 2025") & (frame["scenario"] == "base")]
    spent = real[real["quantity"] == "expenditure"].pivot(
        index="year", columns="variant", values="value"
    )
    if (spent["geltende_ordnung"] - spent["finanzierung_13_altersrente"]).abs().max() > 0.5:
        raise LayoutError("die Ausgaben der beiden Varianten des BSV sind verschieden")
    cost = real[
        (real["quantity"] == "thirteenth_pension_expenditure")
        & (real["variant"] == "finanzierung_13_altersrente")
        & (real["year"] >= 2026)
    ]
    rows = [
        {
            "quantity": "cost",
            "label": "13. Altersrente, Ausgaben",
            "scenario": "base",
            "year": int(row["year"]),
            "value": float(row["value"]),
            "unit": "Mio. CHF (Preise 2025)",
            "source_id": row["source_id"],
            "at": row["at"],
        }
        for row in cost.to_dict("records")
    ]
    return complete(rows, range(2026, 2041), "13. Altersrente")


VINTAGES = (2016, 2018, 2020, 2022)
"""Versions of the outlook of the BSV that are compared with what happened."""


def bsv_prognosen(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """Expenditure and pay-as-you-go result of four earlier outlooks of the BSV, until 2025.

    Each at its own price basis; only their ratio is comparable. The version is part of the name of
    the quantity.
    """
    reader = reference_script("reference_bsv_jahrgaenge")
    found: list[dict[str, object]] = []
    for layout in reader.LAYOUTS:
        if layout.vintage in VINTAGES and layout.price_basis != reader.CURRENT:
            for sheet, where in workbook_sheets(registry, root, layout.source_id, [layout.sheet]):
                reader.check_head(sheet, layout, where)
                found += reader.series_rows(sheet, layout, where)
    frame = pd.DataFrame(found)
    names = {"expenditure": "Ausgaben", "pay_as_you_go_result": "Umlageergebnis"}
    wanted = frame[frame["quantity"].isin(names)]
    rows = [
        {
            "quantity": f"{row['quantity']}_{row['vintage']}",
            "label": f"{names[row['quantity']]} nach den Finanzperspektiven {row['vintage']}",
            "scenario": "base",
            "year": int(row["year"]),
            "value": float(row["value"]),
            "unit": f"Mio. CHF ({row['price_basis']})",
            "source_id": row["source_id"],
            "at": row["at"],
        }
        for row in wanted.to_dict("records")
    ]
    table = pd.DataFrame(rows)
    for vintage in VINTAGES:
        for quantity in names:
            years = set(table.loc[table["quantity"] == f"{quantity}_{vintage}", "year"])
            if years != set(range(vintage, LAST + 1)):
                raise LayoutError(
                    f"Finanzperspektiven {vintage}: «{quantity}» hat die Jahre {sorted(years)}"
                )
    return table


OLD_SCENARIOS = {
    2015: ("bfs_szenarien_2015_einzelalter", "Referenzszenario A-00-2015", "Variable"),
    2020: ("bfs_szenarien_2020_einzelalter", "Referenzszenario A-00-2020", "Beobachtungseinheit"),
}
"""Year of publication -> source, name of the scenario, name of the dimension of the measure."""


def bevoelkerung_fruehere(registry: SourceRegistry, root: Path) -> pd.DataFrame:
    """People of 65 and older in the reference scenarios of 2015 and 2020, until 2025."""
    rows: list[dict[str, object]] = []
    for vintage, (source, name, measure) in OLD_SCENARIOS.items():
        table = read_px(raw_file(registry, source, root))
        for year in range(vintage, LAST + 1):
            choice = {
                "Szenario-Variante": name,
                "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total",
                "Geschlecht": "Geschlecht - Total",
                "Jahr": str(year),
                measure: "Bevölkerungsstand am 31. Dezember",
            }
            value, text = by_age(table, choice, "Alter", source)["from_65"]
            rows.append(
                {
                    "quantity": f"from_65_{vintage}",
                    "label": f"Personen ab 65 am 31. Dezember nach dem Szenario {vintage}",
                    "scenario": "base",
                    "year": year,
                    "value": value,
                    "unit": "Personen",
                    "source_id": source,
                    "at": f"Würfel px-x-0104000000_102: Szenario-Variante «{name}», Jahr «{year}», "
                    f"Stand am 31. Dezember, Summe der Einzelalter ({text})",
                }
            )
    return pd.DataFrame(rows)


TABLES: dict[str, Callable[[SourceRegistry, Path], pd.DataFrame]] = {
    "durchschnittsrente": durchschnittsrente,
    "witwenrenten": witwenrenten,
    "ergaenzungsleistungen": ergaenzungsleistungen,
    "sozialleistungen": sozialleistungen,
    "bsv_fonds": bsv_fonds,
    "dreizehnte_rente": dreizehnte_rente,
    "bsv_prognosen": bsv_prognosen,
    "bevoelkerung_fruehere": bevoelkerung_fruehere,
    "ahv_einnahmen": ahv_einnahmen,
    "ahv_ausgaben": ahv_ausgaben,
    "ahv_finanzen": ahv_finanzen,
    "altersrenten": altersrenten,
    "altersrenten_ausland": altersrenten_ausland,
    "altersrenten_wohnsitz": altersrenten_wohnsitz,
    "beitragssatz": beitragssatz,
    "beitragszahlende": beitragszahlende,
    "bevoelkerung": bevoelkerung,
    "bevoelkerung_lang": bevoelkerung_lang,
    "bevoelkerung_szenarien": bevoelkerung_szenarien,
    "bip": bip,
    "einkommen": einkommen,
    "erwerbsquoten": erwerbsquoten,
    "geburten_todesfaelle": geburten_todesfaelle,
    "geburtenziffer": geburtenziffer,
    "jahre_ab_rentenalter": jahre_ab_rentenalter,
    "lebenserwartung_65": lebenserwartung_65,
    "loehne": loehne,
    "mwst_saetze": mwst_saetze,
    "lohnbeitraege": lohnbeitraege,
    "preise": preise,
    "rentenalter": rentenalter,
    "rentenhoehe": rentenhoehe,
    "rentensummen": rentensummen,
    "rentenhoehe_verteilung": rentenhoehe_verteilung,
    "zusatzrenten": zusatzrenten,
    "ergaenzungsleistungen_alter": ergaenzungsleistungen_alter,
    "hilflosenentschaedigung": hilflosenentschaedigung,
    "ueberlebende_65": ueberlebende_65,
    "wanderung": wanderung,
}
"""Name of the file (without ``.csv``) -> the function that builds it."""

EXTRA_COLUMNS: dict[str, tuple[str, ...]] = {"beitragssatz": ("month",)}
"""Further columns of a table that belong to the key of a line."""


def table_text(name: str, registry: SourceRegistry, root: Path) -> str:
    """The text of one table, as it must stand in the repository."""
    return reference_csv(TABLES[name](registry, root), EXTRA_COLUMNS.get(name, ()))


def main(argv: list[str] | None = None) -> int:
    """Write the tables or compare them with the originals."""
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument("names", nargs="*", help="nur diese Tabellen (Standard: alle)")
    parser.add_argument("--check", action="store_true", help="nichts schreiben, nur vergleichen")
    arguments = parser.parse_args(argv)
    if unknown := set(arguments.names) - set(TABLES):
        print(f"FEHLER  diese Tabellen gibt es nicht: {', '.join(sorted(unknown))}")
        return 1
    registry = load_chart_sources()
    failed = False
    for name in arguments.names or TABLES:
        path = paths.REPO_ROOT / TARGET / f"{name}.csv"
        try:
            text = table_text(name, registry, paths.REPO_ROOT)
        except ValueError as error:
            print(f"FEHLER  {name}: {error}")
            failed = True
            continue
        count = text.count("\n") - 1
        if not arguments.check:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding="utf-8", newline="\n")
            print(f"geschrieben  {path.relative_to(paths.REPO_ROOT).as_posix()} ({count} Werte)")
        elif path.is_file() and path.read_bytes().decode("utf-8") == text:
            print(f"ok  {name} ist aktuell ({count} Werte)")
        else:
            print(f"FEHLER  {name} weicht vom Original ab. Neu schreiben ohne --check")
            failed = True
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())

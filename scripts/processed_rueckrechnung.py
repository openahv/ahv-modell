"""Start values of the back-calculation files, read again from the original files.

The five files ``parameters/scenarios/rueckrechnung_<year>.yaml`` (base years 2015, 2017, 2019, 2021
and 2023; Entscheid V-2.1, Entscheid V-2.5) hold start values for their base year. This script reads
each of them again from the file it comes from and compares it with the number in the scenario file
(relative tolerance 1e-9). It also checks that the location (``at``, Entscheid Q-1.7) of each start
value in the scenario file mentions the cell or the year that was read.

* **Operating account of the AHV** (expenditure, ordinary pensions, helplessness allowances, VAT,
  casino levy, other revenue, fund), old accounting, and **AHV income** (sheet «VW_EC_3», row 11),
  Mio. francs. Both BSV files lie only in ``data/raw-local/``. Their cells are in the reference
  files ``validation/reference/ahv_betriebsrechnung_detail_2015_2025.csv`` and
  ``validation/reference/ahv_einkommen_2014_2025.csv`` (one line per cell, with its address),
  which ``reference_bsv_ahv_finanzen_detail.py`` and ``reference_bsv_ahv_einkommen.py`` read from
  the originals. The script takes the BSV values from there, so it also runs where the originals
  are missing. The ordinary pensions are the ordinary pensions plus the repayment claims (net, as
  the new accounting books them; Entscheid V-2.3); the casino levy 2023 leaves out a one-off amount
  (Entscheid V-2.2).
* **Pensions of December** (source ``bfs_ahv_renten_wohnsitz_staatsangehoerigkeit`` and
  ``bfs_ahv_renten_alter``, cubes ``px-x-1305000000_101`` and ``_103``; numbers of pensions and
  sums in thousand francs per month): the early old-age pensions are the difference of the two
  cubes (the cube by age counts only pensions from age 65), the pensions abroad one cell, the
  survivor, child and spouse pension sums by part the sum of one or more cells.
* **Persons employed by residence status** (``bfs_ets_erwerbstaetige_aufenthaltsstatus``, sheet
  «Jahreswerte», in thousands, here in persons): short-term residents of the base year and the
  cross-border commuters from the base year to 2025.

Without an argument the script rewrites the numbers that differ (the ``value:`` and ``path:``
lines of the scenario files); comments, sources and rationale stay as they are. With ``--check`` it
only compares. Exit code 0 = all numbers equal, 1 = a difference, a location that does not name
what was read, or an original that cannot be read.

Usage::

    uv run python scripts/processed_rueckrechnung.py          # rewrite what differs
    uv run python scripts/processed_rueckrechnung.py --check  # only compare
"""

from __future__ import annotations

import argparse
import io
import math
import re
import sys
from pathlib import Path
from typing import Any, NamedTuple

import pandas as pd
from openpyxl.utils import get_column_letter

from ahv_model import paths
from ahv_model.excel import as_number, cell_value, get_sheet, normalise_text, open_workbook
from ahv_model.px import PxTable, read_px
from ahv_model.reference import LayoutError, load_reference, raw_file
from ahv_model.sources import SourceRegistry, load_sources
from ahv_model.yaml_io import read_yaml

BASE_YEARS = (2015, 2017, 2019, 2021, 2023)
"""Base years of the scenario files."""
LAST_YEAR = 2025
"""Last year of every back-calculation."""
RELATIVE_TOLERANCE = 1e-9
"""Relative difference up to which a number of a scenario file equals the original."""

ACCOUNTS_FILE = paths.REFERENCE_DIR / "ahv_betriebsrechnung_detail_2015_2025.csv"
"""Cells of the operating accounts of the AHV, Mio. francs."""
INCOME_FILE = paths.REFERENCE_DIR / "ahv_einkommen_2014_2025.csv"
"""Cells of the AHV income, Mio. francs."""
OLD_ACCOUNTING = "bis 2024"
ACCOUNT_ITEMS = {
    "expenditure_start": ("expenditure",),
    "ordinary_pensions_start": ("ordinary_pensions", "repayment_claims"),
    "helplessness_allowance_start": ("helplessness_allowances",),
    "vat_revenue_ahv_start": ("vat",),
    "casino_levy_start": ("casino_levy",),
    "other_revenue_start": ("regress",),
    "fund_start": ("fund",),
}
"""Start value -> the quantities of the reference file that make it up (their sum)."""
ONE_OFF = {(2023, "casino_levy_start"): 109.55}
"""One-off amounts, Mio. francs, that a start value leaves out of the account: the casino levy of
June 2023 (revision of the Financial Budget Act; compenswiss, annual report 2023, p. 47, note 14).
A one-off amount is no level that carries forward (Entscheid V-2.2)."""

EMPLOYED_SOURCE = "bfs_ets_erwerbstaetige_aufenthaltsstatus"
EMPLOYED_SHEET = "Jahreswerte"
EMPLOYED_YEAR_ROW = 3
EMPLOYED_ROWS = {  # start value -> (row, label that the row starts with); in thousands
    "short_term_residents_men": (29, "Kurzaufenthalter"),
    "short_term_residents_women": (42, "Kurzaufenthalterinnen"),
    "cross_border_commuters_men": (28, "Grenzgänger"),
    "cross_border_commuters_women": (41, "Grenzgängerinnen"),
}
THOUSAND = 1000
PATH_WIDTH = 110
"""Width, in characters, at which :func:`_written` wraps a path."""
PATH_INDENT = 11
"""Indentation of the continuation lines of a path, characters."""

BY_RESIDENCE = "bfs_ahv_renten_wohnsitz_staatsangehoerigkeit"
BY_AGE = "bfs_ahv_renten_alter"
NATIONALITY = ("Staatsangehörigkeit (Kategorie)", "Staatsangehörigkeit - Total")
UNITS = {"pensions": "Anzahl Renten", "sum": "Rentensumme in tausend Franken"}
SEXES = {"men": "Mann", "women": "Frau"}
ALL_PLACES, BOTH_SEXES = "Wohnsitzstaat - Total", "Geschlecht - Total"
WIDOWS = ("Witwer/Witwe",)
ORPHAN_TYPES = ("Waise (Vater)", "Waise (Mutter)", "Waise (doppelt)")
CHILD_TYPES = ("Zusatzrente für Kinder (Vater)", "Zusatzrente für Kinder (Mutter)")
SPOUSES = ("Zusatzrente für Ehepartner",)
OTHER_SUMS = {
    "widow_pension_sum_switzerland_start": (WIDOWS, "Schweiz", "Frau"),
    "widow_pension_sum_abroad_start": (WIDOWS, "Ausland", "Frau"),
    "widower_pension_sum_switzerland_start": (WIDOWS, "Schweiz", "Mann"),
    "widower_pension_sum_abroad_start": (WIDOWS, "Ausland", "Mann"),
    "orphan_pension_sum_start": (ORPHAN_TYPES, ALL_PLACES, BOTH_SEXES),
    "child_pension_sum_switzerland_start": (CHILD_TYPES, "Schweiz", BOTH_SEXES),
    "child_pension_sum_abroad_start": (CHILD_TYPES, "Ausland", BOTH_SEXES),
    "spouse_supplement_sum_start": (SPOUSES, ALL_PLACES, BOTH_SEXES),
}
"""Survivor, child and spouse pension sums by part (Entscheid C-2.1 to C-2.7): the pension types,
the residence and the sex of the cells; the start value is the sum of the cells."""


class Expected(NamedTuple):
    """What the original says for one start value.

    Attributes
    ----------
    value : float or dict of int to float
        The start value, or the path by year, in the unit of the scenario file.
    mentions : tuple of str
        Texts that the locations of the start value in the scenario file have to name.
    """

    value: float | dict[int, float]
    mentions: tuple[str, ...]


def scenario_file(year: int) -> Path:
    """The scenario file of a base year.

    Parameters
    ----------
    year : int
        Base year, one of :data:`BASE_YEARS`.

    Returns
    -------
    pathlib.Path
        ``parameters/scenarios/rueckrechnung_<year>.yaml``.
    """
    return paths.SCENARIOS_DIR / f"rueckrechnung_{year}.yaml"


# --------------------------------------------------------------------------------------
# Reading the originals
# --------------------------------------------------------------------------------------


def _cell_of(frame: pd.DataFrame, quantity: str, year: int) -> tuple[float, str]:
    """Value and address of a cell of a reference file (old accounting, if the file has any).

    Raises a ``LayoutError`` if there is not exactly one such line or its location names no cell.
    """
    rows = frame[(frame["quantity"] == quantity) & (frame["year"] == year)]
    if "accounting" in rows:
        rows = rows[rows["accounting"] == OLD_ACCOUNTING]
    if len(rows) != 1:
        raise LayoutError(f"{quantity} {year}: {len(rows)} Zeilen in der Referenzdatei, erwartet 1")
    address = re.search(r"Zelle (\w+)", str(rows["at"].iloc[0]))
    if address is None:
        raise LayoutError(f"{quantity} {year}: Fundstelle ohne Zelle")
    return float(rows["value"].iloc[0]), address.group(1)


def accounts_and_income(year: int) -> dict[str, Expected]:
    """The start values from the operating account and the AHV income.

    Parameters
    ----------
    year : int
        Base year.

    Returns
    -------
    dict of str to Expected
        Start value -> its value in Mio. francs (the sum of the quantities of
        :data:`ACCOUNT_ITEMS`, less :data:`ONE_OFF`) and the cells its locations have to name.

    Raises
    ------
    LayoutError
        If a cell is missing from the reference files or its location names no cell.
    """
    accounts, income = load_reference(ACCOUNTS_FILE), load_reference(INCOME_FILE)
    found: dict[str, Expected] = {}
    for name, quantities in ACCOUNT_ITEMS.items():
        cells = [_cell_of(accounts, quantity, year) for quantity in quantities]
        value = sum(number for number, _ in cells) - ONE_OFF.get((year, name), 0.0)
        found[name] = Expected(value, tuple(f"Zelle {address} " for _, address in cells))
    number, address = _cell_of(income, "ahv_income", year)
    found["ahv_income_start"] = Expected(number, (f"Zelle {address} ",))
    return found


def employed(registry: SourceRegistry, year: int) -> dict[str, Expected]:
    """The start values from the employed persons by residence status.

    Parameters
    ----------
    registry : SourceRegistry
        The sources of ``data/sources.yaml``.
    year : int
        Base year.

    Returns
    -------
    dict of str to Expected
        Short-term residents of the base year and cross-border commuters as a path from the base
        year to :data:`LAST_YEAR`, persons, with the cells their locations have to name.

    Raises
    ------
    LayoutError
        If a row does not start with its label or a cell is not a number.
    """
    path = raw_file(registry, EMPLOYED_SOURCE, paths.REPO_ROOT)
    sheet = get_sheet(open_workbook(path), EMPLOYED_SHEET, path)
    columns = {
        int(number): get_column_letter(column)
        for column in range(2, sheet.max_column + 1)
        if (number := as_number(sheet.cell(EMPLOYED_YEAR_ROW, column).value)) is not None
    }

    def read(row: int, label: str, at_year: int) -> tuple[float, str]:
        """Number of persons in a row and year, and the address of its cell."""
        if not normalise_text(cell_value(sheet, "A", row)).startswith(label):
            raise LayoutError(f"{path.name}: Zeile {row} beginnt nicht mit «{label}»")
        number = as_number(cell_value(sheet, columns[at_year], row))
        if number is None:
            raise LayoutError(f"{path.name}: Zelle {columns[at_year]}{row} ist keine Zahl")
        return number * THOUSAND, f"{columns[at_year]}{row}"

    found = {}
    for name, (row, label) in EMPLOYED_ROWS.items():
        if name.startswith("short_term"):
            value, address = read(row, label, year)
            found[name] = Expected(value, (f"Zelle {address} ",))
        else:
            path_values = {y: read(row, label, y)[0] for y in range(year, LAST_YEAR + 1)}
            first, last = read(row, label, year)[1], read(row, label, LAST_YEAR)[1]
            found[name] = Expected(path_values, (f"Zellen {first} bis {last} ",))
    return found


def _one(cube: PxTable, fixed: dict[str, str]) -> float:
    """The single value of a cube for a choice of every dimension; ``LayoutError`` otherwise."""
    value = cube.select(fixed)
    if not isinstance(value, float):
        raise LayoutError(f"{fixed}: kein einzelner Wert")
    return value


def pensions(registry: SourceRegistry, year: int) -> dict[str, Expected]:
    """The start values from the old-age, survivor and child pensions of December.

    Parameters
    ----------
    registry : SourceRegistry
        The sources of ``data/sources.yaml``.
    year : int
        Base year.

    Returns
    -------
    dict of str to Expected
        Early old-age pensions and old-age pensions abroad by sex (number of pensions and sum in
        thousand francs per month) and the sums of :data:`OTHER_SUMS` (thousand francs per
        month), with the year and the labels their locations have to name.

    Raises
    ------
    LayoutError
        If a choice of the cube gives no single value.
    """
    by_residence = read_px(raw_file(registry, BY_RESIDENCE, paths.REPO_ROOT))
    by_age = read_px(raw_file(registry, BY_AGE, paths.REPO_ROOT))
    this_year = f"Jahr «{year}»"

    def residence(pension_type: str, where: str, sex: str, unit: str) -> float:
        """One cell of the cube by residence, all nationalities, in the base year."""
        fixed = {"Rententyp": pension_type, "Wohnsitzstaat (Kategorie)": where, "Geschlecht": sex}
        return _one(
            by_residence,
            {
                **fixed,
                NATIONALITY[0]: NATIONALITY[1],
                "Beobachtungseinheit": unit,
                "Jahr": str(year),
            },
        )

    found = {}
    for sex_id, sex in SEXES.items():
        for kind, unit in UNITS.items():
            from_65 = _one(
                by_age,
                {
                    NATIONALITY[0]: NATIONALITY[1],
                    "Geschlecht": sex,
                    "Alter": "Alter - Total",
                    "Beobachtungseinheit": unit,
                    "Jahr": str(year),
                },
            )
            early = residence("Altersrente", "Schweiz", sex, unit) - from_65
            abroad = residence("Altersrente", "Ausland", sex, unit)
            stem = "old_age_pensions" if kind == "pensions" else "old_age_pension_sum"
            found[f"{stem}_early_{sex_id}"] = Expected(early, (this_year,))
            found[f"{stem}_abroad_{sex_id}"] = Expected(abroad, (this_year, "«Ausland»"))
    for name, (types, where, sex) in OTHER_SUMS.items():
        total = sum(residence(t, where, sex, UNITS["sum"]) for t in types)
        found[name] = Expected(
            total, (this_year, f"«{where}»", f"«{sex}»", *(f"«{t}»" for t in types))
        )
    return found


def expected_values(registry: SourceRegistry, year: int) -> dict[str, Expected]:
    """Every start value of the scenario file of a base year, as the originals give it.

    Parameters
    ----------
    registry : SourceRegistry
        The sources of ``data/sources.yaml``.
    year : int
        Base year.

    Returns
    -------
    dict of str to Expected
        :func:`accounts_and_income`, :func:`employed` and :func:`pensions` together.
    """
    return {
        **accounts_and_income(year),
        **employed(registry, year),
        **pensions(registry, year),
    }


# --------------------------------------------------------------------------------------
# Comparing and rewriting the scenario files
# --------------------------------------------------------------------------------------


def _close(found: float, expected: float) -> bool:
    """Whether two numbers are equal within :data:`RELATIVE_TOLERANCE`."""
    return math.isclose(found, expected, rel_tol=RELATIVE_TOLERANCE)


def _equal(found: Any, expected: float | dict[int, float]) -> bool:
    """Whether the number or path of an override equals the original."""
    if isinstance(expected, dict):
        if not isinstance(found, dict) or {int(y) for y in found} != set(expected):
            return False
        return all(_close(float(found[year]), value) for year, value in expected.items())
    return not isinstance(found, dict) and _close(float(found), expected)


def wrong_numbers(overrides: dict[str, Any], expected: dict[str, Expected]) -> dict[str, str]:
    """The start values of a scenario file that differ from the originals.

    Parameters
    ----------
    overrides : dict of str to Any
        The section ``overrides`` of the scenario file.
    expected : dict of str to Expected
        Result of :func:`expected_values`.

    Returns
    -------
    dict of str to str
        Start value -> message (missing, or the number of the file against the original).
    """
    wrong = {}
    for name, want in expected.items():
        override = overrides.get(name)
        if override is None:
            wrong[name] = "fehlt in der Szenariodatei"
            continue
        found = override.get("path", override.get("value"))
        if not _equal(found, want.value):
            wrong[name] = f"Datei {found}, Original {want.value}"
    return wrong


def wrong_locations(overrides: dict[str, Any], expected: dict[str, Expected]) -> list[str]:
    """The start values whose locations do not mention what was read.

    Parameters
    ----------
    overrides : dict of str to Any
        The section ``overrides`` of the scenario file.
    expected : dict of str to Expected
        Result of :func:`expected_values`.

    Returns
    -------
    list of str
        One message per text of :attr:`Expected.mentions` that no location of its start value
        contains.
    """
    problems = []
    for name, want in expected.items():
        texts = [str(source["at"]) for source in overrides.get(name, {}).get("sources", [])]
        problems += [
            f"{name}: keine Fundstelle nennt «{text.strip()}»"
            for text in want.mentions
            if not any(text in at for at in texts)
        ]
    return problems


def _written(value: float | dict[int, float]) -> str:
    """A number or path as the scenario files write it (at most 15 significant digits).

    A path wraps like the files do: entries separated by commas, continuation lines indented by
    :data:`PATH_INDENT`; an entry that would make a line longer than :data:`PATH_WIDTH` starts a
    new line.
    """
    if not isinstance(value, dict):
        return f"{value:.15g}"
    lines = ["{"]
    for year, number in value.items():
        entry = f"{year}: {_written(number)}"
        if lines[-1] == "{":
            lines[-1] += entry
        elif len(lines[-1]) + len(entry) + 2 > PATH_WIDTH:
            lines[-1] += ","
            lines.append(" " * PATH_INDENT + entry)
        else:
            lines[-1] += ", " + entry
    return "\n".join(lines) + "}"


def rewrite(text: str, name: str, value: float | dict[int, float]) -> str:
    """The text of a scenario file with the number or path of one override replaced.

    Parameters
    ----------
    text : str
        The scenario file as text.
    name : str
        The override, a start value.
    value : float or dict of int to float
        The new number (line ``value:``) or path (line ``path:``).

    Returns
    -------
    str
        The text with only that line changed.

    Raises
    ------
    LayoutError
        If the override has no line ``value:`` or ``path:`` of the expected kind.
    """
    key = "path" if isinstance(value, dict) else "value"
    pattern = re.compile(rf"(?ms)^(  {name}:\n(?:    .*\n)*?    {key}: )(\{{.*?\}}|[^\n]*)$")
    new, count = pattern.subn(lambda match: match.group(1) + _written(value), text, count=1)
    if count != 1:
        raise LayoutError(f"{name}: keine Zeile «{key}:» in der Szenariodatei gefunden")
    return new


def run(check: bool, registry: SourceRegistry) -> int:
    """Compare every scenario file with the originals; rewrite the numbers that differ.

    Parameters
    ----------
    check : bool
        Only compare, write nothing.
    registry : SourceRegistry
        The sources of ``data/sources.yaml``.

    Returns
    -------
    int
        0 if every number and location is right (after the rewrite, unless ``check``), else 1.
    """
    failed = False
    for year in BASE_YEARS:
        path = scenario_file(year)
        expected = expected_values(registry, year)
        overrides = read_yaml(path)["overrides"]
        wrong = wrong_numbers(overrides, expected)
        for name, message in wrong.items():
            print(f"FEHLER  {path.name}: {name}: {message}")
        if wrong and not check:
            text = path.read_text(encoding="utf-8")
            for name in wrong:
                text = rewrite(text, name, expected[name].value)
            path.write_text(text, encoding="utf-8", newline="\n")
            print(f"geschrieben  {path.name} ({len(wrong)} Werte)")
            wrong = {}
        problems = wrong_locations(overrides, expected)
        for problem in problems:
            print(f"FEHLER  {path.name}: {problem}")
        if wrong or problems:
            failed = True
        else:
            print(f"ok  {path.name}: {len(expected)} Startwerte stimmen mit den Originalen")
    return 1 if failed else 0


def main(argv: list[str] | None = None) -> int:
    """Command line: ``--check`` only compares.

    Parameters
    ----------
    argv : list of str, optional
        Arguments; by default those of the command line.

    Returns
    -------
    int
        Exit code of :func:`run`, or 1 after a ``ValueError`` (an original that cannot be read
        or does not look as expected).
    """
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Startwerte der Rückrechnung prüfen oder erneuern")
    parser.add_argument("--check", action="store_true", help="nichts schreiben, nur vergleichen")
    check = parser.parse_args(argv).check
    try:
        return run(check, load_sources(paths.SOURCES_FILE))
    except ValueError as error:  # LayoutError, ReferenceValueError, PxError
        print(f"FEHLER  {error}")
        return 1


if __name__ == "__main__":
    sys.exit(main())

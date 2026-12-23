"""Write the tables of module C (benefits) from the cubes of the BFS.

Five files in ``data/processed/benefits/``. Every line is one cell of the original file, unchanged,
with its source and location (decision Q-2.8). Nothing is summed, normalised or scaled
here; that is done by the formulas of the model.

``old_age_pensions_switzerland.csv``
    Number of pensions in December, ages 65 to 99 and «100 und mehr» (written as age 100).
    Source: ``bfs_ahv_renten_alter``.
``old_age_pension_sums_switzerland.csv``
    Sum of the pensions of one December in thousand francs per month, same ages.
    Source: ``bfs_ahv_renten_alter``.
``helplessness_allowance_sums.csv``
    Sum of the helplessness allowances of December in thousand francs per month, all degrees,
    nine classes of age, 2015 to 2025. Source: ``bfs_ahv_hilflosenentschaedigung_alter``.
``pension_sums_by_type.csv``
    Sum of the pensions of every type in December in thousand francs per month, 2014 to 2025.
    Source: ``bfs_ahv_renten_wohnsitz_staatsangehoerigkeit``.
``old_age_pension_counts.csv``
    Number of old-age pensions in Switzerland and abroad in December, 2014 to 2025, same source.

The two pension files hold the actual values (``actual``) of the years 2011 to 2025, all
nationalities together, men and women apart. 2021 to 2025 serve the projection; the years
before are for the back-calculation with base year 2015 (decision V-2.1). The cube
counts only pensions paid in Switzerland to persons from age 65, widows' and widowers' pensions
in retirement age included (note of the cube). The amounts are monthly values of the month of
December, not annual sums. The cube writes them with the rounding noise of the floating point
numbers (for example 2770.12299999999); the files keep them as they are, with at most 15
significant digits.

The allowance file holds the actual values of December of the years 2015 to 2025, all degrees of
helplessness together («Hilflosigkeitsgrad - Total»), men and women apart. 2025 serves the
projection; the years before are for the back-calculation (decision V-2.1). The cube
knows only classes of five years, so the column ``age`` holds the class as a number: the lower
bound of the class divided by five (12 = 60 to 64 years, 13 = 65 to 69, ..., 19 = 95 to 99, 20 =
100 years and older).

The files by type hold the old-age pensions in Switzerland and abroad and, for the sums, the
pensions of the survivors and the children in both places together, men and women apart. The yearly
amounts and the mean number of old-age pensions of a year need the stock of the December before each
base year (decision C-5.8). The column ``age`` holds the type as a number (:data:`PENSION_TYPES`).

Checks (a ``LayoutError`` instead of wrong numbers): every number is finite and not negative,
the numbers of pensions are whole, and for every sex (and year) the numbers by age, or by class
of age, add up to the total of the cube (to 1e-6; the cubes hold «Alter - Total» and
«Altersklasse - Total»).

Usage::

    uv run python scripts/processed_leistungen.py          # write the five files
    uv run python scripts/processed_leistungen.py --check  # only compare
"""

import math
import sys
from collections.abc import Callable
from functools import cache
from pathlib import Path

import pandas as pd

from ahv_model.px import PxTable, read_px
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

TARGET_DIR = Path("data/processed/benefits")
EXTRA_COLUMNS = ("sex", "age")

SOURCE_ID = "bfs_ahv_renten_alter"
CUBE = "px-x-1305000000_103"
YEARS = tuple(range(2011, 2026))  # 2011 to 2025
AGES = range(65, 101)
OLDEST_AGE = 100  # the class «100 Jahre und mehr»
NATIONALITY = "Staatsangehörigkeit - Total"
SEXES = {"men": ("Mann", "Männer"), "women": ("Frau", "Frauen")}  # sex -> (cube, label)
TOLERANCE = 1e-6  # largest difference between the sum of the ages and the total of the cube

ALLOWANCE_SOURCE_ID = "bfs_ahv_hilflosenentschaedigung_alter"
ALLOWANCE_CUBE = "px-x-1305000000_202"
ALLOWANCE_YEARS = tuple(range(2015, 2026))  # 2015 to 2025
ALLOWANCE_OBSERVATION = "Summe der Leistungen in tausend Franken"
ALLOWANCE_DEGREE = "Hilflosigkeitsgrad - Total"
ALLOWANCE_TOTAL = "Altersklasse - Total"
ALLOWANCE_CLASSES = {  # age (lower bound of the class divided by five) -> value of «Altersklasse»
    12: "60-64 Jahre",
    13: "65-69 Jahre",
    14: "70-74 Jahre",
    15: "75-79 Jahre",
    16: "80-84 Jahre",
    17: "85-89 Jahre",
    18: "90-94 Jahre",
    19: "95-99 Jahre",
    20: "100 Jahre und älter",
}

TYPE_SOURCE_ID = "bfs_ahv_renten_wohnsitz_staatsangehoerigkeit"
TYPE_CUBE = "px-x-1305000000_101"
TYPE_YEARS = tuple(range(2014, 2026))  # 2014 to 2025
TYPE_OBSERVATION = "Rentensumme in tausend Franken"
TYPE_COUNT = "Anzahl Renten"
EVERYWHERE = "Wohnsitzstaat - Total"
BOTH_SEXES = "Geschlecht - Total"
PENSION_TYPES = {  # type as a number -> (value of «Rententyp», value of «Wohnsitzstaat»)
    0: ("Altersrente", "Schweiz"),
    1: ("Altersrente", "Ausland"),
    2: ("Witwer/Witwe", EVERYWHERE),
    3: ("Waise (Vater)", EVERYWHERE),
    4: ("Waise (Mutter)", EVERYWHERE),
    5: ("Waise (doppelt)", EVERYWHERE),
    6: ("Zusatzrente für Kinder (Vater)", EVERYWHERE),
    7: ("Zusatzrente für Kinder (Mutter)", EVERYWHERE),
    8: ("Zusatzrente für Ehepartner", EVERYWHERE),
}

TYPES_OF = {"pension_sums_by_type": tuple(PENSION_TYPES), "old_age_pension_counts": (0, 1)}
"""The types a table holds."""

EXPECTED_VALUES = {
    "old_age_pensions_switzerland": len(YEARS) * len(SEXES) * len(AGES),
    "old_age_pension_sums_switzerland": len(YEARS) * len(SEXES) * len(AGES),
    "helplessness_allowance_sums": len(ALLOWANCE_YEARS) * len(SEXES) * len(ALLOWANCE_CLASSES),
    **{
        name: len(TYPE_YEARS) * len(SEXES) * len(types_of_table)
        for name, types_of_table in TYPES_OF.items()
    },
}


def age_name(age: int) -> str:
    """The value of the dimension «Alter» for an age: «65 Jahre», ..., «100 Jahre und mehr»."""
    return "100 Jahre und mehr" if age == OLDEST_AGE else f"{age} Jahre"


@cache
def cube(path: Path) -> PxTable:
    """Read the cube once, also if both tables use it."""
    return read_px(path)


def checked(value: float, where: str, *, whole: bool) -> float:
    """The number, if it is what a table of this kind may hold.

    Raises
    ------
    LayoutError
        If it is not finite, negative, or (for numbers of pensions) not whole.
    """
    if not (math.isfinite(value) and value >= 0 and (not whole or value == round(value))):
        raise LayoutError(f"{where}: Wert {value} ist hier nicht möglich")
    return value


def check_total(values: list[float], total: float, where: str) -> None:
    """Check that the numbers of the ages (or classes) add up to the total of the cube.

    Raises
    ------
    LayoutError
        If the sum differs from the total by more than ``TOLERANCE``.
    """
    if abs(sum(values) - total) > TOLERANCE:
        raise LayoutError(f"{where}: Summe {sum(values)!r} ist nicht das Total {total!r}")


def pension_rows(
    registry: SourceRegistry,
    repo_root: Path,
    *,
    observation: str,
    quantity: str,
    unit: str,
    whole: bool,
) -> pd.DataFrame:
    """One row per sex, year and age for one observation unit of the cube."""
    table = cube(raw_file(registry, SOURCE_ID, repo_root))
    rows: list[dict[str, object]] = []
    for sex, (cube_sex, sex_label) in SEXES.items():
        for year in YEARS:
            cell = {
                "Beobachtungseinheit": observation,
                "Staatsangehörigkeit (Kategorie)": NATIONALITY,
                "Geschlecht": cube_sex,
                "Jahr": str(year),
            }
            values: list[float] = []
            for age in AGES:
                name = age_name(age)
                at = (
                    f"Würfel {CUBE}: Staatsangehörigkeit (Kategorie) «{NATIONALITY}», "
                    f"Geschlecht «{cube_sex}», Alter «{name}», "
                    f"Beobachtungseinheit «{observation}», Jahr «{year}»"
                )
                value = checked(float(table.select({**cell, "Alter": name})), at, whole=whole)
                values.append(value)
                rows.append(
                    {
                        "quantity": quantity,
                        "label": f"{observation}, {sex_label}, {name}",
                        "sex": sex,
                        "age": age,
                        "scenario": "actual",
                        "year": year,
                        "value": value,
                        "unit": unit,
                        "source_id": SOURCE_ID,
                        "at": at,
                    }
                )
            total = float(table.select({**cell, "Alter": "Alter - Total"}))
            where = f"Würfel {CUBE}, «{observation}», {sex_label} {year}, Alter"
            check_total(values, total, where)
    return pd.DataFrame(rows)


def build_pensions(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Number of old-age pensions in Switzerland by sex and age (65 to 100), 2011 to 2025."""
    return pension_rows(
        registry,
        repo_root,
        observation="Anzahl Renten",
        quantity="old_age_pensions_switzerland",
        unit="Renten",
        whole=True,
    )


def build_pension_sums(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Monthly sum of the old-age pensions in Switzerland by sex and age (65 to 100), 2011-2025."""
    return pension_rows(
        registry,
        repo_root,
        observation="Rentensumme in tausend Franken",
        quantity="old_age_pension_sums_switzerland",
        unit="tausend Franken pro Monat",
        whole=False,
    )


def build_allowance_sums(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Monthly sum of the helplessness allowances by sex and class of age (60 to 100+), 2015-2025.

    The age of a row is the class as a number: lower bound of the class divided by five.
    """
    table = cube(raw_file(registry, ALLOWANCE_SOURCE_ID, repo_root))
    rows: list[dict[str, object]] = []
    for sex, (cube_sex, sex_label) in SEXES.items():
        for year in ALLOWANCE_YEARS:
            cell = {
                "Beobachtungseinheit": ALLOWANCE_OBSERVATION,
                "Hilflosigkeitsgrad": ALLOWANCE_DEGREE,
                "Geschlecht": cube_sex,
                "Jahr": str(year),
            }
            values: list[float] = []
            for age, name in ALLOWANCE_CLASSES.items():
                at = (
                    f"Würfel {ALLOWANCE_CUBE}: Hilflosigkeitsgrad «{ALLOWANCE_DEGREE}», "
                    f"Geschlecht «{cube_sex}», Altersklasse «{name}», "
                    f"Beobachtungseinheit «{ALLOWANCE_OBSERVATION}», Jahr «{year}»"
                )
                value = checked(
                    float(table.select({**cell, "Altersklasse": name})), at, whole=False
                )
                values.append(value)
                rows.append(
                    {
                        "quantity": "helplessness_allowance_sums",
                        "label": f"{ALLOWANCE_OBSERVATION}, {sex_label}, {name}",
                        "sex": sex,
                        "age": age,
                        "scenario": "actual",
                        "year": year,
                        "value": value,
                        "unit": "tausend Franken pro Monat",
                        "source_id": ALLOWANCE_SOURCE_ID,
                        "at": at,
                    }
                )
            total = float(table.select({**cell, "Altersklasse": ALLOWANCE_TOTAL}))
            check_total(values, total, f"Würfel {ALLOWANCE_CUBE}, {sex_label} {year}, Klassen")
    return pd.DataFrame(rows)


def rows_by_type(
    registry: SourceRegistry, repo_root: Path, quantity: str, observation: str, unit: str
) -> pd.DataFrame:
    """One observation of the cube by type and sex of the recipient, December 2014 to 2025.

    The age of a row is the type as a number (:data:`PENSION_TYPES`). Men and women add up to the
    total of the cube.
    """
    table = cube(raw_file(registry, TYPE_SOURCE_ID, repo_root))
    rows: list[dict[str, object]] = []
    for number in TYPES_OF[quantity]:
        pension_type, place = PENSION_TYPES[number]
        for year in TYPE_YEARS:
            cell = {
                "Beobachtungseinheit": observation,
                "Rententyp": pension_type,
                "Wohnsitzstaat (Kategorie)": place,
                "Staatsangehörigkeit (Kategorie)": NATIONALITY,
                "Jahr": str(year),
            }
            values: list[float] = []
            for sex, (cube_sex, sex_label) in SEXES.items():
                at = (
                    f"Würfel {TYPE_CUBE}: Rententyp «{pension_type}», Wohnsitzstaat (Kategorie) "
                    f"«{place}», Staatsangehörigkeit (Kategorie) «{NATIONALITY}», Geschlecht "
                    f"«{cube_sex}», Beobachtungseinheit «{observation}», Jahr «{year}»"
                )
                value = checked(
                    float(table.select({**cell, "Geschlecht": cube_sex})),
                    at,
                    whole=observation == TYPE_COUNT,
                )
                values.append(value)
                rows.append(
                    {
                        "quantity": quantity,
                        "label": f"{observation}, {pension_type}, {place}, {sex_label}",
                        "sex": sex,
                        "age": number,
                        "scenario": "actual",
                        "year": year,
                        "value": value,
                        "unit": unit,
                        "source_id": TYPE_SOURCE_ID,
                        "at": at,
                    }
                )
            total = float(table.select({**cell, "Geschlecht": BOTH_SEXES}))
            check_total(values, total, f"Würfel {TYPE_CUBE}, {pension_type}, {place} {year}")
    return pd.DataFrame(rows)


def build_sums_by_type(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Monthly sum of the pensions of every type (:func:`rows_by_type`)."""
    unit = "tausend Franken pro Monat"
    return rows_by_type(registry, repo_root, "pension_sums_by_type", TYPE_OBSERVATION, unit)


def build_old_age_counts(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Number of old-age pensions in Switzerland and abroad (:func:`rows_by_type`)."""
    return rows_by_type(registry, repo_root, "old_age_pension_counts", TYPE_COUNT, "Renten")


Build = Callable[[SourceRegistry, Path], pd.DataFrame]
TABLES: dict[str, Build] = {
    "old_age_pensions_switzerland": build_pensions,
    "old_age_pension_sums_switzerland": build_pension_sums,
    "helplessness_allowance_sums": build_allowance_sums,
    "pension_sums_by_type": build_sums_by_type,
    "old_age_pension_counts": build_old_age_counts,
}


def with_count_check(name: str) -> Build:
    """The build function of a table, with the check of its number of values."""

    def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
        frame = TABLES[name](registry, repo_root)
        if len(frame) != EXPECTED_VALUES[name]:
            raise LayoutError(f"{name}: {len(frame)} Werte, erwartet {EXPECTED_VALUES[name]}")
        return frame

    return build


def main() -> int:
    """Write or check all five files; exit code 1 if one of them fails."""
    description = "Tabellen von Modul C (Leistungen) aus den Würfeln des BFS schreiben"
    codes = [
        run_reference_script(
            with_count_check(name), TARGET_DIR / f"{name}.csv", EXTRA_COLUMNS, description
        )
        for name in TABLES
    ]
    return max(codes)


if __name__ == "__main__":
    sys.exit(main())

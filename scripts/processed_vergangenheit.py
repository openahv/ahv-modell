"""Write the tables of the BFS scenarios of 2015 and 2020 for the test against the past.

Six files in ``data/processed/hindcast/`` (validation, test b and test c of
``validation/vergangenheit.yaml``). Every line is one cell of an original file, unchanged, with its
source and location, as in ``scripts/processed_demografie.py`` and ``scripts/processed_erwerb.py``.
Nothing is summed or scaled here; the model sums the oldest ages into its open age class.

* ``population_bfs_2015.csv``: population at 31.12. of 2015 to 2025 in the reference scenario
  A-00-2015, ages 0 to 120 (source ``bfs_szenarien_2015_einzelalter``);
* ``population_bfs_2020.csv``: the same for A-00-2020, 2019 to 2040
  (``bfs_szenarien_2020_einzelalter``);
* ``labour_force_participation_bfs_2015.csv`` and ``labour_force_participation_fte_bfs_2015.csv``:
  participation rates in persons and in full-time equivalents, A-00-2015, 2015 to 2025, ages 15 to
  84 (``bfs_szenarien_2015_erwerbsbevoelkerung``);
* ``labour_force_participation_bfs_2020.csv`` and ``labour_force_participation_fte_bfs_2020.csv``:
  the same for A-00-2020, 2019 to 2040 (``bfs_szenarien_2020_erwerbsbevoelkerung``).

The years are those the tests need: the vintage 2015 serves the start years 2015 and 2017 up to the
last actual year 2025, the vintage 2020 the start years 2019, 2021 and 2023 and test c up to 2040.
Every line is in the scenario ``base``: it is the reference scenario of its vintage.

The cube of the population of 2020 writes the age 11 as «11 Jahr» (all others «… Jahre»); the
location of these lines names the cell as the cube writes it.

Checks (a ``LayoutError`` instead of wrong numbers): populations are whole and not negative, and
the ages add up to the total of the cube; rates are percentages.

Usage::

    uv run python scripts/processed_vergangenheit.py          # write the six files
    uv run python scripts/processed_vergangenheit.py --check  # only compare
"""

import math
import sys
from collections.abc import Callable
from functools import cache
from pathlib import Path
from typing import NamedTuple

import pandas as pd

from ahv_model.px import PxTable, read_px
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

TARGET_DIR = Path("data/processed/hindcast")
EXTRA_COLUMNS = ("sex", "age")
SEXES = {"men": ("Mann", "Männer"), "women": ("Frau", "Frauen")}  # sex -> (cube, label)
POPULATION_AGES = range(121)
LABOUR_AGES = range(15, 85)
UNIT_RATE = "Prozent der ständigen Wohnbevölkerung"


class Vintage(NamedTuple):
    """Where the cells of one vintage of the BFS scenarios are, and which years are written."""

    year: int
    years: range
    population_source: str
    labour_source: str
    variant: str
    labour_variant: str
    nationality_dimension: str
    labour_nationality_dimension: str
    observation_dimension: str
    labour_age_prefix: str
    population_age_names: dict[int, str]


VINTAGES = (
    Vintage(
        year=2015,
        years=range(2015, 2026),
        population_source="bfs_szenarien_2015_einzelalter",
        labour_source="bfs_szenarien_2015_erwerbsbevoelkerung",
        variant="Referenzszenario A-00-2015",
        labour_variant="A-00-2015",
        nationality_dimension="Staatsangehörigkeit (Kategorie)",
        labour_nationality_dimension="Staatsangehörigkeit",
        observation_dimension="Variable",
        labour_age_prefix="",
        population_age_names={},
    ),
    Vintage(
        year=2020,
        years=range(2019, 2041),
        population_source="bfs_szenarien_2020_einzelalter",
        labour_source="bfs_szenarien_2020_erwerbsbevoelkerung",
        variant="Referenzszenario A-00-2020",
        labour_variant="Referenzszenario A-00-2020",
        nationality_dimension="Staatsangehörigkeit (Kategorie)",
        labour_nationality_dimension="Staatsangehörigkeit (Kategorie)",
        observation_dimension="Beobachtungseinheit",
        labour_age_prefix=".... ",
        population_age_names={11: "11 Jahr"},
    ),
)
NATIONALITY = "Staatsangehörigkeit - Total"
POPULATION_CUBE = "px-x-0104000000_102"
LABOUR_CUBE = "px-x-0301000000_101"
STOCK = "Bevölkerungsstand am 31. Dezember"


def age_name(age: int, prefix: str = "") -> str:
    """The value of the dimension «Alter»: «0 Jahre», «1 Jahr», «2 Jahre» (with a prefix)."""
    return prefix + ("1 Jahr" if age == 1 else f"{age} Jahre")


@cache
def cube(path: Path) -> PxTable:
    """Read a cube once, also if several tables use it."""
    return read_px(path)


def population(vintage: Vintage, registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Population at 31.12. of the reference scenario of a vintage, by sex and age 0 to 120."""
    table = cube(raw_file(registry, vintage.population_source, repo_root))
    rows: list[dict[str, object]] = []
    for year in vintage.years:
        for sex, (cube_sex, sex_label) in SEXES.items():
            cell = {
                "Szenario-Variante": vintage.variant,
                vintage.nationality_dimension: NATIONALITY,
                "Geschlecht": cube_sex,
                vintage.observation_dimension: STOCK,
                "Jahr": str(year),
            }
            by_age = 0.0
            for age in POPULATION_AGES:
                name = vintage.population_age_names.get(age, age_name(age))
                at = (
                    f"Würfel {POPULATION_CUBE}: Szenario-Variante «{vintage.variant}», "
                    f"{vintage.nationality_dimension} «{NATIONALITY}», Geschlecht «{cube_sex}», "
                    f"Alter «{name}», {vintage.observation_dimension} «{STOCK}», Jahr «{year}»"
                )
                value = float(table.select({**cell, "Alter": name}))
                if not (math.isfinite(value) and value >= 0 and value == round(value)):
                    raise LayoutError(f"{at}: Wert {value} ist keine Zahl von Personen")
                by_age += value
                rows.append(
                    {
                        "quantity": "population",
                        "label": (
                            f"Ständige Wohnbevölkerung am 31. Dezember, {vintage.variant}, "
                            f"{sex_label}, {age_name(age)}"
                        ),
                        "sex": sex,
                        "age": age,
                        "scenario": "base",
                        "year": year,
                        "value": value,
                        "unit": "Personen",
                        "source_id": vintage.population_source,
                        "at": at,
                    }
                )
            total = float(table.select({**cell, "Alter": "Alter - Total"}))
            if by_age != total:
                raise LayoutError(
                    f"Würfel {POPULATION_CUBE} {vintage.year}, {sex_label} {year}: Summe der Alter "
                    f"{by_age:.0f} ist nicht das Total {total:.0f}"
                )
    return pd.DataFrame(rows)


def participation(
    vintage: Vintage,
    registry: SourceRegistry,
    repo_root: Path,
    *,
    observation: str,
    quantity: str,
    label: str,
) -> pd.DataFrame:
    """Participation rates of the reference scenario of a vintage, by sex and age 15 to 84."""
    table = cube(raw_file(registry, vintage.labour_source, repo_root))
    rows: list[dict[str, object]] = []
    for year in vintage.years:
        for sex, (cube_sex, sex_label) in SEXES.items():
            cell = {
                "Szenario-Variante": vintage.labour_variant,
                vintage.labour_nationality_dimension: NATIONALITY,
                "Geschlecht": cube_sex,
                vintage.observation_dimension: observation,
                "Jahr": str(year),
            }
            for age in LABOUR_AGES:
                name = age_name(age, vintage.labour_age_prefix)
                at = (
                    f"Würfel {LABOUR_CUBE}: Szenario-Variante «{vintage.labour_variant}», "
                    f"{vintage.labour_nationality_dimension} «{NATIONALITY}», "
                    f"Geschlecht «{cube_sex}», Alter «{name}», "
                    f"{vintage.observation_dimension} «{observation}», Jahr «{year}»"
                )
                value = float(table.select({**cell, "Alter": name}))
                if not (math.isfinite(value) and 0 <= value <= 100):
                    raise LayoutError(f"{at}: Wert {value} ist keine Quote in Prozent")
                rows.append(
                    {
                        "quantity": quantity,
                        "label": f"{label}, {vintage.labour_variant}, {sex_label}, {age} Jahre",
                        "sex": sex,
                        "age": age,
                        "scenario": "base",
                        "year": year,
                        "value": value,
                        "unit": UNIT_RATE,
                        "source_id": vintage.labour_source,
                        "at": at,
                    }
                )
    return pd.DataFrame(rows)


Build = Callable[[SourceRegistry, Path], pd.DataFrame]


def tables() -> dict[str, tuple[Build, int]]:
    """File name -> (build function, expected number of values)."""
    found: dict[str, tuple[Build, int]] = {}
    for vintage in VINTAGES:
        years = len(vintage.years)

        def build_population(
            registry: SourceRegistry, repo_root: Path, v: Vintage = vintage
        ) -> pd.DataFrame:
            return population(v, registry, repo_root)

        def build_rates(
            registry: SourceRegistry, repo_root: Path, v: Vintage = vintage
        ) -> pd.DataFrame:
            return participation(
                v,
                registry,
                repo_root,
                observation="Erwerbsquote",
                quantity="labour_force_participation",
                label="Erwerbsquote",
            )

        def build_fte(
            registry: SourceRegistry, repo_root: Path, v: Vintage = vintage
        ) -> pd.DataFrame:
            return participation(
                v,
                registry,
                repo_root,
                observation="Erwerbsquote in VZÄ",
                quantity="labour_force_participation_fte",
                label="Erwerbsquote in Vollzeitäquivalenten",
            )

        found[f"population_bfs_{vintage.year}"] = (
            build_population,
            years * len(SEXES) * len(POPULATION_AGES),
        )
        labour_values = years * len(SEXES) * len(LABOUR_AGES)
        found[f"labour_force_participation_bfs_{vintage.year}"] = (build_rates, labour_values)
        found[f"labour_force_participation_fte_bfs_{vintage.year}"] = (build_fte, labour_values)
    return found


def with_count_check(build: Build, name: str, expected: int) -> Build:
    """The build function of a table, with the check of its number of values."""

    def checked_build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
        frame = build(registry, repo_root)
        if len(frame) != expected:
            raise LayoutError(f"{name}: {len(frame)} Werte, erwartet {expected}")
        return frame

    return checked_build


def main() -> int:
    """Write or check the six files; exit code 1 if one of them fails."""
    description = "Tabellen der BFS-Szenarien 2015 und 2020 für die Prüfung an der Vergangenheit"
    codes = [
        run_reference_script(
            with_count_check(build, name, expected),
            TARGET_DIR / f"{name}.csv",
            EXTRA_COLUMNS,
            description,
        )
        for name, (build, expected) in tables().items()
    ]
    return max(codes)


if __name__ == "__main__":
    sys.exit(main())

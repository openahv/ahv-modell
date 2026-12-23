"""Write the tables of module A (demography) from the cubes of the BFS.

Eight files in ``data/processed/demography/``. Every line is one cell of an original file,
unchanged, with its source and location (Entscheid Q-2.8 (Altersprofile als Tabellen)). Nothing
is normalised, summed or scaled here; that is done by the formulas of
``src/ahv_model/demography/``.

=============================  ===========================================  ====================
File                           Content                                      Source
=============================  ===========================================  ====================
``population_observed.csv``    population at 31.12. of 2015 to 2025, ages   ``bfs_staendige_
                               0 to 98 and «99 und mehr» (written as age    wohnbevoelkerung_alter``
                               99)
``population_before_         population at 31.12. of the year before each  ``bfs_staendige_
start.csv``                    start year (2014, 2016, ..., 2024)           wohnbevoelkerung_alter``
``population_scenarios.csv``   population at 31.12.2025 in the three        ``bfs_szenarien_2025_
                               scenarios, ages 0 to 120                     einzelalter``
``population_oldest_ages.csv`` population at 31.12.2025 in the reference    ``bfs_szenarien_2025_
                               scenario, ages 99 to 120                     einzelalter``
``mortality_rates.csv``        prospective death probabilities, reference   ``bfs_szenarien_2025_
                               scenario, 2025 and 2055, ages 0 to 110       ziffern``
``fertility_rates.csv``        fertility rates of women aged 15 to 49       ``bfs_szenarien_2025_
                                                                            ziffern``
``immigration_by_age.csv``     immigrations, ages 0 to 120                  ``bfs_szenarien_2025_
                                                                            einzelalter``
``emigration_rates.csv``       emigration rates, ages 0 to 110              ``bfs_szenarien_2025_
                                                                            ziffern``
=============================  ===========================================  ====================

The last three hold the scenarios ``base``, ``low`` and ``high`` in the support years 2025, 2040
and 2055.

The observed population holds every year from 2015 to 2025. 2025 is the start of the projection;
the years before are the observed population of every year for the back-calculation with base year
2015 (Entscheid V-2.1 (Rückrechnung mit Ist-Eingaben)). A model run reads only the row of its own
base year. The year before a base year lies in a file of its own: the amounts of the base year need
the stocks at both ends of the year (Entscheid C-5.8 (Jahresbeträge aus zwei Jahresenden)), and the
forecasts from old scenarios of the BFS replace the other file but not this one.

Checks (a ``LayoutError`` instead of wrong numbers): every number is finite and not negative,
probabilities and rates are at most 1, populations are whole numbers, and the observed
population by age adds up to the total of the cube (in every year).

Usage::

    uv run python scripts/processed_demografie.py          # write the eight files
    uv run python scripts/processed_demografie.py --check  # only compare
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

TARGET_DIR = Path("data/processed/demography")
EXTRA_COLUMNS = ("sex", "age")

OBSERVED = "bfs_staendige_wohnbevoelkerung_alter"  # cube px-x-0102030000_101
MOVEMENTS = "bfs_szenarien_2025_einzelalter"  # cube px-x-0104000000_102
RATES = "bfs_szenarien_2025_ziffern"  # cube px-x-0104000000_103
CUBES = {
    OBSERVED: "px-x-0102030000_101",
    MOVEMENTS: "px-x-0104000000_102",
    RATES: "px-x-0104000000_103",
}

START_YEAR = 2025
OBSERVED_YEARS = tuple(range(2015, START_YEAR + 1))  # 2015 to 2025: back-calculation and start
YEARS_BEFORE_START = (2014, 2016, 2018, 2020, 2022, 2024)  # one year before each base year
SUPPORT_YEARS = (2025, 2040, 2055)
MORTALITY_YEARS = (2025, 2055)
SCENARIOS = {  # scenario of the file -> value of «Szenario-Variante»
    "base": "Referenzszenario A-00-2025",
    "low": "'tiefes' Szenario C-00-2025",
    "high": "'hohes' Szenario B-00-2025",
}
NATIONALITY = "Staatsangehörigkeit - Total"
SEXES = {"men": ("Mann", "Männer"), "women": ("Frau", "Frauen")}  # sex -> (cube, label)
OLDEST_OBSERVED = 99  # the class «99 Jahre und mehr» of the observed population
EXPECTED_VALUES = {
    "population_observed": len(OBSERVED_YEARS) * 2 * 100,
    "population_before_start": len(YEARS_BEFORE_START) * 2 * 100,
    "population_scenarios": 3 * 2 * 121,
    "population_oldest_ages": 2 * 22,
    "mortality_rates": 2 * 2 * 111,
    "fertility_rates": 3 * 3 * 35,
    "immigration_by_age": 3 * 3 * 2 * 121,
    "emigration_rates": 3 * 3 * 2 * 111,
}


def age_name(age: int) -> str:
    """The value of the dimension «Alter» for a single age: «0 Jahre», «1 Jahr», «2 Jahre».

    Parameters
    ----------
    age : int
        Age in completed years.

    Returns
    -------
    str
        Value of the dimension «Alter» in the cubes of the BFS.
    """
    return "1 Jahr" if age == 1 else f"{age} Jahre"


@cache
def cube(path: Path) -> PxTable:
    """Read a cube once, also if several tables use it.

    Parameters
    ----------
    path : pathlib.Path
        The ``.px`` file of the cube.

    Returns
    -------
    PxTable
        The cube; the same object on every further call with the same path.
    """
    return read_px(path)


def checked(value: float, where: str, *, whole: bool = False, at_most_one: bool = False) -> float:
    """The number, if it is what a table of this kind may hold.

    Parameters
    ----------
    value : float
        A cell of a cube.
    where : str
        Location of the cell, for the message.
    whole : bool
        The value must be a whole number (populations).
    at_most_one : bool
        The value must be at most 1 (probabilities and rates).

    Returns
    -------
    float
        ``value``, unchanged.

    Raises
    ------
    LayoutError
        If it is not finite, negative, not whole (populations) or above 1 (rates).
    """
    ok = math.isfinite(value) and value >= 0
    ok = ok and (not whole or value == round(value)) and (not at_most_one or value <= 1)
    if not ok:
        raise LayoutError(f"{where}: Wert {value} ist hier nicht möglich")
    return value


def scenario_rows(
    registry: SourceRegistry,
    repo_root: Path,
    *,
    source_id: str,
    observation: str,
    quantity: str,
    label: str,
    unit: str,
    scenarios: tuple[str, ...],
    years: tuple[int, ...],
    sexes: tuple[str, ...],
    ages: range,
    whole: bool = False,
    at_most_one: bool = False,
) -> pd.DataFrame:
    """One row per scenario, year, sex and age from a cube of the scenarios of the BFS.

    Parameters
    ----------
    registry : SourceRegistry
        Sources of ``data/sources.yaml``.
    repo_root : pathlib.Path
        Root of the repository; the original files lie below it.
    source_id : str
        ID of the cube in ``data/sources.yaml`` (``MOVEMENTS`` or ``RATES``).
    observation : str
        Value of the dimension «Beobachtungseinheit», e.g. «Einwanderungen».
    quantity : str
        Column ``quantity`` of the file, e.g. ``immigration``.
    label : str
        Start of the column ``label``; sex and age are added.
    unit : str
        Column ``unit``, e.g. «Personen pro Jahr».
    scenarios : tuple of str
        Scenarios of the file (``base``, ``low``, ``high``).
    years : tuple of int
        Years to read.
    sexes : tuple of str
        Sexes to read (``men``, ``women``).
    ages : range
        Ages to read, in completed years.
    whole : bool
        Every value must be a whole number (populations, persons).
    at_most_one : bool
        Every value must be at most 1 (probabilities and rates).

    Returns
    -------
    pandas.DataFrame
        One row per cell, with the columns ``quantity``, ``label``, ``sex``, ``age``,
        ``scenario``, ``year``, ``value`` (unchanged, in ``unit``), ``unit``, ``source_id`` and
        ``at`` (location of the cell).

    Raises
    ------
    LayoutError
        If a value is not possible in a table of this kind (see :func:`checked`).
    """
    table = cube(raw_file(registry, source_id, repo_root))
    rows: list[dict[str, object]] = []
    for scenario in scenarios:
        for year in years:
            for sex in sexes:
                cell = {
                    "Szenario-Variante": SCENARIOS[scenario],
                    "Staatsangehörigkeit (Kategorie)": NATIONALITY,
                    "Geschlecht": SEXES[sex][0],
                    "Beobachtungseinheit": observation,
                    "Jahr": str(year),
                }
                for age in ages:
                    at = (
                        f"Würfel {CUBES[source_id]}: Szenario-Variante «{SCENARIOS[scenario]}», "
                        f"Staatsangehörigkeit (Kategorie) «{NATIONALITY}», "
                        f"Geschlecht «{SEXES[sex][0]}», Alter «{age_name(age)}», "
                        f"Beobachtungseinheit «{observation}», Jahr «{year}»"
                    )
                    value = float(table.select({**cell, "Alter": age_name(age)}))
                    rows.append(
                        {
                            "quantity": quantity,
                            "label": f"{label}, {SEXES[sex][1]}, {age_name(age)}",
                            "sex": sex,
                            "age": age,
                            "scenario": scenario,
                            "year": year,
                            "value": checked(value, at, whole=whole, at_most_one=at_most_one),
                            "unit": unit,
                            "source_id": source_id,
                            "at": at,
                        }
                    )
    return pd.DataFrame(rows)


def build_population_observed(
    registry: SourceRegistry, repo_root: Path, years: tuple[int, ...] = OBSERVED_YEARS
) -> pd.DataFrame:
    """Observed permanent resident population at 31.12. of 2015 to 2025 by sex and age.

    Parameters
    ----------
    registry : SourceRegistry
        Sources of ``data/sources.yaml``.
    repo_root : pathlib.Path
        Root of the repository; the original files lie below it.
    years : tuple of int
        The years, by default 2015 to 2025.

    Returns
    -------
    pandas.DataFrame
        One row per year, sex and age 0 to 98 and «99 und mehr» (age 99); columns as in
        :func:`scenario_rows`, ``scenario`` is ``actual``, values in persons.

    Raises
    ------
    LayoutError
        If a value is not a whole number of persons or the ages of a year and sex do not add up
        to the total of the cube.
    """
    table = cube(raw_file(registry, OBSERVED, repo_root))
    rows: list[dict[str, object]] = []
    for year in years:
        for sex, (cube_sex, sex_label) in SEXES.items():
            cell = {"Jahr": str(year), "Geschlecht": cube_sex}
            by_age = 0.0
            for age in range(OLDEST_OBSERVED + 1):
                name = "99 Jahre und mehr" if age == OLDEST_OBSERVED else age_name(age)
                at = (
                    f"Würfel {CUBES[OBSERVED]}: Jahr «{year}», Geschlecht «{cube_sex}», "
                    f"Alter «{name}»"
                )
                value = checked(float(table.select({**cell, "Alter": name})), at, whole=True)
                by_age += value
                rows.append(
                    {
                        "quantity": "population",
                        "label": f"Ständige Wohnbevölkerung am 31. Dezember, {sex_label}, {name}",
                        "sex": sex,
                        "age": age,
                        "scenario": "actual",
                        "year": year,
                        "value": value,
                        "unit": "Personen",
                        "source_id": OBSERVED,
                        "at": at,
                    }
                )
            total = float(table.select({**cell, "Alter": "Alter - Total"}))
            if by_age != total:
                raise LayoutError(
                    f"Würfel {CUBES[OBSERVED]}, {sex_label} {year}: Summe der Alter "
                    f"{by_age:.0f} ist nicht das Total {total:.0f}"
                )
    return pd.DataFrame(rows)


def build_population_before_start(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """The observed population at 31.12. of the year before each base year (Entscheid C-5.8)."""
    return build_population_observed(registry, repo_root, YEARS_BEFORE_START)


def build_population_scenarios(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Population at 31.12.2025 in the three scenarios of the BFS, ages 0 to 120.

    Parameters
    ----------
    registry : SourceRegistry
        Sources of ``data/sources.yaml``.
    repo_root : pathlib.Path
        Root of the repository; the original files lie below it.

    Returns
    -------
    pandas.DataFrame
        Rows of :func:`scenario_rows`, values in persons.
    """
    return scenario_rows(
        registry,
        repo_root,
        source_id=MOVEMENTS,
        observation="Bevölkerungsstand am 31. Dezember",
        quantity="population",
        label="Ständige Wohnbevölkerung am 31. Dezember",
        unit="Personen",
        scenarios=("base", "low", "high"),
        years=(START_YEAR,),
        sexes=("men", "women"),
        ages=range(121),
        whole=True,
    )


def build_population_oldest_ages(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Population at 31.12.2025 of the reference scenario, ages 99 to 120.

    The model splits the class «99 und mehr» of the observed population by these numbers.

    Parameters
    ----------
    registry : SourceRegistry
        Sources of ``data/sources.yaml``.
    repo_root : pathlib.Path
        Root of the repository; the original files lie below it.

    Returns
    -------
    pandas.DataFrame
        Rows of :func:`scenario_rows`, values in persons.
    """
    return scenario_rows(
        registry,
        repo_root,
        source_id=MOVEMENTS,
        observation="Bevölkerungsstand am 31. Dezember",
        quantity="population",
        label="Ständige Wohnbevölkerung am 31. Dezember",
        unit="Personen",
        scenarios=("base",),
        years=(START_YEAR,),
        sexes=("men", "women"),
        ages=range(OLDEST_OBSERVED, 121),
        whole=True,
    )


def build_mortality_rates(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Prospective death probabilities of the reference scenario, 2025 and 2055, ages 0 to 110.

    Parameters
    ----------
    registry : SourceRegistry
        Sources of ``data/sources.yaml``.
    repo_root : pathlib.Path
        Root of the repository; the original files lie below it.

    Returns
    -------
    pandas.DataFrame
        Rows of :func:`scenario_rows`, values as probability per year (share).
    """
    return scenario_rows(
        registry,
        repo_root,
        source_id=RATES,
        observation="Prospektive Sterbewahrscheinlichkeiten",
        quantity="death_probability",
        label="Prospektive Sterbewahrscheinlichkeit",
        unit="Wahrscheinlichkeit pro Jahr (0,01 = 1 %)",
        scenarios=("base",),
        years=MORTALITY_YEARS,
        sexes=("men", "women"),
        ages=range(111),
        at_most_one=True,
    )


def build_fertility_rates(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Fertility rates by age of the mother (15 to 49), three scenarios, three support years.

    Parameters
    ----------
    registry : SourceRegistry
        Sources of ``data/sources.yaml``.
    repo_root : pathlib.Path
        Root of the repository; the original files lie below it.

    Returns
    -------
    pandas.DataFrame
        Rows of :func:`scenario_rows`, values in children per woman and year.
    """
    return scenario_rows(
        registry,
        repo_root,
        source_id=RATES,
        observation="Geburtenziffern",
        quantity="fertility_rate",
        label="Geburtenziffer",
        unit="Kinder je Frau und Jahr",
        scenarios=("base", "low", "high"),
        years=SUPPORT_YEARS,
        sexes=("women",),
        ages=range(15, 50),
        at_most_one=True,
    )


def build_immigration_by_age(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Immigrations by sex and age (0 to 120), three scenarios, three support years.

    Parameters
    ----------
    registry : SourceRegistry
        Sources of ``data/sources.yaml``.
    repo_root : pathlib.Path
        Root of the repository; the original files lie below it.

    Returns
    -------
    pandas.DataFrame
        Rows of :func:`scenario_rows`, values in persons per year.
    """
    return scenario_rows(
        registry,
        repo_root,
        source_id=MOVEMENTS,
        observation="Einwanderungen",
        quantity="immigration",
        label="Einwanderungen",
        unit="Personen pro Jahr",
        scenarios=("base", "low", "high"),
        years=SUPPORT_YEARS,
        sexes=("men", "women"),
        ages=range(121),
        whole=True,
    )


def build_emigration_rates(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Emigration rates by sex and age (0 to 110), three scenarios, three support years.

    Parameters
    ----------
    registry : SourceRegistry
        Sources of ``data/sources.yaml``.
    repo_root : pathlib.Path
        Root of the repository; the original files lie below it.

    Returns
    -------
    pandas.DataFrame
        Rows of :func:`scenario_rows`, values as share of the population at 1 January per year.
    """
    return scenario_rows(
        registry,
        repo_root,
        source_id=RATES,
        observation="Auswanderungsziffern",
        quantity="emigration_rate",
        label="Auswanderungsziffer",
        unit="Anteil des Bestands am 1. Januar pro Jahr (0,01 = 1 %)",
        scenarios=("base", "low", "high"),
        years=SUPPORT_YEARS,
        sexes=("men", "women"),
        ages=range(111),
        at_most_one=True,
    )


Build = Callable[[SourceRegistry, Path], pd.DataFrame]
TABLES: dict[str, Build] = {
    "population_observed": build_population_observed,
    "population_before_start": build_population_before_start,
    "population_scenarios": build_population_scenarios,
    "population_oldest_ages": build_population_oldest_ages,
    "mortality_rates": build_mortality_rates,
    "fertility_rates": build_fertility_rates,
    "immigration_by_age": build_immigration_by_age,
    "emigration_rates": build_emigration_rates,
}


def with_count_check(name: str) -> Build:
    """The build function of a table, with the check of its number of values.

    Parameters
    ----------
    name : str
        Name of the table, a key of ``TABLES`` and ``EXPECTED_VALUES``.

    Returns
    -------
    Build
        Function ``(source register, repository root) -> table`` that raises a
        ``LayoutError`` if the table does not have the expected number of rows.
    """

    def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
        frame = TABLES[name](registry, repo_root)
        if len(frame) != EXPECTED_VALUES[name]:
            raise LayoutError(f"{name}: {len(frame)} Werte, erwartet {EXPECTED_VALUES[name]}")
        return frame

    return build


def main() -> int:
    """Write or check all eight files.

    Returns
    -------
    int
        Exit code: 0 if every file is written or up to date, 1 if one of them fails or differs
        (``--check``).
    """
    description = "Tabellen von Modul A (Demografie) aus den Würfeln des BFS schreiben"
    codes = [
        run_reference_script(
            with_count_check(name), TARGET_DIR / f"{name}.csv", EXTRA_COLUMNS, description
        )
        for name in TABLES
    ]
    return max(codes)


if __name__ == "__main__":
    sys.exit(main())

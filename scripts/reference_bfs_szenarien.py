"""Write the BFS population scenarios 2025 as reference values.

Reads the cube ``px-x-0104000000_101`` of the BFS (source ``bfs_szenarien_2025_altersklassen``,
original file in ``data/raw/``, decision Q-1.5; read with :func:`ahv_model.px.read_px`):
population at 31 December in persons, all nationalities, both sexes, scenarios ``base``,
``high``, ``low``, years 2024 to 2055 (the cube reaches 2075; the publication of the BFS reaches
2055). Writes ``validation/reference/bfs_szenarien_2025.csv`` with four quantities: the total
and the groups 0-19, 20-64 and 65+ years. All three scenarios are written, as the BFS
publishes them (decision Q-3.1). Every line names its source and its place in the cube (column
``at``, decision Q-1.7). The only calculation::

    population(group) = sum of population(age class) over the age classes of the group

Checks (a ``LayoutError`` instead of wrong numbers): the numbers read are finite, whole and not
negative; the total is the sum of the three groups (exactly); from 2025 on the total satisfies
``low <= base <= high`` (secures the assignment of the scenarios); there are 384 values.

Usage::

    uv run python scripts/reference_bfs_szenarien.py          # write the CSV file
    uv run python scripts/reference_bfs_szenarien.py --check  # only compare
"""

import math
import sys
from pathlib import Path

import pandas as pd

from ahv_model.px import PxTable, read_px
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

SOURCE_ID = "bfs_szenarien_2025_altersklassen"
CUBE = "px-x-0104000000_101"
TARGET = Path("validation/reference/bfs_szenarien_2025.csv")
YEARS = range(2024, 2056)
SCENARIOS = {  # scenario of the file -> value of «Szenario-Variante»
    "base": "Referenzszenario A-00-2025",
    "high": "'hohes' Szenario B-00-2025",
    "low": "'tiefes' Szenario C-00-2025",
}
NATIONALITY = "Staatsangehörigkeit - Total"
SEX = "Geschlecht - Total"
OBSERVATION = "Bevölkerungsstand am 31. Dezember"


def five_year_classes(first: int, last: int) -> list[str]:
    """The classes «0-4 Jahre», «5-9 Jahre», ... from the one starting at ``first`` to ``last``.

    Parameters
    ----------
    first : int
        Start age of the first class, in years.
    last : int
        Start age of the last class, in years.

    Returns
    -------
    list[str]
        The names of the five-year classes as the cube spells them.
    """
    return [f"{start}-{start + 4} Jahre" for start in range(first, last + 1, 5)]


LABEL = "Ständige Wohnbevölkerung am 31. Dezember"
QUANTITIES = {  # quantity: (end of the label, age classes that are summed); the total comes first
    "population_total": ("Total", ["Altersklasse - Total"]),
    "population_0_19": ("0–19 Jahre", five_year_classes(0, 15)),
    "population_20_64": ("20–64 Jahre", five_year_classes(20, 60)),
    "population_65_plus": ("65 Jahre und älter", [*five_year_classes(65, 110), "115-120 Jahre"]),
}


def read_ages(table: PxTable, scenario: str, year: int) -> dict[str, float]:
    """The population of every age class that is read, in one scenario and year.

    Parameters
    ----------
    table : PxTable
        The cube.
    scenario : str
        Scenario of the file: ``base``, ``high`` or ``low``.
    year : int
        The year (31 December).

    Returns
    -------
    dict[str, float]
        Age class as the cube names it -> population in persons.

    Raises
    ------
    LayoutError
        If a number is not finite, not whole or negative.
    """
    cell = {
        "Szenario-Variante": SCENARIOS[scenario],
        "Staatsangehörigkeit (Kategorie)": NATIONALITY,
        "Geschlecht": SEX,
        "Beobachtungseinheit": OBSERVATION,
        "Jahr": str(year),
    }
    names = [name for _, classes in QUANTITIES.values() for name in classes]
    ages = {name: float(table.select({**cell, "Altersklasse": name})) for name in names}
    if not all(math.isfinite(x) and x >= 0 and x == round(x) for x in ages.values()):
        raise LayoutError(
            f"Würfel {CUBE}, Szenario «{scenario}», Jahr {year}: "
            "eine Zahl ist nicht endlich, nicht ganz oder negativ"
        )
    return ages


def group_sums(ages: dict[str, float]) -> dict[str, float]:
    """The population of each quantity: the sum over its age classes.

    Parameters
    ----------
    ages : dict[str, float]
        Age class -> population in persons, as returned by :func:`read_ages`.

    Returns
    -------
    dict[str, float]
        Quantity (key of ``QUANTITIES``) -> population in persons.
    """
    return {q: sum(ages[name] for name in classes) for q, (_, classes) in QUANTITIES.items()}


def check_total(values: dict[str, float], scenario: str, year: int) -> None:
    """Total = sum of the three age groups (exactly).

    Parameters
    ----------
    values : dict[str, float]
        Quantity -> population in persons, the total first (order of ``QUANTITIES``).
    scenario : str
        Scenario of the file, for the message.
    year : int
        The year, for the message.

    Raises
    ------
    LayoutError
        If the total is not the sum of the groups 0-19, 20-64 and 65+.
    """
    total, *groups = values.values()
    if total != sum(groups):
        raise LayoutError(
            f"Würfel {CUBE}, Szenario «{scenario}», Jahr {year}: Total {total:.0f} ist nicht "
            f"die Summe der Altersgruppen 0–19, 20–64 und 65+ ({sum(groups):.0f})"
        )


def check_scenario_order(total: dict[str, float], year: int) -> None:
    """From 2025 on the total satisfies ``low <= base <= high`` (the scenarios are not swapped).

    Parameters
    ----------
    total : dict[str, float]
        Scenario -> total population in persons in one year.
    year : int
        The year; before 2025 nothing is checked.

    Raises
    ------
    LayoutError
        If the order of the three scenarios is not as expected.
    """
    if year >= 2025 and not total["low"] <= total["base"] <= total["high"]:
        raise LayoutError(
            f"Würfel {CUBE}, Jahr {year}: Reihenfolge der Szenarien nicht wie erwartet; "
            f"Total tief {total['low']:.0f}, Referenz {total['base']:.0f}, hoch {total['high']:.0f}"
        )


def location(scenario: str, classes: list[str], year: int) -> str:
    """The place of a value in the cube (column ``at``, decision Q-1.7).

    Parameters
    ----------
    scenario : str
        Scenario of the file: ``base``, ``high`` or ``low``.
    classes : list[str]
        The age classes of the value as the cube names them; more than one means a sum.
    year : int
        The year (31 December).

    Returns
    -------
    str
        The cube and the value of each dimension that was held, spelled as in the cube (the
        age class or classes as a single class or a sum).
    """
    first, last = classes[0], classes[-1]
    if first == last:
        ages = f"Altersklasse «{first}»"
    else:
        ages = f"Altersklassen «{first}» bis «{last}» (Summe)"
    return (
        f"Würfel {CUBE}: Szenario-Variante «{SCENARIOS[scenario]}», "
        f"Staatsangehörigkeit (Kategorie) «{NATIONALITY}», Geschlecht «{SEX}», {ages}, "
        f"Beobachtungseinheit «{OBSERVATION}», Jahr «{year}»"
    )


def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Read the cube and return one row per quantity, scenario and year.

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
        384 rows (3 scenarios x 32 years x 4 quantities) with the columns ``quantity``,
        ``label``, ``scenario`` (``base``, ``high`` or ``low``), ``year``, ``value`` (persons),
        ``unit``, ``source_id`` and ``at`` (place in the cube, decision Q-1.7).

    Raises
    ------
    LayoutError
        If a check of the module docstring fails or the number of values differs from 384.
    PxError
        If the cube cannot be read, or a dimension or value is missing in it.
    ReferenceValueError
        If the source or its original file is missing.
    """
    table = read_px(raw_file(registry, SOURCE_ID, repo_root))
    rows: list[dict[str, object]] = []
    for year in YEARS:
        total = {}
        for scenario in SCENARIOS:
            values = group_sums(read_ages(table, scenario, year))
            check_total(values, scenario, year)
            total[scenario] = values["population_total"]
            for quantity, (label, classes) in QUANTITIES.items():
                rows.append(
                    {
                        "quantity": quantity,
                        "label": f"{LABEL}, {label}",
                        "scenario": scenario,
                        "year": year,
                        "value": values[quantity],
                        "unit": "Personen",
                        "source_id": SOURCE_ID,
                        "at": location(scenario, classes, year),
                    }
                )
        check_scenario_order(total, year)
    if len(rows) != 384:  # 3 scenarios x 32 years x 4 quantities
        raise LayoutError(f"{len(rows)} Werte gelesen, erwartet sind 384")
    return pd.DataFrame(rows)


if __name__ == "__main__":
    description = "Referenzwerte aus den Bevölkerungsszenarien des BFS 2025 schreiben"
    sys.exit(run_reference_script(build, TARGET, (), description))

"""Write the observed population 2015 to 2025 of the BFS as reference values.

Reads the cube ``px-x-0102020000_103`` «Demografische Bilanz nach Alter» of the BFS (source
``bfs_demografische_bilanz_alter``, original file in ``data/raw/``, decision Q-1.5; read with
:func:`ahv_model.px.read_px`): population at 31 December, all nationalities, both sexes, years
2015 to 2025, in persons. Writes ``validation/reference/bfs_bevoelkerung_2015_2025.csv``
(scenario ``actual``) with four quantities: the total and the groups 0-19, 20-64 and 65+ years.
Every line names its source and its place in the cube (column ``at``, decisions Q-1.7 and
Q-3.1). The only calculation::

    population(group) = sum of population(age) over the single ages of the group

Checks (a ``LayoutError`` instead of wrong numbers): the numbers read are finite, whole and not
negative; the age «Ohne Angabe» is 0 in every year (otherwise persons are missing in the groups
and a person decides how to treat them); the total is the sum of the three groups (exactly);
there are 44 values.

Usage::

    uv run python scripts/reference_bfs_bevoelkerung.py          # write the CSV file
    uv run python scripts/reference_bfs_bevoelkerung.py --check  # only compare
"""

import math
import sys
from pathlib import Path

import pandas as pd

from ahv_model.px import PxTable, read_px
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

SOURCE_ID = "bfs_demografische_bilanz_alter"
CUBE = "px-x-0102020000_103"
TARGET = Path("validation/reference/bfs_bevoelkerung_2015_2025.csv")
YEARS = range(2015, 2026)
NATIONALITY = "Staatsangehörigkeit (Kategorie) - Total"
SEX = "Geschlecht - Total"
COMPONENT = "Bestand am 31. Dezember"
UNKNOWN = "Ohne Angabe"


def age_names(first: int, last: int) -> list[str]:
    """The ages ``first`` to ``last``: «0 Jahre», «1 Jahr», «2 Jahre», ..., «99 Jahre und mehr».

    Parameters
    ----------
    first : int
        First age, in years.
    last : int
        Last age, in years; 99 is the open class «99 Jahre und mehr».

    Returns
    -------
    list[str]
        The names of the ages as the cube spells them, in the order of the ages.
    """
    special = {1: "1 Jahr", 99: "99 Jahre und mehr"}
    return [special.get(age, f"{age} Jahre") for age in range(first, last + 1)]


LABEL = "Ständige Wohnbevölkerung am 31. Dezember"
QUANTITIES = {  # quantity: (end of the label, ages that are summed); the total comes first
    "population_total": ("Total", ["Alter - Total"]),
    "population_0_19": ("0–19 Jahre", age_names(0, 19)),
    "population_20_64": ("20–64 Jahre", age_names(20, 64)),
    "population_65_plus": ("65 Jahre und älter", age_names(65, 99)),
}


def read_ages(table: PxTable, year: int) -> dict[str, float]:
    """The population of every age that is read in one year, with «Ohne Angabe».

    Parameters
    ----------
    table : PxTable
        The cube.
    year : int
        The year (31 December).

    Returns
    -------
    dict[str, float]
        Age as the cube names it -> population in persons, including the age «Ohne Angabe».

    Raises
    ------
    LayoutError
        If a number is not finite, not whole or negative.
    """
    cell = {
        "Jahr": str(year),
        "Staatsangehörigkeit (Kategorie)": NATIONALITY,
        "Geschlecht": SEX,
        "Demografische Komponente": COMPONENT,
    }
    names = [name for _, group in QUANTITIES.values() for name in group]
    ages = {name: float(table.select({**cell, "Alter": name})) for name in [*names, UNKNOWN]}
    if not all(math.isfinite(x) and x >= 0 and x == round(x) for x in ages.values()):
        raise LayoutError(
            f"Würfel {CUBE}, Jahr {year}: eine Zahl ist nicht endlich, nicht ganz oder negativ"
        )
    return ages


def group_sums(ages: dict[str, float]) -> dict[str, float]:
    """The population of each quantity: the sum over its ages (not «Ohne Angabe»).

    Parameters
    ----------
    ages : dict[str, float]
        Age -> population in persons, as returned by :func:`read_ages`.

    Returns
    -------
    dict[str, float]
        Quantity (key of ``QUANTITIES``) -> population in persons.
    """
    return {q: sum(ages[name] for name in names) for q, (_, names) in QUANTITIES.items()}


def check_unknown_age(ages: dict[str, float], year: int) -> None:
    """«Ohne Angabe» must be 0, otherwise persons are missing in the groups.

    Parameters
    ----------
    ages : dict[str, float]
        Age -> population in persons, including «Ohne Angabe».
    year : int
        The year, for the message.

    Raises
    ------
    LayoutError
        If the age «Ohne Angabe» is not 0.
    """
    if ages[UNKNOWN] != 0:
        raise LayoutError(
            f"Würfel {CUBE}, Jahr {year}: Alter «{UNKNOWN}» ist {ages[UNKNOWN]:.0f} statt 0; diese "
            "Personen gehören zu keiner Altersgruppe, ein Mensch muss entscheiden, wie sie "
            "behandelt werden"
        )


def check_total(values: dict[str, float], year: int) -> None:
    """Total = sum of the three age groups (exactly).

    Parameters
    ----------
    values : dict[str, float]
        Quantity -> population in persons, the total first (order of ``QUANTITIES``).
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
            f"Würfel {CUBE}, Jahr {year}: Total {total:.0f} ist nicht die Summe der "
            f"Altersgruppen 0–19, 20–64 und 65+ ({sum(groups):.0f})"
        )


def location(year: int, ages: list[str]) -> str:
    """The place of a value in the cube (column ``at``, decision Q-1.7).

    Parameters
    ----------
    year : int
        The year (31 December).
    ages : list[str]
        The ages of the value as the cube names them; more than one means a sum.

    Returns
    -------
    str
        The cube and the value of each dimension that was held, spelled as in the cube (the
        age or ages as a single class or a sum).
    """
    first, last = ages[0], ages[-1]
    text = f"Alter «{first}»" if first == last else f"Alter «{first}» bis «{last}» (Summe)"
    return (
        f"Würfel {CUBE}: Jahr «{year}», Staatsangehörigkeit (Kategorie) «{NATIONALITY}», "
        f"Geschlecht «{SEX}», {text}, Demografische Komponente «{COMPONENT}»"
    )


def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Read the cube and return one row per quantity and year.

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
        44 rows (11 years x 4 quantities) with the columns ``quantity``, ``label``,
        ``scenario`` (``actual``), ``year``, ``value`` (persons), ``unit``, ``source_id`` and
        ``at`` (place in the cube, decision Q-1.7).

    Raises
    ------
    LayoutError
        If a check of the module docstring fails or the number of values differs from 44.
    PxError
        If the cube cannot be read, or a dimension or value is missing in it.
    ReferenceValueError
        If the source or its original file is missing.
    """
    table = read_px(raw_file(registry, SOURCE_ID, repo_root))
    rows: list[dict[str, object]] = []
    for year in YEARS:
        ages = read_ages(table, year)
        check_unknown_age(ages, year)
        values = group_sums(ages)
        check_total(values, year)
        for quantity, (label, names) in QUANTITIES.items():
            rows.append(
                {
                    "quantity": quantity,
                    "label": f"{LABEL}, {label}",
                    "scenario": "actual",
                    "year": year,
                    "value": values[quantity],
                    "unit": "Personen",
                    "source_id": SOURCE_ID,
                    "at": location(year, names),
                }
            )
    if len(rows) != 44:  # 11 years x 4 quantities
        raise LayoutError(f"{len(rows)} Werte gelesen, erwartet sind 44")
    return pd.DataFrame(rows)


if __name__ == "__main__":
    description = "Referenzwerte aus der Demografischen Bilanz des BFS 2015–2025 schreiben"
    sys.exit(run_reference_script(build, TARGET, (), description))

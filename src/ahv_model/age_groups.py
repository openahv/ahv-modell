"""Age groups for reporting: 0 to 19, 20 to 64 and 65 years and older.

These are the groups in which the BFS reports its population scenarios and for which the
tolerances of the comparison are fixed (``validation/reference/bfs_szenarien_2025.csv``,
``validation/tolerances.yaml``). They are a convention of reporting, not an input of the model:
the modules compute by single age, and the reference age of the AHV is a parameter.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

AGE_GROUPS: dict[str, tuple[int, int | None]] = {
    "population_0_19": (0, 20),
    "population_20_64": (20, 65),
    "population_65_plus": (65, None),
}
"""Column name -> first age and age after the last one (``None``: no upper limit)."""

GAIN_AGE = AGE_GROUPS["population_65_plus"][0]
"""Age at which the gained life expectancy is measured, as in the tables of the BFS and the BSV. A
fixed age, not the reference age: a higher reference age shortens the remaining life expectancy at
that age, but nobody dies earlier (Entscheid L-3.6)."""

AGE_GROUP_COLUMNS: dict[str, tuple[str, str]] = {
    "population_0_19": ("Bevölkerung von 0 bis 19 Jahren", "Personen"),
    "population_20_64": ("Bevölkerung von 20 bis 64 Jahren", "Personen"),
    "population_65_plus": ("Personen ab 65 Jahren", "Personen"),
}
"""German label and unit of each column."""


def population_by_age_group(years: np.ndarray, population: np.ndarray) -> pd.DataFrame:
    """Sum the population over sex and the ages of each group.

    Parameters
    ----------
    years : np.ndarray
        The model years.
    population : np.ndarray
        Population at 31 December, ``[year, sex, age]`` by single age from 0.

    Returns
    -------
    pd.DataFrame
        One row per year with the columns of :data:`AGE_GROUPS`.
    """
    columns = {
        name: population[:, :, first:after_last].sum(axis=(1, 2))
        for name, (first, after_last) in AGE_GROUPS.items()
    }
    return pd.DataFrame(columns, index=pd.Index(years, name="year"))


AGE_CLASS_YEARS = 5
"""Width of the age classes in which the pension statistics report the helplessness allowance
(60 to 64 years, 65 to 69 years, …). A convention of that statistics, not an input."""


def population_by_age_class(population: np.ndarray, first_class: int, n_classes: int) -> np.ndarray:
    """Sum the population over the ages of each five-year age class.

    Class ``k`` holds the ages from ``k · AGE_CLASS_YEARS`` to one year below the next class;
    the last class is open (all ages from its first one).

    Parameters
    ----------
    population : np.ndarray
        Population at 31 December, ``[year, sex, age]`` by single age from 0.
    first_class : int
        Number of the first class (12 stands for 60 to 64 years).
    n_classes : int
        Number of classes.

    Returns
    -------
    np.ndarray
        ``[year, sex, class]``.
    """
    classes = np.zeros((*population.shape[:2], n_classes))
    for position in range(n_classes):
        first_age = (first_class + position) * AGE_CLASS_YEARS
        last = population.shape[2] if position == n_classes - 1 else first_age + AGE_CLASS_YEARS
        classes[:, :, position] = population[:, :, first_age:last].sum(axis=2)
    return classes

"""The population at the end of the year before the base year (Entscheid C-5.8).

What flows over the base year (wages, helplessness allowances) needs the stocks at both ends of the
year. The model starts at the end of the base year; the end of the year before is observed.
"""

from __future__ import annotations

import numpy as np

from ahv_model.parameters import ResolvedParameters


def from_two_year_ends(parameters: ResolvedParameters) -> bool:
    """Whether yearly amounts follow the mean of two year ends (Entscheid C-5.8)."""
    return parameters.at_start("amounts_from_two_year_ends") > 0


def population_before_start(
    parameters: ResolvedParameters, population_start: np.ndarray
) -> np.ndarray:
    """Observed population at 31 December of the year before the base year.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the table ``population_before_start``.
    population_start : numpy.ndarray
        Persons at the end of the base year, ``[sex, age]`` from age 0. Its shares split the open
        class of the statistics («99 Jahre und mehr») into single ages.

    Returns
    -------
    numpy.ndarray
        Persons, ``[sex, age]`` in the shape of ``population_start``.
    """
    counted = parameters.tables["population_before_start"].at_year(int(parameters.years[0]) - 1)
    last = counted.shape[1] - 1
    result = np.zeros(population_start.shape)
    result[:, :last] = counted[:, :last]
    oldest = population_start[:, last:]
    result[:, last:] = counted[:, last:] * oldest / oldest.sum(axis=1, keepdims=True)
    return result

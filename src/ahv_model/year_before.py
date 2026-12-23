"""The first day of a year: the stocks of the December before (Entscheid C-5.8).

What flows over a year (wages, pensions, helplessness allowances) needs the stocks at both ends of
the year. The model starts at the end of the base year; the end of the year before is observed. On
1 January of a later year the people of the December before stand under the rules of the new year.
"""

from __future__ import annotations

import numpy as np

from ahv_model.parameters import ResolvedParameters


def from_two_year_ends(parameters: ResolvedParameters) -> bool:
    """Whether yearly amounts follow the mean of two year ends (Entscheid C-5.8)."""
    return parameters.at_start("amounts_from_two_year_ends") > 0


def ages_on_1_january(ages: np.ndarray) -> np.ndarray:
    r"""Reference ages of the people of the December before on 1 January of the next year.

    A lower reference age holds from 1 January on for everybody who is old enough, so the new age
    of the cohort counts. After a rise who has reached the old reference age keeps the pension, so
    the old one counts (Entscheide C-1.5 und C-5.8).

    Parameters
    ----------
    ages : numpy.ndarray
        Reference age of the cohort at each age, years, ``[year, sex, age]`` from age 0.

    Returns
    -------
    numpy.ndarray
        The lower of the two for the same cohort, ``[year - 1, sex, age]`` by the age in December;
        the entries of ``ages`` themselves, to the last bit, unless the age falls.
    """
    before = ages[:-1]
    a_year_later = np.concatenate([ages[1:, :, 1:], ages[1:, :, -1:]], axis=2)
    return np.where(a_year_later < before, a_year_later, before)


def population_before_start(
    parameters: ResolvedParameters, population_start: np.ndarray
) -> np.ndarray:
    """Population at 31 December of the year before the base year, from the statistics.

    Both ends of the base year belong to the same population. The comparison with the BSV starts
    from the population of the BFS scenario and not from the observed one (Entscheid D-4.2); the
    observed number of the year before then changes in the same proportion at every age.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the tables ``population_before_start`` and
        ``population_observed``.
    population_start : numpy.ndarray
        Persons at the end of the base year, ``[sex, age]`` from age 0. Its shares split the open
        class of the statistics («99 Jahre und mehr») into single ages.

    Returns
    -------
    numpy.ndarray
        Persons, ``[sex, age]`` in the shape of ``population_start``.
    """
    base_year = int(parameters.years[0])
    counted = parameters.tables["population_before_start"].at_year(base_year - 1)
    observed = parameters.tables["population_observed"].at_year(base_year)
    last = counted.shape[1] - 1
    result = np.zeros(population_start.shape)
    result[:, :last] = counted[:, :last] * (population_start[:, :last] / observed[:, :last])
    # The table of an earlier version counts the oldest by single age, the statistics as one class.
    oldest = observed[:, last:].sum(axis=1, keepdims=True)
    result[:, last:] = counted[:, last:] * (population_start[:, last:] / oldest)
    return result

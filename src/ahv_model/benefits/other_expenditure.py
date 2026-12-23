r"""Helplessness allowances and the other expenditure (decisions C-7.1 and C-7.2).

Method report, chapter «Leistungen», section «Weitere Leistungen» (`@sec-weitere-leistungen`,
equation `@eq-hilflosenentschaedigung`). :math:`t_0` is the base year, :math:`m_{\min}` the
minimum pension.

**Helplessness allowances** (decision C-7.1). Start is the amount of the operating account of the
base year, :math:`H(t_0)`. The statistics of December of the base year give for each five-year
age class :math:`j` and sex :math:`s` the allowances per person of the population,
:math:`b_{s,j}`, measured in minimum pensions; these amounts stay fixed relative to each other,
and the total follows the population by class :math:`P_{s,j}(t)` and the minimum pension:

.. math::

    H(t) = H(t_0)\, \frac{m_{\min}(t) \sum_{s,j} b_{s,j}\, \bar P_{s,j}(t)}
        {m_{\min}(t_0) \sum_{s,j} b_{s,j}\, \bar P_{s,j}(t_0)}

:math:`\bar P` is the mean of the population at both ends of the year (decision C-5.8).

**Other expenditure** (administration, aids, contributions to organisations, refunds; decision
C-7.2): the amount of the base year, the expenditure less the ordinary pensions and the
helplessness allowances of the operating account, grows with the ordinary pensions.
"""

from __future__ import annotations

import numpy as np

from ahv_model.age_groups import population_by_age_class
from ahv_model.benefits.drivers import scaled_with
from ahv_model.numerics import mean_of_year_ends
from ahv_model.parameters import ResolvedParameters


def helplessness_allowances(
    parameters: ResolvedParameters,
    population: np.ndarray,
    pension: np.ndarray,
    population_before: np.ndarray | None = None,
) -> np.ndarray:
    r"""Helplessness allowances per year, :math:`H(t)` (decision C-7.1).

    In each age class and sex the allowance per person, measured in minimum pensions, stays at
    the level of December of the base year; the amount of the accounts of the base year grows
    with the population by age class and sex and with the minimum pension (module docstring).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the sums of December by sex and age class and the amount of the
        accounts of the base year in million francs.
    population : numpy.ndarray
        Persons at 31 December, ``[year, sex, age]``.
    pension : numpy.ndarray
        :math:`m_{\min}(t)`, francs per month, ``[year]``.
    population_before : numpy.ndarray, optional
        Persons at the end of the year before the base year, ``[sex, age]``; then the mean of the
        two year ends counts (decision C-5.8), without it the population at 31 December.

    Returns
    -------
    numpy.ndarray
        :math:`H(t)`, million francs per year, ``[year]``.
    """
    sums = parameters.tables["helplessness_allowance_sums"]
    age_classes = population_by_age_class(population, sums.first_age, sums.values.shape[2])
    per_person = sums.at_year(int(parameters.years[0])) / age_classes[0]
    if population_before is not None:
        n_classes = sums.values.shape[2]
        before = population_by_age_class(population_before[None], sums.first_age, n_classes)[0]
        age_classes = mean_of_year_ends(age_classes, before)
    return scaled_with(
        parameters.at_start("helplessness_allowance_start"),
        pension * (per_person * age_classes).sum(axis=(1, 2)),
    )


def other_expenditure_start(parameters: ResolvedParameters) -> float:
    """Other expenditure of the base year: the total less pensions and helplessness allowances.

    Decision C-7.2.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the expenditure, the ordinary pensions and the helplessness
        allowances of the operating account of the base year, in million francs.

    Returns
    -------
    float
        Million francs.

    Raises
    ------
    ValueError
        If the expenditure of the base year is smaller than the two parts together.
    """
    remaining = (
        parameters.at_start("expenditure_start")
        - parameters.at_start("ordinary_pensions_start")
        - parameters.at_start("helplessness_allowance_start")
    )
    if remaining < 0:
        raise ValueError(
            "Modul C: Die Ausgaben des Basisjahres sind kleiner als die ordentlichen Renten und "
            "die Hilflosenentschädigungen zusammen."
        )
    return remaining

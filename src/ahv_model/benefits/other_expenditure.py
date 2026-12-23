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

With ``helplessness_onset_shift`` :math:`\lambda > 0` (@eq-pflege-beginn, decision L-3.6; 0 in
the base case) the
profile of the amounts moves to higher ages as life expectancy rises: a person aged :math:`a`
costs what a person aged :math:`a - \lambda\,(e_s(t) - e_s(t_0))` costs today, with the remaining
life expectancy :math:`e_s` at 65. :math:`H(t)` is multiplied by the ratio of the shifted to the
fixed profile (:func:`later_onset`).

**Other expenditure** (administration, aids, contributions to organisations, refunds; decision
C-7.2): the amount of the base year, the expenditure less the ordinary pensions and the
helplessness allowances of the operating account, grows with the ordinary pensions.
"""

from __future__ import annotations

import numpy as np

from ahv_model.age_groups import population_by_age_class
from ahv_model.benefits.drivers import scaled_with
from ahv_model.demography.mortality import life_expectancy
from ahv_model.numerics import mean_of_year_ends
from ahv_model.parameters import ResolvedParameters


def helplessness_allowances(
    parameters: ResolvedParameters,
    population: np.ndarray,
    pension: np.ndarray,
    population_before: np.ndarray | None = None,
    death_probability: np.ndarray | None = None,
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
    death_probability : numpy.ndarray, optional
        Death probabilities, ``[year, sex, age]``; needed only with a shift of the onset, which
        follows the remaining life expectancy at :data:`GAIN_AGE` (decision L-3.6).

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
    allowances = scaled_with(
        parameters.at_start("helplessness_allowance_start"),
        pension * (per_person * age_classes).sum(axis=(1, 2)),
    )
    shift = parameters.at_start("helplessness_onset_shift")
    if shift == 0 or death_probability is None:
        return allowances
    sexes = range(per_person.shape[0])
    remaining = np.stack(
        [life_expectancy(death_probability[:, sex], GAIN_AGE) for sex in sexes], axis=1
    )
    gain = shift * (remaining - remaining[0])
    return allowances * later_onset(population, per_person, sums.first_age, gain)


CLASS_WIDTH = 5
"""Years of age in one class of the statistics of the helplessness allowances."""

GAIN_AGE = 65
"""Age at which the gained life expectancy is measured. A fixed age, not the reference age: a higher
reference age shortens the remaining life expectancy at that age, but nobody dies earlier."""

YOUNGER_AGES = 20
"""Ages below :data:`GAIN_AGE` for which the profile goes on: more than any gain of the model."""


def later_onset(
    population: np.ndarray, per_person: np.ndarray, first_class: int, gain: np.ndarray
) -> np.ndarray:
    r"""Ratio of the allowances with a later onset to those with a fixed profile (decision L-3.6).

    The amount per person of the age classes from :data:`GAIN_AGE` on becomes a profile by single
    age: linear in the logarithm between the middles of the classes, continued below the first
    middle with the slope of the first two classes, constant above the last one, and scaled so
    that each class keeps its sum in the base year. The class below (women who retire at 64) stays
    out, because the IV pays the allowances of nearly everyone of that age.

    Parameters
    ----------
    population : numpy.ndarray
        Persons at 31 December, ``[year, sex, age]``.
    per_person : numpy.ndarray
        Allowance per person of the base year, any unit, ``[sex, class]``.
    first_class : int
        Number of the first class: its lowest age divided by :data:`CLASS_WIDTH`.
    gain : numpy.ndarray
        Years by which the profile moves to higher ages, ``[year, sex]``.

    Returns
    -------
    numpy.ndarray
        The ratio, ``[year]``; 1 where nothing moves.
    """
    amounts = per_person[:, GAIN_AGE // CLASS_WIDTH - first_class :]
    n_classes = amounts.shape[1]
    middles = GAIN_AGE + CLASS_WIDTH * np.arange(n_classes) + (CLASS_WIDTH - 1) / 2
    ages = np.arange(GAIN_AGE, population.shape[2])
    class_of_age = np.minimum((ages - GAIN_AGE) // CLASS_WIDTH, n_classes - 1)
    moved, fixed = np.zeros(len(population)), np.zeros(len(population))
    for sex, amount in enumerate(amounts):
        level = np.log(amount)
        slope = (level[1] - level[0]) / CLASS_WIDTH
        persons = population[:, sex, GAIN_AGE:]
        smooth = np.exp(np.interp(ages, middles, level) + np.minimum(ages - middles[0], 0) * slope)
        target = amount * np.bincount(class_of_age, persons[0], n_classes)
        scale = target / np.bincount(class_of_age, smooth * persons[0], n_classes)
        profile = smooth * scale[class_of_age]
        younger = profile[0] * np.exp(-slope * np.arange(YOUNGER_AGES, 0, -1))
        all_ages = np.arange(GAIN_AGE - YOUNGER_AGES, population.shape[2])
        whole = np.concatenate([younger, profile])
        fixed += (profile * persons).sum(axis=1)
        moved += (np.interp(ages - gain[:, sex, None], all_ages, whole) * persons).sum(axis=1)
    return moved / fixed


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

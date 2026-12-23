r"""Take-up rates and start values from the pension statistics of December of the base year.

Method report, chapter «Leistungen», section «Bezugsquote» (equations `@eq-quote-beobachtet`,
`@eq-vorbezug-maenner`, `@eq-vorbezug-frauen` and `@eq-basisjahr`). Decisions C-1.2 and C-1.3.

The statistics count pensions in Switzerland by sex and single age from the first observed age
:math:`a^{E}` (65 years) to an open class (100 years and older). Divided by the population they
give the observed take-up rate

.. math::

    \beta_s(a) = \frac{R^{\text{obs}}_s(a)}{P_s(a)}

The model needs the rate by years past the reference age, :math:`d = a - a^{R}`. All cohorts
observed from :math:`a^{E}` on share one reference age :math:`a^{R,\text{obs}}_s` (men 65, women
64), so the rate :math:`d` years past it is :math:`\beta_s(a^{R,\text{obs}}_s + d)`.

Below :math:`a^{E}` the statistics give one number per sex only. For men it fixes the rate of early
drawing :math:`v_m` (:func:`ahv_model.benefits.pensioners.early_rate`). For women the year of the
reference age itself lies below :math:`a^{E}`; their rate of early drawing follows that of men in
the proportion of the persons of one cohort who draw early (equation `@eq-vorbezug-frauen`), and the
number below :math:`a^{E}` then fixes their rate in the year of the reference age
(:func:`ahv_model.benefits.pensioners.first_rate_from_early_pensions`). With the rule of decision
C-1.6 (:mod:`ahv_model.benefits.women_take_up`) their rate in that year follows from the rate a year
later and the proportion of the men, and their rate of early drawing is a value of its own.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from ahv_model.benefits.pensioners import (
    early_rate,
    first_rate_from_early_pensions,
    take_up_profile,
)
from ahv_model.demography import MEN, WOMEN
from ahv_model.labour import SEX_NAMES
from ahv_model.parameters import ResolvedParameters


@dataclass(frozen=True)
class TakeUp:
    r"""Take-up rates from the pension statistics of December of the base year (decision C-1.2).

    Attributes
    ----------
    profile : numpy.ndarray
        :math:`\beta_s(d)` at the points :math:`d = d_0, d_0 + 1, \dots`, share of the
        population, ``[sex, point]``.
    first_offset : int
        :math:`d_0`, years past the reference age of the first point.
    first_observed_age : int
        :math:`a^{E}`, first age of the pension statistics, in years.
    """

    profile: np.ndarray
    first_offset: int
    first_observed_age: int


def take_up_from_statistics(
    parameters: ResolvedParameters, population: np.ndarray, reference_age: np.ndarray
) -> TakeUp:
    """Take-up profile that reproduces the old-age pensions in Switzerland of the base year.

    From the first observed age on the rates are observed. Below it the statistics give one
    number per sex: for men it fixes the rate of early drawing; women draw early in the
    proportion of the published numbers per cohort, and their number fixes the rate in the year
    of the reference age (module docstring; decision C-1.2).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the pension statistics and the start values of early drawing.
    population : numpy.ndarray
        :math:`P_s(a, t_0)`, persons at the end of the base year, ``[sex, age]``.
    reference_age : numpy.ndarray
        Reference age of each cohort in the base year in years, ``[sex, age]``.

    Returns
    -------
    TakeUp
        The profile of the take-up rate and where it starts.

    Raises
    ------
    ValueError
        If a fitted rate lies outside 0 to 1: start values, population and reference ages do
        not fit together (decision C-1.3).
    """
    counts = parameters.tables["old_age_pensions_switzerland"]
    first_observed_age = counts.first_age
    early_years = int(parameters.at_start("early_withdrawal_years"))
    offset = np.arange(population.shape[1]) - reference_age
    observed_rate = observed_take_up(
        counts.at_year(int(parameters.years[0])), population, first_observed_age
    )
    later_rates = rates_past_reference_age(
        observed_rate, reference_age[:, first_observed_age], first_observed_age, population.shape[1]
    )
    below = (early_years, first_observed_age)
    early_pensions = start_by_sex(parameters, "old_age_pensions_early")
    first_rate = observed_rate[:, 0].copy()  # men: observed at the first age of the statistics
    early = np.empty(len(SEX_NAMES))
    early[MEN] = early_rate(
        early_pensions[[MEN]], population[[MEN]], offset[[MEN]], first_rate[[MEN]], *below
    )[0]
    early[WOMEN] = (
        early[MEN]
        * parameters.at_start("early_withdrawals_cohort_women")
        / parameters.at_start("early_withdrawals_cohort_men")
    )
    if parameters.at_start("women_take_up_rule") > 0:  # decision C-1.6
        early[WOMEN] = parameters.at_start("early_withdrawal_rate_women")
        first_rate[WOMEN] = later_rates[WOMEN, 0] * first_rate[MEN] / later_rates[MEN, 0]
    else:
        first_rate[WOMEN] = first_rate_from_early_pensions(
            early_pensions[[WOMEN]], population[[WOMEN]], offset[[WOMEN]], early[[WOMEN]], *below
        )[0]
    fitted = np.concatenate([early, first_rate])
    if not ((fitted >= 0) & (fitted <= 1)).all():
        raise ValueError(
            "Modul C: Die Altersrenten des Basisjahres ergeben vor oder im Jahr des Referenzalters "
            "eine Bezugsquote unter 0 oder über 1. Startwerte der AHV-Statistik, Bevölkerung und "
            "Referenzalter passen nicht zusammen."
        )
    profile = take_up_profile(early, first_rate, later_rates, early_years)
    return TakeUp(profile, -(early_years + 1), first_observed_age)


def observed_take_up(
    pensions: np.ndarray, population: np.ndarray, first_observed_age: int
) -> np.ndarray:
    r"""Observed take-up rate :math:`\beta_s(a)` in the base year.

    Parameters
    ----------
    pensions : numpy.ndarray
        :math:`R^{\text{obs}}_s(a)`, pensions in December, ``[sex, age]`` from the first
        observed age; the last column is the open class.
    population : numpy.ndarray
        :math:`P_s(a)`, persons at the end of the base year, ``[sex, age]`` from age 0.
    first_observed_age : int
        :math:`a^{E}`, in years.

    Returns
    -------
    numpy.ndarray
        :math:`\beta_s(a)`, share, ``[sex, age]`` like ``pensions``; the open class relates to
        everybody of its ages.
    """
    open_class = first_observed_age + pensions.shape[1] - 1
    persons = population[:, first_observed_age : open_class + 1].copy()
    persons[:, -1] = population[:, open_class:].sum(axis=1)
    return pensions / persons


def rates_past_reference_age(
    observed_rate: np.ndarray,
    observed_reference_age: np.ndarray,
    first_observed_age: int,
    n_offsets: int,
) -> np.ndarray:
    r"""Take-up rates :math:`d = 1, 2, \dots` years past the reference age, from the observed ones.

    Parameters
    ----------
    observed_rate : numpy.ndarray
        :math:`\beta_s(a)`, ``[sex, age]`` from the first observed age.
    observed_reference_age : numpy.ndarray
        :math:`a^{R,\text{obs}}_s`, ``[sex]``, whole years.
    first_observed_age : int
        :math:`a^{E}`, in years.
    n_offsets : int
        Number of offsets :math:`d` wanted.

    Returns
    -------
    numpy.ndarray
        :math:`\beta_s(d)`, share, ``[sex, d]``; offsets beyond the open class of the statistics
        keep its rate.
    """
    offsets = np.arange(1, n_offsets + 1)
    column = offsets[None, :] + (observed_reference_age[:, None] - first_observed_age)
    column = np.clip(column.astype(int), 0, observed_rate.shape[1] - 1)
    return np.take_along_axis(observed_rate, column, axis=1)


def fixed_to_statistics(
    computed: np.ndarray,
    pensions: np.ndarray,
    early_pensions: np.ndarray,
    first_observed_age: int,
) -> np.ndarray:
    r"""Pensioners of the base year as the statistics count them (decision C-1.3).

    The base year is observed. From the first observed age on the pensions are those of the
    statistics by single age. The statistics give one number for the open class and one for
    all ages below :math:`a^{E}`; the computed pensioners spread each of them over its ages:

    .. math::

        R_s(a, t_0) = R^{\text{obs}}_s(a) \quad (a^{E} \le a < a^{\text{open}}), \qquad
        R_s(a, t_0) = \hat R_s(a)\, \frac{R^{\text{obs}}_s(G)}{\sum_{a' \in G} \hat R_s(a')}
        \quad (a \in G)

    with the computed pensioners :math:`\hat R_s` and :math:`G` the open class or the ages below
    :math:`a^{E}`. With the reference ages of current law the profile meets the statistics
    anyway; the rule keeps the base year as observed whatever the reference ages are set to.

    Parameters
    ----------
    computed : numpy.ndarray
        :math:`\hat R_s(a)`, population times take-up rate, persons, ``[sex, age]`` from age 0.
    pensions : numpy.ndarray
        :math:`R^{\text{obs}}_s(a)`, ``[sex, age]`` from the first observed age; the last
        column is the open class.
    early_pensions : numpy.ndarray
        Observed pensions below the first observed age, ``[sex]``.
    first_observed_age : int
        :math:`a^{E}`, in years.

    Returns
    -------
    numpy.ndarray
        :math:`R_s(a, t_0)`, pensions, ``[sex, age]`` from age 0.

    Raises
    ------
    ValueError
        If the rates give no pensions where the statistics count some.
    """
    open_class = first_observed_age + pensions.shape[1] - 1
    fixed = computed.copy()
    fixed[:, first_observed_age:open_class] = pensions[:, :-1]
    groups = (
        (slice(None, first_observed_age), early_pensions),
        (slice(open_class, None), pensions[:, -1]),
    )
    for ages, observed in groups:
        total = computed[:, ages].sum(axis=1)
        if ((total <= 0) & (observed > 0)).any():
            raise ValueError(
                "Modul C: Die Bezugsquoten ergeben im Basisjahr keine Renten, wo die "
                "AHV-Statistik welche zählt. Referenzalter und Statistik passen nicht zusammen."
            )
        share = np.divide(observed, total, out=np.zeros(len(total)), where=total > 0)
        fixed[:, ages] = computed[:, ages] * share[:, None]
    return fixed


def start_by_sex(parameters: ResolvedParameters, name: str) -> np.ndarray:
    """The start values ``<name>_men`` and ``<name>_women`` side by side.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.
    name : str
        Name of the start value without the sex.

    Returns
    -------
    numpy.ndarray
        The values of the base year, ``[sex]``, in the unit of the parameter.
    """
    return np.array([parameters.at_start(f"{name}_{sex}") for sex in SEX_NAMES])

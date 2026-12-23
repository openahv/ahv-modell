r"""Children's pensions by the age of the children and of their parents (decision C-2.10).

Method report, chapter «Leistungen», section «Kinderrenten» (`@eq-kinder-bestand`,
`@eq-kinder-anspruch` and `@eq-kinder-treiber`). Sources: Art. 22ter, 25 and 40 para. 3 AHVG, live
births by age of the father and of the mother (BFS).

An old-age pensioner has a children's pension for each child under 18, or in education under the
age limit :math:`a^{\text{Aus}}` (25). **The number of children** follows from the births by age
of the parent. Of the parents who had a child in the year :math:`t - k`, those who live on have
a child aged :math:`k` at the end of the year :math:`t`:

.. math::

    N_s(a, k, t) = N_s(a - 1, k - 1, t - 1)\,\bigl(1 - q_s(a, t)\bigr), \qquad
    N_s(a, 0, t) = G_s(a, t)

with the births :math:`G_s(a, t)` to parents of the sex :math:`s` and the age :math:`a`. Up to the
base year they are counted, afterwards the births of the year are spread over the ages of the
parents: fathers with their birth rates of the last years, mothers with the rates of module A.

**Claims.** The share of a cohort that has reached its reference age is :math:`w`, the share of the
children of an age with a claim is :math:`e`:

.. math::

    K(t) = \sum_{s, a, k} w_s(a, t)\, e(k, t)\, N_s(a, k, t), \qquad
    w = \min\bigl(1, \max(0,\, a - a^{R}_s + 1)\bigr)

:math:`e = 1` up to 17 years, then the share in education :math:`e_{18}(1 - \delta)^{k - 18}` below
the age limit. Early drawing gives no children's pension (Art. 40 para. 3 AHVG), so the reference
age counts and not the age at which the pension is drawn.

**Drivers.** Switzerland: :math:`K(t) / K(t_0)`. Abroad there are no births by age of the parents:
the old driver of decision C-2.6 under current law, times the change that a reform of the
reference age or of the age limit makes in Switzerland.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from ahv_model.age_groups import AGE_CLASS_YEARS
from ahv_model.benefits.drivers import population_between
from ahv_model.demography import MEN, WOMEN, DemographyResults
from ahv_model.parameters import ResolvedParameters
from ahv_model.year_before import ages_on_1_january


@dataclass(frozen=True)
class PensionerCounts:
    """Old-age pensions in December by place, ``[year, sex]``."""

    switzerland: np.ndarray
    """In Switzerland."""
    abroad: np.ndarray
    """Abroad."""
    switzerland_current_law: np.ndarray
    """In Switzerland with the reference ages of current law."""
    on_1_january: np.ndarray
    """Factor on the number of the December before on 1 January, ``[year - 1, sex]``."""


def child_pension_drivers(
    parameters: ResolvedParameters,
    demography: DemographyResults,
    reference_age: np.ndarray,
    current_law: np.ndarray,
    counts: PensionerCounts,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Drivers of the children's pensions in Switzerland and abroad (module docstring).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the tables of births by age of the parents.
    demography : DemographyResults
        Results of module A.
    reference_age : numpy.ndarray
        Reference age of the cohort at each age, ``[year, sex, age]``.
    current_law : numpy.ndarray
        The same under current law.
    counts : PensionerCounts
        Old-age pensions in December.

    Returns
    -------
    tuple of numpy.ndarray
        Switzerland and abroad, ``[year]``, in any unit: only the change since the base year counts.
        Then the factor by which a new age limit or a lower reference age changes the pensions of
        the December before on 1 January, ``[year - 1]``; 1 without a change (decision C-5.8).
    """
    limit = parameters["child_pension_age_limit"]
    legal = np.full(len(limit), limit[0])
    # The growth under current law and the effect of a reform, both by the driver of decision C-2.6.
    young_law, young = young_share(demography, legal), young_share(demography, limit)
    law_by_sex = counts.switzerland_current_law
    law = law_by_sex.sum(axis=1)
    abroad_law = (counts.abroad * law_by_sex / counts.switzerland).sum(axis=1)
    growth, growth_abroad = law * young_law, abroad_law * young_law
    reform = counts.switzerland.sum(axis=1) / law * young / young_law
    reform_abroad = counts.abroad.sum(axis=1) / abroad_law * young / young_law
    on_1_january = young_share(demography, np.append(limit[1:], limit[-1]))[:-1] / young[:-1]
    by_births = parameters.at_start("child_pension_growth_by_births") > 0
    by_age = parameters.at_start("child_pensions_by_parents_age") > 0
    if by_births or by_age:
        children = children_by_age(parameters, demography, int(np.ceil(limit.max())))
        claims_law = claims(parameters, children, current_law, legal)
        if by_births:
            growth = claims_law
        if by_age:
            entitled = claims(parameters, children, reference_age, limit)
            reform = entitled / claims_law
            reform_abroad = reform
            under_new_rules = claims(
                parameters, children[:-1], ages_on_1_january(reference_age), limit[1:]
            )
            on_1_january = under_new_rules / entitled[:-1]
    return growth * reform, growth_abroad * reform_abroad, on_1_january


def young_share(demography: DemographyResults, limit: np.ndarray) -> np.ndarray:
    """Share of the persons below the age limit in the population (decision C-2.6), ``[year]``."""
    population = demography.population.population
    return population_between(population, 0, limit).sum(axis=1) / population.sum(axis=(1, 2))


def claims(
    parameters: ResolvedParameters,
    children: np.ndarray,
    reference_age: np.ndarray,
    limit: np.ndarray,
) -> np.ndarray:
    r"""Children with a claim, :math:`K(t)` (@eq-kinder-anspruch).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the shares in education.
    children : numpy.ndarray
        :math:`N_s(a, k, t)`, ``[year, sex, age of the parent, age of the child]``.
    reference_age : numpy.ndarray
        :math:`a^{R}`, ``[year, sex, age]``.
    limit : numpy.ndarray
        :math:`a^{\text{Aus}}(t)`, age limit, ``[year]``.

    Returns
    -------
    numpy.ndarray
        :math:`K(t)`, children, ``[year]``.
    """
    reached = np.clip(np.arange(reference_age.shape[2]) - reference_age + 1, 0, 1)
    child = np.arange(children.shape[-1])
    adult = parameters.at_start("child_pension_education_age")
    in_education = parameters.at_start("education_share_at_18") * (
        1 - parameters.at_start("education_share_decline")
    ) ** np.maximum(child - adult, 0)
    entitled = np.where(child < adult, 1.0, in_education) * np.clip(limit[:, None] - child, 0, 1)
    return np.einsum("tsa,tk,tsak->t", reached, entitled, children)


def children_by_age(
    parameters: ResolvedParameters, demography: DemographyResults, ages: int
) -> np.ndarray:
    r"""Children by age and by sex and age of the parent, :math:`N_s(a, k, t)` (@eq-kinder-bestand).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the births by age of the parents.
    demography : DemographyResults
        Population, birth rates and death probabilities of module A.
    ages : int
        Number of ages of the children, from 0 on.

    Returns
    -------
    numpy.ndarray
        ``[year, sex, age of the parent, age of the child]`` for the years of the model.
    """
    births = births_by_parent(parameters, demography, ages - 1)
    q = demography.inputs.death_probability
    stock = np.zeros((*births.shape[1:], ages))
    result = np.zeros((len(q), *stock.shape))
    for position, born in enumerate(births):
        year = position - (ages - 1)  # 0 is the base year
        survival = 1 - q[max(year, 0)]
        older = np.zeros_like(stock)
        older[:, 1:, 1:] = stock[:, :-1, :-1] * survival[:, 1:, None]
        older[:, :, 0] = born
        stock = older
        if year >= 0:
            result[year] = stock
    return result


def births_by_parent(
    parameters: ResolvedParameters, demography: DemographyResults, years_before: int
) -> np.ndarray:
    r"""Births by sex and age of the parent, :math:`G_s(a, t)`.

    Counted up to the base year: fathers by single age, before 2007 only births within marriage,
    scaled with their ratio to all births; mothers by class of age, spread inside a class like the
    births of the base year. Afterwards the children aged 0 at the end of the year are spread over
    the parents in proportion to rate times population.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the tables ``births_by_age_of_father``,
        ``births_by_age_of_mother`` and ``population_observed``.
    demography : DemographyResults
        Results of module A.
    years_before : int
        Number of years before the base year; before its first year a table stays constant.

    Returns
    -------
    numpy.ndarray
        ``[year, sex, age]``, the first year is ``years_before`` years before the base year.
    """
    population = demography.population.population
    n_years, _, n_ages = population.shape
    base_year = int(parameters.years[0])
    past = np.arange(base_year - years_before, base_year + 1)
    births = np.zeros((years_before + n_years, 2, n_ages))

    fathers = parameters.tables["births_by_age_of_father"]
    columns = fathers.first_age + np.arange(fathers.values.shape[2])
    counted = fathers.in_years(past)[:, 0]
    married_only = past <= parameters.at_start("births_of_fathers_married_last_year")
    factor = np.where(married_only, parameters.at_start("births_all_per_married_birth"), 1.0)
    births[: len(past), MEN, columns] = counted * factor[:, None]

    first = demography.inputs.first_fertile_age
    profile = demography.inputs.fertility_profile
    fertile = np.arange(first, first + profile.shape[1])
    by_mother = population[:, WOMEN][:, fertile] * profile
    mothers = parameters.tables["births_by_age_of_mother"]
    group = np.minimum(fertile // AGE_CLASS_YEARS - mothers.first_age, mothers.values.shape[2] - 1)
    in_group = np.bincount(group, by_mother[0])
    births[: len(past), WOMEN, first : first + profile.shape[1]] = (
        mothers.in_years(past)[:, 0][:, group] * by_mother[0] / in_group[group]
    )

    rate = fathers_rate(parameters, n_ages)
    by_father = population[:, MEN] * rate
    newborn = population[:, :, 0].sum(axis=1)
    later = slice(len(past), None)
    births[later, MEN] = by_father[1:] * (newborn / by_father.sum(axis=1))[1:, None]
    births[later, WOMEN, first : first + profile.shape[1]] = (
        by_mother[1:] * (newborn / by_mother.sum(axis=1))[1:, None]
    )
    return births


def fathers_rate(parameters: ResolvedParameters, n_ages: int) -> np.ndarray:
    """Births per man and year by age, mean of the last years up to the base year, ``[age]``.

    The years are those of the parameter ``births_of_fathers_mean_years`` for which the population
    is observed too.
    """
    base_year = int(parameters.years[0])
    fathers = parameters.tables["births_by_age_of_father"]
    observed = parameters.tables["population_observed"]
    first = base_year - parameters.at_start("births_of_fathers_mean_years") + 1
    years = [int(y) for y in observed.years if first <= y <= base_year]
    ages = fathers.first_age + np.arange(fathers.values.shape[2])
    men = np.sum([observed.at_year(y)[MEN][ages - observed.first_age] for y in years], axis=0)
    rate = np.zeros(n_ages)
    rate[ages] = np.sum([fathers.at_year(y)[0] for y in years], axis=0) / men
    return rate

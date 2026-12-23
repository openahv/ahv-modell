r"""Claims that emigrants take with them (decision C-6.5).

Method report, chapter «Leistungen», section «Ansprüche der Ausgewanderten»
(`@sec-ausgewanderte`, equations `@eq-anspruch-ausgewanderte` and `@eq-renten-ausgewanderte`).

The pensions abroad follow those in Switzerland (decision C-6.1). That holds for the migration of
the scenarios of the BFS, whose emigrants are in the ratio measured from 2015 to 2025. If a
setting changes the migration, the pensions abroad have two parts:

* the pensions abroad with the migration of the scenario, computed as before, and
* the claims of the persons who emigrate in addition, or no longer emigrate.

**Claim of an emigrant.** Who leaves in the year of the birthday :math:`a` had at most
:math:`\min(\max(a - a^{Z}, 0), N_0)` contribution years, with the first age :math:`a^{Z}` that
counts and :math:`N_0` years for a full pension (Art. 29bis and 38 AHVG). The share
:math:`\lambda` of them turns up as a pension abroad (short stays, returns, refunds). With another
reference age a cohort contributes :math:`\Delta_s = a^{R}_s - \bar a^{R}_s` years longer
(:func:`years_more_to_contribute`), and its full career is as much longer:

.. math::

    \varphi_s(a, t) = \lambda\,
        \frac{\min(\max(a - a^{Z}, 0),\ N_0 + \Delta_s)}{N_0 + \Delta_s}

**Stock of claims** by sex and age, in full careers, with the additional emigrations
:math:`\Delta W^{-}_s = W^{-}_s - W^{-,\text{Sz}}_s` against the migration of the scenario and
the mortality of the resident population (steps 4 and 5 of module A):

.. math::

    B_s(a, t) = \bigl(1 - q_s(a, t)\bigr)\, B_s(a - 1, t - 1)
        + \Bigl(1 - \tfrac{1}{2}\, q_s(a, t)\Bigr)\, \varphi_s(a, t)\, \Delta W^{-}_s(a, t)

**Pensions** in minimum pensions, with the take-up rate :math:`\beta_s` and the mean pension
:math:`r_s` of the cohort in Switzerland, so that a reform of the reference age or of the
pension level reaches them too:

.. math::

    \Delta Z^{A,\text{Ausw}}_s(t) = \sum_a B_s(a, t)\, \beta_s(a, t)\, r_s(a, t)

With fewer emigrations than in the scenario :math:`B` is negative.

**Contribution years of who migrates in addition** (decision C-6.6; `@eq-beitragsjahre-wanderung`).
:math:`\lambda` describes all emigrants since 1961, many of whom stayed only briefly. A setting
changes something else: who leaves at the age :math:`a` pays no more from then on, whoever comes
pays from then on. The pensions may change by exactly these years, :math:`65 - a` of the
:math:`\bar J` years behind a mean pension. With another reference age both numbers change by
:math:`\Delta_s`. The part of a mean pension that is there at the age :math:`a` is

.. math::

    \ell_s(a, t) = 1 - \frac{\min\bigl(\max(a^{E} + \Delta_s - a, 0),\ N_0 + \Delta_s\bigr)}
        {\bar J + \Delta_s}

The model takes a whole mean pension away in Switzerland when somebody leaves and adds one when
somebody comes. An item of its own corrects both:

.. math::

    K_s(a, t) &= \bigl(1 - q_s\bigr)\, K_s(a - 1, t - 1)
        + \Bigl(1 - \tfrac{1}{2}\, q_s\Bigr)\, \ell_s(a, t)\,
        \bigl(\Delta W^{-}_s(a, t) - \Delta W^{+}_s(a, t)\bigr) \\
    \Delta Z^{\text{J}}_s(t) &= \sum_a \bigl(K_s(a, t) - B_s(a, t)\bigr)\, \beta_s(a, t)\, r_s(a, t)
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from ahv_model.demography.projection import Population, one_year_older
from ahv_model.labour import LabourResults
from ahv_model.parameters import ResolvedParameters


@dataclass(frozen=True)
class ScenarioMigration:
    """The run with the migration of the official scenario and every other setting unchanged.

    Attributes
    ----------
    population : Population
        Population and movements of module A.
    labour : LabourResults
        Module B for this population.
    """

    population: Population
    labour: LabourResults


def years_more_to_contribute(
    reference_age: np.ndarray, current_law: np.ndarray, entry_age: int
) -> np.ndarray:
    r"""Years :math:`\Delta_s` that each cohort contributes longer than under current law (C-6.6).

    The difference of its two reference ages in the year in which it reaches the entry age, so a
    cohort has one value from its birth on. Cohorts that reach it after the last year of the model
    have the value of that year.

    Parameters
    ----------
    reference_age, current_law : numpy.ndarray
        Reference age of the cohorts by the law of the run and by current law, ``[year, sex, age]``.
    entry_age : int
        :math:`a^{E}`, age up to which contribution years count under current law.

    Returns
    -------
    numpy.ndarray
        Years, ``[year, sex, age]``; zero under current law, negative with a lower reference age.
    """
    n_years, _, n_ages = reference_age.shape
    reached = np.arange(n_years)[:, None] - np.arange(n_ages) + entry_age
    change = reference_age[:, :, entry_age] - current_law[:, :, entry_age]
    return np.moveaxis(change[np.clip(reached, 0, n_years - 1)], 2, 1)


def claim_of_an_emigrant(
    parameters: ResolvedParameters, n_ages: int, more_years: np.ndarray | float = 0.0
) -> np.ndarray:
    r"""Claim :math:`\varphi_s(a, t)` by age at emigration, as a share of a full career.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters: ``emigrant_claim_share``, ``contribution_count_first_age`` and
        ``full_pension_contribution_years``. The years for a full pension are those of the base
        year; a reform of them acts through the level of the pensions (decision C-3.9).
    n_ages : int
        Number of ages of the model, from age 0.
    more_years : numpy.ndarray or float
        :math:`\Delta_s`, ``[year, sex, age]`` (:func:`years_more_to_contribute`); 0 under current
        law.

    Returns
    -------
    numpy.ndarray
        Share without unit, ``[age]`` or in the shape of ``more_years``.
    """
    full = parameters.at_start("full_pension_contribution_years") + more_years
    years = np.arange(n_ages) - parameters.at_start("contribution_count_first_age")
    return parameters.at_start("emigrant_claim_share") * np.clip(years, 0, full) / full


def share_paid_at(
    parameters: ResolvedParameters,
    n_ages: int,
    entry_age: int,
    more_years: np.ndarray | float = 0.0,
) -> np.ndarray:
    r"""Part :math:`\ell_s(a, t)` of a mean pension that is there at the age of a move (C-6.6).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters: ``resident_contribution_years`` and
        ``full_pension_contribution_years``.
    n_ages : int
        Number of ages of the model, from age 0.
    entry_age : int
        :math:`a^{E}`, age up to which contribution years count under current law.
    more_years : numpy.ndarray or float
        :math:`\Delta_s`, ``[year, sex, age]`` (:func:`years_more_to_contribute`); 0 under current
        law.

    Returns
    -------
    numpy.ndarray
        Share without unit, ``[age]`` or in the shape of ``more_years``: 1 from the reference age
        on, slightly below 0 for the young, because a full career is longer than the mean one.
    """
    full = parameters.at_start("full_pension_contribution_years") + more_years
    left = np.clip(entry_age + more_years - np.arange(n_ages), 0, full)
    return 1 - left / (parameters.at_start("resident_contribution_years") + more_years)


def claims_of_emigrants(
    additional: np.ndarray, death_probability: np.ndarray, claim: np.ndarray
) -> np.ndarray:
    """Stock of the claims taken abroad, :math:`B_s(a, t)` (module docstring).

    Parameters
    ----------
    additional : numpy.ndarray
        Emigrations beyond those of the scenario in persons, ``[year, sex, age]`` by the age
        reached in the year; the base year is not read.
    death_probability : numpy.ndarray
        Death probabilities of module A, share, ``[year, sex, age]``.
    claim : numpy.ndarray
        Claim by age at emigration, ``[age]`` or ``[year, sex, age]``
        (:func:`claim_of_an_emigrant`).

    Returns
    -------
    numpy.ndarray
        Full careers at 31 December, ``[year, sex, age]``; zero in the base year.
    """
    claims = np.zeros(additional.shape)
    arriving = (1 - death_probability / 2) * claim * additional
    for t in range(1, len(claims)):
        claims[t] = (1 - death_probability[t]) * one_year_older(claims[t - 1]) + arriving[t]
    return claims

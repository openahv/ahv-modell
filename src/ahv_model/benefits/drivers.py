r"""Values that follow a driver, and the population a driver counts.

Method report, chapter «Leistungen», section «Weitere Leistungen» (`@sec-weitere-leistungen`).
:math:`t_0` is the base year.

**Scaling with a driver.** Survivors' and children's pensions start from their stock in December
of the base year and follow a driver from law and demography (decisions C-2.1 to C-2.6);
helplessness allowances and the other expenditure start from the operating account of the base year
and follow a driver as well (decisions C-7.1 and C-7.2). All of them use one formula, with the start
value :math:`X(t_0)` and the driver :math:`D(t)` (here :math:`X` and :math:`D` stand for any value
and any driver):

.. math::

    X(t) = X(t_0)\,\frac{D(t)}{D(t_0)}

**Persons up to a bound.** :math:`P_s(a, t)` is the population at 31 December by sex :math:`s`
and single age :math:`a`. The persons from the age :math:`a^{B}` up to below the bound
:math:`a^{G}` count with the weight :math:`\lambda`; a bound that is not a whole number counts the
age in which it lies in part:

.. math::

    \sum_{a \ge a^{B}} P_s(a, t)\, \lambda(a), \qquad
    \lambda(a) = \min\bigl(1, \max(0,\ a^{G} - a)\bigr)

At 31 December the exact age of the persons of age :math:`a` lies between :math:`a` and
:math:`a + 1`; with an even spread, :math:`\lambda(a)` is the share of them still below
:math:`a^{G}` (decision C-2.8; equation `@eq-treiber-hinterlassene`).
"""

from __future__ import annotations

import numpy as np


def scaled_with(start_value: float, driver: np.ndarray) -> np.ndarray:
    r"""Value that follows a driver, :math:`X(t) = X(t_0)\,D(t) / D(t_0)`.

    Parameters
    ----------
    start_value : float
        :math:`X(t_0)`, in any unit.
    driver : numpy.ndarray
        :math:`D(t)`, ``[year]``, in any unit; the first entry is the base year.

    Returns
    -------
    numpy.ndarray
        :math:`X(t)`, ``[year]``, in the unit of ``start_value``; the first entry is the start
        value. A driver of zero in the base year gives no number; the check of the results of
        module C then names the column.
    """
    with np.errstate(divide="ignore", invalid="ignore"):
        return start_value * (driver / driver[0])


def population_between(
    population: np.ndarray, first_age: int | np.ndarray, upper_age: np.ndarray
) -> np.ndarray:
    r"""Persons from ``first_age`` up to below ``upper_age``, weighted with :math:`\lambda(a)`.

    A bound of 64.25 counts the ages up to 63 in full and the age 64 by a quarter; a bound of
    64 counts the ages up to 63 (formula in the module docstring).

    Parameters
    ----------
    population : numpy.ndarray
        :math:`P_s(a, t)`, persons at 31 December, ``[year, sex, age]`` by single age from 0.
    first_age : int or numpy.ndarray
        :math:`a^{B}`, the first age counted, in years: one age, or one per year ``[year]``.
    upper_age : numpy.ndarray
        :math:`a^{G}`, the bound in years, ``[year]``; it may have a fraction. Given as
        ``[year, sex, age]`` it is the bound of the cohort at each age (a reference age by
        year of birth).

    Returns
    -------
    numpy.ndarray
        Persons, ``[year, sex]``.
    """
    ages = np.arange(population.shape[2])
    by_cohort = upper_age.ndim == population.ndim
    upper = upper_age if by_cohort else upper_age[:, None, None]
    first = np.asarray(first_age)
    first = first[:, None, None] if first.ndim == 1 else first
    weight = np.where(ages >= first, np.clip(upper - ages, 0, 1), 0)
    return (population * weight).sum(axis=2)


PENSIONS_OF_A_COUPLE = 2
"""A couple has two pensions, each at most the maximum pension: their sum is at most twice it."""


def share_undone(cap: np.ndarray, base_cap: float, form: float) -> np.ndarray:
    r"""Part :math:`h` of the cut through the cap on a couple's pensions that a higher cap undoes.

    Each pension is at most the maximum pension, so a cap of twice the maximum pension cuts
    nothing. With the part :math:`x` of the way there from the cap :math:`f_0` of the base year
    (decision C-3.11; the credits follow the same form, decision C-3.13):

    .. math::

        x(t) = \frac{f(t) - f_0}{2 - f_0}, \qquad h(t) = 1 - \bigl(1 - x(t)\bigr)^{k}

    Parameters
    ----------
    cap : numpy.ndarray
        :math:`f(t)`, cap as a multiple of the maximum pension (1.5 is 150 percent), ``[year]``.
    base_cap : float
        :math:`f_0`, the cap of the base year (current law).
    form : float
        :math:`k`, the form of the costs between :math:`f_0` and 2 (parameter
        ``couple_cap_form``).

    Returns
    -------
    numpy.ndarray
        :math:`h(t)` between 0 and 1, ``[year]``; exactly 0 where the cap is that of the base
        year, and in every year if the base year has no cap (:math:`f_0 \ge 2`): then the
        statistics contain no cut to undo.

    Raises
    ------
    ValueError
        If the cap lies below that of the base year: how many couples a lower cap would cut is not
        published, so the model does not compute it (decision C-3.11).
    """
    if np.any(cap < base_cap):
        raise ValueError(
            "Modul C: Höchstbetrag der Renten eines Ehepaars: Einen Plafond unter dem geltenden "
            f"Recht ({base_cap:.0%} der Maximalrente) rechnet das Modell nicht, gefunden "
            f"{float(cap.min()):.0%}. Wie viele Ehepaare ein tieferer Plafond kürzen würde, ist "
            "nicht veröffentlicht (Entscheid C-3.11)."
        )
    if base_cap >= PENSIONS_OF_A_COUPLE:  # no cap in the base year: there is no cut to undo
        return np.zeros(len(cap))
    way = np.clip((cap - base_cap) / (PENSIONS_OF_A_COUPLE - base_cap), 0.0, 1.0)
    return 1.0 - (1.0 - way) ** form

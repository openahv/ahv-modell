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


def way_to_no_cap(cap: np.ndarray, base_cap: float) -> np.ndarray:
    r"""Part :math:`x(t)` of the way from today's cap on a couple's pensions to no cap at all.

    Each pension is at most the maximum pension, so a cap of twice the maximum pension cuts
    nothing: :math:`x = (f - f_0) / (2 - f_0)`, between 0 and 1 (decisions C-3.11 and C-3.13).

    Parameters
    ----------
    cap : numpy.ndarray
        :math:`f(t)`, cap as a multiple of the maximum pension, ``[year]``.
    base_cap : float
        :math:`f_0`, the cap of the base year.

    Returns
    -------
    numpy.ndarray
        :math:`x(t)`, ``[year]``; 0 in every year if the base year has no cap.
    """
    span = 2 - base_cap
    if span <= 0:
        return np.zeros(len(cap))
    return np.clip((cap - base_cap) / span, 0.0, 1.0)

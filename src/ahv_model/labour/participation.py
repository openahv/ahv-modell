r"""Labour force: population times participation rate.

Method report, chapter «Erwerb und Lohnsumme». Symbols as in the method report.
:math:`P_s(a, t)` is the population at 31 December by sex :math:`s` and age :math:`a` (module A);
:math:`\varepsilon_s(a, t)` is the labour force participation rate of the scenarios of the BFS,
in percent, in persons or in full-time equivalents (FTE), by single age 15 to 84 (Entscheid
B-2.1). From the age of 85 the rate is 0.

**Higher reference age**, @eq-referenzalter-erwerb (Entscheid B-2.2). The reference age
:math:`a^R_s(t, a)` belongs to the cohort of a person aged :math:`a` at the end of year :math:`t`
(:mod:`ahv_model.reference_age`; Entscheid C-1.1). The tables belong to current law, with the
reference age :math:`\bar a^R_s(t, a)` of the same cohort under current law. If a scenario sets a
higher reference age, older people work longer: from the age :math:`a_0` on, the rate of the
age younger by the difference :math:`\Delta a^R_s(t, a) = a^R_s(t, a) - \bar a^R_s(t, a)` applies:

.. math::

    \tilde\varepsilon_s(a, t) = \varepsilon_s\bigl(a - \Delta a^R_s(t, a), t\bigr)
        \quad (a \ge a_0), \qquad
    \tilde\varepsilon_s(a, t) = \varepsilon_s(a, t) \quad (a < a_0)

Between two ages the rate is interpolated linearly. Under current law :math:`\Delta a^R = 0` and
nothing changes. In the base year :math:`t_0` everybody has the reference age of current law, so
:math:`\Delta a^R_s(t_0, a) = 0`: the AHV income of that year is measured, and the model scales it
with the change of the labour volume from :math:`t_0` on (Entscheid C-1.3).

**Labour force** in persons, :math:`P^{\mathrm{erw}}_s(t)`, or in FTE, :math:`P^{\mathrm{VZÄ}}_s(t)`
with the rates in FTE (@eq-erwerbspersonen):

.. math::

    P^{\mathrm{erw}}_s(t) = \sum_a P_s(a, t)\, \frac{\tilde\varepsilon_s(a, t)}{100}

**Contributing labour force**, @eq-beitragspflicht (Entscheid B-2.3). Working children pay no
contributions until 31 December of the year in which they turn 17 (Art. 3 para. 2 let. a AHVG).
Counted at 31 December, they pay from the age :math:`a^B` on (18 under current law, parameter
``contribution_first_age``). The labour volume counts only the ages from :math:`a^B`:

.. math::

    \hat P^{\mathrm{erw}}_s(t) = \sum_{a \ge a^B} P_s(a, t)\, \frac{\tilde\varepsilon_s(a, t)}{100}

and :math:`\hat P^{\mathrm{VZÄ}}_s(t)` in the same way with the rates in FTE.

**Working pensioners**, @eq-freibetrag (Entscheid B-4.2). After the reference age, contributions
are owed only on the income above an allowance; in the year in which the reference age is
reached, the allowance applies in proportion (Art. 4 para. 2 let. b AHVG, Art. 6quater paras. 1
and 4 AHVV). A person counted at 31 December with age :math:`a` is on average :math:`a` years old
in the middle of the year. With :math:`d = a - a^R_s(t, a)` the model counts the share of the
year spent at or above the reference age as

.. math::

    \rho^{\text{J}}(d) = \min\bigl(1, \max(0, d + 1/2)\bigr), \qquad
    P^{R}_s(t) = \sum_a P_s(a, t)\, \frac{\tilde\varepsilon_s(a, t)}{100}\,
        \rho^{\text{J}}\bigl(a - a^R_s(t, a)\bigr)

:math:`P^R_s(t)` counts working pensioners in full years of allowance. Two refinements change the
contributions by less than 0.01 percent and are left out (Entscheid B-4.2): the exact average
over the birthdays of the year (piecewise quadratic) and the start of the allowance in the month
after the reference age is reached (Art. 6quater para. 1 AHVV). The reference age is the one of
each cohort, also for the women born 1960 to 1963 (AHV 21).
"""

from __future__ import annotations

import numpy as np


def reference_age_shift(reference_age: np.ndarray, current_law: np.ndarray) -> np.ndarray:
    r"""Years by which the reference age of a cohort lies above current law, :math:`\Delta a^R`.

    :math:`\Delta a^R_s(t, a) = a^R_s(t, a) - \bar a^R_s(t, a)` (@eq-referenzalter-erwerb;
    Entscheid B-2.2).

    Parameters
    ----------
    reference_age : numpy.ndarray
        :math:`a^R_s(t, a)`, reference age of the cohort at each age, years,
        ``[year, sex, age]`` by single age from 0.
    current_law : numpy.ndarray
        :math:`\bar a^R_s(t, a)`, the same under current law, to which the tables belong.

    Returns
    -------
    numpy.ndarray
        Years, ``[year, sex, age]``; 0 under current law, and always 0 in the base year.
    """
    return reference_age - current_law


def shift_for_reference_age(
    rates: np.ndarray, first_age: int, shift: np.ndarray, shift_first_age: np.ndarray
) -> np.ndarray:
    r"""Participation rates moved to older ages by :math:`\Delta a^R` from the age :math:`a_0` on.

    :math:`\tilde\varepsilon_s(a, t) = \varepsilon_s(a - \Delta a^R_s(t, a), t)` for
    :math:`a \ge a_0` (@eq-referenzalter-erwerb; Entscheid B-2.2), linear between two ages. If
    the shifted age lies outside the table, the rate of the nearest age of the table applies
    (``numpy.interp``).

    Parameters
    ----------
    rates : numpy.ndarray
        :math:`\varepsilon_s(a, t)`, participation rates in percent, ``[year, sex, age]``, ages
        from ``first_age``.
    first_age : int
        Age of the first column of ``rates``.
    shift : numpy.ndarray
        :math:`\Delta a^R_s(t, a)`, years, ``[year, sex, age]`` by single age from 0.
    shift_first_age : numpy.ndarray
        :math:`a_0` per year, years: the first age that moves (parameter
        ``participation_shift_first_age``).

    Returns
    -------
    numpy.ndarray
        :math:`\tilde\varepsilon_s(a, t)` in percent, same shape as ``rates``.
    """
    ages = first_age + np.arange(rates.shape[-1])
    shifted = rates.copy()
    for year in range(rates.shape[0]):
        for sex in range(rates.shape[1]):
            moving = ages >= shift_first_age[year]
            earlier_ages = ages[moving] - shift[year, sex, ages[moving]]
            shifted[year, sex, moving] = np.interp(earlier_ages, ages, rates[year, sex])
    return shifted


def labour_force(population: np.ndarray, rates: np.ndarray, first_age: int) -> np.ndarray:
    r"""Labour force :math:`P^{erw}_s(t) = \sum_a P_s(a, t)\, \tilde\varepsilon_s(a, t) / 100`.

    Method report, @eq-erwerbspersonen (Entscheid B-2.1).

    Parameters
    ----------
    population : numpy.ndarray
        :math:`P_s(a, t)`, population at 31 December, persons, ``[year, sex, age]`` by single
        age from 0.
    rates : numpy.ndarray
        Participation rates in percent, ``[year, sex, age]``, ages from ``first_age``. Ages
        above the table have no labour force.
    first_age : int
        Age of the first column of ``rates``.

    Returns
    -------
    numpy.ndarray
        Persons, or FTE if ``rates`` are in FTE, ``[year, sex]``.
    """
    after_last = first_age + rates.shape[-1]
    return (population[:, :, first_age:after_last] * rates / 100).sum(axis=2)


def contributing_only(
    rates: np.ndarray, first_age: int, first_contributing_age: np.ndarray
) -> np.ndarray:
    r"""Participation rates with 0 below the first contributing age :math:`a^B`.

    Method report, @eq-beitragspflicht (Art. 3 para. 2 let. a AHVG; Entscheid B-2.3).

    Parameters
    ----------
    rates : numpy.ndarray
        Participation rates in percent, ``[year, sex, age]``, ages from ``first_age``.
    first_age : int
        Age of the first column of ``rates``.
    first_contributing_age : numpy.ndarray
        :math:`a^B` per year, age at 31 December (parameter ``contribution_first_age``).

    Returns
    -------
    numpy.ndarray
        The rates in percent from :math:`a^B` on, 0 below; same shape as ``rates``.
    """
    ages = first_age + np.arange(rates.shape[-1])
    contributing = ages[None, None, :] >= first_contributing_age[:, None, None]
    return np.where(contributing, rates, 0.0)


def share_of_year_above(age_gap: np.ndarray) -> np.ndarray:
    r"""Share of the year spent at or above the reference age, :math:`\rho^{\text{J}}(d)`.

    :math:`\rho^{\text{J}}(d) = \min(1, \max(0, d + 1/2))` (@eq-freibetrag; Entscheid B-4.2).

    Parameters
    ----------
    age_gap : numpy.ndarray
        :math:`d = a - a^R`, the age at 31 December minus the reference age of the cohort,
        years, any shape.

    Returns
    -------
    numpy.ndarray
        Share of the year between 0 and 1, same shape as ``age_gap``.
    """
    return np.clip(age_gap + 1 / 2, 0, 1)


def working_pensioners(
    population: np.ndarray, rates: np.ndarray, first_age: int, reference_age: np.ndarray
) -> np.ndarray:
    r"""Working pensioners in full years of allowance, :math:`P^R_s(t)`.

    :math:`P^R_s(t) = \sum_a P_s(a, t)\,\tilde\varepsilon_s(a, t) / 100\,
    \rho^{\text{J}}(a - a^R_s(t, a))` (@eq-freibetrag; Art. 4 para. 2 let. b AHVG,
    Art. 6quater AHVV; Entscheid B-4.2).

    Parameters
    ----------
    population : numpy.ndarray
        :math:`P_s(a, t)`, population at 31 December, persons, ``[year, sex, age]`` by single
        age from 0.
    rates : numpy.ndarray
        :math:`\tilde\varepsilon_s(a, t)`, participation rates in persons, in percent,
        ``[year, sex, age]``, ages from ``first_age``.
    first_age : int
        Age of the first column of ``rates``.
    reference_age : numpy.ndarray
        :math:`a^R_s(t, a)`, years, ``[year, sex, age]`` by single age from 0.

    Returns
    -------
    numpy.ndarray
        Persons times share of the year (full years of allowance), ``[year, sex]``.
    """
    ages = first_age + np.arange(rates.shape[-1])
    share = share_of_year_above(ages[None, None, :] - reference_age[:, :, ages])
    return labour_force(population, rates * share, first_age)

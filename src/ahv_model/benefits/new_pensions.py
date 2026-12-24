r"""Rules that reach new pensions only: the year in which a cohort begins (decision C-3.11).

Method report, chapter «Leistungen», section «Regeln nur für neue Renten» (`@eq-beginn`).

Three levers leave the current pensions as they are: the cap for couples for new pensions only
(C-3.11), the child-raising and care credits (C-3.4) and the contribution years (C-3.9). A pension
keeps the rules of the year in which it begins. A cohort begins at its claiming age :math:`a^{B}_s`
(:func:`ahv_model.reference_age.claiming_reference_ages`), which is not the entry age :math:`a^{E}`
of the statistics if the reference age is another one. With the part of the cohort that has reached
the claiming age by the end of the year,

.. math::

    u_s(t, a) = \min\bigl(1,\ \max(0,\ a - a^{B}_s(t, a) + 1)\bigr),

the cohort of age :math:`a` began on average in the year

.. math::

    z_s(t, a) = \begin{cases}
        z_s(t - 1, a - 1) & u_s(t - 1, a - 1) = 1 \\
        t - u_s(t - 1, a - 1) & \text{otherwise}
    \end{cases}

A rule :math:`x(t)` counts with :math:`x(z)`, linear between two years: with a claiming age in
quarter years each of the two years gets its part of the cohort. After a fall of the reference age
the cohort begins in the first year of the reform at the earliest, because the claiming age of the
years before is the old one.

Before the claiming age only early drawers have a pension. For them the year in which the cohort
reaches the entry age counts, below it the calendar year, as under current law:
:math:`t - \max(a - a^{E}, 0)`.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, replace

import numpy as np

from ahv_model.benefits.pension_level import PensionLevels, cut_by, pension_by_cohort


@dataclass(frozen=True)
class NewPensionRules:
    """The levers on the new pensions, each ``[year, sex]`` (decisions C-3.4, C-3.9 and C-3.13)."""

    factor: np.ndarray
    """Contribution years (:func:`ahv_model.benefits.contribution_years.new_pension_factor`)."""
    shift: np.ndarray
    """Credits, in minimum pensions (:func:`ahv_model.benefits.credits.credit_shift`)."""
    lift: np.ndarray
    """Rise through a higher cap for couples, taken out of the shift
    (:func:`ahv_model.benefits.couple_cap.couple_cap_lift`)."""
    ceiling: np.ndarray
    """Maximum pension in minimum pensions, ``[year, 1]``."""

    def applied(self, trend: np.ndarray) -> np.ndarray:
        """Give the new pensions under these rules, up to the maximum pension.

        Parameters
        ----------
        trend : numpy.ndarray
            New pension by trend and structure alone, ``[year, sex]``.

        Returns
        -------
        numpy.ndarray
            In minimum pensions, ``[year, sex]``; ``trend`` to the last bit without a lever.
        """
        new = trend * self.factor
        credited = np.minimum(self.ceiling, new + self.shift / (1.0 + self.lift))
        return np.where(self.shift != 0, credited, new)


def beginning(claiming: np.ndarray) -> np.ndarray:
    r"""Year in which each cohort begins to draw its pensions, :math:`z_s(t, a)`.

    Parameters
    ----------
    claiming : numpy.ndarray
        :math:`a^{B}_s(t, a)` in years, ``[year, sex, age]``.

    Returns
    -------
    numpy.ndarray
        Position of the year, 0 is the base year and everything before it, same shape; a fraction
        between two years. For a cohort that has not begun, the position of the year itself.
    """
    reached = np.clip(np.arange(claiming.shape[2]) - claiming + 1.0, 0.0, 1.0)
    position = np.zeros(claiming.shape)
    for year in range(1, len(position)):
        before = reached[year - 1, :, :-1]
        position[year, :, 0] = year
        position[year, :, 1:] = np.where(before == 1.0, position[year - 1, :, :-1], year - before)
    return position


def rule_of_the_beginning(
    values: np.ndarray, begun: np.ndarray, share_claimed: np.ndarray, entry_age: int
) -> np.ndarray:
    r"""Value of a rule of the calendar years for the pensions of each cell.

    :math:`\phi\,x(z) + (1 - \phi)\,x(t - \max(a - a^{E}, 0))` with the share :math:`\phi` of the
    pensions that is drawn from the claiming age on.

    Parameters
    ----------
    values : numpy.ndarray
        :math:`x(t)`, ``[year]``; the value of the base year for everything before it.
    begun : numpy.ndarray
        :math:`z` (:func:`beginning`), ``[year, age]`` of one sex.
    share_claimed : numpy.ndarray
        :math:`\phi` (:func:`ahv_model.benefits.pensioners.share_at_reference_age`), same shape.
    entry_age : int
        :math:`a^{E}`.

    Returns
    -------
    numpy.ndarray
        ``[year, age]``; the value of one year to the last bit where both years are the same.
    """
    years = np.arange(len(values))
    age = np.arange(begun.shape[1])
    early = values[np.maximum(years[:, None] - np.maximum(age - entry_age, 0), 0)]
    return early + share_claimed * (np.interp(begun, years, values) - early)


def with_rules_of_the_beginning(
    levels: PensionLevels,
    claiming: np.ndarray,
    rules_at: Callable[[np.ndarray], NewPensionRules],
    reduction: np.ndarray | None,
    factor_of_the_cohorts: np.ndarray,
    ceiling: np.ndarray,
    entry_age: int,
) -> PensionLevels:
    """Give each cohort from its claiming age on the levers of the year in which it began.

    Parameters
    ----------
    levels : PensionLevels
        Mean pensions with the levers of the year in which a cohort reaches the entry age.
    claiming : numpy.ndarray
        Claiming age of the cohorts, ``[year, sex, age]``.
    rules_at : Callable
        The levers of the years at the positions ``[year, sex]``.
    reduction : numpy.ndarray or None
        Mean cut of early drawing of the cohort that reaches the entry age, ``[year, sex]``.
    factor_of_the_cohorts : numpy.ndarray
        Factor on the pensions of a cohort from the entry age on, ``[year, sex, age]``
        (:func:`ahv_model.benefits.women_take_up.factor_of_the_transition`).
    ceiling : numpy.ndarray
        Maximum pension in minimum pensions, ``[year]``.
    entry_age : int
        First age of the pension statistics.

    Returns
    -------
    PensionLevels
        The levels with the pensions of the cohorts changed that begin under other levers than those
        of the year in which they reach the entry age; ``levels`` itself without such cohorts.
    """
    last = len(claiming) - 1
    begun = beginning(claiming)

    def under_the_rules_of(position: np.ndarray) -> np.ndarray:
        first = np.floor(position).astype(int)
        one = rules_at(first).applied(levels.trend)
        other = rules_at(np.minimum(first + 1, last)).applied(levels.trend)
        return one + (position - first) * (other - one)

    at_entry = begun[:, :, entry_age]
    later = np.arange(last + 1)[:, None] + claiming[:, :, entry_age] - entry_age
    at_entry = np.where(claiming[:, :, entry_age] > entry_age, np.minimum(later, last), at_entry)
    new = under_the_rules_of(at_entry)
    by_cohort = levels.by_cohort.copy()
    age = np.arange(by_cohort.shape[2])
    if not np.array_equal(new, levels.by_income):
        rolled = pension_by_cohort(
            by_cohort[0, :, entry_age : entry_age + levels.ageing.shape[1]],
            cut_by(new, reduction, ceiling),
            levels.ageing,
            np.ones(1),
            entry_age,
            len(age),
            ceiling,
        )
        raised = np.minimum(ceiling[:, None, None], rolled * factor_of_the_cohorts)
        rolled = np.where(factor_of_the_cohorts != 1, raised, rolled)
        changed = (new != levels.by_income)[:, :, None]
        # The cohorts on the diagonals through the cells of the entry age.
        cohort = np.arange(last + 1)[:, None, None] - (age - entry_age)
        of_cohort = np.take_along_axis(
            np.broadcast_to(changed, claiming.shape), np.clip(cohort, 0, last), axis=0
        )
        affected = of_cohort & (cohort >= 1) & (age >= entry_age) & (age >= claiming)
        by_cohort = np.where(affected, rolled, by_cohort)
    for younger in range(int(np.floor(claiming.min())), entry_age):
        claimed = younger >= claiming[:, :, younger]
        claimed[0] = False
        if claimed.any():
            here = under_the_rules_of(np.where(claimed, begun[:, :, younger], at_entry * 0))
            differs = claimed & (here != levels.by_income)
            by_cohort[:, :, younger] = np.where(
                differs, cut_by(here, reduction, ceiling), by_cohort[:, :, younger]
            )
    if np.array_equal(by_cohort, levels.by_cohort):
        return levels
    return replace(levels, by_cohort=by_cohort)

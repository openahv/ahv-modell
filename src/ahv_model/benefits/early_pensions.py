r"""Pensions drawn before the claiming age under another reference age (decision C-1.7).

Method report, chapter «Leistungen», sections «Wirkung eines höheren Referenzalters» and «Tieferes
Referenzalter» (equations `@eq-jahre-kuerzung`, `@eq-hoehe-vorbezug-satz` and
`@eq-rente-vor-bezugsalter`).

A cohort claims its pensions at the age :math:`a^{B}_s`
(:func:`ahv_model.reference_age.claiming_reference_ages`). Who draws before that age draws early and
has the cut of Art. 40a AHVG from the first day on: at 63 as at 65 or 66. The cut counts every year
from the beginning of the window to the reference age of the law,

.. math::

    n^{K}_s(t, a) = n_c + e + \max\bigl(a^{R}_s(t, a) - a^{B}_s(t, a),\ 0\bigr),

with the :math:`n_c` years of current law and the extension :math:`e`
(:func:`ahv_model.reference_age.early_drawing_extension`). Against the new pension before the cut
an early pension is

.. math::

    \varepsilon_s(a, t) = \gamma\,\bigl(1 - \rho(t_B)\,n^{K}_s(t, a)\bigr), \qquad
    t_B = \max\bigl(t - \max(a - a^{F}_s(t, a),\ 0),\ t_0\bigr)

with the rate :math:`\rho` of the year :math:`t_B` in which the cohort reached the beginning
:math:`a^{F}_s = \bar a^{R}_s - n_c + \mu\,\Delta` of the window. Women of the transition cohorts
have small rates of their own (Art. 40c AHVG). They keep their level
:math:`\varepsilon_{\text{Ü}}`, and only years beyond their window cost the ordinary rate:
:math:`\varepsilon_{\text{Ü}} - \gamma\,\rho(t_0)\,\max(n^{K}_w - n_c, 0)`.

Below the claiming age (:math:`d = a - a^{B}_s < 0`) the mean pension of a cohort is

.. math::

    r_s(a, t) = \phi\,\bar r_s(a, t) + (1 - \phi)\,\varepsilon_s(a, t)\,\bar r^{0}_s(a, t).

:math:`\bar r_s` is the mean of the cohort with its cut :math:`\kappa_s`
(:func:`ahv_model.benefits.pension_level.cut_for_years_drawn`), :math:`\bar r^{0}_s` the same
without it, and :math:`\phi` the part of the pensions that is drawn from the claiming age on
(:func:`ahv_model.benefits.pensioners.share_at_reference_age`). From the claiming age on everybody
draws and the cohort carries the cut on average: :math:`\kappa_s` is the same cut, spread over the
cohort.

Cohorts with the reference age of current law are not touched, so every run without another
reference age stays the same to the last bit.
"""

from __future__ import annotations

from dataclasses import replace
from typing import TYPE_CHECKING, NamedTuple

import numpy as np

from ahv_model.benefits.pension_level import (
    PensionLevels,
    pension_before_the_cut,
    pension_by_cohort,
)
from ahv_model.demography import WOMEN
from ahv_model.parameters import ResolvedParameters

if TYPE_CHECKING:
    from ahv_model.benefits.women_take_up import EarlyDrawing


class CohortAges(NamedTuple):
    """Reference ages of the cohorts in years, each ``[year, sex, age]``."""

    law: np.ndarray
    """Reference age of the run, :math:`a^{R}_s`."""
    current_law: np.ndarray
    """Reference age under current law, :math:`\\bar a^{R}_s`."""
    claiming: np.ndarray
    """Age at which the cohort claims, :math:`a^{B}_s`."""


def early_pension_level(
    parameters: ResolvedParameters,
    ages: CohortAges,
    extension: np.ndarray,
    early: EarlyDrawing | None,
    level_men: float,
) -> np.ndarray:
    r"""Early pension against the new pension before the cut, :math:`\varepsilon_s(a, t)`.

    Formula in the module docstring.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the rate :math:`\rho(t)`, the years :math:`n^{\text{V}}_0` and
        the share :math:`\mu(t)` by which the earliest age rises.
    ages : CohortAges
        Reference ages of the cohorts.
    extension : numpy.ndarray
        :math:`e`, years by which the window is longer than under current law, ``[year, sex, age]``.
    early : EarlyDrawing or None
        Window and level of the women's early pensions
        (:func:`ahv_model.benefits.women_take_up.early_drawing_of_women`); ``None``: the women
        draw like the men.
    level_men : float
        :math:`\varepsilon^{\text{Vor}}_m`, observed early pension of the men against their new
        pension.

    Returns
    -------
    numpy.ndarray
        Share, ``[year, sex, age]``.
    """
    rate = parameters["early_withdrawal_reduction_rate"]
    uncut = pension_before_the_cut(parameters, level_men)
    window = np.full(extension.shape, parameters.at_start("early_withdrawal_years"))
    if early is not None:
        window = np.where(early.cells, early.years, window)
    years = window + extension + np.maximum(ages.law - ages.claiming, 0)
    rise = ages.law - ages.current_law
    beginning = (
        ages.current_law
        - window
        + parameters["early_withdrawal_minimum_age_shift"][:, None, None] * rise
    )
    drawn_for = np.maximum(np.arange(extension.shape[2]) - beginning, 0)
    # Between two years the interpolation gives both rates their part of the cohort.
    began = np.arange(len(rate))[:, None, None] - drawn_for
    level = uncut * (1 - np.interp(began, np.arange(len(rate)), rate) * years)
    if early is not None:
        more = np.maximum(years - window, 0)[:, WOMEN]
        own = early.level[:, WOMEN] - uncut * rate[0] * more
        level[:, WOMEN] = np.where(early.transition, own, level[:, WOMEN])
    return level


def with_early_pensions_cut(
    parameters: ResolvedParameters,
    levels: PensionLevels,
    new_pension: np.ndarray,
    ages: CohortAges,
    extension: np.ndarray,
    early: EarlyDrawing | None,
    level_men: float,
    share_claimed: np.ndarray,
    entry_age: int,
) -> PensionLevels:
    r"""Give who draws before the claiming age the cut pension at every age.

    Equation `@eq-rente-vor-bezugsalter`.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the maximum pension.
    levels : PensionLevels
        Mean pensions by cohort with the cut :math:`\kappa_s`.
    new_pension : numpy.ndarray
        :math:`r^{N}_s(t)` with the cut, ``[year, sex]``: the pensions below the entry age that are
        drawn from the claiming age on.
    ages : CohortAges
        Reference ages of the cohorts.
    extension, early, level_men
        As in :func:`early_pension_level`.
    share_claimed : numpy.ndarray
        :math:`\phi`, part of the pensions drawn from the claiming age on, ``[year, sex, age]``.
    entry_age : int
        :math:`a^{E}`, first age of the pension statistics.

    Returns
    -------
    PensionLevels
        The levels with the pensions of the cohorts changed that have another reference age and are
        below their claiming age or below the entry age; ``levels`` itself without such cohorts.
    """
    age = np.arange(levels.by_cohort.shape[2])
    cells = (ages.law != ages.current_law) & ((age < ages.claiming) | (age < entry_age))
    if not cells.any():
        return levels
    observed = slice(entry_age, entry_age + levels.ageing.shape[1])
    before_cut = pension_by_cohort(
        levels.by_cohort[0, :, observed],
        levels.by_income,
        levels.ageing,
        np.ones(1),
        entry_age,
        len(age),
        parameters["maximum_pension_factor"],
    )
    level = early_pension_level(parameters, ages, extension, early, level_men)
    cohort = np.where(age < entry_age, new_pension[:, :, None], levels.by_cohort)
    mixed = share_claimed * cohort + (1 - share_claimed) * level * before_cut
    return replace(levels, by_cohort=np.where(cells, mixed, levels.by_cohort))

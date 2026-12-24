r"""Pensions drawn before the claiming age under another reference age (decision C-1.7).

Method report, chapter «Leistungen», sections «Wirkung eines höheren Referenzalters» and «Tieferes
Referenzalter» (equations `@eq-jahre-kuerzung`, `@eq-hoehe-vorbezug-satz`,
`@eq-kuerzung-uebergang` and `@eq-rente-vor-bezugsalter`).

A cohort claims its pensions at the age :math:`a^{B}_s`
(:func:`ahv_model.reference_age.claiming_reference_ages`). Who draws before that age draws early and
has the cut of Art. 40a AHVG from the first day on: at 63 as at 65 or 66. The cut counts every year
from the beginning of the window to the reference age of the law,

.. math::

    n^{K}_s(t, a) = n_c + g\,\bigl(e + \max(a^{R}_s(t, a) - a^{B}_s(t, a),\ 0)\bigr),

with the :math:`n_c` years of current law and the extension :math:`e`
(:func:`ahv_model.reference_age.early_drawing_extension`). A cohort that could draw early before the
reform was in force keeps the cut of that law, :math:`g = 0`
(:func:`ahv_model.reference_age.draws_under_the_new_law`), so nothing changes before the reform
starts. Against the new pension before the cut an early pension is

.. math::

    \varepsilon_s(a, t) = \gamma\,\bigl(1 - \rho(t_B)\,n^{K}_s(t, a)\bigr), \qquad
    t_B = \max\bigl(t - \max(a - a^{F}_s(t, a),\ 0),\ t_0\bigr)

with the rate :math:`\rho` of the year :math:`t_B` in which the cohort reached the beginning
:math:`a^{F}_s = \bar a^{R}_s - n_c + g\,\mu\,\max(\Delta, 0)` of the window.

After a fall of the reference age the cut comes back for the years that nobody draws early any more.
A cohort that began before the reform has drawn early until the reform started, so its mean cut
:math:`\kappa_s` counts the age at which it began to claim, in the year :math:`z`
(:func:`ahv_model.benefits.new_pensions.beginning`), and not the new reference age:

.. math::

    e = \max\bigl(a^{E} - (t - z_s(t, a^{E})) - \bar a^{R}_s,\ -n_c\bigr).

Women of the transition cohorts have small rates of their own (Art. 40c AHVG) and the level
:math:`\varepsilon_{\text{Ü}}` for their :math:`n_c` years. With :math:`x` years more they lose the
ordinary rate :math:`\rho`, with :math:`x` years less they get back their own cut for these years:

.. math::

    \delta(x) = \gamma\,\rho\,\max(x, 0)
        + \frac{\gamma - \varepsilon_{\text{Ü}}}{n_c}\,\min(x, 0), \qquad
    \varepsilon_w = \varepsilon_{\text{Ü}} - \delta(n^{K}_w - n_c).

More of them draw early (:math:`v_{\text{Ü}}` instead of :math:`v_{\text{N}}`, decision C-1.6), so
their cohort carries

.. math::

    \kappa_w(t) = \rho(t)\,(1 - \lambda)\Delta + \omega_{\text{Ü}}\,\delta(e), \qquad
    \omega_{\text{Ü}} = \frac{v_{\text{Ü}}(t)}{\beta_w(1)}

under the new law, and :math:`(1 - \omega_{\text{Ü}})\,\rho(t)\,(1 - \lambda)\Delta` if its early
drawers keep the old one.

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
    """Reference age of the law in force in the year, :math:`a^{R}_s`: before the first year of a
    reform that of current law."""
    current_law: np.ndarray
    """Reference age under current law, :math:`\\bar a^{R}_s`."""
    claiming: np.ndarray
    """Age at which the cohort claims, :math:`a^{B}_s`."""
    new_law: np.ndarray
    """:math:`g`, whether the cohort begins to draw early only under the reform."""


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
    more = np.where(ages.new_law, extension + np.maximum(ages.law - ages.claiming, 0), 0.0)
    years = window + more
    moved = parameters["early_withdrawal_minimum_age_shift"][:, None, None] * np.maximum(
        ages.law - ages.current_law, 0.0
    )
    beginning = ages.current_law - window + np.where(ages.new_law, moved, 0.0)
    drawn_for = np.maximum(np.arange(extension.shape[2]) - beginning, 0)
    # Between two years the interpolation gives both rates their part of the cohort.
    began = np.arange(len(rate))[:, None, None] - drawn_for
    at_start = np.interp(began, np.arange(len(rate)), rate)
    level = uncut * (1 - at_start * years)
    if early is not None:
        lost = lost_by_the_transition(
            parameters, uncut, more[:, WOMEN], window[:, WOMEN], at_start[:, WOMEN]
        )
        own = early.level[:, WOMEN] - lost
        level[:, WOMEN] = np.where(early.transition, own, level[:, WOMEN])
    return level


def years_more_of_the_cohorts(
    window: np.ndarray,
    ages: CohortAges,
    begun: np.ndarray,
    early_years: np.ndarray,
    entry_age: int,
) -> np.ndarray:
    """Years by which each cohort draws early longer than under current law, for its mean cut.

    :math:`e` of the module docstring: after a rise that of the window, after a fall only the years
    that fall away from the start of the reform on.

    Parameters
    ----------
    window : numpy.ndarray
        Extension of the window, ``[year, sex, age]``
        (:func:`ahv_model.benefits.women_take_up.window_change`).
    ages : CohortAges
        Reference ages of the cohorts.
    begun : numpy.ndarray
        Position of the year in which the cohort begins to claim, same shape
        (:func:`ahv_model.benefits.new_pensions.beginning`).
    early_years : numpy.ndarray
        :math:`n_c`, same shape.
    entry_age : int
        :math:`a^{E}`, first age of the pension statistics.

    Returns
    -------
    numpy.ndarray
        :math:`e` of the cohort that reaches the entry age, years, ``[year, sex]``.
    """
    law, current_law = ages.law[:, :, entry_age], ages.current_law[:, :, entry_age]
    since = np.arange(len(begun))[:, None] - begun[:, :, entry_age]
    drawn = np.maximum(entry_age - since - current_law, -early_years[:, :, entry_age])
    return np.where(law < current_law, drawn, window[:, :, entry_age])


def lost_by_the_transition(
    parameters: ResolvedParameters,
    uncut: float,
    more: np.ndarray,
    window: np.ndarray,
    rate: np.ndarray,
) -> np.ndarray:
    r"""What an early pension of the transition cohorts loses with more or fewer years.

    :math:`\delta(x)` of the module docstring.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the level :math:`\varepsilon_{\text{Ü}}`.
    uncut : float
        :math:`\gamma` (:func:`ahv_model.benefits.pension_level.pension_before_the_cut`).
    more : numpy.ndarray
        :math:`x`, years drawn before the reference age beyond those of current law.
    window : numpy.ndarray
        :math:`n_c`, years of current law, same shape.
    rate : numpy.ndarray
        :math:`\rho`, ordinary rate when the early drawing began, same shape.

    Returns
    -------
    numpy.ndarray
        Share of a new pension, same shape; below 0 with fewer years.
    """
    own = max(uncut - parameters.at_start("early_pension_level_transition"), 0.0) / window
    return uncut * rate * np.maximum(more, 0) + own * np.minimum(more, 0)


def with_cut_of_the_transition(
    parameters: ResolvedParameters,
    cut: np.ndarray,
    wedge: np.ndarray,
    extension: np.ndarray,
    early: EarlyDrawing | None,
    drawn_after: float,
    level_men: float,
    entry_age: int,
    new_law: np.ndarray,
) -> np.ndarray:
    r"""Mean cut of the cohorts with the share of early drawers of the transition cohorts.

    :math:`\kappa_w` of the module docstring for the women born from 1961 to 1969.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the rate :math:`\rho(t)`.
    cut : numpy.ndarray
        :math:`\kappa_s(t)` with one share for all cohorts, ``[year, sex]``
        (:func:`ahv_model.benefits.pension_level.cut_for_years_drawn`).
    wedge : numpy.ndarray
        :math:`(1 - \lambda)\Delta` for the cohort that reaches the entry age, same shape.
    extension : numpy.ndarray
        :math:`e` with the window of the transition cohorts, ``[year, sex]``
        (:func:`years_more_of_the_cohorts`).
    early : EarlyDrawing or None
        Early drawing of the women; ``None`` leaves the cut as it is.
    drawn_after : float
        :math:`\beta_w(1)`, share of the women that has drawn one year past the reference age.
    level_men : float
        As in :func:`early_pension_level`.
    entry_age : int
        :math:`a^{E}`, first age of the pension statistics.
    new_law : numpy.ndarray
        :math:`g` of the cohorts, ``[year, sex, age]``.

    Returns
    -------
    numpy.ndarray
        :math:`\kappa_s(t)`, share, ``[year, sex]``.
    """
    if early is None:
        return cut
    at_entry = (slice(None), WOMEN, entry_age)
    share = early.rate[at_entry] / drawn_after
    uncut = pension_before_the_cut(parameters, level_men)
    rate = parameters["early_withdrawal_reduction_rate"]
    began = np.concatenate([rate[:1], rate[:-1]])  # as for the others: the rate of the year before
    lost = lost_by_the_transition(
        parameters, uncut, extension[:, WOMEN], early.years[at_entry], began
    )
    everybody = rate * wedge[:, WOMEN]
    own = np.where(new_law[at_entry], everybody + share * lost, (1 - share) * everybody)
    result = cut.copy()
    result[:, WOMEN] = np.where(early.transition[:, entry_age], own, cut[:, WOMEN])
    return result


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

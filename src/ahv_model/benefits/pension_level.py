r"""Level of the old-age pensions: mean pension by cohort, new pensions, maximum pension.

Method report, chapter «Leistungen», section «Rentenhöhe» (`@sec-rentenhoehe`, equations
`@eq-rente-jahrgang`, `@eq-neurente` and `@eq-neurente-struktur`). Decisions C-3.1 and C-3.5 to
C-3.8.

**Mean pension by cohort** (decision C-3.1), measured in minimum pensions. Current pensions follow
the minimum pension exactly, so a cohort keeps its level and only changes with age (widowhood
supplement, end of the cap for couples; decision C-3.8):

.. math::

    r_s(a + 1, t + 1) = \min\bigl(f_{\max}(t + 1),\ r_s(a, t)\, \gamma^{\text{Alt}}_s(a)\bigr)
    \quad (a \ge a^{E}),

    r_s(a^{E}, t) = r^{N}_s(t), \qquad
    r_s(a, t) = \varepsilon^{\text{Vor}}_s(a, t)\, r^{N}_s(t) \quad (a < a^{E})

with the entry age :math:`a^{E}` (first age of the statistics, 65 years), the level of new
pensions :math:`r^{N}_s(t)`, the ageing factor :math:`\gamma^{\text{Alt}}_s(a)`, the relative level
:math:`\varepsilon^{\text{Vor}}_s` of pensions drawn before the entry age (that of the base year,
as long as the rate of the cut stays; :func:`change_of_early_level`) and the maximum pension
:math:`f_{\max}` in minimum pensions: no cohort's mean pension rises above it (Art. 34 para. 3
AHVG). The base year stays as observed.

**New pensions up to the last year of the trend** (decisions C-3.5 and C-3.6):

.. math::

    r^{N}_s(t) = r^{N}_s(t_0) + \tau^{\text{N}}_s\,\bigl(\min(t, T) - t_0\bigr)

**New pensions after the trend** (decision C-3.7). After the last year :math:`T` of the trend the
level of new pensions follows the structural factor :math:`\sigma^{\text{Str}}_s(t)` of the incomes
(module B) with the elasticity :math:`\eta^{\text{N}}` of the mean pension to the income (pension
formula, Art. 34 AHVG), up to the maximum pension:

.. math::

    r^{N}_s(t) = \min\Bigl(f_{\max}(t),\
        r^{N}_s(t - 1)\,\bigl(1 + \eta^{\text{N}}\,\sigma^{\text{Str}}_s(t)\bigr)\Bigr),
    \qquad t > T

Up to :math:`T` the measured trend already holds what the structural factor of the scenario,
:math:`\sigma^{\text{Sz}}_s(t)`, has done to new pensions. Only a deviation from it moves them
(@eq-neurente-abweichung): the level of the trend is multiplied by

.. math::

    \prod_{j = t_0 + 1}^{t} \Bigl(1 + \eta^{\text{N}}\,
        \bigl(\sigma^{\text{Str}}_s(j) - \sigma^{\text{Sz}}_s(j)\bigr)\Bigr)

**Maximum pension and cap for married couples.** The maximum pension is a multiple
:math:`f_{\max}` of the minimum pension :math:`m_{\min}` (Art. 34 para. 3 AHVG: twice). The two
pensions of a married couple together are capped at :math:`f_{\mathrm{cap}}` times the maximum
pension (Art. 35 para. 1 AHVG: 150 percent):

.. math::

    R_{\max}(t) = f_{\max}(t)\,m_{\min}(t), \qquad
    R_{\mathrm{cap}}(t) = f_{\mathrm{cap}}(t)\,R_{\max}(t)
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING, NamedTuple

import numpy as np

from ahv_model.benefits.credits import credit_size
from ahv_model.benefits.start_values import start_by_sex
from ahv_model.demography import WOMEN
from ahv_model.labour import by_sex
from ahv_model.numerics import THOUSAND
from ahv_model.parameters import ResolvedParameters

if TYPE_CHECKING:
    from ahv_model.benefits.new_pensions import NewPensionRules


@dataclass(frozen=True)
class PensionLevels:
    r"""Mean old-age pension in Switzerland in minimum pensions.

    Decisions C-3.1 and C-3.5 to C-3.8.

    Attributes
    ----------
    by_cohort : numpy.ndarray
        :math:`r_s(a, t)`, ``[year, sex, age]`` from age 0.
    new : numpy.ndarray
        :math:`r^{N}_s(t)`, level of new pensions, ``[year, sex]``.
    ageing : numpy.ndarray
        :math:`\gamma^{\text{Alt}}_s(a)`, change of the mean pension of a cohort in a year, ``[sex,
        age]`` from the first observed age.
    credits : numpy.ndarray
        Part of the new pension that the child-raising and care credits give, in minimum
        pensions, ``[year, sex]`` (decision C-3.4); a part of ``new``, not added to it.
    by_income : numpy.ndarray
        Level of new pensions by contribution years and income alone, ``[year, sex]``: before the
        cut of early drawing and before a higher cap for couples. The children's pensions are a
        share of it (Art. 35ter AHVG, decision C-2.10).
    trend : numpy.ndarray
        Level of new pensions by trend and structure alone, before the levers on contribution years
        and credits, ``[year, sex]``.
    """

    by_cohort: np.ndarray
    new: np.ndarray
    ageing: np.ndarray
    credits: np.ndarray
    by_income: np.ndarray
    trend: np.ndarray


def pension_levels(
    parameters: ResolvedParameters,
    pension_start: float,
    n_ages: int,
    rules: NewPensionRules,
    early_reduction: np.ndarray | None = None,
    uncut_share: np.ndarray | None = None,
) -> PensionLevels:
    """Pension by cohort from the statistics: start level, ageing factors, trend of new pensions.

    The base year gives the start. Pairs of years before the base year without a pension
    adjustment in between give the ageing factors (2021 and 2022, 2023 and 2024 for the base
    year 2025; :func:`ageing_pairs` checks them against the minimum pension; decision C-3.8).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the pension statistics (numbers and sums in thousand francs by
        sex and age) and the trends of new pensions.
    pension_start : float
        Minimum pension of the base year in francs per month.
    n_ages : int
        Number of ages of the model, from age 0.
    rules : NewPensionRules
        The levers on the new pensions of the year in which a cohort reaches the entry age:
        contribution years (decision C-3.9) and credits (decisions C-3.4 and C-3.13). Without a
        lever the new pension stays as it is, to the last bit.
    early_reduction : numpy.ndarray or None
        Share by which the pensions of the cohort that reaches the entry age in a year are cut
        because the cohort draws them before the reference age, ``[year, sex]``
        (:func:`early_drawing_reduction`, decision C-1.4). 0 leaves the new pension as it is, to
        the last bit; ``None`` is the same. Below 0 after a fall of the reference age, when fewer
        draw early than today; the new pension then rises to the maximum pension at most.
    uncut_share : numpy.ndarray or None
        Share of the pensions below the entry age that is drawn at a reference age below that of
        current law, ``[year, sex, age]``
        (:func:`ahv_model.benefits.pensioners.share_at_reference_age`, decision C-1.5): these
        pensions are new pensions without the cut of early drawing. ``None``: there are none, or
        :mod:`ahv_model.benefits.early_pensions` sets them (decision C-1.7).

    Returns
    -------
    PensionLevels
        Mean pension by cohort, new pensions, ageing factors and the part of the new pensions
        that the credits give, in minimum pensions.
    """
    base_year = int(parameters.years[0])
    counts = parameters.tables["old_age_pensions_switzerland"]
    sums = parameters.tables["old_age_pension_sums_switzerland"]
    firsts = ageing_pairs(
        counts.years,
        parameters.history["minimum_pension"],
        base_year,
        int(parameters.at_start("ageing_factor_pairs")),
    )

    def mean_francs(year: int) -> np.ndarray:
        return sums.at_year(year) * THOUSAND / counts.at_year(year)

    before = np.array([mean_francs(year) for year in firsts])
    after = np.array([mean_francs(year + 1) for year in firsts])
    ageing = ageing_factors(before, after)
    start_level = mean_francs(base_year) / pension_start
    trend = following_the_structure(
        trend_then_constant(
            start_level[:, 0],
            by_sex(parameters, "new_pension_trend"),
            parameters.years,
            parameters["pension_trend_last_year"],
        ),
        parameters["new_pension_structure_elasticity"],
        by_sex(parameters, "structural_factor"),
        deviation_of_the_structure(parameters),
        parameters["maximum_pension_factor"],
        parameters.years,
        int(parameters.at_start("pension_trend_last_year")),
    )
    by_income = rules.applied(trend)
    credits = credit_size(parameters)[:, None] + rules.shift
    new = cut_by(by_income, early_reduction, parameters["maximum_pension_factor"])
    observed = pension_statistics_start(parameters)
    early_level = (observed.early / pension_start / start_level[:, 0])[None, :, None]
    early_level = early_level * change_of_early_level(parameters, counts.first_age)[:, None, :]
    by_cohort = pension_by_cohort(
        start_level,
        new,
        ageing,
        early_level,
        counts.first_age,
        n_ages,
        parameters["maximum_pension_factor"],
    )
    if uncut_share is not None:
        below = slice(None, counts.first_age)
        mixed = uncut_share[:, :, below] + (1 - uncut_share[:, :, below]) * early_level
        by_cohort[:, :, below] = np.where(
            uncut_share[:, :, below] > 0, new[:, :, None] * mixed, by_cohort[:, :, below]
        )
    return PensionLevels(by_cohort, new, ageing, credits, by_income, trend)


def cut_by(new: np.ndarray, reduction: np.ndarray | None, ceiling: np.ndarray) -> np.ndarray:
    r"""New pensions less the mean cut of early drawing (decision C-1.7).

    Parameters
    ----------
    new : numpy.ndarray
        New pensions in minimum pensions, ``[year, sex]``.
    reduction : numpy.ndarray or None
        :math:`\kappa_s(t)`, share, same shape; below 0 the pension rises, at most to the maximum
        pension. ``None``: no cut.
    ceiling : numpy.ndarray
        Maximum pension in minimum pensions, ``[year]``.

    Returns
    -------
    numpy.ndarray
        Same shape.
    """
    if reduction is None:
        return new
    cut = new * (1.0 - reduction)
    return np.where(reduction < 0, np.minimum(ceiling[:, None], cut), cut)


class StartPensions(NamedTuple):
    """Mean pensions in December of the base year by sex, francs per month."""

    new: np.ndarray
    """At the entry age of the statistics."""
    early: np.ndarray
    """Below it."""


def pension_statistics_start(parameters: ResolvedParameters) -> StartPensions:
    """Mean pension at the entry age and below it in the base year (decision C-3.1).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the pension statistics.

    Returns
    -------
    StartPensions
        Francs per month, ``[sex]``.
    """
    year = int(parameters.years[0])
    counts = parameters.tables["old_age_pensions_switzerland"].at_year(year)[:, 0]
    sums = parameters.tables["old_age_pension_sums_switzerland"].at_year(year)[:, 0]
    early_counts = start_by_sex(parameters, "old_age_pensions_early")
    early_sums = start_by_sex(parameters, "old_age_pension_sum_early")
    return StartPensions(sums * THOUSAND / counts, early_sums * THOUSAND / early_counts)


def cut_for_years_drawn(
    parameters: ResolvedParameters,
    wedge: np.ndarray,
    extension: np.ndarray,
    early_share: np.ndarray,
    early_level: float,
    entry_age: int,
    new_law: np.ndarray | None = None,
    begun: np.ndarray | None = None,
) -> np.ndarray:
    r"""Share by which another reference age or another rate cuts the pensions (decision C-1.7).

    The cut is linear in the years drawn before the reference age (Art. 40a AHVG, Art. 56bis
    AHVV), so all cuts of a cohort together are the rate times the years drawn early. The take-up
    profile pays these years: everybody :math:`(1 - \lambda)\Delta`, the early drawers (share
    :math:`\omega_s`) the whole window :math:`n^{\text{V}}_0 + e`. Their pension before the cut is
    the part :math:`\gamma = \varepsilon_m / (1 - \rho(t_0)\,n^{\text{V}}_0)` of a new pension, at
    most 1. The observed pensions of the base year already contain
    :math:`\rho(t_0)\,\gamma\,\omega_s\,n^{\text{V}}_0`:

    .. math::

        \kappa_s(t) = \rho(t)\,(1 - \lambda)\Delta + \gamma\,\omega_s\,\bigl(
            \tilde\rho_s(t)\,(n^{\text{V}}_0 + e) - \rho(t_0)\,n^{\text{V}}_0\bigr)

    The early drawers of a cohort that could draw before the reform (:math:`g = 0`,
    :func:`ahv_model.reference_age.draws_under_the_new_law`) keep the cut of the law of that day:
    :math:`e` counts 0 for them, and only the others, :math:`1 - \omega_s`, are cut for
    :math:`(1 - \lambda)\Delta`.

    A new rate holds for new early drawing only: :math:`\tilde\rho_s(t) = \rho(z - 1)` with the
    year :math:`z` in which the cohort claims, at the entry age :math:`t`, because its early drawers
    drew before. After a fall of the reference age :math:`z` is earlier
    (:func:`ahv_model.benefits.new_pensions.beginning`). Women of the transition cohorts have
    rates of their own (Art. 40c AHVG), for them :math:`\tilde\rho_w = \rho(t_0)`. Once a lower
    reference age has closed the window (:math:`e = -n^{\text{V}}_0`), nobody draws early and the
    rate changes nothing.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the rate :math:`\rho(t)` and the years :math:`n^{\text{V}}_0`.
    wedge : numpy.ndarray
        :math:`(1 - \lambda)\Delta` for the cohort that reaches the entry age, ``[year, sex]``.
    extension : numpy.ndarray
        :math:`e`, years by which the window of early drawing grows, same shape.
    early_share : numpy.ndarray
        :math:`\omega_s`, share of early drawers among the pensioners, ``[sex]``.
    early_level : float
        :math:`\varepsilon_m`, pension drawn early against the new pension, men.
    entry_age : int
        Age at which a cohort enters the statistics by age.
    new_law : numpy.ndarray or None
        :math:`g` of the cohort that reaches the entry age, ``[year, sex]``; ``None`` is 1.
    begun : numpy.ndarray or None
        Position of the year :math:`z` for the cohort that reaches the entry age, ``[year, sex]``;
        ``None``: the year itself.

    Returns
    -------
    numpy.ndarray
        :math:`\kappa_s(t)`, share, ``[year, sex]``; exactly 0 under current law.
    """
    rate = parameters["early_withdrawal_reduction_rate"]
    years = parameters.at_start("early_withdrawal_years")
    drawn = pension_before_the_cut(parameters, early_level) * early_share[None, :]
    position = np.arange(len(rate))
    if begun is None:
        begun = np.repeat(position[:, None], len(early_share), axis=1)
    before = np.interp(begun - 1.0, position, rate)
    last = parameters.at_start("early_withdrawal_transition_last_cohort")
    before[parameters.years - entry_age <= last, WOMEN] = rate[0]
    if new_law is not None:
        wedge = np.where(new_law, wedge, (1 - early_share[None, :]) * wedge)
        extension = np.where(new_law, extension, 0.0)
    return rate[:, None] * wedge + before * drawn * extension + drawn * years * (before - rate[0])


def pension_before_the_cut(parameters: ResolvedParameters, early_level: float) -> float:
    r"""Pension of the early drawers before the cut, against the new pension (decision C-1.7).

    :math:`\gamma = \varepsilon_m / (1 - \rho(t_0)\,n^{\text{V}}_0)`, at most 1: who draws early has
    a somewhat lower pension even before the cut.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the rate :math:`\rho(t)` and the years :math:`n^{\text{V}}_0`.
    early_level : float
        :math:`\varepsilon_m`, observed pension drawn early against the new pension, men.

    Returns
    -------
    float
        :math:`\gamma`, share.
    """
    cut = parameters.at_start("early_withdrawal_reduction_rate") * parameters.at_start(
        "early_withdrawal_years"
    )
    return early_level / max(1 - cut, early_level)


def change_of_early_level(parameters: ResolvedParameters, entry_age: int) -> np.ndarray:
    r"""How another rate of the cut changes the pensions drawn early themselves (decision C-1.7).

    A pension drawn early is cut from its first day on. Below the entry age the model pays
    :math:`\varepsilon` of a new pension, with the cut of the base year for the whole window of
    :math:`n^{\text{V}}_0` years. With another rate

    .. math::

        \varepsilon(a, t) = \varepsilon\,
            \frac{1 - \rho(t_B)\,n^{\text{V}}_0}{1 - \rho(t_0)\,n^{\text{V}}_0}, \qquad
        t_B = \max\bigl(t - \max(a - (a^{E} - n^{\text{V}}_0),\,0),\ t_0\bigr)

    with the year :math:`t_B` in which the early drawing began. Who began before the change keeps
    the old rate.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the rate :math:`\rho(t)`, the years :math:`n^{\text{V}}_0` and the
        switch ``early_cut_by_years_drawn``.
    entry_age : int
        :math:`a^{E}`, age at which a cohort enters the statistics by age.

    Returns
    -------
    numpy.ndarray
        Factor on :math:`\varepsilon`, ``[year, age]`` for the ages below the entry age; exactly 1
        with the rate of the base year.
    """
    rate = parameters["early_withdrawal_reduction_rate"]
    if not parameters.at_start("early_cut_by_years_drawn"):
        return np.ones((len(rate), entry_age))
    years = parameters.at_start("early_withdrawal_years")
    drawn_for = np.maximum(np.arange(entry_age) - int(entry_age - years), 0)
    began = np.maximum(np.arange(len(rate))[:, None] - drawn_for, 0)
    return (1 - rate[began] * years) / (1 - rate[0] * years)


def early_drawing_reduction(
    rate: np.ndarray, wedge: np.ndarray, extension: np.ndarray, early_share: np.ndarray
) -> np.ndarray:
    r"""Share by which a higher reference age cuts the pensions of a cohort (decision C-1.4).

    The law cuts a pension that is drawn before the reference age by a rate
    :math:`\rho` for every year (Art. 40a AHVG; Art. 56bis AHVV: 6.8 percent a year, in steps of
    months) for life. If behaviour follows a rise :math:`\Delta` of the reference age only by
    :math:`\lambda\Delta`, everybody who draws at the age that behaviour fixes draws
    :math:`(1 - \lambda)\Delta` years before the reference age. Those who draw early draw earlier
    still: with current law the window of early drawing is :math:`n^{\text{V}}_0` years and they
    draw on average half of it before the reference age; the window grows by the extension
    :math:`e = (\lambda - \mu)\Delta` (:func:`ahv_model.reference_age.early_drawing_extension`), so
    their mean grows by :math:`e / 2`. With the share :math:`\omega_s` of early drawers among the
    pensioners the pensions of the cohort are cut by

    .. math::

        \kappa_s(t) = \rho\,\bigl((1 - \lambda)\Delta + \omega_s\, e / 2\bigr)

    on top of the cut that the observed pensions of the base year already contain. The cohort that
    reaches the entry age in :math:`t` keeps the cut for life: it enters through the new pension.

    Parameters
    ----------
    rate : numpy.ndarray
        :math:`\rho`, cut per year of early drawing as a share, ``[year]``.
    wedge : numpy.ndarray
        :math:`(1 - \lambda)\Delta`, years by which behaviour stays below the reference age of
        the law, for the cohort that reaches the entry age in the year, ``[year, sex]``; 0
        without a rise.
    extension : numpy.ndarray
        :math:`e`, years by which the window of early drawing grows, same shape; 0 without a rise.
    early_share : numpy.ndarray
        :math:`\omega_s`, share of early drawers among the pensioners, ``[sex]``.

    Returns
    -------
    numpy.ndarray
        :math:`\kappa_s(t)`, share, ``[year, sex]``; exactly 0 without a rise of the reference
        age.
    """
    return rate[:, None] * (wedge + early_share[None, :] * extension / 2.0)


def ageing_pairs(
    statistics_years: np.ndarray,
    minimum_pension: dict[int, float],
    base_year: int,
    count: int,
) -> list[int]:
    r"""First years :math:`y_k` of the pairs of Decembers for the ageing factors (decision C-3.8).

    A pair :math:`(y, y + 1)` qualifies if both Decembers are in the statistics, both lie before
    the base year and the minimum pension is the same in both years, so that no adjustment on
    1 January of :math:`y + 1` lies in between. The latest ``count`` pairs that do not overlap are
    taken. With adjustments in odd years, as from 2011 to 2025, these are the four years before an
    odd base year; for an even base year (such as 2026) the pairs move back by a year.

    Parameters
    ----------
    statistics_years : numpy.ndarray
        The years of December in the pension statistics.
    minimum_pension : dict of int to float
        Minimum pension in francs per month of the years before the base year.
    base_year : int
        The base year.
    count : int
        The number of pairs.

    Returns
    -------
    list of int
        The first years of the pairs, in increasing order.

    Raises
    ------
    ValueError
        If fewer than ``count`` pairs qualify: the model does not compute on with pairs that
        straddle an adjustment.
    """
    available = {int(year) for year in statistics_years}
    chosen: list[int] = []
    year = base_year - 2
    while year >= min(available, default=base_year) and len(chosen) < count:
        both = {year, year + 1}
        same = both <= available and both <= minimum_pension.keys()
        if same and minimum_pension[year] == minimum_pension[year + 1]:
            chosen.append(year)
            year -= 2
        else:
            year -= 1
    if len(chosen) < count:
        known = sorted(minimum_pension)
        span = f"{known[0]}–{known[-1]}" if known else "keine Jahre"
        raise ValueError(
            f"Modul C: Altersfaktoren für das Basisjahr {base_year}: Es braucht {count} Paare "
            "aufeinander folgender Dezember vor dem Basisjahr mit gleicher Minimalrente (ohne "
            f"Rentenanpassung dazwischen), gefunden {len(chosen)}. Statistik der Altersrenten ab "
            f"{min(available, default=base_year)}, Verlauf der Minimalrente («minimum_pension» "
            f"in parameters/base.yaml) {span}; einer von beiden reicht nicht weit genug zurück."
        )
    return sorted(chosen)


def ageing_factors(mean_before: np.ndarray, mean_after: np.ndarray) -> np.ndarray:
    r"""Ageing factor :math:`\gamma^{\text{Alt}}_s(a)` of the mean pension of a cohort.

    How the mean pension of a cohort changes in a year.

    Measured between two Decembers without a pension adjustment in between, so that francs
    compare directly, and averaged over the :math:`K` pairs of years (decision C-3.8):

    .. math::

        \gamma^{\text{Alt}}_s(a)
            = \frac{1}{K} \sum_{k} \frac{\bar r_s(a + 1, y_k + 1)}{\bar r_s(a, y_k)}

    Parameters
    ----------
    mean_before : numpy.ndarray
        :math:`\bar r_s(a, y_k)`, mean pension in francs per month in December of the years
        :math:`y_k`, ``[pair, sex, age]``, ages from the entry age; the last age is the open
        class.
    mean_after : numpy.ndarray
        The same one year later.

    Returns
    -------
    numpy.ndarray
        :math:`\gamma^{\text{Alt}}_s(a)`, ``[sex, age]`` for the same ages; the factor of the open
        class is 1.
    """
    factors = np.ones(mean_before.shape[1:])
    factors[:, :-1] = (mean_after[:, :, 1:] / mean_before[:, :, :-1]).mean(axis=0)
    return factors


def trend_then_constant(
    start_level: np.ndarray, trend: np.ndarray, years: np.ndarray, last_trend_year: np.ndarray
) -> np.ndarray:
    r"""A quantity that follows a linear trend up to a last year and stays constant afterwards.

    Used for the level of new pensions :math:`r^{N}_s(t)` (decision C-3.5) and for the pensions
    abroad relative to those in Switzerland (decision C-6.1); how the trends are measured is
    decision C-3.6:

    .. math::

        x_s(t) = x_s(t_0) + b_s\,\bigl(\min(t, T) - t_0\bigr)

    Parameters
    ----------
    start_level : numpy.ndarray
        :math:`x_s(t_0)`, ``[sex]``.
    trend : numpy.ndarray
        :math:`b_s`, change per year in the unit of ``start_level`` (:math:`\tau^{\text{N}}_s` or
        :math:`\theta^{\text{Ausl}}_s`), ``[year, sex]``.
    years : numpy.ndarray
        The model years.
    last_trend_year : numpy.ndarray
        :math:`T`, calendar year, ``[year]``.

    Returns
    -------
    numpy.ndarray
        :math:`x_s(t)`, ``[year, sex]``, in the unit of ``start_level``.
    """
    elapsed = np.minimum(years, last_trend_year) - years[0]
    return start_level + trend * elapsed[:, None]


def deviation_of_the_structure(parameters: ResolvedParameters) -> np.ndarray:
    r"""How far the structural factor lies from the path of the scenario, ``[year, sex]``.

    :math:`\sigma^{\text{Str}}_s(t) - \sigma^{\text{Sz}}_s(t)` (@eq-neurente-abweichung). Zero
    in the official scenarios and in years without a path of the scenario (up to the base year).
    """
    own = by_sex(parameters, "structural_factor")
    scenario = np.stack(
        [
            parameters.scenario_paths.get(f"structural_factor_{sex}", own[:, place])
            for place, sex in enumerate(("men", "women"))
        ],
        axis=1,
    )
    return np.where(np.isnan(scenario), 0.0, own - scenario)


def following_the_structure(
    level: np.ndarray,
    elasticity: np.ndarray,
    structural_factor: np.ndarray,
    deviation: np.ndarray,
    maximum_factor: np.ndarray,
    years: np.ndarray,
    last_trend_year: int,
) -> np.ndarray:
    r"""Level of new pensions after the trend, :math:`r^{N}_s(t)` (decision C-3.7).

    Formula in the module docstring.

    Parameters
    ----------
    level : numpy.ndarray
        :math:`r^{N}_s(t)` in minimum pensions up to the last year of the trend, ``[year, sex]``.
    elasticity : numpy.ndarray
        :math:`\eta^{\text{N}}`, ``[year]``.
    structural_factor : numpy.ndarray
        :math:`\sigma^{\text{Str}}_s(t)`, change per year of the relative incomes, ``[year, sex]``.
    deviation : numpy.ndarray
        :math:`\sigma^{\text{Str}}_s(t) - \sigma^{\text{Sz}}_s(t)`, the deviation from the scenario
        (:func:`deviation_of_the_structure`), ``[year, sex]``; zero leaves the trend as it is.
    maximum_factor : numpy.ndarray
        :math:`f_{\max}(t)`, maximum pension in minimum pensions, ``[year]``.
    years : numpy.ndarray
        The model years.
    last_trend_year : int
        :math:`T`, calendar year.

    Returns
    -------
    numpy.ndarray
        :math:`r^{N}_s(t)` in minimum pensions, ``[year, sex]``.
    """
    growth = 1 + elasticity[:, None] * deviation
    growth[0] = 1.0
    followed = np.cumprod(growth, axis=0)
    result = np.where(followed == 1, level, np.minimum(maximum_factor[:, None], level * followed))
    for i in range(1, len(years)):
        if years[i] > last_trend_year:
            grown = result[i - 1] * (1 + elasticity[i] * structural_factor[i])
            result[i] = np.minimum(maximum_factor[i], grown)
    return result


def pension_by_cohort(
    start_level: np.ndarray,
    new_level: np.ndarray,
    ageing: np.ndarray,
    early_level: np.ndarray,
    entry_age: int,
    n_ages: int,
    maximum_factor: np.ndarray,
) -> np.ndarray:
    r"""Mean old-age pension :math:`r_s(a, t)` in minimum pensions (decisions C-3.1 and C-3.8).

    Formula in the module docstring.

    Parameters
    ----------
    start_level : numpy.ndarray
        Mean pension in minimum pensions in December of the base year, ``[sex, age]``, ages from
        the entry age; the last age is the open class of the statistics.
    new_level : numpy.ndarray
        :math:`r^{N}_s(t)`, ``[year, sex]``.
    ageing : numpy.ndarray
        :math:`\gamma^{\text{Alt}}_s(a)`, ``[sex, age]``, same ages as ``start_level``.
    early_level : numpy.ndarray
        :math:`\varepsilon^{\text{Vor}}_s(a, t)`, ``[year, sex, age]`` below the entry age.
    entry_age : int
        :math:`a^{E}`, in years.
    n_ages : int
        Number of ages of the model, from age 0.
    maximum_factor : numpy.ndarray
        :math:`f_{\max}(t)`, ``[year]``; no cohort rises above it.

    Returns
    -------
    numpy.ndarray
        :math:`r_s(a, t)`, ``[year, sex, age]`` from age 0. In the base year the ages above the
        open class of the statistics take its level; afterwards they follow their cohort with
        factor 1.
    """
    n_years = len(new_level)
    level = np.zeros((n_years, start_level.shape[0], n_ages))
    n_observed = start_level.shape[1]
    factors = np.ones((start_level.shape[0], n_ages - entry_age))
    factors[:, :n_observed] = ageing
    level[0, :, entry_age : entry_age + n_observed] = start_level
    level[0, :, entry_age + n_observed :] = start_level[:, -1:]
    for year in range(1, n_years):
        aged = level[year - 1, :, entry_age:-1] * factors[:, :-1]
        level[year, :, entry_age + 1 :] = np.minimum(aged, maximum_factor[year])
        level[year, :, entry_age] = new_level[year]
    level[:, :, :entry_age] = early_level * new_level[:, :, None]
    return level


def maximum_pension(minimum_pension: np.ndarray, maximum_factor: np.ndarray) -> np.ndarray:
    r"""Maximum pension :math:`R_{\max} = f_{\max}\,m_{\min}` (Art. 34 para. 3 AHVG).

    Parameters
    ----------
    minimum_pension : numpy.ndarray
        :math:`m_{\min}(t)`, francs per month, ``[year]``.
    maximum_factor : numpy.ndarray
        :math:`f_{\max}(t)`, ``[year]``.

    Returns
    -------
    numpy.ndarray
        :math:`R_{\max}(t)`, francs per month, ``[year]``.
    """
    return maximum_factor * minimum_pension


def couple_cap(maximum_pension: np.ndarray, cap_factor: np.ndarray) -> np.ndarray:
    r"""Cap on the two pensions of a married couple (Art. 35 para. 1 AHVG).

    :math:`R_{\mathrm{cap}} = f_{\mathrm{cap}}\,R_{\max}`.

    Parameters
    ----------
    maximum_pension : numpy.ndarray
        :math:`R_{\max}(t)`, francs per month, ``[year]``.
    cap_factor : numpy.ndarray
        :math:`f_{\mathrm{cap}}(t)` as a fraction (150 percent is 1.5), ``[year]``.

    Returns
    -------
    numpy.ndarray
        :math:`R_{\mathrm{cap}}(t)`, francs per month, ``[year]``.
    """
    return cap_factor * maximum_pension

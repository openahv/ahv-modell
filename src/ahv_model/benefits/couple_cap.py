r"""Cap on the two old-age pensions of a married couple (decision C-3.11).

Method report, chapter «Leistungen», section «Plafonierung der Renten eines Ehepaares»
(`@sec-plafonierung`, equations `@eq-plafond-form` and `@eq-plafond-anhebung`).

The two old-age pensions of a married couple together may not exceed :math:`f_{\mathrm{cap}}` times
the maximum pension (Art. 35 para. 1 AHVG: 150 percent); above it both pensions are cut in
proportion. The cut is in the mean pensions of the statistics with which the model starts
(decision C-3.1); the model knows no couples (decision C-3.2). A higher cap undoes part of the
cut. The model takes its size from published quantities instead of single couples:

* :math:`\pi_s(t)`, the share of the old-age pensions of sex :math:`s` in Switzerland that are
  capped pensions of a couple (parameters ``couple_cap_share_men`` and ``couple_cap_share_women``,
  with the trends ``couple_cap_share_trend_men`` and ``couple_cap_share_trend_women`` up to the
  last year :math:`T` of the trends of the statistics);
* :math:`d`, the mean cut of a capped pension relative to the mean old-age pension (parameter
  ``couple_cap_mean_cut``), calibrated so that lifting the cap costs in the first year what the
  Federal Council estimates;
* :math:`h(f)`, the part of the cut that a cap :math:`f` undoes, from the costs that the Federal
  Council gives for caps between 150 and 200 percent (parameter ``couple_cap_form``,
  :math:`k`).

Each pension is at most the maximum pension (Art. 34 para. 3 AHVG), so the two pensions of a couple
are at most twice the maximum pension: a cap of 200 percent cuts nothing. With the cap :math:`f_0`
of the base year:

.. math::

    x(t) = \frac{f(t) - f_0}{2 - f_0}, \qquad h(t) = 1 - \bigl(1 - x(t)\bigr)^{k}

:math:`h` is the cost of a cap :math:`f` as a share of the cost of lifting the cap altogether.
With :math:`k = 2` the sums of the two pensions without the cap are spread evenly between 150 and
200 percent of the maximum pension. The mean old-age pension of each cohort rises by the share

.. math::

    u_s(t) = h(t)\,\pi_s(t)\,d, \qquad
    \pi_s(t) = \pi_s(t_0) + \theta_s\,\bigl(\min(t, T) - t_0\bigr), \qquad
    r_s(a, t) \leftarrow \min\bigl(f_{\max}(t),\ r_s(a, t)\,(1 + u_s(t))\bigr)

**Only for new pensions.** The raise can also reach only the cohorts that draw their pension from
the start year on (parameter ``couple_cap_new_pensions_only``, share :math:`\nu`, 0 or 1). The
cohort of age :math:`a` in year :math:`t` drew first in the year :math:`c` in which it reached its
claiming age, under current law :math:`c = t - \max(a - a_0, 0)` with the entry age :math:`a_0`, and
gets the raise of that year (:mod:`ahv_model.benefits.new_pensions`). Younger pensioners are capped
more often than older ones, of whom more are widowed. The weight :math:`e^{-\delta (a - a_0)}`
(parameter ``couple_cap_age_decline``) spreads the share :math:`\pi_s(t)` over the ages without
changing its mean:

.. math::

    u_s(a, t) = \bigl(1 - \nu\bigr) u_s(t) + \nu\, h(c)\,\pi_s(t)\,d\,
    \frac{e^{-\delta \max(a - a_0, 0)}}{\sum_b \sigma_s(b, t)\, e^{-\delta \max(b - a_0, 0)}}

with the share :math:`\sigma_s(b, t)` of age :math:`b` in the pension sum of the year. As soon as
every cohort is new, the raise costs what the raise for all pensions costs.

At the cap of the base year :math:`x = 0`, so :math:`u = 0` and the pensions stay as they are, to
the last bit. Pensions abroad follow those in Switzerland (decision C-6.1), the 13th old-age
pension follows the old-age pensions (decision C-5.3), and the federal contribution follows the
expenditure (decision D-1.1); nothing else needs to change.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from ahv_model.benefits.drivers import share_undone
from ahv_model.benefits.new_pensions import rule_of_the_beginning
from ahv_model.benefits.pension_level import trend_then_constant
from ahv_model.labour import by_sex
from ahv_model.parameters import ResolvedParameters


def share_undone_by_cohort(
    parameters: ResolvedParameters, entry_age: int, begun: np.ndarray, share_claimed: np.ndarray
) -> np.ndarray:
    r"""Part of the cut through the cap that is undone for each cohort, ``[year, age]``.

    :math:`h(t)` for all pensions and :math:`h(c)` for the cohort that drew first in the year
    :math:`c`, if the higher cap holds only for new pensions (formula in the module docstring).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters: the cap, ``couple_cap_form`` and ``couple_cap_new_pensions_only``.
    entry_age : int
        :math:`a_0`, age at which a cohort enters the statistics.
    begun, share_claimed : numpy.ndarray
        Year in which the cohort begins and share of the pensions drawn from the claiming age on,
        ``[year, age]`` (:func:`ahv_model.benefits.new_pensions.rule_of_the_beginning`).

    Returns
    -------
    numpy.ndarray
        Between 0 and 1; exactly 0 with the cap of the base year.
    """
    undone = share_undone(
        parameters["couple_pension_cap_factor"],
        parameters.at_start("couple_pension_cap_factor"),
        parameters.at_start("couple_cap_form"),
    )
    undone[0] = 0.0
    at_entry = rule_of_the_beginning(undone, begun, share_claimed, entry_age)
    only_new = parameters["couple_cap_new_pensions_only"][:, None]
    return (1.0 - only_new) * undone[:, None] + only_new * at_entry


def capped_share(parameters: ResolvedParameters) -> np.ndarray:
    r"""Share :math:`\pi_s(t)` of the old-age pensions in Switzerland that are capped couple ones.

    The share of the base year follows its trend up to the last year of the trends of the
    statistics, then stays (decisions C-3.6 and C-3.11). It never falls below 0.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters: ``couple_cap_share_*``, ``couple_cap_share_trend_*`` and
        ``pension_trend_last_year``.

    Returns
    -------
    numpy.ndarray
        :math:`\pi_s(t)`, ``[year, sex]``.
    """
    share = trend_then_constant(
        by_sex(parameters, "couple_cap_share")[0],
        by_sex(parameters, "couple_cap_share_trend"),
        parameters.years,
        parameters["pension_trend_last_year"],
    )
    return np.maximum(0.0, share)


def couple_cap_lift(parameters: ResolvedParameters) -> np.ndarray:
    r"""Rise :math:`u_s(t)` of the mean old-age pension through a cap above that of the base year.

    Formula in the module docstring: :math:`u_s(t) = h(t)\,\pi_s(t)\,d`.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters: ``couple_pension_cap_factor`` and the parameters of
        :func:`capped_share`, ``couple_cap_mean_cut`` and ``couple_cap_form``.

    Returns
    -------
    numpy.ndarray
        :math:`u_s(t)` as a share (0.03 is 3 percent), ``[year, sex]``; exactly 0 in the base year
        and in every year with the cap of the base year.
    """
    undone = share_undone(
        parameters["couple_pension_cap_factor"],
        parameters.at_start("couple_pension_cap_factor"),
        parameters.at_start("couple_cap_form"),
    )
    lift = undone[:, None] * capped_share(parameters) * parameters["couple_cap_mean_cut"][:, None]
    lift[0] = 0.0  # the base year is observed: its pensions contain the law of that year
    return lift


@dataclass(frozen=True)
class CapLift:
    """The rise of the pensions through a higher cap: by cohort, for new pensions, in the mean."""

    by_cohort: np.ndarray
    """``[year, sex, age]``, or ``[year, sex]`` if every age gets the same rise."""
    new: np.ndarray
    """Rise of the new pension, ``[year, sex]``."""
    mean: np.ndarray
    """Mean over the pension sum, ``[year, sex]``."""
    on_1_january: np.ndarray
    """Rise under the rule of the year for the pensions of the December before, ``[year - 1, sex]``
    or ``[year - 1, sex, age in December]``. A raise for new pensions only leaves them as they are
    (Entscheid C-5.8)."""


def lift_of_new_pensions(
    lift: np.ndarray,
    undone: np.ndarray,
    stock: np.ndarray,
    entry_age: int,
    decline: float,
    undone_by_cohort: np.ndarray | None = None,
) -> np.ndarray:
    r"""Rise of the pensions of each cohort if the higher cap holds only for new pensions.

    Formula in the module docstring (the part with :math:`\nu = 1`).

    Parameters
    ----------
    lift : numpy.ndarray
        :math:`u_s(t)` for all pensions, ``[year, sex]``.
    undone : numpy.ndarray
        :math:`h(t)`, ``[year]``.
    stock : numpy.ndarray
        Pension sum by age before the raise, ``[year, sex, age]`` from age 0.
    entry_age : int
        :math:`a_0`, age at which a cohort enters the statistics.
    decline : float
        :math:`\delta`, per year of age.
    undone_by_cohort : numpy.ndarray or None
        :math:`h(c)` of the year in which each cohort begins, ``[year, sex, age]``. ``None``: every
        cohort begins at the entry age.

    Returns
    -------
    numpy.ndarray
        ``[year, sex, age]``; 0 for every cohort that drew before the raise.
    """
    n_years, _, n_ages = stock.shape
    since_entry = np.maximum(np.arange(n_ages) - entry_age, 0)
    if undone_by_cohort is None:
        first_drawn = np.arange(n_years)[:, None] - since_entry[None, :]
        at_entry = np.where(first_drawn >= 0, undone[np.maximum(first_drawn, 0)], 0.0)
        undone_by_cohort = np.broadcast_to(at_entry[:, None, :], stock.shape)
    of_the_year = undone[:, None, None]
    ratio = np.divide(
        undone_by_cohort, of_the_year, out=np.zeros(stock.shape), where=of_the_year > 0
    )
    weight = np.exp(-decline * since_entry)
    total = stock.sum(axis=2)
    mean_weight = np.divide(
        (stock * weight).sum(axis=2), total, out=np.ones(total.shape), where=total > 0
    )
    return lift[:, :, None] * ratio * weight / mean_weight[:, :, None]


def cap_lift(
    parameters: ResolvedParameters,
    stock: np.ndarray,
    entry_age: int,
    begun: np.ndarray,
    share_claimed: np.ndarray,
) -> CapLift:
    """The rise through a higher cap for all pensions or only for new ones (module docstring).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of :func:`couple_cap_lift`, ``couple_cap_new_pensions_only`` and
        ``couple_cap_age_decline``.
    stock : numpy.ndarray
        Pension sum by age before the raise, in minimum pensions, ``[year, sex, age]``.
    entry_age : int
        Age at which a cohort enters the statistics.
    begun, share_claimed : numpy.ndarray
        Year in which the cohort begins and share of the pensions drawn from the claiming age on,
        ``[year, sex, age]`` (:mod:`ahv_model.benefits.new_pensions`).

    Returns
    -------
    CapLift
        The same rise for every age, to the last bit, unless the raise is limited to new pensions.
    """
    lift = couple_cap_lift(parameters)
    only_new = parameters["couple_cap_new_pensions_only"]
    if not np.any(only_new) or not np.any(lift):
        return CapLift(lift, lift, lift, lift[1:])
    undone = share_undone(
        parameters["couple_pension_cap_factor"],
        parameters.at_start("couple_pension_cap_factor"),
        parameters.at_start("couple_cap_form"),
    )
    undone[0] = 0.0
    decline = float(parameters.at_start("couple_cap_age_decline"))
    share = only_new[:, None, None]
    by_beginning = np.stack(
        [
            rule_of_the_beginning(undone, begun[:, sex], share_claimed[:, sex], entry_age)
            for sex in range(stock.shape[1])
        ],
        axis=1,
    )
    limited = lift_of_new_pensions(lift, undone, stock, entry_age, decline, by_beginning)
    by_cohort = (1.0 - share) * lift[:, :, None] + share * limited
    mean = (stock * by_cohort).sum(axis=2) / stock.sum(axis=2)
    on_1_january = (1.0 - share[1:]) * lift[1:, :, None] + share[1:] * limited[:-1]
    return CapLift(by_cohort, by_cohort[:, :, entry_age], mean, on_1_january)


def lifted(level: np.ndarray, lift: np.ndarray, maximum_factor: np.ndarray) -> np.ndarray:
    r"""Mean pensions raised by :math:`u_s(t)`, up to the maximum pension.

    Parameters
    ----------
    level : numpy.ndarray
        Mean pension in minimum pensions, ``[year, sex]`` or ``[year, sex, age]``.
    lift : numpy.ndarray
        :math:`u_s(t)`, ``[year, sex]``, or :math:`u_s(a, t)`, ``[year, sex, age]``.
    maximum_factor : numpy.ndarray
        :math:`f_{\max}(t)`, ``[year]``.

    Returns
    -------
    numpy.ndarray
        :math:`\min(f_{\max}, r\,(1 + u))` where :math:`u \ne 0`, else ``level`` unchanged to the
        last bit; same shape as ``level``.
    """
    extra = lift.reshape(lift.shape + (1,) * (level.ndim - lift.ndim))
    ceiling = maximum_factor.reshape((-1,) + (1,) * (level.ndim - 1))
    return np.where(extra != 0, np.minimum(ceiling, level * (1.0 + extra)), level)

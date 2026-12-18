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

At the cap of the base year :math:`x = 0`, so :math:`u = 0` and the pensions stay as they are, to
the last bit. Pensions abroad follow those in Switzerland (decision C-6.1), the 13th old-age
pension follows the old-age pensions (decision C-5.3), and the federal contribution follows the
expenditure (decision D-1.1); nothing else needs to change.
"""

from __future__ import annotations

import numpy as np

from ahv_model.benefits.pension_level import trend_then_constant
from ahv_model.labour import by_sex
from ahv_model.parameters import ResolvedParameters

PENSIONS_OF_A_COUPLE = 2
"""A couple has two pensions, each at most the maximum pension: their sum is at most twice it."""


def share_undone(cap: np.ndarray, base_cap: float, form: float) -> np.ndarray:
    r"""Part :math:`h` of the cut through the cap that a cap :math:`f` undoes.

    Formula in the module docstring: :math:`h = 1 - (1 - x)^k` with
    :math:`x = (f - f_0) / (2 - f_0)`. A cap at or above twice the maximum pension undoes the whole
    cut.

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
    span = PENSIONS_OF_A_COUPLE - base_cap
    if span <= 0:  # no cap in the base year: there is no cut to undo
        return np.zeros(len(cap))
    raised = np.clip((cap - base_cap) / span, 0.0, 1.0)
    return 1.0 - (1.0 - raised) ** form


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


def lifted(level: np.ndarray, lift: np.ndarray, maximum_factor: np.ndarray) -> np.ndarray:
    r"""Mean pensions raised by :math:`u_s(t)`, up to the maximum pension.

    Parameters
    ----------
    level : numpy.ndarray
        Mean pension in minimum pensions, ``[year, sex]`` or ``[year, sex, age]``.
    lift : numpy.ndarray
        :math:`u_s(t)`, ``[year, sex]``.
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

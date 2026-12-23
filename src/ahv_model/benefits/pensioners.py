r"""Old-age pensioners in Switzerland: population times take-up rate.

Method report, chapter «Leistungen», section «Bezugsquote» (equations `@eq-rentner-ch`,
`@eq-vorbezug-maenner` and `@eq-vorbezug-frauen`). Decision C-1.2.

Symbols as in the method report. :math:`P_s(a, t)` is the population at 31 December by sex
:math:`s` and age :math:`a` (module A); :math:`\beta_s(a, t)` is the take-up rate, the share of
persons who draw an old-age pension.

**Years past the reference age.** The take-up rate depends on

.. math::

    d = a - a^R_s(t - a),

the age at 31 December minus the reference age of the cohort born in :math:`t - a` (Art. 21 AHVG).
For the women born 1961 to 1963 the reference age lies between 64 and 65 (AHV 21, transitional
provisions), so :math:`d` is not always a whole number.

Two simplifications. The entitlement begins on the first day of the month after the reference age
(Art. 21 para. 2 AHVG); the model works in years and interpolates linearly, which puts the weight of
the rate :math:`\beta_s(0)` up to :math:`|d| / 11` too high for :math:`-1 < d < 0`. And the profile
below holds for the ordinary years of early drawing; women of the transition cohorts may draw early
from the age of 62 (Art. 40c AHVG) and have a window and a rate of their own
(:mod:`ahv_model.benefits.women_take_up`; decision C-1.6).

**Profile.** The rate is given at the whole numbers :math:`d = d_0, d_0 + 1, \dots` and linear in
between; below the first point it is the first value, above the last point the last one:

.. math::

    \beta_s(d) = (k + 1 - d)\, \beta_s(k) + (d - k)\, \beta_s(k + 1) \qquad (k \le d \le k + 1)

With :math:`n^{\text{V}}` years of early drawing (Art. 40 AHVG; parameter
``early_withdrawal_years``) the points are

.. math::

    \beta_s(-n^{\text{V}}-1) = 0, \quad \beta_s(-n^{\text{V}}) = \dots = \beta_s(-1) = v_s, \quad
    \beta_s(0), \quad \beta_s(1), \beta_s(2), \dots

with :math:`d_0 = -(n^{\text{V}} + 1)`: no pension before early drawing is possible, the same rate
of early drawing :math:`v_s` in each of the :math:`n^{\text{V}}` years before the reference age, the
rate :math:`\beta_s(0)` in the year of the reference age and the observed rates of the later years.

**Pensioners.**

.. math::

    R_s(a, t) = P_s(a, t)\, \beta_s(a, t)

**Window of early drawing with a higher reference age** (decision C-1.4). The law names the earliest
age of early drawing, 63 years (Art. 40 para. 1 AHVG), not a number of years before the reference
age. If a reform raises the reference age and behaviour follows by the share :math:`\lambda` of the
rise :math:`\Delta`, the window of :math:`n^{\text{V}}` years grows by
:math:`e = (\lambda - \mu)\,\Delta` years (:math:`\mu` is the share of the rise by which the
earliest age rises; 0 is the law). In the cells with :math:`e \ne 0` the weights above use
:math:`n^{\text{V}} + e` (:func:`take_up_rate`); with :math:`e = 0` the rate is the same to the
last bit.

**Rate of early drawing.** Below the age :math:`a^{E}` (``first_observed_age``) the pensions of the
base year :math:`t_0` are observed only as a total :math:`R^{\text{V}}_s`. :math:`v_s` is set so
that the profile meets this total. For :math:`d \le 0` the rate is linear in :math:`\beta_s(0)` and
:math:`v_s`, :math:`\beta_s(d) = u^{\beta}(d)\, \beta_s(0) + u^{v}(d)\, v_s`, with the weights

=================================  ================  ======================
case                               :math:`u^{\beta}(d)`    :math:`u^{v}(d)`
=================================  ================  ======================
:math:`d \le -(n^{\text{V}} + 1)`             0                 0 :math:`-(n^{\text{V}} + 1) < d <
-n^{\text{V}}`          0                 :math:`n^{\text{V}} + 1 + d` :math:`-n^{\text{V}} \le d
\le -1`            0                 1 :math:`-1 < d < 0`                 :math:`1 + d`
:math:`-d` :math:`d = 0`                      1                 0
=================================  ================  ======================

Summed over the ages below :math:`a^{E}`,

.. math::

    R^{\text{V}}_s = \beta_s(0) \sum_{a < a^{E}} P_s(a, t_0)\, u^{\beta}(d)
        + v_s \sum_{a < a^{E}} P_s(a, t_0)\, u^{v}(d),
    \qquad
    v_s = \frac{R^{\text{V}}_s - \beta_s(0) \sum_{a < a^{E}} P_s(a, t_0)\, u^{\beta}(d)}
               {\sum_{a < a^{E}} P_s(a, t_0)\, u^{v}(d)}

All ages below :math:`a^{E}` must have :math:`d \le 0`, that is a reference age of at least
:math:`a^{E} - 1` in the base year. Above :math:`d = 0` the rate also depends on the observed rates
:math:`\beta_s(1), \beta_s(2), \dots`, which do not enter :math:`v_s`.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import numpy as np

if TYPE_CHECKING:
    from ahv_model.benefits.women_take_up import EarlyDrawing


def take_up_rate(
    profile: np.ndarray,
    first_offset: int,
    offset: np.ndarray,
    window_extension: np.ndarray | None = None,
    early: EarlyDrawing | None = None,
) -> np.ndarray:
    r"""Take-up rate :math:`\beta_s(d)`, linear between the points of the profile.

    Formula in the module docstring (decision C-1.2). With a ``window_extension`` the window of
    early drawing is longer than the profile's by :math:`e` years (decision C-1.4): in the cells
    with :math:`e \ne 0` and :math:`d \le 0` the rate is
    :math:`\beta_s(d) = u^{\beta}(d)\,\beta_s(0) + u^{v}(d)\,v_s` with the weights of
    :func:`interpolation_weights` for :math:`n^{\text{V}} + e` years; every other cell keeps the
    interpolated value to the last bit.

    Parameters
    ----------
    profile : numpy.ndarray
        Rates at the points :math:`d = d_0, d_0 + 1, \dots`, share, ``[sex, point]``.
    first_offset : int
        :math:`d_0`, the years past the reference age of the first point.
    offset : numpy.ndarray
        :math:`d`, years past the reference age, ``[year, sex, age]``.
    window_extension : numpy.ndarray or None
        :math:`e`, years by which the window of early drawing is longer than the profile's,
        ``[year, sex, age]`` (:func:`ahv_model.reference_age.early_drawing_extension`); ``None``
        is 0 everywhere.
    early : EarlyDrawing or None
        Window and rate of early drawing by cell, for the women (decision C-1.6;
        :func:`ahv_model.benefits.women_take_up.early_drawing_of_women`); ``None``: the profile
        holds everywhere.

    Returns
    -------
    numpy.ndarray
        :math:`\beta_s(a, t)`, share, ``[year, sex, age]``; below the first point the first
        value, above the last point the last value (``numpy.interp``).
    """
    points = first_offset + np.arange(profile.shape[1])
    rate = np.empty(offset.shape)
    for sex in range(profile.shape[0]):
        rate[:, sex] = np.interp(offset[:, sex], points, profile[sex])
    if early is not None:
        extension = 0.0 if window_extension is None else window_extension
        at_first, at_early = interpolation_weights(offset, early.years + extension)
        by_cell = at_first * profile[:, -first_offset][None, :, None] + at_early * early.rate
        rate = np.where(early.cells & (offset <= 0), by_cell, rate)
    if window_extension is None:
        return rate
    longer = (window_extension != 0) & (offset <= 0)
    if early is not None:
        longer &= ~early.cells
    if not longer.any():
        return rate
    early_years = -first_offset - 1
    first_weight, early_weight = interpolation_weights(offset, early_years + window_extension)
    drawn_early = profile[:, 1][None, :, None]
    first = profile[:, early_years + 1][None, :, None]
    return np.where(longer, first_weight * first + early_weight * drawn_early, rate)


def interpolation_weights(
    offset: np.ndarray, early_years: float | np.ndarray
) -> tuple[np.ndarray, np.ndarray]:
    r"""Weights of :math:`\beta_s(0)` and :math:`v_s` in the rate for :math:`d \le 0`.

    The table in the module docstring in one line each: the weight of :math:`\beta_s(0)` rises from
    0 to 1 over the year before the reference age; the weight of :math:`v_s` rises from 0 to 1 over
    the year before early drawing is possible and falls as that of :math:`\beta_s(0)` rises.

    .. math::

        u^{\beta}(d) = \min\bigl(\max(d + 1, 0), 1\bigr), \qquad
        u^{v}(d) = \min\bigl(\max(d + n^{\text{V}} + 1, 0), 1\bigr) - u^{\beta}(d)

    Parameters
    ----------
    offset : numpy.ndarray
        :math:`d`, years past the reference age, any shape.
    early_years : float or numpy.ndarray
        :math:`n^{\text{V}}`, years of early drawing (an array of the shape of ``offset`` for a
        window that differs by cohort, decision C-1.4).

    Returns
    -------
    tuple of numpy.ndarray
        :math:`u^{\beta}` and :math:`u^{v}`, each of the shape of ``offset``.
    """
    first_rate_weight = np.clip(offset + 1, 0, 1)
    early_weight = np.clip(offset + early_years + 1, 0, 1) - first_rate_weight
    return first_rate_weight, early_weight


def early_rate(
    early_pensions: np.ndarray,
    population: np.ndarray,
    offset: np.ndarray,
    first_rate: np.ndarray,
    early_years: int,
    first_observed_age: int,
) -> np.ndarray:
    r"""Rate of early drawing :math:`v_s` that meets the observed pensions below :math:`a^{E}`.

    Formula in the module docstring (decision C-1.2). All ages below ``first_observed_age``
    must have :math:`d \le 0`.

    Parameters
    ----------
    early_pensions : numpy.ndarray
        :math:`R^{\text{V}}_s`, observed pensions at the ages below ``first_observed_age`` in the
        base year, ``[sex]``.
    population : numpy.ndarray
        :math:`P_s(a, t_0)`, persons at 31 December of the base year, ``[sex, age]`` by single
        age from 0.
    offset : numpy.ndarray
        :math:`d` in the base year, ``[sex, age]`` by single age from 0.
    first_rate : numpy.ndarray
        :math:`\beta_s(0)`, the rate in the year of the reference age, ``[sex]``.
    early_years : int
        :math:`n^{\text{V}}`, years of early drawing.
    first_observed_age : int
        :math:`a^{E}`, the first age with observed pensions by single age.

    Returns
    -------
    numpy.ndarray
        :math:`v_s`, share, ``[sex]``.

    Raises
    ------
    ValueError
        If no cohort below ``first_observed_age`` is in the years of early drawing.
    """
    at_first_rate, at_early_rate = persons_by_weight(
        population, offset, early_years, first_observed_age
    )
    if (at_early_rate <= 0).any():
        raise ValueError(
            "Bezugsquote im Vorbezug nicht bestimmbar: Im Basisjahr liegt kein Jahrgang unter "
            f"{first_observed_age} Jahren im Vorbezugsalter (Referenzalter und Jahre des Vorbezugs)"
        )
    return (early_pensions - first_rate * at_first_rate) / at_early_rate


def persons_by_weight(
    population: np.ndarray, offset: np.ndarray, early_years: int, first_observed_age: int
) -> tuple[np.ndarray, np.ndarray]:
    r"""Persons below :math:`a^{E}` weighted with :math:`u^{\beta}(d)` and with :math:`u^{v}(d)`.

    The two sums of the equation in the module docstring: :math:`\sum_{a < a^{E}} P_s(a, t_0)\,
    u^{\beta}(d)` and :math:`\sum_{a < a^{E}} P_s(a, t_0)\, u^{v}(d)`.

    Parameters
    ----------
    population : numpy.ndarray
        :math:`P_s(a, t_0)`, persons, ``[sex, age]`` from age 0.
    offset : numpy.ndarray
        :math:`d` in the base year, ``[sex, age]`` from age 0.
    early_years : int
        :math:`n^{\text{V}}`, years of early drawing.
    first_observed_age : int
        :math:`a^{E}`.

    Returns
    -------
    tuple of numpy.ndarray
        The two sums in persons, each ``[sex]``.
    """
    persons = population[:, :first_observed_age]
    first_rate_weight, early_weight = interpolation_weights(
        offset[:, :first_observed_age], early_years
    )
    return (persons * first_rate_weight).sum(axis=1), (persons * early_weight).sum(axis=1)


def first_rate_from_early_pensions(
    early_pensions: np.ndarray,
    population: np.ndarray,
    offset: np.ndarray,
    early: np.ndarray,
    early_years: int,
    first_observed_age: int,
) -> np.ndarray:
    r"""Rate :math:`\beta_s(0)` in the year of the reference age, from the pensions below 65.

    It meets the observed pensions below :math:`a^{E}` for a given rate of early drawing
    :math:`v_s`: the same equation as in :func:`early_rate`, solved for :math:`\beta_s(0)` (decision
    C-1.2):

    .. math::

        \beta_s(0) = \frac{R^{\text{V}}_s - v_s \sum_{a < a^{E}} P_s(a, t_0)\, u^{v}(d)}
                   {\sum_{a < a^{E}} P_s(a, t_0)\, u^{\beta}(d)}

    It needs an age below :math:`a^{E}` with :math:`-1 < d \le 0`, that is a cohort that reaches
    its reference age below :math:`a^{E}` in the base year.

    Parameters
    ----------
    early_pensions : numpy.ndarray
        :math:`R^{\text{V}}_s`, ``[sex]``.
    population : numpy.ndarray
        :math:`P_s(a, t_0)`, persons at 31 December of the base year, ``[sex, age]`` from age 0.
    offset : numpy.ndarray
        :math:`d` in the base year, ``[sex, age]`` from age 0.
    early : numpy.ndarray
        :math:`v_s`, share, ``[sex]``.
    early_years : int
        :math:`n^{\text{V}}`, years of early drawing.
    first_observed_age : int
        :math:`a^{E}`.

    Returns
    -------
    numpy.ndarray
        :math:`\beta_s(0)`, share, ``[sex]``.

    Raises
    ------
    ValueError
        If no cohort below ``first_observed_age`` reaches its reference age in the base year.
    """
    at_first_rate, at_early_rate = persons_by_weight(
        population, offset, early_years, first_observed_age
    )
    if (at_first_rate <= 0).any():
        raise ValueError(
            "Bezugsquote im Jahr des Referenzalters nicht bestimmbar: Im Basisjahr erreicht kein "
            f"Jahrgang unter {first_observed_age} Jahren sein Referenzalter"
        )
    return (early_pensions - early * at_early_rate) / at_first_rate


def take_up_profile(
    early: np.ndarray, first_rate: np.ndarray, later_rates: np.ndarray, early_years: int
) -> np.ndarray:
    r"""Profile :math:`0, v_s, \dots, v_s, \beta_s(0), \beta_s(1), \beta_s(2), \dots` of the rate.

    Parameters
    ----------
    early : numpy.ndarray
        :math:`v_s`, share, ``[sex]``.
    first_rate : numpy.ndarray
        :math:`\beta_s(0)`, share, ``[sex]``.
    later_rates : numpy.ndarray
        :math:`\beta_s(1), \beta_s(2), \dots`, share, ``[sex, point]``.
    early_years : int
        :math:`n^{\text{V}}`, the number of points with :math:`v_s`.

    Returns
    -------
    numpy.ndarray
        Share, ``[sex, point]``; the first point lies at :math:`d_0 = -(n^{\text{V}} + 1)`.
    """
    before_early = np.zeros_like(first_rate)
    return np.column_stack([before_early, *[early] * early_years, first_rate, later_rates])


def early_share(profile: np.ndarray, first_offset: int) -> np.ndarray:
    r"""Share of early drawers among the pensioners, :math:`\omega_s = v_s / \beta_s(1)`.

    The rate of early drawing :math:`v_s` is the share of a cohort that draws before the
    reference age; the rate one year past it is the share that has drawn once the reference age
    has come. Their quotient is the share of the pensioners of a cohort who drew early (decision
    C-1.4).

    Parameters
    ----------
    profile : numpy.ndarray
        Rates at the points :math:`d = d_0, d_0 + 1, \dots`, share, ``[sex, point]``.
    first_offset : int
        :math:`d_0`, the years past the reference age of the first point.

    Returns
    -------
    numpy.ndarray
        :math:`\omega_s`, share, ``[sex]``.
    """
    return profile[:, 1] / profile[:, 1 - first_offset]


def share_at_reference_age(
    profile: np.ndarray,
    first_offset: int,
    offset: np.ndarray,
    window_extension: np.ndarray | None = None,
    early: EarlyDrawing | None = None,
) -> np.ndarray:
    r"""Share of the pensions of a cell that is drawn from the claiming age on, not before.

    The rate at :math:`d \le 0` is :math:`u^{\beta}(d)\,\beta_s(0) + u^{v}(d)\,v_s`
    (:func:`take_up_rate`); its first part draws from the claiming age on, its second part before
    (decisions C-1.5 and C-1.7):

    .. math::

        \phi_s(d) = \frac{u^{\beta}(d)\,\beta_s(0)}
            {u^{\beta}(d)\,\beta_s(0) + u^{v}(d)\,v_s}

    with the weights of :func:`interpolation_weights` for the window of the cell, the same as for
    the number of pensions: 0 one year before the claiming age and earlier, 1 from there on.

    Parameters
    ----------
    profile : numpy.ndarray
        Rates at the points :math:`d = d_0, d_0 + 1, \dots`, share, ``[sex, point]``.
    first_offset : int
        :math:`d_0`, the years past the reference age of the first point.
    offset : numpy.ndarray
        :math:`d`, years past the claiming age, ``[year, sex, age]``.
    window_extension : numpy.ndarray or None
        :math:`e`, as in :func:`take_up_rate`.
    early : EarlyDrawing or None
        Window and rate of early drawing by cell, for the women, as in :func:`take_up_rate`.

    Returns
    -------
    numpy.ndarray
        :math:`\phi_s`, share, ``[year, sex, age]``; 0 where nobody draws.
    """
    years = np.full(offset.shape, -first_offset - 1.0)
    rate = np.broadcast_to(profile[:, 1][None, :, None], offset.shape)
    if early is not None:
        years = np.where(early.cells, early.years, years)
        rate = np.where(early.cells, early.rate, rate)
    if window_extension is not None:
        years = years + window_extension
    from_claiming_age, before = interpolation_weights(offset, years)
    from_claiming_age = from_claiming_age * profile[:, -first_offset][None, :, None]
    drawn = from_claiming_age + before * rate
    return np.divide(from_claiming_age, drawn, out=np.zeros(drawn.shape), where=drawn > 0)


def pensioners(population: np.ndarray, rate: np.ndarray) -> np.ndarray:
    r"""Old-age pensioners :math:`R_s(a, t) = P_s(a, t)\, \beta_s(a, t)`.

    Equation `@eq-rentner-ch`.

    Parameters
    ----------
    population : numpy.ndarray
        :math:`P_s(a, t)`, persons at 31 December, ``[year, sex, age]``.
    rate : numpy.ndarray
        :math:`\beta_s(a, t)`, take-up rate, ``[year, sex, age]``.

    Returns
    -------
    numpy.ndarray
        :math:`R_s(a, t)`, pensions, ``[year, sex, age]``.
    """
    return population * rate

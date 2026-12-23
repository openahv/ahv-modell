r"""Child-raising and care credits in the new pensions (decisions C-3.4 and C-3.10).

Method report, chapter «Leistungen», section «Erziehungs- und Betreuungsgutschriften»
(`@sec-gutschriften`, equations `@eq-gutschriften` and `@eq-gutschriften-geburten`).

The credits are fictitious income that Art. 29sexies and 29septies AHVG add to the decisive average
annual income (Art. 29quater, 30). The model does not follow the pension formula by person
(decision C-3.2), so it cannot compute them from the credit years. It takes the size of their effect
from the statistics instead: the level of the new pension :math:`r^{N}_s(t)` in minimum pensions
(decisions C-3.5 and C-3.7) contains a part :math:`g(t)` that the credits give. In the base case
:math:`g` stays at its size today :math:`g_0`; the new pension is the path of the decisions C-3.5
and C-3.7, to the last bit. The model changes the new pension only by the change of :math:`g`:

.. math::

    r^{N}_s(t) \leftarrow r^{N}_s(t) + g_0\,\bigl(f(t)\,\kappa(t) - 1\bigr),
    \qquad g_s(t) = g_0\, f(t)\, \kappa(t)

with the height of the credits :math:`f(t)` relative to current law (parameter
``credit_effect_factor``, 1 today) and the exposure :math:`\kappa(t)` of the cohort that retires in
year :math:`t` (parameter ``credit_fertility_elasticity``). Both are exactly 1 without a deviation,
so the shift is exactly 0.

The size today :math:`g_0` is the share :math:`q` of the new pensions with credits times their mean
effect :math:`\Delta` in francs per month, divided by the minimum pension :math:`m` of the year of
the statistics: :math:`g_0 = q\,\Delta / m` (script ``scripts/gutschriften.py``).

**Exposure.** A person receives a credit for every calendar year in which a child under 16 lives in
their care (one credit however many children there are). The years of credit of a cohort therefore
follow the share of parents and, less strongly, the number of children. The model reads that
through the births: the cohort born in year :math:`c = t - a^{E}` had its children in the years
:math:`c + a` at the age :math:`a` of the mother, weighted with the age profile :math:`w_a` of the
births. Its completed fertility is :math:`F(c) = \sum_a w_a\,\mathrm{TFR}(c + a)`. With the path
:math:`\mathrm{TFR}^{\text{Sz}}` of the scenario (reference) and the elasticity
:math:`\varepsilon` of the years of credit to the completed fertility:

.. math::

    \kappa(t) = 1 + \varepsilon\,
        \frac{\sum_a w_a\,\bigl(\mathrm{TFR}(c + a) - \mathrm{TFR}^{\text{Sz}}(c + a)\bigr)}
             {\sum_a w_a\,\mathrm{TFR}^{\text{Sz}}(c + a)}

Years before the base year are observed and the same in every run: there the deviation is 0.

**With a higher cap for couples.** Of a capped couple the credits change nothing, because both
pensions together stay at the cap. A higher cap lets them count. The size of the credits rises
with the part :math:`h(t)` of the cut through the cap that the higher cap undoes
(:func:`ahv_model.benefits.drivers.share_undone`; decision C-3.13):

.. math::

    g_0(t) = g_0 + g_1\,h(t)

Without a change of the credits this changes nothing: the rise of the pensions through the cap
already contains today's credits. The size counts after this rise :math:`u_s(t)`. The change goes
into the new pension before the cap raises it, so it is divided by :math:`1 + u_s(t)` there.
"""

from __future__ import annotations

import numpy as np

from ahv_model.benefits.drivers import share_undone
from ahv_model.parameters import ResolvedParameters


def fertility_exposure(
    total_fertility_rate: np.ndarray,
    scenario_rate: np.ndarray,
    profile: np.ndarray,
    first_age: int,
    entry_age: int,
    elasticity: float,
) -> np.ndarray:
    r"""Exposure :math:`\kappa(t)` of the cohort that retires in a year to child-raising credits.

    Formula in the module docstring. The weights are the age profile of the births of the base
    year. Years before the base year are observed: their deviation is 0, and the scenario path
    there is the value of the base year (the denominator is only a scale). Without any deviation of
    the birth rate the result is exactly 1.

    Parameters
    ----------
    total_fertility_rate : numpy.ndarray
        Total fertility rate of the run, children per woman, ``[year]``.
    scenario_rate : numpy.ndarray
        The same in the scenario without a deviation, ``[year]``.
    profile : numpy.ndarray
        Share of the births by age of the mother, ``[age]`` from ``first_age``; need not sum to 1.
    first_age : int
        First age of ``profile``.
    entry_age : int
        Age at which a cohort enters the pension statistics (65 years).
    elasticity : float
        :math:`\varepsilon`, relative change of the years of credit per relative change of the
        completed fertility.

    Returns
    -------
    numpy.ndarray
        :math:`\kappa(t)`, ``[year]``; never below 0.
    """
    deviation = total_fertility_rate - scenario_rate
    exposure = np.ones(len(deviation))
    if not np.any(deviation):
        return exposure
    weights = profile / profile.sum()
    ages = first_age + np.arange(len(profile))
    last = len(deviation) - 1
    when = np.arange(len(deviation))[:, None] - entry_age + ages[None, :]
    observed = when < 0  # births before the base year: observed, no deviation
    nearby = np.clip(when, 0, last)
    shift = (np.where(observed, 0.0, deviation[nearby]) * weights).sum(axis=1)
    scale = (scenario_rate[nearby] * weights).sum(axis=1)
    return np.maximum(0.0, 1.0 + elasticity * shift / scale)


def credit_size(parameters: ResolvedParameters) -> np.ndarray:
    r"""Part of the new pension from today's credits, :math:`g_0(t)` (@eq-gutschriften-plafond).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters: ``credit_effect_new_pension``, ``credit_effect_capped``,
        ``couple_pension_cap_factor`` and ``couple_cap_form``.

    Returns
    -------
    numpy.ndarray
        Minimum pensions, ``[year]``.
    """
    undone = share_undone(
        parameters["couple_pension_cap_factor"],
        parameters.at_start("couple_pension_cap_factor"),
        parameters.at_start("couple_cap_form"),
    )
    undone[0] = 0.0  # the base year is observed
    return parameters["credit_effect_new_pension"] + parameters["credit_effect_capped"] * undone


def credit_shift(
    parameters: ResolvedParameters,
    profile: np.ndarray,
    first_age: int,
    entry_age: int,
    position: np.ndarray | None = None,
) -> np.ndarray:
    r"""Change of the new pension through the credits, :math:`g_0(t)\,(f\,\kappa - 1)`.

    Formula in the module docstring. The base year is observed: its shift is 0. Without a
    deviation of the height of the credits and of the birth rate it is 0 in every year, so the new
    pension is the one of the decisions C-3.5 and C-3.7.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of :func:`credit_size`, ``credit_effect_factor``,
        ``credit_fertility_elasticity``, ``total_fertility_rate`` and its path in the scenario.
    profile : numpy.ndarray
        Share of the births by age of the mother in the base year, ``[age]`` from ``first_age``.
    first_age : int
        First age of ``profile``.
    entry_age : int
        Age at which a cohort enters the pension statistics (65 years).
    position : numpy.ndarray or None
        Position of the year whose credits hold for the cohort, ``[year, sex]``: the year in which
        it begins (:mod:`ahv_model.benefits.new_pensions`). ``None``: the year in which it reaches
        the entry age.

    Returns
    -------
    numpy.ndarray
        Change of the new pension in minimum pensions, ``[year]``, the same for both sexes, or
        ``[year, sex]`` with a ``position``.
    """
    rate = parameters["total_fertility_rate"]
    exposure = fertility_exposure(
        rate,
        parameters.scenario_paths.get("total_fertility_rate", rate),
        profile,
        first_age,
        entry_age,
        parameters.at_start("credit_fertility_elasticity"),
    )
    size, height = credit_size(parameters), parameters["credit_effect_factor"]
    if position is not None:
        size, height, exposure = size[position], height[position], exposure[:, None]
    shift = size * (height * exposure - 1.0)
    shift[0] = 0.0
    return shift

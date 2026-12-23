r"""Old-age pensions abroad and the cross-border commuters (decisions C-6.1 to C-6.5).

Method report, chapter «Leistungen», section «Altersrenten ins Ausland»
(`@sec-altersrenten-ausland`, equations `@eq-ausland` and `@eq-grenzgaenger`). :math:`t_0` is
the base year, :math:`s` the sex, :math:`T` the last year of the trends.

**Ratio to the pensions in Switzerland** (decision C-6.1). Pensioners abroad are not in the
population of the BFS, and their ages are not published. Their pension sum in minimum pensions
:math:`Z^{A}_s` follows that in Switzerland :math:`Z^{CH}_s` by sex, with the trend
:math:`\theta^{\text{Ausl}}_s` of the ratio up to :math:`T`
(:func:`ahv_model.benefits.pension_level.trend_then_constant`):

.. math::

    Z^{A}_s(t) = Z^{CH}_s(t)\,\Bigl(\frac{Z^{A}_s(t_0)}{Z^{CH}_s(t_0)}
        + \theta^{\text{Ausl}}_s\,\bigl(\min(t, T) - t_0\bigr)\Bigr)

The number of pensions abroad follows the number in Switzerland in the same way, with its own
trend.

**Share of the commuters** (decision C-6.2). With :math:`\varphi_s` the FTE per person of the
resident labour force, :math:`P^{\text{GG}}_s` the commuters and :math:`V_s` the labour volume
(module B):

.. math::

    \chi(t) = \frac{\sum_s \varphi_s(t)\,P^{\text{GG}}_s(t)}{\sum_s V_s(t)}

Before the base year it continues with the observed share of commuters in the employed persons
from 1991 on, scaled to meet the model in the base year,
:math:`\chi(t) = \chi^{\text{obs}}(t)\, \chi(t_0) / \chi^{\text{obs}}(t_0)` (decision C-6.4).

**Supplement after the trend** (decision C-6.2). After :math:`T` the pensions abroad gain the
pensions in Switzerland times the rise of the share :math:`L^{\text{G}}` years earlier:

.. math::

    \Delta Z^{A}_s(t) = Z^{CH}_s(t)\,\bigl(\chi(t - L^{\text{G}}) - \chi(T - L^{\text{G}})\bigr),
    \qquad t > T

The supplement is negative when the share falls. :math:`T - L^{\text{G}}` must lie in the years of
the share; otherwise the run stops (decision C-6.4).

**Lag** (decision C-6.3): :math:`L^{\text{G}} = \operatorname{round}(\bar A_R - \bar A_E)`, the mean
age of the old-age pensioners minus that of the labour force (:func:`lag_ages`).
"""

from __future__ import annotations

from dataclasses import dataclass, replace

import numpy as np

from ahv_model.benefits.pension_level import trend_then_constant
from ahv_model.benefits.start_values import start_by_sex
from ahv_model.labour import SEX_NAMES, LabourResults, by_sex
from ahv_model.numerics import THOUSAND
from ahv_model.parameters import ResolvedParameters


@dataclass(frozen=True)
class PensionsAbroad:
    r"""Old-age pensions abroad in December and the commuters behind their supplement.

    Attributes
    ----------
    stock : numpy.ndarray
        :math:`Z^{A}_s(t)`, pension sum in minimum pensions, ``[year, sex]``.
    count : numpy.ndarray
        Number of pensions, ``[year, sex]``.
    commuter_share : numpy.ndarray
        :math:`\chi(t)`, share of the commuters in the labour volume, ``[year]``.
    commuter_supplement : numpy.ndarray
        :math:`\Delta Z^{A}_s(t)`, the part of ``stock`` from the change of the share,
        ``[year, sex]``.
    emigrants : numpy.ndarray
        :math:`\Delta Z^{A,\text{Ausw}}_s(t)`, the part of ``stock`` from the claims of additional
        emigrants, ``[year, sex]``; 0 with the migration of the scenario (decision C-6.5).
    """

    stock: np.ndarray
    count: np.ndarray
    commuter_share: np.ndarray
    commuter_supplement: np.ndarray
    emigrants: np.ndarray


def pensions_abroad(
    parameters: ResolvedParameters,
    labour: LabourResults,
    stock_in_switzerland: np.ndarray,
    count_in_switzerland: np.ndarray,
    pension_start: float,
) -> PensionsAbroad:
    """Old-age pensions abroad in December: ratio to Switzerland, then the commuters.

    Sum and number each follow their counterpart in Switzerland with the trend of their ratio
    (decision C-6.1); after the trend both gain the rise of the share of the commuters
    (decision C-6.2).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario; the start values abroad are in thousand francs
        per month and in pensions.
    labour : LabourResults
        Results of module B: commuters, labour force and labour volume by sex.
    stock_in_switzerland : numpy.ndarray
        :math:`Z^{CH}_s(t)`, pension sum in Switzerland in minimum pensions, ``[year, sex]``.
    count_in_switzerland : numpy.ndarray
        Number of pensions in Switzerland, ``[year, sex]``.
    pension_start : float
        Minimum pension of the base year in francs per month.

    Returns
    -------
    PensionsAbroad
        Pension sum and number abroad with the share and supplement of the commuters.
    """
    years = parameters.years
    abroad_start = start_by_sex(parameters, "old_age_pension_sum_abroad") * THOUSAND / pension_start
    abroad_ratio = trend_then_constant(
        abroad_start / stock_in_switzerland[0],
        by_sex(parameters, "abroad_pension_ratio_trend"),
        years,
        parameters["pension_trend_last_year"],
    )
    count_ratio = trend_then_constant(
        start_by_sex(parameters, "old_age_pensions_abroad") / count_in_switzerland[0],
        by_sex(parameters, "abroad_pension_count_ratio_trend"),
        years,
        parameters["pension_trend_last_year"],
    )
    share = share_with_history(
        volume_share(parameters, labour),
        years,
        *observed_commuter_share(parameters),
    )
    last_trend_year = int(parameters.at_start("pension_trend_last_year"))
    lag = round(parameters.at_start("commuter_pension_lag"))  # whole years
    supplement = commuter_supplement(stock_in_switzerland, share, years, last_trend_year, lag)
    count_supplement = commuter_supplement(count_in_switzerland, share, years, last_trend_year, lag)
    return PensionsAbroad(
        stock=abroad_ratio * stock_in_switzerland + supplement,
        count=count_ratio * count_in_switzerland + count_supplement,
        commuter_share=np.array([share[int(year)] for year in years]),
        commuter_supplement=supplement,
        emigrants=np.zeros_like(supplement),
    )


def with_emigrants(
    abroad: PensionsAbroad, claims: np.ndarray, commuter_share_of_run: np.ndarray
) -> PensionsAbroad:
    r"""Add the claims that additional emigrants take with them (decision C-6.5).

    The additional pensions are on average as high as the other pensions abroad, so the number
    grows in the same proportion as the sum:
    :math:`\Delta N^{A}_s = \Delta Z^{A,\text{Ausw}}_s\, N^{A}_s / Z^{A}_s`.

    Parameters
    ----------
    abroad : PensionsAbroad
        Pensions abroad with the migration of the scenario.
    claims : numpy.ndarray
        :math:`\Delta Z^{A,\text{Ausw}}_s(t)`, pension sum of the claims in minimum pensions,
        ``[year, sex]`` (:mod:`ahv_model.benefits.emigrants`).
    commuter_share_of_run : numpy.ndarray
        Share of the commuters in the labour volume of the run itself, ``[year]``, for the yearly
        table; the supplement follows the share with the migration of the scenario, because the
        commuters do not change with it.

    Returns
    -------
    PensionsAbroad
        Pension sum and number with the claims.
    """
    return replace(
        abroad,
        stock=abroad.stock + claims,
        count=abroad.count * (1 + claims / abroad.stock),
        commuter_share=commuter_share_of_run,
        emigrants=claims,
    )


def volume_share(parameters: ResolvedParameters, labour: LabourResults) -> np.ndarray:
    r"""Share of the commuters in the labour volume of a run, :math:`\chi(t)`, ``[year]``."""
    return commuter_share(
        by_sex(parameters, "cross_border_commuters"),
        _labour_by_sex(labour, "contributing_labour_force"),
        _labour_by_sex(labour, "contributing_labour_force_fte"),
        _labour_by_sex(labour, "labour_volume"),
    )


def observed_commuter_share(parameters: ResolvedParameters) -> tuple[np.ndarray, np.ndarray]:
    r"""Observed share of the commuters in the employed persons, :math:`\chi^{\text{obs}}(t)`.

    Men and women together, from the employment statistics from 1991 on (tables
    ``cross_border_commuters_observed`` and ``employed_persons_observed``; decision C-6.4).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the two tables.

    Returns
    -------
    tuple of numpy.ndarray
        The share, ``[observed year]``, and its calendar years.
    """
    commuters = parameters.tables["cross_border_commuters_observed"]
    employed = parameters.tables["employed_persons_observed"]
    share = commuters.values.sum(axis=(1, 2)) / employed.values.sum(axis=(1, 2))
    return share, np.asarray(commuters.years)


def commuter_share(
    commuters: np.ndarray,
    labour_force: np.ndarray,
    labour_force_fte: np.ndarray,
    volume: np.ndarray,
) -> np.ndarray:
    r"""Share of the cross-border commuters in the labour volume, :math:`\chi(t)`.

    Parameters
    ----------
    commuters : numpy.ndarray
        :math:`P^{\text{GG}}_s(t)`, persons, ``[year, sex]``.
    labour_force : numpy.ndarray
        Contributing resident labour force in persons, ``[year, sex]``.
    labour_force_fte : numpy.ndarray
        The same in FTE, ``[year, sex]``; :math:`\varphi_s` is their ratio.
    volume : numpy.ndarray
        :math:`V_s(t)`, labour volume in FTE, ``[year, sex]``.

    Returns
    -------
    numpy.ndarray
        :math:`\chi(t)`, share, ``[year]``.
    """
    fte_per_person = labour_force_fte / labour_force
    return (fte_per_person * commuters).sum(axis=1) / volume.sum(axis=1)


def share_with_history(
    share: np.ndarray, years: np.ndarray, observed: np.ndarray, observed_years: np.ndarray
) -> dict[int, float]:
    r""":math:`\chi(t)` for the observed years before the base year and for the model years.

    Before the base year :math:`\chi^{\text{obs}}(t)\, \chi(t_0) / \chi^{\text{obs}}(t_0)` (module
    docstring).

    Parameters
    ----------
    share : numpy.ndarray
        :math:`\chi(t)` of the model years, ``[year]``; the first entry is the base year.
    years : numpy.ndarray
        The model years.
    observed : numpy.ndarray
        :math:`\chi^{\text{obs}}(t)`, ``[observed year]``; it must hold the base year.
    observed_years : numpy.ndarray
        Its calendar years.

    Returns
    -------
    dict of int to float
        Calendar year to share.
    """
    at_base = float(observed[observed_years == years[0]][0])
    history = {
        int(year): float(value) * float(share[0]) / at_base
        for year, value in zip(observed_years, observed, strict=True)
        if year < years[0]
    }
    return history | {int(year): float(value) for year, value in zip(years, share, strict=True)}


def commuter_supplement(
    pensions_switzerland: np.ndarray,
    share: dict[int, float],
    years: np.ndarray,
    last_trend_year: int,
    lag: int,
) -> np.ndarray:
    r"""Supplement of the pensions abroad after the last year of the trend (decision C-6.2).

    :math:`Z^{CH}_s(t)\,(\chi(t - L^{\text{G}}) - \chi(T - L^{\text{G}}))` for :math:`t > T`, zero
    before.

    Parameters
    ----------
    pensions_switzerland : numpy.ndarray
        :math:`Z^{CH}_s(t)`, pensions in Switzerland (pension sum in minimum pensions or
        number), ``[year, sex]``.
    share : dict of int to float
        :math:`\chi` by calendar year (:func:`share_with_history`).
    years : numpy.ndarray
        The model years.
    last_trend_year : int
        :math:`T`, calendar year.
    lag : int
        :math:`L^{\text{G}}`, whole years.

    Returns
    -------
    numpy.ndarray
        ``[year, sex]``, in the unit of ``pensions_switzerland``.

    Raises
    ------
    ValueError
        If :math:`T - L^{\text{G}}` lies before the first year of ``share`` (decision C-6.4).
    """
    first = min(share)
    if last_trend_year - lag < first:
        raise ValueError(
            f"T − L = {last_trend_year - lag} liegt vor dem ersten Jahr der Grenzgängerreihe "
            f"({first}): pension_trend_last_year oder commuter_pension_lag ändern"
        )
    rise = np.zeros(len(years))
    for i, year in enumerate(years):
        if year > last_trend_year:
            rise[i] = share[int(year) - lag] - share[last_trend_year - lag]
    return pensions_switzerland * rise[:, None]


def mean_age(counts: np.ndarray, first_age: int) -> float:
    """Mean age in completed years of persons counted by sex and age, men and women together.

    Parameters
    ----------
    counts : numpy.ndarray
        Persons, ``[sex, age]`` from ``first_age``.
    first_age : int
        Age of the first column, in years.

    Returns
    -------
    float
        Mean age in years.
    """
    ages = first_age + np.arange(counts.shape[-1])
    return float((counts.sum(axis=0) * ages).sum() / counts.sum())


def lag_ages(
    pensioners: np.ndarray,
    first_pension_age: int,
    population: np.ndarray,
    participation: np.ndarray,
    first_work_age: int,
) -> tuple[float, float]:
    r"""The two mean ages of the rule for the lag :math:`L^{\text{G}}` (decision C-6.3).

    .. math::

        L^{\text{G}} = \operatorname{round}\bigl(\bar A_R - \bar A_E\bigr)

    is the mean distance between the year of a contribution and the year a pension is paid.
    The ages of the pensioners abroad and of the commuters are not published, so the rule takes
    the old-age pensions in Switzerland and the labour force of the resident population, both
    in the base year.

    Parameters
    ----------
    pensioners : numpy.ndarray
        Old-age pensions in Switzerland in December of the base year, ``[sex, age]`` from age 0.
    first_pension_age : int
        First age of the pension statistics; :math:`\bar A_R` counts from it.
    population : numpy.ndarray
        Persons at the end of the base year, ``[sex, age]`` from age 0.
    participation : numpy.ndarray
        Participation rates of the base year in percent, ``[sex, age]`` from
        ``first_work_age``.
    first_work_age : int
        First age of the participation rates.

    Returns
    -------
    tuple of float
        :math:`\bar A_R` and :math:`\bar A_E`, in years.
    """
    workers = (
        population[:, first_work_age : first_work_age + participation.shape[-1]]
        * participation
        / 100
    )
    return (
        mean_age(pensioners[:, first_pension_age:], first_pension_age),
        mean_age(workers, first_work_age),
    )


def _labour_by_sex(labour: LabourResults, name: str) -> np.ndarray:
    """A column of module B for men and women side by side, ``[year, sex]``."""
    return np.stack([labour.yearly[f"{name}_{sex}"].to_numpy() for sex in SEX_NAMES], axis=1)

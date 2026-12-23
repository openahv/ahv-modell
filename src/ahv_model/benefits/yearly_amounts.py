r"""Pensions of a year from the stock in December (decisions C-5.1 and C-5.2).

Method report, chapter «Leistungen», section «Renten eines Jahres und Kalibrierung»
(`@sec-jahresmittel`, equation `@eq-rentensumme`).

**Amount of a year.** The statistics count the pensions in December, but pensions flow over the
whole year. The pensions of a year are twelve monthly pensions times the mean of the stocks
:math:`Z` at both ends of the year, measured in minimum pensions (number of pensions times mean
pension), times the calibration factor :math:`\kappa_R` that meets the ordinary pensions of the
operating account of the base year (decision C-5.8):

.. math::

    A(t) = \kappa_R \cdot 12 \cdot m_{\min}(t) \cdot \bar Z(t), \qquad
    \bar Z(t) = \tfrac{1}{2}\,\bigl(Z^{1}(t) + Z(t)\bigr)

:math:`Z^{1}(t)` is the stock on 1 January: the pensions of the December before under the rules of
the year. Without a reform it is :math:`Z(t - 1)`; a reform that raises current pensions or that
lets a cohort draw on 1 January counts for the whole of its first year
(:func:`old_age_pensions_on_1_january`).

The December before the base year :math:`Z(t_0 - 1)` comes from the statistics
(:func:`pensions_before_start`). A benefit that starts in the base year or later, such as the
pension supplement of the transition cohorts (decision C-5.5), starts from zero. With the switch
``amounts_from_two_year_ends`` = 0 the stock in December counts for the whole year, as before the
decision.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from ahv_model.demography import MEN, WOMEN
from ahv_model.numerics import MILLION, THOUSAND, mean_of_year_ends
from ahv_model.parameters import ResolvedParameters

__all__ = [
    "FirstDay",
    "PensionsBeforeStart",
    "mean_of_year_ends",
    "old_age_pensions_on_1_january",
    "paid_in_year",
    "pensions_before_start",
    "yearly_amount",
]

ORPHANS = ("orphans_father", "orphans_mother", "orphans_both")
CHILDREN = ("children_father", "children_mother")
PENSION_TYPES = (
    "old_age_switzerland",
    "old_age_abroad",
    "widowed",
    *ORPHANS,
    *CHILDREN,
    "spouses",
)
"""The types of pensions of the table ``pension_sums_by_type``, in the order of its columns."""


@dataclass(frozen=True)
class PensionsBeforeStart:
    """Pensions in December of the year before the base year, in minimum pensions of that year.

    Attributes
    ----------
    old_age : numpy.ndarray
        Old-age pensions, ``[group]``: men and women in Switzerland, men and women abroad.
    others : numpy.ndarray
        Pensions of the survivors and the children, ``[group]`` in the order of
        :data:`ahv_model.benefits.survivors.GROUPS`.
    old_age_count : numpy.ndarray
        Number of old-age pensions, ``[group]`` as in ``old_age``.
    """

    old_age: np.ndarray
    others: np.ndarray
    old_age_count: np.ndarray


def pensions_before_start(parameters: ResolvedParameters) -> PensionsBeforeStart:
    r"""The stock :math:`Z(t_0 - 1)` from the statistics (decision C-5.8).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the tables ``pension_sums_by_type`` and ``old_age_pension_counts``
        and the minimum pension of the years before the base year.

    Returns
    -------
    PensionsBeforeStart
        The sums of December divided by the minimum pension of that year. A pension adjustment on
        1 January is so no growth of the stock.
    """
    year = int(parameters.years[0]) - 1
    sums = parameters.tables["pension_sums_by_type"].at_year(year) * THOUSAND  # [sex, type]
    in_minimum_pensions = sums / parameters.history["minimum_pension"][year]
    stock = dict(zip(PENSION_TYPES, in_minimum_pensions.T, strict=True))  # type -> [sex]
    return PensionsBeforeStart(
        old_age=np.concatenate([stock["old_age_switzerland"], stock["old_age_abroad"]]),
        others=np.array(
            [
                stock["widowed"][WOMEN],
                stock["widowed"][MEN],
                sum(stock[name].sum() for name in ORPHANS),
                sum(stock[name].sum() for name in CHILDREN),
                stock["spouses"].sum(),
            ]
        ),
        old_age_count=parameters.tables["old_age_pension_counts"].at_year(year).T.ravel(),
    )


@dataclass(frozen=True)
class FirstDay:
    """Old-age pensions on 1 January against the December before, ``[year - 1, sex]``.

    Both are exactly 1 without a reform that changes current pensions or lets a cohort draw at once.
    """

    count: np.ndarray
    """Factor on the number of pensions."""
    stock: np.ndarray
    """Factor on the sum of the pensions in minimum pensions."""


def old_age_pensions_on_1_january(
    recipients: np.ndarray,
    stock: np.ndarray,
    raised: np.ndarray,
    population: np.ndarray,
    rate: np.ndarray,
    rate_on_1_january: np.ndarray,
    level: np.ndarray,
    reference_age: np.ndarray,
) -> FirstDay:
    r"""Factors from the pensions of the December before to those on 1 January (decision C-5.8).

    A higher cap for all couples raises the current pensions at once. After a fall of the reference
    age everybody who is old enough draws from 1 January on; after a rise nobody loses a pension.

    Parameters
    ----------
    recipients : numpy.ndarray
        :math:`R_s(a, t)`, number of pensions in Switzerland in December, ``[year, sex, age]``.
    stock : numpy.ndarray
        :math:`Z_s(a, t)`, their sum in minimum pensions, same shape.
    raised : numpy.ndarray
        The pensions of the December before with the cap of the year, ``[year - 1, sex, age]`` by
        the age in December.
    population : numpy.ndarray
        Persons at 31 December, ``[year, sex, age]``.
    rate : numpy.ndarray
        Take-up rate in December, ``[year, sex, age]``.
    rate_on_1_january : numpy.ndarray
        Take-up rate of the same cohorts one year younger under the reference age of the year,
        ``[year, sex, age]`` by the age at the end of the year.
    level : numpy.ndarray
        Mean pension in minimum pensions, ``[year, sex, age]``.
    reference_age : numpy.ndarray
        Reference age that the take-up follows, ``[year, sex, age]``.

    Returns
    -------
    FirstDay
        The factors on the number and on the sum.
    """
    falls = reference_age[1:, :, 1:] < reference_age[:-1, :, :-1]
    more = np.maximum(rate_on_1_january[1:, :, 1:] - rate[:-1, :, :-1], 0) * falls
    added = more * population[:-1, :, :-1]
    number, total = recipients[:-1].sum(axis=2), stock[:-1].sum(axis=2)
    in_minimum_pensions = (added * level[1:, :, 1:]).sum(axis=2)
    return FirstDay(
        count=(number + added.sum(axis=2)) / number,
        stock=(raised.sum(axis=2) + in_minimum_pensions) / total,
    )


def paid_in_year(calibration: np.ndarray, pension: np.ndarray, stock: np.ndarray) -> np.ndarray:
    r"""Pensions paid in a year, :math:`A(t) = \kappa_R \cdot 12\, m_{\min}(t)\, \bar Z(t)`.

    Decisions C-5.2 and C-5.8.

    Parameters
    ----------
    calibration : numpy.ndarray
        :math:`\kappa_R`, calibration factor of the pensions, ``[year]``.
    pension : numpy.ndarray
        :math:`m_{\min}(t)`, minimum pension in francs per month, ``[year]``.
    stock : numpy.ndarray
        :math:`\bar Z(t)`, pensions of the year in minimum pensions, ``[year, group]``.

    Returns
    -------
    numpy.ndarray
        :math:`A(t)`, million francs per year, ``[year, group]``.
    """
    return calibration[:, None] * yearly_amount(pension, stock) / MILLION


def yearly_amount(minimum_pension: np.ndarray, stock: np.ndarray) -> np.ndarray:
    r"""Twelve monthly pensions of a stock, :math:`12\,m_{\min}(t)\,Z(t)`.

    Without the calibration factor.

    Parameters
    ----------
    minimum_pension : numpy.ndarray
        :math:`m_{\min}(t)`, francs per month, ``[year]``.
    stock : numpy.ndarray
        :math:`Z(t)`, pensions in minimum pensions, ``[year, group]``.

    Returns
    -------
    numpy.ndarray
        Francs per year, ``[year, group]``.
    """
    return 12 * minimum_pension[:, None] * stock

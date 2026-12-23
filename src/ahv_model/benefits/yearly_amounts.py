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
    \bar Z(t) = \tfrac{1}{2}\,\bigl(Z(t - 1) + Z(t)\bigr)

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
    "PensionsBeforeStart",
    "mean_of_year_ends",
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
    """

    old_age: np.ndarray
    others: np.ndarray


def pensions_before_start(parameters: ResolvedParameters) -> PensionsBeforeStart:
    r"""The stock :math:`Z(t_0 - 1)` from the statistics (decision C-5.8).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the table ``pension_sums_by_type`` and the minimum pension of the
        years before the base year.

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

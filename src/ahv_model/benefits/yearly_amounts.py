r"""Pensions of a year from the stock in December (decisions C-5.1 and C-5.2).

Method report, chapter «Leistungen», section «Renten eines Jahres und Kalibrierung»
(`@sec-jahresmittel`, equation `@eq-rentensumme`).

**Amount of a year.** The statistics count the pensions in December. The pensions of a year are
twelve monthly pensions times the stock in December :math:`Z(t)`, measured in minimum pensions
(number of pensions times mean pension), times the calibration factor :math:`\kappa_R` that meets
the ordinary pensions of the operating account of the base year:

.. math::

    A(t) = \kappa_R \cdot 12 \cdot m_{\min}(t) \cdot Z(t)

**Mean of two year ends.** A benefit that starts after the base year, such as the pension
supplement of the transition cohorts (decision C-5.5), is paid for the mean of the stocks at the
end of the previous year and of the year; before the base year the stock is zero:

.. math::

    \bar Z(t) = \tfrac{1}{2}\,\bigl(Z(t - 1) + Z(t)\bigr), \qquad Z(t_0 - 1) = 0
"""

from __future__ import annotations

import numpy as np

from ahv_model.numerics import MILLION


def paid_in_year(calibration: np.ndarray, pension: np.ndarray, stock: np.ndarray) -> np.ndarray:
    r"""Pensions paid in a year, :math:`A(t) = \kappa_R \cdot 12\, m_{\min}(t)\, Z(t)`.

    Decisions C-5.1 and C-5.2.

    Parameters
    ----------
    calibration : numpy.ndarray
        :math:`\kappa_R`, calibration factor of the pensions, ``[year]``.
    pension : numpy.ndarray
        :math:`m_{\min}(t)`, minimum pension in francs per month, ``[year]``.
    stock : numpy.ndarray
        :math:`Z(t)`, pensions in December in minimum pensions, ``[year, group]``.

    Returns
    -------
    numpy.ndarray
        :math:`A(t)`, million francs per year, ``[year, group]``.
    """
    return calibration[:, None] * yearly_amount(pension, stock) / MILLION


def yearly_amount(minimum_pension: np.ndarray, december_stock: np.ndarray) -> np.ndarray:
    r"""Twelve monthly pensions of the stock in December, :math:`12\,m_{\min}(t)\,Z(t)`.

    Without the calibration factor (decision C-5.1).

    Parameters
    ----------
    minimum_pension : numpy.ndarray
        :math:`m_{\min}(t)`, francs per month, ``[year]``.
    december_stock : numpy.ndarray
        :math:`Z(t)`, pensions in December in minimum pensions, ``[year, group]``.

    Returns
    -------
    numpy.ndarray
        Francs per year, ``[year, group]``.
    """
    return 12 * minimum_pension[:, None] * december_stock


def mean_of_year_ends(stock: np.ndarray) -> np.ndarray:
    r"""Mean of the stocks at the end of the previous year and of the year, :math:`\bar Z(t)`.

    For a benefit that starts after the base year: the stock before the base year is zero
    (formula in the module docstring).

    Parameters
    ----------
    stock : numpy.ndarray
        :math:`Z(t)` at the end of each year, ``[year]``; the first entry is the base year.

    Returns
    -------
    numpy.ndarray
        :math:`\bar Z(t)`, ``[year]``, in the unit of ``stock``.
    """
    previous = np.zeros(stock.shape)
    previous[1:] = stock[:-1]
    return (previous + stock) / 2

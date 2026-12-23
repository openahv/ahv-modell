r"""13th old-age pension (Art. 34ter AHVG, in force since 1 January 2026; decision C-5.3).

Method report, chapter «Leistungen», section «13. Altersrente» (`@sec-13-altersrente`, equation
`@eq-13-altersrente`).

Who is entitled to an old-age pension in December receives a 13th pension: one twelfth of the
old-age pension drawn in the calendar year (Art. 34ter paras. 1 and 2 AHVG). By law a new pension
counts with its months. The model takes the old-age pensions of a year from the mean of the stocks
on 1 January and in December (decision C-5.8), which holds the months of the new pensions, and
deducts the months of the deceased. The entitlement to a pension ends with the month of death, so
who dies in December is still entitled; who dies between January and November receives no 13th
pension (dispatch on the 13th pension, BBl 2024 2747, section 5.1.1). The pension supplement of
the transition cohorts is no part of the old-age pension and does not count (same dispatch,
section 4.1.4).

.. math::

    A_{13}(t) = \frac{\kappa_{13}(t)}{12}\,
        \bigl(A_{\text{AR}}(t) - A^{\dagger}_{\text{AR}}(t)\bigr),
    \qquad \delta(t) = \frac{A^{\dagger}_{\text{AR}}(t)}{A_{\text{AR}}(t)}

:math:`A_{\text{AR}}` are the old-age pensions paid in the year and :math:`A^{\dagger}_{\text{AR}}`
those paid to persons who died between January and November. With deaths spread evenly over the
year, eleven twelfths of them fall in these months, and a pension is paid up to and including
the month of death, that is :math:`(1 + \dots + 11)/11 = 6` months on average. Per death of the
year that makes :math:`\tfrac{11}{12} \cdot 6 = (12 - 1)/2` months:

.. math::

    A^{\dagger}_{\text{AR}}(t) = \kappa_R\,\frac{12 - 1}{2}\, m_{\min}(t)
        \sum_{s, a} q_s(a, t)\, Z_s(a - 1, t - 1)

with the death probability :math:`q` of module A and the pensions :math:`Z` in December of
the year before, measured in minimum pensions. The ages of the pensioners abroad are not
published: the same share of their pensions dies in the year as in Switzerland, by sex
(:func:`with_pensions_abroad`).
"""

from __future__ import annotations

import numpy as np


def pensions_of_deceased(stock: np.ndarray, death_probability: np.ndarray) -> np.ndarray:
    r"""Pensions in December of the year before of those who die in the year.

    :math:`Z^{\dagger}_s(t) = \sum_a q_s(a, t)\, Z_s(a - 1, t - 1)`; the open age class keeps
    its members.

    Parameters
    ----------
    stock : numpy.ndarray
        :math:`Z_s(a, t)`, old-age pensions in Switzerland in December in minimum pensions,
        ``[year, sex, age]``.
    death_probability : numpy.ndarray
        :math:`q_s(a, t)`, probability to die in the year in which the age is reached,
        ``[year, sex, age]``.

    Returns
    -------
    numpy.ndarray
        :math:`Z^{\dagger}_s(t)` in minimum pensions, ``[year, sex]``; 0 in the base year (the
        year before is not part of the model).
    """
    deceased = np.zeros(stock.shape[:2])
    older = stock[:-1, :, :-1] * death_probability[1:, :, 1:]
    open_class = stock[:-1, :, -1] * death_probability[1:, :, -1]
    deceased[1:] = older.sum(axis=2) + open_class
    return deceased


def with_pensions_abroad(
    deceased: np.ndarray, stock_switzerland: np.ndarray, stock_abroad: np.ndarray
) -> np.ndarray:
    """Pensions of the deceased in Switzerland and abroad together.

    The same share of the pensions abroad of the December before goes to persons who die in
    the year as in Switzerland, by sex.

    Parameters
    ----------
    deceased : numpy.ndarray
        Pensions of the deceased in Switzerland in minimum pensions, ``[year, sex]``
        (:func:`pensions_of_deceased`).
    stock_switzerland : numpy.ndarray
        Old-age pensions in Switzerland in December in minimum pensions, ``[year, sex]``.
    stock_abroad : numpy.ndarray
        Old-age pensions abroad in December in minimum pensions, ``[year, sex]``.

    Returns
    -------
    numpy.ndarray
        Pensions of the deceased in minimum pensions, ``[year]``.
    """
    in_switzerland = np.concatenate([stock_switzerland[:1], stock_switzerland[:-1]])
    abroad = np.concatenate([stock_abroad[:1], stock_abroad[:-1]])
    return (deceased * (1 + abroad / in_switzerland)).sum(axis=1)


def paid_to_deceased(minimum_pension: np.ndarray, deceased_stock: np.ndarray) -> np.ndarray:
    r"""Old-age pensions paid in the year to persons who died before December.

    :math:`\tfrac{12 - 1}{2}\, m_{\min}\, Z^{\dagger}`, without the calibration factor.

    Parameters
    ----------
    minimum_pension : numpy.ndarray
        :math:`m_{\min}(t)`, francs per month, ``[year]``.
    deceased_stock : numpy.ndarray
        :math:`Z^{\dagger}(t)`, pensions of all who die in the year, in minimum pensions,
        ``[year]``.

    Returns
    -------
    numpy.ndarray
        Francs per year, ``[year]``.
    """
    return (12 - 1) / 2 * minimum_pension * deceased_stock


def thirteenth_pension(
    twelfths: np.ndarray, old_age_pensions: np.ndarray, deceased_pensions: np.ndarray
) -> np.ndarray:
    r"""13th old-age pension of a year (formula in the module docstring).

    :math:`A_{13} = \kappa_{13} / 12 \cdot (A_{\text{AR}} - A^{\dagger}_{\text{AR}})`.

    Parameters
    ----------
    twelfths : numpy.ndarray
        :math:`\kappa_{13}(t)`, twelfths of the yearly pension (1 by law, 0 before 2026),
        ``[year]``.
    old_age_pensions : numpy.ndarray
        :math:`A_{\text{AR}}(t)`, old-age pensions paid in the year, ``[year]``, in any unit
        of money.
    deceased_pensions : numpy.ndarray
        :math:`A^{\dagger}_{\text{AR}}(t)`, of which to persons who died before December,
        ``[year]``, same unit.

    Returns
    -------
    numpy.ndarray
        :math:`A_{13}(t)`, ``[year]``, in the unit of ``old_age_pensions``.
    """
    return twelfths / 12 * (old_age_pensions - deceased_pensions)

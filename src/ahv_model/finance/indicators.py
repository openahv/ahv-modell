r"""Indicators of module D.

Method report, chapter «Finanzierung und Fonds», section «Kennzahlen»; Entscheid D-3.1.

.. math::

    \text{Fonds in \% der Ausgaben} = 100\, F(t) / A(t)

    \text{Umlageergebnis in \% der Ausgaben} = 100\, U(t) / A(t)

    \text{Altersquotient} = 100\, P_{65+}(t) / P_{20\text{–}64}(t)

    \text{Erwerbstätige je Altersrente}
        = \bigl(\hat P^{\text{erw}}(t) + P^{\text{GG}}(t)\bigr)
        / \bigl(R^{\text{CH}}(t) + R^{\text{A}}(t)\bigr)

    \Delta\tau(t) = -100\, U(t) / \bigl(\kappa_C\, L(t)\bigr)

    \Delta p(t) = -U(t) / Y^{\text{P}}(t)

:math:`\Delta\tau` are the additional percentage points of the contribution rate that would
balance the pay-as-you-go result, measured like the contributions with the calibration factor
:math:`\kappa_C` on the AHV income :math:`L`. :math:`\Delta p` are the additional VAT points, with
the yield :math:`Y^{\text{P}}` of one point. The old-age dependency ratio is the one of the BFS:
persons aged 65 and over per 100 persons aged 20 to 64. The contributing labour force
:math:`\hat P^{\text{erw}}` of the resident population and the foreign cross-border commuters
:math:`P^{\text{GG}}` (module B counts them apart from the residents) are set against the old-age
pensions in Switzerland :math:`R^{\text{CH}}` and abroad :math:`R^{\text{A}}` (module C).
"""

from __future__ import annotations

import numpy as np


def fund_ratio(fund: np.ndarray, expenditure: np.ndarray) -> np.ndarray:
    r"""Fund in percent of the expenditure of the year, :math:`100\, F(t) / A(t)`.

    Parameters
    ----------
    fund : numpy.ndarray
        :math:`F(t)`, fund at the end of the year, million francs, ``[year]``.
    expenditure : numpy.ndarray
        :math:`A(t)`, million francs, ``[year]``.

    Returns
    -------
    numpy.ndarray
        Percent of the expenditure, ``[year]``.
    """
    return 100 * fund / expenditure


USED_UP_COLUMN = "fund_excl_iv_debt"
"""The money that counts for «aufgebraucht» (Entscheid D-2.1): a column of the yearly table.

``"fund_excl_iv_debt"`` is the fund without the loan to the IV, the second column of the BSV. With
``"fund_invested"`` a fund would be used up once nothing is invested any more. The website, the
simulation, the report and the scripts all read this one name."""

INVESTED_COLUMN = "fund_invested"
"""The money that is invested: without the loan to the IV and without the money tied up in the
running business. Below zero the AHV would have to borrow (Entscheide D-2.1, D-2.5 and D-2.6)."""


def used_up(money: np.ndarray) -> np.ndarray:
    r"""Whether the money of the fund is used up at the end of a year, :math:`F(t) - D(t) < 0`.

    The one rule behind «aufgebraucht» on the website, in the simulation and in the report
    (Entscheid D-2.1), applied to the column :data:`USED_UP_COLUMN`: the fund without the loan to
    the IV, which pays no pensions. The fund with the loan falls below zero later, the invested
    money (:data:`INVESTED_COLUMN`) earlier. Percentages of the fund keep the loan, as the BSV does.

    Parameters
    ----------
    money : numpy.ndarray
        The column :data:`USED_UP_COLUMN` at the end of the year, million francs, any shape.

    Returns
    -------
    numpy.ndarray
        ``True`` in a year that ends without money, same shape.
    """
    return money < 0


def pay_as_you_go_share(pay_as_you_go_result: np.ndarray, expenditure: np.ndarray) -> np.ndarray:
    r"""Pay-as-you-go result in percent of the expenditure, :math:`100\, U(t) / A(t)`.

    Parameters
    ----------
    pay_as_you_go_result : numpy.ndarray
        :math:`U(t)`, million francs, ``[year]``.
    expenditure : numpy.ndarray
        :math:`A(t)`, million francs, ``[year]``.

    Returns
    -------
    numpy.ndarray
        Percent of the expenditure, ``[year]``; negative is a deficit.
    """
    return 100 * pay_as_you_go_result / expenditure


def old_age_dependency_ratio(aged_65_plus: np.ndarray, aged_20_64: np.ndarray) -> np.ndarray:
    r"""Old-age dependency ratio of the BFS, :math:`100\, P_{65+}(t) / P_{20\text{–}64}(t)`.

    Parameters
    ----------
    aged_65_plus : numpy.ndarray
        Persons aged 65 and over, ``[year]``.
    aged_20_64 : numpy.ndarray
        Persons aged 20 to 64, ``[year]``.

    Returns
    -------
    numpy.ndarray
        Persons aged 65 and over per 100 persons aged 20 to 64, ``[year]``.
    """
    return 100 * aged_65_plus / aged_20_64


def workers_per_pensioner(workers: np.ndarray, old_age_pensions: np.ndarray) -> np.ndarray:
    r"""Contributing labour force per old-age pension (module docstring).

    Parameters
    ----------
    workers : numpy.ndarray
        :math:`\hat P^{\text{erw}}(t) + P^{\text{GG}}(t)`, contributing residents and
        cross-border commuters, persons, ``[year]``.
    old_age_pensions : numpy.ndarray
        :math:`R^{\text{CH}}(t) + R^{\text{A}}(t)`, old-age pensions in Switzerland and abroad,
        number, ``[year]``.

    Returns
    -------
    numpy.ndarray
        Persons per old-age pension, ``[year]``.
    """
    return workers / old_age_pensions


def required_contribution_points(
    pay_as_you_go_result: np.ndarray, calibration: np.ndarray, ahv_income: np.ndarray
) -> np.ndarray:
    r"""Additional contribution points, :math:`\Delta\tau(t) = -100\, U(t) / (\kappa_C\, L(t))`.

    Parameters
    ----------
    pay_as_you_go_result : numpy.ndarray
        :math:`U(t)`, million francs, ``[year]``.
    calibration : numpy.ndarray
        :math:`\kappa_C`, calibration factor of the contributions, ``[year]`` (one value in
        every year).
    ahv_income : numpy.ndarray
        :math:`L(t)`, AHV income, million francs, ``[year]``.

    Returns
    -------
    numpy.ndarray
        Percentage points of the contribution rate that balance the result, ``[year]``;
        positive when money is missing.
    """
    return -100 * pay_as_you_go_result / (calibration * ahv_income)


def required_vat_points(
    pay_as_you_go_result: np.ndarray, yield_per_point: np.ndarray
) -> np.ndarray:
    r"""Additional VAT points, :math:`\Delta p(t) = -U(t) / Y^{\text{P}}(t)`.

    Parameters
    ----------
    pay_as_you_go_result : numpy.ndarray
        :math:`U(t)`, million francs, ``[year]``.
    yield_per_point : numpy.ndarray
        :math:`Y^{\text{P}}(t)`, yield of one VAT percentage point, million francs, ``[year]``.

    Returns
    -------
    numpy.ndarray
        VAT percentage points that balance the result, ``[year]``; positive when money is
        missing.
    """
    return -pay_as_you_go_result / yield_per_point

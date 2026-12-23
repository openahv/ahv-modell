r"""Pay-as-you-go result, investment result and the AHV fund.

Method report, chapter «Finanzierung und Fonds», section «Rechnung und Fonds»
(@eq-umlageergebnis to @eq-iv-schuld, @eq-buchhaltung). Amounts in million francs at current
prices.

.. math::

    U(t) = E(t) - A(t)

    \rho^{\text{nom}}(t) = \bigl(1 + \rho(t)\bigr)\bigl(1 + \pi(t)\bigr) - 1

    K(t) = \rho^{\text{nom}}(t)\,X(t), \qquad
    X(t) = F(t-1) - D^{\text{IV}}(t-1) + \tfrac12\, U(t)

    B(t) = U(t) + K(t)

    F(t) = F(t-1) + B(t)

    D^{\text{IV}}(t) = \max\bigl(D^{\text{IV}}(t-1) - R^{\text{IV}}(t),\ 0\bigr)

:math:`E` revenue without capital income, :math:`A` expenditure, :math:`U` pay-as-you-go result,
:math:`\rho` real return, :math:`\pi` inflation, :math:`K` investment result, :math:`B` operating
result, :math:`F` fund at the end of the year (capital of the AHV including the loan to the IV;
Entscheid D-2.1), :math:`D^{\text{IV}}` debt of the IV to the AHV at the end of the year and
:math:`R^{\text{IV}}` what the IV repays in the year. The debt earns nothing of its own; the
return accrues on the capital without it, and on half the pay-as-you-go result of the year,
because revenue and expenditure flow over the year. So the BSV computes its tables
(Entscheid D-2.3); it keeps the debt at its nominal value (:math:`R^{\text{IV}} = 0`;
Entscheid D-2.2). A repayment turns a loan into invested capital: it leaves the fund unchanged
and raises the capital that earns a return. The base year holds the fund of the accounts;
investment and operating result start in the first projection year.

**Negative capital** (@eq-anlageergebnis-negativ; Entscheid D-2.5). When the capital that earns a
return, :math:`X(t)`, is negative, the fund is in debt and pays interest on it. The real rate on
that debt, :math:`\rho_{-}`, is an assumption of its own (parameter ``fund_debt_real_interest``):

.. math::

    K(t) = \rho^{\text{nom}}_{-}(t)\,X(t) \quad (X(t) < 0), \qquad
    \rho^{\text{nom}}_{-}(t) = \bigl(1 + \rho_{-}(t)\bigr)\bigl(1 + \pi(t)\bigr) - 1

A higher return :math:`\rho` never lowers the fund: :math:`K(t)` does not fall in any year with
:math:`X(t) \ge 0`, does not change with :math:`X(t) < 0`, and a higher fund at the end of one year
gives a higher fund at the end of the next, because :math:`F + K(X(F))` rises with :math:`F` as long
as both nominal rates are above −100 percent (``tests/test_finance.py``).

**Constant prices** (Entscheid Q-3.1). The BSV devalues the capital of the year before by the
inflation, :math:`F^{\text{real}}(t) = F^{\text{real}}(t-1) / (1 + \pi(t)) + B^{\text{real}}(t)`
(reading aid of the BSV, comment 13). That is the same as dividing every amount by the price index
of the base year, :math:`I_p(t_0) = 1`: :math:`X^{\text{real}}(t) = X(t) / I_p(t)`.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

from ahv_model.numerics import ROUNDING_TOLERANCE


def nominal_return(real_return: np.ndarray, inflation: np.ndarray) -> np.ndarray:
    r"""Nominal return, :math:`\rho^{\text{nom}}(t) = (1 + \rho(t))(1 + \pi(t)) - 1`.

    @eq-anlageergebnis; Entscheid D-2.3.

    Parameters
    ----------
    real_return : numpy.ndarray
        :math:`\rho(t)`, real return of the fund, share per year, ``[year]``.
    inflation : numpy.ndarray
        :math:`\pi(t)`, share per year, ``[year]``.

    Returns
    -------
    numpy.ndarray
        :math:`\rho^{\text{nom}}(t)`, share per year, ``[year]``.
    """
    return (1 + real_return) * (1 + inflation) - 1


def interest_bearing_capital(
    fund_before: np.ndarray | float,
    debt_before: np.ndarray | float,
    pay_as_you_go_result: np.ndarray | float,
) -> np.ndarray | float:
    r"""Capital that earns the return, :math:`X(t) = F(t-1) - D^{\text{IV}}(t-1) + \tfrac12 U(t)`.

    Below zero nothing is invested any more and the year pays interest on the debt instead
    (@eq-anlageergebnis-negativ; Entscheid D-2.5). The website reads the first such year off it.

    Parameters
    ----------
    fund_before : numpy.ndarray or float
        :math:`F(t-1)`, fund at the end of the year before, million francs.
    debt_before : numpy.ndarray or float
        :math:`D^{\text{IV}}(t-1)`, debt of the IV at the end of the year before, million francs.
    pay_as_you_go_result : numpy.ndarray or float
        :math:`U(t)`, million francs.

    Returns
    -------
    numpy.ndarray or float
        :math:`X(t)`, million francs, same shape as the inputs.
    """
    return fund_before - debt_before + pay_as_you_go_result / 2


def investment_result(
    return_rate: np.ndarray | float,
    fund_before: np.ndarray | float,
    debt_before: np.ndarray | float,
    pay_as_you_go_result: np.ndarray | float,
    debt_rate: np.ndarray | float | None = None,
) -> np.ndarray | float:
    r"""Investment result, :math:`K(t) = \rho^{\text{nom}}(t)\,X(t)` (@eq-anlageergebnis).

    :math:`X(t) = F(t-1) - D^{\text{IV}}(t-1) + \tfrac12 U(t)`; on a negative :math:`X(t)` the
    rate :math:`\rho^{\text{nom}}_{-}(t)` (@eq-anlageergebnis-negativ). The one formula of the
    investment result: the fund of the model and the reconciliation with the tables of the BSV
    both use it (Entscheid D-2.3, Entscheid D-2.5).

    Parameters
    ----------
    return_rate : numpy.ndarray or float
        :math:`\rho^{\text{nom}}(t)`, share per year.
    fund_before : numpy.ndarray or float
        :math:`F(t-1)`, fund at the end of the year before, million francs.
    debt_before : numpy.ndarray or float
        :math:`D^{\text{IV}}(t-1)`, debt of the IV at the end of the year before, million
        francs.
    pay_as_you_go_result : numpy.ndarray or float
        :math:`U(t)`, million francs.
    debt_rate : numpy.ndarray or float, optional
        :math:`\rho^{\text{nom}}_{-}(t)`, the rate on a negative capital, share per year; by
        default ``return_rate``.

    Returns
    -------
    numpy.ndarray or float
        :math:`K(t)`, million francs, same shape as the inputs.
    """
    capital = interest_bearing_capital(fund_before, debt_before, pay_as_you_go_result)
    if debt_rate is None:
        return return_rate * capital
    return np.where(capital < 0, debt_rate * capital, return_rate * capital)


def iv_debt_path(debt_start: float, repayment: np.ndarray) -> np.ndarray:
    r"""Debt of the IV, :math:`D^{\text{IV}}(t) = \max(D^{\text{IV}}(t-1) - R^{\text{IV}}(t), 0)`.

    @eq-iv-schuld; Entscheid D-2.2.

    Parameters
    ----------
    debt_start : float
        :math:`D^{\text{IV}}(t_0)`, debt of the IV to the AHV in the base year, million francs.
    repayment : numpy.ndarray
        :math:`R^{\text{IV}}(t)`, repayment of the IV in the year, million francs, ``[year]``;
        the base year is not used.

    Returns
    -------
    numpy.ndarray
        :math:`D^{\text{IV}}(t)` at the end of each year, million francs, ``[year]``.
    """
    debt = np.empty(len(repayment))
    debt[0] = debt_start
    for i in range(1, len(repayment)):
        debt[i] = max(debt[i - 1] - repayment[i], 0.0)
    return debt


@dataclass(frozen=True)
class FundAccount:
    """The fund carried forward year by year (@eq-fonds), in million francs.

    Attributes
    ----------
    investment_result : numpy.ndarray
        :math:`K(t)`, ``[year]``; NaN in the base year.
    operating_result : numpy.ndarray
        :math:`B(t)`, ``[year]``; NaN in the base year.
    fund : numpy.ndarray
        :math:`F(t)` at the end of the year, ``[year]``.
    """

    investment_result: np.ndarray
    operating_result: np.ndarray
    fund: np.ndarray


def carry_fund_forward(
    fund_start: float,
    iv_debt: np.ndarray,
    pay_as_you_go_result: np.ndarray,
    return_rate: np.ndarray,
    debt_rate: np.ndarray | None = None,
) -> FundAccount:
    r"""Investment result, operating result and fund, year by year (@eq-fonds).

    Formulas in the module docstring; Entscheid D-2.1, Entscheid D-2.3.

    Parameters
    ----------
    fund_start : float
        :math:`F(t_0)`, the capital of the base year, million francs.
    iv_debt : numpy.ndarray
        :math:`D^{\text{IV}}(t)`, the debt of the IV at the end of each year, million francs,
        ``[year]``.
    pay_as_you_go_result : numpy.ndarray
        :math:`U(t)`, million francs, ``[year]``.
    return_rate : numpy.ndarray
        :math:`\rho^{\text{nom}}(t)`, share per year, ``[year]``.
    debt_rate : numpy.ndarray, optional
        :math:`\rho^{\text{nom}}_{-}(t)` on a negative capital, share per year, ``[year]``; by
        default ``return_rate``.

    Returns
    -------
    FundAccount
        Investment result, operating result and fund, million francs.
    """
    n = len(pay_as_you_go_result)
    investment = np.full(n, np.nan)
    fund = np.empty(n)
    fund[0] = fund_start
    for i in range(1, n):
        investment[i] = float(
            investment_result(
                return_rate[i],
                fund[i - 1],
                iv_debt[i - 1],
                pay_as_you_go_result[i],
                None if debt_rate is None else debt_rate[i],
            )
        )
        fund[i] = fund[i - 1] + pay_as_you_go_result[i] + investment[i]
    return FundAccount(investment, pay_as_you_go_result + investment, fund)


REVENUE_ITEMS = (
    "contributions",
    "federal_contribution",
    "vat_revenue",
    "casino_levy",
    "other_revenue",
)
"""Columns of the yearly table that are the revenue without capital income, item by item."""

EXPENDITURE_ITEMS = (
    "ordinary_pensions",
    "thirteenth_pension",
    "helplessness_allowances",
    "other_expenditure",
)
"""Columns of the yearly table that are the expenditure of module C, item by item."""

LEVER_EXPENDITURE_ITEMS = ("birth_capital_payments_ahv", "solidarity_fund_payments_ahv")
"""Columns of the yearly table with payments that the AHV fund makes into a lever of module E; they
are expenditure items too, zero in the base case. A table without them is checked as before."""


def check_accounts(yearly: pd.DataFrame) -> None:
    r"""Accounting check on every run (validation, stage 2), from independent sums.

    The change of the fund must equal the revenue items (modules B and D) minus the expenditure
    items (module C) plus the investment result (@eq-buchhaltung):

    .. math::

        F(t) - F(t-1) = \sum_i E_i(t) - \sum_j A_j(t) + K(t)

    The sums are taken over the item columns of the finished yearly table, not over the totals
    that module D carried forward, so an item missing from a total or counted twice shows up. The
    totals must equal the same sums: revenue without capital income :math:`\sum_i E_i`,
    expenditure :math:`\sum_j A_j`, pay-as-you-go result :math:`E - A` and operating result
    :math:`U + K`.

    Parameters
    ----------
    yearly : pandas.DataFrame
        The finished yearly table of a run, amounts in million francs.

    Raises
    ------
    AssertionError
        If the identity is violated by more than the rounding tolerance (relative to the fund),
        or if a value is not a finite number: NaN and infinity count as a violation.
    """
    revenue = yearly[list(REVENUE_ITEMS)].sum(axis=1, skipna=False).to_numpy()
    items = [*EXPENDITURE_ITEMS, *(item for item in LEVER_EXPENDITURE_ITEMS if item in yearly)]
    expenditure = yearly[items].sum(axis=1, skipna=False).to_numpy()
    fund = yearly["fund"].to_numpy()
    investment = yearly["investment_result"].to_numpy()
    with np.errstate(invalid="ignore"):  # NaN and infinity are handled below
        change = np.diff(fund)
        expected = (revenue - expenditure + investment)[1:]
        scale = np.maximum(1.0, np.abs(fund[1:]))
        holds = np.abs(change - expected) / scale <= ROUNDING_TOLERANCE
    if not np.all(holds):
        year = int(yearly.index[1:][int(np.argmin(holds))])
        raise AssertionError(
            f"Buchhaltung verletzt im Jahr {year}: Veränderung des Fonds ungleich Einnahmen minus "
            "Ausgaben plus Anlageergebnis, oder kein Zahlenwert"
        )
    totals = {
        "revenue_excl_capital_income": revenue,
        "expenditure": expenditure,
        "pay_as_you_go_result": revenue - expenditure,
        "operating_result": revenue - expenditure + investment,
    }
    for column, expected_total in totals.items():
        _check_total(yearly, column, expected_total)


def _check_total(yearly: pd.DataFrame, column: str, expected: np.ndarray) -> None:
    """Check that a total column equals the sum of its items.

    The operating result is checked from the first projection year on: the base year has no
    investment result.

    Raises
    ------
    AssertionError
        If the total differs from the sum by more than the rounding tolerance.
    """
    first = 1 if column == "operating_result" else 0
    total = yearly[column].to_numpy()[first:]
    with np.errstate(invalid="ignore"):
        scale = np.maximum(1.0, np.abs(expected[first:]))
        holds = np.abs(total - expected[first:]) / scale <= ROUNDING_TOLERANCE
    if not np.all(holds):
        year = int(yearly.index[first:][int(np.argmin(holds))])
        raise AssertionError(
            f"Buchhaltung verletzt im Jahr {year}: «{column}» ungleich der Summe seiner Posten"
        )

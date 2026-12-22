r"""Solidarity fund for supplementary benefits: a funded capital per birth that pays EL.

Method report, chapter «Reformmodule», section «Solidaritätsfonds für Ergänzungsleistungen»;
Entscheid D-6.4. One fund for all cohorts. At every birth from the start year the amount
:math:`b_t` flows in; the fund earns its own return (Entscheid D-5.2) and, from the payout year
:math:`T`, pays EL to the AHV (@eq-sol-fonds):

.. math::

    K_t = K_{t-1} (1 + \rho_t) + (F_t - A_t) (1 + \rho_t / 2), \qquad
    A_t = \min\Bigl(\phi \, \mathrm{EL}_t,\;
        \frac{K_{t-1} (1 + \rho_t) + F_t (1 + \rho_t / 2) - Z_t}{1 + \rho_t / 2}\Bigr)
        \;\; (t \ge T)

:math:`\phi` is the largest share of the EL that the fund pays and :math:`Z_t` what has to stay in
the fund. Lasting payout (the default): :math:`Z_t = K_{t-1} P_t / P_{t-1}` with the price index
:math:`P`, so the fund keeps its value at constant prices and pays the real return and the payments
of the year for ever (@eq-sol-dauerhaft). Payout until the fund is empty: :math:`Z_t = 0`.

The fund relieves the Confederation and the cantons, not the AHV. Amounts in million francs.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from ahv_model.numerics import MILLION, ROUNDING_TOLERANCE


@dataclass(frozen=True)
class SolidarityResult:
    """Yearly flows and stock of the solidarity fund in million francs, one value per year.

    Attributes
    ----------
    payments : numpy.ndarray
        Payments into the fund at the births.
    yield_ : numpy.ndarray
        Investment result of the year.
    payouts : numpy.ndarray
        EL paid by the fund.
    fund : numpy.ndarray
        Capital at the end of the year.
    covered : numpy.ndarray
        Share of the EL to the AHV that the fund pays, ``[year]``.
    """

    payments: np.ndarray
    yield_: np.ndarray
    payouts: np.ndarray
    fund: np.ndarray
    covered: np.ndarray


def solidarity_fund(
    *,
    years: np.ndarray,
    births: np.ndarray,
    per_birth: np.ndarray,
    nominal_return: np.ndarray,
    payout_start: int,
    payout_share: float,
    demand: np.ndarray,
    lasting: bool = False,
    price_index: np.ndarray | None = None,
) -> SolidarityResult:
    """Run the solidarity fund year by year (module docstring).

    Parameters
    ----------
    years : numpy.ndarray
        Model years, ``[year]``.
    births : numpy.ndarray
        Live births of both sexes, ``[year]``; the first year may be ``NaN``.
    per_birth : numpy.ndarray
        Francs paid per birth, ``[year]``.
    nominal_return : numpy.ndarray
        Nominal return of the capital, ``[year]``.
    payout_start : int
        First year in which the fund pays EL.
    payout_share : float
        Share of the EL to the AHV that the fund pays at most.
    demand : numpy.ndarray
        EL to the AHV in million francs, ``[year]``.
    lasting : bool, optional
        Whether the fund pays only what leaves its value at constant prices unchanged; by default
        it pays until it is empty.
    price_index : numpy.ndarray, optional
        Price index, ``[year]``, any base; needed for ``lasting``.

    Returns
    -------
    SolidarityResult
        Flows, stock and covered share by year.
    """
    n = len(years)
    if lasting and price_index is None:
        raise ValueError("A lasting payout needs the price index")
    price_growth = np.ones(n)
    if price_index is not None:
        price_growth[1:] = price_index[1:] / price_index[:-1]
    rate = np.nan_to_num(nominal_return)
    payments = np.nan_to_num(births) * per_birth / MILLION
    payouts = np.zeros(n)
    fund = np.zeros(n)
    yield_ = np.zeros(n)
    for t in range(1, n):
        half = 1.0 + rate[t] / 2.0
        available = fund[t - 1] * (1.0 + rate[t]) + payments[t] * half
        wanted = payout_share * demand[t] if years[t] >= payout_start else 0.0
        kept = fund[t - 1] * price_growth[t] if lasting else 0.0
        payouts[t] = min(wanted, max(available - kept, 0.0) / half)
        fund[t] = max(available - payouts[t] * half, 0.0)
        yield_[t] = rate[t] * (fund[t - 1] + (payments[t] - payouts[t]) / 2.0)
    covered = np.divide(payouts, demand, out=np.zeros(n), where=demand > 0)
    return SolidarityResult(payments, yield_, payouts, fund, covered)


def empty_year(years: np.ndarray, payouts: np.ndarray, wanted: np.ndarray) -> int | None:
    """First year in which the fund pays less than wanted because it is empty, or ``None``.

    Parameters
    ----------
    years : numpy.ndarray
        Model years.
    payouts : numpy.ndarray
        EL paid by the fund.
    wanted : numpy.ndarray
        EL that the fund should pay.

    Returns
    -------
    int or None
        The year, or ``None`` if the fund covers every wish within the model years.
    """
    short = np.flatnonzero((wanted > 0) & (payouts < wanted * (1.0 - ROUNDING_TOLERANCE)))
    return int(years[short[0]]) if short.size else None

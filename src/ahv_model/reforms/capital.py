r"""Capital per birth: a funded capital for every child that turns into a lifelong pension.

Method report, chapter «Reformmodule», section «Kapital pro Geburt»; Entscheide D-5.1 to D-5.4.
Everything is computed in francs of the year (nominal). Amounts are in million francs.

**Return.** The capital has a return of its own, without any link to the fund of the AHV (Entscheid
D-5.2). Three assumptions give the real return (:func:`own_real_return`, @eq-kap-rendite): the
expected nominal return :math:`n`, the inflation :math:`i` that belongs to it and the yearly cost
:math:`k` of administration and investment:

.. math::

    r = \frac{1 + n}{1 + i} - 1 - k

The real return :math:`r` is what the model carries forward; the nominal return of a year is
:math:`\rho_t = (1 + r)(1 + \pi_t) - 1` with the inflation :math:`\pi_t` of the model, so the
inflation :math:`i` never competes with the price index of the model.

**Pools.** Every birth cohort :math:`c` and sex :math:`s` is one pool. The pool receives, in the
year of birth, :math:`F_{c,s} = b_c \, G_s(c)` (amount per birth times the births of the model,
@eq-kap-einzahlung).
The capital grows with the return :math:`\rho_t`; flows count for half the year, as in the fund of
the AHV (Entscheid D-2.3):

.. math::

    K_t = K_{t-1} (1 + \rho_t) + (F_t - A_t) (1 + \rho_t / 2)

**Pension.** From the year :math:`T` in which the cohort reaches the payout age, the pool pays
every survivor the same pension :math:`R\,P_t` that rises with the price index :math:`P_t`
(@eq-kap-rente). The payout age is the reference age plus a shift in years, 0 by default
(@eq-kap-beginn). The survivors are :math:`N_t = G_s(c) \prod_{j} (1 - q_s(j, c + j))`: the births
that the model has, reduced by the death probabilities of module A, without migration
(Entscheid D-5.3). The pension :math:`R` is the one that uses up the capital exactly (the capital
stays in the pool of the cohort, so the deceased finance the survivors):

.. math::

    R = \frac{K_{T-1}}{\sum_{t \ge T} N_t P_t w_t}, \qquad
    w_t = \frac{1 + \rho_t / 2}{\prod_{u \le t} (1 + \rho_u)}

The sum :math:`\sum_t N_t P_t w_t / N_T P_T` is the annuity factor (Rentenbarwert, @eq-kap-barwert);
it uses the survival probabilities and returns of the model, extended beyond the last model year
with the values of that year. The pension replaces the pension of the AHV up to its amount
(Entscheid D-5.4): the relief is :math:`\bar N_t \min(R P_t, m_t)`, with :math:`m_t` the mean
old-age pension of the sex (@eq-kap-entlastung). :math:`\bar N_t` counts the pensions that the AHV
would pay like module C: the mean of the pensions at both ends of the year, half a year in the year
:math:`T^{ref}` in which the cohort reaches the reference age (Entscheid C-5.8). A pension of the
pool before that year replaces nothing, because the AHV pays none yet; if the pool pays later, the
AHV pays its full pension until then.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from ahv_model.numerics import MILLION, mean_of_year_ends


@dataclass(frozen=True)
class CapitalResult:
    """Yearly flows and stock of a capital fund, one value per model year, in million francs.

    Attributes
    ----------
    payments : numpy.ndarray
        Payments into the fund at the birth of the children (flow).
    yield_ : numpy.ndarray
        Investment result of the year.
    payouts : numpy.ndarray
        Pensions paid out of the fund.
    fund : numpy.ndarray
        Capital at the end of the year.
    relief : numpy.ndarray
        Pensions of the AHV that the pension of the fund replaces.
    by_cohort : numpy.ndarray
        Capital at the end of the year by year of birth, ``[year of birth, year]``; the sum over
        the years of birth is ``fund``.
    first_pension_year : numpy.ndarray
        Index of the first year with a pension, ``[year of birth, sex]``; -1 without one within the
        model years.
    first_pension : numpy.ndarray
        Pension of a survivor in that year in francs of the year, ``[year of birth, sex]``; 0
        without one.
    first_relief_year : numpy.ndarray
        Index of the first year in which the pension replaces a pension of the AHV, ``[year of
        birth, sex]``: the later one of the first pension and the reference age; -1 without one
        within the model years.
    """

    payments: np.ndarray
    yield_: np.ndarray
    payouts: np.ndarray
    fund: np.ndarray
    relief: np.ndarray
    by_cohort: np.ndarray
    first_pension_year: np.ndarray
    first_pension: np.ndarray
    first_relief_year: np.ndarray


def own_real_return(nominal_return: float, inflation: float, cost_rate: float) -> float:
    r"""Real return of a pot after inflation and cost, :math:`(1 + n) / (1 + i) - 1 - k`.

    @eq-kap-rendite; Entscheid D-5.2. With 5 percent, 1 percent and 0.3 percent: 3.66 percent.

    Parameters
    ----------
    nominal_return : float
        Expected nominal return :math:`n`, share per year.
    inflation : float
        Inflation :math:`i` that belongs to the nominal return, share per year.
    cost_rate : float
        Yearly cost :math:`k` of administration and investment, share of the capital.

    Returns
    -------
    float
        Real return, share per year.
    """
    return (1.0 + nominal_return) / (1.0 + inflation) - 1.0 - cost_rate


def extended(values: np.ndarray, extra: int) -> np.ndarray:
    """Extend an array along its first axis by repeating the last entry ``extra`` times."""
    return np.concatenate([values, np.repeat(values[-1:], extra, axis=0)], axis=0)


def payments_per_birth(
    years: np.ndarray,
    amount: float,
    start_year: int,
    price_index: np.ndarray,
    price_indexed: bool,
) -> np.ndarray:
    r"""Amount paid per birth in each year in francs, :math:`b_t`.

    Zero before the start year. From the start year the amount is ``amount`` francs; later it
    rises with the price index (``price_indexed``) or stays the same.

    Parameters
    ----------
    years : numpy.ndarray
        Model years, ``[year]``.
    amount : float
        Francs per birth in the start year.
    start_year : int
        First year with payments.
    price_index : numpy.ndarray
        Price index, ``[year]``, any base.
    price_indexed : bool
        Whether the amount follows the price index after the start year.

    Returns
    -------
    numpy.ndarray
        Francs per birth, ``[year]``.
    """
    started = years >= start_year
    if not started.any():
        return np.zeros(len(years))
    base = price_index[int(np.argmax(started))]
    factor = price_index / base if price_indexed else np.ones(len(years))
    return np.where(started, amount * factor, 0.0)


def survival_of_cohort(
    death_probability: np.ndarray, first: int, sex: int, n_ages: int
) -> np.ndarray:
    r"""Share of a cohort that lives at the end of each later year.

    :math:`\prod_{j \le a} (1 - q_s(j, c + j))` for age :math:`a = 0, 1, \dots`; the open age
    class uses its own probability every year.

    Parameters
    ----------
    death_probability : numpy.ndarray
        Death probabilities extended beyond the last model year, ``[year, sex, age]``.
    first : int
        Index of the year of birth.
    sex : int
        Index of the sex.
    n_ages : int
        Number of ages.

    Returns
    -------
    numpy.ndarray
        Survival from birth, ``[age]``, one entry per year from the year of birth to the end of
        the extended years.
    """
    length = death_probability.shape[0] - first
    ages = np.arange(length)
    q = death_probability[first + ages, sex, np.minimum(ages, n_ages - 1)]
    return np.cumprod(1.0 - q)


def annuity_factor(
    survivors: np.ndarray,
    price: np.ndarray,
    weight: np.ndarray,
    growth: np.ndarray,
    start: int,
) -> float:
    r"""Annuity factor (Rentenbarwert) of a pension that rises with prices, in years.

    The capital at the end of the year before the start buys a pension of
    :math:`p_T = K_{T-1} / (N_T \cdot \text{factor})` francs per survivor in the start year
    :math:`T`, and :math:`p_T P_t / P_T` in the later years (@eq-kap-barwert):

    .. math::

        \text{factor} = \sum_{t \ge T} \frac{N_t}{N_T} \frac{P_t}{P_T}
            \frac{1 + \rho_t / 2}{\prod_{u = T}^{t} (1 + \rho_u)}

    Parameters
    ----------
    survivors : numpy.ndarray
        Survivors of the pool by year, :math:`N_t`, ``[year]``.
    price : numpy.ndarray
        Price index :math:`P_t`, ``[year]``.
    weight : numpy.ndarray
        :math:`(1 + \rho_t / 2) / \prod_{u \le t} (1 + \rho_u)`, ``[year]``.
    growth : numpy.ndarray
        :math:`\prod_{u \le t} (1 + \rho_u)`, ``[year]``.
    start : int
        Index of the first year with a pension, at least 1.

    Returns
    -------
    float
        The annuity factor in years.
    """
    tail = slice(start, None)
    deflated = np.sum(survivors[tail] * price[tail] * weight[tail])
    return float(deflated * growth[start - 1] / (survivors[start] * price[start]))


def capital_fund(
    *,
    years: np.ndarray,
    births: np.ndarray,
    death_probability: np.ndarray,
    reference_age: np.ndarray,
    nominal_return: np.ndarray,
    price_index: np.ndarray,
    per_birth: np.ndarray,
    mean_pension: np.ndarray,
    payout_shift: float = 0.0,
    from_two_year_ends: bool = False,
) -> CapitalResult:
    r"""Capital pools of all birth cohorts and sexes (module docstring).

    Parameters
    ----------
    years : numpy.ndarray
        Model years, ``[year]``.
    births : numpy.ndarray
        Live births by sex of the child, ``[year, sex]``; the first year may be ``NaN``.
    death_probability : numpy.ndarray
        Death probabilities of module A, ``[year, sex, age]``.
    reference_age : numpy.ndarray
        Reference age of the cohort at each age, ``[year, sex, age]``.
    nominal_return : numpy.ndarray
        Nominal return of the capital, ``[year]``.
    price_index : numpy.ndarray
        Price index, ``[year]``.
    per_birth : numpy.ndarray
        Francs paid per birth, ``[year]`` (:func:`payments_per_birth`).
    mean_pension : numpy.ndarray
        Mean old-age pension in Switzerland in francs per year, ``[year, sex]``; the pension of the
        fund replaces the pension of the AHV up to this amount.
    payout_shift : float
        Years between the reference age and the first pension of the fund (Entscheid D-5.3):
        negative before, positive after the reference age, 0 with it.
    from_two_year_ends : bool
        Whether the pensions that the AHV saves are the mean of the two year ends (Entscheid
        C-5.8) or those at the end of the year.

    Returns
    -------
    CapitalResult
        Flows and stock by year in million francs.
    """
    n_years, n_sexes = len(years), births.shape[1]
    n_ages = death_probability.shape[2]
    extra = n_ages  # nobody lives longer than the number of ages after the first pension
    total = n_years + extra
    rate = extended(np.nan_to_num(nominal_return), extra)
    prices = extended_prices(price_index, extra)
    growth = np.cumprod(1.0 + rate)
    weight = (1.0 + rate / 2.0) / growth
    q_ext = extended(death_probability, extra)
    ref_ext = extended(reference_age, extra)
    in_flow = np.zeros(n_years)
    out_flow = np.zeros(n_years)
    by_cohort = np.zeros((n_years, n_years))
    first_year = np.full((n_years, n_sexes), -1)
    first_pensions = np.zeros((n_years, n_sexes))
    first_relief = np.full((n_years, n_sexes), -1)
    relief = np.zeros(n_years)
    for cohort in range(1, n_years):
        if per_birth[cohort] <= 0:
            continue
        for sex in range(n_sexes):
            deposit = per_birth[cohort] * births[cohort, sex] / MILLION
            if not deposit > 0:
                continue
            in_flow[cohort] += deposit
            value = deposit * weight[cohort]  # deflated capital, V = K / growth
            capital = value * growth[cohort:total]
            start = _year_of_age(ref_ext, cohort, sex, total, payout_shift)
            if start is None or start >= n_years:
                by_cohort[cohort, cohort:] += capital[: n_years - cohort]
                continue
            alive = np.zeros(total)
            alive[cohort:] = births[cohort, sex] * survival_of_cohort(q_ext, cohort, sex, n_ages)
            factor = annuity_factor(alive, prices, weight, growth, start)
            first_pension = value * growth[start - 1] * MILLION / (alive[start] * factor)
            pension = first_pension / prices[start]  # francs per survivor at prices of 1
            paid = np.zeros(total)
            paid[start:] = pension * alive[start:] * prices[start:] / MILLION
            path = (value - np.cumsum(paid * weight)[cohort:]) * growth[cohort:total]
            path[: start - cohort] = capital[: start - cohort]
            by_cohort[cohort, cohort:] += path[: n_years - cohort]
            first_year[cohort, sex] = start
            first_pensions[cohort, sex] = first_pension
            out_flow += paid[:n_years]
            retired = _year_of_age(ref_ext, cohort, sex, total, 0.0)
            if retired is None or retired >= n_years:
                continue  # a pension of the pool alone, before the AHV pays one
            begin = max(start, retired)
            first_relief[cohort, sex] = begin
            replaced = np.minimum(pension * prices[:n_years], mean_pension[:, sex])
            drawing = alive[retired:n_years]  # the pensions the AHV would pay to the cohort
            if from_two_year_ends:
                drawing = mean_of_year_ends(drawing)
            relief[begin:] += (drawing * replaced[retired:])[begin - retired :] / MILLION
    stock = by_cohort.sum(axis=0)
    return CapitalResult(
        payments=in_flow,
        yield_=_yield(in_flow, out_flow, stock, rate[:n_years]),
        payouts=out_flow,
        fund=stock,
        relief=relief,
        by_cohort=by_cohort,
        first_pension_year=first_year,
        first_pension=first_pensions,
        first_relief_year=first_relief,
    )


def extended_prices(price_index: np.ndarray, extra: int) -> np.ndarray:
    """Price index extended with the yearly change of the last model year."""
    last_growth = price_index[-1] / price_index[-2]
    tail = price_index[-1] * last_growth ** np.arange(1, extra + 1)
    return np.concatenate([price_index, tail])


def _year_of_age(
    reference_age: np.ndarray, cohort: int, sex: int, total: int, shift: float
) -> int | None:
    """Index of the first year in which the cohort has reached its reference age plus ``shift``.

    ``None`` if it does not reach that age in the extended years (@eq-kap-beginn).
    """
    ages = np.arange(total - cohort)
    limit = reference_age[cohort + ages, sex, np.minimum(ages, reference_age.shape[2] - 1)]
    reached = np.flatnonzero(ages >= limit + shift)
    return None if reached.size == 0 else cohort + int(reached[0])


def _yield(
    in_flow: np.ndarray, out_flow: np.ndarray, stock: np.ndarray, rate: np.ndarray
) -> np.ndarray:
    """Investment result of the year.

    The return on the stock of the year before plus half the net flow, the same rule as the fund
    of the AHV (Entscheid D-2.3).
    """
    before = np.concatenate([[0.0], stock[:-1]])
    return rate * (before + (in_flow - out_flow) / 2.0)

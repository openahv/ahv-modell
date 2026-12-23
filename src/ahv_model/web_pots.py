"""Numbers of the two pots for the website: «Kapital pro Geburt» and «Solidaritätsfonds».

Both levers of module E are pots of their own next to the fund of the AHV (Entscheide D-5.2 and
D-6.4). The calculator shows a chart and a few key numbers for each pot; :func:`pots` reads them off
one run. Nothing here is a formula of the model: the module selects, adds up years of birth and
divides by births or by the price index.

Every amount comes twice, at current prices (``nominal``) and at prices of 2025 (``real``), in
million francs unless the name says otherwise.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from ahv_model.model import Results
from ahv_model.numerics import MILLION, ROUNDING_TOLERANCE
from ahv_model.parameters import ResolvedParameters
from ahv_model.reforms import AHV, EXPENDITURE_COLUMNS, FEDERAL, LIKE_EL, pot_real_return

COHORTS_PER_LAYER = 10
"""Years of birth in one layer of the chart of the pot «Kapital pro Geburt»."""

POTS = ("birth_capital", "solidarity_fund")
"""The two pots; the name is the prefix of their parameters and columns."""

PAYERS = {FEDERAL: "bund", AHV: "ahv", LIKE_EL: "el"}
"""Value of ``<pot>_financed_by_ahv`` -> name of the payer in the text catalogue."""


def _both(value: float, price: float) -> dict[str, float]:
    """An amount at current prices and at prices of 2025."""
    return {"nominal": float(value), "real": float(value / price)}


def _course(values: np.ndarray, prices: np.ndarray) -> dict[str, list[float]]:
    """A yearly course at current prices and at prices of 2025."""
    return {"nominal": values.tolist(), "real": (values / prices).tolist()}


def empty_year(yearly: pd.DataFrame) -> int | None:
    """First year in which the solidarity fund is used up, or ``None``.

    The year in which the fund pays its last capital: from then on it pays only what the payments of
    the year give. A lasting payout never uses the fund up (Entscheid D-6.4). A fund that pays out
    from its first payment on never holds capital, so there is nothing to use up.
    """
    if "solidarity_fund_payouts" not in yearly:
        return None
    payouts = yearly["solidarity_fund_payouts"]
    has_capital = yearly["solidarity_fund_fund"] > ROUNDING_TOLERANCE * payouts
    if not has_capital.any():
        return None
    empty = yearly.index[(payouts > 0) & ~has_capital]
    return int(empty.min()) if len(empty) else None


def _start(results: Results, parameters: ResolvedParameters, pot: str) -> int | None:
    """Index of the first year with a payment into the pot, or ``None`` if it is off."""
    paid = np.flatnonzero(results.yearly[f"{pot}_payments"].to_numpy() > 0)
    on = parameters.at_start(f"{pot}_amount") > 0 and paid.size > 0
    return int(paid[0]) if on else None


def _payer(
    results: Results, parameters: ResolvedParameters, pot: str, start: int
) -> dict[str, Any]:
    """Who pays the payments, and what each one bears of those of the first year.

    ``payer`` is ``"ahv"``, ``"bund"`` or ``"el"`` (Confederation and cantons as with the EL). If
    the AHV pays, the Confederation bears its share of the expenditure of the AHV (Art. 103 AHVG,
    Entscheid D-5.4) and the fund of the AHV the rest. The three parts add up to the payments of the
    year, in million francs at current prices; ``federal_share`` is the part of the Confederation.
    """
    row = results.yearly.iloc[start]
    from_ahv = row[f"{pot}_payments_ahv"]
    through_ahv = parameters["federal_contribution_rate"][start] * (
        from_ahv - row[f"{pot}_payments_outside_federal_base"]
    )
    federal = row[f"{pot}_payments_federal"] + through_ahv
    return {
        "payer": PAYERS[round(parameters.at_start(f"{pot}_financed_by_ahv"))],
        "borne": {
            "ahv": float(from_ahv - through_ahv),
            "federal": float(federal),
            "cantons": float(row[f"{pot}_payments_cantons"]),
        },
        "federal_share": float(federal / row[f"{pot}_payments"]),
    }


def _common(
    results: Results, parameters: ResolvedParameters, pot: str, start: int, mark: int
) -> dict[str, Any]:
    """What both pots show: births, payments, who bears them, and the stock in the marked year.

    ``years_invested`` is the time from the first payment to the marked year.
    """
    yearly = results.yearly
    years = yearly.index.to_numpy()
    prices = yearly["price_index"].to_numpy()
    payments = yearly[f"{pot}_payments"].to_numpy()
    paid_in = np.cumsum(payments / prices)[mark]
    return {
        "start_year": int(years[start]),
        "births": float(results.demography.population.births[start].sum()),
        "per_birth": parameters.at_start(f"{pot}_amount"),
        "payment": _both(payments[start], prices[start]),
        "mark_year": int(years[mark]),
        "stock": _both(yearly[f"{pot}_fund"].iloc[mark], prices[mark]),
        "paid_in": {"nominal": float(payments[: mark + 1].sum()), "real": float(paid_in)},
        "fund": _course(yearly[f"{pot}_fund"].to_numpy(), prices),
        "years_invested": mark - start,
        **_payer(results, parameters, pot, start),
    }


def layer_bounds(start: int, end: int) -> list[tuple[int, int]]:
    """First and one past the last index of each layer of :data:`COHORTS_PER_LAYER` years of birth.

    A rest of less than half a layer joins the layer before it.
    """
    firsts = list(range(start, end, COHORTS_PER_LAYER))
    if len(firsts) > 1 and end - firsts[-1] < COHORTS_PER_LAYER / 2:
        firsts.pop()
    return list(zip(firsts, [*firsts[1:], end], strict=True))


def birth_capital(results: Results, parameters: ResolvedParameters) -> dict[str, Any] | None:
    """Chart and key numbers of the pot «Kapital pro Geburt», ``None`` if it is off.

    ``payout_year`` is the first year with a pension (``None`` if it lies after the model years);
    the marked year is that year, else the last one. ``per_child`` is the capital per child of the
    first year of birth just before its first pension, ``pension_per_month`` the first pension of a
    survivor. ``payout_age`` is the age of the first year of birth in the payout year (``None``
    without a payout), ``payout_shift`` its distance from the reference age and ``relief_year`` the
    first year in which the pension replaces a pension of the AHV (Entscheid
    D-5.3). ``layers`` split the stock by year of birth, ten years each; they add up to the stock.
    """
    start = _start(results, parameters, "birth_capital")
    pools = results.birth_capital
    if start is None or pools is None:
        return None
    yearly = results.yearly
    years = yearly.index.to_numpy()
    prices = yearly["price_index"].to_numpy()
    births = results.demography.population.births[start]
    begins = pools.first_pension_year[start]
    payout = int(begins.min()) if np.all(begins >= 0) else None
    relieved = pools.first_relief_year[start]
    mark = payout if payout is not None else len(years) - 1
    before = mark - 1 if payout is not None else mark
    layers = [
        {
            "from": int(years[first]),
            "to": int(years[end - 1]),
            **_course(pools.by_cohort[first:end].sum(axis=0), prices),
        }
        for first, end in layer_bounds(start, len(years))
    ]
    per_child = pools.by_cohort[start, before] * MILLION / births.sum()
    pension = None
    if payout is not None:
        months = pools.first_pension[start] / 12.0
        pension = {
            "nominal": float(np.average(months, weights=births)),
            "real": float(np.average(months / prices[begins], weights=births)),
        }
    return {
        **_common(results, parameters, "birth_capital", start, mark),
        "payout_year": None if payout is None else int(years[payout]),
        "payout_age": None if payout is None else payout - start,
        "payout_shift": parameters.at_start("birth_capital_payout_shift"),
        "relief_year": int(years[relieved.min()]) if np.all(relieved >= 0) else None,
        "per_child": _both(per_child, prices[before]),
        "pension_per_month": pension,
        "layers": layers,
    }


def solidarity(results: Results, parameters: ResolvedParameters) -> dict[str, Any] | None:
    """Chart and key numbers of the solidarity fund, ``None`` if it is off.

    ``payout`` is what the fund pays in the marked year (the first year with a payout, else the last
    model year), ``from_payments`` the payments of the same year and ``from_return`` the rest,
    ``covered`` its share of the EL to the AHV, and ``federal`` and ``cantons`` who is relieved.
    """
    start = _start(results, parameters, "solidarity_fund")
    if start is None:
        return None
    yearly = results.yearly
    prices = yearly["price_index"].to_numpy()
    paying = np.flatnonzero(yearly["solidarity_fund_payouts"].to_numpy() > 0)
    payout = int(paying[0]) if paying.size else None
    mark = payout if payout is not None else len(yearly) - 1
    row = yearly.iloc[mark]
    price = prices[mark]
    return {
        **_common(results, parameters, "solidarity_fund", start, mark),
        "payout_year": None if payout is None else int(yearly.index[payout]),
        "lasting": bool(parameters.at_start("solidarity_fund_lasting_payout") > 1 / 2),
        "empty_year": empty_year(yearly),
        "payout": _both(row["solidarity_fund_payouts"], price),
        "from_payments": _both(row["solidarity_fund_payments"], price),
        "from_return": _both(
            row["solidarity_fund_payouts"] - row["solidarity_fund_payments"], price
        ),
        "covered": float(row["solidarity_fund_covered"]),
        "el": _both(row["el_ahv_total"], price),
        "federal": _both(row["solidarity_fund_relief_federal"], price),
        "cantons": _both(row["solidarity_fund_relief_cantons"], price),
        "layers": [],
    }


def pots(results: Results, parameters: ResolvedParameters) -> dict[str, Any]:
    """The numbers of both pots of one run for the calculator.

    Parameters
    ----------
    results : Results
        The results of :func:`ahv_model.model.run`.
    parameters : ResolvedParameters
        The parameters of the run.

    Returns
    -------
    dict[str, Any]
        ``real_return`` (pot -> share per year, also for a pot that is off), ``birth_capital`` and
        ``solidarity_fund`` (``None`` for a pot that is off) and ``ahv_payments``, what the AHV
        pays into both pots per year as part of its expenditure (``None`` if it pays nothing).
    """
    yearly = results.yearly
    paid = yearly[list(EXPENDITURE_COLUMNS)].to_numpy().sum(axis=1)
    return {
        "real_return": {pot: pot_real_return(parameters, pot) for pot in POTS},
        "birth_capital": birth_capital(results, parameters),
        "solidarity_fund": solidarity(results, parameters),
        "ahv_payments": _course(paid, yearly["price_index"].to_numpy()) if paid.any() else None,
    }

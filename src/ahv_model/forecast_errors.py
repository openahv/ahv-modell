r"""Errors of earlier forecasts, from which the two rests are estimated (decision L-4.3).

The rests of the stochastic projection (decision L-4.2) hold what the earlier forecasts of the
expenditure and of the contributions missed beyond the quantities the simulation varies on its
own. So the errors here are those that stay once the wages, the prices and the pension amounts
that occurred replace the assumed ones:

.. math::

    e^{*}_{t_0}(t) = \frac{\hat X^{*}_{t_0}(t) - X(t)}{X(t)}, \qquad h = t - t_0

with the actual value :math:`X` (expenditure or contributions) at current prices. There are two
kinds of forecasts:

* **the model** from the start years of test b (2015 to 2023, decision V-3.1) with the knowledge
  of then and the law of today: the same run with the inflation, the real wage growth and the
  minimum pensions of the back-calculation (:func:`model_errors`);
* **the BSV** from the start years 2004 to 2014, for which the model has no inputs of the time
  (decision V-1.5): the versions of its financial perspectives before 2016 (:func:`bsv_errors`).
  The expenditure at current prices moves in proportion to the pension amounts, the contributions
  in proportion to the wages:

  .. math::

      \hat A^{*}_{t_0}(t) = \hat A_{t_0}(t)\,\frac{m_{\min}(t)}{\hat m_{t_0}(t)}, \qquad
      \hat C^{*}_{t_0}(t) = \hat C_{t_0}(t)\,\prod_{y=t_0+1}^{t}\frac{1+w_y}{1+\hat w_y}

  with the actual minimum pension :math:`m_{\min}` and wage growth :math:`w` and those the version
  assumed. The BSV does not publish the assumed minimum pension; it follows from the assumptions
  of the version on wages and prices by the rule of the law (:func:`assumed_minimum_pension`).

The versions of the BSV end where a later law changes the quantity (:data:`BSV_LAST_YEAR`), so
that their errors, like those of the model, hold no change of the law.
"""

from __future__ import annotations

from functools import cache

import numpy as np
import pandas as pd

from ahv_model import paths
from ahv_model.back_calculation import accounts
from ahv_model.hindcast import Group, Plan, PlanRun, hindcast_inputs, load_plan
from ahv_model.model import run
from ahv_model.parameters import ResolvedParameters
from ahv_model.reference import load_reference

QUANTITIES = ("expenditure", "contributions")
"""The two sides of the operating account with a rest of their own (decision L-4.2)."""

EARLIER_VERSIONS_FILE = paths.REFERENCE_DIR / "bsv_finanzperspektiven_fruehere.csv"
"""The versions of the BSV before 2016 (``scripts/reference_bsv_fruehere_fassungen.py``)."""
MEASURED_FILE = paths.REFERENCE_DIR / "stochastik_messreihen.csv"
"""Actual wages, prices, expenditure and contributions (``scripts/reference_stochastik.py``)."""
MINIMUM_PENSION_FILE = paths.REFERENCE_DIR / "ahv_minimalrente_2001_2026.csv"

BSV_STARTS = (2004, 2007, 2009, 2011, 2013)
"""Start years taken from the BSV: every second year, like test b. For 2005 there is no version with
yearly values; 2004 takes its place."""
BSV_STARTS_BETWEEN = (2008, 2010, 2012, 2014)
"""Start years of the versions in between. They share nearly everything with their neighbours and
only serve as a cross-check."""
BSV_LAST_YEAR = {"expenditure": 2023, "contributions": 2019}
"""Last target year of the versions of the BSV before 2016: from 2024 on the reform AHV 21 changes
the expenditure, from 2020 on the STAF the contribution rate; none of the versions knew them."""
ADJUSTMENT_INTERVAL = 2
"""The versions assume an adjustment of the pensions every second year, in the odd years."""


@cache
def _actual() -> pd.DataFrame:
    """Actual wage growth, inflation (shares), money (million francs), minimum pension per year.

    The contributions of the versions of the BSV include the recourse, which the accounts of the
    BFS show under the other revenue.
    """
    table = pd.read_csv(MEASURED_FILE).pivot(index="year", columns="quantity", values="value")
    pensions = load_reference(MINIMUM_PENSION_FILE).set_index("year")["value"].astype(float)
    return pd.DataFrame(
        {
            "wages": table["nominal_wage_growth"] / 100.0,
            "prices": table["inflation"] / 100.0,
            "expenditure": table["expenditure"],
            "contributions": table["contributions"] + table["other_revenue"].fillna(0.0),
            "minimum_pension": pensions,
        }
    )


@cache
def _versions() -> pd.DataFrame:
    return load_reference(EARLIER_VERSIONS_FILE).astype({"year": int, "value": float})


def assumed_growth(start_year: int, last_year: int) -> pd.DataFrame:
    """Wages and prices a version knew or assumed: actual up to the start year, then its own.

    Returns
    -------
    pandas.DataFrame
        ``wages`` and ``prices`` (growth against the year before, shares), one row per year from
        the year before the start year to ``last_year``. The value of a version for a year holds
        until its next one.
    """
    version = _versions()
    version = version[version["vintage"].astype(str) == str(start_year + 1)]
    growth = _actual()[["wages", "prices"]].copy()
    for column, quantity in (("wages", "wage_index_growth"), ("prices", "inflation")):
        assumed = version[version["quantity"] == quantity].set_index("year")["value"] / 100.0
        for year in range(start_year + 1, last_year + 1):
            growth.loc[year, column] = float(assumed[assumed.index <= year].iloc[-1])
    return growth.loc[start_year - 1 : last_year]


def assumed_minimum_pension(start_year: int, growth: pd.DataFrame) -> pd.Series:
    r"""The minimum pension a forecast assumed, in francs per month.

    The ordinances for the year after the start year and before are known. Later the pension
    follows, in every odd year :math:`T`, the mean of the wage and the price index since the year
    :math:`T^{*}` of the last known ordinance (Art. 33ter AHVG):

    .. math::

        \hat m(T) = m_{\min}(T^{*})\,\tfrac12\Bigl(
            \prod_{y=T^{*}}^{T-1}(1+w_y) + \prod_{y=T^{*}}^{T-1}(1+\pi_y)\Bigr)

    Parameters
    ----------
    start_year : int
        The last actual year of the forecast.
    growth : pandas.DataFrame
        ``wages`` and ``prices`` per year (:func:`assumed_growth`).
    """
    known = start_year + 1 if (start_year + 1) % ADJUSTMENT_INTERVAL else start_year
    actual = _actual()["minimum_pension"]
    path = {year: float(actual[year]) for year in range(start_year, known + 1)}
    wage_growth, inflation = (growth[name].astype(float).to_dict() for name in ("wages", "prices"))
    wages = prices = 1.0
    for year in range(known + 1, int(growth.index[-1]) + 1):
        wages *= 1.0 + wage_growth[year - 1]
        prices *= 1.0 + inflation[year - 1]
        adjusts = (year - known) % ADJUSTMENT_INTERVAL == 0
        path[year] = float(actual[known]) * (wages + prices) / 2.0 if adjusts else path[year - 1]
    return pd.Series(path)


def bsv_errors(start_year: int) -> pd.DataFrame:
    """The errors of a version of the BSV before 2016 (module docstring).

    Returns
    -------
    pandas.DataFrame
        One row per quantity and year after the start year: ``quantity``, ``source`` (``bsv``),
        ``start_year``, ``year``, ``horizon``, ``error`` (with the actual wages, prices and
        pension amounts) and ``error_as_published`` (with those the version assumed), shares of
        the actual value.
    """
    version = _versions()
    version = version[
        (version["vintage"].astype(str) == str(start_year + 1)) & (version["scenario"] == "base")
    ]
    actual = _actual()
    frames = []
    for quantity in QUANTITIES:
        real = version[version["quantity"] == quantity].set_index("year")["value"].sort_index()
        real = real[real.index <= BSV_LAST_YEAR[quantity]]
        growth = assumed_growth(start_year, int(real.index[-1]))
        prices = growth["prices"].reindex(real.index).to_numpy().copy()
        prices[0] = 0.0  # the version stands at the prices of its first forecast year
        nominal = real * np.cumprod(1.0 + prices)
        if quantity == "expenditure":
            assumed = assumed_minimum_pension(start_year, growth)
            factor = (actual["minimum_pension"] / assumed).reindex(real.index)
        else:
            wages = (1.0 + actual["wages"]) / (1.0 + growth["wages"])
            factor = wages.reindex(real.index).cumprod()
        frames.append(
            _table(quantity, "bsv", start_year, nominal * factor, nominal, actual[quantity])
        )
    return pd.concat(frames, ignore_index=True)


def _table(
    quantity: str,
    source: str,
    start_year: int,
    corrected: pd.Series,
    published: pd.Series,
    actual: pd.Series,
) -> pd.DataFrame:
    """The errors of one forecast of one quantity, in the columns of :func:`bsv_errors`."""
    observed = actual.reindex(corrected.index)
    return pd.DataFrame(
        {
            "quantity": quantity,
            "source": source,
            "start_year": start_year,
            "year": corrected.index,
            "horizon": corrected.index - start_year,
            "error": (corrected / observed - 1.0).to_numpy(),
            "error_as_published": (published / observed - 1.0).to_numpy(),
        }
    )


def _inputs(plan_run: PlanRun, plan: Plan, corrected: bool) -> ResolvedParameters:
    """The run of test b under the law of today, with or without the actual economy."""
    last_year = plan.last_actual_year
    if not corrected:
        return hindcast_inputs(plan_run, plan, "later", last_year=last_year)
    groups: frozenset[Group] = frozenset({"inflation", "minimum_pension"})
    with_wages: frozenset[Group] = frozenset({"inflation", "minimum_pension", "wages"})
    of_then = hindcast_inputs(plan_run, plan, "later", groups, last_year)
    actual = hindcast_inputs(plan_run, plan, "later", with_wages, last_year)
    # The structural factors belong to the group «wages» too; the simulation holds them fixed,
    # so they keep the value of the time and their error stays in the rest.
    of_then.values["real_wage_growth"] = actual.values["real_wage_growth"]
    return of_then


def model_errors() -> pd.DataFrame:
    """The errors of the model from the start years of test b, like :func:`bsv_errors`."""
    plan = load_plan()
    frames = []
    for plan_run in plan.runs:
        later = slice(plan_run.start_year + 1, plan.last_actual_year)
        corrected, published = (
            run(_inputs(plan_run, plan, corrected), "actual").yearly.loc[later]
            for corrected in (True, False)
        )
        frames += [
            _table(
                quantity,
                "model",
                plan_run.start_year,
                corrected[quantity],
                published[quantity],
                accounts()[quantity],
            )
            for quantity in QUANTITIES
        ]
    return pd.concat(frames, ignore_index=True)


def forecast_errors_table() -> pd.DataFrame:
    """The errors of all start years, for ``validation/prognosen/stochastik_rest.csv``.

    ``used`` is false for the versions of the BSV in between (:data:`BSV_STARTS_BETWEEN`), which
    only serve as a cross-check.
    """
    starts = sorted((*BSV_STARTS, *BSV_STARTS_BETWEEN))
    table = pd.concat([*(bsv_errors(start) for start in starts), model_errors()])
    table["used"] = ~((table["source"] == "bsv") & table["start_year"].isin(BSV_STARTS_BETWEEN))
    columns = ["quantity", "source", "start_year", "year"]
    return table.sort_values(columns).reset_index(drop=True)

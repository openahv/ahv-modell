r"""Stochastic projection: a Monte Carlo simulation around the path of a scenario (L-4.1 to L-4.6).

BFS and BSV publish scenarios, not probabilities. This module adds a fan with probabilities that
hold **only under the assumptions of the model**: the processes below, their parameters estimated
from measured series, and the law of today. Reforms, crises outside the measured past and breaks
in the structure are not in it (decision L-4.1).

**Processes** (decision L-4.2, chapter «Unsicherheit», section «Stochastische Projektion»). Every
random quantity is a deviation :math:`x_k(t)` from the path of the scenario, zero in the base year
:math:`t_0`:

* an AR(1) process with a mean term :math:`m_k` drawn once per run,

  .. math::

      x_k(t) = m_k + \varphi_k\,\bigl(x_k(t-1) - m_k\bigr) + \sigma_k\,\varepsilon_k(t),

  for the total fertility rate (in children per woman), the logarithm of immigrations and of
  emigrations, the real wage growth, the inflation and the real return of the fund (shares);
* a random walk with a drift term :math:`m_k` drawn once per run for the life expectancy at birth
  of men and women (in years),

  .. math::

      x_k(t) = x_k(t-1) + m_k + \sigma_k\,\varepsilon_k(t), \qquad t < F,

  held at :math:`x_k(F-1)` from the first year :math:`F` with constant rates of decline of the
  mortality on (decision A-3.6), so that the guard of decision A-3.8 holds;
* two rests for what the earlier forecasts missed beyond these quantities, one on the pensions
  and one on the contributions: a slope drawn once per run (a random walk without shocks), held
  once there is no evidence of growing errors (decisions L-4.2 and L-4.3). The two slopes are
  drawn together, with the correlation :math:`r` of the past errors of both sides:
  :math:`m_2 = s_2\,(r\,z_1 + \sqrt{1 - r^2}\,z_2)` for :math:`m_1 = s_1 z_1`.

:math:`\varepsilon(t)` is standard normal with the correlation matrix :math:`R`, independent
between years; :math:`m_k \sim N(0, s_k^2)` with :math:`s_k` the standard error of the mean
(AR(1): :math:`\sigma_k / ((1-\varphi_k)\sqrt n)`; random walk: :math:`\sigma_k/\sqrt n`), as the
simulation-specific mean term of the Social Security Trustees. Without random variation every
deviation is zero and the run is the scenario itself.

**Estimation** (decision L-4.3) from ``validation/reference/stochastik_messreihen.csv``: OLS on
the measured series of :data:`PERIODS`, :math:`\varphi` limited to :data:`PHI_LIMITS`; the random
walk's :math:`\sigma` from differences over :data:`RANDOM_WALK_STEP` years, which leaves out the
part of a shock that reverses within a few years; a correlation of the shocks only for the pairs
of :data:`CORRELATED_PAIRS` and only if it differs from zero at the 5 percent level. The size of
the rests and their correlation are both measured around zero (:func:`rest_correlation`).

Nothing here changes a value of the base case or of another run: the module builds changed copies
of the resolved parameters and calls :func:`ahv_model.model.run` on them.
"""

from __future__ import annotations

import math
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field, replace
from typing import Any, Literal, Protocol

import numpy as np
import pandas as pd

from ahv_model import paths
from ahv_model.demography.mortality import shift_weight
from ahv_model.finance import indicators
from ahv_model.finance.fund import interest_bearing_capital
from ahv_model.model import load_inputs, run
from ahv_model.parameters import ResolvedParameters

SERIES_FILE = paths.REFERENCE_DIR / "stochastik_messreihen.csv"
"""The measured series, written by ``scripts/reference_stochastik.py``."""

IV_DEBT_FILE = paths.REFERENCE_DIR / "iv_schuld_1993_2025.csv"
"""Debt of the IV to the AHV and the interest on it (``scripts/reference_bsv_iv_schuld.py``)."""

RESULT_FILE = paths.REPO_ROOT / "validation" / "prognosen" / "stochastik.json"
"""The result of the large run for the scenarios of the website (``scripts/stochastik.py``)."""

CHECKSUM_FILE = RESULT_FILE.with_name(RESULT_FILE.name + ".sha256")
"""SHA-256 of :data:`RESULT_FILE`, written with it."""

ERRORS_FILE = paths.REPO_ROOT / "validation" / "prognosen" / "stochastik_fehler.csv"
"""The model's own past errors under today's law, against which the fan is checked (decision
L-4.5, ``scripts/stochastik.py``)."""

REST_FILE = paths.REPO_ROOT / "validation" / "prognosen" / "stochastik_rest.csv"
"""The errors of earlier forecasts of the expenditure and the contributions with the actual wages,
prices and pension amounts, from which the rests are estimated (decision L-4.3,
:mod:`ahv_model.forecast_errors`)."""

RESIDUALS: dict[str, str] = {
    "pension_level_residual": "expenditure",
    "contribution_level_residual": "contributions",
}
"""The two rests (decision L-4.2) and the quantity whose past errors each is estimated from."""

RESIDUAL_FIRST_HOLD = 8
"""Years a rest grows at least; longer only if the errors keep growing (:func:`growth_horizon`)."""

SEED = 20261218
"""The fixed start value of the random numbers (decision L-4.4)."""

RUNS = 1000
"""Number of runs of the stored result (decision L-4.4)."""

BROWSER_RUNS = 200
"""Number of runs for an own setting on the website (decision L-4.6)."""

PERCENTILES = (5, 10, 25, 50, 75, 90, 95)
"""The percentiles of the fan (decision L-4.4)."""

THRESHOLDS = (0.0, 50.0)
"""Fund in percent of the expenditure: probability of a fund below these values per year."""

Kind = Literal["ar1", "random_walk"]

PROCESSES: dict[str, tuple[Kind, str]] = {
    "total_fertility_rate": ("ar1", "level"),
    "life_expectancy_at_birth_men": ("random_walk", "level"),
    "life_expectancy_at_birth_women": ("random_walk", "level"),
    "immigration": ("ar1", "log_trend"),
    "emigration": ("ar1", "log_trend"),
    "real_wage_growth": ("ar1", "level"),
    "inflation": ("ar1", "level"),
    "fund_real_return": ("ar1", "level"),
    "pension_level_residual": ("random_walk", "residual"),
    "contribution_level_residual": ("random_walk", "residual"),
}
"""The random quantities (decision L-4.2): kind of process and form of the deviation. ``level``
is the deviation in the unit of the quantity (shares for growth, inflation and return), around
the mean of the period; ``log_trend`` the deviation of the logarithm from its linear trend;
``residual`` the logarithm of a factor on the pensions or on the contributions, estimated from the
errors of earlier forecasts."""

PERIODS: dict[str, tuple[int, int]] = {
    "total_fertility_rate": (1980, 2025),
    "life_expectancy_at_birth_men": (1970, 2022),
    "life_expectancy_at_birth_women": (1970, 2022),
    "immigration": (1981, 2025),
    "emigration": (1981, 2025),
    "real_wage_growth": (1994, 2025),
    "inflation": (1994, 2025),
    "fund_real_return": (1994, 2025),
    "pension_level_residual": (2004, 2025),
    "contribution_level_residual": (2004, 2025),
}
"""The measured years from which each process is estimated (decision L-4.3)."""

PHI_LIMITS = (0.0, 0.99)
"""Bounds of the persistence: no swing from year to year, no explosion (decision L-4.3)."""

RANDOM_WALK_STEP = 5
"""Years over which the random walk of the life expectancy measures its shocks (decision L-4.3)."""

CORRELATED_PAIRS: tuple[tuple[str, str], ...] = (
    ("life_expectancy_at_birth_men", "life_expectancy_at_birth_women"),
    ("immigration", "emigration"),
    ("immigration", "real_wage_growth"),
    ("real_wage_growth", "inflation"),
    ("inflation", "fund_real_return"),
    ("real_wage_growth", "fund_real_return"),
)
"""Pairs with a known mechanism that may be correlated (decision L-4.3); all others are not."""

CRITICAL_Z = 1.959963984540054
"""Two-sided 5 percent point of the standard normal distribution."""

ECONOMIC = ("real_wage_growth", "inflation", "fund_real_return")
"""The processes the test against the past can vary: its population is fixed (decision L-4.5)."""

FAN_COLUMNS = (
    "fund_ratio",
    "pay_as_you_go_share",
    "pay_as_you_go_result_2025_prices",
    "expenditure_2025_prices",
)
"""Quantities of the fan: fund and pay-as-you-go result in percent of the expenditure, and the
pay-as-you-go result and the expenditure in million francs at prices of the base year."""

USED_UP_COLUMN = indicators.USED_UP_COLUMN
"""The quantity that is below zero once the money of the fund is used up (decision D-2.1)."""

RUN_COLUMNS = (*FAN_COLUMNS, "fund", "fund_excl_iv_debt", indicators.INVESTED_COLUMN, "expenditure")
"""The columns of the yearly table a simulation keeps of every run, here and in the browser."""


# --------------------------------------------------------------------------------------
# Estimation
# --------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Process:
    r"""One random quantity with its estimated parameters (decision L-4.3).

    Attributes
    ----------
    name : str
        The parameter of the model it deviates from.
    kind : {"ar1", "random_walk"}
        The process.
    phi : float
        Persistence :math:`\varphi` (1 for the random walk).
    phi_se : float
        Standard error of the OLS estimate of :math:`\varphi` before the bounds (0 for the walk).
    sigma : float
        Standard deviation :math:`\\sigma` of the yearly shock, in the unit of the deviation.
    mean_sd : float
        Standard deviation :math:`s` of the mean term (of the drift for the walk).
    observations : int
        Number of yearly steps the estimate uses.
    first_year, last_year : int
        The measured period.
    hold_after : int or None
        Number of years after the base year after which the deviation stays (the rest).
    """

    name: str
    kind: Kind
    phi: float
    phi_se: float
    sigma: float
    mean_sd: float
    observations: int
    first_year: int
    last_year: int
    hold_after: int | None = None


@dataclass(frozen=True)
class StochasticModel:
    """The estimated processes and the correlation of their shocks.

    Attributes
    ----------
    processes : tuple of Process
        In the order of :data:`PROCESSES`.
    correlation : numpy.ndarray
        :math:`R`, ``[process, process]``. For the two rests, which have no yearly shocks, it is
        the correlation of their slopes (:func:`rest_correlation`).
    pair_estimates : dict
        For every pair of :data:`CORRELATED_PAIRS`: ``(r, years, kept)``, the estimated
        correlation of the shocks, the number of common years and whether it is significant.
    """

    processes: tuple[Process, ...]
    correlation: np.ndarray
    pair_estimates: dict[tuple[str, str], tuple[float, int, bool]]

    @property
    def names(self) -> list[str]:
        """The names of the processes, in order."""
        return [process.name for process in self.processes]


def measured_series(files: tuple = (SERIES_FILE, IV_DEBT_FILE)) -> dict[str, pd.Series]:
    """The measured series by quantity, indexed by year."""
    table = pd.concat([pd.read_csv(path) for path in files], ignore_index=True)
    return {
        str(quantity): group.set_index("year")["value"].sort_index().astype(float)
        for quantity, group in table.groupby("quantity")
    }


def fund_real_returns(
    series: Mapping[str, pd.Series], tied_up_share: float | None = None
) -> pd.Series:
    r"""Real return of the money the AHV fund has invested, per year, share (decision L-4.3).

    .. math::

        r(t) = \frac{1 + \bigl(E(t) - Z(t)\bigr) / X(t)}{1 + \pi(t)} - 1, \qquad
        X(t) = K(t-1) - D^{\text{IV}}(t-1) - q\,C(t-1) + \tfrac12 U(t)

    with the investment result :math:`E`, the fixed interest :math:`Z` the IV pays on its debt
    :math:`D^{\text{IV}}`, the capital :math:`K` at the end of the year, the contributions
    :math:`C` and the pay-as-you-go result :math:`U` (million francs at current prices) and the
    change of the consumer prices :math:`\pi`. The base :math:`X` is the one of the model
    (:func:`ahv_model.finance.fund.interest_bearing_capital`, decisions D-2.3 and D-2.6): neither
    the loan to the IV nor the money the insurance ties up swings with the markets. Only years with
    a measured change of prices.

    Parameters
    ----------
    series : mapping of str to pandas.Series
        From :func:`measured_series`.
    tied_up_share : float, optional
        :math:`q`, money tied up as a share of the contributions; by default the parameter
        ``fund_tied_up_contribution_share`` of the base case, measured at the end of 2025.
    """
    if tied_up_share is None:
        tied_up_share = float(load_inputs("base").at_start("fund_tied_up_contribution_share"))
    inflation = series["inflation"] / 100.0
    years = [int(year) for year in inflation.index if year - 1 in series["iv_debt"].index]
    before = [year - 1 for year in years]
    invested = interest_bearing_capital(
        series["capital"].loc[before].to_numpy(),
        series["iv_debt"].loc[before].to_numpy(),
        series["pay_as_you_go_result"].loc[years].to_numpy(),
        tied_up_share * series["contributions"].loc[before].to_numpy(),
    )
    earned = series["investment_result"].loc[years] - series["iv_debt_interest"].loc[years]
    real = (1.0 + earned.to_numpy() / invested) / (1.0 + inflation.loc[years].to_numpy()) - 1.0
    return pd.Series(real, index=years)


def deviations_of_the_past(
    series: Mapping[str, pd.Series], periods: Mapping[str, tuple[int, int]] = PERIODS
) -> dict[str, pd.Series]:
    """The measured deviations from which each process is estimated (:data:`PERIODS`).

    ``level``: the series minus its mean over the period (for the random walk the series itself);
    ``log_trend``: the logarithm minus its linear trend over the period. Growth rates, inflation
    and returns as shares.
    """
    measured = dict(series)
    measured["real_wage_growth"] = series["real_wage_growth"] / 100.0
    measured["inflation"] = series["inflation"] / 100.0
    measured["fund_real_return"] = fund_real_returns(series)
    result = {}
    for name, (kind, form) in PROCESSES.items():
        if form == "residual":
            continue
        first, last = periods[name]
        values = measured[name].loc[first:last]
        if list(values.index) != list(range(first, last + 1)):
            raise ValueError(f"Messreihe {name}: nicht jedes Jahr {first}–{last}")
        if form == "log_trend":
            logs = np.log(values.to_numpy())
            years = values.index.to_numpy(dtype=float)
            slope, intercept = np.polyfit(years, logs, 1)
            values = pd.Series(logs - (intercept + slope * years), index=values.index)
        elif kind == "ar1":
            values = values - values.mean()
        result[name] = values
    return result


def fit_ar1(values: pd.Series) -> tuple[float, float, float, pd.Series]:
    r"""OLS estimate of an AR(1) process with intercept, :math:`\varphi` within :data:`PHI_LIMITS`.

    Returns
    -------
    tuple
        :math:`\varphi` (bounded), its standard error before the bounds, :math:`\sigma` (with
        :math:`n - 2` degrees of freedom) and the shocks by year.
    """
    x = values.to_numpy()
    before, now = x[:-1], x[1:]
    design = np.column_stack([np.ones_like(before), before])
    (intercept, phi), *_ = np.linalg.lstsq(design, now, rcond=None)
    shocks = now - design @ np.array([intercept, phi])
    n = len(now)
    variance = float(shocks @ shocks) / (n - 2)
    phi_se = math.sqrt(variance * np.linalg.inv(design.T @ design)[1, 1])
    bounded = float(np.clip(phi, *PHI_LIMITS))
    if bounded != phi:
        shocks = now - bounded * before
        shocks = shocks - shocks.mean()
        variance = float(shocks @ shocks) / (n - 1)
    return bounded, phi_se, math.sqrt(variance), pd.Series(shocks, index=values.index[1:])


def fit_random_walk(values: pd.Series) -> tuple[float, pd.Series]:
    r"""Shock size of a random walk with drift, from differences over :data:`RANDOM_WALK_STEP`.

    .. math::

        \sigma^2 = \frac{1}{h}\,\overline{\bigl(x(t+h) - x(t) - h\,\bar d\bigr)^2}

    with :math:`\bar d` the mean yearly change. Shocks that reverse within a few years (an
    epidemic year) drop out of :math:`h`-year differences; a random walk keeps the rest.

    Returns
    -------
    tuple
        :math:`\sigma` and the yearly shocks (change minus mean change) by year.
    """
    x = values.to_numpy()
    changes = np.diff(x)
    drift = changes.mean()
    step = RANDOM_WALK_STEP
    long = x[step:] - x[:-step] - step * drift
    sigma = math.sqrt(float((long**2).mean()) / step)
    return sigma, pd.Series(changes - drift, index=values.index[1:])


def correlation_matrix(
    names: list[str], shocks: Mapping[str, pd.Series]
) -> tuple[np.ndarray, dict[tuple[str, str], tuple[float, int, bool]]]:
    r""":math:`R` from the shocks: the pairs of :data:`CORRELATED_PAIRS` if significant at 5 %.

    The test uses Fisher's :math:`z = \operatorname{artanh}(r)\sqrt{n - 3}` over the common
    years of both shocks.
    """
    matrix = np.eye(len(names))
    estimates = {}
    for first, second in CORRELATED_PAIRS:
        common = shocks[first].index.intersection(shocks[second].index)
        r = float(np.corrcoef(shocks[first].loc[common], shocks[second].loc[common])[0, 1])
        kept = abs(math.atanh(r)) * math.sqrt(len(common) - 3) > CRITICAL_Z
        estimates[(first, second)] = (r, len(common), kept)
        if kept:
            i, j = names.index(first), names.index(second)
            matrix[i, j] = matrix[j, i] = r
    np.linalg.cholesky(matrix)  # raises if R is not positive definite
    return matrix, estimates


def past_errors(path=ERRORS_FILE) -> pd.DataFrame:
    """The model's past errors under today's law (:data:`ERRORS_FILE`)."""
    return pd.read_csv(path)


def rest_errors(path=REST_FILE) -> pd.DataFrame:
    """The errors of earlier forecasts behind the rests (:data:`REST_FILE`)."""
    return pd.read_csv(path)


def residual_pairs(table: pd.DataFrame, quantity: str) -> pd.DataFrame:
    """The pairs of start year and horizon a rest is estimated from (decision L-4.3).

    Only the start years in use and the horizons with at least two of them (decision V-5.1).
    """
    from ahv_model.bandwidth import MIN_START_YEARS

    pairs = table[(table["quantity"] == quantity) & table["used"]]
    starts = pairs.groupby("horizon")["start_year"].nunique()
    kept = starts[starts >= MIN_START_YEARS].index
    return pairs[pairs["horizon"].isin(kept)][["source", "start_year", "horizon", "error"]]


def fit_residual(pairs: pd.DataFrame, last_horizon: int) -> tuple[float, int]:
    r"""Spread of the slope of a rest from the errors of earlier forecasts.

    The errors grow about in proportion to the horizon: with a slope :math:`\delta` per start
    year, :math:`E(e^2) = s^2 h^2`, and least squares over all pairs up to the last horizon
    :math:`H` give

    .. math::

        s^2 = \frac{\sum_{h \le H} e^2}{\sum_{h \le H} h^2}.

    The errors come from forecasts with the actual wages, prices and pension amounts, so what the
    simulation varies on its own does not count twice (:mod:`ahv_model.forecast_errors`).

    Returns
    -------
    tuple
        :math:`s` (share per year) and the number of pairs.
    """
    chosen = pairs[pairs["horizon"] <= last_horizon]
    return math.sqrt(
        float((chosen["error"] ** 2).sum()) / float((chosen["horizon"] ** 2).sum())
    ), len(chosen)


def rest_correlation(table: pd.DataFrame, last_horizon: int = RESIDUAL_FIRST_HOLD) -> float:
    r"""Correlation of the two rests, measured around zero like their size (decision L-4.3).

    .. math::

        r = \frac{\sum e_a\,e_c}{\sqrt{\sum e_a^2\,\sum e_c^2}}

    over the pairs of start year and horizon with an error of the expenditure :math:`e_a` and of
    the contributions :math:`e_c`, up to :data:`RESIDUAL_FIRST_HOLD` years. The size of each rest
    holds the common lean of the earlier forecasts (:func:`fit_residual` has no mean), so the
    correlation has to hold it as well: a correlation around the mean would belong to a smaller
    size.
    """
    keys = ["source", "start_year", "horizon"]
    first, second = (
        residual_pairs(table, quantity).set_index(keys)["error"] for quantity in RESIDUALS.values()
    )
    both = pd.concat([first, second], axis=1, join="inner").to_numpy(dtype=float)
    horizons = first.index.intersection(second.index).get_level_values("horizon")
    both = both[np.asarray(horizons) <= last_horizon]
    products = both.T @ both
    return float(products[0, 1] / math.sqrt(products[0, 0] * products[1, 1]))


def growth_horizon(pairs: pd.DataFrame) -> dict:
    """How many years a rest grows: the rule of decision L-4.3, set before the calculation.

    The slope from the first :data:`RESIDUAL_FIRST_HOLD` years predicts the size of the errors
    after them in two ways: the rest stands still, or it keeps growing. The one whose logarithm
    lies nearer to the root mean square of the errors decides. If the rest keeps growing, it does
    so up to the last horizon of the pairs.

    Returns
    -------
    dict
        ``last_horizon`` (the answer), ``pairs`` (after the first years), ``found``, ``held`` and
        ``growing`` (root mean squares: of the errors, and predicted).
    """
    slope, _ = fit_residual(pairs, RESIDUAL_FIRST_HOLD)
    later = pairs[pairs["horizon"] > RESIDUAL_FIRST_HOLD]
    if later.empty:
        return {"last_horizon": RESIDUAL_FIRST_HOLD, "pairs": 0}
    found = math.sqrt(float((later["error"] ** 2).mean()))
    held = slope * RESIDUAL_FIRST_HOLD
    growing = slope * math.sqrt(float((later["horizon"] ** 2).mean()))
    grows = abs(math.log(found / growing)) < abs(math.log(found / held))
    return {
        "last_horizon": int(later["horizon"].max()) if grows else RESIDUAL_FIRST_HOLD,
        "pairs": len(later),
        "found": found,
        "held": held,
        "growing": growing,
    }


def residual_out_of_sample(pairs: pd.DataFrame, last_horizon: int) -> dict:
    r"""Check of a rest on forecasts it was not estimated from (decision L-4.5).

    Each start year is left out once: the rest is estimated from the others, and the errors of the
    one left out are compared with the spread :math:`s\,h` it predicts.

    Returns
    -------
    dict
        ``pairs`` and ``start_years`` (numbers), ``slope_sd`` (per start year left out),
        ``largest_z`` (largest error in units of the predicted spread), ``inside_80`` and
        ``inside_90`` (share of errors within the predicted 80 and 90 percent range).
    """
    pairs = pairs[pairs["horizon"] <= last_horizon]
    slopes, scores = {}, []
    for start in sorted(pairs["start_year"].unique()):
        left_out = pairs[pairs["start_year"] == start]
        slope_sd, _ = fit_residual(pairs[pairs["start_year"] != start], last_horizon)
        slopes[str(start)] = slope_sd
        scores.append(np.abs(left_out["error"] / (slope_sd * left_out["horizon"])).to_numpy())
    z = np.concatenate(scores)
    return {
        "pairs": len(z),
        "start_years": len(slopes),
        "slope_sd": slopes,
        "largest_z": float(z.max()),
        "inside_80": float((z <= 1.2815515655446004).mean()),
        "inside_90": float((z <= 1.6448536269514722).mean()),
    }


def rest_report(table: pd.DataFrame) -> dict:
    """What the rests rest on, per rest, for the result file and decisions L-4.3 and L-4.5.

    Returns
    -------
    dict
        Per rest of :data:`RESIDUALS`: ``growth`` (:func:`growth_horizon`), ``slope_sd`` (used),
        ``slope_sd_by_source`` (first :data:`RESIDUAL_FIRST_HOLD` years: all pairs in use, only
        the model, only the BSV, and with the versions in between), ``too_high`` (start years
        whose forecasts lay too high on average, of all) and ``out_of_sample``
        (:func:`residual_out_of_sample`); and ``correlation`` of both rests
        (:func:`rest_correlation`, used) with ``correlation_around_the_mean``, the one of the
        slopes across the start years (not used, it leaves out the common lean).
    """
    result: dict = {}
    slopes = {}
    for name, quantity in RESIDUALS.items():
        pairs = residual_pairs(table, quantity)
        growth = growth_horizon(pairs)
        first = pairs[pairs["horizon"] <= RESIDUAL_FIRST_HOLD]
        every = table[table["quantity"] == quantity]
        groups = {
            "all": pairs,
            "model": pairs[pairs["source"] == "model"],
            "bsv": pairs[pairs["source"] == "bsv"],
            "with_versions_in_between": every,
        }
        own = {
            int(str(start)): float((part["error"] * part["horizon"]).sum())
            / float((part["horizon"] ** 2).sum())
            for start, part in first.groupby("start_year")
        }
        slopes[name] = pd.Series(own)
        result[name] = {
            "growth": growth,
            "slope_sd": fit_residual(pairs, growth["last_horizon"])[0],
            "slope_sd_by_source": {
                key: fit_residual(group, RESIDUAL_FIRST_HOLD)[0] for key, group in groups.items()
            },
            "too_high": [sum(value > 0 for value in own.values()), len(own)],
            "out_of_sample": residual_out_of_sample(pairs, growth["last_horizon"]),
        }
    result["correlation"] = rest_correlation(table)
    result["correlation_around_the_mean"] = float(np.corrcoef(*slopes.values())[0, 1])
    return result


def estimate(
    series: Mapping[str, pd.Series] | None = None,
    rest: pd.DataFrame | None = None,
    periods: Mapping[str, tuple[int, int]] = PERIODS,
) -> StochasticModel:
    """Estimate every process and the correlations from the measured series (decision L-4.3).

    ``rest`` gives the errors behind the two rests, by default from :data:`REST_FILE`;
    ``periods`` replaces :data:`PERIODS` (sensitivity to the choice of the years).
    """
    deviations = deviations_of_the_past(
        series if series is not None else measured_series(), periods
    )
    processes, shocks = [], {}
    table = rest if rest is not None else rest_errors()
    for name, (kind, form) in PROCESSES.items():
        if form == "residual":
            of_rest = residual_pairs(table, RESIDUALS[name])
            hold_after = growth_horizon(of_rest)["last_horizon"]
            slope_sd, pairs = fit_residual(of_rest, hold_after)
            first, last = periods[name]
            processes.append(
                Process(name, kind, 1.0, 0.0, 0.0, slope_sd, pairs, first, last, hold_after)
            )
            continue
        values = deviations[name]
        first, last = periods[name]
        steps = len(values) - 1
        if kind == "ar1":
            phi, phi_se, sigma, shocks[name] = fit_ar1(values)
            mean_sd = sigma / ((1.0 - phi) * math.sqrt(steps))
        else:
            sigma, shocks[name] = fit_random_walk(values)
            phi, phi_se, mean_sd = 1.0, 0.0, sigma / math.sqrt(steps)
        processes.append(Process(name, kind, phi, phi_se, sigma, mean_sd, steps, first, last))
    names = [process.name for process in processes]
    correlation, pairs = correlation_matrix(names, shocks)
    first, second = (names.index(name) for name in RESIDUALS)
    correlation[first, second] = correlation[second, first] = rest_correlation(table)
    return StochasticModel(tuple(processes), correlation, pairs)


# --------------------------------------------------------------------------------------
# Simulation
# --------------------------------------------------------------------------------------


def draw(
    model: StochasticModel,
    steps: int,
    rng: NormalNumbers,
    only: tuple[str, ...] | None = None,
) -> dict[str, np.ndarray]:
    """Deviations of one run for the years after the base year, ``[step]`` per process.

    Parameters
    ----------
    model : StochasticModel
        The estimated processes.
    steps : int
        Number of years after the base year.
    rng : NormalNumbers
        The random numbers of this run (:func:`run_generators`).
    only : tuple of str, optional
        Draw only these processes; the others stay zero (test against the past, decision L-4.5).
        The random numbers are drawn for all, so a run stays the same whatever is chosen.
    """
    count = len(model.processes)
    shocks = rng.standard_normal((steps, count)) @ np.linalg.cholesky(model.correlation).T
    means = rng.standard_normal(count)
    first, second = (model.names.index(name) for name in RESIDUALS)
    r = float(model.correlation[first, second])
    means[second] = r * means[first] + math.sqrt(1.0 - r * r) * means[second]
    result = {}
    for k, process in enumerate(model.processes):
        if only is not None and process.name not in only:
            result[process.name] = np.zeros(steps)
            continue
        mean = means[k] * process.mean_sd
        x = np.empty(steps)
        previous = 0.0
        for t in range(steps):
            if process.hold_after is not None and t >= process.hold_after:
                x[t] = previous
                continue
            shock = process.sigma * shocks[t, k]
            if process.kind == "ar1":
                previous = mean + process.phi * (previous - mean) + shock
            else:
                previous = previous + mean + shock
            x[t] = previous
        result[process.name] = x
    return result


def _life_expectancy(
    parameters: ResolvedParameters, values: dict[str, np.ndarray], walk: Mapping[str, np.ndarray]
) -> None:
    """Add the walk of the life expectancy (decision L-4.2), in place on ``values``.

    Up to the last year :math:`H` of the mortality tables the path itself moves. After it the
    path keeps the deviation of :math:`H`, and the shift of the life expectancy (decision A-3.4)
    carries the rest, held from :math:`F - 1` on: so the constant rates of decline from :math:`F`
    keep the slope of the scenario, and the guard of decision A-3.8 holds.
    """
    years = parameters.years
    last_table_year = int(parameters.tables["mortality_rates"].years[-1])
    constant_from = int(parameters.at_start("mortality_decline_constant_from"))
    weight = shift_weight(years, last_table_year, constant_from)
    held = years >= constant_from
    for sex in ("men", "women"):
        name = f"life_expectancy_at_birth_{sex}"
        deviation = np.concatenate([[0.0], walk[name]])
        if held.any():
            deviation[held] = deviation[np.flatnonzero(years == constant_from - 1)[0]]
        at_table = deviation[years <= last_table_year][-1]
        later = years > last_table_year
        path = values[name].copy()
        path[~later] += deviation[~later]
        path[later] += at_table
        values[name] = path
        shift_name = f"life_expectancy_shift_{sex}"
        shift = values[shift_name].astype(float).copy()
        if later.any():
            shift[later] += (deviation[later] - at_table) / weight[later]
        values[shift_name] = shift


def perturbed(
    parameters: ResolvedParameters, deviations: Mapping[str, np.ndarray]
) -> ResolvedParameters:
    """A copy of the parameters with the deviations of one run (decision L-4.2).

    The base year keeps its observed values. The fertility, the real wage growth, the inflation
    and the real return move by the deviation; the real growth of the VAT moves with the real
    wages; immigrations, emigrations and the calibration factors of the pensions and of the
    contributions (the rests) are multiplied by :math:`e^{x}`. With a deviation of the life
    expectancy the guard of decision A-3.8 is off (:data:`GUARD`).

    Parameters
    ----------
    parameters : ResolvedParameters
        The parameters of the scenario or setting.
    deviations : mapping of str to numpy.ndarray
        From :func:`draw`, one value per year after the base year.

    Returns
    -------
    ResolvedParameters
        New parameters; ``parameters`` is not changed.
    """
    values = dict(parameters.values)

    def add(name: str, deviation: np.ndarray) -> None:
        values[name] = values[name] + np.concatenate([[0.0], deviation])

    add("total_fertility_rate", deviations["total_fertility_rate"])
    add("real_wage_growth", deviations["real_wage_growth"])
    add("vat_real_growth", deviations["real_wage_growth"])
    add("inflation", deviations["inflation"])
    # Both sides of the fund move with the same deviation, as before the separation of the two rates
    # (Entscheid D-2.5): the simulation has no process of its own for the interest on a debt.
    add("fund_real_return", deviations["fund_real_return"])
    add("fund_debt_real_interest", deviations["fund_real_return"])
    for name in ("immigration", "emigration"):
        values[name] = values[name] * np.exp(np.concatenate([[0.0], deviations[name]]))
    for name, calibration in RESIDUAL_FACTORS.items():
        factor = np.exp(np.concatenate([[0.0], deviations[name]]))
        values[calibration] = values[calibration] * factor
    if any(deviations[name].any() for name in LIFE_EXPECTANCY):
        _life_expectancy(parameters, values, deviations)
        values[GUARD] = np.full(len(parameters.years), np.inf)
    return replace(parameters, values=values)


RESIDUAL_FACTORS = {
    "pension_level_residual": "pension_calibration",
    "contribution_level_residual": "contribution_calibration",
}
"""Rest -> parameter it multiplies: the factor on the pensions and on the contributions."""

LIFE_EXPECTANCY = ("life_expectancy_at_birth_men", "life_expectancy_at_birth_women")

GUARD = "life_expectancy_tolerance_after_steering"
"""The tolerance of the guard of decision A-3.8. A run of the simulation sets it to infinity: near
the lower limit of mortality the constant rates of decline cannot quite hold a large shift up to
2130, and dropping such runs would cut off one tail of the fan (decision L-4.2). The mortality of
the run is the one the model computes."""


class NormalNumbers(Protocol):
    """What :func:`draw` needs of the random numbers of a run."""

    def standard_normal(self, size: Any = None) -> Any:
        """Standard normal numbers of the given shape."""
        ...


@dataclass(frozen=True)
class Mirrored:
    """The random numbers of a generator with the opposite sign."""

    generator: np.random.Generator

    def standard_normal(self, size: Any = None) -> Any:
        """Standard normal numbers of the given shape, every sign turned round."""
        return -self.generator.standard_normal(size)


def run_generators(seed: int, runs: int) -> list[NormalNumbers]:
    """The random numbers of every run from one seed; run ``i`` is the same for any count.

    The runs come in pairs (decision L-4.4): the second of a pair draws the numbers of the first
    with the opposite sign, so the luck of the draw does not move the middle of the fan.
    """
    children = np.random.SeedSequence(seed).spawn((runs + 1) // 2)
    pairs: list[tuple[NormalNumbers, NormalNumbers]] = [
        (np.random.default_rng(child), Mirrored(np.random.default_rng(child))) for child in children
    ]
    return [numbers for pair in pairs for numbers in pair][:runs]


@dataclass(frozen=True)
class Simulation:
    """The quantities of every run.

    Attributes
    ----------
    years : numpy.ndarray
        The model years.
    values : dict of str to numpy.ndarray
        For each column of :data:`RUN_COLUMNS`: ``[run, year]``.
    failed : int
        Runs the model refused (decision Q-2.11); they are not in ``values``.
    """

    years: np.ndarray
    values: dict[str, np.ndarray]
    failed: int


@dataclass(frozen=True)
class Variant:
    r"""Another choice of the method, to see how much the fan hangs on it (decision L-4.5).

    Attributes
    ----------
    label : str
        German name for the result file and the decision.
    residual : dict
        Changed fields of the processes of both rests.
    only_model : bool
        Estimate the rests from the forecasts of the model alone (start years 2015 to 2023).
    first_year : int or None
        First measured year of the AR(1) processes; ``None`` keeps :data:`PERIODS`.
    uncertain : bool
        Draw persistence and shock size of every process once per run from the uncertainty of
        their estimate: :math:`\varphi` normal with its standard error, within
        :data:`PHI_LIMITS`; :math:`\sigma^2` scaled by :math:`\nu / \chi^2_\nu`.
    from_measured : bool
        Start births and migration at the last measured level instead of the path of the scenario.
    known_in : int or None
        Estimate everything only from what was known at the end of this year: the measured series up
        to it and the errors of the forecasts of the BSV with a target year up to it.
    fixed_debt_interest : bool
        The interest on a debt stays on the path of the scenario instead of swinging with the
        return of the fund (decision L-4.2, point 6).
    """

    label: str
    residual: dict = field(default_factory=dict)
    only_model: bool = False
    first_year: int | None = None
    uncertain: bool = False
    from_measured: bool = False
    known_in: int | None = None
    fixed_debt_interest: bool = False

    def changed(
        self, parameters: ResolvedParameters, deviations: Mapping[str, np.ndarray]
    ) -> ResolvedParameters:
        """The parameters of one run (:func:`perturbed`)."""
        run_ = perturbed(parameters, deviations)
        if not self.fixed_debt_interest:
            return run_
        name = "fund_debt_real_interest"
        return replace(run_, values={**run_.values, name: parameters.values[name]})

    def model(self, model: StochasticModel) -> StochasticModel:
        """The processes of the variant, the same for every run."""
        if self.known_in is not None:
            table = rest_errors()
            target = table["start_year"] + table["horizon"]
            model = estimate(
                rest=table[(table["source"] == "bsv") & (target <= self.known_in)],
                periods={
                    name: (first, min(last, self.known_in))
                    for name, (first, last) in PERIODS.items()
                },
            )
        if self.first_year is not None:
            ar1 = [name for name, (kind, _) in PROCESSES.items() if kind == "ar1"]
            changed = {
                name: (max(PERIODS[name][0], self.first_year), PERIODS[name][1]) for name in ar1
            }
            model = estimate(periods={**PERIODS, **changed})
        if self.only_model:
            table = rest_errors()
            of_model = estimate(rest=table[table["source"] == "model"])
            model = replace(
                model,
                processes=tuple(
                    new if new.name in RESIDUALS else old
                    for old, new in zip(model.processes, of_model.processes, strict=True)
                ),
            )
        return replace(
            model,
            processes=tuple(
                replace(process, **self.residual) if process.name in RESIDUALS else process
                for process in model.processes
            ),
        )

    def of_run(self, model: StochasticModel, seed: int, number: int) -> StochasticModel:
        """The processes of one run, from its own random numbers: the shocks stay the same."""
        if not self.uncertain:
            return model
        rng = np.random.default_rng([seed, number])
        return replace(
            model, processes=tuple(_uncertain(process, rng) for process in model.processes)
        )

    def shifted(
        self,
        deviations: dict[str, np.ndarray],
        model: StochasticModel,
        parameters: ResolvedParameters,
    ) -> dict[str, np.ndarray]:
        """The deviations plus the distance of the last measured level, which fades out."""
        if not self.from_measured:
            return deviations
        from ahv_model.web_export import inputs

        parameter_set = inputs().parameter_set
        persistence = {process.name: process.phi for process in model.processes}
        result = dict(deviations)
        for name in ("total_fertility_rate", "immigration", "emigration"):
            measured, path = parameter_set[name].measured, float(parameters[name][0])
            assert measured is not None  # the three have one (decision Q-2.12)
            log = PROCESSES[name][1] == "log_trend"
            distance = math.log(measured / path) if log else measured - path
            steps = np.arange(1, len(deviations[name]) + 1)
            result[name] = deviations[name] + distance * persistence[name] ** steps
        return result


def _uncertain(process: Process, rng: np.random.Generator) -> Process:
    """The process with its parameters drawn from the uncertainty of their estimate."""
    if process.name in RESIDUALS:
        freedom = REST_FREEDOM  # the pairs of one start year are one course of events
        scale = math.sqrt(freedom / rng.chisquare(freedom))
        return replace(process, mean_sd=process.mean_sd * scale)
    if process.kind == "random_walk":
        freedom = process.observations // RANDOM_WALK_STEP  # steps that do not overlap
        return replace(process, sigma=process.sigma * math.sqrt(freedom / rng.chisquare(freedom)))
    freedom = process.observations - 2
    phi = float(np.clip(process.phi + process.phi_se * rng.standard_normal(), *PHI_LIMITS))
    return replace(
        process, phi=phi, sigma=process.sigma * math.sqrt(freedom / rng.chisquare(freedom))
    )


REST_START_YEARS = 10
"""Start years in use for each rest: five of the BSV and five of the model (decision L-4.3)."""

REST_FREEDOM = 4
"""Independent observations behind the size of each rest (decision L-4.3): the ten start years rest
on only five population scenarios of the BFS, and forecasts with the same scenario missed alike.
The scenarios weigh unequally, so Satterthwaite's formula leaves 3.7 (contributions) and 4.3
(pensions)."""

VARIANTS: dict[str, Variant] = {
    "without_rest": Variant("ohne Reste", residual={"mean_sd": 0.0}),
    "rest_stops_in_2033": Variant(
        "beide Reste wachsen nur bis 2033", residual={"hold_after": RESIDUAL_FIRST_HOLD}
    ),
    "rest_from_model": Variant("Reste nur aus den fünf Startjahren des Modells", only_model=True),
    "uncertain_estimates": Variant("Schätzwerte selbst unsicher", uncertain=True),
    "series_from_2000": Variant("Messreihen erst ab 2000", first_year=2000),
    "start_at_measured": Variant("Start beim Messwert 2025", from_measured=True),
    "fixed_debt_interest": Variant(
        "Schuldzins fest statt mit der Rendite schwankend", fixed_debt_interest=True
    ),
    "known_in_2015": Variant("Nur mit dem Wissen von Ende 2015 geschätzt", known_in=2015),
}
"""The choices whose weight the result file shows next to the fan (decision L-4.5)."""


def simulate(
    parameters: ResolvedParameters,
    runs: int = RUNS,
    seed: int = SEED,
    model: StochasticModel | None = None,
    progress: Callable[[int, int], bool] | None = None,
    only: tuple[str, ...] | None = None,
    variant: Variant | None = None,
) -> Simulation:
    """Run the model ``runs`` times with drawn deviations (decision L-4.4).

    Parameters
    ----------
    parameters : ResolvedParameters
        The scenario or setting the fan lies around.
    runs : int
        Number of runs.
    seed : int
        Start value of the random numbers.
    model : StochasticModel, optional
        The processes; by default estimated from the measured series.
    progress : callable, optional
        Called after each run with ``(done, runs)``; returning ``False`` stops the simulation
        early (the website's «Abbrechen»), with the runs done so far.
    only : tuple of str, optional
        Vary only these processes (:func:`draw`), for the share of each in the width of the fan.
    variant : Variant, optional
        Another choice of the method (:data:`VARIANTS`), for the sensitivity of the fan.

    Returns
    -------
    Simulation
        The quantities of every run that the model accepted.
    """
    model = model or estimate()
    if variant is not None:
        model = variant.model(model)
    steps = len(parameters.years) - 1
    rows: dict[str, list[np.ndarray]] = {name: [] for name in RUN_COLUMNS}
    failed = 0
    for done, rng in enumerate(run_generators(seed, runs), start=1):
        of_run = model if variant is None else variant.of_run(model, seed, done)
        deviations = draw(of_run, steps, rng, only)
        if variant is not None:
            deviations = variant.shifted(deviations, model, parameters)
        try:
            changed = (variant or Variant("")).changed(parameters, deviations)
            yearly = run(changed).yearly
        except ValueError:
            failed += 1
        else:
            for name in rows:
                rows[name].append(yearly[name].to_numpy(dtype=float))
        if progress is not None and progress(done, runs) is False:
            break
    values = {
        name: np.array(rows_) if rows_ else np.empty((0, len(parameters.years)))
        for name, rows_ in rows.items()
    }
    return Simulation(years=parameters.years, values=values, failed=failed)


# --------------------------------------------------------------------------------------
# Results
# --------------------------------------------------------------------------------------


def empty_years(simulation: Simulation, column: str = USED_UP_COLUMN) -> np.ndarray:
    """First year without money in the fund in each run («aufgebraucht»); ``NaN`` if never.

    The rule of the website and the report (:func:`ahv_model.finance.indicators.used_up`,
    decision D-2.1): the loan to the IV does not count. With the column
    :data:`ahv_model.finance.indicators.INVESTED_COLUMN`: the first year that ends with nothing
    invested.
    """
    used_up = indicators.used_up(simulation.values[column])
    first = np.where(used_up.any(axis=1), simulation.years[np.argmax(used_up, axis=1)], np.nan)
    return first.astype(float)


def pair_standard_error(values: np.ndarray) -> float:
    r"""Standard error of a mean over the runs, from the means of the pairs (decision L-4.4).

    The runs come in mirrored pairs (:func:`run_generators`), so they are not independent, but the
    :math:`n/2` means of the pairs are: :math:`s_{\bar P} / \sqrt{n/2}`. For a one-sided share
    («below 50 percent») it is smaller than :math:`\sqrt{p(1-p)/n}`, because one run of a pair
    lies above where the other lies below. An odd last run is left out.

    Parameters
    ----------
    values : numpy.ndarray
        One value per run, in the order of the runs; 0 and 1 for a share.
    """
    pairs = values[: len(values) // 2 * 2].reshape(-1, 2).mean(axis=1)
    return float(pairs.std(ddof=1) / math.sqrt(len(pairs)))


def median_gap(simulation: Simulation, reference: pd.DataFrame, year: int) -> tuple[float, float]:
    r"""How far the median of the fund lies from the scenario, and the standard error of that.

    The standard error of a median :math:`M` is the one of the share of runs below it, divided by
    the density there; the density comes from the runs between the percentiles 40 and 60. Points
    of a yearly expenditure.
    """
    place = list(simulation.years).index(year)
    runs = simulation.values["fund_ratio"][:, place]
    low, median, high = np.percentile(runs, [40, 50, 60])
    error = pair_standard_error((runs < median).astype(float)) * float(high - low) / 0.2
    return float(median - reference["fund_ratio"].to_numpy()[place]), error


def summary(simulation: Simulation) -> dict:
    """Percentiles per year, the years the fund is used up and the probabilities per year.

    Returns
    -------
    dict
        ``runs``, ``failed``, ``percentiles`` (:data:`PERCENTILES`), ``fan`` (per column of
        :data:`FAN_COLUMNS`: one list per percentile, one value per year), ``below`` (per value of
        :data:`THRESHOLDS`: share of runs with the fund in percent of the expenditure below it,
        per year), ``empty`` (``column``: the quantity below zero that counts as «aufgebraucht»,
        :data:`USED_UP_COLUMN`; ``never``: share of runs that have money invested up to the last
        year, the only runs of which the website says that the money lasts; ``percentiles``: the
        years the money is used up at the percentiles 10, 50 and 90 among all runs, ``None`` where
        it lasts in more runs; ``by_year``: share of runs used up first in each year;
        ``nothing_invested``: the same percentiles for the first year that ends with nothing
        invested).
    """
    runs = len(simulation.values["fund"])
    fan = {
        name: np.percentile(simulation.values[name], PERCENTILES, axis=0) for name in FAN_COLUMNS
    }
    ratio = simulation.values["fund_ratio"]
    first = empty_years(simulation)
    borrowing = empty_years(simulation, indicators.INVESTED_COLUMN)

    def years_at(first_years: np.ndarray) -> dict[str, int | None]:
        ordered = np.sort(np.where(np.isnan(first_years), np.inf, first_years))
        chosen = {p: ordered[min(runs - 1, math.ceil(p / 100 * runs) - 1)] for p in (10, 50, 90)}
        return {f"{p}": None if math.isinf(year) else int(year) for p, year in chosen.items()}

    return {
        "runs": runs,
        "failed": simulation.failed,
        "percentiles": list(PERCENTILES),
        "fan": {name: values.tolist() for name, values in fan.items()},
        "below": {
            f"{threshold:g}": (ratio < threshold).mean(axis=0).tolist() for threshold in THRESHOLDS
        },
        "empty": {
            "column": USED_UP_COLUMN,
            "never": float(np.isnan(borrowing).mean()),
            "percentiles": years_at(first),
            "by_year": [float((first == year).mean()) for year in simulation.years],
            "nothing_invested": years_at(borrowing),
        },
    }


# --------------------------------------------------------------------------------------
# Checks of the fan (decision L-4.5)
# --------------------------------------------------------------------------------------

BAND_CHECK: dict[str, str] = {
    "fund_ratio": "fund_ratio",
    "pay_as_you_go_share": "pay_as_you_go_share",
    "expenditure_2025_prices": "expenditure_2025_prices",
}
"""Quantity of the fan -> quantity of the band of earlier forecasts it is compared with."""


def bands_of_v_5_1() -> dict[str, dict]:
    """The band of earlier forecasts (decision V-5.1) for the quantities of :data:`BAND_CHECK`."""
    from ahv_model.bandwidth import BAND_QUANTITIES, read_band

    table = read_band()
    result = {}
    for column, band_column in BAND_CHECK.items():
        quantity, basis, kind = BAND_QUANTITIES[band_column]
        rows = table[(table["quantity"] == quantity) & (table["price_basis"] == basis)]
        rows = rows.sort_values("horizon")
        scale = 100.0 if kind == "points" else 1.0
        result[column] = {
            "kind": kind,
            "half": [float(value) * scale for value in rows["band"]],
            "start_years": [int(value) for value in rows["start_years"]],
        }
    return result


COMPATIBLE = (0.025, 0.975)
"""The fan agrees with the band at a horizon if the probability that the largest of ``k``
independent deviations stays within the band lies in this range (decision L-4.5): if the fan is
right, that probability is uniformly distributed, so this is a two-sided test at 5 percent."""

STRICTER = (0.05, 0.95)
"""The same test at 10 percent, shown next to the one at 5 percent (decision L-4.5)."""


def band_check(
    simulation: Simulation, reference: pd.DataFrame, bands: Mapping[str, dict], base_year: int
) -> dict[str, list[dict]]:
    r"""Compare the fan with the band of earlier forecasts, horizon by horizon (decision L-4.5).

    A past error is «forecast minus actual». Under the fan the scenario is the forecast and a run is
    what occurs, so the deviation of a run is :math:`e = X^{\text{Szen}} - X^{\text{Lauf}}`
    (in percentage points for shares, as a share of the run's value for amounts, like the band).
    With :math:`F(b)` the share of runs with :math:`|e| \le b`, the probability that the largest of
    :math:`k` independent deviations stays within the band is :math:`F(b)^k`, with :math:`k` the
    number of start years of the band at that horizon.

    Parameters
    ----------
    simulation : Simulation
        The runs around the scenario.
    reference : pandas.DataFrame
        The yearly table of the scenario itself.
    bands : mapping
        Per quantity of the fan: ``kind`` (``points`` or ``of_value``), ``half`` (half width per
        horizon 1, 2, …) and ``start_years`` (per horizon); :func:`bands_of_v_5_1` or
        :func:`band_of_today`.
    base_year : int
        The base year; horizon 1 is the year after it.

    Returns
    -------
    dict
        Per quantity of ``bands``, one entry per horizon: ``year``, ``horizon``, ``band``
        (half width, points or share), ``start_years`` (:math:`k`), ``fan_90`` (half width of the
        90 percent range of :math:`e`), ``share_within`` (:math:`F(b)`), ``probability``
        (:math:`F(b)^k`), ``compatible`` (:data:`COMPATIBLE`) and ``compatible_10``
        (:data:`STRICTER`).
    """
    result: dict[str, list[dict]] = {}
    for column, entry in bands.items():
        lines = []
        for horizon, half in enumerate(entry["half"], start=1):
            deviation = _deviation_of_the_runs(
                simulation, reference, column, entry["kind"], base_year + horizon
            )
            within = float(np.mean(np.abs(deviation) <= half))
            k = int(entry["start_years"][horizon - 1])
            low, high = np.percentile(deviation, [5, 95])
            probability = within**k
            lines.append(
                {
                    "year": base_year + horizon,
                    "horizon": horizon,
                    "band": float(half),
                    "start_years": k,
                    "fan_90": float((high - low) / 2),
                    "share_within": within,
                    "probability": probability,
                    "compatible": bool(COMPATIBLE[0] <= probability <= COMPATIBLE[1]),
                    "compatible_10": bool(STRICTER[0] <= probability <= STRICTER[1]),
                }
            )
        result[column] = lines
    return result


def _deviation_of_the_runs(
    simulation: Simulation, reference: pd.DataFrame, column: str, kind: str, year: int
) -> np.ndarray:
    """Scenario minus run in a year, like a past error: points, or a share of the run's value."""
    place = list(simulation.years).index(year)
    runs = simulation.values[column][:, place]
    scenario = float(reference[column].to_numpy()[place])
    return scenario - runs if kind == "points" else (scenario - runs) / np.abs(runs)


def widths_the_check_allows(
    simulation: Simulation, reference: pd.DataFrame, bands: Mapping[str, dict], base_year: int
) -> dict[str, list[float] | None]:
    r"""How much narrower or wider the fan could be and still pass (decision L-4.5).

    The check says little if a fan of quite another width passes as well. For every quantity it
    gives the smallest and the largest factor :math:`c` on the deviations of all runs with which
    every horizon from 2 on stays within :data:`COMPATIBLE`:
    :math:`\hat F(b / c)^k` instead of :math:`\hat F(b)^k`. ``None`` if no factor passes.
    """
    factors = np.round(np.arange(0.2, 5.001, 0.05), 2)
    result: dict[str, list[float] | None] = {}
    for column, entry in bands.items():
        passes = np.ones(len(factors), dtype=bool)
        for horizon, half in enumerate(entry["half"], start=1):
            if horizon == 1:
                continue
            size = np.sort(
                np.abs(
                    _deviation_of_the_runs(
                        simulation, reference, column, entry["kind"], base_year + horizon
                    )
                )
            )
            within = np.searchsorted(size, half / factors, side="right") / len(size)
            probability = within ** int(entry["start_years"][horizon - 1])
            passes &= (COMPATIBLE[0] <= probability) & (probability <= COMPATIBLE[1])
        found = factors[passes]
        result[column] = [float(found[0]), float(found[-1])] if len(found) else None
    return result


HINDCAST_QUANTITIES = ("fund", "pay_as_you_go_result", "expenditure", "revenue_excl_capital_income")
"""The quantities of test b whose coverage the test against the past counts (current prices)."""


def hindcast_coverage(
    runs: int,
    seed: int = SEED,
    model: StochasticModel | None = None,
    only: tuple[str, ...] = ECONOMIC,
) -> dict:
    """Coverage of the actual values by the fan of the forecasts with the knowledge of then.

    For each start year of test b (decision V-3.1) the forecast with the knowledge of then and the
    law of today (``later``, decision V-3.3) is the path; the processes of ``only`` vary around it
    (the population of those runs is fixed). For every quantity of :data:`HINDCAST_QUANTITIES`
    and every year up to the last actual year it records where the actual value lies among the
    runs.

    Returns
    -------
    dict
        ``runs``, ``processes``, ``pairs`` (one entry per start year, quantity and year:
        ``start_year``, ``quantity``, ``year``, ``horizon``, ``rank``: share of runs below the
        actual value), ``inside_80`` and ``inside_90`` (share of pairs whose actual value lies
        within the 80 and the 90 percent range of the runs) and ``by_quantity`` (the same per
        quantity).
    """
    from ahv_model.hindcast import errors, hindcast_inputs, load_plan, model_forecast

    model = model or estimate()
    plan = load_plan()
    pairs = []
    for plan_run in plan.runs:
        parameters = hindcast_inputs(plan_run, plan, "later", last_year=plan.last_actual_year)
        steps = len(parameters.years) - 1
        collected: dict[tuple[str, int], list[float]] = {}
        horizons: dict[int, int] = {}
        for rng in run_generators(seed, runs):
            changed = perturbed(parameters, draw(model, steps, rng, only))
            forecast = model_forecast(changed, plan_run.price_basis_year)
            table = errors(
                forecast, plan_run.start_year, plan_run.price_basis_year, plan.last_actual_year
            )
            table = table[table["price_basis"] == "current"]
            for quantity, year, horizon, error in zip(
                table["quantity"], table["year"], table["horizon"], table["error"], strict=True
            ):
                if quantity in HINDCAST_QUANTITIES:
                    collected.setdefault((str(quantity), int(year)), []).append(float(error))
                    horizons[int(year)] = int(horizon)
        for (quantity, year), values in sorted(collected.items()):
            pairs.append(
                {
                    "start_year": plan_run.start_year,
                    "quantity": quantity,
                    "year": year,
                    "horizon": horizons[year],
                    "rank": float(np.mean(np.array(values) < 0)),
                }
            )

    def inside(selected: list[dict], width: float) -> float:
        low = (1 - width) / 2
        return float(np.mean([low <= pair["rank"] <= 1 - low for pair in selected]))

    return {
        "runs": runs,
        "processes": list(only),
        "pairs": pairs,
        "inside_80": inside(pairs, 0.8),
        "inside_90": inside(pairs, 0.9),
        "by_quantity": {
            quantity: {
                "pairs": sum(pair["quantity"] == quantity for pair in pairs),
                "inside_80": inside([p for p in pairs if p["quantity"] == quantity], 0.8),
                "inside_90": inside([p for p in pairs if p["quantity"] == quantity], 0.9),
            }
            for quantity in HINDCAST_QUANTITIES
        },
    }


POPULATION = (
    "total_fertility_rate",
    "life_expectancy_at_birth_men",
    "life_expectancy_at_birth_women",
    "immigration",
    "emigration",
)
"""The processes of the population, which the past errors behind the rests partly hold too."""


def population_spread(
    parameters: ResolvedParameters, runs: int, seed: int, model: StochasticModel, year: int
) -> dict[str, float]:
    """How far the population alone spreads expenditure and contributions in a year.

    The errors behind the rests still hold those of the population forecasts of then, and the
    simulation varies the population on its own. This is the size of what counts twice
    (decision L-4.3).

    Returns
    -------
    dict
        Per quantity of :data:`RESIDUALS`: standard deviation of its logarithm across the runs.
    """
    place = list(parameters.years).index(year)
    values: dict[str, list[float]] = {quantity: [] for quantity in RESIDUALS.values()}
    for rng in run_generators(seed, runs):
        deviations = draw(model, len(parameters.years) - 1, rng, POPULATION)
        yearly = run(perturbed(parameters, deviations)).yearly
        for quantity, collected in values.items():
            collected.append(math.log(float(yearly[quantity].to_numpy()[place])))
    return {quantity: float(np.std(collected)) for quantity, collected in values.items()}


def guard_stops(
    parameters: ResolvedParameters, runs: int, seed: int, model: StochasticModel
) -> int:
    """Number of runs the guard of decision A-3.8 would stop (:data:`GUARD`, decision L-4.2)."""
    from ahv_model.demography.inputs import demography_inputs

    steps = len(parameters.years) - 1
    stopped = 0
    for rng in run_generators(seed, runs):
        changed = perturbed(parameters, draw(model, steps, rng, LIFE_EXPECTANCY))
        values = {**changed.values, GUARD: parameters.values[GUARD]}
        try:
            demography_inputs(replace(changed, values=values), "observed")
        except ValueError:
            stopped += 1
    return stopped


DRIVER_YEARS = (2030, 2040, 2050, 2070, 2100)
"""Years in which the share of each process in the width of the fan is shown."""


def drivers(
    parameters: ResolvedParameters,
    runs: int,
    seed: int = SEED,
    model: StochasticModel | None = None,
    names: tuple[str, ...] = tuple(PROCESSES),
) -> dict[str, list[float]]:
    """Width of the 80 percent fan of the fund (P90 − P10, points) with one process varying alone.

    Returns
    -------
    dict
        Per process: one width per year of :data:`DRIVER_YEARS`.
    """
    model = model or estimate()
    places = [list(parameters.years).index(year) for year in DRIVER_YEARS]
    result = {}
    for name in names:
        alone = simulate(parameters, runs, seed, model, only=(name,))
        low, high = np.percentile(alone.values["fund_ratio"][:, places], [10, 90], axis=0)
        result[name] = [float(value) for value in high - low]
    return result


TODAY_QUANTITIES = ("expenditure", "pay_as_you_go_result", "fund")
"""Quantities of the model's past errors under today's law that the file keeps."""

TODAY_CHECK: dict[str, tuple[str, str]] = {
    "fund_ratio": ("fund", "points"),
    "pay_as_you_go_share": ("pay_as_you_go_result", "points"),
    "expenditure": ("expenditure", "of_value"),
}
"""Quantity of the fan -> quantity of the past errors under today's law and kind of the error."""


def band_of_today(errors: pd.DataFrame) -> dict[str, dict]:
    """The band of the model's past errors under today's law, as :func:`band_check` reads it.

    Like decision V-5.1: the largest absolute error up to each horizon, only horizons with errors of
    at least two start years; percentage points for shares of the expenditure.
    """
    from ahv_model.bandwidth import MIN_START_YEARS

    result = {}
    for column, (quantity, kind) in TODAY_CHECK.items():
        chosen = errors[errors["quantity"] == quantity]
        grouped = chosen.groupby("horizon")
        largest = grouped["error"].apply(lambda values: float(values.abs().max()))
        starts = grouped["start_year"].nunique()
        kept = starts[starts >= MIN_START_YEARS].index
        scale = 100.0 if kind == "points" else 1.0
        band = largest.loc[kept].cummax() * scale
        result[column] = {
            "kind": kind,
            "half": [float(value) for value in band],
            "start_years": [int(value) for value in starts.loc[kept]],
        }
    return result


def past_errors_table() -> pd.DataFrame:
    """The model's past errors under today's law, for :data:`ERRORS_FILE`.

    Runs test b (about half a minute) and keeps the forecasts of the model with the knowledge of
    then and the law of today (``later``), at current prices, for the expenditure, the
    pay-as-you-go result and the fund: ``quantity``, ``start_year``, ``year``, ``horizon`` and
    ``error`` (forecast minus actual; for the expenditure a share of itself, otherwise a share of
    the actual expenditure).
    """
    from ahv_model.hindcast import errors_of_test_b, load_plan

    return past_errors_table_from(errors_of_test_b(load_plan()))


def past_errors_table_from(table: pd.DataFrame) -> pd.DataFrame:
    """:func:`past_errors_table` from the errors of test b that are already computed."""
    chosen = table[
        (table["source"] == "model")
        & (table["law"] == "later")
        & (table["price_basis"] == "current")
        & table["quantity"].isin(TODAY_QUANTITIES)
    ]
    columns = ["quantity", "start_year", "year", "horizon", "error"]
    return chosen[columns].sort_values(["quantity", "start_year", "year"]).reset_index(drop=True)


def errors_csv(table: pd.DataFrame) -> str:
    """The errors as CSV text with LF line ends and 10 significant digits (same on every system)."""
    return table.to_csv(index=False, lineterminator="\n", float_format="%.10g")


DIGITS = {
    "fund_ratio": 2,
    "pay_as_you_go_share": 2,
    "pay_as_you_go_result_2025_prices": 1,
    "expenditure_2025_prices": 1,
}
"""Decimals of a stored fan (percent: 2, million francs: 1), the same on every system."""


def rounded(value, digits: int):
    """Round a number or nested lists of numbers; ``None`` stays."""
    if isinstance(value, list):
        return [rounded(item, digits) for item in value]
    if value is None:
        return None
    return round(float(value), digits)


def rounded_summary(summary_: dict) -> dict:
    """A :func:`summary` rounded for files and the website (:data:`DIGITS`, shares to 3 places)."""
    return {
        "runs": summary_["runs"],
        "failed": summary_["failed"],
        "fan": {name: rounded(values, DIGITS[name]) for name, values in summary_["fan"].items()},
        "below": {name: rounded(values, 3) for name, values in summary_["below"].items()},
        "empty": {
            "column": summary_["empty"]["column"],
            "never": round(summary_["empty"]["never"], 3),
            "percentiles": summary_["empty"]["percentiles"],
            "by_year": rounded(summary_["empty"]["by_year"], 3),
            "nothing_invested": summary_["empty"]["nothing_invested"],
        },
    }


def model_from_result(result: Mapping) -> StochasticModel:
    """The processes as stored in :data:`RESULT_FILE` (full precision), without measured series."""
    processes = tuple(
        Process(
            name=entry["name"],
            kind=entry["kind"],
            phi=float(entry["phi"]),
            phi_se=float(entry["phi_se"]),
            sigma=float(entry["sigma"]),
            mean_sd=float(entry["mean_sd"]),
            observations=int(entry["observations"]),
            first_year=int(entry["first_year"]),
            last_year=int(entry["last_year"]),
            hold_after=entry.get("hold_after"),
        )
        for entry in result["processes"]
    )
    return StochasticModel(processes, np.array(result["correlation"], dtype=float), {})

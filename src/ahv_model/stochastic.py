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
  mortality on (decision A-3.6), so that the guard of decision A-3.8 holds.

:math:`\varepsilon(t)` is standard normal with the correlation matrix :math:`R`, independent
between years; :math:`m_k \sim N(0, s_k^2)` with :math:`s_k` the standard error of the mean
(AR(1): :math:`\sigma_k / ((1-\varphi_k)\sqrt n)`; random walk: :math:`\sigma_k/\sqrt n`), as the
simulation-specific mean term of the Social Security Trustees. Without random variation every
deviation is zero and the run is the scenario itself.

**Estimation** (decision L-4.3) from ``validation/reference/stochastik_messreihen.csv``: OLS on
the measured series of :data:`PERIODS`, :math:`\varphi` limited to :data:`PHI_LIMITS`; the random
walk's :math:`\sigma` from differences over :data:`RANDOM_WALK_STEP` years, which leaves out the
part of a shock that reverses within a few years; a correlation only for the pairs of
:data:`CORRELATED_PAIRS` and only if it differs from zero at the 5 percent level.

Nothing here changes a value of the base case or of another run: the module builds changed copies
of the resolved parameters and calls :func:`ahv_model.model.run` on them.
"""

from __future__ import annotations

import math
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field, replace
from typing import Literal

import numpy as np
import pandas as pd

from ahv_model import paths
from ahv_model.demography.mortality import shift_weight
from ahv_model.model import run
from ahv_model.parameters import ResolvedParameters

SERIES_FILE = paths.REFERENCE_DIR / "stochastik_messreihen.csv"
"""The measured series, written by ``scripts/reference_stochastik.py``."""

RESULT_FILE = paths.REPO_ROOT / "validation" / "prognosen" / "stochastik.json"
"""The result of the large run for the scenarios of the website (``scripts/stochastik.py``)."""

CHECKSUM_FILE = RESULT_FILE.with_name(RESULT_FILE.name + ".sha256")
"""SHA-256 of :data:`RESULT_FILE`, written with it."""

ERRORS_FILE = paths.REPO_ROOT / "validation" / "prognosen" / "stochastik_fehler.csv"
"""The model's own past errors of the expenditure under today's law, from which the rest is
estimated (``scripts/stochastik.py``)."""

ECONOMIC_FILE = paths.REPO_ROOT / "validation" / "prognosen" / "stochastik_wirtschaft.csv"
"""How far wages, prices and the return alone spread the same forecasts of the expenditure; the rest
is what the past errors show beyond it (``scripts/stochastik.py``, decision L-4.3)."""

RESIDUAL = "pension_level_residual"
"""The rest: what the model's past forecasts missed beyond the processes (decision L-4.2)."""

RESIDUAL_LAST_HORIZON = 8
"""Last horizon with experience of forecasts (decision V-5.1); the rest is held after it."""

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
    RESIDUAL: ("random_walk", "residual"),
}
"""The random quantities (decision L-4.2): kind of process and form of the deviation. ``level``
is the deviation in the unit of the quantity (shares for growth, inflation and return), around
the mean of the period; ``log_trend`` the deviation of the logarithm from its linear trend;
``residual`` the logarithm of a factor on the pensions, estimated from past errors."""

PERIODS: dict[str, tuple[int, int]] = {
    "total_fertility_rate": (1980, 2025),
    "life_expectancy_at_birth_men": (1970, 2022),
    "life_expectancy_at_birth_women": (1970, 2022),
    "immigration": (1981, 2025),
    "emigration": (1981, 2025),
    "real_wage_growth": (1994, 2025),
    "inflation": (1994, 2025),
    "fund_real_return": (1994, 2025),
    RESIDUAL: (2015, 2025),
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
        :math:`R`, ``[process, process]``.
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


def measured_series(path=SERIES_FILE) -> dict[str, pd.Series]:
    """The measured series by quantity, indexed by year (``scripts/reference_stochastik.py``)."""
    table = pd.read_csv(path)
    return {
        str(quantity): group.set_index("year")["value"].sort_index().astype(float)
        for quantity, group in table.groupby("quantity")
    }


def fund_real_returns(series: Mapping[str, pd.Series]) -> pd.Series:
    r"""Real return of the AHV fund per year, share (decision L-4.3).

    .. math::

        r(t) = \frac{1 + E(t) / \bigl(K(t-1) + U(t)/2\bigr)}{1 + \pi(t)} - 1

    with the investment result :math:`E`, the capital :math:`K` at the end of the year, the
    pay-as-you-go result :math:`U` (both in million francs at current prices) and the change of
    the consumer prices :math:`\pi`; the base of the return is the one of the model (decision
    D-2.3). Only years with a measured change of prices.
    """
    inflation = series["inflation"] / 100.0
    capital = series["capital"]
    result = series["investment_result"]
    pay_as_you_go = series["pay_as_you_go_result"]
    years = [int(year) for year in inflation.index if year - 1 in capital.index]
    nominal = np.array(
        [result[year] / (capital[year - 1] + 0.5 * pay_as_you_go[year]) for year in years]
    )
    real = (1.0 + nominal) / (1.0 + inflation.loc[years].to_numpy()) - 1.0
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
    """The model's past errors of the expenditure under today's law (:data:`ERRORS_FILE`)."""
    return pd.read_csv(path)


def economic_spread(path=ECONOMIC_FILE) -> pd.DataFrame:
    """Spread of the past forecasts from wages, prices and return alone (:data:`ECONOMIC_FILE`)."""
    return pd.read_csv(path)


def residual_pairs(errors: pd.DataFrame, economic: pd.DataFrame) -> pd.DataFrame:
    """The pairs the rest is estimated from: past error, horizon and economic spread.

    Returns
    -------
    pandas.DataFrame
        ``start_year``, ``horizon`` (up to :data:`RESIDUAL_LAST_HORIZON`), ``error`` of the
        expenditure (share) and ``economic_sd`` (share), one row per start year and year.
    """
    chosen = errors[
        (errors["quantity"] == "expenditure") & (errors["horizon"] <= RESIDUAL_LAST_HORIZON)
    ]
    pairs = chosen.merge(economic, on=["start_year", "horizon"], how="left", validate="one_to_one")
    if pairs["economic_sd"].isna().any():
        raise ValueError(f"{ECONOMIC_FILE.name}: nicht für jedes Paar eine Streuung")
    return pairs[["start_year", "horizon", "error", "economic_sd"]]


def fit_residual(pairs: pd.DataFrame) -> tuple[float, int]:
    r"""Spread of the slope of the rest from the model's past errors of the expenditure.

    The past errors grow about in proportion to the horizon. A part of them comes from wages,
    prices and the return, which the simulation varies on their own; it must not count twice. With
    :math:`v` the variance these processes alone give the same forecast,
    :math:`E(e^2) = s^2 h^2 + v`, and least squares over all pairs of start year and year give

    .. math::

        s^2 = \max\Bigl(0,\ \frac{\sum (e^2 - v)}{\sum h^2}\Bigr).

    Returns
    -------
    tuple
        :math:`s` (share of the expenditure per year) and the number of pairs.
    """
    beyond = float((pairs["error"] ** 2 - pairs["economic_sd"] ** 2).sum())
    return math.sqrt(max(beyond, 0.0) / float((pairs["horizon"] ** 2).sum())), len(pairs)


def residual_out_of_sample(pairs: pd.DataFrame) -> dict:
    r"""Check of the rest on forecasts it was not estimated from (decision L-4.5).

    Each start year is left out once: the rest is estimated from the others, and the errors of the
    one left out are compared with the spread :math:`\sqrt{s^2 h^2 + v}` it predicts.

    Returns
    -------
    dict
        ``pairs`` and ``start_years`` (numbers), ``slope_sd`` (per start year left out),
        ``largest_z`` (largest error in units of the predicted spread), ``inside_80`` and
        ``inside_90`` (share of errors within the predicted 80 and 90 percent range).
    """
    slopes, scores = {}, []
    for start in sorted(pairs["start_year"].unique()):
        left_out = pairs[pairs["start_year"] == start]
        slope_sd, _ = fit_residual(pairs[pairs["start_year"] != start])
        predicted = np.sqrt((slope_sd * left_out["horizon"]) ** 2 + left_out["economic_sd"] ** 2)
        slopes[str(start)] = slope_sd
        scores.append(np.abs(left_out["error"] / predicted).to_numpy())
    z = np.concatenate(scores)
    return {
        "pairs": len(z),
        "start_years": len(slopes),
        "slope_sd": slopes,
        "largest_z": float(z.max()),
        "inside_80": float((z <= 1.2815515655446004).mean()),
        "inside_90": float((z <= 1.6448536269514722).mean()),
    }


def estimate(
    series: Mapping[str, pd.Series] | None = None,
    errors: pd.DataFrame | None = None,
    economic: pd.DataFrame | None = None,
    periods: Mapping[str, tuple[int, int]] = PERIODS,
) -> StochasticModel:
    """Estimate every process and the correlations from the measured series (decision L-4.3).

    ``errors`` and ``economic`` give the rest (:func:`fit_residual`), by default from the files;
    ``periods`` replaces :data:`PERIODS` (sensitivity to the choice of the years).
    """
    deviations = deviations_of_the_past(
        series if series is not None else measured_series(), periods
    )
    processes, shocks = [], {}
    for name, (kind, form) in PROCESSES.items():
        if form == "residual":
            slope_sd, pairs = fit_residual(
                residual_pairs(
                    errors if errors is not None else past_errors(),
                    economic if economic is not None else economic_spread(),
                )
            )
            first, last = periods[name]
            processes.append(
                Process(
                    name, kind, 1.0, 0.0, 0.0, slope_sd, pairs, first, last, RESIDUAL_LAST_HORIZON
                )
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
    return StochasticModel(tuple(processes), correlation, pairs)


# --------------------------------------------------------------------------------------
# Simulation
# --------------------------------------------------------------------------------------


def draw(
    model: StochasticModel,
    steps: int,
    rng: np.random.Generator,
    only: tuple[str, ...] | None = None,
) -> dict[str, np.ndarray]:
    """Deviations of one run for the years after the base year, ``[step]`` per process.

    Parameters
    ----------
    model : StochasticModel
        The estimated processes.
    steps : int
        Number of years after the base year.
    rng : numpy.random.Generator
        The random numbers of this run.
    only : tuple of str, optional
        Draw only these processes; the others stay zero (test against the past, decision L-4.5).
        The random numbers are drawn for all, so a run stays the same whatever is chosen.
    """
    count = len(model.processes)
    shocks = rng.standard_normal((steps, count)) @ np.linalg.cholesky(model.correlation).T
    means = rng.standard_normal(count)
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
    wages; immigrations, emigrations and the calibration factor of the pensions (the rest) are
    multiplied by :math:`e^{x}`. With a deviation of the life expectancy the guard of decision
    A-3.8 is off (:data:`GUARD`).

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
    if RESIDUAL in deviations:
        factor = np.exp(np.concatenate([[0.0], deviations[RESIDUAL]]))
        values["pension_calibration"] = values["pension_calibration"] * factor
    if any(deviations[name].any() for name in LIFE_EXPECTANCY):
        _life_expectancy(parameters, values, deviations)
        values[GUARD] = np.full(len(parameters.years), np.inf)
    return replace(parameters, values=values)


LIFE_EXPECTANCY = ("life_expectancy_at_birth_men", "life_expectancy_at_birth_women")

GUARD = "life_expectancy_tolerance_after_steering"
"""The tolerance of the guard of decision A-3.8. A run of the simulation sets it to infinity: near
the lower limit of mortality the constant rates of decline cannot quite hold a large shift up to
2130, and dropping such runs would cut off one tail of the fan (decision L-4.2). The mortality of
the run is the one the model computes."""


def run_generators(seed: int, runs: int) -> list[np.random.Generator]:
    """One independent generator per run from one seed; run ``i`` is the same for any count."""
    return [np.random.default_rng(child) for child in np.random.SeedSequence(seed).spawn(runs)]


@dataclass(frozen=True)
class Simulation:
    """The quantities of every run.

    Attributes
    ----------
    years : numpy.ndarray
        The model years.
    values : dict of str to numpy.ndarray
        For each column of :data:`FAN_COLUMNS` and ``fund``: ``[run, year]``.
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
        Changed fields of the process of the rest.
    first_year : int or None
        First measured year of the AR(1) processes; ``None`` keeps :data:`PERIODS`.
    uncertain : bool
        Draw persistence and shock size of every process once per run from the uncertainty of
        their estimate: :math:`\varphi` normal with its standard error, within
        :data:`PHI_LIMITS`; :math:`\sigma^2` scaled by :math:`\nu / \chi^2_\nu`.
    from_measured : bool
        Start births and migration at the last measured level instead of the path of the scenario.
    """

    label: str
    residual: dict = field(default_factory=dict)
    first_year: int | None = None
    uncertain: bool = False
    from_measured: bool = False

    def model(self, model: StochasticModel) -> StochasticModel:
        """The processes of the variant, the same for every run."""
        if self.first_year is not None:
            ar1 = [name for name, (kind, _) in PROCESSES.items() if kind == "ar1"]
            changed = {
                name: (max(PERIODS[name][0], self.first_year), PERIODS[name][1]) for name in ar1
            }
            shorter = estimate(
                periods={**PERIODS, **changed}, economic=no_economic_spread(past_errors())
            )
            rest = next(process for process in model.processes if process.name == RESIDUAL)
            model = replace(
                shorter,
                processes=tuple(
                    rest if process.name == RESIDUAL else process for process in shorter.processes
                ),
            )
        return replace(
            model,
            processes=tuple(
                replace(process, **self.residual) if process.name == RESIDUAL else process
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
    if process.name == RESIDUAL:
        freedom = len(HINDCAST_STARTS) - 1  # the pairs of one start year are one course of events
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


HINDCAST_STARTS = (2015, 2017, 2019, 2021, 2023)
"""Start years of test b (decision V-3.1), from which the rest is estimated."""

VARIANTS: dict[str, Variant] = {
    "without_rest": Variant("ohne Rest", residual={"mean_sd": 0.0}),
    "rest_grows_to_2040": Variant("Rest wächst bis 2040 weiter", residual={"hold_after": 15}),
    "uncertain_estimates": Variant("Schätzwerte selbst unsicher", uncertain=True),
    "series_from_2000": Variant("Messreihen erst ab 2000", first_year=2000),
    "start_at_measured": Variant("Start beim Messwert 2025", from_measured=True),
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
    rows: dict[str, list[np.ndarray]] = {name: [] for name in (*FAN_COLUMNS, "fund", "expenditure")}
    failed = 0
    for done, rng in enumerate(run_generators(seed, runs), start=1):
        of_run = model if variant is None else variant.of_run(model, seed, done)
        deviations = draw(of_run, steps, rng, only)
        if variant is not None:
            deviations = variant.shifted(deviations, model, parameters)
        try:
            yearly = run(perturbed(parameters, deviations)).yearly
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


def empty_years(simulation: Simulation) -> np.ndarray:
    """First year with a negative fund in each run («Fonds leer»); ``NaN`` if it never is."""
    negative = simulation.values["fund"] < 0
    first = np.where(negative.any(axis=1), simulation.years[np.argmax(negative, axis=1)], np.nan)
    return first.astype(float)


def summary(simulation: Simulation) -> dict:
    """Percentiles per year, the distribution of «Fonds leer» and the probabilities per year.

    Returns
    -------
    dict
        ``runs``, ``failed``, ``percentiles`` (:data:`PERCENTILES`), ``fan`` (per column of
        :data:`FAN_COLUMNS`: one list per percentile, one value per year), ``below`` (per value of
        :data:`THRESHOLDS`: share of runs with the fund in percent of the expenditure below it,
        per year), ``empty`` (``never``: share of runs without a negative fund up to the last
        year; ``percentiles``: the years of «Fonds leer» at the percentiles 10, 50 and 90 among
        all runs, ``None`` where more runs stay positive; ``by_year``: share of runs empty first in
        each year).
    """
    runs = len(simulation.values["fund"])
    fan = {
        name: np.percentile(simulation.values[name], PERCENTILES, axis=0) for name in FAN_COLUMNS
    }
    ratio = simulation.values["fund_ratio"]
    first = empty_years(simulation)
    ordered = np.sort(np.where(np.isnan(first), np.inf, first))

    def year_at(share: float) -> int | None:
        value = ordered[min(runs - 1, math.ceil(share * runs) - 1)]
        return None if math.isinf(value) else int(value)

    return {
        "runs": runs,
        "failed": simulation.failed,
        "percentiles": list(PERCENTILES),
        "fan": {name: values.tolist() for name, values in fan.items()},
        "below": {
            f"{threshold:g}": (ratio < threshold).mean(axis=0).tolist() for threshold in THRESHOLDS
        },
        "empty": {
            "never": float(np.isnan(first).mean()),
            "percentiles": {f"{p}": year_at(p / 100) for p in (10, 50, 90)},
            "by_year": [float((first == year).mean()) for year in simulation.years],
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


def economic_spread_table(
    runs: int, model: StochasticModel, starts: tuple[int, ...] = HINDCAST_STARTS, seed: int = SEED
) -> pd.DataFrame:
    """How far wages, prices and return alone spread the past forecasts of the expenditure.

    The forecasts are those of :func:`hindcast_coverage`; only the processes of :data:`ECONOMIC`
    vary. The spread is the part of the past errors the simulation already has (decision L-4.3).

    Returns
    -------
    pandas.DataFrame
        ``start_year``, ``horizon``, ``economic_sd`` (standard deviation of the error of the
        expenditure at current prices, share).
    """
    from ahv_model.hindcast import errors, hindcast_inputs, load_plan, model_forecast

    plan = load_plan()
    rows = []
    for plan_run in plan.runs:
        if plan_run.start_year not in starts:
            continue
        parameters = hindcast_inputs(plan_run, plan, "later", last_year=plan.last_actual_year)
        steps = len(parameters.years) - 1
        collected: dict[int, list[float]] = {}
        for rng in run_generators(seed, runs):
            changed = perturbed(parameters, draw(model, steps, rng, ECONOMIC))
            table = errors(
                model_forecast(changed, plan_run.price_basis_year),
                plan_run.start_year,
                plan_run.price_basis_year,
                plan.last_actual_year,
            )
            table = table[
                (table["price_basis"] == "current") & (table["quantity"] == "expenditure")
            ]
            for horizon, error in zip(table["horizon"], table["error"], strict=True):
                collected.setdefault(int(horizon), []).append(float(error))
        rows += [
            (plan_run.start_year, horizon, round(float(np.std(values)), 8))
            for horizon, values in sorted(collected.items())
            if horizon <= RESIDUAL_LAST_HORIZON
        ]
    return pd.DataFrame(rows, columns=["start_year", "horizon", "economic_sd"])


def no_economic_spread(errors: pd.DataFrame) -> pd.DataFrame:
    """A spread of zero for every pair: to estimate the processes before the spread is known."""
    chosen = errors[errors["horizon"] <= RESIDUAL_LAST_HORIZON]
    pairs = chosen[["start_year", "horizon"]].drop_duplicates().reset_index(drop=True)
    return pairs.assign(economic_sd=0.0)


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
            "never": round(summary_["empty"]["never"], 3),
            "percentiles": summary_["empty"]["percentiles"],
            "by_year": rounded(summary_["empty"]["by_year"], 3),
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

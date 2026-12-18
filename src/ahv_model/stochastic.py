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
from dataclasses import dataclass, replace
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
}
"""The random quantities (decision L-4.2): kind of process and form of the deviation. ``level``
is the deviation in the unit of the quantity (shares for growth, inflation and return), around
the mean of the period; ``log_trend`` the deviation of the logarithm from its linear trend."""

PERIODS: dict[str, tuple[int, int]] = {
    "total_fertility_rate": (1980, 2025),
    "life_expectancy_at_birth_men": (1970, 2022),
    "life_expectancy_at_birth_women": (1970, 2022),
    "immigration": (1981, 2025),
    "emigration": (1981, 2025),
    "real_wage_growth": (1994, 2025),
    "inflation": (1994, 2025),
    "fund_real_return": (1994, 2025),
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


def deviations_of_the_past(series: Mapping[str, pd.Series]) -> dict[str, pd.Series]:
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
        first, last = PERIODS[name]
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


def estimate(series: Mapping[str, pd.Series] | None = None) -> StochasticModel:
    """Estimate every process and the correlations from the measured series (decision L-4.3)."""
    deviations = deviations_of_the_past(series if series is not None else measured_series())
    processes, shocks = [], {}
    for name, (kind, _) in PROCESSES.items():
        values = deviations[name]
        first, last = PERIODS[name]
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
    wages; immigrations and emigrations are multiplied by :math:`e^{x}`.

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
    add("fund_real_return", deviations["fund_real_return"])
    for name in ("immigration", "emigration"):
        values[name] = values[name] * np.exp(np.concatenate([[0.0], deviations[name]]))
    if any(deviations[name].any() for name in LIFE_EXPECTANCY):
        _life_expectancy(parameters, values, deviations)
    return replace(parameters, values=values)


LIFE_EXPECTANCY = ("life_expectancy_at_birth_men", "life_expectancy_at_birth_women")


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


def simulate(
    parameters: ResolvedParameters,
    runs: int = RUNS,
    seed: int = SEED,
    model: StochasticModel | None = None,
    progress: Callable[[int, int], bool] | None = None,
    only: tuple[str, ...] | None = None,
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

    Returns
    -------
    Simulation
        The quantities of every run that the model accepted.
    """
    model = model or estimate()
    steps = len(parameters.years) - 1
    rows: dict[str, list[np.ndarray]] = {name: [] for name in (*FAN_COLUMNS, "fund")}
    failed = 0
    for done, rng in enumerate(run_generators(seed, runs), start=1):
        try:
            yearly = run(perturbed(parameters, draw(model, steps, rng, only))).yearly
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

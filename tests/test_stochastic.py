"""Stochastic projection (decisions L-4.1 to L-4.5): reproducible, centred, checked file.

The large run (1000 runs per scenario) is not repeated here; it stands with its checksum in
``validation/prognosen/stochastik.json``. These tests recompute a small sample and check the file.
"""

import hashlib
import itertools
import json
import math

import numpy as np
import pandas as pd
import pytest

from ahv_model import stochastic, web_stochastic
from ahv_model.hindcast import errors_of_test_b, load_plan
from ahv_model.model import load_inputs, run


@pytest.fixture(scope="module")
def base():
    return load_inputs("base")


@pytest.fixture(scope="module")
def model() -> stochastic.StochasticModel:
    return stochastic.estimate()


@pytest.fixture(scope="module")
def result() -> dict:
    return json.loads(stochastic.RESULT_FILE.read_text(encoding="utf-8"))


def zero_deviations(parameters) -> dict[str, np.ndarray]:
    steps = len(parameters.years) - 1
    return {name: np.zeros(steps) for name in stochastic.PROCESSES}


def test_without_randomness_a_run_is_the_scenario(base) -> None:
    changed = stochastic.perturbed(base, zero_deviations(base))
    pd.testing.assert_frame_equal(run(changed).yearly, run(base).yearly, check_exact=True)


def test_the_base_case_stays_bit_for_bit(base, model) -> None:
    before = run(base).yearly
    copies = {name: values.copy() for name, values in base.values.items()}
    stochastic.simulate(base, runs=3, model=model)
    assert all(np.array_equal(base.values[name], copies[name], equal_nan=True) for name in copies)
    pd.testing.assert_frame_equal(run(base).yearly, before, check_exact=True)


def test_the_base_year_keeps_its_observed_values(base, model) -> None:
    rng = stochastic.run_generators(stochastic.SEED, 1)[0]
    changed = stochastic.perturbed(base, stochastic.draw(model, len(base.years) - 1, rng))
    for name in ("total_fertility_rate", "immigration", "inflation", "fund_real_return"):
        assert changed.values[name][0] == base.values[name][0]
        assert not np.array_equal(changed.values[name][1:], base.values[name][1:])


def test_the_same_seed_gives_the_same_runs_whatever_their_number(base, model) -> None:
    two = stochastic.simulate(base, runs=2, model=model)
    three = stochastic.simulate(base, runs=3, model=model)
    again = stochastic.simulate(base, runs=3, model=model)
    assert np.array_equal(three.values["fund_ratio"], again.values["fund_ratio"])
    assert np.array_equal(two.values["fund_ratio"], three.values["fund_ratio"][:2])
    other = stochastic.simulate(base, runs=2, seed=stochastic.SEED + 1, model=model)
    assert not np.array_equal(two.values["fund_ratio"], other.values["fund_ratio"])


def test_the_stored_file_matches_its_checksum(result) -> None:
    text = stochastic.RESULT_FILE.read_text(encoding="utf-8")
    digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
    line = stochastic.CHECKSUM_FILE.read_text(encoding="utf-8")
    assert line == f"{digest}  {stochastic.RESULT_FILE.name}\n"
    assert result["seed"] == stochastic.SEED
    assert result["runs"] == stochastic.RUNS


def test_the_fingerprint_of_the_file_can_be_recomputed(base, model, result) -> None:
    print_ = result["fingerprint"]
    sample = stochastic.simulate(base, runs=len(print_["fund_ratio"]), model=model)
    places = [list(base.years).index(year) for year in print_["years"]]
    assert sample.values["fund_ratio"][:, places] == pytest.approx(
        np.array(print_["fund_ratio"]), abs=1e-3
    )


def test_the_stored_estimates_are_those_of_the_measured_series(model, result) -> None:
    stored = {entry["name"]: entry for entry in result["processes"]}
    for process in model.processes:
        entry = stored[process.name]
        for key in ("phi", "sigma", "mean_sd"):
            assert entry[key] == pytest.approx(getattr(process, key), rel=1e-12, abs=1e-15)
    assert np.allclose(np.array(result["correlation"]), model.correlation, atol=1e-12)


def test_the_percentiles_are_ordered(result) -> None:
    for scenario in result["scenarios"].values():
        for column, fan in scenario["fan"].items():
            values = np.array(fan, dtype=float)
            assert values.shape == (len(stochastic.PERCENTILES), len(result["years"])), column
            assert (np.diff(values, axis=0) >= -1e-9).all(), column


def test_the_fan_widens_with_the_horizon(result) -> None:
    years = result["years"]
    fan = np.array(result["scenarios"]["base"]["fan"]["fund_ratio"])
    widths = [
        fan[-1, years.index(year)] - fan[0, years.index(year)]
        for year in (2027, 2030, 2040, 2050, 2070)
    ]
    assert all(later > earlier for earlier, later in itertools.pairwise(widths))
    assert fan[-1, 0] - fan[0, 0] == pytest.approx(0.0, abs=1e-9)  # the base year is measured


def test_the_median_lies_near_the_scenario(result) -> None:
    """Tolerance: three standard errors of a median of 1000 runs (decision L-4.5)."""
    years = result["years"]
    fan = np.array(result["scenarios"]["base"]["fan"]["fund_ratio"])
    quartiles = (stochastic.PERCENTILES.index(25), stochastic.PERCENTILES.index(75))
    for year, gap in result["median_gap"].items():
        place = years.index(int(year))
        spread = (fan[quartiles[1], place] - fan[quartiles[0], place]) / 1.349
        tolerance = 3 * math.sqrt(math.pi / 2) * spread / math.sqrt(result["runs"]) + 0.5
        assert abs(gap) <= tolerance, (year, gap, tolerance)


def test_the_fan_agrees_with_the_past_errors_under_the_law_of_today(result) -> None:
    """From horizon 2 to 8 (2027–2033) these errors are neither improbably large nor small (L-4.5).

    Horizon 1 is left out: the forecasts were made in the summer after their start year and knew
    half of it (decision V-3.2). The threshold of 5 percent was fixed before the run.
    """
    assert stochastic.COMPATIBLE == (0.025, 0.975)
    for column, lines in result["band_check"]["today"].items():
        assert len(lines) == 8, column
        for line in lines[1:]:
            assert line["compatible"], (column, line)


def test_the_comparisons_that_fail_are_those_the_decision_names(result) -> None:
    """The band V-5.1 has changes of the law in it; what fails there is named, not hidden (L-4.5)."""
    failed = {
        key: {
            (kind, column, line["year"])
            for kind, columns in result["band_check"].items()
            for column, lines in columns.items()
            for line in lines[1:]
            if not line[key]
        }
        for key in ("compatible", "compatible_10")
    }
    expected = {("v_5_1", "pay_as_you_go_share", year) for year in range(2027, 2034)}
    expected |= {("v_5_1", "fund_ratio", 2033)}
    assert failed == {"compatible": expected, "compatible_10": expected}


def test_the_check_would_notice_a_much_narrower_or_wider_fan(result) -> None:
    """Together the three quantities allow the width of the fan only from 0.95 to 1.25 times."""
    allowed = result["widths_the_check_allows"]["today"].values()
    assert max(low for low, _ in allowed) == pytest.approx(0.95)
    assert min(high for _, high in allowed) == pytest.approx(1.25)


def test_the_rest_leaves_out_what_the_economy_explains() -> None:
    """Errors 0.03 and 0.05 at horizons 1 and 2, economic spread 0.01 and 0.03: s² = (0.0009 −
    0.0001 + 0.0025 − 0.0009) / (1 + 4) = 0.00048. If the economy explains more than all, s = 0."""
    pairs = pd.DataFrame(
        {
            "start_year": [2015, 2015],
            "horizon": [1, 2],
            "error": [0.03, -0.05],
            "economic_sd": [0.01, 0.03],
        }
    )
    slope_sd, count = stochastic.fit_residual(pairs)
    assert slope_sd == pytest.approx(math.sqrt(0.00048))
    assert count == 2
    assert stochastic.fit_residual(pairs.assign(economic_sd=1.0))[0] == 0.0


def test_the_economic_spread_of_the_file_can_be_recomputed() -> None:
    """The two latest start years, with the 200 runs of the script (processes without the rest)."""
    errors = stochastic.past_errors()
    model = stochastic.estimate(errors=errors, economic=stochastic.no_economic_spread(errors))
    table = stochastic.economic_spread_table(200, model, starts=(2021, 2023))
    stored = stochastic.economic_spread().set_index(["start_year", "horizon"])["economic_sd"]
    assert len(table) == 6
    for start, horizon, spread in table.itertuples(index=False):
        assert spread == pytest.approx(stored.loc[(start, horizon)], rel=1e-4, abs=1e-7)


def test_the_rest_holds_for_start_years_it_was_not_estimated_from(result) -> None:
    """Left out one at a time, the errors of a start year fit the rest of the other four (L-4.5)."""
    pairs = stochastic.residual_pairs(stochastic.past_errors(), stochastic.economic_spread())
    check = stochastic.residual_out_of_sample(pairs)
    assert (check["pairs"], check["start_years"]) == (28, 5)
    assert check["largest_z"] < 2
    assert check["inside_80"] == pytest.approx(result["rest_out_of_sample"]["inside_80"], abs=1e-3)
    assert check["inside_80"] >= 0.7 and check["inside_90"] >= 0.9


def test_without_uncertainty_a_variant_is_the_fan_itself(base, model) -> None:
    same = stochastic.simulate(base, runs=2, model=model, variant=stochastic.Variant("gleich"))
    plain = stochastic.simulate(base, runs=2, model=model)
    assert np.array_equal(same.values["fund_ratio"], plain.values["fund_ratio"])


def test_the_variants_change_what_they_say(base, model) -> None:
    variants = stochastic.VARIANTS
    without = variants["without_rest"].model(model)
    assert next(p for p in without.processes if p.name == stochastic.RESIDUAL).mean_sd == 0
    later = variants["rest_grows_to_2040"].model(model)
    assert next(p for p in later.processes if p.name == stochastic.RESIDUAL).hold_after == 15
    shorter = variants["series_from_2000"].model(model)
    assert next(p for p in shorter.processes if p.name == "inflation").first_year == 2000
    uncertain = variants["uncertain_estimates"].of_run(model, stochastic.SEED, 1)
    again = variants["uncertain_estimates"].of_run(model, stochastic.SEED, 1)
    assert [p.phi for p in uncertain.processes] == [p.phi for p in again.processes]
    assert uncertain.processes[0].phi != model.processes[0].phi
    zero = zero_deviations(base)
    started = variants["start_at_measured"].shifted(zero, model, base)
    phi = model.processes[0].phi
    assert started["total_fertility_rate"][0] == pytest.approx((1.28001612 - 1.4) * phi, abs=1e-6)
    assert started["immigration"][0] > 0 and not started["inflation"].any()


def test_the_site_says_how_much_of_the_width_comes_from_past_errors(result) -> None:
    rest = web_stochastic.for_site(result)["rest"]
    assert rest["year"] == 2040
    assert rest["share"] == pytest.approx(0.51, abs=0.01)


def test_no_run_was_refused(result) -> None:
    assert all(scenario["failed"] == 0 for scenario in result["scenarios"].values())


def test_the_estimate_finds_a_known_ar1_process() -> None:
    rng = np.random.default_rng(1)
    x = np.zeros(4000)
    for t in range(1, len(x)):
        x[t] = 0.7 * x[t - 1] + 0.1 * rng.standard_normal()
    phi, phi_se, sigma, _ = stochastic.fit_ar1(pd.Series(x))
    assert phi == pytest.approx(0.7, abs=3 * phi_se)
    assert sigma == pytest.approx(0.1, rel=0.05)


def test_the_random_walk_ignores_shocks_that_reverse() -> None:
    rng = np.random.default_rng(2)
    walk = np.cumsum(0.2 + 0.15 * rng.standard_normal(3000))
    noisy = walk + 0.1 * rng.standard_normal(3000)  # a bad year followed by a good one
    sigma, _ = stochastic.fit_random_walk(pd.Series(noisy))
    # 5-year differences: sigma^2 + 2 * 0.1^2 / 5, close to the walk; yearly ones: sigma^2 + 2 * 0.1^2
    assert sigma == pytest.approx(0.15, rel=0.15)
    assert np.diff(noisy).std() > 1.25 * 0.15


def test_only_pairs_with_a_mechanism_are_correlated(model) -> None:
    matrix = model.correlation
    np.linalg.cholesky(matrix)
    names = model.names
    allowed = {frozenset(pair) for pair in stochastic.CORRELATED_PAIRS}
    for i, first in enumerate(names):
        for j, second in enumerate(names):
            if i != j and matrix[i, j] != 0:
                assert frozenset((first, second)) in allowed


def test_the_life_expectancy_keeps_its_deviation_after_2075(base) -> None:
    deviations = zero_deviations(base)
    steps = len(base.years) - 1
    for name in stochastic.LIFE_EXPECTANCY:
        deviations[name] = np.minimum(0.06 * np.arange(1, steps + 1), 3.0)  # 3 years from 2075 on
    result = run(stochastic.perturbed(base, deviations)).yearly
    reference = run(base).yearly
    years = list(base.years)
    for sex in ("men", "women"):
        column = f"life_expectancy_at_birth_{sex}"
        for year in (2050, 2075, 2100, 2130):
            gap = result[column].iloc[years.index(year)] - reference[column].iloc[years.index(year)]
            expected = min(0.06 * (year - years[0]), 3.0)
            assert gap == pytest.approx(expected, abs=0.6), (sex, year, gap)


def test_the_rest_grows_to_the_last_horizon_and_stays(model) -> None:
    rest = next(p for p in model.processes if p.name == stochastic.RESIDUAL)
    rng = stochastic.run_generators(stochastic.SEED, 1)[0]
    path = stochastic.draw(model, 20, rng)[stochastic.RESIDUAL]
    horizon = stochastic.RESIDUAL_LAST_HORIZON
    assert rest.sigma == 0 and rest.hold_after == horizon
    assert np.allclose(np.diff(path[:horizon]), path[0])
    assert np.allclose(path[horizon - 1 :], path[horizon - 1])


def test_the_file_of_past_errors_is_what_test_b_gives() -> None:
    table = errors_of_test_b(load_plan())
    expected = stochastic.past_errors_table_from(table)
    assert stochastic.ERRORS_FILE.read_text(encoding="utf-8") == stochastic.errors_csv(expected)


def test_the_site_carries_the_fan_of_every_official_scenario(result) -> None:
    site = web_stochastic.for_site(result)
    assert set(site["scenarios"]) == {"base", "low", "high"}
    assert site["browser_runs"] == stochastic.BROWSER_RUNS
    assert site["decisions"][0] == "L-4.1"
    for scenario in site["scenarios"].values():
        assert set(scenario["fan"]) == set(stochastic.FAN_COLUMNS)
        assert set(scenario["below"]) == {"0", "50"}


def test_the_browser_fan_is_the_simulation_with_the_stored_processes(base, result) -> None:
    site = web_stochastic.for_site(result)
    started = json.loads(
        web_stochastic.fan_start_json(
            json.dumps({"based_on": "base", "values": {}, "model": site["model"], "runs": 3})
        )
    )
    assert started == {"ok": True, "result": 3}
    assert json.loads(web_stochastic.fan_step_json(json.dumps({"count": 2})))["result"] == 2
    assert json.loads(web_stochastic.fan_step_json(json.dumps({"count": 5})))["result"] == 3
    browser = json.loads(web_stochastic.fan_result_json())["result"]
    model = stochastic.model_from_result(result)
    expected = stochastic.rounded_summary(
        stochastic.summary(stochastic.simulate(base, 3, model=model))
    )
    assert browser == json.loads(json.dumps(expected))

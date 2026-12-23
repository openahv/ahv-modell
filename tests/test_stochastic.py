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

from ahv_model import forecast_errors, stochastic, web_stochastic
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


def test_the_second_run_of_a_pair_mirrors_the_first(model) -> None:
    first, second, third = (
        stochastic.draw(model, 5, rng) for rng in stochastic.run_generators(stochastic.SEED, 3)
    )
    for name in stochastic.PROCESSES:
        assert np.allclose(first[name], -second[name], atol=1e-15), name
        assert not np.allclose(first[name], third[name]), name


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
    """Tolerance: three standard errors, from the means of the pairs, and 1 percent of the width of
    the 80 percent fan for rules that are not symmetric (decision L-4.5)."""
    years = result["years"]
    fan = np.array(result["scenarios"]["base"]["fan"]["fund_ratio"])
    low, high = (stochastic.PERCENTILES.index(percentile) for percentile in (10, 90))
    for year, gap in result["median_gap"].items():
        place = years.index(int(year))
        width = fan[high, place] - fan[low, place]
        tolerance = 3 * result["median_gap_se"][year] + 0.01 * width
        assert abs(gap) <= tolerance, (year, gap, tolerance)


def test_the_standard_error_of_mirrored_pairs_by_hand() -> None:
    """Pair means 0.5, 0.5, 0.5, 1.0: mean 0.625, spread 0.25, error 0.25 / 2 = 0.125. A last run
    without a partner is left out."""
    share = np.array([1.0, 0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0, 1.0])
    assert stochastic.pair_standard_error(share) == pytest.approx(0.125)
    # A run and its mirror image never lie on the same side of the middle: no error at all.
    assert stochastic.pair_standard_error(np.array([1.0, 0.0] * 10)) == 0.0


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
    """What fails is named, not hidden (L-4.5): at 5 percent nothing, at 10 percent the
    pay-as-you-go result of 2027 under the law of today, where the fan is rather wide."""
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
    expected = {
        "compatible": set(),
        "compatible_10": {("today", "pay_as_you_go_share", 2027)},
    }
    assert failed == expected


def test_the_check_would_notice_a_much_narrower_or_wider_fan(result) -> None:
    """Together the three quantities allow the width of the fan only from 0.75 to 1.10 times: the fan
    lies near the wide edge of what the past errors allow."""
    allowed = result["widths_the_check_allows"]["today"].values()
    assert max(low for low, _ in allowed) == pytest.approx(0.75)
    assert min(high for _, high in allowed) == pytest.approx(1.10)


def pairs_of(errors: dict[int, dict[int, float]]) -> pd.DataFrame:
    """Pairs of start year, horizon and error, as :func:`stochastic.residual_pairs` gives them."""
    return pd.DataFrame(
        [
            {"source": "bsv", "start_year": start, "horizon": horizon, "error": error}
            for start, by_horizon in errors.items()
            for horizon, error in by_horizon.items()
        ]
    )


def test_the_slope_of_a_rest_by_hand() -> None:
    """Errors 0.03 and −0.05 at horizons 1 and 2: s² = (0.0009 + 0.0025) / (1 + 4) = 0.00068."""
    pairs = pairs_of({2015: {1: 0.03, 2: -0.05, 3: 9.0}})
    slope_sd, count = stochastic.fit_residual(pairs, 2)
    assert slope_sd == pytest.approx(math.sqrt(0.00068))
    assert count == 2


def test_a_rest_grows_on_only_if_the_errors_do() -> None:
    """One percent per year up to year 8. Then 8 percent for ever, or one percent more a year."""
    first = {horizon: 0.01 * horizon for horizon in range(1, 9)}
    stays = {start: {**first, 9: 0.08, 16: 0.08} for start in (2004, 2007)}
    grows = {start: {**first, 9: 0.09, 16: 0.16} for start in (2004, 2007)}
    assert stochastic.growth_horizon(pairs_of(stays))["last_horizon"] == 8
    assert stochastic.growth_horizon(pairs_of(grows))["last_horizon"] == 16
    assert stochastic.growth_horizon(pairs_of({2004: first}))["last_horizon"] == 8


def test_the_pairs_need_two_start_years_and_leave_out_the_versions_in_between() -> None:
    table = pairs_of({2004: {1: 0.1, 2: 0.1}, 2007: {1: 0.1}, 2008: {1: 0.1, 2: 0.1}})
    table = table.assign(quantity="expenditure", used=table["start_year"] != 2008)
    pairs = stochastic.residual_pairs(table, "expenditure")
    assert set(pairs["start_year"]) == {2004, 2007} and set(pairs["horizon"]) == {1}


def test_the_rests_hold_what_the_decision_says(result, model) -> None:
    """Ten start years each; the pensions stop growing after 8 years, the contributions after 12."""
    report = stochastic.rest_report(stochastic.rest_errors())
    by_name = {process.name: process for process in model.processes}
    for name, (slope, years) in {
        "pension_level_residual": (0.0038, 8),
        "contribution_level_residual": (0.0092, 12),
    }.items():
        assert by_name[name].mean_sd == pytest.approx(slope, abs=5e-5)
        assert by_name[name].hold_after == report[name]["growth"]["last_horizon"] == years
        check = report[name]["out_of_sample"]
        assert check["start_years"] == stochastic.REST_START_YEARS
        assert check["inside_80"] >= 0.7 and check["inside_90"] >= 0.8
        assert result["rest"][name]["slope_sd"] == pytest.approx(by_name[name].mean_sd, abs=1e-5)
    # Too high expenditure and too low contributions came together: measured around zero, like the
    # size of the rests. Around the mean, without the common lean, little is left.
    first, second = (model.names.index(name) for name in stochastic.RESIDUALS)
    assert model.correlation[first, second] == pytest.approx(report["correlation"], abs=1e-12)
    assert -0.8 < report["correlation"] < -0.6
    assert abs(report["correlation_around_the_mean"]) < 0.4


def test_the_correlation_of_the_rests_by_hand() -> None:
    """Errors (0.03, −0.06) and (0.01, −0.01): −(0.0018 + 0.0001) / √(0.001 · 0.0037) = −0.98776.

    Around the mean the two pairs would give −1; a horizon without a partner does not count.
    """
    table = pd.concat(
        [
            pairs_of({2015: {1: 0.03}, 2017: {1: 0.01}, 2019: {1: 5.0}}).assign(
                quantity="expenditure"
            ),
            pairs_of({2015: {1: -0.06}, 2017: {1: -0.01}}).assign(quantity="contributions"),
        ]
    ).assign(used=True)
    assert stochastic.rest_correlation(table) == pytest.approx(-0.98776, abs=1e-5)


def test_the_two_rests_are_drawn_together(model) -> None:
    """Many draws: the slopes have the correlation of the past errors and keep their own size."""
    numbers = np.random.default_rng(1)
    drawn = [stochastic.draw(model, 1, numbers) for _ in range(4000)]
    slopes = np.array([[run_[name][0] for name in stochastic.RESIDUALS] for run_ in drawn])
    first, second = (model.names.index(name) for name in stochastic.RESIDUALS)
    expected = model.correlation[first, second]
    assert np.corrcoef(slopes.T)[0, 1] == pytest.approx(expected, abs=0.03)
    sizes = [model.processes[place].mean_sd for place in (first, second)]
    assert slopes.std(axis=0) == pytest.approx(sizes, rel=0.04)


def test_the_return_counts_only_the_money_that_is_invested() -> None:
    """Capital 1000, debt of the IV 200, contributions 400 of which 10 percent are tied up,
    pay-as-you-go result −40: invested 1000 − 200 − 40 − 20 = 740. Result 78 with 4 interest of the
    IV: 74 / 740 = 10 percent, at 2 percent inflation 1.10 / 1.02 − 1 = 7.843 percent."""
    series = {
        "inflation": pd.Series({2001: 2.0}),
        "capital": pd.Series({2000: 1000.0, 2001: 0.0}),
        "iv_debt": pd.Series({2000: 200.0, 2001: 0.0}),
        "iv_debt_interest": pd.Series({2000: 9.0, 2001: 4.0}),
        "contributions": pd.Series({2000: 400.0, 2001: 0.0}),
        "pay_as_you_go_result": pd.Series({2000: 0.0, 2001: -40.0}),
        "investment_result": pd.Series({2000: 0.0, 2001: 78.0}),
    }
    assert stochastic.fund_real_returns(series, 0.1).loc[2001] == pytest.approx(1.10 / 1.02 - 1)


def test_the_measured_return_is_close_to_the_one_compenswiss_publishes() -> None:
    """Net return of the investments: 2022 −12.85, 2024 7.33, 2025 6.34 percent (annual reports 2024
    and 2025). The measure of the simulation has no part in these numbers."""
    series = stochastic.measured_series()
    nominal = (1 + stochastic.fund_real_returns(series)) * (1 + series["inflation"] / 100) - 1
    for year, published in {2022: -0.1285, 2024: 0.0733, 2025: 0.0634}.items():
        assert nominal[year] == pytest.approx(published, abs=0.008), year


def test_the_file_behind_the_rests_can_be_recomputed() -> None:
    expected = stochastic.errors_csv(forecast_errors.forecast_errors_table())
    assert stochastic.REST_FILE.read_text(encoding="utf-8") == expected


def test_the_assumed_minimum_pension_by_hand() -> None:
    """Version 2008 of the BSV (last accounts 2007): the pension of 2007 is known, that of 2009 not.

    2009: 1105 francs times the mean of the wages (1.6 percent actual in 2007, 2.4 assumed for
    2008) and the prices (0.7 and 2.0 percent) = 1105 × (1.040384 + 1.02714) / 2 = 1142.31.
    """
    growth = forecast_errors.assumed_growth(2007, 2010)
    assert growth["wages"].loc[2007:].tolist() == pytest.approx([0.016, 0.024, 0.02, 0.025])
    assert growth["prices"].loc[2007:].tolist() == pytest.approx([0.007, 0.02, 0.013, 0.015])
    pension = forecast_errors.assumed_minimum_pension(2007, growth)
    assert pension.loc[[2007, 2008]].tolist() == [1105.0, 1105.0]
    assert pension.loc[2009] == pytest.approx(1142.307, abs=0.001)
    assert pension.loc[2010] == pension.loc[2009]


def test_an_error_of_the_bsv_by_hand() -> None:
    """Version 2008, year 2009: expenditure 35 525 million francs at the prices of 2008, 1.3 percent
    inflation, actual pension 1140 instead of 1142.31 francs, actual expenditure 35 787 million.
    Contributions 26 337 million, wages 2.0 and 2.1 instead of 2.4 and 2.0 percent."""
    table = forecast_errors.bsv_errors(2007).set_index(["quantity", "year"])
    nominal = 35525.05802 * 1.013
    published, corrected = (
        table.loc[("expenditure", 2009), name] for name in ("error_as_published", "error")
    )
    assert published == pytest.approx(nominal / 35786.6327 - 1, abs=1e-5)
    assert corrected == pytest.approx(nominal * 1140 / 1142.307 / 35786.6327 - 1, abs=1e-5)
    actual = forecast_errors._actual()
    wages = (1 + actual["wages"][2008]) * (1 + actual["wages"][2009]) / (1.024 * 1.02)
    expected = 26337 * 1.013 * wages / actual["contributions"][2009] - 1
    assert table.loc[("contributions", 2009), "error"] == pytest.approx(expected, abs=1e-9)


def test_rescaling_a_forecast_comes_close_to_running_it_again() -> None:
    """The way of the BSV versions, applied to the model from 2015, against the exact run.

    Both must stay within 0.1 percent up to horizon 8, small against the errors.
    """
    plan = load_plan()
    plan_run = plan.runs[0]
    then, exact = (
        run(forecast_errors._inputs(plan_run, plan, corrected), "actual").yearly
        for corrected in (False, True)
    )
    pensions = exact["minimum_pension"] / then["minimum_pension"]
    rescaled = then["expenditure"] * pensions
    gap = (rescaled / exact["expenditure"] - 1).loc[2016:2023]
    assert gap.abs().max() < 0.001


def test_the_versions_of_the_bsv_start_from_the_accounts() -> None:
    """The last actual year of every version is the account the BFS publishes (within 0.01 %)."""
    versions = forecast_errors._versions()
    starts = versions[versions["scenario"] == "actual"]
    assert len(starts) == 2 * 9
    actual = forecast_errors._actual()
    for quantity, year, value in zip(
        starts["quantity"], starts["year"], starts["value"], strict=True
    ):
        assert value == pytest.approx(actual[quantity][year], rel=1e-4), (quantity, year)


def test_without_uncertainty_a_variant_is_the_fan_itself(base, model) -> None:
    same = stochastic.simulate(base, runs=2, model=model, variant=stochastic.Variant("gleich"))
    plain = stochastic.simulate(base, runs=2, model=model)
    assert np.array_equal(same.values["fund_ratio"], plain.values["fund_ratio"])


def test_the_variants_change_what_they_say(base, model) -> None:
    variants = stochastic.VARIANTS
    without = variants["without_rest"].model(model)
    assert [p.mean_sd for p in without.processes if p.name in stochastic.RESIDUALS] == [0, 0]
    stops = variants["rest_stops_in_2033"].model(model)
    assert [p.hold_after for p in stops.processes if p.name in stochastic.RESIDUALS] == [8, 8]
    of_model = variants["rest_from_model"].model(model)
    slopes = [p.mean_sd for p in of_model.processes if p.name in stochastic.RESIDUALS]
    assert slopes == pytest.approx([0.0051, 0.0070], abs=5e-5)
    assert of_model.processes[0] == model.processes[0]
    then = {process.name: process for process in variants["known_in_2015"].model(model).processes}
    assert max(process.last_year for process in then.values()) == 2015
    slopes = [then[name].mean_sd for name in stochastic.RESIDUALS]
    assert slopes == pytest.approx([0.0029, 0.0120], abs=5e-5)
    shorter = variants["series_from_2000"].model(model)
    assert next(p for p in shorter.processes if p.name == "inflation").first_year == 2000
    uncertain = variants["uncertain_estimates"].of_run(model, stochastic.SEED, 1)
    again = variants["uncertain_estimates"].of_run(model, stochastic.SEED, 1)
    assert [p.phi for p in uncertain.processes] == [p.phi for p in again.processes]
    assert uncertain.processes[0].phi != model.processes[0].phi
    drawn = stochastic.draw(model, len(base.years) - 1, stochastic.run_generators(1, 1)[0])
    fixed = variants["fixed_debt_interest"].changed(base, drawn).values
    assert np.array_equal(fixed["fund_debt_real_interest"], base.values["fund_debt_real_interest"])
    assert not np.array_equal(fixed["fund_real_return"], base.values["fund_real_return"])
    zero = zero_deviations(base)
    started = variants["start_at_measured"].shifted(zero, model, base)
    phi = model.processes[0].phi
    assert started["total_fertility_rate"][0] == pytest.approx((1.28001612 - 1.4) * phi, abs=1e-6)
    assert started["immigration"][0] > 0 and not started["inflation"].any()


def test_the_site_says_how_much_of_the_width_comes_from_past_errors(result) -> None:
    rest = web_stochastic.for_site(result)["rest"]
    assert rest["year"] == 2040
    assert rest["share"] == pytest.approx(0.69, abs=0.01)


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
    allowed.add(frozenset(stochastic.RESIDUALS))  # measured with the size of the rests (L-4.3)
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


@pytest.mark.parametrize("name", list(stochastic.RESIDUALS))
def test_a_rest_grows_to_its_last_horizon_and_stays(model, name: str) -> None:
    rest = next(p for p in model.processes if p.name == name)
    rng = stochastic.run_generators(stochastic.SEED, 1)[0]
    path = stochastic.draw(model, 20, rng)[name]
    horizon = rest.hold_after
    assert rest.sigma == 0 and horizon is not None
    assert np.allclose(np.diff(path[:horizon]), path[0])
    assert np.allclose(path[horizon - 1 :], path[horizon - 1])


def test_each_rest_moves_its_own_side(base) -> None:
    """One percent more contributions leaves the pensions alone, and the other way round."""
    before = run(base).yearly
    for name, moved, kept in (
        ("contribution_level_residual", "contributions", "ordinary_pensions"),
        ("pension_level_residual", "ordinary_pensions", "contributions"),
    ):
        deviations = zero_deviations(base)
        deviations[name] = np.full(len(base.years) - 1, math.log(1.01))
        after = run(stochastic.perturbed(base, deviations)).yearly
        assert after[moved].iloc[0] == before[moved].iloc[0]  # the base year is measured
        assert np.allclose(after[moved].iloc[1:] / before[moved].iloc[1:], 1.01, rtol=1e-3)
        assert np.allclose(after[kept], before[kept])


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

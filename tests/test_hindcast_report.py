"""The test against the past in the method report: its statements hold for the run, its side
calculations are current, its tables show what they say."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from ahv_model.back_calculation import CALIBRATION_BAND
from ahv_model.docs_hindcast import (
    HindcastData,
    compute_hindcast_data,
    decomposition_cells_table,
    missed_cells,
    plan_table,
    side_calculations,
    swiss_date,
    unjudged_horizons,
    unjudged_statistics_table,
)
from ahv_model.docs_hindcast import (
    test_c_table as c_table,
)
from ahv_model.hindcast import ThresholdResult, error_statistics, load_plan
from tests.helpers import load_script


@pytest.fixture(scope="module")
def data() -> HindcastData:
    return compute_hindcast_data()


def by_id(results: list[ThresholdResult]) -> dict[str, ThresholdResult]:
    return {result.threshold.id: result for result in results}


def test_side_calculations_are_current() -> None:
    """``validation/vergangenheit_nebenrechnungen.yaml`` is what the script computes now."""
    script = load_script("vergangenheit_nebenrechnungen")
    assert script.main(["--check"]) == 0


def test_statements_of_the_chapter_hold_for_the_run_of_the_plan(data: HindcastData) -> None:
    """The sentences of the chapter that say more than a variable can."""
    of_plan = by_id(data.thresholds)
    assert not of_plan["b1"].passed and of_plan["b2"].passed and of_plan["b3"].passed
    # «b3 ist knapp erfüllt»: the room at the horizon 5 is less than a tenth of a point, the other
    # horizons have more. Until version 1.0 b3 was missed there (3.67 percent; Entscheid V-3.12).
    rows = of_plan["b3"].rows.set_index("horizon")
    room = rows["limit"] - rows["model"]
    assert 0 < room[5] < 0.001
    assert (room.drop(5) > 0.008).all()
    # «Die Trends machen bei b3 viel aus»: with those of the base case the error is smaller.
    trends = by_id(data.thresholds_trends_2026)["b3"]
    assert trends.passed
    assert trends.rows.set_index("horizon")["model"][5] < rows["model"][5] - 0.004
    # With the rule of the base case b1 stays missed, b3 holds, closest at the horizon 10; c2 holds.
    beside = by_id(data.thresholds_base_rule)
    assert not beside["b1"].passed and beside["b3"].passed
    own = beside["b3"].rows.set_index("horizon")
    assert (own["limit"] - own["model"]).idxmin() == 10
    assert data.test_c_base_rule.checks["expenditure_closer_to_corrected"]
    # «Bevölkerung, in den Läufen ab 2015 und 2017 der grösste Teil» (expenditure, last year).
    parts = data.decomposition
    chosen = parts[
        (parts["kind"] == "step")
        & (parts["price_basis"] == "vintage")
        & (parts["quantity"] == "expenditure")
        & (parts["year"] == data.plan.last_actual_year)
    ]
    for start in (2015, 2017):
        lines = chosen[chosen["start_year"] == start].set_index("component")["error"]
        assert lines.idxmax() == "population"
    # «Die Regel senkt die Ausgaben in den Läufen ab 2017, 2019, 2021 und 2023 und hebt sie beim
    # Start 2015» (Unklarheiten, Überleitung, Punkt 5).
    rest = parts[
        (parts["kind"] == "rest")
        & (parts["component"] == "minimum_pension")
        & (parts["price_basis"] == "vintage")
        & (parts["quantity"] == "expenditure")
        & (parts["year"] == data.plan.last_actual_year)
    ].set_index("start_year")["error"]
    assert rest[2015] > 0
    assert (rest[[2017, 2019, 2021, 2023]] < 0).all()


def test_statements_on_the_side_calculations_hold() -> None:
    """Sentences of the chapter on the side calculations that are no variable."""
    side = side_calculations()
    # «Um 10 Prozent höher ändert er die Ausgaben nicht» (share of the men).
    assert side["share_men_expenditure"][0] == 0
    # «b1 bleibt in jedem dieser Fälle verfehlt»; «Mit den Faktoren des Startjahres blieben b2 … und
    # b3 beim Horizont 5 erfüllt».
    for key in ("start_factors", "no_factors", "lag_0", "lag_2", "rounding_1"):
        assert side[f"{key}_b1_outside"][0] > 0
    assert abs(side["start_factors_b2_largest"][0]) <= 0.03
    # «Das Urteil zu b3 ist also nicht robust gegen die Regel der Minimalrente».
    assert side["rule_b3_missed"][0] == 0
    assert [side[f"{key}_b3_missed"][0] for key in ("lag_0", "lag_2", "rounding_1")] == [2, 0, 1]
    # «… liegen die Renten in der Rückrechnung ab 2015 unter der Rechnung».
    for key in ("drift_2025_factor", "drift_start_factor"):
        assert side[f"{key}_most"][0] < 0
    # K5 (Unklarheiten, «Prüfschwelle K5 verletzt»): with the income of the model the ratio of the
    # contributions leaves the band in most points, with the observed income it stays inside.
    # Entscheid V-1.4, Teilregel 5: at least 90 percent within the band, slope at most 0.05 points.
    for name, holds in (("pension", True), ("contribution", False)):
        share = side[f"k5_{name}_within"][0] / side[f"k5_{name}_points"][0]
        slope = abs(side[f"k5_{name}_slope"][0]) * 100
        assert (share >= 0.9 and slope <= 0.05) is holds
    assert side["k5_contribution_observed_gap"][0] < CALIBRATION_BAND / 100
    # Strukturfaktor (Unklarheiten, «Annahmen der Eingaben von damals»): the alternatives keep the
    # verdicts and the errors of the expenditure.
    for key in ("structure_none", "structure_base"):
        assert side[f"{key}_b1_outside"][0] == side["rule_b1_outside"][0]
        assert side[f"{key}_b2_outside"][0] == 0
        assert side[f"{key}_b3_missed"][0] == side["rule_b3_missed"][0]
    # «in beiden Fällen»: one value of b3 at horizon 5 for both alternatives.
    assert side["structure_none_b3_h5_model"][0] == side["structure_base_b3_h5_model"][0]


def test_cells_cover_every_missed_threshold(data: HindcastData) -> None:
    """Every error outside b1 and, because b3 holds at every horizon, the errors of the one closest
    to its limit, the horizon 5 (Entscheid V-3.13)."""
    cells = missed_cells(data.thresholds)
    b1 = by_id(data.thresholds)["b1"].rows
    outside = {(int(s), int(y)) for s, y in b1[~b1["within"]][["start_year", "year"]].to_numpy()}
    assert {cell for cell, ids in cells.items() if "b1" in ids} == outside
    b3 = {cell for cell, ids in cells.items() if "b3" in ids}
    assert b3 == {(2015, 2020), (2017, 2022), (2019, 2024)}
    table = decomposition_cells_table(data)
    header = table.splitlines()[0]
    assert header.count("Start ") == len(cells)


def test_parts_of_a_cell_add_up_to_its_error(data: HindcastData) -> None:
    """(i) = law + (ii), and (ii) = the sum of the parts from the population on."""
    parts = data.decomposition
    chosen = parts[
        (parts["kind"] != "single")
        & (parts["price_basis"] == "vintage")
        & (parts["quantity"] == "expenditure")
    ]
    errors = data.errors[
        (data.errors["source"] == "model")
        & (data.errors["price_basis"] == "vintage")
        & (data.errors["quantity"] == "expenditure")
    ].set_index(["law", "start_year", "year"])["error"]
    for start, year in missed_cells(data.thresholds):
        lines = chosen[(chosen["start_year"] == start) & (chosen["year"] == year)]
        line = lines.set_index("component")["error"]
        later = line.drop(["total", "law"]).sum()
        assert later == pytest.approx(errors[("later", start, year)], abs=1e-12)
        assert line["total"] == pytest.approx(errors[("then", start, year)], abs=1e-12)


def test_test_c_shows_every_year_and_the_growth(data: HindcastData) -> None:
    table = c_table(data.test_c)
    years = [int(y) for y in data.test_c.expenditure.index]
    rows = [line for line in table.splitlines() if line.startswith("| 20")]
    assert [int(line.split("|")[1]) for line in rows] == years
    assert "Wachstum 2033–2040" in table


def test_plan_table_names_the_cut_off_date_of_the_knowledge() -> None:
    plan = load_plan()
    table = plan_table(plan)
    for run in plan.runs:
        assert swiss_date(run.knowledge) in table
    assert swiss_date("2024-05-22") == "22.5.2024"
    assert "Test c (2023)" in table


def test_closest_error_inside_b1_is_named(data: HindcastData) -> None:
    rows = by_id(data.thresholds)["b1"].rows
    inside = rows[rows["within"]]
    room = (inside["limit"] - inside["error"].abs()).to_numpy()
    closest = inside.iloc[int(np.argmin(room))]
    assert (int(closest["start_year"]), int(closest["year"])) == (2015, 2020)
    assert isinstance(rows, pd.DataFrame)


def test_the_run_of_the_plan_gives_its_verdicts(data: HindcastData) -> None:
    """The verdicts stand for the run of the plan (Entscheid V-3.12).

    Its key numbers and those of the run with the rule of the base case are held here, so that a
    change of the mechanics cannot change the verdicts of the chapter without notice.
    """
    of_plan, beside = by_id(data.thresholds), by_id(data.thresholds_base_rule)
    for results, outside, largest in ((of_plan, 7, 0.0680), (beside, 5, 0.0764)):
        rows = results["b1"].rows
        assert int((~rows["within"]).sum()) == outside
        assert float(rows["error"].abs().max()) == pytest.approx(largest, abs=5e-5)
    rows = of_plan["b3"].rows
    model = rows[rows["horizon"] == 5]["model"].to_numpy(dtype=float)
    assert model[0] == pytest.approx(0.0349, abs=5e-5)
    assert float(data.test_c.checks["expenditure_last_year"]) == pytest.approx(74_784, abs=0.5)
    level = float(data.test_c_base_rule.checks["expenditure_last_year"])
    assert level == pytest.approx(75_780, abs=0.5)


def test_more_statements_of_the_chapter_hold(data: HindcastData) -> None:
    """Sentences of the chapter that name a verdict or a direction without a variable."""
    checks = data.test_c.checks
    # «c2 Ergebnis: erfüllt» (run of the plan) and the variants closer to the corrected version.
    assert checks["expenditure_closer_to_corrected"] and checks["growth_closer_to_corrected"]
    last = data.test_c.expenditure.iloc[-1]
    for column in ("model", "thirteenth_mechanics", "wage_after_2028", "trends_2026"):
        assert last[column] < last["corrected"] < last["before_correction"]
    # «b1 bliebe verfehlt» with the trends of the base case.
    assert not by_id(data.thresholds_trends_2026)["b1"].passed
    parts = data.decomposition
    steps = parts[
        (parts["kind"] == "step")
        & (parts["price_basis"] == "vintage")
        & (parts["quantity"] == "expenditure")
    ].set_index(["start_year", "year", "component"])["error"]
    # «Beim Start 2019 trägt die Teuerung 2022 bis 2024 nach oben bei, 2025 nach unten».
    assert all(steps[(2019, year, "inflation")] > 0 for year in (2022, 2023, 2024))
    assert steps[(2019, data.plan.last_actual_year, "inflation")] < 0
    # «Bevölkerung … in den früheren Jahren dieser Läufe weniger» (starts 2015 and 2017).
    for start in (2015, 2017):
        population = steps.xs((start, "population"), level=("start_year", "component"))
        assert population.idxmax() == data.plan.last_actual_year
    # «Das BSV überschätzt die Ausgaben … ebenfalls, bis Horizont 5 etwas weniger».
    statistics = data.statistics[
        (data.statistics["quantity"] == "expenditure")
        & (data.statistics["price_basis"] == "vintage")
    ].set_index(["source", "law", "horizon"])["mean"]
    for horizon in (1, 3, 5):
        assert statistics[("bsv", "then", horizon)] < statistics[("model", "later", horizon)]
    # «Mit den Faktoren des Startjahres … b3 beim Horizont 5 erfüllt, b3 noch knapper».
    rows = by_id(data.thresholds)["b3"].rows
    model, limit = rows[rows["horizon"] == 5][["model", "limit"]].to_numpy(dtype=float)[0]
    assert model < side_calculations()["start_factors_b3_h5_model"][0] < limit


def test_without_threshold_the_model_misses_the_expenditure_more_than_the_bsv(
    data: HindcastData,
) -> None:
    """Unklarheiten, «Horizonte ohne Schwelle»: at the horizons 6 to 9 the mean absolute error of
    the expenditure lies above the BSV's, under both laws."""
    horizons = unjudged_horizons(data.plan)
    assert horizons == (6, 7, 8, 9)
    statistics = error_statistics(data.errors, horizons)
    chosen = statistics[
        (statistics["quantity"] == "expenditure") & (statistics["price_basis"] == "vintage")
    ].set_index(["source", "law", "horizon"])["mean_absolute"]
    for horizon in horizons:
        for law in ("then", "later"):
            assert chosen[("model", law, horizon)] > chosen[("bsv", "then", horizon)]
    assert "Horizont 9" in unjudged_statistics_table(data)

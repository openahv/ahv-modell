"""Uncertain assumptions with a second value (Entscheid L-3.6)."""

import csv
import re
import sys
from dataclasses import replace
from functools import cache
from itertools import pairwise

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths, web_assumptions, web_export
from ahv_model.assumptions import PREFIX, AssumptionSet, load_assumptions, overrides_of
from ahv_model.benefits.other_expenditure import later_onset
from ahv_model.labour.income import personal_contribution_factor
from ahv_model.model import run
from ahv_model.parameters import Override, ParameterError, evaluate, load_scenario, resolve
from ahv_model.px import read_px
from ahv_model.yaml_io import read_yaml

sys.path.insert(0, str(paths.REPO_ROOT / "scripts"))

NEW_PARAMETERS = {
    "personal_contribution_share",
    "personal_contribution_link_year",
    "personal_contribution_growth",
    "labour_volume_deviation",
    "helplessness_onset_shift",
}


def content() -> AssumptionSet:
    return web_export.inputs().assumptions


ALTERNATIVES = [(key, name) for key, a in content().assumptions.items() for name in a.alternatives]


@cache
def yearly(*settings: tuple[str, str]) -> pd.DataFrame:
    values = {PREFIX + key: name for key, name in settings}
    return run(web_export.resolved_settings("base", values)).yearly


@cache
def site() -> dict:
    return web_assumptions.for_site()


def effect(key: str, name: str, year: int = 2070) -> float:
    difference = yearly((key, name))["fund_ratio"] - yearly()["fund_ratio"]
    return float(difference[year])


# --------------------------------------------------------------------------------------
# The base case and the settings
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize("based_on", ["base", "low", "high"])
def test_the_new_parameters_change_nothing_by_themselves(based_on: str) -> None:
    """The factors are exactly 1: the official runs stay bit for bit the same."""
    resolved = web_export.resolved_settings(based_on, {})
    without = {
        "personal_contribution_share": 0.0,
        "personal_contribution_growth": 0.05,
        "labour_volume_deviation": 0.0,
        "helplessness_onset_shift": 0.0,
    }
    values = {k: np.full(len(resolved.years), v) for k, v in without.items()}
    other = replace(resolved, values={**resolved.values, **values})
    pd.testing.assert_frame_equal(run(resolved).yearly, run(other).yearly, check_exact=True)


@pytest.mark.parametrize(("key", "name"), ALTERNATIVES)
def test_every_alternative_changes_the_fund_and_nothing_before_the_projection(
    key: str, name: str
) -> None:
    changed, base = yearly((key, name)), yearly()
    assert abs(effect(key, name)) > 1
    assert changed.loc[2025, "fund"] == base.loc[2025, "fund"]


def test_an_alternative_goes_with_a_reform_and_the_own_slider_wins() -> None:
    reform = {"vat_ahv_standard_rate_points": {"reform": {"value": 2.4, "start": 2030}}}
    key = PREFIX + "schuldzins"
    both = web_export.resolved_settings("base", {**reform, key: "bund"})
    assert both.at_start("fund_debt_real_interest") == 0.014
    assert both["vat_ahv_standard_rate_points"][10] == 2.4
    own = web_export.resolved_settings("base", {key: "bund", "fund_debt_real_interest": 0.03})
    assert own.at_start("fund_debt_real_interest") == 0.03


def test_each_assumption_is_a_lever_of_its_own_in_the_effects() -> None:
    values = {PREFIX + "pflege": "ganz", PREFIX + "schuldzins": "bund"}
    result = web_export.effects("base", values)
    assert [lever["id"] for lever in result["levers"]] == list(values)


def test_the_scenario_file_gives_the_same_run(tmp_path) -> None:
    data = web_export.inputs()
    values = {PREFIX + "bevoelkerung": "eurostat", PREFIX + "stellen_2026": "bund_dezember"}
    file = tmp_path / "eigene_einstellungen.yaml"
    file.write_text(web_export.scenario_file("base", values), encoding="utf-8")
    scenario = load_scenario(file, data.parameter_set, data.sources)
    own = web_export.slider_scenario(data.parameter_set, "base", values)
    assert own is not None and set(scenario.overrides) == set(own.overrides)
    years = data.parameter_set.years.as_array()
    for name, override in scenario.overrides.items():
        assert (evaluate(override.spec, years) == evaluate(own.overrides[name].spec, years)).all()


@pytest.mark.parametrize(
    ("based_on", "key", "value", "code"),
    [
        ("base", "nichts", "lang", "unknown_assumption"),
        ("base", "neue_renten", "nichts", "unknown_alternative"),
        ("base", "neue_renten", 1.0, "unknown_alternative"),
        ("base", "neue_renten", {"support": 1}, "unknown_alternative"),
        ("low", "bevoelkerung", "eurostat", "assumption_base_only"),
        ("low", "strukturfaktor", "tiefer", "assumption_base_only"),
        ("high", "strukturfaktor", "tiefer", "assumption_base_only"),
    ],
)
def test_a_wrong_setting_is_named(based_on: str, key: str, value: object, code: str) -> None:
    parameter_set = web_export.inputs().parameter_set
    settings = {PREFIX + key: value}
    problems = web_export.slider_problems(parameter_set, based_on, settings)  # pyright: ignore[reportArgumentType]
    assert problems == [{"code": code, "parameter": PREFIX + key}]


def test_an_alternative_to_a_value_of_low_or_high_is_for_the_base_only() -> None:
    """With «BFS tief» the structural factor after 2040 is 0.044 percent. The «lower» 0.3 percent is
    higher there and lifted the fund of 2070 by 89 points, while the card said it lowers it."""
    inputs = web_export.inputs()
    values = {
        name: resolve(inputs.parameter_set, name, inputs.tables).values
        for name in web_export.OFFICIAL
    }
    differs = {
        key
        for key, one in inputs.assumptions.assumptions.items()
        for alternative in one.alternatives.values()
        for name in alternative
        if any((values[s][name] != values["base"][name]).any() for s in ("low", "high"))
    }
    assert {"strukturfaktor", "bevoelkerung"} <= differs
    only = {key for key, one in inputs.assumptions.assumptions.items() if one.base_only}
    assert differs <= only


# --------------------------------------------------------------------------------------
# The file
# --------------------------------------------------------------------------------------


def test_a_file_that_counts_twice_or_shares_a_parameter_is_refused(tmp_path) -> None:
    data = web_export.inputs()
    text = paths.ASSUMPTIONS_FILE.read_text(encoding="utf-8")
    file = tmp_path / "assumptions.yaml"
    file.write_text(
        text.replace("    strukturfaktor: tiefer\n", "    strukturfaktor: tiefer\n    selbststaendige: eigener_weg\n"),
        encoding="utf-8",
    )  # fmt: skip
    with pytest.raises(ParameterError, match="zählt doppelt"):
        load_assumptions(file, data.parameter_set, data.sources)
    file.write_text(
        text.replace("other_revenue_income_link_year:", "fund_debt_real_interest:").replace(
            "value: 2131", "value: 0.01"
        ),
        encoding="utf-8",
    )
    with pytest.raises(ParameterError, match="gehört zu zwei Annahmen"):
        load_assumptions(file, data.parameter_set, data.sources)


def test_the_selection_is_neutral_and_the_runs_together_are_complete() -> None:
    """Both directions are there, and each run together holds every alternative of its direction."""
    effects = {(key, name): effect(key, name) for key, name in ALTERNATIVES}
    assert min(sum(e > 0 for e in effects.values()), sum(e < 0 for e in effects.values())) >= 4
    assumptions = content().assumptions
    for run_name, sign in (("vorsichtig", -1), ("guenstig", 1)):
        chosen = content().together[run_name]
        assert all(sign * effects[item] > 0 for item in chosen.items())
        counted = {assumptions[key].overlap or key for key in chosen}
        wanted = {assumptions[k].overlap or k for (k, _), e in effects.items() if sign * e > 1.9}
        assert counted == wanted
        for key, name in chosen.items():
            others = [effects[key, n] for n in assumptions[key].alternatives]
            assert effects[key, name] == (max if sign > 0 else min)(others)


def test_the_export_is_ordered_and_nothing_is_added_up() -> None:
    entries = site()["assumptions"]
    sizes = [max(abs(a["effect"]["2070"]) for a in entry["alternatives"]) for entry in entries]
    assert sizes == sorted(sizes, reverse=True)
    assert [entry["large"] for entry in entries] == [size >= 5 for size in sizes]
    for together in site()["together"]:
        single = sum(effect(*item) for item in content().together[together["id"]].items())
        assert abs(together["effect"]["2070"] - single) > 0.5
    for entry in entries:
        assert entry["sources"] and all(a["sources"] for a in entry["alternatives"])


def test_the_table_of_the_decision_is_the_run() -> None:
    from unsichere_annahmen import table  # pyright: ignore[reportMissingImports]

    page = paths.DOCS_DIR / "entscheidungen" / "L-3-sensitivitaet-und-unsicherheit.md"
    assert table() in page.read_text(encoding="utf-8"), (
        "uv run python scripts/unsichere_annahmen.py"
    )


# --------------------------------------------------------------------------------------
# The values, from their sources
# --------------------------------------------------------------------------------------


def override(key: str, name: str, parameter_id: str) -> Override:
    return content().assumptions[key].alternatives[name][parameter_id]


def path_of(key: str, name: str, parameter_id: str) -> dict[int, float]:
    path = override(key, name, parameter_id).path
    assert path is not None
    return dict(path)


@pytest.mark.parametrize(("name", "first"), [("lang", 2001), ("kurz", 2022)])
def test_the_trend_of_the_new_pensions(name: str, first: int) -> None:
    folder = paths.RAW_DATA_DIR / "bfs_ahv_renten_alter"
    cube = read_px(next(folder.glob("*.px")))
    minimum = {2001: 1030, 2022: 1195, 2025: 1260}  # Franken pro Monat
    for sex, parameter_id in (
        ("Mann", "new_pension_trend_men"),
        ("Frau", "new_pension_trend_women"),
    ):
        level = {
            year: cube.select(
                {
                    "Beobachtungseinheit": "Renten-Mittelwert in Franken",
                    "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total",
                    "Geschlecht": sex,
                    "Alter": "65 Jahre",
                    "Jahr": str(year),
                }
            )
            / minimum[year]
            for year in (first, 2025)
        }
        trend = (level[2025] - level[first]) / (2025 - first)
        assert override("neue_renten", name, parameter_id).value == round(float(trend), 4)


@cache
def growth_of_the_year() -> dict[int, float]:
    """Growth of the full-time jobs in the mean of the year in the base case, share per year."""
    volume = yearly()[["labour_volume_of_year_men", "labour_volume_of_year_women"]].sum(axis=1)
    return (volume / volume.shift() - 1).iloc[1:].to_dict()


@pytest.mark.parametrize(
    ("name", "forecast"),
    [
        ("bund_dezember", {2026: 0.015, 2027: 0.012, 2028: 0.010}),
        ("bund_dezember_voruebergehend", {2026: 0.015, 2027: 0.012, 2028: 0.010}),
        ("bsv", {2026: 0.008, 2027: 0.006}),
    ],
)
def test_the_jobs_grow_like_the_forecast(name: str, forecast: dict[int, float]) -> None:
    """@eq-stellen-abstand; changes with the population or the participation of the base case."""
    path = path_of("stellen_2026", name, "labour_volume_deviation")
    level = 1.0
    for year, growth in forecast.items():
        level *= (1 + growth) / (1 + growth_of_the_year()[year])
        assert path[year] == round(level - 1, 5)
    assert path[2025] == 0 and (max(path) == max(forecast) or path[2031] == 0)


def test_the_wages_of_december_follow_the_published_nominal_growth() -> None:
    nominal = {2026: 0.007, 2027: 0.010, 2028: 0.013, 2029: 0.014, 2030: 0.015}
    prices = path_of("stellen_2026", "bund_dezember", "inflation")
    real = path_of("stellen_2026", "bund_dezember", "real_wage_growth")
    for year, growth in nominal.items():
        assert (1 + prices[year]) * (1 + real[year]) - 1 == pytest.approx(
            growth, abs=1e-4
        )  # one decimal
    base = web_export.resolved_settings("base", {})
    changed = web_export.resolved_settings("base", {PREFIX + "stellen_2026": "bund_dezember"})
    for name in ("inflation", "real_wage_growth"):
        assert (changed[name][6:] == base[name][6:]).all()  # from 2031 on


def test_the_personal_contributions() -> None:
    share = web_export.inputs().parameter_set["personal_contribution_share"].value
    assert share == round(2110.244581 / 39313.41354794, 6)
    assert (0.7650 * 2595.668915) / (0.7918 * 2600.204966) < 1  # the self-employed, 2021 to 2025
    growth = override("selbststaendige", "eigener_weg", "personal_contribution_growth").value
    assert growth == round((0.765 + 0.235 * 1.03**15) ** (1 / 15) - 1, 4)


def test_the_trend_of_the_vat_since_2000() -> None:
    """The revenue of one point in percent of the AHV income: 0.899 (2000) and 0.745 (2025)."""
    trend = override("mehrwertsteuer", "langsamer", "vat_income_ratio_trend").value
    assert trend == pytest.approx((0.74472 / 0.89868) ** (1 / 25) - 1, abs=5e-5)
    slower = yearly(("mehrwertsteuer", "langsamer"))["vat_revenue"]
    assert (slower.loc[:2040] == yearly()["vat_revenue"].loc[:2040]).all()
    assert (slower.loc[2041:] < yearly()["vat_revenue"].loc[2041:]).all()


def test_the_real_return_of_the_whole_money() -> None:
    nominal = (45908 * 0.027 + 4642 * 0.0046) / (45908 + 4642)
    assert override("rendite", "tiefer", "fund_real_return").value == round(nominal - 0.01, 3)


def test_the_jobs_of_2025_in_the_statistics_of_the_firms() -> None:
    folder = paths.REPO_ROOT / "data" / "raw-local" / "bfs_besta_vollzeitstellen_geschlecht"
    files = list(folder.glob("*.csv"))
    if not files:
        pytest.skip("original not on this computer")
    with files[0].open(encoding="utf-8-sig") as handle:
        jobs = {(r["SEX"], r["TIME_PERIOD"]): r["OBS_VALUE"] for r in csv.DictReader(handle)}
    for sex, name in (("1", "men"), ("2", "women")):
        ends = [float(jobs[sex, f"{y}-Q4"]) + float(jobs[sex, f"{y + 1}-Q1"]) for y in (2024, 2025)]
        value = override("stellen_2025", "betriebe", f"labour_volume_growth_start_{name}").value
        assert value == pytest.approx(ends[1] / ends[0] - 1, abs=5e-7)


# --------------------------------------------------------------------------------------
# The formulas
# --------------------------------------------------------------------------------------


def test_the_factor_of_the_personal_contributions_by_hand() -> None:
    years = np.arange(2025, 2030)
    income = np.array([100.0, 102.0, 104.0, 106.0, 110.0])
    factor = personal_contribution_factor(0.1, np.full(5, 0.01), 2028, years, income)
    own = [1, 1.01, 1.0201, 1.0201 * 106 / 104, 1.0201 * 110 / 104]
    assert factor == pytest.approx(
        [0.9 + 0.1 * p / (i / 100) for p, i in zip(own, income, strict=True)]
    )
    assert (personal_contribution_factor(0.1, np.full(5, 0.01), 2026, years, income) == 1).all()


@pytest.mark.parametrize("base_year", [2015, 2017, 2019, 2021, 2023])
def test_the_back_calculation_knows_no_path_of_its_own_either(base_year: int) -> None:
    """The link holds from the start for every base year, not only for 2025."""
    data = web_export.inputs()
    link = data.parameter_set["personal_contribution_link_year"].value
    assert link is not None and link <= base_year
    file = paths.SCENARIOS_DIR / f"rueckrechnung_{base_year}.yaml"
    scenario = load_scenario(file, data.parameter_set, data.sources)
    assert not set(scenario.overrides) & NEW_PARAMETERS


def test_the_onset_of_care_moves_with_the_gained_years() -> None:
    """A gain of five years moves an exponential profile by one class."""
    ages = np.arange(111)
    population = np.ones((2, 1, 111)) * (ages < 105)
    per_person = np.exp(0.1 * 5 * np.arange(8))[None, :]  # 65-69 to 100+
    gain = np.array([[0.0], [5.0]])
    ratio = later_onset(population, per_person, 13, gain)
    assert ratio[0] == 1
    assert ratio[1] == pytest.approx(np.exp(-0.5), rel=0.02)
    assert (later_onset(population, per_person, 13, 0 * gain) == 1).all()


def test_care_does_not_react_to_the_reference_age() -> None:
    """The gain is measured at 65: a higher reference age is no gain of life."""
    reform = {
        name: {"reform": {"value": 67, "start": 2030}}
        for name in ("reference_age_men", "reference_age_women")
    }
    column = "helplessness_allowances"
    shares = []
    for values in ({}, reform):
        fixed = run(web_export.resolved_settings("base", values)).yearly[column]
        care = {**values, PREFIX + "pflege": "ganz"}
        shares.append(run(web_export.resolved_settings("base", care)).yearly[column] / fixed)
    assert shares[0].to_numpy() == pytest.approx(shares[1].to_numpy(), rel=1e-12)
    assert all(later < earlier for earlier, later in pairwise(shares[0].loc[[2030, 2050, 2070]]))


# --------------------------------------------------------------------------------------
# The texts
# --------------------------------------------------------------------------------------


def texts() -> dict:
    return read_yaml(paths.REPO_ROOT / "web" / "texts" / "de" / "unsicher.yaml")


def test_the_texts_name_the_same_assumptions() -> None:
    file = texts()
    assert {k: set(a.alternatives) for k, a in content().assumptions.items()} == {
        key: set(entry["andere"]) for key, entry in file["annahmen"].items()
    }
    assert set(file["zusammen"]) == set(content().together)


def test_the_texts_are_plain_and_promise_no_inquiry() -> None:
    written = [
        text
        for entry in texts()["annahmen"].values()
        for text in (*(v for v in entry.values() if isinstance(v, str)), *entry["andere"].values())
    ]
    for text in written:
        assert not re.search(r"[–—;ß]", text), text
        assert not re.search(r"angefragt|Anfrage|warten auf|haben wir gefragt", text), text


def test_the_assumptions_name_no_person_for_the_website() -> None:
    values = {PREFIX + "pflege": "halb"}
    assert all(o.set_by is None for o in overrides_of(content(), values).values())


def test_only_the_assumptions_use_the_new_parameters() -> None:
    """They have no slider of their own on the website (Entscheid L-3.6)."""
    parameters = web_export.inputs().parameter_set.parameters
    assert parameters.keys() >= NEW_PARAMETERS
    for name in NEW_PARAMETERS:
        slider = parameters[name].slider
        assert slider is None or not slider.offered_on_site

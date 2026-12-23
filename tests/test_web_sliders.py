"""The sliders of the website give possible results, on the way of the website.

Entscheid Q-2.10 (Regler und Reglerbereiche), Q-2.11 (Unstimmige Eingaben brechen den Lauf ab),
Q-2.12 (Stützpunkte für Entwicklungen), Q-2.13 (Reformen mit Startjahr und Übergang) and A-3.9
(Lebenserwartung mit Stützpunkten). The runs go through :func:`ahv_model.web_export.calculate`,
as the browser does: a development takes its value as a support point, the range is the one of
the website. A run is possible if the model does not stop, no stock of the population is negative
and the life expectancy 2130 lies inside the range of Entscheid A-3.5 (Bereich der Lebenserwartung
nach 2055).
"""

from __future__ import annotations

from itertools import product
from pathlib import Path
from typing import Any

import numpy as np
import pytest
from pydantic import ValidationError

from ahv_model import cli, paths, web_export
from ahv_model.developments import Supports, deviation, ease_out, reform_path
from ahv_model.model import run
from ahv_model.parameters import (
    Override,
    Reform,
    Scenario,
    Slider,
    SourceRef,
    load_scenario,
    resolve,
    scenario_problems,
)
from ahv_model.yaml_io import read_yaml

MEN, WOMEN = "life_expectancy_at_birth_men", "life_expectancy_at_birth_women"


def parameter_set():
    return web_export.inputs().parameter_set


def setting(parameter_id: str, value: float) -> web_export.Setting:
    return web_export.site_setting(parameter_set()[parameter_id], value)


def edges(parameter_id: str) -> tuple[float, float]:
    slider = parameter_set()[parameter_id].slider
    assert slider is not None
    return slider.site_range


def assert_possible(based_on: str, values: dict[str, Any]) -> dict[str, Any]:
    """The run does not stop, no population is negative, the life expectancy 2130 is in range."""
    result = web_export.calculate(based_on, values)
    yearly = result["yearly"]
    assert min(v for v in yearly["population_total"] if v is not None) > 0
    for column in (MEN, WOMEN):
        later = parameter_set().continuation_of(column)
        assert later is not None and later.slider is not None
        last = result["cards"][column]["values"][-1]
        assert float(later.slider.min) - 1e-9 <= last <= float(later.slider.max) + 1e-9, (
            column,
            last,
        )
    return result


def cards() -> list[str]:
    """The sliders with a card of their own on the website."""
    groups = read_yaml(paths.REPO_ROOT / "web" / "sliders.yaml")["groups"]
    return [name for group in groups for name in group["parameters"]]


@pytest.mark.parametrize("name", cards())
def test_every_card_gives_a_possible_result_with_the_financing_need(name: str) -> None:
    """Each card at both ends of its range through the whole calculation of the website, with the
    search for the financing need. ``tests/test_every_slider.py`` runs every slider over its range
    without that search."""
    for value in edges(name):
        need = assert_possible("base", {name: setting(name, value)})["financing_need"]
        assert need["gap"] or (need["vat_points"], need["contribution_points"]) == (0, 0)


@pytest.mark.parametrize("based_on", ["base", "low", "high"])
@pytest.mark.parametrize("name", web_export.CARDS)
def test_support_points_of_every_development_at_both_ends(based_on: str, name: str) -> None:
    """Both support points at each end, alone and together (crossing as well), in every scenario:
    life expectancy of men and women, fertility, immigration and emigration."""
    later = parameter_set().continuation_of(name)
    assert later is not None
    for early, late in product((*edges(name), None), (*edges(later.id), None)):
        values: dict[str, Any] = {}
        if early is not None:
            values[name] = {"support": early}
        if late is not None:
            values[later.id] = {"support": late}
        if values:
            assert_possible(based_on, values)


def test_the_website_says_from_when_fewer_persons_leave_than_the_setting_asks_for() -> None:
    """Entscheid A-1.9: the limit of the emigration shows, it does not change a value in silence."""
    for based_on in ("base", "low", "high"):
        assert web_export.calculate(based_on, {})["emigration_limited_from"] is None
    none = {"immigration": {"support": 0.0}, "immigration_after_2055": {"support": 0.0}}
    result = web_export.calculate("base", none)
    first = result["emigration_limited_from"]
    assert 2055 < first < 2130
    values = result["cards"]["emigration"]["values"]
    assert values[first - 1 - 2025] == pytest.approx(120000)
    assert values[first - 2025] < 119999.5


@pytest.mark.parametrize("based_on", ["base", "low", "high"])
def test_low_immigration_and_high_emigration_together_do_not_stop(based_on: str) -> None:
    """Both at the edge at once stopped the run before the limit of the emigration existed."""
    values = {
        "immigration": {"support": edges("immigration")[0]},
        "immigration_after_2055": {"support": edges("immigration_after_2055")[0]},
        "emigration": {"support": edges("emigration")[1]},
        "emigration_after_2055": {"support": edges("emigration_after_2055")[1]},
    }
    assert_possible(based_on, values)


@pytest.mark.parametrize(
    "other", ["reference_age_men", "reference_age_women", "immigration", "immigration_after_2055"]
)
def test_life_expectancy_together_with_the_main_sliders(other: str) -> None:
    """Life expectancy of both sexes × reference age or immigration, each at its edges."""
    for life, value in product(("min", "max"), edges(other)):
        values = {
            name: {"support": edges(name)[0 if life == "min" else 1]} for name in (MEN, WOMEN)
        }
        assert_possible("base", {**values, other: setting(other, value)})


def test_the_reference_age_rises_by_three_months_per_year() -> None:
    """«67 from 2030, +3 months per year»: 65 up to 2029, 65.25 in 2030, 67 from 2037."""
    years = np.arange(2025, 2041)
    path = reform_path(np.full(len(years), 65.0), years, 67.0, 2030, 0.25)
    assert list(path[years < 2030]) == [65.0] * 5
    assert path[years == 2030][0] == 65.25
    assert path[years == 2036][0] == 66.75
    assert list(path[years >= 2037]) == [67.0] * 4


def test_a_reform_at_once_from_the_first_year_equals_the_plain_value() -> None:
    """The fixed value from 2026 is the special case «transition at once» of a reform."""
    reform = {"reform": {"value": 66.0, "start": 2026}}
    plain = web_export.calculate("base", {"reference_age_men": 66.0})["yearly"]
    assert web_export.calculate("base", {"reference_age_men": reform})["yearly"] == plain


def laws() -> list[str]:
    parameters = web_export.inputs().parameter_set
    return [
        name
        for name, p in parameters.parameters.items()
        if p.slider and p.slider.offered_on_site and web_export.is_law(p, parameters)
    ]


@pytest.mark.parametrize("name", laws())
def test_an_old_link_with_a_plain_number_still_means_from_2026_on(name: str) -> None:
    """Decision Q-2.13, points 4 and 6: the calculator proposes 2030 for a new reform and writes the
    year into the link; a number without a year keeps its meaning."""
    data = web_export.inputs()
    for value in edges(name):
        paths_of = []
        for setting_of_link in (value, {"reform": {"value": value, "start": 2026}}):
            scenario = web_export.slider_scenario(
                data.parameter_set, "base", {name: setting_of_link}
            )
            resolved = resolve(data.parameter_set, scenario or "base", data.tables)
            paths_of.append(resolved[name])
        np.testing.assert_array_equal(*paths_of)
        assert web_export.REFORM_START == web_export.NEED_START == 2030


def test_the_reforms_among_the_examples_start_in_the_proposed_year() -> None:
    """Except «without the 13th pension»: that is a comparison with the law without it."""
    parameters = web_export.inputs().parameter_set
    found = {}
    for example in read_yaml(paths.REPO_ROOT / "web" / "examples.yaml")["examples"]:
        for name, setting_of_example in example["values"].items():
            if web_export.is_law(parameters[name], parameters):
                reform = isinstance(setting_of_example, dict)
                found[name] = setting_of_example["reform"]["start"] if reform else None
    assert found.pop("thirteenth_pension_twelfths") is None
    assert set(found.values()) == {web_export.REFORM_START}


def test_a_deviation_has_no_jump_and_no_kink() -> None:
    """The deviation starts at 0 in the base year and arrives flat at every support point."""
    years = np.arange(2025, 2131)
    reference = np.linspace(80.0, 90.0, len(years))
    supports = Supports(
        points=((2055, 92.0), (2130, 99.0)), official_until=None, end_range=(0, 200)
    )
    d = deviation(reference, years, supports)
    step = np.diff(d)
    assert d[0] == 0
    assert d[years == 2055][0] == pytest.approx(92.0 - reference[years == 2055][0])
    assert d[-1] == pytest.approx(99.0 - reference[-1])
    assert abs(step[years[1:] == 2055][0]) < 0.02  # flat arrival at 2055
    assert abs(step[years[1:] == 2056][0]) < 0.02  # flat start of the next segment
    assert np.abs(np.diff(step)).max() < 0.05  # no kink anywhere


def test_without_a_second_support_point_the_deviation_stays() -> None:
    """Only 2055: the life expectancy 2130 is the one of the scenario plus the deviation of 2055."""
    base = web_export.calculate("base", {})["cards"]
    moved = web_export.calculate("base", {MEN: {"support": 88.0}})["cards"]
    at_2055 = web_export.inputs().parameter_set.years.as_array().tolist().index(2055)
    men, base_men = moved[MEN]["values"], base[MEN]["values"]
    assert men[at_2055] == pytest.approx(88.0, abs=1e-9)
    assert men[-1] - base_men[-1] == pytest.approx(88.0 - base_men[at_2055], abs=1e-9)
    assert moved[WOMEN] == base[WOMEN]


def test_the_support_point_2130_is_met() -> None:
    moved = web_export.calculate("base", {f"{MEN}_after_2055": {"support": 95.0}})["cards"]
    assert moved[MEN]["values"][-1] == pytest.approx(95.0, abs=1e-9)


@pytest.mark.parametrize(
    ("based_on", "values"),
    [
        ("base", {MEN: {"support": 92.55}}),
        (
            "high",
            {
                WOMEN: {"support": 95.0},
                f"{WOMEN}_after_2055": {"support": 101.95},
                "reference_age_men": {"reform": {"value": 67.0, "start": 2030, "per_year": 0.25}},
                "contribution_rate_employee": 0.046,
                "immigration": {"support": 120000.0},
            },
        ),
    ],
)
def test_settings_of_the_website_as_a_scenario_file_give_the_same_numbers(
    based_on: str, values: dict[str, Any], tmp_path: Path
) -> None:
    """The scenario file of the settings runs with the code of the repository, bit for bit."""
    data = web_export.inputs()
    path = tmp_path / "eigene_einstellungen.yaml"
    path.write_text(web_export.scenario_file(based_on, values), encoding="utf-8")
    scenario = load_scenario(path, data.parameter_set, data.sources)
    assert scenario.website_settings
    yearly = run(resolve(data.parameter_set, scenario, data.tables)).yearly
    assert web_export.series(yearly) == web_export.calculate(based_on, values)["yearly"]


@pytest.mark.parametrize("based_on", ["base", "low", "high"])
@pytest.mark.parametrize("values", [{}, {MEN: {"support": 88.0}, "inflation": {"support": 0.02}}])
def test_the_tables_kept_per_scenario_are_those_of_the_files(
    based_on: str, values: dict[str, Any]
) -> None:
    """The website turns the tables into arrays once per scenario; the parameters of its settings
    are the ones :func:`ahv_model.parameters.resolve` gives, and nobody can change the arrays."""
    data = web_export.inputs()
    scenario = web_export.slider_scenario(data.parameter_set, based_on, values)
    expected = resolve(data.parameter_set, scenario or based_on, data.tables)
    for _ in range(2):  # the second time from the memory
        kept = web_export.resolved_settings(based_on, values)
        assert kept.official_until == expected.official_until
        assert (kept.scenario, kept.based_on) == (expected.scenario, expected.based_on)
        for name, path in expected.values.items():
            np.testing.assert_array_equal(kept.values[name], path)
        assert list(kept.tables) == list(expected.tables)
        for name, table in expected.tables.items():
            assert kept.tables[name].first_age == table.first_age
            np.testing.assert_array_equal(kept.tables[name].years, table.years)
            np.testing.assert_array_equal(kept.tables[name].values, table.values)
            assert not kept.tables[name].values.flags.writeable


@pytest.mark.parametrize(
    ("values", "code"),
    [
        ({MEN: 88.0}, "support_needed"),
        ({"reference_age_men": {"support": 66.0}}, "no_support"),
        ({MEN: {"reform": {"value": 88.0, "start": 2030}}}, "no_reform"),
        ({"life_expectancy_shift_men": 1.0}, "not_on_site"),
        ({MEN: {"support": 79.0}}, "outside_range"),
        ({"reference_age_men": {"reform": {"value": 67.0, "start": 2025}}}, "bad_start"),
        (
            {"reference_age_men": {"reform": {"value": 67.0, "start": 2030, "per_year": 0.1}}},
            "bad_per_year",
        ),
    ],
)
def test_settings_the_website_does_not_offer_are_refused(values: dict[str, Any], code: str) -> None:
    with pytest.raises(web_export.SliderError) as error:
        web_export.calculate("base", values)
    assert [problem["code"] for problem in error.value.problems] == [code]


def test_the_trend_of_the_past_is_a_line_through_every_year() -> None:
    """Least squares over the window, not the difference of its first and last year."""
    years = list(range(1996, 2026))
    values = [80.0 + 0.2 * (year - 1996) for year in years]
    values[years.index(2020)] -= 1.0  # one bad year
    trend = web_export.past_trend(years, values, 1996, 2025)
    assert trend == pytest.approx(0.2, abs=0.01)
    assert (values[-1] - values[0]) / 29 == pytest.approx(0.2)


def test_every_card_has_its_past_with_source_and_its_trend() -> None:
    cards = web_export.cards()
    assert set(cards) == set(web_export.CARDS)
    for card in cards.values():
        past = card["past"]
        assert past["years"][-1] == web_export.inputs().parameter_set.years.start
        assert len(past["at"]) == len(past["values"]) == len(past["years"])
        assert card["trend"]["to"] - card["trend"]["from"] + 1 == web_export.TREND_YEARS


def test_the_first_segment_follows_the_variants_of_the_bfs() -> None:
    """The numbers of Entscheid Q-2.12: the distance of «hoch» to the reference (men) grows fast at
    first, 6.6 percent of the way to 2055 in the first year, as the first segment g_0 does."""
    parameter = parameter_set()[MEN]
    base, high = parameter.spec_for("base"), parameter.spec_for("high")
    assert isinstance(base, dict) and isinstance(high, dict)
    gap = {year: round(high[year] - base[year], 2) for year in (2025, 2026, 2030, 2040, 2055)}
    assert gap == {2025: 0.72, 2026: 0.87, 2030: 1.33, 2040: 2.12, 2055: 2.99}
    share = (gap[2026] - gap[2025]) / (gap[2055] - gap[2025])
    assert round(share, 3) == 0.066
    assert round(float(ease_out(np.array(1 / 30))), 3) == 0.066


def test_only_the_support_point_2130_leaves_the_path_up_to_2055() -> None:
    """Without a support point at the horizon the official path stays up to it, bit for bit
    (Q-2.12, point 3); the start at the measured value is a switch of its own (point 6)."""
    base = web_export.calculate("base", {})["cards"][MEN]["values"]
    moved = web_export.calculate("base", {f"{MEN}_after_2055": {"support": 95.0}})["cards"]
    years = web_export.inputs().parameter_set.years.as_array().tolist()
    until = years.index(2055) + 1
    assert moved[MEN]["values"][:until] == base[:until]
    assert moved[MEN]["values"][until] > base[until]


def test_the_implied_value_2130_stays_inside_the_range_of_the_continuation() -> None:
    """Without a second support point the deviation stays, but the end stays inside its range."""
    years = np.arange(2025, 2131)
    reference = np.linspace(80.0, 90.0, len(years))
    supports = Supports(points=((2055, 95.0),), official_until=None, end_range=(80.0, 99.0))
    d = deviation(reference, years, supports)
    assert reference[-1] + d[-1] == pytest.approx(99.0)
    kept = Supports(points=((2055, 85.0),), official_until=None, end_range=(80.0, 99.0))
    d = deviation(reference, years, kept)
    assert d[-1] == pytest.approx(85.0 - reference[years == 2055][0])


def test_a_support_point_on_the_value_of_the_scenario_changes_nothing() -> None:
    """Bit for bit as the scenario, and the scenario file has nothing to write."""
    base = web_export.calculate("base", {})["yearly"]
    level = float(web_export.inputs().parameter_set[MEN].spec_for("base")[2055])  # type: ignore[index]
    assert web_export.calculate("base", {MEN: {"support": level}})["yearly"] == base
    with pytest.raises(web_export.SliderError) as error:
        web_export.scenario_file("base", {MEN: {"support": level}})
    assert [problem["code"] for problem in error.value.problems] == ["no_deviation"]


def _scenario(overrides: dict[str, Override], website: bool = False) -> Scenario:
    return Scenario(
        schema_version=1,
        id="probe",
        label="probe",
        description="probe",
        based_on="base",
        overrides=overrides,
        website_settings=website,
    )


def _override(**form: Any) -> Override:
    decision = SourceRef(id="entscheid_q_2_12", at="Q-2.12")
    return Override(**form, kind="assumption", sources=[decision], rationale="Probe.")


@pytest.mark.parametrize(
    ("parameter_id", "form", "words"),
    [
        ("reference_age_men", {"support": {2055: 66.0}}, "nur für eine Entwicklung"),
        (MEN, {"support": {2025: 86.0}}, "Stützjahr 2025"),
        (MEN, {"reform": Reform(value=88.0, start=2030)}, "nicht für eine Entwicklung"),
        ("pension_calibration", {"reform": Reform(value=1.0, start=2030)}, "Kalibrierungsfaktor"),
        ("reference_age_men", {"reform": Reform(value=67.0, start=2025)}, "Startjahr 2025"),
        (
            "reference_age_men",
            {"reform": Reform(value=67.0, start=2030, per_year=0.1)},
            "Schritten",
        ),
    ],
)
def test_a_scenario_file_with_a_form_that_does_not_fit_is_refused(
    parameter_id: str, form: dict[str, Any], words: str
) -> None:
    data = web_export.inputs()
    problems = scenario_problems(
        _scenario({parameter_id: _override(**form)}, website=True), data.parameter_set, data.sources
    )
    assert any(words in line for line in problems), problems


def test_settings_of_the_website_name_no_set_by() -> None:
    data = web_export.inputs()
    decision = SourceRef(id="entscheid_q_2_12", at="Q-2.12")
    named = Override(
        support={2055: 88.0},
        kind="assumption",
        sources=[decision],
        rationale="Probe.",
        set_by="Projekt OpenAHV",
    )
    problems = scenario_problems(
        _scenario({MEN: named}, website=True), data.parameter_set, data.sources
    )
    assert any("kein «set_by»" in line for line in problems), problems
    unnamed = _scenario({MEN: _override(support={2055: 88.0})}, website=True)
    assert scenario_problems(unnamed, data.parameter_set, data.sources) == []


def test_a_range_of_the_website_outside_the_slider_is_refused() -> None:
    with pytest.raises(ValidationError, match="Bereich der Webseite"):
        Slider.model_validate({"min": 0, "max": 10, "step": 1, "site": {"min": -1, "reason": "x"}})


def test_check_refuses_settings_of_the_website_in_the_repository(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    (tmp_path / "eigene_einstellungen.yaml").write_text(
        web_export.scenario_file("base", {MEN: {"support": 88.0}}), encoding="utf-8"
    )
    monkeypatch.setattr(paths, "SCENARIOS_DIR", tmp_path)
    monkeypatch.setattr(cli, "_relative", lambda path: path)  # the folder lies outside the repo
    assert cli.main(["check"]) == 1
    assert "website_settings" in capsys.readouterr().out


def test_the_card_of_a_rate_gets_the_path_the_model_computes_with() -> None:
    """The own line of a rate also after the official horizon: the value holds on (decision Q-2.12)."""
    base = web_export.calculate("base", {})["rates"]
    own = web_export.calculate("base", {"fund_real_return": {"support": 0.022}})["rates"]
    assert {"fund_real_return", "inflation", "real_wage_growth"} <= set(base)
    assert not set(base) & set(web_export.CARDS)
    horizon = 2040 - 2025
    assert set(base["fund_real_return"]) == {0.02}
    assert own["fund_real_return"][horizon:] == [0.022] * (len(own["fund_real_return"]) - horizon)
    assert own["inflation"] == base["inflation"]

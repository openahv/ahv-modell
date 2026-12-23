"""Korrekturen nach der Rückmeldung eines Fachmanns (Auftrag 104).

1. Der eigene Weg einer Entwicklung beginnt beim letzten gemessenen Wert, und ein naher
   Stützpunkt formt den Verlauf bis zum Horizont (Entscheid Q-2.12).
2. Was 100 % beim Fonds heisst, steht im Infofeld (Text der Webseite).
3. und 4. Der Mischindex gibt Löhne und Preise zusammen 100 %; eine Änderung wirkt frühestens ab
   dem Startjahr, und der Rentenindex springt nicht (Entscheid C-4.2, Q-2.13).
"""

from __future__ import annotations

from itertools import product
from typing import Any

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths, web_export
from ahv_model.developments import Supports, deviation
from ahv_model.model import run
from ahv_model.parameters import resolve
from ahv_model.reference import load_reference

TFR = "total_fertility_rate"
WEIGHT = "pension_index_wage_weight"


def parameter_set():
    return web_export.inputs().parameter_set


def pension_index(based_on: str, values: dict[str, Any]) -> pd.Series:
    data = web_export.inputs()
    scenario = web_export.slider_scenario(data.parameter_set, based_on, values)
    yearly = run(resolve(data.parameter_set, scenario or based_on, data.tables)).yearly
    return yearly["pension_index"]


# --- 1. Geburtenziffer und die anderen Entwicklungen --------------------------------------------


@pytest.mark.parametrize("card", web_export.CARDS)
def test_measured_value_of_a_development_is_the_one_of_the_reference_file(card: str) -> None:
    """``measured`` im Parameter ist der Wert der Referenzdatei der Vergangenheit im Basisjahr."""
    past = load_reference(web_export.PAST_OF_ASSUMPTIONS_FILE)
    base_year = parameter_set().years.start
    rows = past[(past["quantity"] == card) & (past["year"] == base_year)]
    assert len(rows) == 1
    assert parameter_set()[card].measured == pytest.approx(float(rows["value"].iloc[0]), rel=1e-12)


def test_the_own_path_starts_at_the_last_measured_value() -> None:
    """Ohne Einstellung 1,40 im Basisjahr, mit einem Stützpunkt 2055 beginnt der Weg bei 1,28."""
    base = web_export.calculate("base", {})["cards"][TFR]["values"]
    own = web_export.calculate("base", {TFR: {"support": 1.1}})["cards"][TFR]["values"]
    assert base[0] == pytest.approx(1.4)
    assert own[0] == pytest.approx(1.28001612416797)
    assert own[1] < 1.3  # gleitet vom Messwert aus, nicht von 1,40
    assert own[2055 - 2025] == pytest.approx(1.1)


def test_the_continuation_alone_leaves_the_official_stretch_untouched() -> None:
    """Auftrag 106: Wer nur den Wert 2130 setzt, ändert die Jahre bis zum Horizont nicht, bitgleich
    (Messwert-Start ist ein eigener Schalter, Entscheid Q-2.12, Punkt 6)."""
    base = web_export.calculate("base", {})
    moved = web_export.calculate("base", {f"{TFR}_after_2055": {"support": 1.8}})
    horizon = 2055 - 2025
    assert (
        moved["cards"][TFR]["values"][: horizon + 1] == base["cards"][TFR]["values"][: horizon + 1]
    )
    for column in ("population_total", "population_20_64", "expenditure", "fund"):
        assert moved["yearly"][column][: horizon + 1] == base["yearly"][column][: horizon + 1]


def test_a_setting_that_equals_the_scenario_leaves_the_official_path_everywhere() -> None:
    """Ein Wert 2130 auf dem Wert des Szenarios ist keine Einstellung: bitgleich wie die Basis."""
    base = web_export.calculate("base", {})
    level = base["cards"][TFR]["values"][-1]
    same = web_export.calculate("base", {f"{TFR}_after_2055": {"support": level}})
    assert same["cards"][TFR]["values"] == base["cards"][TFR]["values"]
    assert same["yearly"] == base["yearly"]


# --- Der Schalter «Ab dem Messwert beginnen» (Auftrag 106) ------------------------------------------

MEASURED = 1.28001612416797


def test_the_switch_alone_starts_the_path_at_the_measured_value() -> None:
    """Nur der Schalter: Die Linie beginnt beim Messwert und kehrt bis 2055 zum amtlichen Pfad
    zurück; ab 2055 ändert sich nichts."""
    base = web_export.calculate("base", {})["cards"][TFR]["values"]
    own = web_export.calculate("base", {TFR: {"from_measured": True}})["cards"][TFR]["values"]
    horizon = 2055 - 2025
    assert own[0] == pytest.approx(MEASURED)
    assert own[horizon] == pytest.approx(base[horizon])
    assert own[horizon + 1 :] == base[horizon + 1 :]
    assert all(a < b for a, b in zip(own[:horizon], base[:horizon], strict=True))


def test_the_switch_off_alone_changes_nothing() -> None:
    base = web_export.calculate("base", {})["yearly"]
    assert web_export.calculate("base", {TFR: {"from_measured": False}})["yearly"] == base


def test_a_support_point_starts_at_the_measured_value_unless_the_switch_is_off() -> None:
    """Der Stützpunkt 2055 setzt den Schalter von selbst an (Fall des Fachmanns); er lässt sich ausschalten."""
    on = web_export.calculate("base", {TFR: {"support": 1.1}})["cards"][TFR]["values"]
    explicit = web_export.calculate("base", {TFR: {"support": 1.1, "from_measured": True}})
    assert explicit["cards"][TFR]["values"] == on
    off = web_export.calculate("base", {TFR: {"support": 1.1, "from_measured": False}})
    assert on[0] == pytest.approx(MEASURED)
    assert off["cards"][TFR]["values"][0] == pytest.approx(1.4)
    assert off["cards"][TFR]["values"][30] == pytest.approx(1.1)
    assert all(a != b for a, b in zip(on[1:30], off["cards"][TFR]["values"][1:30], strict=True))


def test_the_switch_with_the_continuation_starts_at_the_measured_value() -> None:
    values = {f"{TFR}_after_2055": {"support": 1.8}, TFR: {"from_measured": True}}
    own = web_export.calculate("base", values)["cards"][TFR]["values"]
    assert own[0] == pytest.approx(MEASURED)
    assert own[-1] == pytest.approx(1.8)


def test_the_switch_with_a_near_point_keeps_the_near_point() -> None:
    setting = {"support": 1.5, "near": {"year": 2030, "level": 1.1}, "from_measured": False}
    values = web_export.calculate("base", {TFR: setting})["cards"][TFR]["values"]
    assert values[0] == pytest.approx(1.4)
    assert values[2030 - 2025] == pytest.approx(1.1)


@pytest.mark.parametrize(
    ("values", "code"),
    [
        ({TFR: {"from_measured": "ja"}}, "bad_request"),
        ({TFR: {"from_measured": 1}}, "bad_request"),
        ({TFR: {"near": {"year": 2030, "level": 1.1}, "from_measured": True}}, "bad_request"),
        ({"reference_age_men": {"from_measured": True}}, "no_support"),
        ({TFR: {"from_measured": True, "reform": {}}}, "bad_request"),
    ],
)
def test_a_bad_switch_is_a_named_problem(values: dict[str, Any], code: str) -> None:
    problems = web_export.slider_problems(parameter_set(), "base", values)
    assert [problem["code"] for problem in problems] == [code]


@pytest.mark.parametrize(
    "values",
    [
        {TFR: {"from_measured": True}},
        {TFR: {"support": 1.1, "from_measured": False}},
        {TFR: {"support": 1.1}, f"{TFR}_after_2055": {"support": 1.6}},
        {f"{TFR}_after_2055": {"support": 1.6}, TFR: {"from_measured": True}},
    ],
)
def test_the_switch_is_in_the_scenario_file_and_gives_the_same_numbers(
    values: dict[str, Any], tmp_path: Any
) -> None:
    """Die Szenariodatei trägt den Schalter und rechnet im Repo bitgleich nach."""
    from ahv_model.parameters import load_scenario

    data = web_export.inputs()
    path = tmp_path / "eigene_einstellungen.yaml"
    path.write_text(web_export.scenario_file("base", values), encoding="utf-8")
    scenario = load_scenario(path, data.parameter_set, data.sources)
    yearly = run(resolve(data.parameter_set, scenario, data.tables)).yearly
    assert web_export.series(yearly) == web_export.calculate("base", values)["yearly"]


def test_a_switch_that_changes_nothing_is_no_deviation() -> None:
    """Der Schalter ohne Wirkung (Messwert gleich dem Wert des Szenarios) gäbe eine leere Datei."""
    with pytest.raises(web_export.SliderError) as error:
        web_export.scenario_file("base", {TFR: {"from_measured": False}})
    assert [problem["code"] for problem in error.value.problems] == ["no_deviation"]


def test_deviation_starts_at_the_measured_level() -> None:
    years = np.arange(2025, 2036)
    reference = np.full(len(years), 1.4)
    supports = Supports(
        points=((2035, 1.2),), official_until=None, end_range=(0.8, 2.5), measured=1.28
    )
    result = deviation(reference, years, supports)
    assert result[0] == pytest.approx(-0.12)
    assert result[-1] == pytest.approx(-0.2)
    assert np.all(np.diff(result) <= 0)  # eine Linie, kein Sprung


def test_a_near_support_point_shapes_the_path_up_to_the_horizon() -> None:
    setting = {"support": 1.5, "near": {"year": 2030, "level": 1.1}}
    values = web_export.calculate("base", {TFR: setting})["cards"][TFR]["values"]
    assert values[2030 - 2025] == pytest.approx(1.1)
    assert values[2055 - 2025] == pytest.approx(1.5)
    assert max(values[: 2030 - 2025 + 1]) <= 1.2801


def test_a_near_point_on_the_official_value_brings_the_path_back_to_it() -> None:
    """Der Stützpunkt 2055 auf dem amtlichen Wert gilt als Knoten, wenn der nahe Punkt abweicht."""
    official = web_export.calculate("base", {})["cards"][TFR]["values"]
    setting = {"support": 1.42, "near": {"year": 2030, "level": 1.1}}
    values = web_export.calculate("base", {TFR: setting})["cards"][TFR]["values"]
    assert values[2055 - 2025] == pytest.approx(official[2055 - 2025])
    assert values[2040 - 2025] < official[2040 - 2025]


@pytest.mark.parametrize(
    ("setting", "code"),
    [
        ({"support": 1.4, "near": {"year": 2056, "level": 1.2}}, "bad_near_year"),
        ({"support": 1.4, "near": {"year": 2025, "level": 1.2}}, "bad_near_year"),
        ({"support": 1.4, "near": {"year": 2030.5, "level": 1.2}}, "bad_near_year"),
        ({"support": 1.4, "near": {"year": 2030, "level": 9.0}}, "outside_range"),
        ({"support": 1.4, "near": {"year": 2030, "level": "x"}}, "not_a_number"),
        ({"support": 1.4, "near": {"year": 2030}}, "bad_request"),
    ],
)
def test_a_bad_near_point_is_a_named_problem(setting: dict[str, Any], code: str) -> None:
    problems = web_export.slider_problems(parameter_set(), "base", {TFR: setting})
    assert [p["code"] for p in problems] == [code]


def test_a_point_of_the_continuation_lies_after_the_horizon() -> None:
    setting = {"support": 1.4, "near": {"year": 2030, "level": 1.2}}
    problems = web_export.slider_problems(parameter_set(), "base", {f"{TFR}_after_2055": setting})
    assert [p["code"] for p in problems] == ["bad_near_year"]


@pytest.mark.parametrize("based_on", ["base", "low", "high"])
@pytest.mark.parametrize("card", web_export.CARDS)
def test_no_stop_with_a_near_point_at_the_ends_of_the_range(based_on: str, card: str) -> None:
    """Ein naher Punkt und der Stützpunkt 2055 an den Rändern der Webseite: kein Abbruch."""
    slider = parameter_set()[card].slider
    horizon = parameter_set()[card].horizon
    assert slider is not None and horizon is not None
    low, high = slider.site_range
    for near, support in product((low, high), (low, high)):
        setting = {"support": support, "near": {"year": 2030, "level": near}}
        result = web_export.calculate(based_on, {card: setting})
        assert min(v for v in result["yearly"]["population_total"] if v is not None) > 0
        assert result["cards"][card]["values"][horizon - 2025] == pytest.approx(support)


# --- 2. 100 % beim Fonds ------------------------------------------------------------------------


def test_the_texts_say_what_100_percent_of_the_fund_means() -> None:
    texts = (paths.REPO_ROOT / "web" / "texts" / "de" / "ui.yaml").read_text(encoding="utf-8")
    assert 'grafik.hundert_prozent: "100 % = Ausgaben {jahr}: {wert}' in texts
    assert 'groesse.fund: "AHV-Fonds in Mrd. Franken"' in texts
    assert web_export.calculate("base", {})["yearly"]["expenditure"][0] > 0


# --- 3. und 4. Mischindex -----------------------------------------------------------------------


def test_the_pension_index_does_not_jump_when_the_weight_changes() -> None:
    """Der Fachmann sah einen Sprung zwischen 2027 und 2028: Der Index lag ohne Kettung tiefer."""
    base = pension_index("base", {})
    for values in (
        {WEIGHT: 0.25},
        {WEIGHT: {"reform": {"value": 0.25, "start": 2030}}},
        {WEIGHT: {"reform": {"value": 1.0, "start": 2030}}},
        {WEIGHT: {"reform": {"value": 0.0, "start": 2026, "per_year": 0.05}}},
    ):
        index = pension_index("base", values)
        growth = (index / index.shift(1) - 1).loc[2028:]
        assert growth.abs().max() < 0.03, values
        assert index.loc[:2027].equals(base.loc[:2027])  # bis 2027 gelten die Verordnungen


def test_a_change_acts_at_the_earliest_from_the_start_year() -> None:
    base = pension_index("base", {})
    index = pension_index("base", {WEIGHT: {"reform": {"value": 0.25, "start": 2030}}})
    assert index.loc[:2029].equals(base.loc[:2029])
    assert index.loc[2030] != base.loc[2030]


def test_a_start_year_before_2028_acts_from_2028() -> None:
    """Bis 2027 gelten die Beträge der Verordnung; ein Startjahr 2026 wirkt ab 2028."""
    base = pension_index("base", {})
    index = pension_index("base", {WEIGHT: {"reform": {"value": 0.25, "start": 2026}}})
    assert index.loc[:2027].equals(base.loc[:2027])
    assert index.loc[2028] != base.loc[2028]
    assert pension_index("base", {WEIGHT: 0.25}).equals(index)  # eine Zahl ist eine Reform ab 2026


def test_the_base_case_is_the_formula_of_the_law() -> None:
    """Mit dem Gewicht des Gesetzes bleibt der Index die Formel; nichts wird zusätzlich skaliert."""
    same = pension_index("base", {WEIGHT: {"reform": {"value": 0.5, "start": 2030}}})
    assert same.equals(pension_index("base", {}))


@pytest.mark.parametrize("value", [0.0, 0.25, 0.75, 1.0])
@pytest.mark.parametrize("start", [2026, 2028, 2030, 2060, 2130])
@pytest.mark.parametrize("per_year", [None, 0.05, 0.2])
def test_no_stop_over_the_whole_range_of_the_mixed_index(
    value: float, start: int, per_year: float | None
) -> None:
    reform: dict[str, Any] = {"value": value, "start": start}
    if per_year is not None:
        reform["per_year"] = per_year
    result = web_export.calculate("base", {WEIGHT: {"reform": reform}})
    assert min(v for v in result["yearly"]["population_total"] if v is not None) > 0
    assert all(v is not None for v in result["yearly"]["minimum_pension"])

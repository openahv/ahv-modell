"""Scenario charts of the slides: the BFS scenarios as lines, the continuation shaded, the
tornado chart."""

from functools import cache
from itertools import product
from typing import Any

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.charts import (
    SCENARIO_CHARTS,
    SCENARIO_COLOURS,
    TORNADO_COLOURS,
    Extra,
    fund_ratio_chart,
    pay_as_you_go_chart,
    population_groups_chart,
    required_contribution_chart,
    required_vat_chart,
    tornado_chart,
    workers_per_pensioner_chart,
)
from ahv_model.finance_comparison import short_note_after_bsv_comparison
from ahv_model.model import Results, load_inputs, run
from ahv_model.scenarios import KEY_QUANTITIES, sensitivity
from ahv_model.texts import text
from ahv_model.yaml_io import read_yaml

SET_FILE = paths.SCENARIOS_DIR / "geburtenrate_alternativ_basis.yaml"
NAMES = ["BFS tief", "BFS Referenz", "BFS hoch"]
FIRST_YEAR, LAST_YEAR, BSV_END, BFS_END = 2025, 2130, 2040, 2055


@cache
def all_results() -> dict[str, Results]:
    return {scenario: run(load_inputs(scenario)) for scenario in ("low", "base", "high")}


@cache
def extra_set() -> Extra:
    label = read_yaml(SET_FILE)["label"]
    return Extra(label, "base", run(load_inputs(SET_FILE)))


def figure(chart: Any, **options: Any) -> dict[str, Any]:
    return chart(all_results(), **options).to_dict()


def flat(note: str) -> str:
    """A note without line breaks and spaces, to compare it with the wording."""
    return "".join(note.replace("<br>", "").split())


# --------------------------------------------------------------------------------------
# What the lines show
# --------------------------------------------------------------------------------------


def test_the_lines_carry_the_names_of_the_bfs_scenarios() -> None:
    for chart in SCENARIO_CHARTS:
        data = figure(chart)["data"]
        assert [trace["name"] for trace in data][:3] == NAMES
        assert [trace["line"]["color"] for trace in data[:3]] == [
            SCENARIO_COLOURS[scenario] for scenario in ("low", "base", "high")
        ]


def test_no_chart_calls_a_scenario_favourable_or_unfavourable() -> None:
    for chart in SCENARIO_CHARTS:
        layout_text = str(figure(chart, extra=extra_set())).lower()
        assert "günstig" not in layout_text


def column_of(scenario: str, column: str) -> np.ndarray:
    return all_results()[scenario].yearly[column].to_numpy()


@pytest.mark.parametrize(
    ("chart", "column"),
    [
        (pay_as_you_go_chart, "pay_as_you_go_result_2025_prices"),
        (fund_ratio_chart, "fund_ratio"),
        (required_contribution_chart, "required_contribution_points"),
        (required_vat_chart, "required_vat_points"),
    ],
)
def test_a_line_shows_the_column_of_the_results(chart: Any, column: str) -> None:
    data = figure(chart)["data"]
    assert list(data[0]["x"]) == list(range(FIRST_YEAR, LAST_YEAR + 1))
    for trace, scenario in zip(data, ("low", "base", "high"), strict=True):
        assert np.allclose(trace["y"], column_of(scenario, column))


def test_workers_per_pensioner_counts_cross_border_commuters_and_pensions_abroad() -> None:
    base = all_results()["base"].yearly
    workers = (
        base["contributing_labour_force_men"]
        + base["contributing_labour_force_women"]
        + base["cross_border_commuters_men"]
        + base["cross_border_commuters_women"]
    )
    pensioners = (
        base["old_age_pensioners_switzerland_men"]
        + base["old_age_pensioners_switzerland_women"]
        + base["old_age_pensioners_abroad_men"]
        + base["old_age_pensioners_abroad_women"]
    )
    shown = figure(workers_per_pensioner_chart)["data"][1]["y"]
    assert np.allclose(shown, (workers / pensioners).to_numpy())
    assert min(shown) > 1 and max(shown) < 4  # persons per pension, not thousands


def test_workers_per_pensioner_says_its_definition_in_the_subtitle() -> None:
    title = figure(workers_per_pensioner_chart)["layout"]["title"]["text"]
    assert title.startswith("Erwerbstätige pro Rentnerin und Rentner")
    assert "Grenzgänger" in title and "Altersrente" in title


def test_population_groups_make_a_panel_each_in_millions() -> None:
    data = figure(population_groups_chart)["data"]
    assert [trace["xaxis"] for trace in data] == ["x"] * 3 + ["x2"] * 3 + ["x3"] * 3
    columns = ("population_0_19", "population_20_64", "population_65_plus")
    for panel, column in enumerate(columns):
        base = data[3 * panel + 1]
        assert np.allclose(base["y"], column_of("base", column) / 1e6)
    layout = figure(population_groups_chart)["layout"]
    panel_titles = [item["text"] for item in layout["annotations"] if "Jahre" in item["text"]]
    assert panel_titles[0] == "0 bis 19 Jahre"


def test_the_chart_shows_a_legend_once_and_labels_the_ends_of_the_lines() -> None:
    data = figure(population_groups_chart)["data"]
    assert [trace["showlegend"] for trace in data] == [True] * 3 + [False] * 6
    assert [trace["text"][-1] for trace in data[6:9]] == NAMES  # last panel only
    assert all(trace["text"][-1] == "" for trace in data[:6])
    single = figure(fund_ratio_chart)["data"][:3]
    assert [trace["text"][-1] for trace in single] == NAMES
    assert len({trace["textposition"] for trace in single}) == 3  # no overlap


# --------------------------------------------------------------------------------------
# Highlight and additional set
# --------------------------------------------------------------------------------------


def test_the_chosen_scenario_is_thick_and_the_others_thin() -> None:
    widths = {
        highlight: [
            trace["line"]["width"]
            for trace in figure(fund_ratio_chart, highlight=highlight)["data"]
        ]
        for highlight in ("low", "base", "high")
    }
    assert widths["low"] == [3, 1.5, 1.5]
    assert widths["base"] == [1.5, 3, 1.5]
    assert widths["high"] == [1.5, 1.5, 3]
    assert [t["line"]["width"] for t in figure(fund_ratio_chart)["data"]] == widths["base"]


def test_an_additional_set_is_dashed_next_to_the_line_it_changes() -> None:
    extra = extra_set()
    assert "1,28 statt 1,40" in extra.label  # the label names the deviation from the Bund
    for chart in SCENARIO_CHARTS:
        data = figure(chart, extra=extra)["data"]
        sets = [trace for trace in data if trace["name"] == extra.label]
        assert len(sets) == (3 if chart is population_groups_chart else 1)
        for trace in sets:
            assert trace["line"]["dash"] == "dash"
            assert trace["line"]["color"] == SCENARIO_COLOURS["base"]
        assert [t["name"] for t in data if t["name"] != extra.label][:3] == NAMES


def test_the_additional_set_shows_its_own_results() -> None:
    trace = figure(fund_ratio_chart, extra=extra_set())["data"][-1]
    assert np.allclose(trace["y"], extra_set().results.yearly["fund_ratio"].to_numpy())
    assert not np.allclose(trace["y"], column_of("base", "fund_ratio"))


def test_without_an_additional_set_there_are_three_lines() -> None:
    assert len(figure(fund_ratio_chart)["data"]) == 3


# --------------------------------------------------------------------------------------
# Continuation, notes
# --------------------------------------------------------------------------------------


def test_the_years_after_the_end_of_the_bsv_and_of_the_bfs_are_shaded_in_two_steps() -> None:
    layout = figure(pay_as_you_go_chart)["layout"]
    areas = [shape for shape in layout["shapes"] if shape["type"] == "rect"]
    assert [(area["x0"], area["x1"]) for area in areas] == [
        (BSV_END, BFS_END),
        (BFS_END, LAST_YEAR),
    ]
    assert areas[0]["opacity"] < areas[1]["opacity"]  # darker with less official data
    labels = [item["text"] for item in layout["annotations"] if "Fortschreibung" in item["text"]]
    assert len(labels) == 2
    assert "2040" in labels[0] and "BSV" in labels[0]
    assert "2055" in labels[1] and "BFS" in labels[1]


def test_several_panels_shade_every_panel_and_name_the_areas_once() -> None:
    layout = figure(population_groups_chart)["layout"]
    assert len([shape for shape in layout["shapes"] if shape["type"] == "rect"]) == 6
    names = [item["text"] for item in layout["annotations"] if item["text"].startswith("Nach")]
    assert names == ["Nach 2040", "Nach 2055"]
    assert "eigene Fortschreibung" in layout["title"]["text"]  # the subtitle explains the shading


@pytest.mark.parametrize("chart", [pay_as_you_go_chart, population_groups_chart])
def test_the_names_of_the_areas_stand_above_the_plot_centred_over_their_area(chart: Any) -> None:
    """Above the plot no line and no boundary of an area can cross a name, also in a narrow panel."""
    layout = figure(chart)["layout"]
    names = [item for item in layout["annotations"] if item["text"].startswith("Nach")]
    assert [name["x"] for name in names] == [(BSV_END + BFS_END) / 2, (BFS_END + LAST_YEAR) / 2]
    for name in names:
        assert (name["y"], name["yanchor"], name["xanchor"]) == (1, "bottom", "center")
        assert name["yref"].endswith("domain")
    panel_titles = [item for item in layout["annotations"] if "Jahre" in item["text"]]
    assert all(title["yshift"] > 0 for title in panel_titles)  # above the names


def notes_of(chart: dict[str, Any]) -> list[str]:
    return [
        item["text"] for item in chart["layout"].get("annotations", []) if item.get("yshift", 0) < 0
    ]


def test_every_chart_carries_the_credits_note_and_the_note_after_2040() -> None:
    for chart in SCENARIO_CHARTS:
        (note,) = notes_of(figure(chart))
        assert text("credits_note") in note.replace("<br>", " ")
        assert flat(short_note_after_bsv_comparison()) in flat(note)
        assert "Entscheid D-4.7" in note


def test_the_note_stays_inside_the_bottom_margin() -> None:
    for chart in SCENARIO_CHARTS:
        layout = figure(chart)["layout"]
        (note,) = [item for item in layout["annotations"] if item.get("yshift", 0) < 0]
        lines = note["text"].count("<br>") + 1
        assert layout["margin"]["b"] >= -note["yshift"] + 14 * lines


def test_a_chart_without_notes_has_none() -> None:
    assert notes_of(figure(fund_ratio_chart, with_notes=False)) == []


def test_chart_texts_come_from_the_catalogue() -> None:
    layout = figure(pay_as_you_go_chart)["layout"]
    assert layout["title"]["text"].startswith(text("pay_as_you_go_title"))
    assert layout["xaxis"]["title"]["text"] == text("year")
    assert layout["yaxis"]["title"]["text"] == "Mio. Franken, Preise 2025"
    assert layout["separators"] == ".’"


# --------------------------------------------------------------------------------------
# Tornado
# --------------------------------------------------------------------------------------


TORNADO_YEARS = (2040, 2070, 2100, 2130)


def synthetic_sensitivity() -> pd.DataFrame:
    """Three assumptions in four years for both key quantities; the widths differ."""
    rows = [
        {
            "group": "Gruppe",
            "label": label,
            "year": year,
            "quantity": quantity,
            "effect_low": low,
            "effect_high": high,
        }
        for year in TORNADO_YEARS
        for quantity in KEY_QUANTITIES
        for label, low, high in (
            ("klein", -1.0, 2.0),
            ("gross", -30.0, 25.0),
            ("mittel", 5.0, -9.0),
        )
    ]
    return pd.DataFrame(rows)


@pytest.mark.parametrize(("quantity", "year"), [*product(KEY_QUANTITIES, TORNADO_YEARS)])
def test_tornado_shows_both_values_of_each_assumption_widest_on_top(
    quantity: str, year: int
) -> None:
    chart = tornado_chart(synthetic_sensitivity(), quantity, year).to_dict()
    low, high = chart["data"]
    assert [low["name"], high["name"]] == ["Tiefer Wert der Annahme", "Hoher Wert der Annahme"]
    assert low["orientation"] == high["orientation"] == "h"
    assert (
        text("tornado_title", quantity=KEY_QUANTITIES[quantity], year=year)
        in (chart["layout"]["title"]["text"])
    )
    # Plotly draws the first label at the bottom: narrowest first, widest last (on top)
    assert list(low["y"]) == ["klein", "mittel", "gross"]
    assert list(low["x"]) == [-1.0, 5.0, -30.0]
    assert list(high["x"]) == [2.0, -9.0, 25.0]


def test_tornado_bars_are_neutral_and_never_in_the_colour_of_a_scenario() -> None:
    chart = tornado_chart(synthetic_sensitivity(), "fund_ratio", 2100).to_dict()
    colours = [trace["marker"]["color"] for trace in chart["data"]]
    assert colours == [TORNADO_COLOURS["low"], TORNADO_COLOURS["high"]]
    assert len(set(colours)) == 2
    assert not set(colours) & set(SCENARIO_COLOURS.values())


def test_tornado_names_quantity_and_year() -> None:
    chart = tornado_chart(synthetic_sensitivity(), "pay_as_you_go_share", 2040).to_dict()
    title = chart["layout"]["title"]["text"]
    assert title.startswith(f"{KEY_QUANTITIES['pay_as_you_go_share']}, 2040")
    assert chart["layout"]["barmode"] == "group"


def test_tornado_carries_the_note_after_2040_only_for_later_years() -> None:
    table = synthetic_sensitivity()
    after = notes_of(tornado_chart(table, "fund_ratio", 2100).to_dict())
    before = notes_of(tornado_chart(table, "fund_ratio", 2040).to_dict())
    assert flat(short_note_after_bsv_comparison()) in flat(after[0])
    assert flat(text("credits_note")) in flat(before[0]) and "Entscheid D-4.7" not in before[0]


def test_tornado_draws_the_real_sensitivity() -> None:
    years = [2070, 2100, 2130]
    table = sensitivity(years)
    for quantity, year in product(KEY_QUANTITIES, years):
        chart = tornado_chart(table, quantity, year).to_dict()
        rows = table[(table["quantity"] == quantity) & (table["year"] == year)]
        assert sorted(chart["data"][0]["y"]) == sorted(rows["label"])
        spans = rows.assign(span=(rows["effect_high"] - rows["effect_low"]).abs())
        assert chart["data"][0]["y"][-1] == spans.sort_values("span")["label"].iloc[-1]

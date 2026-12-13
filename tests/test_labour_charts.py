"""Chart of the contributions: model against the BSV, with the official horizon marked."""

from functools import cache
from typing import Any

import numpy as np
import pandas as pd

from ahv_model import paths
from ahv_model.charts import SCENARIO_COLOURS, contributions_chart
from ahv_model.model import Results, load_inputs, run
from ahv_model.reference import load_reference

SCENARIOS = ("base", "low", "high")
OFFICIAL_UNTIL = 2040
MODEL_YEARS = list(range(2025, 2071))
BSV_YEARS = list(range(2025, 2041))
NAMES = [
    "Modell Tief",
    "BSV tief",
    "Modell Basis",
    "BSV Referenz",
    "Modell Hoch",
    "BSV hoch",
]


@cache
def results(scenario: str) -> Results:
    return run(load_inputs(scenario))


@cache
def bsv_contributions() -> pd.DataFrame:
    reference = load_reference(paths.REFERENCE_DIR / "bsv_finanzperspektiven_2026.csv")
    return reference[
        (reference["quantity"] == "contributions")
        & (reference["variant"] == "geltende_ordnung")
        & (reference["price_basis"] == "konstante Preise 2025")
    ]


def figure_dict() -> dict[str, Any]:
    all_results = {scenario: results(scenario) for scenario in SCENARIOS}
    return contributions_chart(all_results, bsv_contributions(), OFFICIAL_UNTIL).to_dict()


def trace(name: str) -> dict[str, Any]:
    return next(trace for trace in figure_dict()["data"] if trace["name"] == name)


def test_chart_has_a_model_line_and_bsv_markers_per_scenario() -> None:
    data = figure_dict()["data"]
    assert [trace["name"] for trace in data] == NAMES
    assert [trace["mode"] for trace in data][1::2] == ["markers"] * 3
    assert all("lines" in trace["mode"] for trace in data[::2])


def test_model_lines_cover_2025_to_2070_and_bsv_markers_2025_to_2040() -> None:
    data = figure_dict()["data"]
    assert all(list(trace["x"]) == MODEL_YEARS for trace in data[::2])
    assert all(list(trace["x"]) == BSV_YEARS for trace in data[1::2])


def test_base_line_shows_the_contributions_in_billion_francs() -> None:
    expected = results("base").yearly["contributions_2025_prices"].loc[2025:2070] / 1000
    assert np.allclose(trace("Modell Basis")["y"], expected.to_numpy())
    assert 30 < min(trace("Modell Basis")["y"]) < 100  # billions, not millions


def test_bsv_markers_show_the_reference_in_billion_francs() -> None:
    bsv = bsv_contributions()
    for scenario, name in (("base", "BSV Referenz"), ("low", "BSV tief"), ("high", "BSV hoch")):
        rows = bsv[bsv["scenario"] == scenario].sort_values("year")
        assert np.allclose(trace(name)["y"], rows["value"].to_numpy() / 1000)


def test_model_and_bsv_share_the_colour_of_their_scenario() -> None:
    data = {trace["name"]: trace for trace in figure_dict()["data"]}
    pairs = {"base": ("Modell Basis", "BSV Referenz"), "low": ("Modell Tief", "BSV tief")}
    pairs["high"] = ("Modell Hoch", "BSV hoch")
    for scenario, (model, bsv) in pairs.items():
        assert data[model]["line"]["color"] == SCENARIO_COLOURS[scenario]
        assert data[bsv]["marker"]["color"] == SCENARIO_COLOURS[scenario]
        assert data[model]["legendgroup"] == data[bsv]["legendgroup"] == scenario


def test_base_line_is_the_most_prominent() -> None:
    widths = {name: trace(name)["line"]["width"] for name in ("Modell Tief", "Modell Basis")}
    assert widths["Modell Basis"] > widths["Modell Tief"]
    assert trace("Modell Hoch")["line"]["width"] == widths["Modell Tief"]


def test_the_official_horizon_is_shaded_and_named() -> None:
    layout = figure_dict()["layout"]
    shaded = next(shape for shape in layout["shapes"] if shape["type"] == "rect")
    assert (shaded["x0"], shaded["x1"]) == (OFFICIAL_UNTIL, 2070)
    assert (shaded["y0"], shaded["y1"], shaded["yref"]) == (0, 1, "paper")
    border = next(shape for shape in layout["shapes"] if shape["type"] == "line")
    assert border["x0"] == border["x1"] == OFFICIAL_UNTIL
    note = next(a for a in layout["annotations"] if a["text"] == "eigene Fortschreibung")
    assert note["x"] == OFFICIAL_UNTIL


def test_hover_names_the_continuation_after_the_horizon() -> None:
    base = trace("Modell Basis")
    custom = dict(zip(base["x"], base["customdata"], strict=True))
    assert custom[OFFICIAL_UNTIL] == "" and custom[OFFICIAL_UNTIL + 1] == ", eigene Fortschreibung"
    assert "Mrd. Franken" in base["hovertemplate"] and "%{customdata}" in base["hovertemplate"]


def test_line_ends_carry_a_direct_label_without_overlap() -> None:
    data = figure_dict()["data"]
    model = {trace["name"]: trace for trace in data[::2]}
    assert all(trace["text"][-1] == name for name, trace in model.items())
    assert len({trace["textposition"] for trace in model.values()}) == 3


def test_chart_has_german_titles_and_axes() -> None:
    layout = figure_dict()["layout"]
    assert layout["title"]["text"].startswith("Beiträge der Versicherten und der Arbeitgebenden")
    assert "konstanten Preisen 2025" in layout["title"]["text"]
    assert layout["xaxis"]["title"]["text"] == "Jahr"
    assert layout["yaxis"]["title"]["text"] == "Mrd. Franken, Preise 2025"
    assert list(layout["xaxis"]["range"]) == [2025, 2070]
    assert layout["separators"] == ".’"

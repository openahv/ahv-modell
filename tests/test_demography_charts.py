"""Charts of the demography: population pyramid and deviation from the BFS scenario."""

from typing import Any

import numpy as np
import pandas as pd

from ahv_model.charts import SCENARIO_COLOURS, bfs_deviation_chart, population_pyramid_chart

YEARS = np.arange(2025, 2101)
AGES = 111


def synthetic_population() -> np.ndarray:
    """Persons per [year, sex, age]: 100'000 men and 120'000 women per age, growing 1 % a year."""
    growth = 1.01 ** (YEARS - YEARS[0])
    by_sex = np.array([100_000.0, 120_000.0])
    return growth[:, None, None] * by_sex[None, :, None] * np.ones((1, 1, AGES))


def synthetic_comparison() -> pd.DataFrame:
    """Deviations for three quantities, three scenarios and the years 2026 to 2030."""
    limits = {"population_total": 0.005, "population_20_64": 0.01, "population_65_plus": 0.005}
    rows = [
        {
            "quantity": quantity,
            "scenario": scenario,
            "year": year,
            "deviation": shift * (year - 2025) / 1000,
            "limit": limit,
        }
        for quantity, limit in limits.items()
        for scenario, shift in {"base": -1.0, "low": 0.5, "high": 2.0}.items()
        for year in range(2026, 2031)
    ]
    return pd.DataFrame(rows)


def pyramid_traces() -> list[dict[str, Any]]:
    return population_pyramid_chart(YEARS, synthetic_population(), 2055).to_dict()["data"]


def deviation_figure() -> dict[str, Any]:
    return bfs_deviation_chart(synthetic_comparison()).to_dict()


def test_pyramid_draws_both_sexes_of_the_three_years() -> None:
    traces = pyramid_traces()
    own = "2100 (eigene Fortschreibung)"  # after the official horizon 2055
    assert [trace["name"] for trace in traces] == ["2025"] * 2 + ["2055"] * 2 + [own] * 2
    assert [trace["showlegend"] for trace in traces] == [True, False] * 3


def test_pyramid_years_differ_in_colour_and_dash() -> None:
    lines = [trace["line"] for trace in pyramid_traces()[::2]]
    assert len({line["color"] for line in lines}) == 3
    assert [line["dash"] for line in lines] == ["solid", "dash", "dot"]


def test_pyramid_men_left_women_right_in_thousands() -> None:
    men, women = (np.asarray(trace["x"]) for trace in pyramid_traces()[:2])
    assert (men == -100).all() and (women == 120).all()


def test_pyramid_has_age_on_the_y_axis() -> None:
    assert list(pyramid_traces()[0]["y"]) == list(range(AGES))


def test_pyramid_hover_shows_absolute_persons() -> None:
    men = pyramid_traces()[0]
    assert (np.asarray(men["customdata"]) == 100_000).all()
    assert "Alter" in men["hovertemplate"] and "2025" in men["hovertemplate"]


def test_pyramid_labels_each_outline_with_its_year() -> None:
    traces = pyramid_traces()
    assert [sorted(set(trace["text"]) - {""}) for trace in traces[::2]] == [
        ["2025"],
        ["2055"],
        ["2100"],
    ]


def test_pyramid_axes_and_annotations_are_german_without_minus_signs() -> None:
    layout = population_pyramid_chart(YEARS, synthetic_population(), 2055).to_dict()["layout"]
    assert layout["xaxis"]["title"]["text"] == "Personen (in Tausend)"
    assert layout["yaxis"]["title"]["text"] == "Alter"
    assert not any("-" in text or "−" in text for text in layout["xaxis"]["ticktext"])
    assert layout["yaxis"]["ticktext"][-1] == "110+"
    assert [annotation["text"] for annotation in layout["annotations"]] == ["Männer", "Frauen"]


def test_pyramid_title_names_the_scenario() -> None:
    figure = population_pyramid_chart(YEARS, synthetic_population(), 2055, scenario_label="Hoch")
    title = figure.to_dict()["layout"]["title"]["text"]
    assert title.startswith("Bevölkerung nach Alter und Geschlecht")
    assert "Ständige Wohnbevölkerung am 31. Dezember, Szenario Hoch" in title


def test_deviation_chart_has_a_line_per_scenario_and_panel() -> None:
    data = deviation_figure()["data"]
    assert [trace["name"] for trace in data] == ["Tief", "Basis", "Hoch"] * 3
    assert [trace["showlegend"] for trace in data] == [True] * 3 + [False] * 6
    assert [trace["xaxis"] for trace in data] == ["x"] * 3 + ["x2"] * 3 + ["x3"] * 3
    assert [trace["line"]["color"] for trace in data[:3]] == [
        SCENARIO_COLOURS[scenario] for scenario in ("low", "base", "high")
    ]


def test_deviation_chart_labels_line_ends_without_overlap() -> None:
    data = deviation_figure()["data"][:3]
    assert [trace["text"][-1] for trace in data] == ["Tief", "Basis", "Hoch"]
    # base ends lowest, then low, then high
    assert [trace["textposition"] for trace in data] == [
        "middle right",
        "bottom right",
        "top right",
    ]


def test_deviation_chart_shows_percent() -> None:
    base = deviation_figure()["data"][1]
    assert list(base["x"]) == [2026, 2027, 2028, 2029, 2030]
    assert np.allclose(base["y"], [-0.1, -0.2, -0.3, -0.4, -0.5])


def test_deviation_chart_names_the_tolerance_with_decimal_comma() -> None:
    annotations = deviation_figure()["layout"]["annotations"]
    texts = [annotation["text"] for annotation in annotations]
    assert texts[:3] == ["Total", "20 bis 64 Jahre", "Ab 65 Jahren"]
    assert texts[3:] == ["Toleranz ±0,5 %", "Toleranz ±1 %", "Toleranz ±0,5 %"]


def test_deviation_chart_draws_the_tolerance_band_and_keeps_it_in_view() -> None:
    layout = deviation_figure()["layout"]
    bands = [shape for shape in layout["shapes"] if shape["type"] == "rect"]
    assert [(band["y0"], band["y1"]) for band in bands] == [(-0.5, 0.5), (-1, 1), (-0.5, 0.5)]
    for axis, band in zip(("yaxis", "yaxis2", "yaxis3"), bands, strict=True):
        low, high = layout[axis]["range"]
        assert low < band["y0"] and band["y1"] < high


def test_deviation_chart_has_german_titles() -> None:
    layout = deviation_figure()["layout"]
    assert layout["title"]["text"].startswith("Abweichung der Bevölkerung vom BFS-Szenario")
    assert "Modell minus BFS, in Prozent des BFS-Werts" in layout["title"]["text"]
    assert layout["yaxis"]["title"]["text"] == "Abweichung vom BFS in %"
    assert layout["xaxis"]["title"]["text"] == "Jahr"

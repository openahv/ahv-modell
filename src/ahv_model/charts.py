"""Charts of the model results (presentation layer): they read result tables and never compute.

Two groups of charts. The charts of the method report show the population pyramid and the
deviation from the BFS (chapter «Demografie»), the contributions and the expenditure against the
BSV (chapters «Erwerb und Lohnsumme» and «Leistungen») and the tornado chart of the sensitivity
(chapter «Unsicherheit»). The scenario charts of the slides (:data:`SCENARIO_CHARTS`) show the
three BFS scenarios as lines, with the years after the official horizons shaded (chapter
«Unsicherheit», section «Grafiken»).

Charts only read the results of :func:`ahv_model.model.run` (Entscheid G-3.2 (Vier getrennte
Schichten)). Every text of a chart comes from the catalogue ``texts/de.yaml`` through
:func:`ahv_model.texts.text` (Entscheid G-2.2 (Textkatalog und Übersetzung)). Colours follow a
categorical palette whose first three slots stay apart for colour-blind readers; every line also
has a direct label, so its identity never depends on colour alone.
"""

from __future__ import annotations

import math
import textwrap
from collections.abc import Callable
from dataclasses import dataclass
from itertools import pairwise
from typing import TYPE_CHECKING

import numpy as np
import pandas as pd
import plotly.graph_objects as go
from plotly.subplots import make_subplots

from ahv_model.finance_comparison import (
    last_year_of_bsv_comparison,
    short_note_after_bsv_comparison,
)
from ahv_model.parameters import BASE
from ahv_model.scenarios import KEY_QUANTITIES, SCENARIO_LABELS
from ahv_model.texts import text

if TYPE_CHECKING:
    from ahv_model.model import Results

SCENARIO_COLOURS: dict[str, str] = {"low": "#257de0", "base": "#f47230", "high": "#00b894"}
"""Colour per official scenario (fixed order, never cycled)."""

TEXT_PRIMARY = "#191919"
"""Colour of titles and of the direct labels of lines."""

TEXT_SECONDARY = "#666666"
"""Colour of axes, notes and the names of shaded areas."""

GRID = "#e6e6e6"
"""Colour of the grid lines and of the shaded areas."""

YEAR_COLOURS: tuple[str, ...] = ("#191919", "#257de0", "#f47230")
YEAR_DASHES: tuple[str, ...] = ("solid", "dash", "dot")
"""Colour and dash of the first, second and third year of the pyramid. The pyramid shows one
scenario only, so the colours carry no scenario meaning; the dashes keep the years apart
without colour."""

CONTRIBUTIONS_YEARS: tuple[int, int] = (2025, 2070)
"""First and last year shown in the contributions chart (display window, not a model input)."""

EXPENDITURE_YEARS: tuple[int, int] = (2025, 2130)
"""First and last year shown in the expenditure chart (display window, not a model input)."""

CHART_HEIGHT = 450
"""Height in pixels of a chart (the default of Plotly)."""

TOP_MARGIN = 100
"""Top margin in pixels of a chart: room for the title and its subtitle (the default of Plotly)."""

AREA_NAMES_ROOM = 20
"""Pixels that the names of the shaded areas add to the top margin of a scenario chart: they stand
above the plot. The chart grows by as many pixels, so the plot area stays the same."""

AREA_NAME_LINE = 16
"""Pixels of one line of the name of a shaded area (font size 10). The panel titles of a chart with
several panels move up by as much, so the names fit under them."""

BOTTOM_MARGIN = 90
"""Bottom margin in pixels of a chart: room for the axis title and the legend."""

FOOTNOTE_ROOM = 45
"""Pixels that a note under the legend adds to the bottom margin. The chart grows by as many
pixels, so the plot area and the place of the legend stay the same."""

NOTE_LINE_HEIGHT = 14
"""Pixels that each further line of a note adds to the bottom margin."""

FOOTNOTE_SHIFT = -110
"""Distance in pixels from the lower edge of the plot to the top of a note under the legend. The
legend starts 65 pixels below the plot and may need two rows when the chart is narrow."""

NOTE_WIDTH = 100
"""Characters per line of a note under a scenario chart or the tornado chart (Plotly does not
wrap a note by itself)."""

CONTINUATION_OPACITY: tuple[float, float] = (0.35, 0.8)
"""Opacity of the shading after the end of the BSV and after the end of the BFS: two steps."""

POPULATION_GROUPS: tuple[str, str, str] = (
    "population_0_19",
    "population_20_64",
    "population_65_plus",
)
"""Columns of the three age groups of the population chart, in display order."""

TORNADO_ROW_HEIGHT = 36
"""Pixels that each assumption adds to the height of the tornado chart."""

TORNADO_COLOURS: dict[str, str] = {"low": TEXT_SECONDARY, "high": "#a6a6a6"}
"""Colours of the bars for the low and the high value of an assumption: a dark and a light grey.
The three scenario colours stay with the scenarios, so a bar never reads as a scenario."""

LINE_WIDTH_HIGHLIGHT = 3
LINE_WIDTH_OTHER = 1.5
"""Widths in pixels of the line of the chosen scenario and of the others."""


@dataclass(frozen=True)
class Extra:
    """An additional parameter set, drawn dashed next to the BFS line it changes.

    The set is a scenario file of ``parameters/scenarios/`` (Entscheid Q-2.5 (Szenariodateien)).
    Its effect is read against the scenario it starts from, so it stands next to that line
    (Entscheid L-2.1 (Wirkung der Parametersätze und Tabelle «Alle Annahmen»)).

    Attributes
    ----------
    label : str
        Label of the set (``label`` in its file); it names the deviation from the official
        scenario.
    based_on : str
        The BFS scenario the set deviates from: ``low``, ``base`` or ``high``.
    results : Results
        Run of :func:`ahv_model.model.run` with the set.
    """

    label: str
    based_on: str
    results: Results


def _tick_step(maximum: float) -> float:
    """Round tick step (1, 2 or 5 times a power of ten) that gives about four ticks per side."""
    raw = maximum / 4
    magnitude = 10 ** math.floor(math.log10(raw))
    return next(factor * magnitude for factor in (1, 2, 5, 10) if factor * magnitude >= raw)


def _swiss_integer(value: float) -> str:
    """Whole number with the Swiss thousands separator ’ (for tick labels without minus sign)."""
    return f"{abs(value):,.0f}".replace(",", "’")


def _label_positions(ends: dict[str, float]) -> dict[str, str]:
    """Text position per line end: lowest end below, middle at, highest above (no overlap)."""
    ranked = sorted(ends, key=lambda key: ends[key])
    return dict(zip(ranked, ("bottom right", "middle right", "top right"), strict=False))


def population_pyramid_chart(
    years: np.ndarray,
    population: np.ndarray,
    official_until: int,
    shown_years: tuple[int, ...] = (2025, 2055, 2100),
    scenario_label: str = SCENARIO_LABELS[BASE],
) -> go.Figure:
    """Population pyramid with one outline per shown year, men left and women right.

    Chapter «Demografie», section «Ergebnisse». Years after ``official_until`` are the model's own
    continuation (Entscheid A-3.1 (Geburten, Wanderung und Geschlechterverhältnis nach 2055)); the
    legend and the subtitle say so.

    Parameters
    ----------
    years : numpy.ndarray
        Model years, e.g. 2025 to 2130.
    population : numpy.ndarray
        Persons per ``[year, sex, age]`` (sex 0 = men, 1 = women; the last age is the open class
        «110 und mehr»), from the demography result of a run.
    official_until : int
        Last year with official assumptions (``official_until`` of the demography result).
    shown_years : tuple of int, optional
        Years to draw, at most three (one colour and dash each).
    scenario_label : str, optional
        German label of the scenario, shown in the subtitle.

    Returns
    -------
    plotly.graph_objects.Figure
        One line per year and sex in thousand persons, labelled with the year at its widest age.
    """
    ages = np.arange(population.shape[2])
    sides = ((text("men"), -1, "middle left"), (text("women"), 1, "middle right"))
    figure = go.Figure()
    widest = 0.0
    for year, colour, dash in zip(shown_years, YEAR_COLOURS, YEAR_DASHES, strict=False):
        by_sex = population[int(np.flatnonzero(years == year)[0])]
        name = (
            str(year)
            if year <= official_until
            else text("pyramid_year_continued", year=year, continuation=text("continuation"))
        )
        for sex, (label, sign, position) in enumerate(sides):
            persons = by_sex[sex]
            widest = max(widest, float(persons.max()) / 1000)
            peak = int(np.argmax(persons))
            figure.add_trace(
                go.Scatter(
                    x=(sign * persons / 1000).tolist(),
                    y=ages.tolist(),
                    name=name,
                    legendgroup=str(year),
                    showlegend=sex == 0,
                    mode="lines+text",
                    line={"color": colour, "width": 2, "dash": dash},
                    text=[str(year) if age == peak else "" for age in ages],
                    textposition=position,
                    textfont={"color": colour, "size": 12},
                    cliponaxis=False,
                    customdata=persons.tolist(),
                    hovertemplate=text("pyramid_hover", side=label, year=year),
                )
            )
    step = _tick_step(widest)
    half = step * math.ceil(widest / step)
    ticks = np.arange(-half, half + step / 2, step)
    top = int(ages[-1])
    age_ticks = list(range(0, top + 1, 10))
    for label, sign, _ in sides:
        figure.add_annotation(
            text=label,
            x=0.5 + 0.48 * sign,
            y=0.98,
            xref="paper",
            yref="paper",
            xanchor="left" if sign < 0 else "right",
            yanchor="top",
            showarrow=False,
            font={"color": TEXT_PRIMARY, "size": 13},
        )
    subtitle = text("pyramid_subtitle", scenario=scenario_label, year=official_until)
    figure.update_layout(
        title=_title(text("pyramid_title"), subtitle),
        hovermode="closest",
        plot_bgcolor="#ffffff",
        paper_bgcolor="#ffffff",
        font={"color": TEXT_SECONDARY, "family": "system-ui, sans-serif"},
        legend={"orientation": "h", "y": -0.2, "title": {"text": text("year")}},
        margin={"r": 60, "b": 90},
        separators=".’",
    )
    figure.update_xaxes(
        title=text("pyramid_x_axis"),
        range=[-1.15 * half, 1.15 * half],
        tickvals=ticks.tolist(),
        ticktext=[_swiss_integer(tick) for tick in ticks],
        gridcolor=GRID,
        zeroline=True,
        zerolinecolor=TEXT_SECONDARY,
    )
    figure.update_yaxes(
        title=text("pyramid_y_axis"),
        range=[0, top],
        tickvals=age_ticks,
        ticktext=[f"{age}+" if age == top else str(age) for age in age_ticks],
        gridcolor=GRID,
        zeroline=False,
    )
    return figure


def bfs_deviation_chart(comparison: pd.DataFrame) -> go.Figure:
    """Deviation of the model population from the BFS scenario, one panel per quantity.

    Chapter «Demografie», section «Abgleich mit dem BFS»: tolerances of Entscheid A-4.1
    (Prüfschwellen gegen die Bevölkerungsszenarien), start with the population of the BFS
    scenario after Entscheid A-4.2 (Startbestand für den Abgleich mit dem BFS).

    Parameters
    ----------
    comparison : pandas.DataFrame
        Columns ``quantity``, ``scenario``, ``year``, ``deviation`` (signed share: model minus
        BFS, over BFS) and ``limit`` (tolerance as a share); the three scenarios stacked, as
        returned by :func:`ahv_model.validation.compare_population_with_bfs`.

    Returns
    -------
    plotly.graph_objects.Figure
        Three panels (total, 20 to 64 years, 65 years and older) in percent of the BFS value;
        the tolerance is a shaded band around the zero line.
    """
    panels = (
        ("population_total", text("panel_total")),
        ("population_20_64", text("panel_age_20_64")),
        ("population_65_plus", text("panel_age_65_plus")),
    )
    figure = make_subplots(
        rows=1,
        cols=len(panels),
        subplot_titles=[title for _, title in panels],
        horizontal_spacing=0.09,
    )
    figure.update_annotations(font={"color": TEXT_PRIMARY, "size": 13})
    for column, (quantity, _) in enumerate(panels, start=1):
        rows = comparison[comparison["quantity"] == quantity]
        limit = 100 * float(rows["limit"].iloc[0])
        # horizontal band and zero line across the whole panel ("x domain" is 0 to 1 of the axis)
        figure.add_shape(
            type="rect",
            xref="x domain",
            x0=0,
            x1=1,
            y0=-limit,
            y1=limit,
            fillcolor=GRID,
            opacity=0.7,
            line_width=0,
            layer="below",
            row=1,
            col=column,
        )
        figure.add_shape(
            type="line",
            xref="x domain",
            x0=0,
            x1=1,
            y0=0,
            y1=0,
            line={"color": TEXT_SECONDARY, "width": 1},
            row=1,
            col=column,
        )
        lines = {
            scenario: rows[rows["scenario"] == scenario].sort_values("year")
            for scenario in SCENARIO_LABELS
        }
        lines = {scenario: line for scenario, line in lines.items() if not line.empty}
        positions = _label_positions(
            {scenario: float(line["deviation"].iloc[-1]) for scenario, line in lines.items()}
        )
        for scenario, line in lines.items():
            label = SCENARIO_LABELS[scenario]
            figure.add_trace(
                go.Scatter(
                    x=line["year"].tolist(),
                    y=(100 * line["deviation"]).tolist(),
                    name=label,
                    legendgroup=scenario,
                    showlegend=column == 1,
                    mode="lines+text",
                    line={"color": SCENARIO_COLOURS[scenario], "width": 2},
                    text=[""] * (len(line) - 1) + [label],
                    textposition=positions[scenario],
                    textfont={"color": TEXT_PRIMARY, "size": 12},
                    cliponaxis=False,
                    hovertemplate=text("deviation_hover", label=label),
                ),
                row=1,
                col=column,
            )
        tolerance = f"{limit:g}".replace(".", ",")
        figure.add_annotation(
            text=text("deviation_tolerance", value=tolerance),
            x=int(rows["year"].min()),
            y=limit,
            xanchor="left",
            yanchor="bottom",
            showarrow=False,
            font={"color": TEXT_SECONDARY, "size": 11},
            row=1,
            col=column,
        )
        deviation = 100 * rows["deviation"]
        low, high = min(-limit, float(deviation.min())), max(limit, float(deviation.max()))
        padding = 0.15 * (high - low)
        figure.update_yaxes(range=[low - padding, high + padding], row=1, col=column)
    figure.update_layout(
        title=_title(text("deviation_title"), text("deviation_subtitle")),
        hovermode="x",
        plot_bgcolor="#ffffff",
        paper_bgcolor="#ffffff",
        font={"color": TEXT_SECONDARY, "family": "system-ui, sans-serif"},
        legend={"orientation": "h", "y": -0.25, "title": {"text": text("scenario")}},
        margin={"r": 60, "b": 90},
        separators=".’",
    )
    figure.update_xaxes(title=text("year"), showgrid=False, linecolor=GRID)
    figure.update_yaxes(gridcolor=GRID, zeroline=False)
    figure.update_yaxes(title=text("deviation_axis"), row=1, col=1)
    return figure


def contributions_chart(
    results: dict[str, Results], bsv: pd.DataFrame, official_until: int, note: str = ""
) -> go.Figure:
    """Contributions of the insured and the employers: model against the BSV, 2025 to 2070.

    Chapter «Erwerb und Lohnsumme», section «Abgleich mit dem BSV». The model line is drawn per
    scenario over the whole display window. The BSV publishes the contributions only until
    2040, so its values are open circles for those years and nothing after. Both are compared
    at constant prices of 2025: the model divides by its own price index, and the BSV publishes
    this price basis too (Entscheid Q-3.1 (Referenzwerte und Preisbasis)). Years after
    ``official_until`` are the model's own continuation (Entscheid L-1.5 (Annahmen nach den
    amtlichen Horizonten)); they lie in a shaded area named «eigene Fortschreibung».

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``low``, ``base`` and ``high``; the chart reads the column
        ``contributions_2025_prices`` of ``yearly``, in million francs at prices of 2025.
    bsv : pandas.DataFrame
        BSV reference values of the quantity ``contributions`` (current law, constant prices of
        2025) with the columns ``scenario``, ``year`` and ``value`` in million francs, as
        filtered by the caller from the reference file.
    official_until : int
        Last year of the official data of module B (2040); later years are shaded.
    note : str, optional
        Note under the chart on the values after the comparison with the BSV (Entscheid D-4.7
        (Hinweis bei Ergebnissen nach 2040)); none if empty.

    Returns
    -------
    plotly.graph_objects.Figure
        Billion francs at prices of 2025: solid model lines (the base scenario thicker) and open
        circles for the BSV values, one colour per scenario for both.
    """
    subtitle = text(
        "contributions_subtitle", year=official_until, continuation=text("continuation")
    )
    return _model_against_bsv_chart(
        results,
        bsv,
        official_until,
        column="contributions_2025_prices",
        years=CONTRIBUTIONS_YEARS,
        title=text("contributions_title"),
        subtitle=subtitle,
        footnote=note,
    )


def expenditure_chart(
    results: dict[str, Results], bsv: pd.DataFrame, official_until: int, note: str = ""
) -> go.Figure:
    """Expenditure of the AHV: model against the BSV, 2025 to 2130.

    Chapter «Leistungen», section «Abgleich mit dem BSV». The model line is drawn per scenario
    over the whole display window. The BSV publishes the expenditure of the reference scenario
    only until 2040, so its values are open circles for those years in the colour of the
    reference scenario and nothing after. Both are compared at constant prices of 2025
    (Entscheid Q-3.1 (Referenzwerte und Preisbasis)). Years after ``official_until`` are the
    model's own continuation (Entscheid L-1.5 (Annahmen nach den amtlichen Horizonten)); they
    lie in a shaded area named «eigene Fortschreibung». Under the chart stands the short wording
    on the child-raising and care credits (Entscheid C-3.4 (Erziehungs- und
    Betreuungsgutschriften); Art. 29sexies and 29septies AHVG).

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``low``, ``base`` and ``high``; the chart reads the column
        ``expenditure_2025_prices`` of ``yearly``, in million francs at prices of 2025.
    bsv : pandas.DataFrame
        BSV reference values of the quantity ``expenditure`` (current law, constant prices of
        2025) with the columns ``scenario``, ``year`` and ``value`` in million francs. Only the
        reference scenario (``base``) is drawn.
    official_until : int
        Last year of the official data of module C (2040); later years are shaded.
    note : str, optional
        Second note under the chart, on the values after the comparison with the BSV (Entscheid
        D-4.7 (Hinweis bei Ergebnissen nach 2040)); none if empty.

    Returns
    -------
    plotly.graph_objects.Figure
        Billion francs at prices of 2025: three solid model lines (the base scenario thicker) and
        one series of open circles for the BSV reference scenario.
    """
    subtitle = text("expenditure_subtitle", year=official_until, continuation=text("continuation"))
    return _model_against_bsv_chart(
        results,
        bsv[bsv["scenario"] == BASE],
        official_until,
        column="expenditure_2025_prices",
        years=EXPENDITURE_YEARS,
        title=text("expenditure_title"),
        subtitle=subtitle,
        # one note per line: together they are wider than the chart
        footnote="<br>".join(part for part in (text("credits_note"), note) if part),
    )


def _title(title: str, subtitle: str) -> dict[str, object]:
    """Title of a chart with its subtitle in small type on a second line."""
    return {"text": f"{title}<br><sup>{subtitle}</sup>", "font": {"color": TEXT_PRIMARY}}


def _style(figure: go.Figure, title: str, subtitle: str, footnote: str) -> None:
    """Title, background, font, legend, margins and note of a chart with a time axis."""
    room = _note_room(footnote)
    figure.update_layout(
        title=_title(title, subtitle),
        hovermode="x",
        plot_bgcolor="#ffffff",
        paper_bgcolor="#ffffff",
        font={"color": TEXT_SECONDARY, "family": "system-ui, sans-serif"},
        legend={"orientation": "h", "y": -0.25},
        margin={"r": 120, "b": BOTTOM_MARGIN + room},
        height=CHART_HEIGHT + room if footnote else None,
        separators=".’",
    )
    if footnote:
        _add_footnote(figure, footnote)


def _note_room(note: str) -> int:
    """Pixels the bottom margin grows for a note (lines are separated by ``<br>``); 0 if empty."""
    if not note:
        return 0
    return FOOTNOTE_ROOM + NOTE_LINE_HEIGHT * note.count("<br>")


def _add_footnote(figure: go.Figure, note: str) -> None:
    """Put a note in small type under the legend, aligned with the left edge of the plot."""
    figure.add_annotation(
        text=note,
        x=0,
        y=0,
        xref="paper",
        yref="paper",
        xanchor="left",
        yanchor="top",
        align="left",
        yshift=FOOTNOTE_SHIFT,
        showarrow=False,
        font={"color": TEXT_SECONDARY, "size": 11},
    )


def _model_against_bsv_chart(
    results: dict[str, Results],
    bsv: pd.DataFrame,
    official_until: int,
    *,
    column: str,
    years: tuple[int, int],
    title: str,
    subtitle: str,
    footnote: str = "",
) -> go.Figure:
    """Model lines per scenario in billion francs, open circles for the BSV values of each one."""
    first, last = years
    figure = go.Figure()
    figure.add_shape(
        type="rect",
        xref="x",
        yref="paper",
        x0=official_until,
        x1=last,
        y0=0,
        y1=1,
        fillcolor=GRID,
        opacity=0.5,
        line_width=0,
        layer="below",
    )
    figure.add_shape(
        type="line",
        xref="x",
        yref="paper",
        x0=official_until,
        x1=official_until,
        y0=0,
        y1=1,
        line={"color": TEXT_SECONDARY, "width": 1, "dash": "dash"},
        layer="below",
    )
    figure.add_annotation(
        text=text("continuation"),
        x=official_until,
        y=1,
        xref="x",
        yref="paper",
        xanchor="left",
        yanchor="top",
        xshift=6,
        showarrow=False,
        font={"color": TEXT_SECONDARY, "size": 11},
    )
    model_labels = {
        scenario: text("model_line", scenario=label) for scenario, label in SCENARIO_LABELS.items()
    }
    bsv_labels = {
        "low": text("bsv_marker_low"),
        BASE: text("bsv_marker_base"),
        "high": text("bsv_marker_high"),
    }
    shown = {
        scenario: results[scenario].yearly[column].loc[first:last] / 1000
        for scenario in SCENARIO_LABELS
        if scenario in results
    }
    positions = _label_positions(
        {scenario: float(line.iloc[-1]) for scenario, line in shown.items()}
    )
    for scenario, line in shown.items():
        colour = SCENARIO_COLOURS[scenario]
        label = model_labels[scenario]
        line_years = line.index.tolist()
        figure.add_trace(
            go.Scatter(
                x=line_years,
                y=line.tolist(),
                name=label,
                legendgroup=scenario,
                mode="lines+text",
                line={"color": colour, "width": 3 if scenario == "base" else 1.5},
                text=[""] * (len(line) - 1) + [label],
                textposition=positions[scenario],
                textfont={"color": TEXT_PRIMARY, "size": 12},
                cliponaxis=False,
                customdata=[
                    ""
                    if year <= official_until
                    else text("hover_continuation", continuation=text("continuation"))
                    for year in line_years
                ],
                hovertemplate=text("hover_model_billion", label=label),
            )
        )
        reference = bsv[bsv["scenario"] == scenario].sort_values("year")
        reference = reference[reference["year"].between(first, last)]
        if reference.empty:  # a scenario the BSV does not publish gets no circles
            continue
        bsv_label = bsv_labels[scenario]
        figure.add_trace(
            go.Scatter(
                x=reference["year"].tolist(),
                y=(reference["value"] / 1000).tolist(),
                name=bsv_label,
                legendgroup=scenario,
                mode="markers",
                marker={
                    "symbol": "circle-open",
                    "size": 8,
                    "color": colour,
                    "line": {"width": 2, "color": colour},
                },
                hovertemplate=text("hover_bsv_billion", label=bsv_label),
            )
        )
    _style(figure, title, subtitle, footnote)
    figure.update_xaxes(title=text("year"), range=[first, last], showgrid=False, linecolor=GRID)
    figure.update_yaxes(
        title=text("axis_billion_2025"), gridcolor=GRID, zeroline=False, tickformat=",.0f"
    )
    return figure


# --------------------------------------------------------------------------------------
# Scenario charts of the slides: the three BFS scenarios as lines, and the tornado chart
# --------------------------------------------------------------------------------------

Panel = tuple[str, Callable[[pd.DataFrame], pd.Series]]
"""Title of a panel and the function that takes its quantity from the yearly table."""


def scenario_name(scenario: str) -> str:
    """Name of an official scenario in legends: «BFS tief», «BFS Referenz» or «BFS hoch».

    The names describe the population, not the state of the AHV (Entscheid L-1.1 (Drei
    Szenarien des BFS)).

    Parameters
    ----------
    scenario : str
        ``low``, ``base`` or ``high``.

    Returns
    -------
    str
        The name, from the text catalogue.
    """
    names = {
        "low": text("scenario_low"),
        BASE: text("scenario_base"),
        "high": text("scenario_high"),
    }
    return names[scenario]


def chart_notes(after_bsv: bool = True) -> list[str]:
    """Notes under a scenario chart, the tornado chart and on the slides, one text each.

    The short wording on the child-raising and care credits (Entscheid C-3.4 (Erziehungs- und
    Betreuungsgutschriften); Art. 29sexies and 29septies AHVG) and, if the chart shows values
    after the comparison with the BSV, the note of Entscheid D-4.7 (Hinweis bei Ergebnissen nach
    2040).

    Parameters
    ----------
    after_bsv : bool, optional
        Whether the chart shows values after the last year of the comparison with the BSV.

    Returns
    -------
    list of str
        The notes, without line breaks.
    """
    notes = [text("credits_note")]
    if after_bsv:
        notes.append(short_note_after_bsv_comparison())
    return notes


def _wrapped(notes: list[str]) -> str:
    """Notes as lines of at most :data:`NOTE_WIDTH` characters, joined by ``<br>`` for Plotly."""
    return "<br>".join(textwrap.fill(note, NOTE_WIDTH).replace("\n", "<br>") for note in notes)


def pay_as_you_go_chart(
    results: dict[str, Results],
    extra: Extra | None = None,
    highlight: str = BASE,
    with_notes: bool = True,
) -> go.Figure:
    """Pay-as-you-go result of the AHV per BFS scenario, at prices of 2025.

    Chapter «Finanzierung und Fonds», @eq-umlageergebnis: revenue without capital income minus
    expenditure. The zigzag comes from the pension adjustment every second year (Art. 33ter
    AHVG). The lines are the three BFS scenarios (Entscheid L-1.1 (Drei Szenarien des BFS)); the
    years after the official horizons are shaded as the model's own continuation (Entscheid
    L-1.5 (Annahmen nach den amtlichen Horizonten)).

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``low``, ``base`` and ``high``; the chart reads the column
        ``pay_as_you_go_result_2025_prices`` of ``yearly``, in million francs at prices of 2025.
    extra : Extra or None, optional
        An additional parameter set, drawn dashed next to the BFS line it changes.
    highlight : str, optional
        The scenario drawn thick (``low``, ``base`` or ``high``); the others are thin.
    with_notes : bool, optional
        Put the notes of :func:`chart_notes` under the chart. Slides show them as text and leave
        them out of the picture.

    Returns
    -------
    plotly.graph_objects.Figure
        Million francs at prices of 2025, one line per BFS scenario. The years after the end of
        the BSV and after the end of the BFS are shaded in two steps, named above the plot.
    """
    return _scenario_chart(
        results,
        extra,
        highlight,
        with_notes,
        panels=[("", lambda yearly: yearly["pay_as_you_go_result_2025_prices"])],
        title=text("pay_as_you_go_title"),
        subtitle=text("pay_as_you_go_subtitle"),
        y_title=text("axis_million_francs_2025"),
        unit=text("unit_million_francs"),
        number_format=",.0f",
    )


def fund_ratio_chart(
    results: dict[str, Results],
    extra: Extra | None = None,
    highlight: str = BASE,
    with_notes: bool = True,
) -> go.Figure:
    """Fund of the AHV at the end of the year in percent of the expenditure of the year.

    Chapter «Finanzierung und Fonds», section «Kennzahlen» (Entscheid D-3.1 (Kennzahlen)). The
    law sets one year's expenditure, 100 percent, as the level the fund should not fall below as
    a rule (Art. 107 Abs. 3 AHVG). Lines and shading as in :func:`pay_as_you_go_chart`.

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``low``, ``base`` and ``high``; the chart reads the column
        ``fund_ratio`` of ``yearly``, in percent.
    extra : Extra or None, optional
        An additional parameter set, drawn dashed next to the BFS line it changes.
    highlight : str, optional
        The scenario drawn thick (``low``, ``base`` or ``high``); the others are thin.
    with_notes : bool, optional
        Put the notes of :func:`chart_notes` under the chart.

    Returns
    -------
    plotly.graph_objects.Figure
        Percent of one year's expenditure, one line per BFS scenario, continuation shaded.
    """
    return _scenario_chart(
        results,
        extra,
        highlight,
        with_notes,
        panels=[("", lambda yearly: yearly["fund_ratio"])],
        title=text("fund_ratio_title"),
        subtitle=text("fund_ratio_subtitle"),
        y_title=text("axis_percent_of_expenditure"),
        unit=text("unit_percent"),
        number_format=",.0f",
    )


def workers_per_pensioner_chart(
    results: dict[str, Results],
    extra: Extra | None = None,
    highlight: str = BASE,
    with_notes: bool = True,
) -> go.Figure:
    """Contributing labour force per old-age pension, per BFS scenario.

    Chapter «Finanzierung und Fonds», section «Kennzahlen» (Entscheid D-3.1 (Kennzahlen)): the
    contributing labour force of the resident population plus the foreign cross-border commuters,
    per old-age pension in Switzerland and abroad (formula in
    :mod:`ahv_model.finance.indicators`). Lines and shading as in :func:`pay_as_you_go_chart`.

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``low``, ``base`` and ``high``; the chart reads the column
        ``workers_per_pensioner`` of ``yearly``, in persons per pension.
    extra : Extra or None, optional
        An additional parameter set, drawn dashed next to the BFS line it changes.
    highlight : str, optional
        The scenario drawn thick (``low``, ``base`` or ``high``); the others are thin.
    with_notes : bool, optional
        Put the notes of :func:`chart_notes` under the chart.

    Returns
    -------
    plotly.graph_objects.Figure
        Persons per old-age pension, one line per BFS scenario, continuation shaded.
    """
    return _scenario_chart(
        results,
        extra,
        highlight,
        with_notes,
        panels=[("", lambda yearly: yearly["workers_per_pensioner"])],
        title=text("workers_per_pensioner_title"),
        subtitle=text("workers_per_pensioner_subtitle"),
        y_title=text("axis_workers_per_pensioner"),
        unit=text("unit_workers_per_pensioner"),
        number_format=".1f",
    )


def required_contribution_chart(
    results: dict[str, Results],
    extra: Extra | None = None,
    highlight: str = BASE,
    with_notes: bool = True,
) -> go.Figure:
    """Additional wage percentages that would balance the pay-as-you-go result, per BFS scenario.

    Chapter «Finanzierung und Fonds», section «Kennzahlen» (Entscheid D-3.1 (Kennzahlen)):
    percentage points of the contribution rate, positive when money is missing. Lines and shading
    as in :func:`pay_as_you_go_chart`.

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``low``, ``base`` and ``high``; the chart reads the column
        ``required_contribution_points`` of ``yearly``, in percentage points.
    extra : Extra or None, optional
        An additional parameter set, drawn dashed next to the BFS line it changes.
    highlight : str, optional
        The scenario drawn thick (``low``, ``base`` or ``high``); the others are thin.
    with_notes : bool, optional
        Put the notes of :func:`chart_notes` under the chart.

    Returns
    -------
    plotly.graph_objects.Figure
        Percentage points of the contribution rate, one line per BFS scenario, continuation
        shaded.
    """
    return _scenario_chart(
        results,
        extra,
        highlight,
        with_notes,
        panels=[("", lambda yearly: yearly["required_contribution_points"])],
        title=text("required_contribution_title"),
        subtitle=text("required_contribution_subtitle"),
        y_title=text("axis_contribution_points"),
        unit=text("unit_percentage_points"),
        number_format=".1f",
    )


def required_vat_chart(
    results: dict[str, Results],
    extra: Extra | None = None,
    highlight: str = BASE,
    with_notes: bool = True,
) -> go.Figure:
    """Additional VAT percentages that would balance the pay-as-you-go result, per BFS scenario.

    Chapter «Finanzierung und Fonds», section «Kennzahlen» (Entscheid D-3.1 (Kennzahlen)):
    percentage points of VAT, positive when money is missing. Lines and shading as in
    :func:`pay_as_you_go_chart`.

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``low``, ``base`` and ``high``; the chart reads the column
        ``required_vat_points`` of ``yearly``, in percentage points.
    extra : Extra or None, optional
        An additional parameter set, drawn dashed next to the BFS line it changes.
    highlight : str, optional
        The scenario drawn thick (``low``, ``base`` or ``high``); the others are thin.
    with_notes : bool, optional
        Put the notes of :func:`chart_notes` under the chart.

    Returns
    -------
    plotly.graph_objects.Figure
        VAT percentage points, one line per BFS scenario, continuation shaded.
    """
    return _scenario_chart(
        results,
        extra,
        highlight,
        with_notes,
        panels=[("", lambda yearly: yearly["required_vat_points"])],
        title=text("required_vat_title"),
        subtitle=text("required_vat_subtitle"),
        y_title=text("axis_vat_points"),
        unit=text("unit_percentage_points"),
        number_format=".1f",
    )


def population_groups_chart(
    results: dict[str, Results],
    extra: Extra | None = None,
    highlight: str = BASE,
    with_notes: bool = True,
) -> go.Figure:
    """Permanent resident population on 31 December in three age groups, one panel each.

    Chapter «Demografie»; the groups are 0 to 19, 20 to 64 and 65 and older (columns
    ``population_0_19``, ``population_20_64`` and ``population_65_plus``). After 2055 the
    population is the model's own continuation (Entscheid A-3.1 (Geburten, Wanderung und
    Geschlechterverhältnis nach 2055)). Lines and shading as in :func:`pay_as_you_go_chart`; the
    narrow panels name the shaded areas with their first year only.

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``low``, ``base`` and ``high``; the chart reads the three columns
        of ``yearly``, in persons.
    extra : Extra or None, optional
        An additional parameter set, drawn dashed next to the BFS line it changes.
    highlight : str, optional
        The scenario drawn thick (``low``, ``base`` or ``high``); the others are thin.
    with_notes : bool, optional
        Put the notes of :func:`chart_notes` under the chart.

    Returns
    -------
    plotly.graph_objects.Figure
        Three panels in million persons, one line per BFS scenario, continuation shaded.
    """
    titles = (text("panel_age_0_19"), text("panel_age_20_64"), text("panel_age_65_plus"))
    panels: list[Panel] = [
        (title, lambda yearly, column=column: yearly[column] / 1e6)
        for title, column in zip(titles, POPULATION_GROUPS, strict=True)
    ]
    return _scenario_chart(
        results,
        extra,
        highlight,
        with_notes,
        panels=panels,
        title=text("population_title"),
        subtitle=text("population_subtitle"),
        y_title=text("axis_million_persons"),
        unit=text("unit_million_persons"),
        number_format=".1f",
    )


SCENARIO_CHARTS = (
    pay_as_you_go_chart,
    fund_ratio_chart,
    workers_per_pensioner_chart,
    required_contribution_chart,
    required_vat_chart,
    population_groups_chart,
)
"""The charts with the three BFS scenarios as lines, in the order of the slides."""


def _scenario_chart(
    results: dict[str, Results],
    extra: Extra | None,
    highlight: str,
    with_notes: bool,
    *,
    panels: list[Panel],
    title: str,
    subtitle: str,
    y_title: str,
    unit: str,
    number_format: str,
) -> go.Figure:
    """One line per BFS scenario in each panel, an additional set dashed, continuation shaded."""
    reference = results[BASE]
    years = reference.yearly.index
    first, last = int(years[0]), int(years[-1])
    several = len(panels) > 1
    figure = make_subplots(
        rows=1,
        cols=len(panels),
        subplot_titles=[panel_title for panel_title, _ in panels] if several else None,
        horizontal_spacing=0.08,
    )
    # the panel titles move up one line: the names of the shaded areas stand under them
    figure.update_annotations(font={"color": TEXT_PRIMARY, "size": 13}, yshift=AREA_NAME_LINE)
    bsv_end, bfs_end = reference.labour.official_until, reference.demography.official_until
    if several:  # narrow panels: the years only, the subtitle explains the shading
        labels = (
            text("continuation_short", year=bsv_end),
            text("continuation_short", year=bfs_end),
        )
    else:
        continuation = text("continuation")
        labels = (
            text("continuation_after_bsv", year=bsv_end, continuation=continuation),
            text("continuation_after_bfs", year=bfs_end, continuation=continuation),
        )
    for column, (_, quantity) in enumerate(panels, start=1):
        _shade_continuation(
            figure, column, (bsv_end, bfs_end, last), labels if column == 1 else None
        )
        _add_scenario_lines(
            figure, column, len(panels), results, extra, highlight, quantity, unit, number_format
        )
    notes = _wrapped(chart_notes()) if with_notes else ""
    _style(figure, title, subtitle, notes)
    figure.update_layout(
        margin={"t": TOP_MARGIN + AREA_NAMES_ROOM},
        height=CHART_HEIGHT + AREA_NAMES_ROOM + _note_room(notes),
    )
    figure.update_xaxes(title=text("year"), range=[first, last], showgrid=False, linecolor=GRID)
    figure.update_yaxes(
        gridcolor=GRID, zeroline=True, zerolinecolor=TEXT_SECONDARY, tickformat=number_format
    )
    figure.update_yaxes(title=y_title, row=1, col=1)
    return figure


def _shade_continuation(
    figure: go.Figure,
    column: int,
    bounds: tuple[int, int, int],
    labels: tuple[str, str] | None,
) -> None:
    """Shade the years from end of BSV to end of BFS, and after; name each area above the plot."""
    for (start, end), opacity, label in zip(
        pairwise(bounds), CONTINUATION_OPACITY, labels or (None, None), strict=True
    ):
        figure.add_shape(
            type="rect",
            xref="x",
            yref="y domain",
            x0=start,
            x1=end,
            y0=0,
            y1=1,
            fillcolor=GRID,
            opacity=opacity,
            line_width=0,
            layer="below",
            row=1,
            col=column,
        )
        figure.add_shape(
            type="line",
            xref="x",
            yref="y domain",
            x0=start,
            x1=start,
            y0=0,
            y1=1,
            line={"color": TEXT_SECONDARY, "width": 1, "dash": "dash"},
            layer="below",
            row=1,
            col=column,
        )
        if label:
            # Above the plot, centred over its area: no line of the chart and no boundary reaches
            # there, also when the area is narrower than its name.
            figure.add_annotation(
                text=label,
                x=(start + end) / 2,
                y=1,
                xref="x",
                yref="y domain",
                xanchor="center",
                yanchor="bottom",
                showarrow=False,
                font={"color": TEXT_SECONDARY, "size": 10},
                row=1,
                col=column,
            )


def _add_scenario_lines(
    figure: go.Figure,
    column: int,
    n_columns: int,
    results: dict[str, Results],
    extra: Extra | None,
    highlight: str,
    quantity: Callable[[pd.DataFrame], pd.Series],
    unit: str,
    number_format: str,
) -> None:
    """The BFS scenarios and the additional set in one panel; line ends named in the last one."""
    lines = {
        scenario: quantity(results[scenario].yearly)
        for scenario in SCENARIO_LABELS
        if scenario in results
    }
    positions = _label_positions(
        {scenario: float(line.iloc[-1]) for scenario, line in lines.items()}
    )
    for scenario, line in lines.items():
        name = scenario_name(scenario)
        end_label = name if column == n_columns else ""
        figure.add_trace(
            go.Scatter(
                x=line.index.tolist(),
                y=line.tolist(),
                name=name,
                legendgroup=scenario,
                showlegend=column == 1,
                mode="lines+text",
                line={
                    "color": SCENARIO_COLOURS[scenario],
                    "width": LINE_WIDTH_HIGHLIGHT if scenario == highlight else LINE_WIDTH_OTHER,
                },
                text=[""] * (len(line) - 1) + [end_label],
                textposition=positions[scenario],
                textfont={"color": TEXT_PRIMARY, "size": 12},
                cliponaxis=False,
                hovertemplate=text(
                    "hover_line", label=name, number_format=number_format, unit=unit
                ),
            ),
            row=1,
            col=column,
        )
    if extra is None:
        return
    line = quantity(extra.results.yearly)
    # named in the legend only: its label is too long for the end of the line
    figure.add_trace(
        go.Scatter(
            x=line.index.tolist(),
            y=line.tolist(),
            name=extra.label,
            legendgroup="extra",
            showlegend=column == 1,
            mode="lines",
            line={
                "color": SCENARIO_COLOURS[extra.based_on],
                "width": LINE_WIDTH_HIGHLIGHT,
                "dash": "dash",
            },
            hovertemplate=text(
                "hover_line", label=extra.label, number_format=number_format, unit=unit
            ),
        ),
        row=1,
        col=column,
    )


def tornado_chart(table: pd.DataFrame, quantity: str, year: int) -> go.Figure:
    """Effect of each assumption on a key quantity in one year, as horizontal bars.

    Chapter «Unsicherheit», section «Sensitivität»: the effect is @eq-tornado, one assumption at
    a time at its low or high value, all others as in the reference scenario (Entscheid L-3.1
    (Bandbreiten der Sensitivität)). The note on the values after the comparison with the BSV
    (Entscheid D-4.7 (Hinweis bei Ergebnissen nach 2040)) stands under the chart only if the
    year lies after it.

    Parameters
    ----------
    table : pandas.DataFrame
        Result of :func:`ahv_model.scenarios.sensitivity` with the columns ``label``, ``year``,
        ``quantity``, ``effect_low`` and ``effect_high``; effects in percentage points of the
        expenditure of the year.
    quantity : str
        Key quantity, a key of :data:`ahv_model.scenarios.KEY_QUANTITIES`.
    year : int
        The year shown.

    Returns
    -------
    plotly.graph_objects.Figure
        Two bars per assumption in percentage points (its low and its high value, in the greys of
        :data:`TORNADO_COLOURS`) around zero, sorted by the width between them, the widest on top.
    """
    rows = table[(table["quantity"] == quantity) & (table["year"] == year)]
    # Plotly draws the first row at the bottom: the narrowest first
    rows = rows.assign(span=(rows["effect_high"] - rows["effect_low"]).abs()).sort_values("span")
    figure = go.Figure()
    sides = (
        ("effect_low", "low", text("tornado_low")),
        ("effect_high", "high", text("tornado_high")),
    )
    for column, scenario, name in sides:
        figure.add_trace(
            go.Bar(
                x=rows[column].tolist(),
                y=rows["label"].tolist(),
                orientation="h",
                name=name,
                marker_color=TORNADO_COLOURS[scenario],
                hovertemplate=text("tornado_hover", side=name),
            )
        )
    notes = _wrapped(chart_notes(after_bsv=year > last_year_of_bsv_comparison()))
    _style(
        figure,
        text("tornado_title", quantity=KEY_QUANTITIES[quantity], year=year),
        text("tornado_subtitle"),
        notes,
    )
    figure.update_layout(
        barmode="group",
        hovermode="closest",
        height=CHART_HEIGHT + TORNADO_ROW_HEIGHT * len(rows) + _note_room(notes),
        margin={"r": 40},
        legend={"y": -0.09},
    )
    figure.update_xaxes(
        title=text("tornado_axis"), gridcolor=GRID, zerolinecolor=TEXT_SECONDARY, tickformat=","
    )
    figure.update_yaxes(automargin=True)
    return figure

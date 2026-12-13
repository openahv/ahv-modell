"""Slides on the push of a button: ``uv run ahv slides --scenario base``.

One PowerPoint file per scenario: a title slide, one slide for each scenario chart
(:data:`ahv_model.charts.SCENARIO_CHARTS`) and the slides of all assumptions. The chart pictures
come from Plotly through kaleido; kaleido needs a browser (Chrome or Edge) on the computer.

Everything is made anew from the model on every call, so a change of a parameter or a scenario
file changes the slides without manual work (Entscheid G-3.1 (Ein Rechenkern)). Texts come from
the catalogue ``texts/de.yaml`` (Entscheid G-2.2 (Textkatalog und Übersetzung)); every chart slide
and every slide of assumptions carries the notes of :func:`ahv_model.charts.chart_notes`
(Entscheid C-3.4 (Erziehungs- und Betreuungsgutschriften), Entscheid D-4.7 (Hinweis bei
Ergebnissen nach 2040)). Method report: chapter «Unsicherheit», section «Grafiken».
"""

from __future__ import annotations

import math
from collections.abc import Iterable
from io import BytesIO
from pathlib import Path

import kaleido
import plotly.graph_objects as go
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.presentation import Presentation as Deck
from pptx.slide import Slide
from pptx.table import Table
from pptx.text.text import _Paragraph
from pptx.util import Inches, Pt

from ahv_model import paths
from ahv_model.charts import (
    SCENARIO_CHARTS,
    TEXT_PRIMARY,
    TEXT_SECONDARY,
    Extra,
    chart_notes,
    scenario_name,
)
from ahv_model.docs_build import short_spec
from ahv_model.model import run
from ahv_model.parameters import (
    Parameter,
    ParameterError,
    ParameterKind,
    Scenario,
    load_parameter_set,
    load_scenario,
    resolve,
)
from ahv_model.scenarios import SCENARIO_LABELS
from ahv_model.sources import SourceRegistry, load_sources
from ahv_model.tables import load_tables
from ahv_model.texts import text

SLIDE_SIZE = (13.333, 7.5)
"""Width and height of a slide in inches (16:9)."""

MARGIN = 0.5
"""Margin of a slide in inches."""

IMAGE_SIZE = (960, 410)
"""Size of a chart picture in layout pixels. On the slide it is as wide as the text, so a font of
12 pixels is about 11 points."""

IMAGE_SCALE = 2
"""Factor of the picture resolution over the layout pixels."""

ROWS_PER_SLIDE = 8
"""Parameters on one slide of the assumptions."""

COLUMN_WIDTHS = (3.1, 2.4, 0.9, 1.3, 4.6)
"""Widths in inches of the columns of the table of assumptions: label, value, kind, set by,
source."""

SOURCES_SHOWN = 2
"""Titles of sources named in a row of the table; the others are counted."""

EMPTY = "–"
"""Cell without a value (an official value is set by its source, not by a person)."""


def build_slides(scenario: str, out: Path) -> int:
    """Write the slides of a scenario as a PowerPoint file.

    The charts always show the three BFS scenarios (Entscheid L-1.1 (Drei Szenarien des BFS)),
    the chosen one thick. A scenario file is drawn dashed next to the line it deviates from
    (Entscheid Q-2.5 (Szenariodateien)); the slides of assumptions show its values in bold.

    Parameters
    ----------
    scenario : str
        ``base``, ``low``, ``high`` or the path of a scenario file from ``parameters/scenarios/``.
    out : pathlib.Path
        The file to write; its folder is created.

    Returns
    -------
    int
        The number of slides.

    Raises
    ------
    ParameterError
        If a file is invalid, or the scenario file has its own model years (a back-calculation
        is no projection).
    kaleido.errors.ChromeNotFoundError
        If kaleido finds no browser to draw the charts.
    """
    registry = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, registry)
    tables = load_tables(parameter_set, registry, paths.REPO_ROOT)
    results = {name: run(resolve(parameter_set, name, tables)) for name in SCENARIO_LABELS}
    own = (
        None
        if scenario in SCENARIO_LABELS
        else load_scenario(Path(scenario), parameter_set, registry)
    )
    if own is None:
        name, official, highlight, extra = scenario_name(scenario), scenario, scenario, None
    else:
        if own.years is not None:
            raise ParameterError(text("slides_own_years", label=own.label))
        name, official, highlight = own.label, own.based_on, own.based_on
        extra = Extra(own.label, own.based_on, run(resolve(parameter_set, own, tables)))

    deck = Presentation()
    deck.slide_width, deck.slide_height = (Inches(size) for size in SLIDE_SIZE)
    _title_slide(deck, name, scenario_name(official) if extra else None)
    kaleido.start_sync_server(silence_warnings=True)
    try:
        for chart in SCENARIO_CHARTS:
            figure = chart(results, extra=extra, highlight=highlight, with_notes=False)
            _chart_slide(deck, figure)
    finally:
        kaleido.stop_sync_server(silence_warnings=True)
    _assumption_slides(deck, parameter_set.parameters.values(), registry, official, own, name)
    out.parent.mkdir(parents=True, exist_ok=True)
    deck.save(str(out))
    return len(deck.slides)


def _slide(deck: Deck, title: str, top: float, size: int) -> Slide:
    """A slide with its title (a real title, so outline and screen readers find it)."""
    slide = deck.slides.add_slide(deck.slide_layouts[5])  # layout «title only»
    shape = slide.shapes.title
    assert shape is not None
    width = SLIDE_SIZE[0] - 2 * MARGIN
    shape.left, shape.top, shape.width, shape.height = (
        Inches(MARGIN),
        Inches(top),
        Inches(width),
        Inches(0.7),
    )
    shape.text_frame.word_wrap = True
    paragraph = shape.text_frame.paragraphs[0]
    paragraph.alignment = PP_ALIGN.LEFT
    _write(paragraph, title, size, bold=True, colour=TEXT_PRIMARY)
    return slide


def _write(paragraph: _Paragraph, content: str, size: int, bold: bool, colour: str | None) -> None:
    """The text of a paragraph as one run with its own font (all viewers honour that)."""
    run = paragraph.add_run()
    run.text = content
    run.font.size = Pt(size)
    run.font.bold = bold
    if colour is not None:
        run.font.color.rgb = RGBColor.from_string(colour.removeprefix("#"))


def _add_text(slide: Slide, lines: list[str], top: float, size: int, secondary: bool) -> None:
    """Text over the width of the slide, one paragraph per line."""
    width = SLIDE_SIZE[0] - 2 * MARGIN
    box = slide.shapes.add_textbox(Inches(MARGIN), Inches(top), Inches(width), Inches(0.4))
    box.text_frame.word_wrap = True
    colour = TEXT_SECONDARY if secondary else TEXT_PRIMARY
    for index, line in enumerate(lines):
        paragraph = box.text_frame.paragraphs[0] if index == 0 else box.text_frame.add_paragraph()
        _write(paragraph, line, size, bold=False, colour=colour)


def _title_slide(deck: Deck, scenario: str, based_on: str | None) -> None:
    """Title, the scenario and, for an additional set, the line it deviates from."""
    slide = _slide(deck, text("slides_title"), top=2.2, size=36)
    lines = [text("slides_scenario", scenario=scenario)]
    if based_on is not None:
        lines.append(text("slides_extra", scenario=based_on))
    _add_text(slide, lines, top=3.5, size=22, secondary=False)
    _add_text(slide, [text("slides_subtitle")], top=5.4, size=16, secondary=True)


def _split_title(figure: go.Figure) -> tuple[str, str]:
    """Title and subtitle of a chart (``title<br><sup>subtitle</sup>``)."""
    title, _, subtitle = figure.to_dict()["layout"]["title"]["text"].partition("<br><sup>")
    return title, subtitle.removesuffix("</sup>")


def _chart_slide(deck: Deck, figure: go.Figure) -> None:
    """A slide with the title and subtitle of the chart, the picture and the notes."""
    title, subtitle = _split_title(figure)
    slide = _slide(deck, title, top=0.25, size=26)
    _add_text(slide, [subtitle], top=0.95, size=14, secondary=True)
    # the title stands on the slide; the top margin keeps room for the names of the shaded areas
    figure.update_layout(title=None, margin={"t": 40}, width=IMAGE_SIZE[0], height=IMAGE_SIZE[1])
    png = kaleido.calc_fig_sync(
        figure,
        opts={
            "format": "png",
            "width": IMAGE_SIZE[0],
            "height": IMAGE_SIZE[1],
            "scale": IMAGE_SCALE,
        },
    )
    width = SLIDE_SIZE[0] - 2 * MARGIN
    picture = slide.shapes.add_picture(
        BytesIO(png), Inches(MARGIN), Inches(1.4), width=Inches(width)
    )
    picture._element.xpath("p:nvPicPr/p:cNvPr")[0].set("descr", title)  # alternative text
    _add_text(slide, chart_notes(), top=6.75, size=10, secondary=True)


def _assumption_slides(
    deck: Deck,
    parameters: Iterable[Parameter],
    registry: SourceRegistry,
    official: str,
    own: Scenario | None,
    scenario: str,
) -> None:
    """Slides with every parameter once: label, value, kind, who set it and the source."""
    rows = [_assumption_row(parameter, registry, official, own) for parameter in parameters]
    pages = math.ceil(len(rows) / ROWS_PER_SLIDE)
    header = [
        text("assumptions_col_label"),
        text("assumptions_col_value"),
        text("assumptions_col_kind"),
        text("assumptions_col_set_by"),
        text("assumptions_col_source"),
    ]
    notes = chart_notes()
    if own is not None:
        notes.insert(0, text("assumptions_changed", scenario=scenario_name(official)))
    for page in range(pages):
        title = text("assumptions_title", scenario=scenario, page=page + 1, pages=pages)
        slide = _slide(deck, title, top=0.2, size=22)
        _add_table(slide, header, rows[page * ROWS_PER_SLIDE : (page + 1) * ROWS_PER_SLIDE])
        _add_text(slide, notes, top=6.75, size=10, secondary=True)


def _assumption_row(
    parameter: Parameter, registry: SourceRegistry, official: str, own: Scenario | None
) -> tuple[list[str], bool]:
    """The five cells of a parameter and whether the scenario file changes its value."""
    # a deviation of the scenario file brings its own value, kind, author and sources
    override = own.overrides.get(parameter.id) if own is not None else None
    if override is None:
        spec, kind, set_by, refs = (
            parameter.spec_for(official),
            parameter.kind,
            parameter.set_by,
            parameter.sources,
        )
    else:
        kind = ParameterKind(override.kind) if override.kind else parameter.kind
        spec, set_by, refs = override.spec, override.set_by, override.sources
    kinds = {
        ParameterKind.OFFICIAL: text("kind_official"),
        ParameterKind.ASSUMPTION: text("kind_assumption"),
        ParameterKind.CALIBRATION: text("kind_calibration"),
    }
    titles = list(dict.fromkeys(registry.sources[ref.id].title for ref in refs))
    shown = titles[:SOURCES_SHOWN]
    if len(titles) > SOURCES_SHOWN:
        shown[-1] += " " + text("assumptions_more_sources", count=len(titles) - SOURCES_SHOWN)
    cells = [
        f"{parameter.label}\n({parameter.id})",
        f"{short_spec(spec, parameter.unit)}\n{parameter.unit}",
        kinds[kind],
        set_by or EMPTY,
        "\n".join(shown),
    ]
    return cells, override is not None


def _add_table(slide: Slide, header: list[str], rows: list[tuple[list[str], bool]]) -> None:
    """The table of assumptions; a value that deviates from the official scenario is bold."""
    shape = slide.shapes.add_table(
        len(rows) + 1,
        len(header),
        Inches(MARGIN),
        Inches(1.0),
        Inches(sum(COLUMN_WIDTHS)),
        Inches(0.4 * (len(rows) + 1)),
    )
    table = shape.table
    for column, width in enumerate(COLUMN_WIDTHS):
        table.columns[column].width = Inches(width)
    for column, label in enumerate(header):
        _fill(table, 0, column, label, bold=True)
    for row, (cells, changed) in enumerate(rows, start=1):
        for column, content in enumerate(cells):
            _fill(table, row, column, content, bold=changed and column == 1)


def _fill(table: Table, row: int, column: int, content: str, bold: bool) -> None:
    """Write text into a table cell in small type, one paragraph per line."""
    frame = table.cell(row, column).text_frame
    for index, line in enumerate(content.splitlines()):
        paragraph = frame.paragraphs[0] if index == 0 else frame.add_paragraph()
        _write(paragraph, line, 8, bold, colour=None)

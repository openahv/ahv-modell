"""Slides on the push of a button: a scenario change makes all charts and slides anew."""

import math
import re
from collections.abc import Iterator
from pathlib import Path

import pytest
from kaleido.errors import ChromeNotFoundError
from pptx import Presentation
from pptx.shapes.autoshape import Shape
from pptx.shapes.graphfrm import GraphicFrame
from pptx.shapes.picture import Picture
from pptx.slide import Slide
from pptx.table import Table, _Row

from ahv_model import paths
from ahv_model.charts import SCENARIO_CHARTS
from ahv_model.cli import main
from ahv_model.finance_comparison import short_note_after_bsv_comparison
from ahv_model.parameters import Parameter, ParameterError, load_parameter_set
from ahv_model.slides import ROWS_PER_SLIDE, build_slides
from ahv_model.sources import load_sources
from ahv_model.texts import text

SET_FILE = paths.SCENARIOS_DIR / "geburtenrate_alternativ_basis.yaml"
FERTILITY = {"total_fertility_rate", "total_fertility_rate_after_2055"}
CHART_TITLES = [
    "Umlageergebnis der AHV",
    "Fonds der AHV in Prozent der Jahresausgaben",
    "Erwerbstätige pro Rentnerin und Rentner",
    "Nötige zusätzliche Lohnprozente",
    "Nötige zusätzliche Mehrwertsteuerprozente",
    "Bevölkerung nach Altersgruppen",
]


class Deck:
    """The slides of a file, read back."""

    def __init__(self, file: Path) -> None:
        self.slides = list(Presentation(str(file)).slides)

    def title(self, slide: Slide) -> str:
        assert slide.shapes.title is not None
        return slide.shapes.title.text_frame.text

    def texts(self, slide: Slide) -> str:
        """The text of the slide outside the title and the table."""
        return "\n".join(
            shape.text_frame.text
            for shape in slide.shapes
            if isinstance(shape, Shape) and shape != slide.shapes.title
        )

    def picture(self, slide: Slide) -> Picture:
        (picture,) = [shape for shape in slide.shapes if isinstance(shape, Picture)]
        return picture

    def table(self, slide: Slide) -> Table:
        (frame,) = [shape for shape in slide.shapes if isinstance(shape, GraphicFrame)]
        return frame.table

    def chart_slides(self) -> list[Slide]:
        return self.slides[1 : 1 + len(SCENARIO_CHARTS)]

    def assumption_slides(self) -> list[Slide]:
        return self.slides[1 + len(SCENARIO_CHARTS) :]

    def rows(self, slide: Slide) -> list[_Row]:
        """The rows of the table without the header."""
        table = self.table(slide)
        return [table.rows[index] for index in range(1, len(table.rows))]

    def values(self) -> dict[str, tuple[str, bool]]:
        """Parameter -> (value cell, whether the value is bold) from the assumption slides."""
        cells = {}
        for slide in self.assumption_slides():
            for row in self.rows(slide):
                runs = [r for p in row.cells[1].text_frame.paragraphs for r in p.runs]
                cells[parameter_of(row.cells[0].text)] = (
                    row.cells[1].text,
                    all(run.font.bold for run in runs),
                )
        return cells


@pytest.fixture(scope="module")
def decks(tmp_path_factory: pytest.TempPathFactory) -> Iterator[dict[str, Deck]]:
    folder = tmp_path_factory.mktemp("slides")
    files = {"base": folder / "base.pptx", "alt": folder / "alt.pptx"}
    try:
        build_slides("base", files["base"])
        build_slides(str(SET_FILE), files["alt"])
    except ChromeNotFoundError:
        pytest.skip("kaleido findet auf diesem Rechner keinen Browser für die Bilder der Grafiken")
    yield {name: Deck(file) for name, file in files.items()}


def parameters() -> dict[str, Parameter]:
    registry = load_sources(paths.SOURCES_FILE)
    return load_parameter_set(paths.BASE_PARAMETERS_FILE, registry).parameters


def parameter_of(label_cell: str) -> str:
    """The parameter ID in the last line of the label cell: the label and ``(id)``."""
    match = re.search(r"\((\w+)\)$", label_cell)
    assert match is not None, label_cell
    return match.group(1)


# --------------------------------------------------------------------------------------
# Structure and notes
# --------------------------------------------------------------------------------------


def test_a_deck_has_a_title_slide_the_charts_and_the_assumptions(decks: dict[str, Deck]) -> None:
    pages = math.ceil(len(parameters()) / ROWS_PER_SLIDE)
    for deck in decks.values():
        assert len(deck.slides) == 1 + len(SCENARIO_CHARTS) + pages
        assert deck.title(deck.slides[0]) == text("slides_title")
        assert [deck.title(slide) for slide in deck.chart_slides()] == CHART_TITLES
        titles = [deck.title(slide) for slide in deck.assumption_slides()]
        assert len(titles) == pages
        assert all(title.startswith("Annahmen und Parameter") for title in titles)
        assert titles[-1].endswith(f"(Seite {pages} von {pages})")


def test_the_title_slide_names_the_scenario(decks: dict[str, Deck]) -> None:
    base = decks["base"].texts(decks["base"].slides[0])
    assert "Szenario: BFS Referenz" in base
    alt = decks["alt"].texts(decks["alt"].slides[0])
    assert "Szenario: Geburtenrate alternativ, Referenz (Annahme: 1,28 statt 1,40)" in alt
    assert "kein Szenario des Bundes" in alt


def test_every_chart_slide_and_assumption_slide_carries_both_notes(
    decks: dict[str, Deck],
) -> None:
    for deck in decks.values():
        for slide in [*deck.chart_slides(), *deck.assumption_slides()]:
            words = deck.texts(slide)
            assert text("credits_note") in words
            assert short_note_after_bsv_comparison() in words


def test_a_chart_slide_has_a_subtitle_and_a_picture_with_alternative_text(
    decks: dict[str, Deck],
) -> None:
    deck = decks["base"]
    for slide in deck.chart_slides():
        assert len(deck.texts(slide).splitlines()) >= 3  # subtitle and two notes
        picture = deck.picture(slide)
        assert picture.image.blob[:8] == b"\x89PNG\r\n\x1a\n"
        (description,) = picture._element.xpath("p:nvPicPr/p:cNvPr/@descr")
        assert description == deck.title(slide)


# --------------------------------------------------------------------------------------
# A scenario change makes everything anew
# --------------------------------------------------------------------------------------


def test_the_pictures_change_with_the_scenario(decks: dict[str, Deck]) -> None:
    base, alt = decks["base"], decks["alt"]
    for first, second in zip(base.chart_slides(), alt.chart_slides(), strict=True):
        assert base.picture(first).image.blob != alt.picture(second).image.blob


def test_the_assumptions_show_the_value_of_the_scenario_and_mark_the_deviation(
    decks: dict[str, Deck],
) -> None:
    base, alt = decks["base"].values(), decks["alt"].values()
    assert {name for name in base if base[name][0] != alt[name][0]} == FERTILITY
    assert {name for name in alt if alt[name][1]} == FERTILITY  # only these are bold
    assert not any(bold for _, bold in base.values())
    assert "2025: 1,28" in alt["total_fertility_rate"][0]
    first = decks["alt"].assumption_slides()[0]
    assert "Fett gedruckte Werte weichen vom Szenario «BFS Referenz» ab." in decks["alt"].texts(
        first
    )


def test_every_parameter_stands_exactly_once_on_the_assumption_slides(
    decks: dict[str, Deck],
) -> None:
    expected = sorted(parameters())
    for deck in decks.values():
        ids = [
            parameter_of(row.cells[0].text)
            for slide in deck.assumption_slides()
            for row in deck.rows(slide)
        ]
        assert sorted(ids) == expected


def test_a_row_names_label_value_kind_who_set_it_and_the_title_of_the_source(
    decks: dict[str, Deck],
) -> None:
    deck = decks["base"]
    rows = {
        parameter_of(row.cells[0].text): [cell.text for cell in row.cells]
        for slide in deck.assumption_slides()
        for row in deck.rows(slide)
    }
    registry = load_sources(paths.SOURCES_FILE)
    parameter = parameters()["total_fertility_rate_after_2055"]
    fertility = rows["total_fertility_rate_after_2055"]
    assert fertility[0].startswith(parameter.label)
    assert fertility[2] == "Annahme"
    assert fertility[3] == parameter.set_by
    assert registry.sources[parameter.sources[0].id].title in fertility[4]
    official = rows["contribution_rate_employee"]
    assert official[2] == "amtlich" and official[3] == "–"


def test_a_scenario_file_with_its_own_years_gives_no_slides(tmp_path: Path) -> None:
    file = paths.SCENARIOS_DIR / "rueckrechnung_2023.yaml"
    with pytest.raises(ParameterError, match="eigene Modelljahre"):
        build_slides(str(file), tmp_path / "x.pptx")


# --------------------------------------------------------------------------------------
# Command line
# --------------------------------------------------------------------------------------


def test_the_command_names_the_default_file_after_the_scenario(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    made: list[tuple[str, Path]] = []
    monkeypatch.setattr("ahv_model.slides.build_slides", lambda s, out: made.append((s, out)) or 21)
    assert main(["slides"]) == 0
    assert main(["slides", "--scenario", str(SET_FILE)]) == 0
    assert main(["slides", "--scenario", "low", "--out", "x/y.pptx"]) == 0
    assert made == [
        ("base", Path("out") / "folien-base.pptx"),
        (str(SET_FILE), Path("out") / "folien-geburtenrate_alternativ_basis.pptx"),
        ("low", Path("x/y.pptx")),
    ]
    assert "21 Folien gespeichert" in capsys.readouterr().out


def test_the_command_says_so_when_kaleido_finds_no_browser(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def no_browser(scenario: str, out: Path) -> int:
        raise ChromeNotFoundError("kein Browser")

    monkeypatch.setattr("ahv_model.slides.build_slides", no_browser)
    assert main(["slides"]) == 1
    assert "braucht kaleido einen Browser" in capsys.readouterr().out


def test_the_command_reports_a_missing_scenario_file(
    capsys: pytest.CaptureFixture[str], tmp_path: Path
) -> None:
    assert main(["slides", "--scenario", str(tmp_path / "gibt-es-nicht.yaml")]) == 1
    assert "FEHLER  Szenariodatei nicht gefunden" in capsys.readouterr().out

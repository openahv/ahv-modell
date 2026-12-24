"""The four charts that show no official figure but a calculation of the model (``web/fakten/``).

The numbers must be those of the model today, the needed points must fill the gap, and nobody may
take a calculation for a measurement or a forecast.
"""

from __future__ import annotations

from typing import Any

import pytest

from ahv_model import web_export
from ahv_model.reference import load_reference
from tests.test_plattform_grafiken_fakten import bauen, daten, load, paths

rechnungen = load("fakten_rechnungen", paths.REPO_ROOT / "scripts" / "fakten_rechnungen.py")
ROWS = load_reference(rechnungen.TARGET).to_dict("records")
OURS = (
    "wann-ist-das-geld-aufgebraucht",
    "wie-viel-mehr-mehrwertsteuer",
    "wie-viel-mehr-lohnbeitrag",
    "was-bringt-wie-viel",
)


@pytest.fixture(scope="module")
def charts() -> dict[str, Any]:
    return daten.load_facts()


def stored(quantity: str, scenario: str, year: int) -> float:
    """One value of the table."""
    keys = ("quantity", "scenario", "year")
    (found,) = (r for r in ROWS if tuple(r[key] for key in keys) == (quantity, scenario, year))
    return float(found["value"])


def test_the_table_is_what_the_model_says_today() -> None:
    """After a change of the model: ``uv run python scripts/fakten_rechnungen.py``."""
    rows = [*rechnungen.fonds(), *rechnungen.bedarf(), *rechnungen.massnahmen()]
    assert len(rows) == len(ROWS) > 400
    assert rechnungen.differences(rows) == []
    changed = [{**rows[0], "value": rows[0]["value"] * 1.0001}, *rows[1:]]
    assert len(rechnungen.differences(changed)) == 1
    assert len(rechnungen.differences(rows[1:])) == 1, "a row nobody calculates any more"


@pytest.mark.parametrize("scenario", web_export.OFFICIAL)
@pytest.mark.parametrize("start", [2028, 2030, 2040])
def test_the_needed_points_fill_the_gap(scenario: str, start: int) -> None:
    """Set with the sliders of the calculator, the answer brings the fund to one year in 2050.

    The slider for VAT ends at 3 points in all. Where the answer lies beyond, only the contributions
    are tested this way.
    """
    law = web_export.resolved_settings(web_export.BASE, {}).values

    def higher(share: float, *names: str) -> dict[str, Any]:
        return {n: {"reform": {"value": float(law[n][-1]) + share, "start": start}} for n in names}

    vat = stored("vat_points", scenario, start)
    contributions = stored("contribution_points", scenario, start)
    settings = [higher(contributions / 200, *web_export.NEED_CONTRIBUTIONS)]
    if float(law[web_export.NEED_VAT][-1]) + vat <= 3:
        settings.append(higher(vat, web_export.NEED_VAT))
    assert len(settings) == 2 or (scenario, start) in {("low", 2030), ("low", 2040), ("base", 2040)}
    for values in settings:
        fund = rechnungen.yearly_of(scenario, values)["fund_ratio"]
        assert fund.loc[2050] == pytest.approx(100, abs=0.01)
    assert rechnungen.unchanged(scenario)["fund_ratio"].loc[2050] < 100, "ohne Erhöhung fehlt Geld"


def test_the_chart_of_the_fund_says_the_same_as_the_website(charts: dict[str, Any]) -> None:
    """The year on the chart is the year the calculator calls «aufgebraucht»."""
    chart = charts["wann-ist-das-geld-aufgebraucht"]
    for name, scenario, year in (
        ("mitte", "base", 2045),
        ("tief", "low", 2039),
        ("hoch", "high", None),
    ):
        marks = web_export.landmarks(rechnungen.unchanged(scenario))
        assert marks["fund_used_up_first"] == year
        assert (str(year) in chart.fact.content.statement) is (year is not None)
        assert min(chart.series[name].values.values()) > 0 if year is None else True
    months = charts["fonds-in-monaten"].series["ohne_iv"].at(2025)
    assert chart.series["mitte"].at(2025) == pytest.approx(months), "zwei Grafiken, eine Zahl"


@pytest.mark.parametrize("name", OURS)
def test_a_calculation_names_the_model_and_its_day(charts: dict[str, Any], name: str) -> None:
    sources = daten.load_source_texts()
    chart = charts[name]
    task = bauen.drawing_task(chart, sources, "openahv.test")
    assert task["computed"] == bauen.fakten_seiten.day(
        max(bauen.date.fromisoformat(row["computed"]) for row in ROWS)
    )
    assert any("OpenAHV, offenes Rechenmodell" in line for line in task["source_texts"])
    for series in task["values"]["series"].values():
        assert series["kind"] == "computed", "das Etikett «Rechnung»"
        assert series["measured_to"] in (None, 2025)
    words = " ".join(daten.sentences_of(chart.fact))
    assert "OpenAHV" in chart.fact.content.statement
    assert "keine Vorhersage" in words or "empfiehlt keine" in words or "keine Empfehlung" in words


def test_only_a_calculation_of_ours_carries_its_day(charts: dict[str, Any]) -> None:
    assert {name for name, chart in charts.items() if bauen.calculated_on(chart)} == set(OURS)
    assert bauen.listed_days([]) == ""


def test_the_first_year_of_the_vat_brings_what_the_page_says() -> None:
    """«Three quarters» in «was-bringt-wie-viel»: a year grows by one to three percent."""
    first, second, third = (stored("vat_point", "base", year) for year in (2030, 2031, 2032))
    assert first / (second * second / third) == pytest.approx(0.75, abs=0.01)

"""The expenditure next to two external models (``scripts/externe_modelle.py``).

The chapter «Validierung», the decisions D-4.6 and C-6.1 and the page on quality assurance name the
numbers. The last tests hold the texts against the script, to one unit of the last digit.
"""

from __future__ import annotations

import re

import numpy as np
import pytest

from ahv_model import paths
from ahv_model.demography import MEN
from ahv_model.hindcast import hindcast_tables
from tests.helpers import load_script

SCRIPT = load_script("externe_modelle")
NUMBER = r"([−+]?\d+(?:,\d+)?)"


def typed(page: str, sentence: str) -> list[float]:
    """The numbers of a sentence of a page; ``#`` stands for each of them in ``sentence``."""
    text = " ".join((paths.REPO_ROOT / "docs" / page).read_text(encoding="utf-8").split())
    found = re.search(NUMBER.join(re.escape(part) for part in sentence.split("#")), text)
    assert found is not None, f"{page}: «{sentence}» fehlt"
    return [float(number.replace("−", "-").replace(",", ".")) for number in found.groups()]


def largest(gaps: list[float]) -> float:
    """The largest gap in percent, without its sign."""
    return 100 * max(abs(gap) for gap in gaps)


def test_both_studies_lie_below_openahv_with_the_same_assumptions() -> None:
    """Expenditure of 2040, in percent of OpenAHV with the assumptions of the study."""
    rows = SCRIPT.comparisons()
    assert 100 * rows["demografik"].gap == pytest.approx(-2.3, abs=0.1)
    assert 100 * rows["kof"].gap == pytest.approx(-2.3, abs=0.1)


def test_the_run_has_the_assumptions_of_the_studies() -> None:
    """Minimum pension, population and law of the run are those the studies name."""
    pension = SCRIPT.yearly_of_the_kof_run()["minimum_pension"].to_dict()
    for year, francs in SCRIPT.BSV_MINIMUM_PENSION.items():
        assert pension[year] == pension[year + 1] == francs
    population = hindcast_tables()["population_bfs_2020"]
    first, last = (population.at_year(year)[MEN, 65:].sum() for year in (SCRIPT.START, SCRIPT.LAST))
    assert last / first - 1 == pytest.approx(SCRIPT.KOF_MEN_65, abs=0.00005)
    parameters = SCRIPT.with_the_assumptions_of_the_studies(ahv21=False, trends=False)
    ages = ["reference_age_women", *(f"reference_age_women_cohort_{c}" for c in (1961, 1962, 1963))]
    assert all(np.all(parameters[name] == 64) for name in ages)
    assert not parameters["transition_supplement_share"].any()
    assert not parameters["new_pension_trend_men"].any()
    assert not parameters["abroad_pension_ratio_trend_men"].any()


def test_the_pensions_abroad_make_the_difference_to_the_kof() -> None:
    """In Switzerland the pensions of both models grow alike; with the growth of the study for the
    pensions abroad the expenditure meets, too."""
    growth = SCRIPT.growth_of_the_pensions()
    model, kof = growth["switzerland"]
    assert model == pytest.approx(kof, abs=0.005)
    model, kof = growth["abroad"]
    yearly = SCRIPT.yearly_of_the_kof_run()
    prices = yearly["price_index"].to_dict()
    less = yearly["old_age_pensions_abroad"].to_dict()[SCRIPT.START] * (model - kof)
    less *= prices[SCRIPT.START] / prices[SCRIPT.LAST]
    row = SCRIPT.comparisons()["kof"]
    assert row.published / (row.model - less) - 1 == pytest.approx(0, abs=0.005)


def test_the_chapter_names_the_numbers_of_the_script() -> None:
    """The section «Vergleich mit zwei externen Modellen» of the chapter «Validierung»."""
    chapter = "methodenbericht/validierung.qmd"
    rows, years = SCRIPT.comparisons(), SCRIPT.gaps_by_year()
    for name, label in (
        ("demografik", "| Demografik (S. 16, Tabelle 6) | # | # | # Prozent |"),
        ("kof", "| KOF (S. 26, dort 91 Mrd. zu laufenden Preisen) | # | # | # Prozent |"),
    ):
        row = rows[name]
        expected = [row.published / 1000, row.model / 1000, 100 * row.gap]
        assert typed(chapter, label) == pytest.approx(expected, abs=0.1)
    gap = largest([rows["demografik"].gap, rows["kof"].gap])
    assert typed(chapter, "mit zwei fremden Rechnungen auf # Prozent überein") == [
        pytest.approx(gap, abs=0.1)
    ]
    early = largest([demografik for year, (demografik, _) in years.items() if year <= 2033])
    assert typed(chapter, "Demografik liegt bis 2033 höchstens # Prozent neben OpenAHV") == [
        pytest.approx(early, abs=0.1)
    ]
    bsv = largest([gap for _, gap in years.values()])
    assert typed(chapter, "in jedem Jahr von 2024 bis 2040 höchstens # Prozent von OpenAHV ab") == [
        pytest.approx(bsv, abs=0.1)
    ]
    switzerland, abroad = SCRIPT.growth_of_the_pensions().values()
    both = typed(chapter, "in beiden Modellen um # Prozent, im Ausland bei der KOF um # und in Op")
    assert both == pytest.approx([100 * switzerland[1], 100 * abroad[1]], abs=1)
    assert typed(chapter, "und in OpenAHV um # Prozent ([Entscheid C-6.1") == [
        pytest.approx(100 * abroad[0], abs=1)
    ]
    base = SCRIPT.against_the_base_case()
    higher = typed(chapter, "lägen die Studien 2040 um # und # Prozent höher")
    assert higher == pytest.approx([100 * base["demografik"], 100 * base["kof"]], abs=0.1)
    reform = typed(chapter, "In OpenAHV senkt sie die Ausgaben 2040 um rund # Mio. Franken")
    assert reform == [pytest.approx(-SCRIPT.effect_of_ahv21(), abs=100)]


def test_the_decisions_and_the_page_on_quality_name_the_numbers_of_the_script() -> None:
    """Decisions D-4.6 and C-6.1 and the page on quality assurance."""
    rows = SCRIPT.comparisons()
    bsv = largest([gap for _, gap in SCRIPT.gaps_by_year().values()])
    for page, sentence in (
        (
            "entscheidungen/D-4-abgleich-mit-dem-bsv.md",
            "mit denselben Annahmen je # Prozent unter OpenAHV",
        ),
        ("qualitaetssicherung.md", "mit denselben Annahmen je # % unter OpenAHV"),
        ("qualitaetssicherung.md", "Die Ausgaben 2040 liegen in beiden Studien # % unter OpenAHV"),
    ):
        for name in ("demografik", "kof"):
            assert typed(page, sentence) == [pytest.approx(-100 * rows[name].gap, abs=0.1)]
    sentence = "in jedem Jahr von 2024 bis 2040 höchstens # % ab"
    assert typed("qualitaetssicherung.md", sentence) == [pytest.approx(bsv, abs=0.1)]
    model, kof = SCRIPT.growth_of_the_pensions()["abroad"]
    decision = "entscheidungen/C-6-renten-im-ausland.md"
    assert typed(decision, "von 2023 bis 2040 um # Prozent, im Modell um # (Kapitel") == (
        pytest.approx([100 * kof, 100 * model], abs=1)
    )

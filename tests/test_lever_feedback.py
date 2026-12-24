"""Feedback of three levers on wages, jobs and prices (``scripts/rueckwirkung.py``, decision L-1.4)."""

from __future__ import annotations

import re

import numpy as np
import pytest

from ahv_model import paths
from ahv_model.model import load_inputs
from tests.helpers import load_script

SCRIPT = load_script("rueckwirkung")
WAGE_BILL = {
    "contributions": (-0.11, -0.43, -0.60, -0.57, -0.52, -0.50, -0.48, -0.47, -0.47, -0.46, -0.46),
    "vat": (-0.40, -0.43, -0.41, -0.35, -0.24, -0.16, -0.12, -0.10, -0.08, -0.07, -0.06),
}
"""BAK Economics 2026, tables 3-3 and 2-4, lines «reale Lohnsumme» and «Lohnsumme (real)», percent."""


def _text(page: str, folder: str = "docs") -> str:
    return " ".join((paths.REPO_ROOT / folder / page).read_text(encoding="utf-8").split())


@pytest.mark.parametrize("name", WAGE_BILL)
def test_wages_and_jobs_give_the_wage_bill_of_the_tables(name: str) -> None:
    """A wrong digit in the two lines of the script would not add up to the third line."""
    lever = SCRIPT.LEVERS[name]
    total = np.array(lever.wages) + np.array(lever.jobs)
    assert total == pytest.approx(np.array(WAGE_BILL[name]), abs=0.0151)


def test_the_feedback_moves_the_levels_by_the_numbers_of_the_study() -> None:
    """One point of contributions is 1/0.75 times the measure of the study; after 2040 the
    deviation stays."""
    base = load_inputs("base")
    lever = SCRIPT.LEVERS["contributions"]
    changed = SCRIPT.with_feedback(base, lever)
    for name, percent in (("real_wage_growth", lever.wages), ("inflation", lever.prices)):
        level = np.cumprod(1 + changed[name]) / np.cumprod(1 + base[name]) - 1
        assert level[base.years == 2029] == pytest.approx(0, abs=1e-12)
        for year, value in ((2032, percent[2]), (2040, percent[-1]), (2100, percent[-1])):
            assert 75 * level[base.years == year] == pytest.approx(value, abs=1e-9)


def test_decision_l_1_4_names_the_share_of_the_feedback() -> None:
    """The table of the decision, percent of the effect of the lever on the fund."""
    decision = _text("entscheidungen/L-1-szenarien-und-rechtsstand.md")
    number = r"([−+]?\d+,\d)"
    for name, lever in SCRIPT.LEVERS.items():
        row = re.search(rf"\| {lever.name} \| {number} Prozent \| {number} Prozent \|", decision)
        assert row is not None, lever.name
        typed = [float(cell.replace("−", "-").replace(",", ".")) for cell in row.groups()]
        shares = [100 * SCRIPT.share(name, year) for year in SCRIPT.YEARS]
        assert typed == pytest.approx(shares, abs=0.1), lever.name
    assert "Die Beiträge wachsen dadurch 2040 um 0,9 Prozent" in decision
    assert 100 * SCRIPT.more_contributions() == pytest.approx(0.9, abs=0.05)


def test_the_texts_for_readers_round_the_same_shares() -> None:
    """About 3 and 1 percent in 2040, next to nothing for the VAT: the page on the limits and the
    page «Selbst rechnen» of the website."""
    page = _text("grenzen-und-offene-punkte.md")
    assert "Bei höheren Lohnbeiträgen machen sie 2040 rund 3 Prozent der Wirkung" in page
    assert "beim Referenzalter rund 1 Prozent und bei der Mehrwertsteuer fast nichts" in page
    website = _text("rechner.md", "web/texts/de/pages")
    assert "hilft ein höherer Lohnbeitrag dem Fonds bis 2040 rund 3 Prozent weniger" in website
    assert "und ein höheres Referenzalter rund 1 Prozent weniger" in website
    assert "Bei der Mehrwertsteuer ändert sich fast nichts" in website
    shares = [round(100 * SCRIPT.share(name, 2040)) for name in SCRIPT.LEVERS]
    assert shares == [-3, 0, -1]

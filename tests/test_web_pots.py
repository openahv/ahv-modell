"""Tests of the numbers of the two pots for the calculator (``ahv_model.web_pots``)."""

from __future__ import annotations

import dataclasses
from itertools import pairwise
from typing import Any

import numpy as np
import pytest

from ahv_model import paths, web_export, web_pots
from ahv_model.model import load_inputs, run

BOTH = {"birth_capital_amount": 30000, "solidarity_fund_amount": 5000}


@pytest.fixture(scope="module")
def result() -> dict[str, Any]:
    return web_export.calculate("base", BOTH)


def test_a_pot_that_is_off_shows_nothing_but_its_return() -> None:
    pots = web_export.calculate("base", {})["pots"]
    assert pots["birth_capital"] is None
    assert pots["solidarity_fund"] is None
    assert pots["ahv_payments"] is None
    assert pots["real_return"] == web_export.default_pot_returns()
    assert pots["real_return"]["birth_capital"] == pytest.approx(0.0366, abs=5e-5)


def test_the_layers_add_up_to_the_pot(result: dict[str, Any]) -> None:
    pot = result["pots"]["birth_capital"]
    for prices, column in (("nominal", ""), ("real", "_2025_prices")):
        total = np.sum([layer[prices] for layer in pot["layers"]], axis=0)
        assert total == pytest.approx(pot["fund"][prices])
        assert total == pytest.approx(result["yearly"][f"birth_capital_fund{column}"])
    spans = [(layer["from"], layer["to"]) for layer in pot["layers"]]
    assert spans[0] == (2030, 2039)
    assert spans[-1][1] == 2130
    assert all(after[0] == before[1] + 1 for before, after in pairwise(spans))


def test_a_short_rest_joins_the_layer_before_it() -> None:
    assert web_pots.layer_bounds(5, 26) == [(5, 15), (15, 26)]
    assert web_pots.layer_bounds(5, 23) == [(5, 15), (15, 23)]
    assert web_pots.layer_bounds(5, 8) == [(5, 8)]


def test_the_key_numbers_of_the_capital_per_birth(result: dict[str, Any]) -> None:
    pot = result["pots"]["birth_capital"]
    assert (pot["start_year"], pot["mark_year"], pot["payout_year"]) == (2030, 2095, 2095)
    assert pot["payment"]["nominal"] == pytest.approx(pot["births"] * 30000 / 1e6)
    assert pot["payer"] == "ahv"
    # One child: 30 000 francs of 2030 with 64 years of return after the half year of 2030.
    prices = np.divide(
        result["yearly"]["birth_capital_payments"][5],
        result["yearly"]["birth_capital_payments_2025_prices"][5],
    )
    nominal = 1.0366039604 * 1.01 - 1
    assert pot["per_child"]["real"] == pytest.approx(
        30000 / prices * (1 + nominal / 2) * 1.0366039604**64, rel=1e-6
    )
    assert pot["pension_per_month"]["real"] == pytest.approx(1548, abs=5)


@pytest.mark.parametrize(
    ("changes", "age", "payout", "relief"),
    [
        ({}, 65, 2095, 2095),
        ({"birth_capital_payout_shift": -5}, 60, 2090, 2095),
        ({"birth_capital_payout_shift": 5}, 70, 2100, 2100),
        ({"reference_age_men": 66, "reference_age_women": 66}, 66, 2096, 2096),
    ],
)
def test_the_marked_year_follows_the_duration_of_the_investment(
    changes: dict[str, float], age: int, payout: int, relief: int
) -> None:
    pot = web_export.calculate("base", {**BOTH, **changes})["pots"]["birth_capital"]
    assert (pot["payout_age"], pot["years_invested"]) == (age, age)
    assert (pot["mark_year"], pot["payout_year"], pot["relief_year"]) == (payout, payout, relief)
    assert pot["payout_shift"] == changes.get("birth_capital_payout_shift", 0)


def test_the_key_numbers_of_the_solidarity_fund(result: dict[str, Any]) -> None:
    pot = result["pots"]["solidarity_fund"]
    assert pot["lasting"] is True
    assert pot["empty_year"] is None
    assert pot["stock"]["real"] == pytest.approx(110_463, abs=50)
    assert pot["payout"]["real"] == pytest.approx(
        pot["from_payments"]["real"] + pot["from_return"]["real"]
    )
    assert pot["payout"]["real"] == pytest.approx(pot["federal"]["real"] + pot["cantons"]["real"])
    assert pot["covered"] == pytest.approx(pot["payout"]["real"] / pot["el"]["real"])


@pytest.mark.parametrize(("lasting", "after"), [(1, 5), (0, 20)])
def test_the_year_of_the_first_payout_says_what_is_already_paid_out(
    lasting: int, after: int
) -> None:
    """In that year more can have been paid in than is left. «davon einbezahlt: 8,7 Mrd. Fr.» beside
    a fund of 7,5 was wrong; the page now names the payout of the year too."""
    settings = {
        "solidarity_fund_amount": 5000,
        "solidarity_fund_lasting_payout": lasting,
        "solidarity_fund_payout_after_years": after,
        "solidarity_fund_payout_share": 1,
    }
    pot = web_export.calculate("base", settings)["pots"]["solidarity_fund"]
    assert pot["mark_year"] == pot["payout_year"]
    for price in ("nominal", "real"):
        assert pot["paid_in"][price] > pot["stock"][price]
        assert pot["paid_in"][price] < pot["stock"][price] + pot["payout"][price]  # and the return
    script = (paths.REPO_ROOT / "web" / "static" / "js" / "toepfe.js").read_text(encoding="utf-8")
    assert 'pot.payout?.nominal > 0 ? t("toepfe.stand_zusatz_auszahlung"' in script


@pytest.mark.parametrize(
    ("lasting", "after", "expected"), [(1, 30, None), (1, 0, None), (0, 0, None), (0, 1, 2031)]
)
def test_only_a_fund_that_held_capital_is_used_up(
    lasting: int, after: int, expected: int | None
) -> None:
    """A lasting payout never uses the fund up (Entscheid D-6.4). With a payout from the first
    payment on the fund only passes the payments of the year on and never holds capital; it was
    reported as used up in 2030 before."""
    settings = {
        "solidarity_fund_amount": 5000,
        "solidarity_fund_lasting_payout": lasting,
        "solidarity_fund_payout_after_years": after,
    }
    result = web_export.calculate("base", settings)
    assert result["landmarks"]["solidarity_fund_empty_first"] == expected
    assert result["pots"]["solidarity_fund"]["empty_year"] == expected


@pytest.mark.parametrize(
    ("payer", "in_base", "name", "shares"),
    [
        (1, 1, "ahv", (0.798, 0.202, 0.0)),
        (1, 0, "ahv", (1.0, 0.0, 0.0)),
        (0, 1, "bund", (0.0, 1.0, 0.0)),
        (2, 1, "el", (0.0, 0.3054, 0.6946)),
    ],
)
def test_who_bears_the_payments_of_the_first_year(
    payer: int, in_base: int, name: str, shares: tuple[float, float, float]
) -> None:
    """20.2 percent (Art. 103 AHVG) or 5/8 of 48.9 percent (Art. 13 ELG) for the Confederation."""
    settings = {
        f"{pot}_{setting}": value
        for pot in web_pots.POTS
        for setting, value in (("financed_by_ahv", payer), ("in_federal_base", in_base))
    }
    result = web_export.calculate("base", {**BOTH, **settings})
    for pot in web_pots.POTS:
        shown = result["pots"][pot]
        borne = [shown["borne"][part] for part in ("ahv", "federal", "cantons")]
        assert shown["payer"] == name
        assert sum(borne) == pytest.approx(shown["payment"]["nominal"])
        assert np.divide(borne, sum(borne)) == pytest.approx(shares, abs=1e-4)
        assert shown["federal_share"] == pytest.approx(shares[1], abs=1e-4)


def test_what_the_page_shows_as_borne_by_the_fund_is_what_the_fund_loses() -> None:
    """The part of the fund against two runs: the result of the AHV in 2030 without and with the
    payments differs by exactly this part."""
    off = web_export.calculate("base", {})["yearly"]
    on = web_export.calculate("base", BOTH)
    column, year = "pay_as_you_go_result", 2030 - 2025
    lost = off[column][year] - on["yearly"][column][year]
    assert lost == pytest.approx(sum(on["pots"][pot]["borne"]["ahv"] for pot in web_pots.POTS))


def test_the_payments_of_the_ahv_are_part_of_its_expenditure(result: dict[str, Any]) -> None:
    paid = result["pots"]["ahv_payments"]
    both = np.add(
        result["yearly"]["birth_capital_payments"], result["yearly"]["solidarity_fund_payments"]
    )
    assert paid["nominal"] == pytest.approx(both)
    reference = web_export.calculate("base", {})["yearly"]["expenditure"]
    more = np.subtract(result["yearly"]["expenditure"], reference)
    assert more[2090 - 2025] == pytest.approx(both[2090 - 2025])
    federal = {f"{pot}_financed_by_ahv": 0 for pot in web_pots.POTS}
    assert web_export.calculate("base", {**BOTH, **federal})["pots"]["ahv_payments"] is None


def test_a_late_start_marks_the_last_model_year() -> None:
    """The children of 2070 reach the reference age after 2130: a value per child, no pension yet.

    No slider allows this start year; a scenario file can.
    """
    base = load_inputs("base")
    changes = {"birth_capital_amount": 30000.0, "birth_capital_start_year": 2070.0}
    values = {name: np.full(len(base.years), value) for name, value in changes.items()}
    parameters = dataclasses.replace(base, values={**base.values, **values})
    pot = web_pots.pots(run(parameters), parameters)["birth_capital"]
    assert (pot["payout_year"], pot["payout_age"], pot["relief_year"]) == (None, None, None)
    assert (pot["mark_year"], pot["years_invested"]) == (2130, 60)
    assert pot["pension_per_month"] is None
    assert pot["per_child"]["real"] > 0


# --------------------------------------------------------------------------------------
# From which return on the pots pay off for the AHV fund
# --------------------------------------------------------------------------------------


def test_below_the_break_even_return_the_fund_ends_lower_with_the_pots() -> None:
    """The card of the start page names this return: with a tenth of a point more the fund stands
    higher in the last year, with a tenth less lower. The default lies above it."""
    pots = {"birth_capital_amount": 30000, "solidarity_fund_amount": 5000}
    threshold = web_export.pot_break_even_return("base", pots)
    assert 0.03 < threshold < web_export.default_pot_returns()["birth_capital"]
    without = web_export.calculate("base", {})["yearly"]["fund_ratio"][-1]
    # real = (1 + nominal) / (1 + inflation) - 1 - costs, solved for the nominal return
    resolved = web_export.resolved_settings("base", {})
    inflation = resolved.at_start("birth_capital_inflation")
    costs = resolved.at_start("birth_capital_cost_rate")
    ends = []
    for step in (-0.001, 0.001):
        nominal = (1 + threshold + step + costs) * (1 + inflation) - 1
        returns = {
            "birth_capital_nominal_return": nominal,
            "solidarity_fund_nominal_return": nominal,
        }
        ends.append(web_export.calculate("base", {**pots, **returns})["yearly"]["fund_ratio"][-1])
    assert ends[0] < without < ends[1]

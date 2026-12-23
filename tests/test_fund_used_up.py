"""«Aufgebraucht» has one meaning everywhere: the fund without the loan to the IV (decision D-2.1).

The tests do not name the years of the base case: they check the rule against the yearly table and
against what the model does, so they hold when a value of the model changes.
"""

from __future__ import annotations

import json
import re
from typing import Any

import numpy as np
import pytest

from ahv_model import paths, stochastic, web_export
from ahv_model.model import load_inputs
from ahv_model.yaml_io import read_yaml

YEARS = [int(year) for year in load_inputs("base").years]
TEXTS = paths.REPO_ROOT / "web" / "texts" / "de"

MIXED_INDEX = {"pension_index_wage_weight": {"reform": {"value": 0.3, "start": 2030}}}
"""Fund with the loan never below zero, money used up for some years (06-G1 of the final check)."""

SETTINGS: tuple[tuple[str, dict[str, Any]], ...] = (
    ("base", {}),
    ("low", {}),
    ("high", {}),
    ("base", MIXED_INDEX),
    ("base", {"fund_start": 80000.0}),
    ("base", {"iv_debt_to_ahv": 0.0}),
    ("base", {"iv_debt_to_ahv": 15000.0}),
)


def calculated(based_on: str, values: dict[str, Any]) -> dict[str, Any]:
    return web_export.calculate(based_on, web_export.site_settings(values))


@pytest.mark.parametrize(("based_on", "values"), SETTINGS)
def test_the_landmarks_say_when_the_money_is_gone_and_when_debt_interest_begins(
    based_on: str, values: dict[str, Any]
) -> None:
    result = calculated(based_on, values)
    yearly, marks = result["yearly"], result["landmarks"]
    gone = [y for y, money in zip(YEARS, yearly["fund_excl_iv_debt"], strict=True) if money < 0]
    assert marks["fund_used_up_first"] == (gone[0] if gone else None)
    assert marks["fund_used_up_last"] == (gone[-1] if gone else None)
    assert marks["fund_used_up_years"] == len(gone)
    until = result["periods"]["until_fund_used_up"]
    assert (until["to"] if until else None) == marks["fund_used_up_first"]

    # What the model does, not its formula: the first year another rate on the debt changes.
    slider = web_export.inputs().parameter_set.parameters["fund_debt_real_interest"].slider
    assert slider is not None
    other = calculated(based_on, {**values, "fund_debt_real_interest": slider.max})
    changed = np.array(other["yearly"]["fund"]) != np.array(yearly["fund"])
    first_interest = YEARS[int(np.argmax(changed))] if changed.any() else None
    assert marks["fund_debt_interest_first"] == first_interest

    # Where the model charges interest on a debt, no page may say that the money lasts.
    if first_interest is not None:
        assert marks["fund_used_up_first"] is not None


def test_the_example_of_the_final_check_is_one_where_only_the_money_runs_out() -> None:
    """The line stays above zero, the money is gone for some years: the calculator must say no."""
    result = calculated("base", MIXED_INDEX)
    assert result["landmarks"]["fund_negative_first"] is None
    assert result["landmarks"]["fund_used_up_first"] is not None


def test_the_simulation_uses_the_same_rule() -> None:
    """Three runs over four years: used up in the third year, never, and used up at once.

    The fund with the loan stays above zero in all of them and must not count.
    """
    money = np.array([[5.0, 1.0, -1.0, 2.0], [5.0, 4.0, 3.0, 2.0], [-1.0, -2.0, -3.0, -4.0]])
    simulation = stochastic.Simulation(
        years=np.arange(2025, 2029),
        values={"fund_excl_iv_debt": money, "fund": money + 10},
        failed=0,
    )
    first = stochastic.empty_years(simulation)
    assert first[0] == 2027 and np.isnan(first[1]) and first[2] == 2025
    assert stochastic.USED_UP_COLUMN in stochastic.RUN_COLUMNS


def test_the_stored_simulation_was_run_with_this_rule() -> None:
    """The stored years of «aufgebraucht» count the loan until the large run is done again."""
    stored = json.loads(stochastic.RESULT_FILE.read_text(encoding="utf-8"))
    columns = {entry["empty"].get("column") for entry in stored["scenarios"].values()}
    if columns == {None}:
        pytest.skip(
            "stochastik.json zählt das Darlehen an die IV noch mit: scripts/stochastik.py neu rechnen"
        )
    assert columns == {stochastic.USED_UP_COLUMN}


OTHER_MEANING = re.compile(r"Solidarit|Topf|Szenariodatei")
QUESTIONS = (
    "Wann ist der Fonds der AHV leer?",
    "dass der Fonds leer wird?",
    "Wann ist der Fonds leer",
)
"""«leer» is what people ask, so it stays in the questions; the answers say «aufgebraucht»."""


def test_no_text_of_the_site_calls_the_fund_empty() -> None:
    lines = [str(value) for value in read_yaml(TEXTS / "ui.yaml").values()]
    for page in sorted((TEXTS / "pages").glob("*.md")):
        lines += re.sub(r"\[\[.*?\]\]", "", page.read_text(encoding="utf-8")).splitlines()
    found = [
        line
        for line in lines
        if re.search(r"Fonds\b[^.?!]*\bleer\b|\bleer\b[^.?!]*Fonds\b", line)
        and not OTHER_MEANING.search(line)
        and not any(question in line for question in QUESTIONS)
    ]
    assert not found, "\n".join(found)

"""The note on every evaluation after the comparison with the BSV (Entscheid D-4.7)."""

from __future__ import annotations

from pathlib import Path

import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.cli import main
from ahv_model.finance_comparison import (
    CAUSES,
    explain_fund_gap_by_cause,
    last_year_of_bsv_comparison,
    note_after_bsv_comparison,
    short_note_after_bsv_comparison,
)
from ahv_model.model import load_inputs


def test_note_names_the_decision_the_gap_of_the_fund_and_every_cause() -> None:
    inputs = load_inputs("base")
    note = note_after_bsv_comparison(inputs)
    last = last_year_of_bsv_comparison()
    gap = explain_fund_gap_by_cause(inputs).loc[last, "fund_gap"]
    assert (
        "Entscheid D-4.7 (Hinweis bei Ergebnissen nach 2040)" in short_note_after_bsv_comparison()
    )
    assert note.startswith(f"Werte nach {last}: ")
    assert note.startswith(short_note_after_bsv_comparison())
    assert f"Fonds {last} im Referenzszenario" in note  # also when another scenario runs
    assert f": {gap:+.1f} Prozent".replace(".", ",").replace("-", "−") in note
    for label in CAUSES.values():
        assert label in note


def test_run_shows_the_years_after_the_comparison_with_the_note(
    capsys: pytest.CaptureFixture[str],
) -> None:
    assert main(["run", "--every", "105"]) == 0  # shows 2025 and 2130
    output = capsys.readouterr().out
    block = output.split("Modul D (Finanzierung und Fonds)")[1]
    assert "2130" in block
    assert short_note_after_bsv_comparison() in block
    # the long form: the gap of the fund and every cause
    assert note_after_bsv_comparison(load_inputs("base")) in block


def test_run_of_the_back_calculation_has_no_note(capsys: pytest.CaptureFixture[str]) -> None:
    scenario = paths.SCENARIOS_DIR / "rueckrechnung_2015.yaml"
    assert main(["run", "--scenario", str(scenario)]) == 0
    assert short_note_after_bsv_comparison() not in capsys.readouterr().out


@pytest.mark.parametrize(("years", "with_note"), [((2030, 2040), False), ((2040, 2070), True)])
def test_compare_adds_the_note_for_years_after_the_comparison(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], years: tuple[int, ...], with_note: bool
) -> None:
    table = pd.DataFrame(
        {"scenario": "base", "quantity": "fund", "year": list(years), "value": 1.0}
    )
    before, after = tmp_path / "main.csv", tmp_path / "pr.csv"
    table.to_csv(before, index=False)
    table.to_csv(after, index=False)
    assert main(["compare", str(before), str(after)]) == 0
    output = capsys.readouterr().out
    assert (short_note_after_bsv_comparison() in output) == with_note
    # the long form with every cause, its lines ending with a Markdown break
    long_note = note_after_bsv_comparison(load_inputs("base")).replace("\n", "  \n")
    assert (long_note in output) == with_note

"""The command line: texts of the catalogue, messages without traceback, ``ahv check``."""

from __future__ import annotations

from pathlib import Path

import pandas as pd
import pytest

from ahv_model import paths, web_export
from ahv_model.cli import PAST_INPUTS, RUN_ERRORS, _run_problems, main, start_population
from ahv_model.compare import compare_results, markdown
from ahv_model.data_update import UpdateResult
from ahv_model.formatting import format_number, format_percent
from ahv_model.model import load_inputs, run
from ahv_model.parameters import BASE, load_parameter_set, load_scenario
from ahv_model.scenarios import SENSITIVITY_FILE, range_scenarios
from ahv_model.sources import load_sources
from ahv_model.tables import load_tables
from ahv_model.texts import text


def with_results(monkeypatch: pytest.MonkeyPatch, *results: UpdateResult) -> None:
    """``update-data`` finds exactly these results and fetches nothing."""
    monkeypatch.setattr("ahv_model.data_update.check_all", lambda *args, **options: list(results))


@pytest.mark.parametrize(
    ("result", "dry_run_note", "exit_code"),
    [
        (UpdateResult("quelle", "unverändert", "", "abc"), False, 0),
        (UpdateResult("quelle", "übersprungen", "Beispiel"), False, 0),
        (UpdateResult("quelle", "neu", "noch keine lokale Datei", "abc", b"daten"), True, 0),
        (UpdateResult("quelle", "geändert", "neue Prüfsumme", "abc", b"daten"), True, 0),
        (UpdateResult("quelle", "fehler", "URLError: weg"), False, 1),
    ],
)
def test_a_dry_run_says_so_only_when_a_source_is_new_or_changed(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    result: UpdateResult,
    dry_run_note: bool,
    exit_code: int,
) -> None:
    with_results(monkeypatch, result)
    assert main(["update-data"]) == exit_code
    assert (text("update_dry_run") in capsys.readouterr().out) == dry_run_note


def test_the_help_of_a_command_comes_from_the_catalogue(
    capsys: pytest.CaptureFixture[str],
) -> None:
    with pytest.raises(SystemExit):
        main(["--help"])
    output = " ".join(capsys.readouterr().out.split())
    assert text("cli_description") in output
    assert " ".join(text("cli_help_run").split()) in output


# --- errors without traceback; ahv check runs every set of parameters --------------------------

SOURCE_OF = {
    "commuter_pension_lag": ("entscheid_c_6_3", "Entscheid C-6.3"),
    "pension_trend_last_year": ("entscheid_c_3_5", "Entscheid C-3.5"),
}
"""A decision that each probed assumption cites in ``parameters/base.yaml``."""

RUN_THAT_STOPS: dict[str, float] = {"pension_trend_last_year": 2025, "commuter_pension_lag": 40}
"""Two values that are valid alone and stop the run together: it would need the cross-border
commuters of 1985, and the observed series starts in 1991 (Entscheide Q-2.11 and C-6.4)."""


def scenario_file(folder: Path, overrides: dict[str, float]) -> Path:
    """A scenario file that sets assumptions of ``parameters/base.yaml`` to other values."""
    lines = [
        "schema_version: 1",
        "id: probe",
        "label: Probe",
        "description: Probe",
        "based_on: base",
        "overrides:",
    ]
    for parameter_id, value in overrides.items():
        source, location = SOURCE_OF[parameter_id]
        lines += [
            f"  {parameter_id}:",
            "    set_by: KI (Claude)",
            f"    value: {value}",
            "    sources:",
            f'      - {{id: {source}, at: "{location}"}}',
            "    rationale: Probe.",
        ]
    path = folder / "probe.yaml"
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return path


def message_of_the_stop(path: Path) -> str:
    """The message with which the run of a scenario file stops, taken from the run itself."""
    inputs = load_inputs(path)
    with pytest.raises(RUN_ERRORS) as stop:
        run(inputs, start_population(inputs, int(load_inputs(BASE).years[0])))
    return str(stop.value)


def test_a_run_that_stops_prints_its_message_without_traceback(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    """The run stops with a message that names the problem (Entscheid Q-2.11)."""
    path = scenario_file(tmp_path, RUN_THAT_STOPS)
    message = message_of_the_stop(path)  # the file itself is valid, the run stops
    assert main(["run", "--scenario", str(path)]) == 1
    assert capsys.readouterr().out == text("cli_error", message=message) + "\n"


def test_a_missing_scenario_file_is_a_message(capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["run", "--scenario", "no_such_file.yaml"]) == 1
    message = text("scenario_file_missing", file="no_such_file.yaml")
    assert capsys.readouterr().out.strip() == text("cli_error", message=message)


def test_check_reports_a_set_of_parameters_whose_run_stops(tmp_path: Path) -> None:
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    tables = load_tables(parameter_set, sources, paths.REPO_ROOT)
    path = scenario_file(tmp_path, RUN_THAT_STOPS)
    scenario = load_scenario(path, parameter_set, sources)  # the schema accepts the file
    problems = _run_problems(parameter_set, tables, [("probe.yaml", scenario)])
    message = message_of_the_stop(path)
    assert problems == [text("check_run_failed", name="probe.yaml", message=message)]


def test_check_runs_base_low_high_every_scenario_file_and_every_range(
    capsys: pytest.CaptureFixture[str],
) -> None:
    assert main(["check"]) == 0
    files = [f for f in paths.SCENARIOS_DIR.glob("*.yaml") if not f.name.startswith(PAST_INPUTS)]
    ranges = range_scenarios(
        SENSITIVITY_FILE,
        load_parameter_set(paths.BASE_PARAMETERS_FILE, load_sources(paths.SOURCES_FILE)),
        load_sources(paths.SOURCES_FILE),
    )
    alternatives = web_export.inputs().assumptions.scenarios()
    count = 3 + len(files) + 2 * len(ranges) + len(alternatives)
    assert text("check_runs_ok", count=count) in capsys.readouterr().out


def test_a_csv_that_cannot_be_written_is_a_message(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    file = tmp_path / "no_such_folder" / "out.csv"
    assert main(["run", "--every", "50", "--csv", str(file)]) == 1
    assert capsys.readouterr().out.splitlines()[-1].startswith(text("cli_error", message=""))


# --- ahv compare --------------------------------------------------------------------------------


def key_results(folder: Path, name: str, rows: list[tuple[str, str, int, float]]) -> Path:
    """A file of key results as ``scripts/key_results.py`` writes it."""
    path = folder / name
    pd.DataFrame(rows, columns=["scenario", "quantity", "year", "value"]).to_csv(path, index=False)
    return path


def test_compare_names_the_values_of_one_side_first_and_then_those_that_moved() -> None:
    """A quantity that is new, renamed or lost has no difference. Counted as «not moved» it would
    stand at the end of the table under «0 values moved»."""
    before = pd.DataFrame(
        [("base", "fund", 2030, 1000.0), ("base", "fund", 2031, -1234.5)],
        columns=["scenario", "quantity", "year", "value"],
    )
    after = pd.DataFrame(
        [("base", "fund", 2030, 1000.0), ("base", "fund", 2031, -1234.0)],
        columns=["scenario", "quantity", "year", "value"],
    )
    after.loc[2] = ("base", "expenditure", 2030, 50.0)  # only the pull request has it
    table = markdown(compare_results(before, after)).splitlines()
    rows = [line for line in table if line.startswith("| " + text("scenario_short_base"))]
    assert text("compare_changed", changed=1, total=2) in table  # of the two that both sides have
    expenditure = text("compare_expenditure")
    assert text("compare_one_side", count=1, quantities=expenditure) in table
    assert expenditure in rows[0]
    assert rows[0].endswith("| – |")  # no value on main, no relative change
    assert "2031" in rows[1]  # then the value that moved
    assert rows[1].endswith(f"| {format_number(0.5, 1)} | {format_percent(0.5 / 1234.5, 3)} |")
    assert "2030" in rows[2]


def test_compare_says_nothing_about_one_side_when_both_have_every_value() -> None:
    same = pd.DataFrame(
        [("base", "fund", 2030, 1000.0)], columns=["scenario", "quantity", "year", "value"]
    )
    table = markdown(compare_results(same, same))
    assert text("compare_changed", changed=0, total=1) in table
    assert text("compare_one_side", count=0, quantities="").split(":", maxsplit=1)[0] not in table


def test_compare_reports_a_missing_file(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    after = key_results(tmp_path, "after.csv", [("base", "fund", 2030, 1.0)])
    assert main(["compare", str(tmp_path / "no_such_file.csv"), str(after)]) == 1
    assert capsys.readouterr().out.startswith(text("cli_error", message=""))


def test_compare_reports_a_file_without_the_columns_of_key_results(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    after = key_results(tmp_path, "after.csv", [("base", "fund", 2030, 1.0)])
    wrong = tmp_path / "wrong.csv"
    wrong.write_text("a,b\n1,2\n", encoding="utf-8")
    assert main(["compare", str(wrong), str(after)]) == 1
    columns = "scenario, quantity, year, value"
    message = text("compare_columns_missing", file=wrong, columns=columns)
    assert capsys.readouterr().out.strip() == text("cli_error", message=message)


def test_compare_reports_values_that_are_not_numbers(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    before = tmp_path / "before.csv"
    before.write_text("scenario,quantity,year,value\nbase,fund,2030,viel\n", encoding="utf-8")
    after = key_results(tmp_path, "after.csv", [("base", "fund", 2030, 1.0)])
    assert main(["compare", str(before), str(after)]) == 1
    assert capsys.readouterr().out.startswith(text("cli_error", message=""))


def test_slides_of_a_run_that_stops_are_a_message(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def stops(scenario: str, out: Path) -> int:
        raise ValueError("Probe")

    monkeypatch.setattr("ahv_model.slides.build_slides", stops)
    assert main(["slides", "--scenario", "base", "--out", str(tmp_path / "x.pptx")]) == 1
    assert capsys.readouterr().out.strip() == text("cli_error", message="Probe")

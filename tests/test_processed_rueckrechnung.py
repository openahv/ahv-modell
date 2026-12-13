"""The script that reads the start values of the back-calculation from the original files.

* On the original files the five scenario files hold the numbers the originals give.
* A changed number is found and, without ``--check``, written back; comments and sources of the
  file stay.
* The check of the locations, of the number and of the path are shown with small invented data.
"""

from pathlib import Path

import pytest

from ahv_model import paths
from ahv_model.reference import ReferenceValueError, raw_file
from ahv_model.sources import load_sources
from tests.helpers import load_script

SCRIPT = load_script("processed_rueckrechnung")
REGISTRY = load_sources(paths.SOURCES_FILE)


def _skip_without_originals() -> None:
    """Skip the test where an original file is not on this computer."""
    for source_id in (SCRIPT.EMPLOYED_SOURCE, SCRIPT.BY_RESIDENCE, SCRIPT.BY_AGE):
        try:
            raw_file(REGISTRY, source_id, paths.REPO_ROOT)
        except ReferenceValueError as error:
            pytest.skip(f"Originaldatei nicht auf diesem Rechner: {error}")


def test_the_five_files_hold_the_numbers_of_the_originals(
    capsys: pytest.CaptureFixture[str],
) -> None:
    _skip_without_originals()
    assert SCRIPT.main(["--check"]) == 0
    output = capsys.readouterr().out
    assert output.count("ok  rueckrechnung_") == len(SCRIPT.BASE_YEARS) == 5
    assert "FEHLER" not in output


def test_every_override_of_the_files_that_is_a_start_value_is_checked() -> None:
    """The script names 28 start values; each of them is an override of every file."""
    names = {
        *SCRIPT.ACCOUNT_ITEMS,
        "ahv_income_start",
        *SCRIPT.EMPLOYED_ROWS,
        *SCRIPT.OTHER_SUMS,
        *(
            f"{stem}_{place}_{sex}"
            for stem in ("old_age_pensions", "old_age_pension_sum")
            for place in ("early", "abroad")
            for sex in SCRIPT.SEXES
        ),
    }
    assert len(names) == 28
    for year in SCRIPT.BASE_YEARS:
        overrides = SCRIPT.read_yaml(SCRIPT.scenario_file(year))["overrides"]
        assert names <= set(overrides), year


def test_the_reference_file_gives_the_cells_of_the_operating_account() -> None:
    """2017, by hand from the file: ordinary pensions 42 702,558153 plus claims −467,01424615."""
    found = SCRIPT.accounts_and_income(2017)
    assert found["ordinary_pensions_start"].value == pytest.approx(42235.54390685, rel=1e-12)
    assert found["ordinary_pensions_start"].mentions == ("Zelle BU26 ", "Zelle BU31 ")
    assert found["expenditure_start"].value == pytest.approx(43291.77405096, rel=1e-12)
    assert found["ahv_income_start"].mentions == ("Zelle BV11 ",)


def test_the_one_off_casino_levy_of_2023_is_left_out() -> None:
    """The levy of the account 2023 is 474.733941 million francs; the start value 365.18."""
    found = SCRIPT.accounts_and_income(2023)["casino_levy_start"].value
    assert found == pytest.approx(474.733941 - 109.55, abs=1e-6)
    assert SCRIPT.accounts_and_income(2021)["casino_levy_start"].value > 200


# --------------------------------------------------------------------------------------
# Numbers, paths and locations of a scenario file
# --------------------------------------------------------------------------------------


def _expected() -> dict[str, object]:
    return {
        "a": SCRIPT.Expected(10.0, ("Zelle A1 ",)),
        "b": SCRIPT.Expected({2017: 1.5, 2018: 2.5}, ("Zellen A2 bis B2 ",)),
    }


def _overrides(a: float = 10.0, b: dict[int, float] | None = None) -> dict[str, object]:
    return {
        "a": {"value": a, "sources": [{"at": "Blatt «X», Zelle A1 (Zeile «Y»)"}]},
        "b": {
            "path": b or {2017: 1.5, 2018: 2.5},
            "sources": [{"at": "Blatt «X», Zellen A2 bis B2 (Zeile «Z»)"}],
        },
    }


def test_equal_numbers_and_paths_are_right() -> None:
    assert SCRIPT.wrong_numbers(_overrides(), _expected()) == {}
    assert SCRIPT.wrong_locations(_overrides(), _expected()) == []


def test_a_number_beyond_the_tolerance_is_wrong_and_one_inside_it_is_not() -> None:
    assert list(SCRIPT.wrong_numbers(_overrides(a=10.0 * (1 + 1e-6)), _expected())) == ["a"]
    assert SCRIPT.wrong_numbers(_overrides(a=10.0 * (1 + 1e-12)), _expected()) == {}


def test_a_path_with_another_value_or_other_years_is_wrong() -> None:
    assert list(SCRIPT.wrong_numbers(_overrides(b={2017: 1.5, 2018: 2.6}), _expected())) == ["b"]
    assert list(SCRIPT.wrong_numbers(_overrides(b={2017: 1.5}), _expected())) == ["b"]
    assert list(SCRIPT.wrong_numbers(_overrides(b={2017: 1.5, 2019: 2.5}), _expected())) == ["b"]


def test_a_missing_override_is_wrong() -> None:
    assert SCRIPT.wrong_numbers({}, _expected()).keys() == {"a", "b"}


def test_a_location_must_mention_the_cell_that_was_read() -> None:
    overrides = _overrides()
    overrides["a"]["sources"] = [{"at": "Blatt «X», Zelle A9 (Zeile «Y»)"}]  # type: ignore[index]
    assert SCRIPT.wrong_locations(overrides, _expected()) == [
        "a: keine Fundstelle nennt «Zelle A1»"
    ]


# --------------------------------------------------------------------------------------
# Rewriting a scenario file
# --------------------------------------------------------------------------------------

TEXT = """# comment
overrides:

  first:
    value: 1.0
    sources:
      - {id: s, at: "Zelle A1 (Zeile)"}
    rationale: text

  second:
    path: {2017: 1.5, 2018: 2.5}
    rationale: text

  third:
    value: 3.0
"""


def test_rewrite_replaces_the_number_of_one_override_only() -> None:
    new = SCRIPT.rewrite(TEXT, "first", 1.25)
    assert new == TEXT.replace("value: 1.0", "value: 1.25")
    assert SCRIPT.rewrite(TEXT, "third", 3.5) == TEXT.replace("value: 3.0", "value: 3.5")


def test_rewrite_replaces_a_path_and_keeps_what_follows() -> None:
    new = SCRIPT.rewrite(TEXT, "second", {2017: 1.5, 2018: 2.75, 2019: 3.0})
    assert new == TEXT.replace(
        "path: {2017: 1.5, 2018: 2.5}", "path: {2017: 1.5, 2018: 2.75, 2019: 3}"
    )


def test_rewrite_wraps_a_long_path_like_the_files() -> None:
    path = {2000 + year: 100000.0 + year for year in range(15)}
    new = SCRIPT.rewrite(TEXT, "second", path)
    lines = new.splitlines()
    first = next(i for i, line in enumerate(lines) if "path:" in line)
    assert lines[first].startswith("    path: {2000: 100000, ")
    assert lines[first + 1].startswith(" " * 11 + "20") and lines[first + 1].endswith(",")
    assert max(len(line) for line in lines) <= 120


def test_rewrite_names_an_override_it_cannot_find() -> None:
    with pytest.raises(SCRIPT.LayoutError, match="fourth"):
        SCRIPT.rewrite(TEXT, "fourth", 1.0)


def test_a_changed_number_is_written_back_and_nothing_else_changes(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    """One file copied, one start value changed: the run without ``--check`` restores it."""
    _skip_without_originals()
    original = SCRIPT.scenario_file(2017).read_text(encoding="utf-8")
    broken = original.replace("value: 43291.77405096", "value: 43000.0")
    assert broken != original
    copy = tmp_path / "rueckrechnung_2017.yaml"
    copy.write_text(broken, encoding="utf-8", newline="\n")
    monkeypatch.setattr(SCRIPT, "scenario_file", lambda year: copy)
    monkeypatch.setattr(SCRIPT, "BASE_YEARS", (2017,))
    assert SCRIPT.run(True, REGISTRY) == 1
    assert copy.read_text(encoding="utf-8") == broken  # --check writes nothing
    assert "expenditure_start" in capsys.readouterr().out
    assert SCRIPT.run(False, REGISTRY) == 0
    assert copy.read_text(encoding="utf-8") == original

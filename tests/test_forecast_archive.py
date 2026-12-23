"""Archive of the forecasts and the accuracy table (Entscheid V-1.6)."""

import importlib.util
import tomllib

import pandas as pd

from ahv_model import __version__, paths
from ahv_model.forecast_archive import (
    ACCURACY_COLUMNS,
    ARCHIVE_COLUMNS,
    QUANTITIES,
    accuracy_table,
    archive_path,
    check_archive,
    current_version,
    load_actuals,
    load_archives,
)
from ahv_model.yaml_io import read_yaml


def test_every_place_carries_the_same_version() -> None:
    """``__version__`` goes to the offices with every download (``ahv update-data``). Until version
    2.0 it stood at 0.1.0, because nothing compared it with ``pyproject.toml``."""
    with (paths.REPO_ROOT / "pyproject.toml").open("rb") as handle:
        assert __version__ == tomllib.load(handle)["project"]["version"]
    assert read_yaml(paths.REPO_ROOT / "CITATION.cff")["version"] == current_version()


def test_the_archive_of_this_version_equals_a_run_of_the_base_case() -> None:
    """A change of the base case needs a new minor or major version with its own file (V-1.6)."""
    assert archive_path(current_version()).is_file()
    assert check_archive() == []


def test_every_archived_file_has_the_columns_the_quantities_and_only_future_years() -> None:
    archives = load_archives()
    assert list(archives.columns) == ARCHIVE_COLUMNS
    assert set(archives["quantity"]) == set(QUANTITIES)
    assert (archives["year"] > archives["base_year"]).all()
    assert not archives.duplicated(["version", "quantity", "year"]).any()


def test_the_actuals_cover_the_archived_quantities_up_to_the_base_year() -> None:
    actuals = load_actuals()
    assert set(actuals["quantity"]) == set(QUANTITIES)
    assert actuals["year"].max() == load_archives()["base_year"].max()


def test_the_table_is_empty_until_an_observed_year_follows_the_base_year() -> None:
    table = accuracy_table()
    assert list(table.columns) == ACCURACY_COLUMNS
    assert table.empty


def test_the_table_sets_forecast_and_actual_side_by_side() -> None:
    archives = pd.DataFrame(
        {
            "version": ["1.0", "1.0", "1.1"],
            "base_year": [2025, 2025, 2026],
            "data_stand": ["2026-12-06"] * 3,
            "quantity": ["fund"] * 3,
            "year": [2026, 2027, 2027],
            "value": [110.0, 120.0, 90.0],
            "unit": ["Mio. CHF"] * 3,
        }
    )
    actuals = pd.DataFrame(
        {"quantity": ["fund"], "year": [2026], "actual": [100.0], "unit": ["Mio. CHF"]}
    )
    table = accuracy_table(archives, actuals)
    assert len(table) == 1
    row = table.iloc[0]
    assert (row["version"], row["years_ahead"]) == ("1.0", 1)
    assert (row["difference"], row["difference_percent"]) == (10.0, 10.0)
    later = accuracy_table(archives, pd.concat([actuals, actuals.assign(year=2027, actual=80.0)]))
    assert [(r.version, r.year) for r in later.itertuples()] == [
        ("1.0", 2026),
        ("1.0", 2027),
        ("1.1", 2027),
    ]


def test_the_script_finds_the_files_up_to_date() -> None:
    spec = importlib.util.spec_from_file_location(
        "prognosen", paths.REPO_ROOT / "scripts" / "prognosen.py"
    )
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    assert module.main(["--check"]) == 0
